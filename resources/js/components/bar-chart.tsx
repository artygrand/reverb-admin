import { formatNumber } from '@/lib/format';

type Point = { hour: string; [key: string]: number | string };

/** Hourly bars, enough for a 24h trend without a charting library. */
export function BarChart({
    data,
    field,
    label,
}: {
    data: Point[];
    field: string;
    label: string;
}) {
    const values = data.map((p) => Number(p[field]));
    const max = Math.max(...values, 1);
    const total = values.reduce((a, b) => a + b, 0);

    return (
        <figure className="flex flex-col gap-2">
            <figcaption className="flex items-baseline justify-between text-sm">
                <span className="text-muted-foreground">{label}</span>
                <span className="font-medium tabular-nums">
                    {formatNumber(
                        field === 'connections'
                            ? Math.max(...values, 0)
                            : total,
                    )}
                </span>
            </figcaption>
            <div
                className="flex h-24 items-end gap-px"
                role="img"
                aria-label={`${label}, last 24 hours`}
            >
                {data.map((p, i) => (
                    <div
                        key={p.hour}
                        title={`${new Date(p.hour).toLocaleString([], { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' })}: ${values[i]}`}
                        className="flex-1 rounded-t-sm bg-primary/70 transition-colors hover:bg-primary"
                        style={{
                            height: `${Math.max((values[i] / max) * 100, values[i] ? 3 : 1)}%`,
                        }}
                    />
                ))}
            </div>
            <div className="flex justify-between text-xs text-muted-foreground">
                <span>24h ago</span>
                <span>now</span>
            </div>
        </figure>
    );
}
