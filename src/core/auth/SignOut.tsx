import { useState, type ReactElement } from 'react';
import { ConfirmDialog } from '../../components/ui/alert-dialog.tsx';
import { getDb } from '../firebase/app.ts';
import { countUnsyncedWrites } from '../firebase/pendingWrites.ts';
import { signOutOwner } from './session.ts';

const plural = (n: number) => (n === 1 ? '1 alteração' : `${n} alterações`);

/**
 * "Terminar sessão" with the RF-HUB-04 confirmation when something is still waiting to sync.
 * The upload queue joins the count in R1.
 */
export function useSignOut(): { request: () => void; dialog: ReactElement } {
  const [pending, setPending] = useState<number | null>(null);
  const request = () => {
    void countUnsyncedWrites(getDb()).then((count) => (count > 0 ? setPending(count) : signOutOwner()));
  };
  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      onOpenChange={(open) => !open && setPending(null)}
      title="Terminar sessão?"
      description={`Há ${plural(pending ?? 0)} por sincronizar neste dispositivo. Se terminar sessão agora, perdem-se.`}
      confirmLabel="Terminar sessão"
      destructive
      onConfirm={() => void signOutOwner()}
    />
  );
  return { request, dialog };
}
