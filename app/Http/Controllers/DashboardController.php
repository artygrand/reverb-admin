<?php

namespace App\Http\Controllers;

use App\Models\ReverbApp;
use App\Models\ReverbServer;
use App\Reverb\Metrics;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function __invoke(Metrics $metrics): Response
    {
        $servers = ReverbServer::orderBy('host')->get();
        $online = $servers->filter(fn (ReverbServer $s) => $s->last_seen_at->gte(now()->subSeconds(ReverbServer::HEARTBEAT * 3)));
        $totals = $metrics->totals(now()->subDay());
        $lastActivity = $metrics->lastActivity();

        return Inertia::render('dashboard', [
            'servers' => $servers->map(fn (ReverbServer $s) => [
                'host' => $s->host,
                'online' => $online->contains($s),
                'connections' => $s->connections,
                'memory' => $s->memory,
                'started_at' => $s->started_at,
                'last_seen_at' => $s->last_seen_at,
                'errors' => $s->errors,
            ]),
            'apps' => ReverbApp::orderBy('name')->get()->map(fn (ReverbApp $app) => [
                'id' => $app->id,
                'name' => $app->name,
                'connections' => $online->sum(fn (ReverbServer $s) => $s->apps[$app->id] ?? 0),
                'last_activity' => $lastActivity[$app->id] ?? null,
                ...($totals[$app->id] ?? ['peak_connections' => 0, 'messages' => 0, 'errors' => 0]),
            ]),
            'hourly' => $metrics->hourly(),
        ]);
    }
}
