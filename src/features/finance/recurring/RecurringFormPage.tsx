import { createLazyRoute } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceRecurring, FinanceTransaction } from '../../../contracts/index.ts';
import { formatDate, monthName } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { isRecordable } from '../../../domain/finance/record.ts';
import { earliest, LAST_DAY, remaining } from '../../../domain/finance/recurring.ts';
import { occurrence } from '../../../domain/finance/recurringTemplate.ts';
import { addMonths, dateIn, dayOf, monthOf } from '../../../domain/shared/dates.ts';
import { oneTransaction } from '../data/finance.ts';
import { recurringChange, saveRecurring } from '../data/recurringWrites.ts';
import { control, Field, type Aria } from '../../../components/fields.tsx';
import { FormPage, Waiting } from '../FormPage.tsx';
import { useLeave } from '../../../core/leave.ts';
import { useTransactionFields } from '../transactions/formFields.ts';
import { useFormFocus } from '../../../components/useFormFocus.ts';
import { useAttempt, useLedger, type Ledger } from '../transactions/ledger.ts';
import { TransactionFields } from '../transactions/TransactionFields.tsx';
import { leftText, type RecurringDoc } from './recurring.ts';

export const NewRoute = createLazyRoute('/finance/recorrentes/novo')({ component: NewRecurringPage });
export const EditRoute = createLazyRoute('/finance/recorrentes/$id/editar')({ component: EditRecurringPage });

function NewRecurringPage() {
  const { mov } = NewRoute.useSearch();
  const { ledger, failed } = useLedger();
  if (!ledger) return <FormPage title="Novo recorrente">{<Waiting failed={failed} />}</FormPage>;
  return mov === undefined ? (
    <FormPage title="Novo recorrente">
      <RecurringForm ledger={ledger} />
    </FormPage>
  ) : (
    <FromTransaction key={mov} id={mov} ledger={ledger} />
  );
}

/** "Repetir todos os meses", from a transaction: its month already has one. */
function FromTransaction({ id, ledger }: { id: string; ledger: Ledger }) {
  const { data: tx, failed } = useLive(oneTransaction(id));
  const isMissing = tx === null || failed;
  return (
    <FormPage title="Novo recorrente">
      {tx && isRecordable(tx.type) ? (
        <RecurringForm ledger={ledger} source={tx} />
      ) : tx || isMissing ? (
        <p className="text-sm">Não foi possível abrir o movimento a repetir.</p>
      ) : (
        <Waiting failed={false} />
      )}
    </FormPage>
  );
}

function EditRecurringPage() {
  const { id } = EditRoute.useParams();
  return <Edit key={id} id={id} />;
}

function Edit({ id }: { id: string }) {
  const { ledger, failed } = useLedger();
  // The form keeps what it started with: another device can change it meanwhile.
  const [shown, setShown] = useState<FinanceRecurring>();
  const live = ledger?.recurring.find(id);
  if (!shown && live) setShown(live);
  return (
    <FormPage title="Editar recorrente">
      {ledger && shown ? (
        <RecurringForm ledger={ledger} before={{ id, value: shown }} />
      ) : ledger ? (
        <p className="text-sm">Este recorrente já não existe.</p>
      ) : (
        <Waiting failed={failed} />
      )}
    </FormPage>
  );
}

type Props = { ledger: Ledger; before?: RecurringDoc; source?: FinanceTransaction };

