import { Link } from '@tanstack/react-router';
import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { formatCents, formatDay, formatMonth } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { draftOf, isEditable, isPending, isRecordable } from '../../../domain/finance/record.ts';
import { oneTransaction, paymentMethods, recurring } from '../data/finance.ts';
import { changeOf, remove, save, skip, unskip, versionOf } from '../data/ledgerWrites.ts';
import { TYPE_LABELS, UNCATEGORIZED_LABEL } from '../texts.tsx';
import { isVariable, noticeUndo, otherMonth, useAttempt } from './ledger.ts';
import type { LedgerNames } from './names.ts';
import { signedAmount } from './amount.ts';

/** One transaction, over the list. `known` is the one of the list; an address of another one is read apart. */
export function TransactionDetail({
  id,
  known,
  names,
  onClose,
  onEdit,
}: {
  id: string;
  known: FinanceTransaction | undefined;
  names: LedgerNames;
  onClose: () => void;
  onEdit: () => void;
}) {
  // The address opens it, not a trigger, so Radix does not know where the focus was.
  const [opener] = useState(() => document.activeElement);
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener instanceof HTMLElement) opener.focus();
          }}
          className="bg-card fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] space-y-4 overflow-y-auto rounded-t-xl border p-6 shadow-lg outline-none sm:inset-y-0 sm:right-0 sm:left-auto sm:max-h-none sm:w-96 sm:rounded-none"
        >
          {known ? (
            <Body id={id} tx={known} names={names} onClose={onClose} onEdit={onEdit} />
          ) : (
            <ReadBody id={id} names={names} onClose={onClose} onEdit={onEdit} />
          )}
          <Dialog.Close asChild>
            <Button variant="ghost" size="icon" aria-label="Fechar" className="absolute top-3 right-3">
              <X aria-hidden />
            </Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

type BodyProps = { id: string; names: LedgerNames; onClose: () => void; onEdit: () => void };

function ReadBody(props: BodyProps) {
  const { data, failed } = useLive(oneTransaction(props.id));
  if (data) return <Body tx={data} {...props} />;
  const isMissing = data === null || failed;
  return (
    <>
      <Dialog.Title className="pr-10 text-lg font-semibold">Movimento</Dialog.Title>
      <p className="text-muted-foreground text-sm">
        {isMissing ? 'Não foi possível abrir este movimento. Pode ter sido eliminado.' : 'A carregar…'}
      </p>
    </>
  );
}

function Body({ id, tx, names, onClose, onEdit }: BodyProps & { tx: FinanceTransaction }) {
  const { data: methods } = useLive(paymentMethods);
  const { data: templates } = useLive(recurring);
  const title = tx.entityName ?? tx.description;
  const account = names.account(tx.accountId)?.name ?? '—';
  const method = methods?.find(tx.paymentMethodId)?.name;
  const person = names.thirdParty(tx.thirdParty?.thirdPartyId)?.name ?? '—';
  const roundUp = tx.roundUp;
  return (
    <>
      <header className="space-y-1 pr-10">
        <Dialog.Title className="text-lg font-semibold break-words">{title}</Dialog.Title>
        <p className="text-2xl font-semibold tracking-tight">{signedAmount(tx)}</p>
        <p className="flex flex-wrap gap-x-4 text-sm empty:hidden">
          {tx.entityId !== undefined && (
            <Link to="/finance/entidades/$id" params={{ id: tx.entityId }} className="underline underline-offset-4">
              Ver ficha
            </Link>
          )}
          {(tx.type === 'expense' || tx.type === 'income') && (
            <Link to="/finance/regras/nova" search={{ mov: id }} className="underline underline-offset-4">
              Criar regra
            </Link>
          )}
          {tx.thirdParty && (
            <Link to="/finance/terceiros/$id" params={{ id: tx.thirdParty.thirdPartyId }} className="underline underline-offset-4">
              Contas com {person}
            </Link>
          )}
          {tx.recurringId === undefined
            ? tx.status === 'confirmed' &&
              isRecordable(tx.type) && (
                <Link to="/finance/recorrentes/novo" search={{ mov: id }} className="underline underline-offset-4">
                  Repetir todos os meses
                </Link>
              )
            : templates?.find(tx.recurringId) && (
                <Link to="/finance/recorrentes/$id" params={{ id: tx.recurringId }} className="underline underline-offset-4">
                  Ver recorrente
                </Link>
              )}
        </p>
      </header>
      {tx.status === 'pending' && (
        <p className="bg-muted rounded-md p-3 text-sm">Por confirmar: ainda não conta nos saldos.</p>
      )}
      {tx.status === 'skipped' && <p className="bg-muted rounded-md p-3 text-sm">Saltado: não conta nos saldos.</p>}
      <dl className="space-y-3 text-sm">
        {tx.description !== title && <Row label="Descrição">{tx.description}</Row>}
        <Row label="Tipo">{TYPE_LABELS[tx.type]}</Row>
        <Row label="Data">{formatDay(tx.transactionDate)}</Row>
        {tx.accountingMonth !== tx.transactionDate.slice(0, 7) && <Row label="Conta em">{formatMonth(tx.accountingMonth)}</Row>}
        <Row label="Categoria">
          {tx.categoryId === undefined ? UNCATEGORIZED_LABEL : (names.category(tx.categoryId)?.name ?? '—')}
        </Row>
        <Row label={tx.toAccountId ? 'De' : 'Conta'}>{account}</Row>
        {tx.toAccountId && <Row label="Para">{names.account(tx.toAccountId)?.name ?? '—'}</Row>}
        {method && <Row label="Pago com">{method}</Row>}
        {roundUp && <Row label="Round Up">{roundUp.skipped ? 'Sem Round Up' : formatCents(roundUp.cents)}</Row>}
        {tx.thirdParty &&
          (tx.type === 'settlement' ? (
            <Row label="Acerto com">{person}</Row>
          ) : (
            <Row label={`Parte de ${person}`}>{formatCents(tx.thirdParty.shareCents)}</Row>
          ))}
        {tx.notes && (
          <Row label="Notas">
            <span className="whitespace-pre-wrap">{tx.notes}</span>
          </Row>
        )}
        {tx.receiptPending && <Row label="Fatura">Por enviar no telemóvel</Row>}
      </dl>
      {tx.receipt && (
        <a
          href={tx.receipt.webViewLink}
          target="_blank"
          rel="noopener noreferrer"
          className="bg-background hover:bg-accent focus-visible:ring-ring/50 inline-flex h-10 items-center rounded-md border px-4 text-sm font-medium outline-none focus-visible:ring-[3px]"
        >
          Ver fatura
        </a>
      )}
      {/* Starts again when another device changes it. */}
      <Actions key={`${id}/${versionOf(tx)}/${tx.status}`} id={id} tx={tx} onClose={onClose} onEdit={onEdit} />
    </>
  );
}

