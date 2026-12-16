<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;
use Laravel\Reverb\Application;

class ReverbApp extends Model
{
    protected $fillable = [
        'id', 'name', 'key', 'secret', 'allowed_origins', 'ping_interval', 'activity_timeout',
        'max_message_size', 'max_connections', 'accept_client_events_from', 'rate_limiting',
    ];

    protected $hidden = ['secret'];

    protected $attributes = [
        'allowed_origins' => '["*"]',
    ];

    protected function casts(): array
    {
        return [
            'allowed_origins' => 'array',
            'rate_limiting' => 'array',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (ReverbApp $app) {
            $app->key ??= Str::lower(Str::random(20));
            $app->secret ??= Str::random(32);
        });
    }

    public function toReverb(): Application
    {
        return new Application(
            (string) $this->id,
            $this->key,
            $this->secret,
            $this->ping_interval ?? 60,
            $this->activity_timeout ?? 30,
            $this->allowed_origins,
            $this->max_message_size ?? 10_000,
            $this->max_connections,
            $this->accept_client_events_from ?? 'members',
            $this->rate_limiting,
        );
    }
}
