// "Adicionar", "Alterar" and "Apagar" next to the code of a device (RF-TECH-76, 77).
import { useState } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { Modal, ModalForm } from '../../../components/ui/modal.tsx';
import type { TechUnlockCode } from '../../../contracts/index.ts';
import { useAttempt } from '../../../core/attempt.ts';
import { useOnline } from '../../../core/online.ts';
import { saveCode } from '../data/deviceWrites.ts';
import { errorText } from '../status/errors.ts';
import { codeDraft, codeErrors, PIN_TEXT, UnlockCodeFields } from './UnlockCodeFields.tsx';

/** `woId`: the repair that is open, kept with the code. */
export function CodeActions({ deviceId, about, code, woId }: { deviceId: string; about: string; code: TechUnlockCode | undefined; woId?: string }) {
  const online = useOnline();
  const [open, setOpen] = useState<'form' | 'delete'>();
  const { attempt, isBusy, error } = useAttempt(errorText);
  const remove = () =>
    void attempt(async () => {
      await saveCode(deviceId, { shown: code, next: 'remove' }, woId);
      showNotice('Código apagado');
    });
  return (
    <div className="space-y-2 print:hidden">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={!online || isBusy} onClick={() => setOpen('form')}>
          {code ? 'Alterar código' : 'Adicionar código'}
        </Button>
        {code && (
          <Button variant="outline" size="sm" disabled={!online || isBusy} onClick={() => setOpen('delete')}>
            Apagar código
          </Button>
        )}
      </div>
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <Modal open={open === 'form'} onClose={() => setOpen(undefined)}>
        <CodeForm deviceId={deviceId} about={about} code={code} woId={woId} onClose={() => setOpen(undefined)} />
      </Modal>
      <ConfirmDialog
        open={open === 'delete'}
        onOpenChange={(isOpen) => !isOpen && setOpen(undefined)}
        title="Apagar o código?"
        description="O equipamento fica sem código de desbloqueio. Não é possível desfazer."
        confirmLabel="Apagar"
        destructive
        onConfirm={remove}
      />
    </div>
  );
}

function CodeForm({ deviceId, about, code, woId, onClose }: { deviceId: string; about: string; code: TechUnlockCode | undefined; woId: string | undefined; onClose: () => void }) {
  const online = useOnline();
  // The one that it replaces: if another device changes it meanwhile, this one is refused.
  const [shown] = useState(code);
  const [text, setText] = useState(PIN_TEXT);
  const [attempts, setAttempts] = useState(0);
  const { attempt, isBusy, error } = useAttempt(errorText, onClose);
  const errors = codeErrors(text);
  const submit = () => {
    setAttempts(attempts + 1);
    const next = codeDraft(text);
    if (errors.type || errors.value || !next) return;
    void attempt(async () => {
      await saveCode(deviceId, { shown, next }, woId);
      showNotice('Código guardado');
    });
  };
  return (
    <ModalForm
      about={about}
      title="Código de desbloqueio"
      submitLabel="Guardar"
      attempts={attempts}
      isBusy={isBusy}
      disabled={!online}
      error={online ? error : 'Sem ligação. O Hub só guarda com ligação; a app funciona sem rede.'}
      onCancel={onClose}
      onSubmit={submit}
    >
      <UnlockCodeFields value={text} errors={attempts > 0 ? errors : {}} onChange={setText} />
    </ModalForm>
  );
}
