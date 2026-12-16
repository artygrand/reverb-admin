<?php

namespace Tests\Feature;

use App\Models\ReverbApp;
use App\Models\ReverbServer;
use App\Models\User;
use App\Reverb\Metrics;
use App\Reverb\Monitor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Reverb\Application;
use Laravel\Reverb\Contracts\ApplicationProvider;
use Laravel\Reverb\Contracts\Connection;
use Laravel\Reverb\Contracts\WebSocketConnection;
use Laravel\Reverb\Exceptions\InvalidApplication;
use Laravel\Reverb\Protocols\Pusher\ConnectionRegistry;
use Mockery;
use Tests\TestCase;

class ReverbAdminTest extends TestCase
{
    use RefreshDatabase;

    public function test_install_sets_the_only_master_login()
    {
        User::factory()->create(['email' => 'old@example.com']);

        $this->artisan('admin:install', ['--email' => 'admin@example.com', '--password' => 'secret-password'])->assertSuccessful();

        $user = User::sole();
        $this->assertSame('admin@example.com', $user->email);
        $this->assertTrue(Hash::check('secret-password', $user->password));
    }

    public function test_app_add_is_idempotent_and_keeps_given_credentials()
    {
        $this->artisan('app:add', ['name' => 'shipping', '--id' => 2, '--key' => 'shipping', '--secret' => 's3cret'])
            ->expectsOutputToContain('"key": "shipping"')
            ->assertSuccessful();
        $this->artisan('app:add', ['name' => 'shipping'])->assertSuccessful();
        $this->artisan('app:add', ['name' => 'dnsauto'])->assertSuccessful();

        $this->assertSame(['id' => 2, 'key' => 'shipping', 'secret' => 's3cret'], ReverbApp::where('name', 'shipping')->sole()->only('id', 'key', 'secret'));
        $this->assertSame(2, ReverbApp::count());
        $this->assertSame(20, strlen(ReverbApp::where('name', 'dnsauto')->value('key')));
    }

    public function test_provider_serves_database_apps_without_restart_and_the_config_app()
    {
        $provider = app(ApplicationProvider::class);

        $this->assertSame((string) config('reverb.apps.apps.0.app_id'), $provider->findByKey(config('reverb.apps.apps.0.key'))->id());

        $app = ReverbApp::create(['name' => 'new']);
        $this->assertSame((string) $app->id, $provider->findByKey($app->key)->id());

        $this->expectException(InvalidApplication::class);
        $provider->findByKey('missing');
    }

    public function test_apps_can_be_created_updated_and_deleted()
    {
        $this->actingAs(User::factory()->create());

        $this->post(route('apps.store'), ['name' => 'finances', 'key' => '', 'id' => ''])->assertRedirect();
        $app = ReverbApp::sole();

        $this->put(route('apps.update', $app), [
            'name' => 'finances',
            'allowed_origins' => ['fin.dinas.jp'],
            'ping_interval' => 30,
            'activity_timeout' => 20,
            'max_message_size' => 5000,
            'max_connections' => null,
            'accept_client_events_from' => 'none',
            'rate_limiting' => ['enabled' => true, 'max_attempts' => 10, 'decay_seconds' => 1, 'terminate_on_limit' => false],
        ])->assertSessionHasNoErrors();

        $reverb = $app->refresh()->toReverb();
        $this->assertSame(['fin.dinas.jp'], $reverb->allowedOrigins());
        $this->assertSame(10, $reverb->rateLimiting()['max_attempts']);

        $this->delete(route('apps.destroy', $app))->assertRedirect(route('dashboard'));
        $this->assertSame(0, ReverbApp::count());
    }

    public function test_dashboard_and_app_page_render()
    {
        $this->actingAs(User::factory()->create());
        $app = ReverbApp::create(['name' => 'shipping']);
        ReverbServer::create([
            'host' => 'ru-ws.example.com', 'port' => 443, 'scheme' => 'https', 'connections' => 3, 'memory' => 1,
            'apps' => [$app->id => 3], 'errors' => [], 'started_at' => now(), 'last_seen_at' => now(),
        ]);

        $this->get(route('dashboard'))->assertOk()->assertInertia(fn ($page) => $page
            ->component('dashboard')
            ->where('apps.0.connections', 3)
            ->where('servers.0.online', true));

        // Reverb is not running in tests: the page still renders and says so
        $this->get(route('apps.show', $app))->assertOk()->assertInertia(fn ($page) => $page
            ->component('apps/show')
            ->where('connections', ['ru-ws.example.com' => 3])
            ->whereNot('channelsError', null));
    }

    public function test_metrics_sum_servers_per_minute_before_taking_the_peak()
    {
        $minute = now()->startOfHour()->toDateTimeString();
        DB::table('app_metrics')->insert([
            ['app_id' => '1', 'server' => 'ru', 'minute' => $minute, 'connections' => 5, 'messages_in' => 1, 'messages_out' => 10, 'errors' => 0],
            ['app_id' => '1', 'server' => 'jp', 'minute' => $minute, 'connections' => 7, 'messages_in' => 2, 'messages_out' => 20, 'errors' => 1],
        ]);

        $last = collect(app(Metrics::class)->hourly('1'))->last();

        $this->assertSame(12, $last['connections']);
        $this->assertSame(33, $last['messages_in'] + $last['messages_out']);
        $this->assertSame(['peak_connections' => 12, 'messages' => 33, 'errors' => 1], app(Metrics::class)->totals(now()->subDay())['1']);
    }

    public function test_monitor_counts_traffic_and_errors_per_app_and_writes_them()
    {
        $app = ReverbApp::create(['name' => 'shipping'])->toReverb();
        $connection = $this->connection($app);
        app(ConnectionRegistry::class)->add($connection);
        $monitor = app(Monitor::class);

        $monitor->sent($connection, '{"event":"pusher:connection_established","data":"{}"}');
        $monitor->received($connection, '{"event":"pusher:subscribe","data":{"channel":"orders"}}');
        $monitor->received($connection, '{"event":"pusher:ping"}');
        $monitor->sent($connection, '{"event":"OrderShipped","channel":"orders","data":"{}"}');
        $monitor->error('Message from abc.123 resulted in an unknown error');
        $monitor->info('Invalid message format', null);
        $monitor->tick();
        $monitor->flush(now()->startOfMinute()->toDateTimeString());
        $monitor->heartbeat();

        $row = DB::table('app_metrics')->sole();
        $this->assertSame([1, 1, 1, 1], [(int) $row->connections, (int) $row->messages_in, (int) $row->messages_out, (int) $row->errors]);

        $server = ReverbServer::sole();
        $this->assertSame([$app->id() => 1], $server->apps);
        $this->assertSame($app->id(), $server->errors[0]['app_id']);
        $this->assertStringEndsWith(': Invalid message format', $server->errors[0]['message']);
    }

    private function connection(Application $app): Connection
    {
        return new class(Mockery::mock(WebSocketConnection::class), $app, 'https://example.com') extends Connection
        {
            public function identifier(): string
            {
                return 'abc.123';
            }

            public function id(): string
            {
                return 'abc.123';
            }

            public function send(string $message): void {}

            public function control(string $type = 'ping'): void {}

            public function terminate(): void {}
        };
    }
}
