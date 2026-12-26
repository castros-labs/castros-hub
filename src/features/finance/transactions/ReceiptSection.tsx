import { Paperclip } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '../../../components/ui/alert-dialog.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { isDriveConfigured, prepareDrive } from '../../../core/drive/access.ts';
import { formatSize } from '../../../core/i18n/format.ts';
import { useOnline } from '../../../core/online.ts';
import { receiptName, takesReceipt } from '../../../domain/finance/receiptPlace.ts';
import { cancelReceipt, chooseReceipt, dropReceipt, sendReceipt, useReceiptJob, type ReceiptJob } from '../receipts/job.ts';

/** The receipt of a transaction that exists: attach, see or remove it (RF-FIN-77, 82, 83). No field changes. */
export function ReceiptSection({ id, tx }: { id: string; tx: FinanceTransaction }) {
  const job = useReceiptJob(id);
  const online = useOnline();
  const isWaiting = tx.receiptPending === true;
  const hasOne = tx.receipt !== undefined || isWaiting;
  const isIdle = !job || job.step === 'ready' || job.step === 'failed';
  const canAttach = !hasOne && takesReceipt(tx) && isDriveConfigured && online && isIdle;
  const isOver = useDroppedFiles(canAttach, (files) => void chooseReceipt(id, files));
  if (!hasOne && !job && !takesReceipt(tx)) return null;
  return (
    <section aria-label="Fatura" className={`space-y-3 border-t pt-4 ${isOver ? 'outline-ring outline-2 outline-offset-4 outline-dashed' : ''}`}>
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {errorOf(job)}
      </p>
      <p role="status" className="text-sm empty:hidden">
        {statusOf(job)}
      </p>
      {hasOne ? (
        <Attached id={id} tx={tx} isOff={!online || !isIdle} />
      ) : job?.step === 'ready' ? (
        <div className="space-y-3 text-sm">
          <p>
            <span className="block break-words">{receiptName(tx)}</span>
            <span className="text-muted-foreground block">
              {[photosText(job.file.photos), formatSize(job.file.bytes.byteLength)].filter(Boolean).join(' · ')}
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button autoFocus disabled={!online} onClick={() => void sendReceipt(id, tx)}>
              Enviar para o Google Drive
            </Button>
            <Button variant="outline" onClick={() => cancelReceipt(id)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        isIdle && takesReceipt(tx) && <Choose isOver={isOver} isOff={!canAttach} onChoose={(files) => void chooseReceipt(id, files)} />
      )}
    </section>
  );
}

const photosText = (photos: number) => (photos === 0 ? '' : photos === 1 ? '1 fotografia' : `${photos} fotografias`);

const errorOf = (job: ReceiptJob | undefined) => (job?.step === 'failed' ? job.reason : job?.step === 'ready' ? job.error : undefined);

function statusOf(job: ReceiptJob | undefined): string | undefined {
  switch (job?.step) {
    case 'preparing':
      return 'A preparar a fatura…';
    case 'sending':
      return 'A enviar para o Google Drive…';
    case 'removing':
      return 'A remover a fatura…';
    default:
      return undefined;
  }
}

function Choose({ isOver, isOff, onChoose }: { isOver: boolean; isOff: boolean; onChoose: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-2">
      <Button variant="outline" disabled={isOff} onClick={() => input.current?.click()}>
        <Paperclip aria-hidden />
        Anexar fatura
      </Button>
      <p className="text-muted-foreground text-sm">
        {!isDriveConfigured ? (
          'O Google Drive ainda não está ligado neste Hub.'
        ) : isOver ? (
          'Largue aqui.'
        ) : (
          <>
            Um PDF ou até 5 fotografias.<span className="hidden sm:inline"> Também pode arrastar para aqui.</span>
          </>
        )}
      </p>
      <input
        ref={input}
        type="file"
        multiple
        // With these, an iPhone turns its photographs into JPEG.
        accept="application/pdf,image/jpeg,image/png"
        aria-label="Ficheiro da fatura"
        hidden
        onChange={({ target }) => {
          const files = [...(target.files ?? [])];
          // The same file can be chosen again.
          target.value = '';
          onChoose(files);
        }}
      />
    </div>
  );
}

function Attached({ id, tx, isOff }: { id: string; tx: FinanceTransaction; isOff: boolean }) {
  const [isAsking, setAsking] = useState(false);
  const { receipt } = tx;
  const canRemove = tx.bridgeEventId === undefined;
  return (
    <div className="space-y-2">
      {tx.receiptPending && <p className="text-sm">Há uma fatura por enviar num telemóvel.</p>}
      <div className="flex flex-wrap gap-2">
        {receipt && (
          <a
            href={receipt.webViewLink}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-background hover:bg-accent focus-visible:ring-ring/50 inline-flex h-10 items-center rounded-md border px-4 text-sm font-medium outline-none focus-visible:ring-[3px]"
          >
            Ver fatura
          </a>
        )}
        {canRemove && (
          <Button
            variant="ghost"
            disabled={isOff || (receipt !== undefined && !isDriveConfigured)}
            onClick={() => {
              // Before the click that may open the window of Google.
              if (receipt) prepareDrive().catch(() => undefined);
              setAsking(true);
            }}
          >
            Remover fatura
          </Button>
        )}
      </div>
      {canRemove && receipt && !isDriveConfigured && (
        <p className="text-muted-foreground text-sm">Para a remover, falta ligar o Google Drive a este Hub.</p>
      )}
      <ConfirmDialog
        open={isAsking}
        onOpenChange={setAsking}
        title="Remover fatura?"
        description={
          receipt
            ? 'O movimento não muda. A fatura vai para o lixo do Google Drive, onde fica 30 dias.'
            : 'O movimento não muda. A fatura ainda está no telemóvel onde foi lida: não será enviada e perde-se.'
        }
        confirmLabel="Remover"
        destructive
        onConfirm={() => void dropReceipt(id, tx)}
      />
    </div>
  );
}

/**
 * Files dropped anywhere while the transaction is open. True while one is over the page. The browser never opens the
 * file in place of the Hub, not even when it is not accepted.
 */
function useDroppedFiles(isAccepted: boolean, onDrop: (files: File[]) => void): boolean {
  const [isOver, setOver] = useState(false);
  const latest = useRef({ isAccepted, onDrop });
  useEffect(() => {
    latest.current = { isAccepted, onDrop };
  });
  useEffect(() => {
    const hasFiles = ({ dataTransfer }: DragEvent) => dataTransfer?.types.includes('Files') ?? false;
    const over = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = latest.current.isAccepted ? 'copy' : 'none';
      setOver(true);
    };
    const leave = (event: DragEvent) => {
      // Out of the window, and not from one element to another.
      if (event.relatedTarget === null) setOver(false);
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setOver(false);
      if (latest.current.isAccepted) latest.current.onDrop([...(event.dataTransfer?.files ?? [])]);
    };
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, []);
  return isOver && isAccepted;
}
