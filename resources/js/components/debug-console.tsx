import { Form } from '@inertiajs/react';
import Echo from 'laravel-echo';
import { ChevronDown, Filter, Pause, Play, Trash2, Zap } from 'lucide-react';
import Pusher from 'pusher-js';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import InputError from '@/components/input-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { events } from '@/routes/apps';

export type ServerInfo = { host: string; port: number; scheme: string };

type Details = {
    socket_id?: string;
    origin?: string | null;
    channel?: string | null;
    event?: string;
    message?: string;
    data?: unknown;
};

type Entry = {
    id: number;
    type: string;
    server: string;
    time: string;
    details: Details | null;
};

const LIMIT = 500;

const types: Record<string, { label: string; color: string }> = {
    connection: { label: 'Connection', color: 'bg-emerald-600' },
    disconnection: { label: 'Disconnection', color: 'bg-zinc-500' },
    occupied: { label: 'Occupied', color: 'bg-teal-700' },
    vacated: { label: 'Vacated', color: 'bg-teal-950' },
    subscribed: { label: 'Subscribed', color: 'bg-sky-600' },
    unsubscribed: { label: 'Unsubscribed', color: 'bg-sky-900' },
    api_message: { label: 'API message', color: 'bg-violet-600' },
    client_event: { label: 'Client event', color: 'bg-amber-600' },
    error: { label: 'Error', color: 'bg-destructive' },
};

function xsrfToken(): string {
    return decodeURIComponent(
        document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/)?.[1] ?? '',
    );
}

function localTime(iso: string): string {
    return new Date(iso).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        fractionalSecondDigits: 3,
        hour12: false,
    } as Intl.DateTimeFormatOptions);
}

function EventCreator({ appId }: { appId: number }) {
    const [open, setOpen] = useState(false);

    return (
        <Collapsible
            open={open}
            onOpenChange={setOpen}
            className="rounded-md border"
        >
            <CollapsibleTrigger className="flex w-full items-center gap-2 px-4 py-3 text-sm font-medium">
                <Zap className="size-4 text-primary" />
                Event creator
                <ChevronDown
                    className={`ml-auto size-4 transition-transform ${open ? 'rotate-180' : ''}`}
                />
            </CollapsibleTrigger>
            <CollapsibleContent className="border-t px-4 py-4">
                <Form
                    {...events.form(appId)}
                    options={{ preserveScroll: true }}
                    onSuccess={() => toast.success('Event sent')}
                    className="grid gap-4 md:grid-cols-[1fr_1fr_2fr_auto] md:items-start"
                >
                    {({ processing, errors }) => (
                        <>
                            <div className="grid gap-2">
                                <Label htmlFor="channel">Channel</Label>
                                <Input
                                    id="channel"
                                    name="channel"
                                    placeholder="my-channel"
                                    required
                                />
                                <InputError message={errors.channel} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="event">Event</Label>
                                <Input
                                    id="event"
                                    name="event"
                                    placeholder="my-event"
                                    required
                                />
                                <InputError message={errors.event} />
                            </div>
                            <div className="grid gap-2">
                                <Label htmlFor="data">Data (JSON)</Label>
                                <Textarea
                                    id="data"
                                    name="data"
                                    rows={2}
                                    className="font-mono"
                                    placeholder='{ "message": "hello world" }'
                                />
                                <InputError message={errors.data} />
                            </div>
                            <Button
                                type="submit"
                                disabled={processing}
                                className="md:mt-[1.375rem]"
                            >
                                Send event
                            </Button>
                        </>
                    )}
                </Form>
            </CollapsibleContent>
        </Collapsible>
    );
}

function DetailsCell({ details }: { details: Details | null }) {
    if (!details) {
        return null;
    }

    const { data, socket_id, origin, channel, event, message } = details;
    const fields: [string, unknown][] = [
        ['Channel', channel],
        ['Event', event?.startsWith('pusher:') ? null : event],
        ['Message', message],
    ];

    return (
        <div className="flex flex-col gap-1">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
                {fields
                    .filter(([, v]) => v)
                    .map(([label, v]) => (
                        <span key={label}>
                            <span className="text-muted-foreground">
                                {label}:
                            </span>{' '}
                            <span className="font-mono break-all">
                                {String(v)}
                            </span>
                        </span>
                    ))}
            </div>
            {data !== undefined && data !== null && (
                <pre className="max-h-60 overflow-auto rounded bg-muted px-3 py-2 font-mono text-xs">
                    {typeof data === 'string'
                        ? data
                        : JSON.stringify(data, null, 2)}
                </pre>
            )}
            {(socket_id || origin) && (
                <div className="text-xs text-muted-foreground">
                    {socket_id && <>Socket {socket_id}</>}
                    {origin && <> · Origin {origin}</>}
                </div>
            )}
        </div>
    );
}

/**
 * Pusher's debug console for Reverb: every server streams only what its own clients do, so the
 * console connects to each online server and merges the streams.
 */
