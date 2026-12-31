import { useId, useState } from 'react';
import { cn } from '../../../components/cn.ts';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceAccount, FinanceCategory } from '../../../contracts/index.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { uncategorized, type Categorization } from '../../../domain/finance/categorize.ts';
import { MAX_NOTES } from '../../../domain/finance/entities.ts';
import { RECORDABLE, roundUpFor, type RecordableType } from '../../../domain/finance/record.ts';
import { shareOf, type ThirdPartyPart } from '../../../domain/finance/share.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import { AmountField, Choice, control, Field, Select } from '../../../components/fields.tsx';
import { CategorySelect } from '../fields.tsx';
import { TYPE_LABELS, UNCATEGORIZED_LABEL } from '../texts.tsx';
import { SUGGESTED, WITHDRAWAL, type Fields, type TransactionFieldsState } from './formFields.ts';

/** The fields of `useTransactionFields`. The app asks for the same, in the same order. */
export function TransactionFields({ form }: { form: TransactionFieldsState }) {
  const { ledger, before, start, isRecurring, today, fields, set, stored, type, isTransfer, isExpense } = form;
  const { amountCents, method, account, entity, isSameEntity, category, part, errors, attempts, changeType, changeDestination } = form;
  const { accounts, methods, categories, people } = ledger;
  const namesId = useId();
  const [hasDetails, setDetails] = useState(before !== undefined);
  /** "Pagar cartão" is a transfer already. */
  const isPayment = !before && start.toAccountId !== undefined;
  const shown = attempts > 0 ? errors : {};
  // Nothing required stays hidden.
  const isIncomplete = isTransfer || Boolean(errors.method ?? errors.account) || (attempts > 0 && Boolean(errors.date ?? errors.person ?? errors.share));
  const showsDetails = hasDetails || isIncomplete;

  // Active documents, plus the one already chosen even if it was archived since.
  const usable = <T extends { archived: boolean }>(docs: readonly Doc<T>[], chosen: string | undefined) =>
    docs.filter(({ id, value }) => !value.archived || (id === chosen && !isRecurring));
  const sources = usable<FinanceAccount>(accounts.list, before?.accountId).filter(({ value }) => !isTransfer || value.type !== 'creditCard');
  const destinations = usable<FinanceAccount>(accounts.list, before?.toAccountId);
  const cash = accounts.list.find(({ value }) => !value.archived && value.type === 'cash');
  const persons = usable(people.list, before?.thirdParty?.thirdPartyId);

  const payable = usable(methods.list, before?.paymentMethodId).filter(({ value }) => !isRecurring || accounts.find(value.accountId)?.archived === false);

  return (
    <>
      {!before && !isPayment && (
        <Choice
          label="Tipo"
          options={RECORDABLE.map((value) => [value, TYPE_LABELS[value]] as const)}
          value={type}
          onChange={changeType}
        />
      )}

      <AmountField
        value={fields.amount}
        error={shown.amount}
        autoFocus={!before || start.changesAmount}
        selects={start.changesAmount}
        onChange={(amount) => set({ amount })}
      />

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
            hint={fields.entity.trim() && !entity && !isSameEntity ? (isRecurring ? 'Novo: é criado com o primeiro movimento.' : 'Novo: é criado ao guardar.') : undefined}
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
                  !isRecurring && (fields.date === today ? 'Hoje' : formatDate(fields.date)),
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
                  options={payable}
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
          {!isRecurring && (
            <Field label="Data" error={shown.date}>
              {(aria) => (
                <input {...aria} type="date" value={fields.date} max={today} onChange={(e) => set({ date: e.target.value })} className={control} />
              )}
            </Field>
          )}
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

    </>
  );
}

const roundUpText = (amountCents: number | undefined, cents: number) =>
  cents === 0 || amountCents === undefined
    ? 'Nada a arredondar.'
    : `Round Up de ${formatCents(cents)}: saem ${formatCents(amountCents + cents)} da conta.`;

function CategoryField({ type, category, categories, onPick }: { type: RecordableType; category: Categorization; categories: readonly Doc<FinanceCategory>[]; onPick: (picked: Categorization) => void }) {
  const hint = { ruleCompound: 'Escolhida por uma regra.', ruleEntity: 'Escolhida por uma regra.', history: 'Sugerida pelo histórico.', manual: undefined, uncategorized: undefined }[category.source];
  return (
    <Field label="Categoria" hint={hint}>
      {(aria) => (
        <CategorySelect
          {...aria}
          value={category.categoryId ?? ''}
          types={[type]}
          categories={categories}
          empty={UNCATEGORIZED_LABEL}
          onChange={(categoryId) => onPick(categoryId ? { categoryId, source: 'manual' } : uncategorized)}
        />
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

