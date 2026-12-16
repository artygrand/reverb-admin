<?php

namespace App\Reverb;

use App\Models\ReverbApp;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Laravel\Reverb\Application;
use Laravel\Reverb\ConfigApplicationProvider;
use Laravel\Reverb\Contracts\ApplicationProvider;
use Laravel\Reverb\Exceptions\InvalidApplication;
use Throwable;

/**
 * Apps from the reverb_apps table plus the config app (the admin panel's own one).
 * Kept in memory and re-read every few seconds, so new and changed apps work without a restart.
 */
class DatabaseApplicationProvider implements ApplicationProvider
{
    private const int TTL = 10;

    private Collection $apps;

    private float $loadedAt = 0;

    public function __construct(private ConfigApplicationProvider $config)
    {
        $this->apps = collect();
    }

    public function all(): Collection
    {
        return $this->config->all()->merge($this->apps()->values());
    }

    public function findById(string $id): Application
    {
        return $this->find(fn (Application $app) => $app->id() === $id);
    }

    public function findByKey(string $key): Application
    {
        return $this->find(fn (Application $app) => $app->key() === $key);
    }

    private function find(callable $match): Application
    {
        $app = $this->config->all()->first($match) ?? $this->apps()->first($match);

        // An app made a moment ago: re-read at once, but at most once a second
        if (! $app && microtime(true) - $this->loadedAt > 1) {
            $app = $this->apps(fresh: true)->first($match);
        }

        return $app ?? throw new InvalidApplication;
    }

    private function apps(bool $fresh = false): Collection
    {
        if ($fresh || microtime(true) - $this->loadedAt > self::TTL) {
            $this->loadedAt = microtime(true);

            try {
                $this->apps = ReverbApp::all()->map->toReverb()->keyBy(fn (Application $app) => $app->id());
            } catch (Throwable $e) {
                // Database down: keep serving the apps we already know
                Log::error('Reverb apps could not be loaded: '.$e->getMessage());
            }
        }

        return $this->apps;
    }
}
