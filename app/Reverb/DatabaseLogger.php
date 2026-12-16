<?php

namespace App\Reverb;

use App\Models\ReverbLog;
use Laravel\Reverb\Contracts\Logger;

class DatabaseLogger implements Logger
{
    /**
     * Log an informational message.
     */
    public function info(string $title, ?string $message = null): void
    {
        ReverbLog::create([
            'app_id' => null,
            'type'    => ReverbLog::TYPE_INFO,
            'content' => self::sanitizeUtf8($message ? "$title: $message" : $title),
        ]);
    }

    /**
     * Log an error message.
     */
    public function error(string $message): void
    {
        ReverbLog::create([
            'app_id' => null,
            'type'    => ReverbLog::TYPE_ERROR,
            'content' => self::sanitizeUtf8($message),
        ]);
    }

    /**
     * Log a raw message (WebSocket frame).
     */
    public function message(string $message): void
    {
        $decoded = json_decode($message, true);

        if (isset($decoded['data']['channel_data'])) {
            $decoded['data']['channel_data'] = json_decode($decoded['data']['channel_data'], true);
        }

        $content = $decoded
            ? json_encode($decoded, JSON_PRETTY_PRINT | JSON_INVALID_UTF8_SUBSTITUTE)
            : $message;

        ReverbLog::create([
            'app_id' => null,
            'type'    => ReverbLog::TYPE_MESSAGE,
            'content' => self::sanitizeUtf8($content),
        ]);
    }

    /**
     * No-op — DB-based logger doesn't need line separators.
     */
    public function line(int $lines = 1): void {}

    private static function sanitizeUtf8(string $str): string
    {
        // Replace invalid UTF-8 sequences so MySQL never rejects the content.
        // iconv with //IGNORE discards bytes that don't form valid sequences.
        return iconv('UTF-8', 'UTF-8//IGNORE', $str) ?: '';
    }
}
