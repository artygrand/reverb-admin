<?php

namespace App\Reverb;

use App\Models\ReverbServer;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Laravel\Reverb\Application;
use Laravel\Reverb\Contracts\ApplicationProvider;
use Laravel\Reverb\Contracts\Connection;
use Laravel\Reverb\Protocols\Pusher\Channels\Channel;
use Laravel\Reverb\Protocols\Pusher\ConnectionRegistry;
use Laravel\Reverb\Protocols\Pusher\Contracts\ChannelManager;
use Throwable;

/**
 * Lives inside the reverb:start process. Counts traffic in memory, writes it to the database
 * once a minute, sends a heartbeat for the server, and streams events to the admin's debug
 * channel ("private-debug.{appId}" of the config app) while someone watches it on this server.
 */
class Monitor
{
    /** @var array<string, array{connections: int, messages_in: int, messages_out: int, errors: int}> */
    private array $minute = [];

    /** @var array<string, string> socket id => app id */
    private array $sockets = [];

    /** @var list<array{time: string, app_id: ?string, message: string}> */
    private array $errors = [];

    private bool $errorAwaitsDetail = false;

    private ?string $lastBroadcast = null;

    private ?Application $admin = null;

    private ?string $startedAt = null;

    private ?string $currentMinute = null;

    private int $lastHeartbeat = 0;

    public function sent(Connection $connection, string $message): void
    {
        $appId = $connection->app()->id();

        if ($this->isAdmin($appId)) {
            return;
        }

        if (str_contains($message, '"pusher:connection_established"')) {
            $this->sockets[$connection->id()] = $appId;
            $this->debug($appId, 'connection', ['socket_id' => $connection->id(), 'origin' => $connection->origin()]);

            return;
        }

        if (str_contains($message, '"pusher:pong"')) {
            return;
        }

        $this->count($appId, 'messages_out');

        if (! $watcher = $this->watcher($appId)) {
            return;
        }

        $frame = json_decode($message, true) ?? [];
        $event = $frame['event'] ?? '';

        // A broadcast reaches every subscriber with the same frame: show it once.
        // shortcut: two equal API events back to back also show once, fine for a debug view
        if (str_starts_with($event, 'client-') || str_starts_with($event, 'pusher') || $message === $this->lastBroadcast) {
            return;
        }

        $this->lastBroadcast = $message;
        $this->debug($appId, 'api_message', [
            'channel' => $frame['channel'] ?? null,
            'event' => $event,
            'data' => is_string($frame['data'] ?? null) ? (json_decode($frame['data'], true) ?? $frame['data']) : ($frame['data'] ?? null),
        ], $watcher);
    }

    public function received(Connection $connection, string $message): void
    {
        $appId = $connection->app()->id();

        if ($this->isAdmin($appId) || str_contains($message, '"pusher:ping"')) {
            return;
        }

        $this->count($appId, 'messages_in');

        if (! $watcher = $this->watcher($appId)) {
            return;
        }

        $frame = json_decode($message, true) ?? [];
        $event = $frame['event'] ?? '';
        $data = is_string($frame['data'] ?? null) ? (json_decode($frame['data'], true) ?? $frame['data']) : ($frame['data'] ?? null);

        $this->debug($appId, match ($event) {
            'pusher:subscribe' => 'subscribed',
            'pusher:unsubscribe' => 'unsubscribed',
            default => str_starts_with($event, 'client-') ? 'client_event' : 'message',
        }, [
            'socket_id' => $connection->id(),
            'channel' => $frame['channel'] ?? $data['channel'] ?? null,
            'event' => $event,
            'data' => str_starts_with($event, 'pusher:') ? null : $data,
        ], $watcher);
    }

    /** A channel got its first subscriber (occupied) or lost its last one (vacated). */
    public function channel(string $name, bool $occupied): void
    {
        // Reverb fires these while its channel manager is switched to the channel's app
        $appId = app(ChannelManager::class)->app()?->id();

        if ($appId && ! $this->isAdmin($appId)) {
            $this->debug($appId, $occupied ? 'occupied' : 'vacated', ['channel' => $name]);
        }
    }

    public function closed(string $socketId): void
    {
        if ($appId = $this->sockets[$socketId] ?? null) {
            unset($this->sockets[$socketId]);
            $this->debug($appId, 'disconnection', ['socket_id' => $socketId]);
        }
    }

    public function error(string $message): void
    {
        preg_match('/from (\S+) resulted/', $message, $m);
        $appId = $this->sockets[$m[1] ?? ''] ?? null;

        if ($appId) {
            $this->count($appId, 'errors');
            $this->debug($appId, 'error', ['socket_id' => $m[1], 'message' => $message]);
        }

        $this->errors[] = ['time' => now()->toIso8601String(), 'app_id' => $appId, 'message' => $this->utf8($message)];
        $this->errors = array_slice($this->errors, -20);
        $this->errorAwaitsDetail = true;
    }

