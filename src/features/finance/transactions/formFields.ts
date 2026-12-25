// What the forms that describe a transaction share: the fields, what they mean and what is wrong with them. A
// transaction uses them, and so does what repeats every month (RF-FIN-09, 12, 13, 15, 18).
import { useEffect, useRef, useState } from 'react';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { euroInput } from '../../../core/i18n/format.ts';
import { useToday } from '../../../core/today.ts';
import { suggestCategory, uncategorized, type Categorization } from '../../../domain/finance/categorize.ts';
import { draftOf, isPending, isRecordable, type Draft, type RecordableType } from '../../../domain/finance/record.ts';
import type { ThirdPartyPart } from '../../../domain/finance/share.ts';
import { parseEuros } from '../../../domain/shared/money.ts';
import { normalizeText } from '../../../domain/shared/text.ts';
import type { Ledger } from './ledger.ts';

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

const TRANSFER = 'Transferência';
export const WITHDRAWAL = 'Levantamento';
export const CARD_PAYMENT = 'Pagamento de cartão';
export const SUGGESTED = new Set([TRANSFER, WITHDRAWAL, CARD_PAYMENT]);

type ShareMode = 'all' | 'half' | 'percent' | 'euros';

export type Fields = {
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
    type: draft && isRecordable(draft.type) ? draft.type : (start.type ?? 'expense'),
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

type Options = {
  /** The transaction that fills the fields. One that is not confirmed yet only fills them. */
  before?: FinanceTransaction | undefined;
  start?: Start;
  /** Without a date, and without what depends on it. Nothing archived can be repeated. */
  isRecurring?: boolean;
};

export type TransactionFieldsState = ReturnType<typeof useTransactionFields>;

export function useTransactionFields(ledger: Ledger, { before, start = {}, isRecurring = false }: Options) {
  const today = useToday();
  const [fields, setFields] = useState(() => fieldsOf(ledger, before, start, today));
  const [attempts, setAttempts] = useState(0);

  /** Had effects already: what did not change keeps what was stored. */
  const stored = before && !isPending(before) && !isRecurring ? before : undefined;
  const { type } = fields;
  const isTransfer = type === 'transfer';
  const isExpense = type === 'expense';
  const { accounts, methods, categories, people } = ledger;
  const set = (next: Partial<Fields>) => setFields((now) => ({ ...now, ...next }));
  /** What was chosen before stays even if it was archived since, but it is not repeated. */
  const kept = <T extends { archived: boolean }>(value: T | undefined) => (isRecurring && value?.archived ? undefined : value);
  const hasAccount = (accountId: string) => kept(accounts.find(accountId)) !== undefined;

  // ---------------------------------------------------------- what it means
  const amountCents = parseEuros(fields.amount);
  const chosen = isExpense ? kept(methods.find(fields.methodId)) : undefined;
  const method = chosen && isRecurring && !hasAccount(chosen.accountId) ? undefined : chosen;
  const accountId = isExpense ? (stored?.paymentMethodId === fields.methodId ? stored.accountId : method?.accountId) : fields.accountId;
  const account = kept(accounts.find(accountId));
  const toAccount = isTransfer ? kept(accounts.find(fields.toAccountId)) : undefined;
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
  if (isRecurring) {
    // Checked as if it were made today.
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date)) errors.date = 'Escolha a data.';
  else if (fields.date > today) errors.date = 'A data não pode ser futura.';
  else if ([account, toAccount].some((used) => used && fields.date < used.openingDate)) errors.date = 'Data anterior à abertura da conta.';
  if (fields.personId && !isTransfer) {
    if (!kept(people.find(fields.personId))) errors.person = 'Escolha outra pessoa.';
    if (!part) errors.share = fields.shareMode === 'euros' ? 'Indique a parte da pessoa.' : 'Indique de 1 a 100.';
    else if ('percent' in part && (part.percent < 1 || part.percent > 100)) errors.share = 'Indique de 1 a 100.';
    else if ('cents' in part && part.cents === 0) errors.share = 'Indique mais do que zero.';
    else if ('cents' in part && amountCents !== undefined && part.cents > amountCents) errors.share = 'Maior do que o movimento.';
  }

  const isWrong = Object.keys(errors).length > 0;

  /** Undefined, with the errors in sight, while something is wrong. */
  const submit = (): Draft | undefined => {
    setAttempts((count) => count + 1);
    if (isWrong || amountCents === undefined) return undefined;
    return {
      type,
      amountCents,
      date: isRecurring ? today : fields.date,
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

  return {
    ledger,
    before,
    start,
    isRecurring,
    today,
    fields,
    set,
    stored,
    type,
    isTransfer,
    isExpense,
    amountCents,
    method,
    accountId,
    account,
    toAccount,
    entity,
    isSameEntity,
    suggestion,
    category,
    part,
    errors,
    attempts,
    submit,
    changeType,
    changeDestination,
  };
}

/** The form, with the first field that is wrong in focus after each attempt. */
export function useFormFocus(attempts: number) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (attempts > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [attempts]);
  return form;
}
