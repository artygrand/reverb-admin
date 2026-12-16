# Reverb Admin

A Pusher-style dashboard for a self-hosted [Laravel Reverb](https://reverb.laravel.com): apps kept in the database, live and 24-hour stats per app, a debug console of what clients do, and an event creator. It is a Laravel app that also runs `reverb:start`: the same install serves WebSockets and the admin panel.

## What it does

- **Apps**: create, configure (origins, limits, rate limiting, client events) and delete apps. Servers read apps from the database every 10 seconds and look a new key up at once, so no restart is needed.
- **Dashboard**: every Reverb server (online, connections, memory, uptime), every app (live connections, 24h peak, messages, errors, last activity) and recent client errors.
- **App page**: hourly charts, connections by server, occupied channels (from Reverb's HTTP API), the debug console, the event creator and the `.env` lines for the app.
- **Debug console**: connections, disconnections, subscriptions, client events, API messages and errors, live. The console connects to every online server, because each server streams only its own clients.

## Install

```bash
composer install && npm ci && npm run build
cp .env.example .env && php artisan key:generate   # then set DB, Redis and REVERB_* (see below)
php artisan migrate
php artisan admin:install                           # asks the master login and password
php artisan reverb:start
```

There is no registration: `admin:install` sets the one master account (run it again to replace it; `--email` and `--password` for scripts). Two-factor auth and passkeys are in the profile settings.

`REVERB_APP_ID`, `REVERB_APP_KEY` and `REVERB_APP_SECRET` are the panel's own app: the debug console runs on it, so give it a long random secret. `REVERB_HOST`, `REVERB_PORT` and `REVERB_SCHEME` are the public address of this server; the server reports it, and the debug console connects there.

The web server must proxy `/app` and `/apps` to `reverb:start` (the WebSocket path and the HTTP API); everything else goes to PHP. The panel's pages live under `/projects` for that reason.

## Several servers

Install the same app on every server, with one database (a replica for reads is fine) and one Redis, and `REVERB_SCALING_ENABLED=true`. Every server then serves every app, relays broadcasts to the others, and shows up on the dashboard by its `REVERB_HOST`. Point each project at the server nearest to it.

## Commands

```bash
php artisan app:add shipping                    # create or find an app, print {"id","key","secret"} as JSON
php artisan app:add shipping --id=2 --key=shipping --secret=...   # move an app with its old credentials
php artisan admin:install
```

`app:add` is idempotent; infra uses it to fetch a project's credentials on deploy.

## How the numbers are collected

Inside `reverb:start`, `App\Reverb\Monitor` counts messages in memory, writes one row per app per minute with activity to `app_metrics` (kept 30 days), and updates its row in `reverb_servers` every 15 seconds. The debug console costs nothing while nobody watches it: events go only to a debug channel that someone has subscribed to on that server.