    /** Reverb logs the exception text as an info line right after the error. */
    public function info(string $title, ?string $message): void
    {
        if ($title === 'Connection Closed' && $message) {
            $this->closed($message);
        } elseif ($this->errorAwaitsDetail && $this->errors) {
            $this->errors[array_key_last($this->errors)]['message'] .= ': '.$this->utf8($title);
        }

        $this->errorAwaitsDetail = false;
    }

    /** Runs every few seconds: peak connections, the minute's rows, the heartbeat. */
    public function tick(): void
    {
        foreach ($this->connectionCounts() as $appId => $count) {
            $this->minute[$appId]['connections'] = max($count, $this->minute[$appId]['connections'] ?? 0);
        }

        $minute = now()->startOfMinute()->toDateTimeString();
        $this->currentMinute ??= $minute;

        if ($minute !== $this->currentMinute) {
            $this->flush($this->currentMinute);
            $this->currentMinute = $minute;
        }

        if (time() - $this->lastHeartbeat >= ReverbServer::HEARTBEAT) {
            $this->heartbeat();
        }
    }

    public function heartbeat(): void
    {
        $this->lastHeartbeat = time();
        $this->startedAt ??= now()->toDateTimeString();
        $counts = $this->connectionCounts();

        $this->safely(fn () => ReverbServer::updateOrCreate(['host' => $this->host()], [
            'port' => config('reverb.apps.apps.0.options.port', 443),
            'scheme' => config('reverb.apps.apps.0.options.scheme', 'https'),
            'connections' => array_sum($counts),
            'memory' => memory_get_usage(true),
            'apps' => $counts,
            'errors' => $this->errors,
            'started_at' => $this->startedAt,
            'last_seen_at' => now(),
        ]));
    }

    public function flush(string $minute): void
    {
        $rows = [];

        foreach ($this->minute as $appId => $counts) {
            if (array_sum($counts) > 0) {
                $rows[] = $counts + ['connections' => 0, 'messages_in' => 0, 'messages_out' => 0, 'errors' => 0]
                    + ['app_id' => $appId, 'server' => $this->host(), 'minute' => $minute];
            }
        }

        $this->minute = [];

        if ($rows) {
            $this->safely(fn () => DB::table('app_metrics')->insert($rows));
        }

        if (now()->minute === 0) {
            $this->safely(fn () => DB::table('app_metrics')->where('minute', '<', now()->subDays(30))->delete());
        }
    }

    public function host(): string
    {
        return config('reverb.servers.reverb.hostname') ?: gethostname();
    }

    /** @return array<string, int> */
    private function connectionCounts(): array
    {
        $registry = app(ConnectionRegistry::class);

        return app(ApplicationProvider::class)->all()
            ->reject(fn (Application $app) => $this->isAdmin($app->id()))
            ->mapWithKeys(fn (Application $app) => [$app->id() => $registry->count($app)])
            ->all();
    }

    private function count(string $appId, string $metric): void
    {
        $this->minute[$appId][$metric] = ($this->minute[$appId][$metric] ?? 0) + 1;
    }

    private function isAdmin(string $appId): bool
    {
        return $appId === (string) config('broadcasting.connections.reverb.app_id');
    }

    /** The debug channel of this app, when someone subscribed to it on this server. */
    private function watcher(string $appId): ?Channel
    {
        if (! app()->bound(ChannelManager::class)) {
            return null;
        }

        try {
            $this->admin ??= app(ApplicationProvider::class)->findById((string) config('broadcasting.connections.reverb.app_id'));
        } catch (Throwable) {
            return null;
        }

        // The manager is shared and for() switches its app: switch back for the code that called us
        $channels = app(ChannelManager::class);
        $previous = $channels->app();
        $channel = $channels->for($this->admin)->find("private-debug.$appId");

        if ($previous) {
            $channels->for($previous);
        }

        return $channel;
    }

    private function debug(string $appId, string $type, ?array $details, ?Channel $watcher = null): void
    {
        if (! $watcher ??= $this->watcher($appId)) {
            return;
        }

        $watcher->broadcast([
            'event' => 'debug',
            'channel' => $watcher->name(),
            'data' => json_encode([
                'type' => $type,
                'server' => $this->host(),
                'time' => now()->format('Y-m-d\TH:i:s.vP'),
                'details' => $details,
            ], JSON_INVALID_UTF8_SUBSTITUTE | JSON_PARTIAL_OUTPUT_ON_ERROR),
        ]);
    }

    private function utf8(string $text): string
    {
        return mb_scrub($text, 'UTF-8');
    }

    /** Never let monitoring break the WebSocket server. */
    private function safely(callable $callback): void
    {
        try {
            $callback();
        } catch (Throwable $e) {
            Log::warning('Reverb monitor: '.$e->getMessage());
        }
    }
}
