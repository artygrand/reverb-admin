const units = ['B', 'KB', 'MB', 'GB'];

export function formatBytes(bytes: number): string {
    let i = 0;

    while (bytes >= 1024 && i < units.length - 1) {
        bytes /= 1024;
        i++;
    }

    return `${bytes.toFixed(i ? 1 : 0)} ${units[i]}`;
}

export function formatNumber(n: number): string {
    return new Intl.NumberFormat('en', {
        notation: n >= 10_000 ? 'compact' : 'standard',
    }).format(n);
}

export function timeAgo(date: string | null): string {
    if (!date) {
        return 'never';
    }

    const seconds = Math.round((Date.now() - new Date(date).getTime()) / 1000);
    const steps: [number, string][] = [
        [60, 's'],
        [60, 'm'],
        [24, 'h'],
        [Infinity, 'd'],
    ];
    let value = seconds;

    for (const [size, unit] of steps) {
        if (value < size) {
            return `${Math.max(value, 0)}${unit} ago`;
        }

        value = Math.floor(value / size);
    }

    return 'long ago';
}
