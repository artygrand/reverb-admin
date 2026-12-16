import { Head, router, useForm } from '@inertiajs/react';
import { Copy } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { BarChart } from '@/components/bar-chart';
import { DebugConsole } from '@/components/debug-console';
import type { ServerInfo } from '@/components/debug-console';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { dashboard } from '@/routes';
import { destroy, show, update } from '@/routes/apps';

type RateLimiting = {
    enabled: boolean;
    max_attempts: number;
    decay_seconds: number;
    terminate_on_limit: boolean;
};

type App = {
    id: number;
    name: string;
    key: string;
    secret: string;
    allowed_origins: string[];
    ping_interval: number;
    activity_timeout: number;
    max_message_size: number;
    max_connections: number | null;
    accept_client_events_from: 'members' | 'all' | 'none';
    rate_limiting: RateLimiting | null;
};

type Hour = {
    hour: string;
    connections: number;
    messages_in: number;
    messages_out: number;
    errors: number;
};

type Props = {
    app: App;
    connections: Record<string, number>;
    channels: { name: string; subscriptions: number | null }[];
    channelsError: string | null;
    hourly: Hour[];
    servers: ServerInfo[];
    debugKey: string;
};

const tabs = ['overview', 'console', 'keys', 'settings'] as const;
type Tab = (typeof tabs)[number];
const tabLabels: Record<Tab, string> = {
    overview: 'Overview',
    console: 'Debug console',
    keys: 'Keys',
    settings: 'Settings',
};

function Stat({ label, value }: { label: string; value: number | string }) {
    return (
        <Card className="gap-1 py-4">
            <CardContent className="px-4">
                <div className="text-2xl font-semibold tabular-nums">
                    {value}
                </div>
                <div className="text-sm text-muted-foreground">{label}</div>
            </CardContent>
        </Card>
    );
}

