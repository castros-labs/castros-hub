import { AlertDialog as Primitive } from 'radix-ui';
import { useRef, type ReactNode } from 'react';
import { Button } from './button.tsx';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  destructive?: boolean;
  /** More than a sentence: it goes below the description. */
  children?: ReactNode;
  confirmDisabled?: boolean;
};

/** Confirmation dialog (Radix AlertDialog): focus trapped, Escape cancels, focus goes back to where it was. */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, cancelLabel = 'Cancelar', onConfirm, destructive, children, confirmDisabled }: Props) {
  // Radix only gives the focus back to its own trigger, and these dialogs are opened by state.
  const opener = useRef<Element | null>(null);
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Primitive.Content
          onOpenAutoFocus={() => {
            opener.current = document.activeElement;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener.current instanceof HTMLElement) opener.current.focus();
          }}
          className="bg-background fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-h-[85dvh] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-lg border p-6 shadow-lg"
        >
          <Primitive.Title className="text-lg font-semibold">{title}</Primitive.Title>
          <Primitive.Description className="text-muted-foreground text-sm">{description}</Primitive.Description>
          {children}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Primitive.Cancel asChild>
              <Button variant="outline">{cancelLabel}</Button>
            </Primitive.Cancel>
            <Primitive.Action asChild>
              <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm} disabled={confirmDisabled}>
                {confirmLabel}
              </Button>
            </Primitive.Action>
          </div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
