<?php

namespace App\Reverb;

use Laravel\Reverb\Contracts\Logger;

/** Reverb's logger, used to learn about closed connections and client errors. */
class MonitorLogger implements Logger
{
    public function __construct(private Monitor $monitor) {}

    public function info(string $title, ?string $message = null): void
    {
        $this->monitor->info($title, $message);
    }

    public function error(string $message): void
    {
        $this->monitor->error($message);
    }

    public function message(string $message): void {}

    public function line(int $lines = 1): void {}
}
