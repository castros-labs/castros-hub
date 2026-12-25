import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { cn } from '../../../components/cn.ts';
import { showNotice } from '../../../components/notice.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceAccount, FinanceCategory, FinanceCategoryGroup, FinanceTransaction } from '../../../contracts/index.ts';
import { euroInput, formatCents, formatDate, formatMonth } from '../../../core/i18n/format.ts';
import { useOnline } from '../../../core/online.ts';
import { useToday } from '../../../core/today.ts';
import { cardPeriodOf } from '../../../domain/finance/accountingMonth.ts';
import { allowsCategory, suggestCategory, uncategorized, type Categorization } from '../../../domain/finance/categorize.ts';
import { MAX_NOTES } from '../../../domain/finance/entities.ts';
import { allocatePayment, draftOf, isPending, RECORDABLE, roundUpFor, type Draft, type RecordableType } from '../../../domain/finance/record.ts';
import { shareOf, type ThirdPartyPart } from '../../../domain/finance/share.ts';
import { parseEuros } from '../../../domain/shared/money.ts';
import { normalizeText } from '../../../domain/shared/text.ts';
import type { Doc } from '../data/documents.ts';
import { changeOf, save, skip, versionOf } from '../data/ledgerWrites.ts';
import { GROUP_LABELS, TYPE_LABELS, UNCATEGORIZED_LABEL } from '../texts.tsx';
import { noticeUndo, otherMonth, useAttempt, type Ledger } from './ledger.ts';
import { signedAmount } from './TransactionRow.tsx';

/** What fills the fields, besides the transaction. */
export type Start = {
  type?: RecordableType | undefined;
  amountCents?: number | undefined;
  accountId?: string | undefined;
  toAccountId?: string | undefined;
  description?: string | undefined;
  /** Opens in the amount, ready to be replaced. */
  changesAmount?: boolean | undefined;
};

type Props = {
  ledger: Ledger;
  initial?: Doc<FinanceTransaction>;
  start: Start;
  /** The transaction as it is now; null when it is gone. */
  live?: FinanceTransaction | null | undefined;
  onReload?: () => void;
  onLeave: () => void;
};

const control =
  'border-input bg-background focus-visible:ring-ring/50 aria-invalid:border-destructive h-10 w-full min-w-0 rounded-md border px-3 text-sm outline-none focus-visible:ring-[3px] disabled:opacity-60';

const TRANSFER = 'Transferência';
const WITHDRAWAL = 'Levantamento';
const CARD_PAYMENT = 'Pagamento de cartão';
const SUGGESTED = new Set([TRANSFER, WITHDRAWAL, CARD_PAYMENT]);

type ShareMode = 'all' | 'half' | 'percent' | 'euros';

type Fields = {
  type: RecordableType;
  amount: string;
  date: string;
  entity: string;
  description: string;
  methodId: string;
  accountId: string;
  toAccountId: string;
  /** Chosen by hand: from then on the engine does not change it. */
  picked?: Categorization | undefined;
  personId: string;
  shareMode: ShareMode;
  percent: string;
  euros: string;
  skipRoundUp: boolean;
  notes: string;
};

/** The default method, or the only one there is. */
function firstMethod({ methods, defaultMethodId }: Ledger): string {
  const active = methods.list.filter(({ value }) => !value.archived);
  if (active.some(({ id }) => id === defaultMethodId)) return defaultMethodId ?? '';
  return active.length === 1 ? (active[0]?.id ?? '') : '';
}

