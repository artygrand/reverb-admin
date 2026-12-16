<?php

use App\Http\Controllers\AppController;
use App\Http\Controllers\DashboardController;
use Illuminate\Support\Facades\Route;

Route::redirect('/', '/dashboard')->name('home');

// Not /apps: nginx sends /app and /apps to Reverb (its WebSocket path and HTTP API)
Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('dashboard', DashboardController::class)->name('dashboard');
    Route::post('projects', [AppController::class, 'store'])->name('apps.store');
    Route::get('projects/{app}', [AppController::class, 'show'])->name('apps.show');
    Route::put('projects/{app}', [AppController::class, 'update'])->name('apps.update');
    Route::delete('projects/{app}', [AppController::class, 'destroy'])->name('apps.destroy');
    Route::post('projects/{app}/events', [AppController::class, 'trigger'])->name('apps.events');
});

require __DIR__.'/settings.php';
