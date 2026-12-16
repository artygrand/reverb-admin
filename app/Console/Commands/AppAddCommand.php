<?php

namespace App\Console\Commands;

use App\Models\ReverbApp;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('app:add {name : The application name} {--id= : Keep an existing app id} {--key= : Keep an existing key} {--secret= : Keep an existing secret}')]
#[Description('Create a Reverb app, or find it by name, and print its credentials as JSON (used by infra)')]
class AppAddCommand extends Command
{
    public function handle(): int
    {
        $app = ReverbApp::firstOrCreate(['name' => $this->argument('name')], array_filter([
            'id' => $this->option('id'),
            'key' => $this->option('key'),
            'secret' => $this->option('secret'),
        ]));

        $this->line(json_encode(['id' => (string) $app->id, 'key' => $app->key, 'secret' => $app->secret], JSON_PRETTY_PRINT));

        return self::SUCCESS;
    }
}
