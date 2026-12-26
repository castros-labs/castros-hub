// Rules of accounts, payment methods and categories (RF-FIN-02…05, 07). The app has the same ones in
// lib/domain/setup/setup_rules.dart and lib/application/setup/setup_actions.dart.
import type {
  FinanceAccount,
  FinanceAccountType,
  FinanceCategoryGroup,
  FinanceCategoryKind,
  FinanceCreditCard,
  FinancePaymentMethod,
  FinancePaymentMethodKind,
  FinancePortfolio,
} from '../../contracts/index.ts';
import { cardPeriodOf, statementIdOf } from './accountingMonth.ts';
import { compact, LedgerError, type OpenStatement } from './record.ts';

export const DEFAULT_CLOSING_DAY = 15;
export const DEFAULT_PAYMENT_DAY = 16;

/** Proposed for an account without a buffer (castros-finance docs/07-seed-data.md). */
export const DEFAULT_BUFFER = 50_000;

/** Round Up in the MVP: next euro, ×1 (castros-finance docs/04-domain/round-up.md). */
const ROUND_UP = { stepCents: 100, multiplier: 1 };

const MAX_NAME = 60;
const STEP = 10;

// ---------------------------------------------------------------- accounts

type CardTerms = Omit<FinanceCreditCard, 'openingStatementId'>;

/** What the owner decides about an account. */
export type AccountDraft = Pick<
  FinanceAccount,
  'name' | 'type' | 'institution' | 'openingBalanceCents' | 'openingDate' | 'operationalBufferCents' | 'includeInNetWorth' | 'color'
> & { creditCard?: CardTerms | undefined };

export const draftOf = ({ creditCard, ...account }: FinanceAccount): AccountDraft => ({
  name: account.name,
  type: account.type,
  institution: account.institution,
  openingBalanceCents: account.openingBalanceCents,
  openingDate: account.openingDate,
  operationalBufferCents: account.operationalBufferCents,
  includeInNetWorth: account.includeInNetWorth,
  color: account.color,
  creditCard: creditCard && {
    limitCents: creditCard.limitCents,
    closingDay: creditCard.closingDay,
    paymentDay: creditCard.paymentDay,
    paymentAccountId: creditCard.paymentAccountId,
  },
});

/** What the owner changed, on top of what is stored now: another device may have changed something else meanwhile. */
export function rebased<T extends object>(draft: T, shown: T, stored: T): T {
  const next = { ...stored };
  for (const key of Object.keys(draft) as (keyof T)[]) if (draft[key] !== shown[key]) next[key] = draft[key];
  return next;
}

export function rebasedAccount({ creditCard, ...draft }: AccountDraft, shown: AccountDraft, stored: AccountDraft): AccountDraft {
  const { creditCard: cardShown, ...accountShown } = shown;
  const { creditCard: cardStored, ...accountStored } = stored;
  return {
    ...rebased(draft, accountShown, accountStored),
    creditCard: creditCard && cardShown && cardStored ? rebased(creditCard, cardShown, cardStored) : creditCard,
  };
}

/** Accounts whose cash the Calculadora compares with an operational buffer. */
export const holdsBuffer = (type: FinanceAccountType) => type === 'cash' || type === 'checking' || type === 'broker';

export type PlannedAccount = {
  account: Omit<FinanceAccount, 'balanceCents' | 'order' | 'archived' | 'schemaVersion'>;
  /** What the opening debt adds to each statement. */
  totals: ReadonlyMap<string, number>;
  /** Statement of the opening debt, to be created if it does not exist. */
  opened?: OpenStatement;
};

/**
 * The opening debt of a card is part of the statement of its opening date (RF-FIN-29). It stays there when only the
 * closing day changes, like the purchases.
 */
export function planAccount(id: string, { creditCard: terms, ...draft }: AccountDraft, before: FinanceAccount | undefined, today: string): PlannedAccount {
  if (draft.openingDate > today) throw new LedgerError('openingDateInFuture');
  const type = before?.type ?? draft.type;
  const account = { ...draft, type, operationalBufferCents: holdsBuffer(type) ? draft.operationalBufferCents : undefined };
  if (type !== 'creditCard') return { account, totals: new Map() };
  if (!terms) throw new LedgerError('cardTermsMissing');

  const oldId = before?.creditCard?.openingStatementId;
  const debt = 0 - draft.openingBalanceCents;
  const stays = oldId !== undefined && before?.openingDate === draft.openingDate;
  const period = debt === 0 || stays ? undefined : cardPeriodOf(draft.openingDate, terms);
  const newId = debt === 0 ? undefined : period ? statementIdOf(id, period) : oldId;

  const totals = new Map<string, number>();
  const add = (statement: string | undefined, cents: number) => {
    if (statement !== undefined) totals.set(statement, (totals.get(statement) ?? 0) + cents);
  };
  add(oldId, before?.openingBalanceCents ?? 0);
  add(newId, debt);
  for (const [statement, cents] of totals) if (cents === 0) totals.delete(statement);
  return {
    account: { ...account, creditCard: compact({ ...terms, openingStatementId: newId }) },
    totals,
    ...(period && newId !== undefined && { opened: { id: newId, accountId: id, period } }),
  };
}

