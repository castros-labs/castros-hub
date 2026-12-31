import { useRef, useState, type FormEvent } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceAccount, FinanceTransaction } from '../../../contracts/index.ts';
import { formatCents, formatDate, formatMonth } from '../../../core/i18n/format.ts';
import { useOnline } from '../../../core/online.ts';
import { cardPeriodOf } from '../../../domain/finance/accountingMonth.ts';
import { allocatePayment, isPending } from '../../../domain/finance/record.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import { changeOf, save, skip, versionOf } from '../data/ledgerWrites.ts';
import type { Learnable } from '../rules/SaveRule.tsx';
import { UNCATEGORIZED_LABEL } from '../texts.tsx';
import { useTransactionFields, type Start } from './formFields.ts';
import { useFormFocus } from '../../../components/useFormFocus.ts';
import { noticeUndo, otherMonth, useAttempt, type Ledger } from './ledger.ts';
import { OutdatedNotice } from './OutdatedNotice.tsx';
import { TransactionFields } from './TransactionFields.tsx';
import { signedAmount } from './amount.ts';

type Props = {
  ledger: Ledger;
  initial?: Doc<FinanceTransaction>;
  start: Start;
  /** The transaction as it is now; null when it is gone. */
  live?: FinanceTransaction | null | undefined;
  onReload?: () => void;
  onLeave: () => void;
  /** Stored, with a category the rules did not know (RF-FIN-24). Instead of `onLeave`. */
  onLearn: (tx: Learnable) => void;
};

/** The form of a transaction: records, edits, or confirms a pending one. The app asks for the same (RF-FIN-09, 12, 13, 15). */
export function TransactionForm({ ledger, initial, start, live, onReload, onLeave, onLearn }: Props) {
  const online = useOnline();
  // Kept while the page is open: saving again after a lost answer is still the same change.
  const [change] = useState(() => changeOf(initial));
  const learnable = useRef<Learnable>(undefined);
  const { attempt, isBusy, error: failure } = useAttempt(() => (learnable.current ? onLearn(learnable.current) : onLeave()));

  const before = initial?.value;
  const pending = before !== undefined && isPending(before);
  const form = useTransactionFields(ledger, { before, start });
  const { today, fields, stored, amountCents, accountId, account, toAccount, suggestion, errors } = form;
  const ref = useFormFocus(form.attempts);

  // Another device was first: what is written here would be refused.
  const isOutdated =
    before !== undefined && live !== undefined && !isBusy && (live === null || versionOf(live) !== versionOf(before)) && !change.tried.has(versionOf(live ?? undefined));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const draft = form.submit();
    if (!draft || !online) return;
    void attempt(async () => {
      const written = await save(change, draft);
      const { tx } = written;
      const { entityId, categoryId } = tx;
      const isKnown = suggestion.ruleId !== undefined && suggestion.categoryId === categoryId;
      const isCorrection = fields.picked !== undefined && categoryId !== before?.categoryId && !isKnown;
      if (isCorrection && entityId !== undefined && categoryId !== undefined) learnable.current = { ...tx, entityId, categoryId };
      const name = ledger.categories.find(categoryId)?.name ?? UNCATEGORIZED_LABEL;
      const details = pending ? [tx.entityName ?? tx.description, signedAmount(tx)] : before ? [] : [name, signedAmount(tx)];
      const text = [pending ? 'Confirmado' : 'Guardado', ...details, otherMonth(tx)].filter(Boolean).join(' · ');
      // An edit is taken back by editing again.
      if (before && !pending) showNotice(text);
      else noticeUndo(text, written);
    });
  };

  return (
    <form ref={ref} onSubmit={submit} noValidate className="space-y-4">
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. O Hub só guarda com ligação; na app pode registar sem rede.</p>}
      <OutdatedNotice isOutdated={isOutdated} isGone={live === null} failure={failure} onReload={onReload} />

      <TransactionFields form={form} />

      {account?.creditCard && !errors.date && (
        <CardMonth
          card={account.creditCard}
          date={fields.date}
          kept={stored?.transactionDate === fields.date && stored.accountId === accountId ? stored.accountingMonth : undefined}
        />
      )}
      {toAccount?.creditCard && amountCents !== undefined && amountCents > 0 && (
        <div className="bg-muted rounded-md p-3 text-sm">
          <p className="font-medium">Para que extratos vai</p>
          <ul>
            {Object.entries(
              allocatePayment({ id: fields.toAccountId, card: toAccount.creditCard }, amountCents, { statements: ledger.statements.list, today }, stored),
            ).map(([id, cents]) => (
              <li key={id}>
                {formatMonth(ledger.statements.find(id)?.accountingMonth ?? cardPeriodOf(today, toAccount.creditCard ?? { closingDay: 1, paymentDay: 1 }).accountingMonth)}
                : {formatCents(cents)}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!online || isBusy || isOutdated}>
          {isBusy ? 'A guardar…' : pending ? 'Confirmar' : 'Guardar'}
        </Button>
        {pending && (
          <Button
            variant="outline"
            disabled={!online || isBusy || isOutdated}
            onClick={() => void attempt(async () => noticeUndo('Mês saltado.', await skip(change)))}
          >
            Saltar este mês
          </Button>
        )}
        <Button variant="ghost" onClick={onLeave}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

/** Month in which a card transaction counts, before saving it (RF-FIN-28). */
function CardMonth({ card, date, kept }: { card: NonNullable<FinanceAccount['creditCard']>; date: string; kept: string | undefined }) {
  const period = cardPeriodOf(date, card);
  return (
    <p className="bg-muted rounded-md p-3 text-sm">
      <span className="font-medium">Conta em {formatMonth(kept ?? period.accountingMonth)}</span>
      {kept === undefined && ` · extrato de ${formatDate(period.start)} a ${formatDate(period.end)}`}
    </p>
  );
}
