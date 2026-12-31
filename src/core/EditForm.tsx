import type { FormEvent, ReactNode } from 'react';
import { Button } from '../components/ui/button.tsx';
import { useOnline } from './online.ts';
import { useFormFocus } from '../components/useFormFocus.ts';

type Props = {
  /** Times the owner tried to save: the first field that is wrong gets the focus. */
  attempts: number;
  error: string;
  isBusy: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  submitLabel?: string;
  /** What to do about the error, below it. */
  onError?: ReactNode;
  children: ReactNode;
};

/** A form that saves on the server, so only with a connection. */
export function EditForm({ attempts, error, isBusy, onSubmit, onCancel, submitLabel = 'Guardar', onError, children }: Props) {
  const online = useOnline();
  const ref = useFormFocus(attempts);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (online) onSubmit();
  };
  return (
    <form ref={ref} onSubmit={submit} noValidate className="space-y-4">
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. O Hub só guarda com ligação.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      {error && onError}
      {children}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!online || isBusy}>
          {isBusy ? 'A guardar…' : submitLabel}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
