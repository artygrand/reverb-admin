<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

class ReverbServer extends Model
{
    public const int HEARTBEAT = 15;

    public $timestamps = false;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'apps' => 'array',
            'errors' => 'array',
            'started_at' => 'datetime',
            'last_seen_at' => 'datetime',
        ];
    }

    /** Servers that sent a heartbeat recently. */
    public function scopeOnline(Builder $query): void
    {
        $query->where('last_seen_at', '>=', now()->subSeconds(self::HEARTBEAT * 3));
    }
}
