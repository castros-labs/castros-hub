import { Dialog as Primitive } from 'radix-ui';
import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import { useFormFocus } from '../useFormFocus.ts';
import { Button } from './button.tsx';

/**
 * A question with more than a sentence (Radix Dialog): focus trapped, Escape closes, focus goes back to where it was. A
 * click outside does not close it, because what was typed would be lost. What is inside can change while it is open.
 */
export function Modal({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  // Radix only gives the focus back to its own trigger, and these are opened by state.
  const opener = useRef<Element | null>(null);
  return (
    <Primitive.Root open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Primitive.Content
          aria-describedby={undefined}
          onInteractOutside={(event) => event.preventDefault()}
          onOpenAutoFocus={() => {
            opener.current = document.activeElement;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            // The card that opened it may be in another column by now.
            const target = opener.current?.isConnected ? opener.current : document.querySelector('main');
            if (target instanceof HTMLElement) target.focus();
          }}
          className="bg-background fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border p-6 shadow-lg outline-none"
        >
          {children}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

/** `about`: what the question is about, above it. */
export const ModalTitle = ({ about, children }: { about?: string | undefined; children: ReactNode }) => (
  <Primitive.Title className="text-lg font-semibold break-words">
    {about && <span className="text-muted-foreground block text-sm font-normal">{about} </span>}
    {children}
  </Primitive.Title>
);

type FormProps = {
  about?: string | undefined;
  title: string;
  submitLabel: string;
  cancelLabel?: string | undefined;
  onSubmit: () => void;
  onCancel: () => void;
  isBusy: boolean;
  disabled?: boolean | undefined;
  error: string;
  /** How many times it was submitted: each one puts the first wrong field in focus. */
  attempts?: number;
  destructive?: boolean;
  /** Another thing to do, on the left. */
  extra?: ReactNode;
  children?: ReactNode;
};

export function ModalForm({ about, title, submitLabel, cancelLabel = 'Cancelar', onSubmit, onCancel, isBusy, disabled, error, attempts = 0, destructive, extra, children }: FormProps) {
  const ref = useFormFocus(attempts);
  // The dialog opened before the form had what it needed: nothing in it could take the focus.
  useEffect(() => {
    if (document.activeElement?.role === 'dialog') ref.current?.querySelector<HTMLElement>('input, select, textarea, button')?.focus();
  }, [ref]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!disabled && !isBusy) onSubmit();
  };
  return (
    <form ref={ref} onSubmit={submit} noValidate className="space-y-4">
      <ModalTitle about={about}>{title}</ModalTitle>
      {children}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
        {extra && <div className="flex flex-col sm:mr-auto">{extra}</div>}
        <Button variant="outline" onClick={onCancel} disabled={isBusy}>
          {cancelLabel}
        </Button>
        <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={disabled || isBusy} className="h-auto min-h-10 whitespace-normal">
          {isBusy ? 'A guardar…' : submitLabel}
        </Button>
      </div>
    </form>
  );
}