export function DebugConsole({
    appId,
    servers,
    debugKey,
}: {
    appId: number;
    servers: ServerInfo[];
    debugKey: string;
}) {
    const [entries, setEntries] = useState<Entry[]>([]);
    const [paused, setPaused] = useState(false);
    const [search, setSearch] = useState('');
    const [hidden, setHidden] = useState<string[]>([]);
    const [states, setStates] = useState<Record<string, string>>({});
    const pausedRef = useRef(paused);
    const seq = useRef(0);

    pausedRef.current = paused;
    // Props arrive as new arrays on every Inertia reload: reconnect only when the servers change
    const serversKey = JSON.stringify(servers);

    useEffect(() => {
        const servers: ServerInfo[] = JSON.parse(serversKey);
        const echos = servers.map((server) => {
            const echo = new Echo({
                broadcaster: 'reverb',
                Pusher,
                key: debugKey,
                wsHost: server.host,
                wsPort: server.port,
                wssPort: server.port,
                forceTLS: server.scheme === 'https',
                enabledTransports: ['ws', 'wss'],
                authEndpoint: '/broadcasting/auth',
                auth: { headers: { 'X-XSRF-TOKEN': xsrfToken() } },
            });

            const connection = (echo.connector as { pusher: Pusher }).pusher
                .connection;
            connection.bind(
                'state_change',
                ({ current }: { current: string }) =>
                    setStates((s) => ({ ...s, [server.host]: current })),
            );

            echo.private(`debug.${appId}`).listen(
                '.debug',
                (e: Omit<Entry, 'id'>) => {
                    if (pausedRef.current) {
                        return;
                    }

                    setEntries((list) =>
                        [{ ...e, id: ++seq.current }, ...list].slice(0, LIMIT),
                    );
                },
            );

            return echo;
        });

        return () => echos.forEach((echo) => echo.disconnect());
    }, [appId, debugKey, serversKey]);

    const needle = search.toLowerCase();
    const shown = entries.filter(
        (e) =>
            !hidden.includes(e.type) &&
            (!needle || JSON.stringify(e).toLowerCase().includes(needle)),
    );

    return (
        <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPaused(!paused)}
                >
                    {paused ? <Play /> : <Pause />}{' '}
                    {paused ? 'Resume' : 'Pause'}
                </Button>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setEntries([])}
                >
                    <Trash2 /> Clear logs
                </Button>
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                    {servers.length === 0 && <span>No server online</span>}
                    {servers.map((s) => (
                        <span key={s.host} className="flex items-center gap-1">
                            <span
                                className={`size-2 rounded-full ${states[s.host] === 'connected' ? 'bg-emerald-500' : 'bg-amber-500'}`}
                                aria-hidden
                            />
                            {s.host}
                            {states[s.host] !== 'connected' &&
                                `: ${states[s.host] ?? 'connecting'}`}
                        </span>
                    ))}
                </div>
                <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search for events"
                    aria-label="Search for events"
                    className="ml-auto h-8 max-w-60"
                />
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="outline" size="sm">
                            <Filter /> Filter
                            {hidden.length > 0 &&
                                ` (${Object.keys(types).length - hidden.length})`}
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuLabel>Show events</DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {Object.entries(types).map(([type, { label }]) => (
                            <DropdownMenuCheckboxItem
                                key={type}
                                checked={!hidden.includes(type)}
                                onSelect={(e) => e.preventDefault()}
                                onCheckedChange={(on) =>
                                    setHidden((h) =>
                                        on
                                            ? h.filter((t) => t !== type)
                                            : [...h, type],
                                    )
                                }
                            >
                                {label}
                            </DropdownMenuCheckboxItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            <EventCreator appId={appId} />

            <div
                className="overflow-x-auto rounded-md border"
                aria-live="polite"
            >
                <table className="w-full text-sm">
                    <thead className="border-b bg-muted/50 text-left text-xs tracking-wide text-muted-foreground uppercase">
                        <tr>
                            <th className="w-36 px-4 py-2 font-medium">
                                Event
                            </th>
                            <th className="px-4 py-2 font-medium">Details</th>
                            <th className="w-32 px-4 py-2 text-right font-medium">
                                Time
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {shown.length === 0 && (
                            <tr>
                                <td
                                    colSpan={3}
                                    className="px-4 py-10 text-center text-muted-foreground"
                                >
                                    {entries.length
                                        ? 'No events match the search or filter.'
                                        : 'Waiting for new events. Open your app, or send one with the event creator.'}
                                </td>
                            </tr>
                        )}
                        {shown.map((e) => (
                            <tr
                                key={e.id}
                                className="border-b align-top last:border-0"
                            >
                                <td className="px-4 py-3">
                                    <Badge
                                        className={`${types[e.type]?.color ?? 'bg-zinc-600'} text-white`}
                                    >
                                        {types[e.type]?.label ?? e.type}
                                    </Badge>
                                </td>
                                <td className="px-4 py-3">
                                    <DetailsCell details={e.details} />
                                </td>
                                <td className="px-4 py-3 text-right whitespace-nowrap text-muted-foreground tabular-nums">
                                    {localTime(e.time)}
                                    {servers.length > 1 && (
                                        <div className="text-xs">
                                            {e.server}
                                        </div>
                                    )}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
