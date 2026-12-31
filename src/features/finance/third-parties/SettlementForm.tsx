import { useState, type FormEvent } from 'react';
import { cn } from '../../../components/cn.ts';
import { showNotice } from '../../../components/notice.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceThirdParty, FinanceTransaction } from '../../../contracts/index.ts';
import { euroInput } from '../../../core/i18n/format.ts';
import { useOnline } from '../../../core/online.ts';
import { useToday } from '../../../core/today.ts';
import { uncategorized } from '../../../domain/finance/categorize.ts';
import { MAX_NOTES } from '../../../domain/finance/entities.ts';
import { balanceAfter, type Direction } from '../../../domain/finance/thirdParties.ts';
import { parseEuros } from '../../../domain/shared/money.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import { changeOf, save, versionOf } from '../data/ledgerWrites.ts';
import { AmountField, Choice, control, Field, Select } from '../../../components/fields.tsx';
import { thirdPartyBalance } from '../texts.tsx';
import { signedAmount } from '../transactions/amount.ts';
import { useFormFocus } from '../../../components/useFormFocus.ts';
import { noticeUndo, useAttempt, type Ledger } from '../transactions/ledger.ts';
import { OutdatedNotice } from '../transactions/OutdatedNotice.tsx';

export const settlementWith = (name: string) => `Acerto com ${name}`;

type Props = {
  ledger: Ledger;
  personId: string;
  person: FinanceThirdParty;
  initial?: Doc<FinanceTransaction>;
  /** The settlement as it is now; null when it is gone. */
  live?: FinanceTransaction | null | undefined;
  onReload?: () => void;
  onLeave: () => void;
};

type Errors = { amount?: string; account?: string; date?: string };

/** Money received from a person, or paid to them (RF-FIN-16). It starts with what settles the balance. */
export function SettlementForm({ ledger, personId, person, initial, live, onReload, onLeave }: Props) {
  const online = useOnline();
  const today = useToday();
  const { attempt, isBusy, error: failure } = useAttempt(onLeave);
  const [change] = useState(() => changeOf(initial));
  const before = initial?.value;
  const balance = person.balanceCents;

  // Never a card: it would be a loan too, or a payment that no statement knows about.
  const accounts = ledger.accounts.list.filter(({ id, value }) => id === before?.accountId || (!value.archived && value.type !== 'creditCard'));
  const [direction, setDirection] = useState<Direction>(before?.direction ?? (balance < 0 ? 'out' : 'in'));
  const [amount, setAmount] = useState(() => (before ? euroInput(before.amountCents) : balance === 0 ? '' : euroInput(Math.abs(balance))));
  const [accountId, setAccountId] = useState(() => {
    const usual = ledger.methods.find(ledger.defaultMethodId)?.accountId;
    const known = before?.accountId ?? accounts.find(({ id }) => id === usual)?.id;
    return known ?? (accounts.length === 1 ? (accounts[0]?.id ?? '') : '');
  });
  const [date, setDate] = useState(before?.transactionDate ?? today);
  const [notes, setNotes] = useState(before?.notes ?? '');
  const [attempts, setAttempts] = useState(0);
  const ref = useFormFocus(attempts);

  const cents = parseEuros(amount);
  const account = accounts.find(({ id }) => id === accountId)?.value;
  const errors: Errors = {};
  if (amount.trim() === '') errors.amount = 'Indique o valor.';
  else if (cents === undefined) errors.amount = 'Valor inválido. Exemplo: 1234,56';
  else if (cents === 0) errors.amount = 'O valor tem de ser maior do que zero.';
  if (!account) errors.account = 'Escolha a conta.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date = 'Escolha a data.';
  else if (date > today) errors.date = 'A data não pode ser futura.';
  else if (account && date < account.openingDate) errors.date = 'Data anterior à abertura da conta.';
  const shown = attempts > 0 ? errors : {};

  const isOutdated =
    before !== undefined && live !== undefined && !isBusy && (live === null || versionOf(live) !== versionOf(before)) && !change.tried.has(versionOf(live ?? undefined));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setAttempts((count) => count + 1);
    if (Object.keys(errors).length > 0 || cents === undefined || !online) return;
    void attempt(async () => {
      const written = await save(change, {
        type: 'settlement',
        amountCents: cents,
        date,
        description: before?.description ?? settlementWith(person.name),
        entityName: '',
        accountId,
        category: uncategorized,
        skipRoundUp: false,
        part: { thirdPartyId: personId, percent: 100 },
        direction,
        notes,
      });
      if (before) showNotice('Guardado');
      else noticeUndo(`Guardado · ${signedAmount(written.tx)}`, written);
    });
  };

  return (
    <form ref={ref} onSubmit={submit} noValidate className="space-y-4">
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. O Hub só guarda com ligação; na app pode registar sem rede.</p>}
      <OutdatedNotice isOutdated={isOutdated} isGone={live === null} failure={failure} onReload={onReload} />
      <Choice
        label="Quem pagou"
        options={[
          ['in', 'Recebi'],
          ['out', 'Paguei'],
        ]}
        value={direction}
        onChange={setDirection}
      />
      <AmountField value={amount} error={shown.amount} autoFocus={!before} selects={!before} onChange={setAmount} />
      <Field label={direction === 'in' ? 'Entra na conta' : 'Sai da conta'} error={shown.account}>
        {(aria) => <Select {...aria} value={accountId} options={accounts} onChange={setAccountId} />}
      </Field>
      <Field label="Data" error={shown.date}>
        {(aria) => <input {...aria} type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={control} />}
      </Field>
      <Field label="Notas (opcional)">
        {(aria) => (
          <textarea {...aria} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={MAX_NOTES} rows={2} className={cn(control, 'h-auto py-2')} />
        )}
      </Field>
      {cents !== undefined && cents > 0 && (
        <p className="bg-muted rounded-md p-3 text-sm">
          Depois deste acerto: <strong className="font-medium">{thirdPartyBalance(balanceAfter(balance, { direction, amountCents: cents }, before))}</strong>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!online || isBusy || isOutdated}>
          {isBusy ? 'A guardar…' : 'Guardar'}
        </Button>
        <Button variant="ghost" onClick={onLeave}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
