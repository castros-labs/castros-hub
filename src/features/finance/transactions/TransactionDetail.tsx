import { Link } from '@tanstack/react-router';
import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { formatCents, formatDay, formatMonth } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { oneTransaction, paymentMethods } from '../data/finance.ts';
import { TYPE_LABELS, UNCATEGORIZED_LABEL } from '../texts.tsx';
import type { LedgerNames } from './names.ts';
import { signedAmount } from './TransactionRow.tsx';

/** One transaction, over the list. `known` is the one of the list; an address of another one is read apart. */
export function TransactionDetail({
  id,
  known,
  names,
  onClose,
}: {
  id: string;
  known: FinanceTransaction | undefined;
  names: LedgerNames;
  onClose: () => void;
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
          {known ? <Body tx={known} names={names} /> : <ReadBody id={id} names={names} />}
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

function ReadBody({ id, names }: { id: string; names: LedgerNames }) {
  const { data, failed } = useLive(oneTransaction(id));
  if (data) return <Body tx={data} names={names} />;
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

function Body({ tx, names }: { tx: FinanceTransaction; names: LedgerNames }) {
  const { data: methods } = useLive(paymentMethods);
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
        {tx.entityId !== undefined && (
          <Link to="/finance/entidades/$id" params={{ id: tx.entityId }} className="text-sm underline underline-offset-4">
            Ver ficha
          </Link>
        )}
      </header>
      {tx.status === 'pending' && (
        <p className="bg-muted rounded-md p-3 text-sm">Por confirmar: ainda não conta nos saldos. Confirma-se na app.</p>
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
    </>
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
