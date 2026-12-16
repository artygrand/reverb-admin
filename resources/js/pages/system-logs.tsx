import { Head, router } from '@inertiajs/react';
import { Trash2 } from 'lucide-react';
import type React from 'react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import AppLayout from '@/layouts/app-layout';
import LogTable from '@/pages/apps/components/log-table';
import { dashboard } from '@/routes';
import type { ReverbLog } from '@/types';

interface Paginated<T> {
    data: T[];
    current_page: number;
    last_page: number;
    total: number;
    per_page: number;
}

interface Props {
    logs: Paginated<ReverbLog>;
    filter: string | null;
}

export default function SystemLogs({ logs }: Props) {
    const allLogs = logs.data;
    const infoLogs = allLogs.filter((l) => l.type === 'info');
    const errorLogs = allLogs.filter((l) => l.type === 'error');
    const messageLogs = allLogs.filter((l) => l.type === 'message');

    const clearLogs = (type?: string) => {
        router.delete('/system-logs', {
            data: type ? { type } : {},
            preserveScroll: true,
        });
    };

    return (
        <>
            <Head title="Server Logs" />
            <div className="flex h-full flex-1 flex-col gap-6 p-6">
                <div>
                    <h1 className="text-2xl font-bold">Server Logs</h1>
                    <p className="text-sm text-muted-foreground">
                        System-level Reverb server events — {logs.total} total entries
                    </p>
                </div>

                <Tabs defaultValue="all" className="flex flex-1 flex-col">
                    <div className="flex items-center justify-between">
                        <TabsList>
                            <TabsTrigger value="all">
                                All ({allLogs.length})
                            </TabsTrigger>
                            <TabsTrigger
                                value="info"
                                className="text-blue-600 dark:text-blue-400"
                            >
                                Info ({infoLogs.length})
                            </TabsTrigger>
                            <TabsTrigger
                                value="errors"
                                className="text-red-600 dark:text-red-400"
                            >
                                Errors ({errorLogs.length})
                            </TabsTrigger>
                            <TabsTrigger
                                value="messages"
                                className="text-green-600 dark:text-green-400"
                            >
                                Messages ({messageLogs.length})
                            </TabsTrigger>
                        </TabsList>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => clearLogs()}
                            className="text-destructive hover:text-destructive"
                        >
                            <Trash2 className="h-4 w-4" /> Clear all
                        </Button>
                    </div>

                    <TabsContent value="all" className="flex-1 overflow-auto">
                        <LogTable logs={allLogs} />
                    </TabsContent>
                    <TabsContent value="info" className="flex-1 overflow-auto">
                        <LogTable logs={infoLogs} />
                    </TabsContent>
                    <TabsContent value="errors" className="flex-1 overflow-auto">
                        <LogTable logs={errorLogs} />
                    </TabsContent>
                    <TabsContent value="messages" className="flex-1 overflow-auto">
                        <div className="mb-2 flex justify-end">
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => clearLogs('message')}
                                className="text-xs text-muted-foreground"
                            >
                                <Trash2 className="h-3 w-3" /> Clear messages
                            </Button>
                        </div>
                        <LogTable logs={messageLogs} />
                    </TabsContent>
                </Tabs>
            </div>
        </>
    );
}

SystemLogs.layout = (page: React.ReactElement) => (
    <AppLayout
        breadcrumbs={[
            { title: 'Health Check', href: dashboard() },
            { title: 'Server Logs', href: '/system-logs' },
        ]}
    >
        {page}
    </AppLayout>
);
