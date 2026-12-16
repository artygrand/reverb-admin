<?php

namespace App\Http\Controllers;

use App\Models\ReverbApp;
use App\Models\ReverbServer;
use App\Reverb\Metrics;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Pusher\Pusher;
use Throwable;

class AppController extends Controller
{
    public function store(Request $request): RedirectResponse
    {
        $app = ReverbApp::create(array_filter($request->validate([
            'name' => 'required|string|max:100|unique:reverb_apps',
            // Optional: move an existing app here with its old credentials
            'id' => ['nullable', 'integer', 'min:1', 'unique:reverb_apps', Rule::notIn([config('broadcasting.connections.reverb.app_id')])],
            'key' => ['nullable', 'string', 'max:100', 'unique:reverb_apps', Rule::notIn([config('broadcasting.connections.reverb.key')])],
            'secret' => 'nullable|string|max:100',
        ])));

        return to_route('apps.show', $app);
    }

    public function show(ReverbApp $app, Metrics $metrics): Response
    {
        $servers = ReverbServer::online()->orderBy('host')->get();
        [$channels, $error] = $this->channels($app);

        return Inertia::render('apps/show', [
            'app' => [...$app->toArray(), 'secret' => $app->secret],
            'connections' => $servers->mapWithKeys(fn (ReverbServer $s) => [$s->host => $s->apps[$app->id] ?? 0]),
            'channels' => $channels,
            'channelsError' => $error,
            'hourly' => $metrics->hourly((string) $app->id),
            'servers' => $servers->map->only('host', 'port', 'scheme'),
            'debugKey' => config('broadcasting.connections.reverb.key'),
        ]);
    }

    public function update(Request $request, ReverbApp $app): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100', Rule::unique('reverb_apps')->ignore($app)],
            'allowed_origins' => 'required|array|min:1',
            'allowed_origins.*' => 'required|string|max:255',
            'ping_interval' => 'required|integer|min:1',
            'activity_timeout' => 'required|integer|min:1',
            'max_message_size' => 'required|integer|min:1',
            'max_connections' => 'nullable|integer|min:1',
            'accept_client_events_from' => 'required|in:members,all,none',
            'rate_limiting.enabled' => 'boolean',
            'rate_limiting.max_attempts' => 'required_if:rate_limiting.enabled,true|integer|min:1',
            'rate_limiting.decay_seconds' => 'required_if:rate_limiting.enabled,true|integer|min:1',
            'rate_limiting.terminate_on_limit' => 'boolean',
        ]);

        $app->update($data);

        return back();
    }

    public function destroy(ReverbApp $app): RedirectResponse
    {
        $app->delete();

        return to_route('dashboard');
    }

    /** The event creator: trigger an event the way an app's backend would. */
    public function trigger(Request $request, ReverbApp $app): RedirectResponse
    {
        $data = $request->validate([
            'channel' => 'required|string|max:200',
            'event' => 'required|string|max:200',
            'data' => 'nullable|json',
        ]);

        try {
            $this->pusher($app)->trigger($data['channel'], $data['event'], json_decode($data['data'] ?? '{}', true));
        } catch (Throwable $e) {
            return back()->withErrors(['data' => 'Reverb did not accept the event: '.$e->getMessage()]);
        }

        return back();
    }

    /** Occupied channels across all servers (Reverb gathers them over Redis when scaling is on). */
    private function channels(ReverbApp $app): array
    {
        try {
            $channels = $this->pusher($app)->getChannels(['info' => 'subscription_count'])->channels;

            return [collect((array) $channels)->map(fn ($info, $name) => [
                'name' => $name,
                'subscriptions' => $info->subscription_count ?? null,
            ])->sortBy('name')->values(), null];
        } catch (Throwable $e) {
            return [[], $e->getMessage()];
        }
    }

    private function pusher(ReverbApp $app): Pusher
    {
        return new Pusher($app->key, $app->secret, (string) $app->id, [
            ...config('broadcasting.connections.reverb.options'),
            'timeout' => 5,
        ]);
    }
}
