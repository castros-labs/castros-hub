import { useBlocker } from '@tanstack/react-router';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';

/** Asks before leaving the page with prices still to save. The filters only change the rest of the address. */
export function LeaveGuard({ isDirty }: { isDirty: boolean }) {
  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => isDirty && (current.pathname !== next.pathname || stableId(current.search) !== stableId(next.search)),
    enableBeforeUnload: () => isDirty,
    withResolver: true,
  });
  return <DropDialog open={blocker.status === 'blocked'} onClose={() => blocker.reset?.()} onDrop={() => blocker.proceed?.()} />;
}

/** The part of a page that is about one. */
const stableId = (search: unknown) => (search as { peca?: string }).peca;

export function DropDialog({ open, onClose, onDrop }: { open: boolean; onClose: () => void; onDrop: () => void }) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(isOpen) => !isOpen && onClose()}
      title="Sair sem guardar?"
      description="Os preços que escreveu perdem-se."
      confirmLabel="Sair sem guardar"
      cancelLabel="Continuar aqui"
      destructive
      onConfirm={onDrop}
    />
  );
}