/** What can be done with it here. The rest belongs to Tech, or to pages of its own. */
function Actions({ id, tx, onClose, onEdit }: Omit<BodyProps, 'names'> & { tx: FinanceTransaction }) {
  const online = useOnline();
  const { data: templates } = useLive(recurring);
  // The same change if the owner presses again after a failure.
  const [change] = useState(() => changeOf({ id, value: tx }));
  const { attempt: act, isBusy, error } = useAttempt(onClose);

  const confirm = async () => {
    const written = await save(change, draftOf(tx));
    const { tx: saved } = written;
    noticeUndo(['Confirmado', saved.entityName ?? saved.description, signedAmount(saved), otherMonth(saved)].filter(Boolean).join(' · '), written);
  };

  const off = !online || isBusy;
  const edits = isEditable(tx);
  const waits = isPending(tx);
  // One of the bridge never belongs to a recurring transaction.
  const isSkipped = tx.status === 'skipped' && tx.recurringId !== undefined;
  if (!edits && !waits && !isSkipped) {
    return (
      <p className="text-muted-foreground text-sm">
        {tx.bridgeEventId === undefined ? 'Este movimento altera-se na app.' : 'Vem da Tech: não se altera aqui.'}
      </p>
    );
  }
  const variable = waits && isVariable(tx, templates);
  return (
    <div className="space-y-2 border-t pt-4">
      {!online && <p className="text-muted-foreground text-sm">Sem ligação. Pode ver, mas não alterar.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <div className="flex flex-wrap gap-2">
        {edits && (
          <>
            <Button disabled={off} onClick={onEdit}>
              Editar
            </Button>
            <Button variant="outline" disabled={off} onClick={() => void act(async () => noticeUndo('Movimento eliminado.', await remove(change)))}>
              Eliminar
            </Button>
          </>
        )}
        {waits && (
          <>
            {variable ? (
              <Button disabled={off} onClick={onEdit}>
                Confirmar…
              </Button>
            ) : (
              <>
                <Button disabled={off} onClick={() => void act(confirm)}>
                  Confirmar
                </Button>
                <Button variant="outline" disabled={off} onClick={onEdit}>
                  Editar e confirmar
                </Button>
              </>
            )}
            <Button variant="outline" disabled={off} onClick={() => void act(async () => noticeUndo('Mês saltado.', await skip(change)))}>
              Saltar este mês
            </Button>
          </>
        )}
        {isSkipped && (
          <Button variant="outline" disabled={off} onClick={() => void act(async () => noticeUndo('De volta aos pendentes.', await unskip(change)))}>
            Voltar a pôr nos pendentes
          </Button>
        )}
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}
