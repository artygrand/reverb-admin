import { Head, Link } from '@inertiajs/react';
import { Server } from 'lucide-react';
import { BarChart } from '@/components/bar-chart';
import { NewAppDialog } from '@/components/new-app-dialog';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatBytes, formatNumber, timeAgo } from '@/lib/format';
import { dashboard } from '@/routes';
import { show } from '@/routes/apps';

type ServerRow = {
    host: string;
    online: boolean;
    connections: number;
    memory: number;
    started_at: string;
    last_seen_at: string;
    errors: { time: string; app_id: string | null; message: string }[];
};

type AppRow = {
    id: number;
    name: string;
    connections: number;
    peak_connections: number;
    messages: number;
    errors: number;
    last_activity: string | null;
};

type Hour = {
    hour: string;
    connections: number;
    messages_in: number;
    messages_out: number;
    errors: number;
};

function status(app: AppRow) {
    if (app.connections > 0) {
        return <Badge className="bg-emerald-600 text-white">Live</Badge>;
    }

    if (
        app.last_activity &&
        Date.now() - new Date(app.last_activity).getTime() < 7 * 86_400_000
    ) {
        return <Badge variant="secondary">Idle</Badge>;
    }

    return <Badge variant="outline">Unused</Badge>;
}

export default function Dashboard({
    servers,
    apps,
    hourly,
}: {
    servers: ServerRow[];
    apps: AppRow[];
    hourly: Hour[];
}) {
    const names = Object.fromEntries(apps.map((a) => [String(a.id), a.name]));
    const errors = servers
        .flatMap((s) => s.errors.map((e) => ({ ...e, server: s.host })))
        .sort((a, b) => b.time.localeCompare(a.time))
        .slice(0, 20);
    const messages = hourly.map((h) => ({
        ...h,
        messages: h.messages_in + h.messages_out,
    }));

    return (
        <>
            <Head title="Dashboard" />
            <div className="flex flex-col gap-6 p-4 md:p-6">
                <section
                    aria-labelledby="servers"
                    className="flex flex-col gap-3"
                >
                    <h2
                        id="servers"
                        className="text-sm font-medium text-muted-foreground"
                    >
                        Servers
                    </h2>
                    {servers.length === 0 && (
                        <p className="text-sm text-muted-foreground">
                            No Reverb server has reported yet. Start one with{' '}
                            <code>php artisan reverb:start</code>.
                        </p>
                    )}
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {servers.map((s) => (
                            <Card key={s.host} className="gap-3 py-4">
                                <CardHeader className="flex flex-row items-center justify-between px-4">
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        <Server className="size-4 text-muted-foreground" />
                                        {s.host}
                                    </CardTitle>
                                    {s.online ? (
                                        <Badge className="bg-emerald-600 text-white">
                                            Online
                                        </Badge>
                                    ) : (
                                        <Badge variant="destructive">
                                            Offline
                                        </Badge>
                                    )}
                                </CardHeader>
                                <CardContent className="grid grid-cols-3 gap-2 px-4 text-sm">
                                    <div>
                                        <div className="text-2xl font-semibold tabular-nums">
                                            {s.online ? s.connections : '—'}
                                        </div>
                                        <div className="text-muted-foreground">
                                            connections
                                        </div>
                                    </div>
                                    <div>
                                        <div className="text-2xl font-semibold tabular-nums">
                                            {formatBytes(s.memory)}
                                        </div>
                                        <div className="text-muted-foreground">
                                            memory
                                        </div>
                                    </div>
                                    <div>
                                        <div className="font-medium">
                                            {s.online
                                                ? `up ${timeAgo(s.started_at).replace(' ago', '')}`
                                                : timeAgo(s.last_seen_at)}
                                        </div>
                                        <div className="text-muted-foreground">
                                            {s.online ? 'uptime' : 'last seen'}
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                </section>

                <Card>
                    <CardContent className="grid gap-6 md:grid-cols-2">
                        <BarChart
                            data={hourly}
                            field="connections"
                            label="Peak connections, all apps"
                        />
                        <BarChart
                            data={messages}
                            field="messages"
                            label="Messages, all apps"
                        />
                    </CardContent>
                </Card>

                <section aria-labelledby="apps" className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                        <h2
                            id="apps"
                            className="text-sm font-medium text-muted-foreground"
                        >
                            Apps
                        </h2>
                        <NewAppDialog />
                    </div>
                    <Card className="py-0">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="border-b text-left text-muted-foreground">
                                    <tr>
                                        <th className="px-4 py-3 font-medium">
                                            App
                                        </th>
                                        <th className="px-4 py-3 font-medium">
                                            Status
                                        </th>
                                        <th className="px-4 py-3 text-right font-medium">
                                            Connections
                                        </th>
                                        <th className="px-4 py-3 text-right font-medium">
                                            Peak 24h
                                        </th>
                                        <th className="px-4 py-3 text-right font-medium">
                                            Messages 24h
                                        </th>
                                        <th className="px-4 py-3 text-right font-medium">
                                            Errors 24h
                                        </th>
                                        <th className="px-4 py-3 text-right font-medium">
                                            Last activity
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {apps.length === 0 && (
                                        <tr>
                                            <td
                                                colSpan={7}
                                                className="px-4 py-6 text-center text-muted-foreground"
                                            >
                                                No apps yet.
                                            </td>
                                        </tr>
                                    )}
                                    {apps.map((app) => (
                                        <tr
                                            key={app.id}
                                            className="border-b last:border-0 hover:bg-muted/50"
                                        >
                                            <td className="px-4 py-3">
                                                <Link
                                                    href={show(app.id)}
                                                    className="font-medium hover:underline"
                                                >
                                                    {app.name}
                                                </Link>
                                                <span className="ml-2 text-xs text-muted-foreground">
                                                    #{app.id}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3">
                                                {status(app)}
                                            </td>
                                            <td className="px-4 py-3 text-right tabular-nums">
                                                {app.connections}
                                            </td>
                                            <td className="px-4 py-3 text-right tabular-nums">
                                                {app.peak_connections}
                                            </td>
                                            <td className="px-4 py-3 text-right tabular-nums">
                                                {formatNumber(app.messages)}
                                            </td>
                                            <td
                                                className={`px-4 py-3 text-right tabular-nums ${app.errors ? 'text-destructive' : ''}`}
                                            >
                                                {app.errors}
                                            </td>
                                            <td className="px-4 py-3 text-right text-muted-foreground">
                                                {timeAgo(app.last_activity)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                </section>

                {errors.length > 0 && (
                    <section
                        aria-labelledby="errors"
                        className="flex flex-col gap-3"
                    >
                        <h2
                            id="errors"
                            className="text-sm font-medium text-muted-foreground"
                        >
                            Recent errors (since server start)
                        </h2>
                        <Card className="py-0">
                            <ul className="divide-y text-sm">
                                {errors.map((e, i) => (
                                    <li
                                        key={i}
                                        className="flex flex-wrap gap-x-3 px-4 py-2"
                                    >
                                        <span className="text-muted-foreground tabular-nums">
                                            {new Date(e.time).toLocaleString()}
                                        </span>
                                        <span className="text-muted-foreground">
                                            {e.server}
                                        </span>
                                        <span className="font-medium">
                                            {e.app_id
                                                ? (names[e.app_id] ??
                                                  `#${e.app_id}`)
                                                : 'unknown app'}
                                        </span>
                                        <span className="break-all">
                                            {e.message}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    </section>
                )}
            </div>
        </>
    );
}

Dashboard.layout = {
    breadcrumbs: [{ title: 'Dashboard', href: dashboard() }],
};