function Overview({ connections, channels, channelsError, hourly }: Props) {
    const total = Object.values(connections).reduce((a, b) => a + b, 0);
    const sum = (field: keyof Hour) =>
        hourly.reduce((a, h) => a + Number(h[field]), 0);

    return (
        <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Connections now" value={total} />
                <Stat
                    label="Peak connections, 24h"
                    value={Math.max(0, ...hourly.map((h) => h.connections))}
                />
                <Stat
                    label="Messages, 24h"
                    value={sum('messages_in') + sum('messages_out')}
                />
                <Stat label="Errors, 24h" value={sum('errors')} />
            </div>

            <Card>
                <CardContent className="grid gap-6 md:grid-cols-3">
                    <BarChart
                        data={hourly}
                        field="connections"
                        label="Peak connections"
                    />
                    <BarChart
                        data={hourly}
                        field="messages_in"
                        label="Messages from clients"
                    />
                    <BarChart
                        data={hourly}
                        field="messages_out"
                        label="Messages to clients"
                    />
                </CardContent>
            </Card>

            <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                    <CardHeader>
                        <CardTitle>Connections by server</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ul className="divide-y text-sm">
                            {Object.keys(connections).length === 0 && (
                                <li className="text-muted-foreground">
                                    No server online
                                </li>
                            )}
                            {Object.entries(connections).map(
                                ([host, count]) => (
                                    <li
                                        key={host}
                                        className="flex justify-between py-2"
                                    >
                                        <span>{host}</span>
                                        <span className="tabular-nums">
                                            {count}
                                        </span>
                                    </li>
                                ),
                            )}
                        </ul>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>Occupied channels</CardTitle>
                        <CardDescription>
                            From the Reverb HTTP API, across all servers
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {channelsError ? (
                            <p className="text-sm text-destructive">
                                Reverb is unreachable: {channelsError}
                            </p>
                        ) : (
                            <ul className="max-h-80 divide-y overflow-auto text-sm">
                                {channels.length === 0 && (
                                    <li className="text-muted-foreground">
                                        No occupied channels
                                    </li>
                                )}
                                {channels.map((c) => (
                                    <li
                                        key={c.name}
                                        className="flex justify-between gap-4 py-2"
                                    >
                                        <span className="font-mono break-all">
                                            {c.name}
                                        </span>
                                        <span className="tabular-nums">
                                            {c.subscriptions ?? ''}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

function Keys({ app, servers }: { app: App; servers: ServerInfo[] }) {
    const server = servers[0] ?? {
        host: 'your-reverb-host',
        port: 443,
        scheme: 'https',
    };
    const env = [
        'BROADCAST_CONNECTION=reverb',
        `REVERB_APP_ID=${app.id}`,
        `REVERB_APP_KEY=${app.key}`,
        `REVERB_APP_SECRET=${app.secret}`,
        `REVERB_HOST=${server.host}`,
        `REVERB_PORT=${server.port}`,
        `REVERB_SCHEME=${server.scheme}`,
    ].join('\n');

    const copy = (text: string) =>
        navigator.clipboard.writeText(text).then(() => toast.success('Copied'));

    return (
        <div className="flex max-w-2xl flex-col gap-4">
            <Card>
                <CardContent className="grid gap-3 text-sm">
                    {(['id', 'key', 'secret'] as const).map((field) => (
                        <div key={field} className="flex items-center gap-3">
                            <span className="w-16 text-muted-foreground">
                                app_{field}
                            </span>
                            <code className="flex-1 font-mono break-all">
                                {String(app[field])}
                            </code>
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Copy app_${field}`}
                                onClick={() => copy(String(app[field]))}
                            >
                                <Copy />
                            </Button>
                        </div>
                    ))}
                </CardContent>
            </Card>
            <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                    <div className="flex flex-col gap-1.5">
                        <CardTitle>.env of the app</CardTitle>
                        <CardDescription>
                            Every server serves every app: point the app at the
                            nearest one
                            {servers.length > 1 &&
                                ` (${servers.map((s) => s.host).join(', ')})`}
                            .
                        </CardDescription>
                    </div>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => copy(env)}
                    >
                        <Copy /> Copy
                    </Button>
                </CardHeader>
                <CardContent>
                    <pre className="overflow-x-auto rounded bg-muted p-3 font-mono text-xs">
                        {env}
                    </pre>
                </CardContent>
            </Card>
        </div>
    );
}

function Settings({ app }: { app: App }) {
    const rate = app.rate_limiting ?? {
        enabled: false,
        max_attempts: 60,
        decay_seconds: 60,
        terminate_on_limit: false,
    };
    const form = useForm({
        name: app.name,
        allowed_origins: app.allowed_origins.join('\n'),
        ping_interval: app.ping_interval,
        activity_timeout: app.activity_timeout,
        max_message_size: app.max_message_size,
        max_connections: app.max_connections ?? '',
        accept_client_events_from: app.accept_client_events_from,
        rate_limiting: rate,
    });

    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        form.transform((data) => ({
            ...data,
            allowed_origins: data.allowed_origins.split(/\s+/).filter(Boolean),
            max_connections:
                data.max_connections === '' ? null : data.max_connections,
        }));
        form.put(update.url(app.id), {
            preserveScroll: true,
            onSuccess: () => toast.success('Saved'),
        });
    };

    const remove = () => {
        if (
            confirm(
                `Delete ${app.name}? Its clients will not be able to connect any more.`,
            )
        ) {
            router.delete(destroy.url(app.id));
        }
    };

    const number = (
        field:
            | 'ping_interval'
            | 'activity_timeout'
            | 'max_message_size'
            | 'max_connections',
        label: string,
        hint: string,
    ) => (
        <div className="grid gap-2">
            <Label htmlFor={field}>{label}</Label>
            <Input
                id={field}
                type="number"
                min={1}
                value={form.data[field]}
                onChange={(e) =>
                    form.setData(
                        field,
                        e.target.value === ''
                            ? ''
                            : (Number(e.target.value) as never),
                    )
                }
            />
            <p className="text-xs text-muted-foreground">{hint}</p>
            <InputError message={form.errors[field]} />
        </div>
    );

    const errors = form.errors as Record<string, string>;

    return (
        <div className="flex max-w-2xl flex-col gap-6">
            <Card>
                <CardContent>
                    <form onSubmit={submit} className="flex flex-col gap-5">
                        <div className="grid gap-2">
                            <Label htmlFor="name">Name</Label>
                            <Input
                                id="name"
                                value={form.data.name}
                                onChange={(e) =>
                                    form.setData('name', e.target.value)
                                }
                                required
                            />
                            <InputError message={form.errors.name} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="allowed_origins">
                                Allowed origins
                            </Label>
                            <Textarea
                                id="allowed_origins"
                                rows={3}
                                value={form.data.allowed_origins}
                                onChange={(e) =>
                                    form.setData(
                                        'allowed_origins',
                                        e.target.value,
                                    )
                                }
                            />
                            <p className="text-xs text-muted-foreground">
                                One host per line, * for any.
                            </p>
                            <InputError
                                message={
                                    errors.allowed_origins ??
                                    errors['allowed_origins.0']
                                }
                            />
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                            {number(
                                'ping_interval',
                                'Ping interval, s',
                                'How often clients ping the server',
                            )}
                            {number(
                                'activity_timeout',
                                'Activity timeout, s',
                                'Wait for a pong before disconnecting',
                            )}
                            {number(
                                'max_message_size',
                                'Max message size, bytes',
                                'Larger messages are rejected',
                            )}
                            {number(
                                'max_connections',
                                'Max connections',
                                'Empty for no limit',
                            )}
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="accept_client_events_from">
                                Accept client events from
                            </Label>
                            <select
                                id="accept_client_events_from"
                                value={form.data.accept_client_events_from}
                                onChange={(e) =>
                                    form.setData(
                                        'accept_client_events_from',
                                        e.target
                                            .value as App['accept_client_events_from'],
                                    )
                                }
                                className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
                            >
                                <option value="members">
                                    Members of private and presence channels
                                </option>
                                <option value="all">Anyone</option>
                                <option value="none">Nobody</option>
                            </select>
                        </div>
                        <fieldset className="flex flex-col gap-4 rounded-md border p-4">
                            <legend className="px-1 text-sm font-medium">
                                Rate limiting
                            </legend>
                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="rate_enabled"
                                    checked={form.data.rate_limiting.enabled}
                                    onCheckedChange={(v) =>
                                        form.setData('rate_limiting', {
                                            ...form.data.rate_limiting,
                                            enabled: v === true,
                                        })
                                    }
                                />
                                <Label htmlFor="rate_enabled">
                                    Limit messages a client may send
                                </Label>
                            </div>
                            <div
                                className={cn(
                                    'grid gap-4 sm:grid-cols-2',
                                    !form.data.rate_limiting.enabled &&
                                        'opacity-50',
                                )}
                            >
                                <div className="grid gap-2">
                                    <Label htmlFor="max_attempts">
                                        Max messages
                                    </Label>
                                    <Input
                                        id="max_attempts"
                                        type="number"
                                        min={1}
                                        disabled={
                                            !form.data.rate_limiting.enabled
                                        }
                                        value={
                                            form.data.rate_limiting.max_attempts
                                        }
                                        onChange={(e) =>
                                            form.setData('rate_limiting', {
                                                ...form.data.rate_limiting,
                                                max_attempts: Number(
                                                    e.target.value,
                                                ),
                                            })
                                        }
                                    />
                                    <InputError
                                        message={
                                            errors['rate_limiting.max_attempts']
                                        }
                                    />
                                </div>
                                <div className="grid gap-2">
                                    <Label htmlFor="decay_seconds">
                                        Per seconds
                                    </Label>
                                    <Input
                                        id="decay_seconds"
                                        type="number"
                                        min={1}
                                        disabled={
                                            !form.data.rate_limiting.enabled
                                        }
                                        value={
                                            form.data.rate_limiting
                                                .decay_seconds
                                        }
                                        onChange={(e) =>
                                            form.setData('rate_limiting', {
                                                ...form.data.rate_limiting,
                                                decay_seconds: Number(
                                                    e.target.value,
                                                ),
                                            })
                                        }
                                    />
                                    <InputError
                                        message={
                                            errors[
                                                'rate_limiting.decay_seconds'
                                            ]
                                        }
                                    />
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="terminate"
                                    disabled={!form.data.rate_limiting.enabled}
                                    checked={
                                        form.data.rate_limiting
                                            .terminate_on_limit
                                    }
                                    onCheckedChange={(v) =>
                                        form.setData('rate_limiting', {
                                            ...form.data.rate_limiting,
                                            terminate_on_limit: v === true,
                                        })
                                    }
                                />
                                <Label htmlFor="terminate">
                                    Disconnect a client over the limit
                                </Label>
                            </div>
                        </fieldset>
                        <p className="text-xs text-muted-foreground">
                            Servers pick up changes within 10 seconds, for new
                            connections.
                        </p>
                        <Button
                            type="submit"
                            disabled={form.processing}
                            className="w-fit"
                        >
                            Save
                        </Button>
                    </form>
                </CardContent>
            </Card>
            <Card className="border-destructive/50">
                <CardHeader>
                    <CardTitle>Delete app</CardTitle>
                    <CardDescription>
                        Its clients and backend lose access within 10 seconds.
                        Metrics stay until they age out.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Button variant="destructive" onClick={remove}>
                        Delete {app.name}
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}

export default function ShowApp(props: Props) {
    const { app, servers, debugKey } = props;
    const [tab, setTab] = useState<Tab>(() => {
        const hash = window.location.hash.slice(1) as Tab;

        return tabs.includes(hash) ? hash : 'overview';
    });

    const open = (t: Tab) => {
        setTab(t);
        history.replaceState(history.state, '', `#${t}`);
    };

    return (
        <>
            <Head title={app.name} />
            <div className="flex flex-col gap-6 p-4 md:p-6">
                <div className="flex flex-wrap items-baseline gap-3">
                    <h1 className="text-2xl font-semibold">{app.name}</h1>
                    <span className="text-sm text-muted-foreground">
                        app id {app.id}
                    </span>
                </div>

                <nav
                    aria-label="App sections"
                    className="flex flex-wrap gap-1 border-b"
                >
                    {tabs.map((t) => (
                        <button
                            key={t}
                            type="button"
                            onClick={() => open(t)}
                            aria-current={tab === t ? 'page' : undefined}
                            className={cn(
                                '-mb-px border-b-2 px-3 py-2 text-sm font-medium transition-colors',
                                tab === t
                                    ? 'border-primary text-foreground'
                                    : 'border-transparent text-muted-foreground hover:text-foreground',
                            )}
                        >
                            {tabLabels[t]}
                        </button>
                    ))}
                </nav>

                {tab === 'overview' && <Overview {...props} />}
                {tab === 'console' && (
                    <DebugConsole
                        appId={app.id}
                        servers={servers}
                        debugKey={debugKey}
                    />
                )}
                {tab === 'keys' && <Keys app={app} servers={servers} />}
                {tab === 'settings' && <Settings key={app.id} app={app} />}
            </div>
        </>
    );
}

ShowApp.layout = (props: Props) => ({
    breadcrumbs: [
        { title: 'Dashboard', href: dashboard() },
        { title: props.app.name, href: show(props.app.id) },
    ],
});