/** The fields of a transaction, plus when it repeats. */
function RecurringForm({ ledger, before, source }: Props) {
  const online = useOnline();
  const leave = useLeave('/finance/recorrentes');
  const [change] = useState(() => recurringChange(before));
  const { attempt, isBusy, error } = useAttempt(leave);
  // Only fills the fields.
  const [filled] = useState(() =>
    before ? occurrence(before, before.value.nextDueDate, { method: ledger.methods.find(before.value.template.paymentMethodId) }) : source,
  );
  const form = useTransactionFields(ledger, { before: filled, isRecurring: true });
  const ref = useFormFocus(form.attempts);
  const { today } = form;

  const [day, setDay] = useState(() => before?.value.dayOfMonth ?? Math.min(dayOf(source?.transactionDate ?? today), LAST_DAY));
  const [isVariable, setVariable] = useState(before?.value.variableAmount ?? false);
  const [start, setStart] = useState(() => before && monthOf(before.value.nextDueDate));
  const [end, setEnd] = useState(before?.value.endMonth ?? '');
  const after = source && monthOf(source.transactionDate);
  const first = earliest(day, today, before?.value, after);
  // The month that was chosen, unless the day made it impossible.
  const next = start === undefined || start < monthOf(first) ? first : dateIn(start, day);
  const left = remaining(next, end || undefined);
  const endError = left === 0 ? 'Já passou: escolha um mês a partir da próxima vez, ou nenhum.' : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const draft = form.submit();
    if (!draft || endError || !online) return;
    void attempt(async () => {
      const saved = await saveRecurring(change, draft, { day, variableAmount: isVariable, start: monthOf(next), end: end || undefined }, after);
      showNotice(saved.active ? `Guardado · próxima vez ${formatDate(saved.nextDueDate)}` : 'Guardado. Continua parado.');
    });
  };

  return (
    <form ref={ref} onSubmit={submit} noValidate className="space-y-4">
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. O Hub só guarda com ligação.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      {before && <p className="text-muted-foreground text-sm">O que mudar conta para os próximos meses. Os movimentos já criados ficam como estão.</p>}

      <TransactionFields form={form} />

      <fieldset className="space-y-4 border-t pt-4">
        <legend className="sr-only">Quando se repete</legend>
        <Field label="Dia do mês" hint="Até 28, para existir em todos os meses.">
          {(aria) => (
            <select {...aria} value={day} onChange={(e) => setDay(Number(e.target.value))} className={control}>
              {Array.from({ length: LAST_DAY }, (_, index) => (
                <option key={index} value={index + 1}>
                  {index + 1}
                </option>
              ))}
            </select>
          )}
        </Field>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={isVariable} onChange={(e) => setVariable(e.target.checked)} className="mt-0.5 size-4" />
          <span>
            O valor varia
            <span className="text-muted-foreground block">Como a luz ou a água: escreve o valor antes de confirmar.</span>
          </span>
        </label>
        <Field label={before ? 'Próxima vez' : 'Começa em'} hint={`Primeiro movimento a ${formatDate(next)}.`}>
          {(aria) => <MonthSelect aria={aria} value={monthOf(next)} first={monthOf(first)} count={24} onChange={setStart} />}
        </Field>
        <Field label="Termina em" error={endError} hint={left === undefined ? undefined : `${leftText(left)}, com a próxima.`}>
          {(aria) => <MonthSelect aria={aria} value={end} first={monthOf(next)} count={120} empty="Sem fim" onChange={setEnd} />}
        </Field>
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!online || isBusy}>
          {isBusy ? 'A guardar…' : 'Guardar'}
        </Button>
        <Button variant="ghost" onClick={leave}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

/** `count` months from `first` on, by year. One that is chosen and not among them stays in sight. */
function MonthSelect({ aria, value, first, count, empty, onChange }: { aria: Aria; value: string; first: string; count: number; empty?: string; onChange: (month: string) => void }) {
  const months = Array.from({ length: count }, (_, index) => addMonths(first, index));
  if (value && !months.includes(value)) months.push(value);
  const years = Map.groupBy(months.sort(), (month) => month.slice(0, 4));
  return (
    <select {...aria} value={value} onChange={(e) => onChange(e.target.value)} className={control}>
      {empty !== undefined && <option value="">{empty}</option>}
      {[...years].map(([year, own]) => (
        <optgroup key={year} label={year}>
          {own.map((month) => (
            <option key={month} value={month}>
              {monthName(month)} de {year}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