function fieldsOf(ledger: Ledger, initial: FinanceTransaction | undefined, start: Start, today: string): Fields {
  const draft = initial && draftOf(initial);
  const amount = start.amountCents ?? draft?.amountCents;
  const part = draft?.part;
  const percent = part && 'percent' in part ? part.percent : undefined;
  return {
    type: draft?.type ?? start.type ?? 'expense',
    amount: amount === undefined ? '' : euroInput(amount),
    date: draft?.date ?? today,
    entity: draft?.entityName ?? '',
    // Empty while it is just the name of the merchant, so changing one changes both.
    description: draft ? (draft.description === draft.entityName ? '' : draft.description) : (start.description ?? ''),
    methodId: draft?.methodId ?? firstMethod(ledger),
    accountId: draft?.accountId ?? start.accountId ?? '',
    toAccountId: draft?.toAccountId ?? start.toAccountId ?? '',
    personId: part?.thirdPartyId ?? '',
    shareMode: part && 'cents' in part ? 'euros' : percent === undefined || percent === 100 ? 'all' : percent === 50 ? 'half' : 'percent',
    percent: percent === undefined ? '' : String(percent),
    euros: part && 'cents' in part ? euroInput(part.cents) : '',
    skipRoundUp: draft?.skipRoundUp ?? false,
    notes: draft?.notes ?? '',
  };
}

/** Undefined while the percentage or the euros are missing. */
function partFrom({ personId: thirdPartyId, shareMode, percent, euros }: Fields): ThirdPartyPart | undefined {
  switch (shareMode) {
    case 'all':
      return { thirdPartyId, percent: 100 };
    case 'half':
      return { thirdPartyId, percent: 50 };
    case 'percent':
      return /^\d+$/.test(percent) ? { thirdPartyId, percent: Number(percent) } : undefined;
    case 'euros': {
      const cents = parseEuros(euros);
      return cents === undefined ? undefined : { thirdPartyId, cents };
    }
  }
}

type FieldName = 'amount' | 'entity' | 'description' | 'method' | 'account' | 'toAccount' | 'date' | 'person' | 'share';
type Errors = Partial<Record<FieldName, string>>;

