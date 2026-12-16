<?php

namespace App\Reverb;

use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** Reads app_metrics: every server writes its own rows, so minutes are summed across servers first. */
class Metrics
{
    /** @return Collection<string, object{app_id: string, minute: string, connections: int, messages_in: int, messages_out: int, errors: int}> */
    private function minutes(CarbonInterface $since, ?string $appId = null): Collection
    {
        return DB::table('app_metrics')
            ->where('minute', '>=', $since)
            ->when($appId, fn ($q) => $q->where('app_id', $appId))
            ->groupBy('app_id', 'minute')
            ->orderBy('minute')
            ->get([
                'app_id', 'minute',
                DB::raw('SUM(connections) as connections'),
                DB::raw('SUM(messages_in) as messages_in'),
                DB::raw('SUM(messages_out) as messages_out'),
                DB::raw('SUM(errors) as errors'),
            ]);
    }

    /** Per app: peak connections, messages and errors since the given time. */
    public function totals(CarbonInterface $since): Collection
    {
        return $this->minutes($since)->groupBy('app_id')->map(fn (Collection $rows) => [
            'peak_connections' => (int) $rows->max('connections'),
            'messages' => (int) ($rows->sum('messages_in') + $rows->sum('messages_out')),
            'errors' => (int) $rows->sum('errors'),
        ]);
    }

    /** Per app: the last minute with any activity, ever. */
    public function lastActivity(): Collection
    {
        return DB::table('app_metrics')->groupBy('app_id')->pluck(DB::raw('MAX(minute)'), 'app_id')
            ->map(fn (string $minute) => Carbon::parse($minute)->toIso8601String());
    }

    /**
     * Hourly buckets for the last 24 hours, one app or all of them.
     *
     * @return list<array{hour: string, connections: int, messages_in: int, messages_out: int, errors: int}>
     */
    public function hourly(?string $appId = null, int $hours = 24): array
    {
        $since = now()->startOfHour()->subHours($hours - 1);

        $byHour = $this->minutes($since, $appId)
            ->groupBy('minute')
            ->map(fn (Collection $apps) => (object) [
                'hour' => substr($apps->first()->minute, 0, 13),
                'connections' => $apps->sum('connections'),
                'messages_in' => $apps->sum('messages_in'),
                'messages_out' => $apps->sum('messages_out'),
                'errors' => $apps->sum('errors'),
            ])
            ->groupBy('hour');

        return collect(range(0, $hours - 1))->map(function (int $i) use ($since, $byHour) {
            $hour = $since->addHours($i);
            $rows = $byHour->get($hour->format('Y-m-d H'), collect());

            return [
                'hour' => $hour->toIso8601String(),
                'connections' => (int) $rows->max('connections'),
                'messages_in' => (int) $rows->sum('messages_in'),
                'messages_out' => (int) $rows->sum('messages_out'),
                'errors' => (int) $rows->sum('errors'),
            ];
        })->all();
    }
}
