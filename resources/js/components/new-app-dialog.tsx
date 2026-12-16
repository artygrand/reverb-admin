import { Form } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { store } from '@/routes/apps';

export function NewAppDialog() {
    const [open, setOpen] = useState(false);

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button size="sm">
                    <Plus /> New app
                </Button>
            </DialogTrigger>
            <DialogContent>
                <Form
                    {...store.form()}
                    onSuccess={() => setOpen(false)}
                    className="flex flex-col gap-4"
                >
                    {({ processing, errors }) => (
                        <>
                            <DialogHeader>
                                <DialogTitle>New app</DialogTitle>
                                <DialogDescription>
                                    Id, key and secret are generated. Set them
                                    only to move an app that already has
                                    credentials.
                                </DialogDescription>
                            </DialogHeader>

                            <div className="grid gap-2">
                                <Label htmlFor="name">Name</Label>
                                <Input
                                    id="name"
                                    name="name"
                                    required
                                    autoFocus
                                    placeholder="shipping"
                                />
                                <InputError message={errors.name} />
                            </div>

                            <Collapsible className="flex flex-col gap-4">
                                <CollapsibleTrigger asChild>
                                    <Button
                                        type="button"
                                        variant="link"
                                        className="h-auto w-fit p-0"
                                    >
                                        Existing credentials
                                    </Button>
                                </CollapsibleTrigger>
                                <CollapsibleContent className="grid gap-4">
                                    {(['id', 'key', 'secret'] as const).map(
                                        (field) => (
                                            <div
                                                key={field}
                                                className="grid gap-2"
                                            >
                                                <Label htmlFor={field}>
                                                    App {field}
                                                </Label>
                                                <Input
                                                    id={field}
                                                    name={field}
                                                    type={
                                                        field === 'id'
                                                            ? 'number'
                                                            : 'text'
                                                    }
                                                    autoComplete="off"
                                                />
                                                <InputError
                                                    message={errors[field]}
                                                />
                                            </div>
                                        ),
                                    )}
                                </CollapsibleContent>
                            </Collapsible>

                            <DialogFooter>
                                <Button type="submit" disabled={processing}>
                                    Create
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                </Form>
            </DialogContent>
        </Dialog>
    );
}