/** The form of a transaction: records, edits, or confirms a pending one. The app asks for the same (RF-FIN-09, 12, 13, 15). */
export function TransactionForm({ ledger, initial, start, live, onReload, onLeave }: Props) {
  const today = useToday();
  const online = useOnline();
  const form = useRef<HTMLFormElement>(null);
  const namesId = useId();
  // Kept while the page is open: saving again after a lost answer is still the same change.
  const [change] = useState(() => changeOf(initial));
  const [fields, setFields] = useState(() => fieldsOf(ledger, initial?.value, start, today));
  const [hasDetails, setDetails] = useState(initial !== undefined);
  const [attempts, setAttempts] = useState(0);
  const { attempt, isBusy, error: failure } = useAttempt(onLeave);

  const before = initial?.value;
  const pending = before !== undefined && isPending(before);
  /** Had effects already: what did not change keeps what was stored. */
  const stored = pending ? undefined : before;
  const { type } = fields;
  const isTransfer = type === 'transfer';
  const isExpense = type === 'expense';
  /** "Pagar cartão" is a transfer already. */
  const isPayment = !before && start.toAccountId !== undefined;
  const { accounts, methods, categories, people } = ledger;
  const set = (next: Partial<Fields>) => setFields((now) => ({ ...now, ...next }));

  // ---------------------------------------------------------- what it means
  const amountCents = parseEuros(fields.amount);
  const method = isExpense ? methods.find(fields.methodId) : undefined;
  const accountId = isExpense ? (stored?.paymentMethodId === fields.methodId ? stored.accountId : method?.accountId) : fields.accountId;
  const account = accounts.find(accountId);
  const toAccount = isTransfer ? accounts.find(fields.toAccountId) : undefined;
  // One nobody touched is the one of the transaction, even if it has another name by now.
  const isSameEntity = before?.entityId !== undefined && before.entityName === fields.entity;
  const named = normalizeText(fields.entity);
  const entity = ledger.entities.find(({ id, value }) => (isSameEntity ? id === before.entityId : named !== '' && value.normalizedName === named));
  const suggestion = suggestCategory({
    type,
    description: fields.description,
    entityName: fields.entity,
    rules: ledger.rules.list,
    kindOf: (id) => {
      const category = categories.find(id);
      return category?.archived === false ? category.kind : undefined;
    },
    entityId: entity?.id,
    entityStats: entity?.value.categoryStats,
  });
  // By hand, or as it was stored; the engine only fills what has no category.
  const category: Categorization =
    fields.picked ?? (before?.categoryId !== undefined ? { categoryId: before.categoryId, source: before.categorySource } : suggestion);
  const part = fields.personId && !isTransfer ? partFrom(fields) : undefined;

  // --------------------------------------------------------------- checks
  const errors: Errors = {};
  if (fields.amount.trim() === '') errors.amount = 'Indique o valor.';
  else if (amountCents === undefined) errors.amount = 'Valor inválido. Exemplo: 1234,56';
  else if (amountCents === 0) errors.amount = 'O valor tem de ser maior do que zero.';
  if (isTransfer) {
    if (!fields.description.trim()) errors.description = 'Preencha este campo.';
    if (!toAccount) errors.toAccount = 'Escolha a conta.';
    else if (fields.toAccountId === fields.accountId) errors.toAccount = 'Escolha duas contas diferentes.';
  } else if (!fields.entity.trim() && !fields.description.trim()) {
    errors.entity = 'Indique o comerciante ou escreva uma descrição.';
  }
  if (isExpense ? !method : !account) errors[isExpense ? 'method' : 'account'] = isExpense ? 'Escolha o método de pagamento.' : 'Escolha a conta.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date)) errors.date = 'Escolha a data.';
  else if (fields.date > today) errors.date = 'A data não pode ser futura.';
  else if ([account, toAccount].some((used) => used && fields.date < used.openingDate)) errors.date = 'Data anterior à abertura da conta.';
  if (fields.personId && !isTransfer) {
    if (!people.find(fields.personId)) errors.person = 'Escolha outra pessoa.';
    if (!part) errors.share = fields.shareMode === 'euros' ? 'Indique a parte da pessoa.' : 'Indique de 1 a 100.';
    else if ('percent' in part && (part.percent < 1 || part.percent > 100)) errors.share = 'Indique de 1 a 100.';
    else if ('cents' in part && part.cents === 0) errors.share = 'Indique mais do que zero.';
    else if ('cents' in part && amountCents !== undefined && part.cents > amountCents) errors.share = 'Maior do que o movimento.';
  }
  const isWrong = Object.keys(errors).length > 0;
  const shown: Errors = attempts > 0 ? errors : {};
  // Nothing required stays hidden.
  const isIncomplete = isTransfer || Boolean(errors.method ?? errors.account) || (attempts > 0 && Boolean(errors.date ?? errors.person ?? errors.share));
  const showsDetails = hasDetails || isIncomplete;

  useEffect(() => {
    if (attempts > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [attempts]);

  // Another device was first: what is written here would be refused.
  const isOutdated =
    before !== undefined && live !== undefined && !isBusy && (live === null || versionOf(live) !== versionOf(before)) && !change.tried.has(versionOf(live ?? undefined));

  // -------------------------------------------------------------- actions
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setAttempts((count) => count + 1);
    if (isWrong || amountCents === undefined || !online) return;
    const draft: Draft = {
      type,
      amountCents,
      date: fields.date,
      description: fields.description,
      entityName: fields.entity,
      methodId: isExpense ? fields.methodId : undefined,
      accountId: isExpense ? undefined : fields.accountId,
      toAccountId: isTransfer ? fields.toAccountId : undefined,
      category: isTransfer ? uncategorized : category,
      skipRoundUp: fields.skipRoundUp,
      part,
      notes: fields.notes,
    };
    void attempt(async () => {
      const written = await save(change, draft);
      const { tx } = written;
      const name = categories.find(tx.categoryId)?.name ?? UNCATEGORIZED_LABEL;
      const details = pending ? [tx.entityName ?? tx.description, signedAmount(tx)] : before ? [] : [name, signedAmount(tx)];
      const text = [pending ? 'Confirmado' : 'Guardado', ...details, otherMonth(tx)].filter(Boolean).join(' · ');
      // An edit is taken back by editing again.
      if (before && !pending) showNotice(text);
      else noticeUndo(text, written);
    });
  };

  const changeType = (next: RecordableType) => {
    const isSuggested = SUGGESTED.has(fields.description);
    const isCard = accounts.find(fields.accountId)?.type === 'creditCard';
    set({
      type: next,
      picked: undefined,
      ...(next === 'transfer' && isCard && { accountId: '' }),
      ...(next === 'transfer' && !fields.description && { description: TRANSFER }),
      ...(next !== 'transfer' && isSuggested && { description: '' }),
    });
  };
  const changeDestination = (id: string) => {
    const isSuggested = !fields.description || SUGGESTED.has(fields.description);
    set({ toAccountId: id, ...(isSuggested && { description: accounts.find(id)?.creditCard ? CARD_PAYMENT : TRANSFER }) });
  };

  // -------------------------------------------------------------- options
  // Active documents, plus the one already chosen even if it was archived since.
  const usable = <T extends { archived: boolean }>(docs: readonly Doc<T>[], chosen: string | undefined) =>
    docs.filter(({ id, value }) => !value.archived || id === chosen);
  const sources = usable<FinanceAccount>(accounts.list, before?.accountId).filter(({ value }) => !isTransfer || value.type !== 'creditCard');
  const destinations = usable<FinanceAccount>(accounts.list, before?.toAccountId);
  const cash = accounts.list.find(({ value }) => !value.archived && value.type === 'cash');
  const persons = usable(people.list, before?.thirdParty?.thirdPartyId);

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-4">
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. O Hub só guarda com ligação; na app pode registar sem rede.</p>}
      {isOutdated && !failure && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-4 text-sm">
          <p>{live === null ? 'Este movimento foi eliminado noutro aparelho.' : 'Este movimento foi alterado noutro aparelho.'}</p>
          {live !== null && (
            <Button variant="outline" size="sm" onClick={onReload}>
              Ver a versão atual
            </Button>
          )}
        </div>
      )}
      <div role="alert" className="text-destructive flex flex-wrap items-center gap-2 text-sm empty:hidden">
        {failure}
        {failure && isOutdated && live && (
          <Button variant="outline" size="sm" onClick={onReload} className="text-foreground">
            Ver a versão atual
          </Button>
        )}
      </div>

      {!before && !isPayment && (
        <Choice
          label="Tipo"
          options={RECORDABLE.map((value) => [value, TYPE_LABELS[value]] as const)}
          value={type}
          onChange={changeType}
        />
      )}

      <Field label="Valor" error={shown.amount}>
        {(aria) => (
          <span className="relative block">
            <input
              {...aria}
              value={fields.amount}
              onChange={(e) => set({ amount: e.target.value })}
              onFocus={(e) => start.changesAmount && e.target.select()}
              autoFocus={!before || start.changesAmount}
              inputMode="decimal"
              autoComplete="off"
              maxLength={16}
              className={cn(control, 'h-12 pr-8 text-lg font-medium tabular-nums')}
            />
            <span aria-hidden className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center">
              €
            </span>
          </span>
        )}
      </Field>

      {isTransfer && cash && !isPayment && (
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            set({
              toAccountId: cash.id,
              ...(fields.accountId === cash.id && { accountId: '' }),
              ...((!fields.description || SUGGESTED.has(fields.description)) && { description: WITHDRAWAL }),
            })
          }
        >
          {WITHDRAWAL}
        </Button>
      )}

      {!isTransfer && (
        <>
          <Field
            label={isExpense ? 'Comerciante' : 'Quem pagou'}
            error={shown.entity}
            hint={fields.entity.trim() && !entity && !isSameEntity ? 'Novo: é criado ao guardar.' : undefined}
          >
            {(aria) => (
              <input
                {...aria}
                list={namesId}
                value={fields.entity}
                onChange={(e) => set({ entity: e.target.value })}
                autoComplete="off"
                maxLength={80}
                className={control}
              />
            )}
          </Field>
          <datalist id={namesId}>
            {ledger.entities.map(({ id, value }) => (
              <option key={id} value={value.name} />
            ))}
          </datalist>
          <CategoryField
            type={type}
            category={category}
            categories={usable<FinanceCategory>(categories.list, before?.categoryId)}
            onPick={(picked) => set({ picked })}
          />
          <button
            type="button"
            aria-expanded={showsDetails}
            disabled={isIncomplete}
            onClick={() => setDetails(!hasDetails)}
            className="focus-visible:ring-ring/50 text-left text-sm outline-none focus-visible:ring-[3px]"
          >
            <span className="font-medium underline underline-offset-4">{showsDetails ? 'Menos detalhes' : 'Mais detalhes'}</span>
            {!showsDetails && (
              <span className="text-muted-foreground block pt-1">
                {[
                  isExpense ? method?.name : account?.name,
                  fields.date === today ? 'Hoje' : formatDate(fields.date),
                  fields.personId && `por conta de ${people.find(fields.personId)?.name ?? '—'}`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </button>
        </>
      )}

      {showsDetails && (
        <div className="space-y-4">
          <Field label={isTransfer ? 'Descrição' : 'Descrição (opcional com comerciante)'} error={shown.description}>
            {(aria) => (
              <input {...aria} value={fields.description} onChange={(e) => set({ description: e.target.value })} maxLength={120} className={control} />
            )}
          </Field>
          {isExpense ? (
            <Field label="Pago com" error={shown.method}>
              {(aria) => (
                <Select
                  {...aria}
                  value={fields.methodId}
                  options={usable(methods.list, before?.paymentMethodId)}
                  onChange={(methodId) => {
                    set({ methodId });
                    setDetails(true);
                  }}
                />
              )}
            </Field>
          ) : (
            <Field label={isTransfer ? 'Da conta' : 'Conta'} error={shown.account}>
              {(aria) => (
                <Select
                  {...aria}
                  value={fields.accountId}
                  options={sources}
                  onChange={(next) => {
                    set({ accountId: next });
                    setDetails(true);
                  }}
                />
              )}
            </Field>
          )}
          {isTransfer && (
            <Field label="Para a conta" error={shown.toAccount}>
              {(aria) => <Select {...aria} value={fields.toAccountId} options={destinations} onChange={changeDestination} />}
            </Field>
          )}
          <Field label="Data" error={shown.date}>
            {(aria) => (
              <input {...aria} type="date" value={fields.date} max={today} onChange={(e) => set({ date: e.target.value })} className={control} />
            )}
          </Field>
          {method?.roundUp?.enabled && (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={fields.skipRoundUp}
                onChange={(e) => set({ skipRoundUp: e.target.checked })}
                className="mt-0.5 size-4"
              />
              <span>
                Sem Round Up
                <span className="text-muted-foreground block">
                  {roundUpText(
                    amountCents,
                    amountCents === undefined
                      ? 0
                      : (roundUpFor(
                          { amountCents, skipRoundUp: fields.skipRoundUp },
                          method,
                          stored?.paymentMethodId === fields.methodId ? stored : undefined,
                        )?.cents ?? 0),
                  )}
                </span>
              </span>
            </label>
          )}
          {!isTransfer && persons.length > 0 && (
            <div className="space-y-3">
              <Field label="Por conta de" error={shown.person}>
                {(aria) => (
                  <Select
                    {...aria}
                    value={fields.personId}
                    options={persons}
                    empty="Ninguém"
                    onChange={(personId) => {
                      set({ personId });
                      setDetails(true);
                    }}
                  />
                )}
              </Field>
              {fields.personId && <ShareFields fields={fields} error={shown.share} onChange={set} />}
              {part && amountCents !== undefined && (
                <SharePreview part={part} amountCents={amountCents} isExpense={isExpense} name={people.find(fields.personId)?.name ?? '—'} />
              )}
            </div>
          )}
          <Field label="Notas (opcional)">
            {(aria) => (
              <textarea
                {...aria}
                value={fields.notes}
                onChange={(e) => set({ notes: e.target.value })}
                maxLength={MAX_NOTES}
                rows={2}
                className={cn(control, 'h-auto py-2')}
              />
            )}
          </Field>
        </div>
      )}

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

const roundUpText = (amountCents: number | undefined, cents: number) =>
  cents === 0 || amountCents === undefined
    ? 'Nada a arredondar.'
    : `Round Up de ${formatCents(cents)}: saem ${formatCents(amountCents + cents)} da conta.`;

type Aria = { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined };

function Field({ label, error, hint, children }: { label: string; error?: string | undefined; hint?: string | undefined; children: (aria: Aria) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children({ id, 'aria-invalid': error !== undefined, 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && (
        <p id={`${id}-note`} className={cn('text-sm', error ? 'text-destructive' : 'text-muted-foreground')}>
          {note}
        </p>
      )}
    </div>
  );
}

function Select({
  value,
  options,
  empty = 'Escolher…',
  onChange,
  ...aria
}: Aria & { value: string; options: readonly Doc<{ name: string }>[]; empty?: string; onChange: (id: string) => void }) {
  return (
    <select {...aria} value={value} onChange={(e) => onChange(e.target.value)} className={control}>
      <option value="">{empty}</option>
      {options.map(({ id, value: { name } }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
}

function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <div className="flex rounded-md border p-1">
        {options.map(([id, text]) => (
          <label
            key={id}
            className="has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-ring/50 flex h-8 flex-1 cursor-pointer items-center justify-center rounded px-3 text-sm font-medium has-focus-visible:ring-[3px]"
          >
            <input type="radio" name={name} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const GROUPS = Object.keys(GROUP_LABELS) as FinanceCategoryGroup[];

function CategoryField({ type, category, categories, onPick }: { type: RecordableType; category: Categorization; categories: readonly Doc<FinanceCategory>[]; onPick: (picked: Categorization) => void }) {
  const chosen = category.categoryId ?? '';
  const hint = { ruleCompound: 'Escolhida por uma regra.', ruleEntity: 'Escolhida por uma regra.', history: 'Sugerida pelo histórico.', manual: undefined, uncategorized: undefined }[category.source];
  const options = categories.filter(({ id, value }) => id === chosen || allowsCategory(type, value.kind));
  return (
    <Field label="Categoria" hint={hint}>
      {(aria) => (
        <select
          {...aria}
          value={chosen}
          onChange={(e) => onPick(e.target.value ? { categoryId: e.target.value, source: 'manual' } : uncategorized)}
          className={control}
        >
          <option value="">{UNCATEGORIZED_LABEL}</option>
          {GROUPS.map((group) => {
            const own = options.filter(({ value }) => value.group === group);
            return (
              own.length > 0 && (
                <optgroup key={group} label={GROUP_LABELS[group]}>
                  {own.map(({ id, value }) => (
                    <option key={id} value={id}>
                      {value.name}
                    </option>
                  ))}
                </optgroup>
              )
            );
          })}
        </select>
      )}
    </Field>
  );
}

function ShareFields({ fields, error, onChange }: { fields: Fields; error: string | undefined; onChange: (next: Partial<Fields>) => void }) {
  const isEuros = fields.shareMode === 'euros';
  return (
    <>
      <Choice
        label="Parte da pessoa"
        options={[
          ['all', '100%'],
          ['half', '50/50'],
          ['percent', 'Outra %'],
          ['euros', 'Em euros'],
        ]}
        value={fields.shareMode}
        onChange={(shareMode) => onChange({ shareMode })}
      />
      {(isEuros || fields.shareMode === 'percent') && (
        <Field label={isEuros ? 'Parte da pessoa (€)' : 'Parte da pessoa (%)'} error={error}>
          {(aria) => (
            <input
              {...aria}
              value={isEuros ? fields.euros : fields.percent}
              onChange={(e) => onChange(isEuros ? { euros: e.target.value } : { percent: e.target.value.trim() })}
              inputMode={isEuros ? 'decimal' : 'numeric'}
              autoComplete="off"
              maxLength={isEuros ? 16 : 3}
              className={control}
            />
          )}
        </Field>
      )}
    </>
  );
}

/** Whose money it is, before saving it (RF-FIN-15). */
function SharePreview({ part, amountCents, isExpense, name }: { part: ThirdPartyPart; amountCents: number; isExpense: boolean; name: string }) {
  const share = shareOf(part, amountCents);
  if (!share) return null;
  const theirs = formatCents(share.shareCents);
  const own = formatCents(amountCents - share.shareCents);
  return (
    <p className="text-muted-foreground text-sm">
      {isExpense ? `${name} deve-me ${theirs} · gasto meu ${own}` : `Devo ${theirs} a ${name} · receita minha ${own}`}
    </p>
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