// ----------------------------------------------------------------- methods

/** Credit card methods only debit credit card accounts (RF-FIN-05). */
export const allowsKind = (kind: FinancePaymentMethodKind, type: FinanceAccountType) => kind !== 'creditCard' || type === 'creditCard';

export const allowsRoundUp = (type: FinanceAccountType) => type === 'broker' || type === 'checking';

/** Most natural method for an account, chosen in the form. */
export function defaultKind(type: FinanceAccountType): FinancePaymentMethodKind {
  switch (type) {
    case 'cash':
      return 'cash';
    case 'creditCard':
      return 'creditCard';
    case 'checking':
    case 'broker':
      return 'debitCard';
    default:
      return 'transfer';
  }
}

export type MethodDraft = Pick<FinancePaymentMethod, 'name' | 'accountId' | 'kind'> & { roundUp: boolean };

export const methodDraftOf = ({ name, accountId, kind, roundUp }: FinancePaymentMethod): MethodDraft => ({
  name,
  accountId,
  kind,
  roundUp: roundUp?.enabled ?? false,
});

/** Portfolio that collects the Round Up of an account: one per account. */
export const roundUpPortfolioId = (accountId: string) => `roundup-${accountId}`;

/** Turned off, the configuration of the Round Up stays: past ones still point to the same portfolio. */
export function planMethod(
  { roundUp: enabled, ...draft }: MethodDraft,
  { type }: Pick<FinanceAccount, 'type'>,
  before: FinancePaymentMethod | undefined,
): Pick<FinancePaymentMethod, 'name' | 'accountId' | 'kind' | 'roundUp'> {
  if (!allowsKind(draft.kind, type)) throw new LedgerError('cardMethodNeedsCard');
  if (enabled && !allowsRoundUp(type)) throw new LedgerError('roundUpNotAllowed');
  const old = before?.roundUp;
  const destinationPortfolioId = roundUpPortfolioId(draft.accountId);
  const keeps = allowsRoundUp(type) && (enabled || old?.destinationPortfolioId === destinationPortfolioId);
  return {
    ...draft,
    roundUp: keeps
      ? { enabled, stepCents: old?.stepCents ?? ROUND_UP.stepCents, multiplier: old?.multiplier ?? ROUND_UP.multiplier, destinationPortfolioId }
      : undefined,
  };
}

export const roundUpPortfolio = (accountId: string, { name, institution }: FinanceAccount): FinancePortfolio => ({
  // Limit of the contract, in characters and not in UTF-16 units.
  name: [...`Round Up ${name}`].slice(0, MAX_NAME).join(''),
  platformLabel: institution ?? name,
  accountId,
  kind: 'roundUp',
  contributedCents: 0,
  archived: false,
  schemaVersion: 1,
});

// -------------------------------------------------------------- categories

/** The group decides the kind of a category the owner creates. Neutral ones belong to the app. */
export const KIND_OF_GROUP: Record<FinanceCategoryGroup, FinanceCategoryKind> = {
  essentials: 'expense',
  lifestyle: 'expense',
  activities: 'activity',
  income: 'income',
  neutral: 'neutral',
};

// ------------------------------------------------------------------- order

type Placed = { id: string; value: { order: number } };

/** Position for a new item at the end of a list. */
export const nextOrder = (all: readonly Placed[]) => Math.max(0, ...all.map(({ value }) => value.order)) + STEP;

/**
 * The new places when an item goes one up or down among the ones it is shown with; only the ones that change. The order
 * is one sequence for the whole collection, so the others keep their places in it.
 */
export function reordered<T extends Placed>(all: readonly T[], id: string, places: 1 | -1, isShownWith: (item: T) => boolean): Map<string, number> {
  const next = [...all];
  const from = next.findIndex((item) => item.id === id);
  let to = from + places;
  while (next[to] && !isShownWith(next[to] as T)) to += places;
  const [item, other] = [next[from], next[to]];
  if (!item || !other) return new Map();
  next[to] = item;
  next[from] = other;
  return new Map(next.map((each, i) => [each, (i + 1) * STEP] as const).flatMap(([each, order]) => (each.value.order === order ? [] : [[each.id, order]])));
}
