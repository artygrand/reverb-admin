<?php

namespace App\Http\Controllers;

use App\Models\ReverbLog;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SystemLogsController extends Controller
{
    public function index(Request $request): Response
    {
        $type = $request->query('type'); // info | error | message | null (all)

        $query = ReverbLog::whereNull('app_id')
            ->orderByDesc('id')
            ->when($type, fn ($q) => $q->where('type', $type));

        return Inertia::render('system-logs', [
            'logs'   => $query->paginate(100)->withQueryString(),
            'filter' => $type,
        ]);
    }

    public function destroy(Request $request): RedirectResponse
    {
        $type = $request->input('type'); // optional: delete only a specific type

        ReverbLog::whereNull('app_id')
            ->when($type, fn ($q) => $q->where('type', $type))
            ->delete();

        return back();
    }
}
