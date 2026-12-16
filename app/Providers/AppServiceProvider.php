<?php

namespace App\Providers;

use App\Reverb\DatabaseApplicationProvider;
use App\Reverb\Monitor;
use App\Reverb\MonitorLogger;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;
use Laravel\Reverb\ApplicationManager;
use Laravel\Reverb\ConfigApplicationProvider;
use Laravel\Reverb\Contracts\Logger;
use Laravel\Reverb\Events\ChannelCreated;
use Laravel\Reverb\Events\ChannelRemoved;
use Laravel\Reverb\Events\MessageReceived;
use Laravel\Reverb\Events\MessageSent;
use React\EventLoop\Loop;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(Monitor::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
        $this->configureReverb();
    }

    protected function configureReverb(): void
    {
        $this->callAfterResolving(ApplicationManager::class, fn (ApplicationManager $manager) => $manager->extend(
            'database',
            fn () => new DatabaseApplicationProvider(new ConfigApplicationProvider(
                collect(config('reverb.apps.apps'))->filter(fn (array $app) => filled($app['app_id'])),
            )),
        ));

        if (! $this->app->runningConsoleCommand('reverb:start')) {
            return;
        }

        // boot() runs after ReverbServiceProvider registered its NullLogger, so this one wins
        $this->app->instance(Logger::class, new MonitorLogger($this->app->make(Monitor::class)));

        Event::listen(MessageSent::class, fn (MessageSent $e) => $this->app->make(Monitor::class)->sent($e->connection, $e->message));
        Event::listen(MessageReceived::class, fn (MessageReceived $e) => $this->app->make(Monitor::class)->received($e->connection, $e->message));
        Event::listen(ChannelCreated::class, fn (ChannelCreated $e) => $this->app->make(Monitor::class)->channel($e->channel->name(), true));
        Event::listen(ChannelRemoved::class, fn (ChannelRemoved $e) => $this->app->make(Monitor::class)->channel($e->channel->name(), false));

        Loop::addPeriodicTimer(5, fn () => $this->app->make(Monitor::class)->tick());
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
