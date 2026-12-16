<?php

use Illuminate\Support\Facades\Broadcast;

// The debug console: the Reverb monitor streams an app's events here while the admin watches
Broadcast::channel('debug.{appId}', fn ($user) => $user !== null);
