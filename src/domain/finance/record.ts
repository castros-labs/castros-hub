// From what the owner typed to the transaction that is stored (RF-FIN-09…16, 18, 28…30, 35, 36). The app has the same
// rules in lib/application/ledger/ledger_actions.dart and lib/domain/ledger/transaction_rules.dart.
import type {
  FinanceAccount,
  FinanceCardStatement,
  FinanceCategory,
  FinanceEntity,
  FinancePaymentMethod,
  FinanceThirdPartyShare,
  FinanceTransaction,
  FinanceTransactionRoundUp,
} from '../../contracts/index.ts';
import { monthOf } from '../shared/dates.ts';
import { normalizeText } from '../shared/text.ts';
import { cardPeriodOf, statementIdOf, type CardPeriod } from './accountingMonth.ts';
import { allowsCategory, systemCategory, type Categorization } from './categorize.ts';
import { roundUpOf } from './roundUp.ts';
import { partOf, shareOf, type ThirdPartyPart } from './share.ts';
import { allocate, billsOf } from './statements.ts';

/** Why a transaction was refused. The pages turn it into text. */
export type LedgerIssue =
  | 'descriptionMissing'
  | 'dateInFuture'
  | 'dateBeforeOpening'
  | 'methodMissing'
  | 'methodNotFound'
  | 'accountNotFound'
  | 'sameAccount'
  | 'cardTransfer'
  | 'categoryNotFound'
  | 'categoryNotAllowed'
  | 'thirdPartyNotFound'
  | 'shareNotPossible'
  | 'directionMissing'
  | 'cardSettlement'
  /** The last month went by already. */
  | 'recurringEnded'
  | 'recurringChanged'
  | 'recurringGone'
  | 'personNameTaken'
  /** Someone with a balance stays in sight. */
  | 'personNotSettled'
  | 'personInUse'
  | 'personGone'
  | 'openingDateInFuture'
  | 'openingDateAfterTransactions'
  | 'cardTermsMissing'
  /** The account of the page, and not one that was chosen in a form. */
  | 'accountGone'
  | 'accountInUse'
  | 'cardMethodNeedsCard'
  | 'roundUpNotAllowed'
  | 'methodGone'
  | 'methodInUse'
  | 'categoryGone'
  | 'systemCategory'
  | 'orderChanged'
  | 'readOnly'
  /** The transaction has one already, or waits for the one of a phone. */
  | 'receiptExists'
  | 'receiptChanged'
  /** Another device changed it after it was shown here. */
  | 'changedMeanwhile'
  /** Another device deleted it. */
  | 'gone';

export class LedgerError extends Error {
  readonly issue: LedgerIssue;
  constructor(issue: LedgerIssue) {
    super(issue);
    this.issue = issue;
  }
}

function refuse(issue: LedgerIssue): never {
  throw new LedgerError(issue);
}

/** Types of the form of the transactions. A settlement has its own; investments arrive later. */
export const RECORDABLE = ['expense', 'income', 'transfer'] as const;
export type RecordableType = (typeof RECORDABLE)[number];

export const isRecordable = (type: FinanceTransaction['type']): type is RecordableType => RECORDABLE.some((known) => known === type);

/** Bridge transactions are corrected in Tech; pending ones are confirmed, not edited. */
export const isEditable = (tx: FinanceTransaction) =>
  tx.bridgeEventId === undefined && tx.status === 'confirmed' && !tx.deletedAt && tx.type !== 'investment';

/** Waiting to be confirmed or skipped (RF-FIN-18). */
export const isPending = (tx: FinanceTransaction) =>
  tx.bridgeEventId === undefined && tx.status === 'pending' && !tx.deletedAt && isRecordable(tx.type);

/** What the owner typed. `methodId` belongs to an expense, `accountId` to the other types. */
export type Draft = {
  type: RecordableType | 'settlement';
  amountCents: number;
  date: string;
  /** May be empty when there is an entity: its name is stored instead. */
  description: string;
  /** Merchant or payer. A name that does not exist yet creates the entity (RF-FIN-11). */
  entityName: string;
  methodId?: string | undefined;
  accountId?: string | undefined;
  toAccountId?: string | undefined;
  category: Categorization;
  skipRoundUp: boolean;
  /** "Por conta de" in an expense or income; who the settlement is with, always at 100%. */
  part?: ThirdPartyPart | undefined;
  /** Settlements only: money received or paid. */
  direction?: FinanceTransaction['direction'];
  notes: string;
};

/** What a stored transaction says, to record it again. */
export function draftOf(tx: FinanceTransaction): Draft {
  if (tx.type === 'investment') return refuse('readOnly');
  return {
    type: tx.type,
    amountCents: tx.amountCents,
    date: tx.transactionDate,
    description: tx.description,
    entityName: tx.entityName ?? '',
    methodId: tx.paymentMethodId,
    accountId: tx.accountId,
    toAccountId: tx.toAccountId,
    category: { categoryId: tx.categoryId, source: tx.categorySource },
    skipRoundUp: tx.roundUp?.skipped ?? false,
    part: tx.thirdParty && partOf(tx.thirdParty),
    direction: tx.direction,
    notes: tx.notes ?? '',
  };
}

/**
 * What the owner did not touch follows the stored transaction: a merchant can be renamed or merged, and a note added
 * on the phone, while the form is open. None of that makes a new version.
 */
export function rebase(draft: Draft, shown: FinanceTransaction, stored: FinanceTransaction): Draft {
  const was = draftOf(shown);
  const is = draftOf(stored);
  return {
    ...draft,
    entityName: draft.entityName === was.entityName ? is.entityName : draft.entityName,
    description: draft.description === was.description ? is.description : draft.description,
    notes: draft.notes === was.notes ? is.notes : draft.notes,
  };
}

export type Find<T> = (id: string | undefined) => T | undefined;

/** The documents a transaction depends on. */
export type LedgerSetup = {
  today: string;
  account: Find<FinanceAccount>;
  method: Find<FinancePaymentMethod>;
  category: Find<FinanceCategory>;
  hasThirdParty: (id: string) => boolean;
  /** At least the ones of the card that is paid. */
  statements: readonly { id: string; value: FinanceCardStatement }[];
  /** The entity with this name, whatever the case and the accents. */
  entityNamed: (name: string) => { id: string; name: string } | undefined;
  /** Id for an entity that does not exist yet. */
  newEntityId: string;
};

/** A statement that may not exist yet, to create together with what goes into it. */
export type OpenStatement = { id: string; accountId: string; period: CardPeriod };

export type Recorded = { tx: FinanceTransaction; statement?: OpenStatement | undefined; newEntity?: FinanceEntity | undefined };

/** Without the keys that have no value: they are not part of the document. */
export function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => item !== undefined)) as T;
}

/**
 * `before` had effects, so what did not change keeps what was stored: new card or Round Up terms never move what is
 * already recorded. `origin` is a pending one: it only gives its links, and everything is calculated now. `known` is
 * the entity of a recurring template.
 */
export function record(draft: Draft, setup: LedgerSetup, from: { before?: FinanceTransaction; origin?: FinanceTransaction; known?: KnownEntity | undefined } = {}): Recorded {
  const { before } = from;
  const stored = before ?? from.origin;
  // The type stays: another type is another transaction.
  const type = stored?.type ?? draft.type;
  const isExpense = type === 'expense';
  const isTransfer = type === 'transfer';
  const isSettlement = type === 'settlement';

  const { entityId, entityName, newEntity } = isTransfer || isSettlement ? {} : entityOf(draft, setup, from.known ?? stored);
  const description = draft.description.trim() || (entityName ?? '');
  if (!description) refuse('descriptionMissing');

  // An expense is paid with a method, which names the account. A method that moved to another account later does not
  // move the expenses it already paid.
  if (isExpense && draft.methodId === undefined) refuse('methodMissing');
  const method = isExpense ? setup.method(draft.methodId) : undefined;
  if (isExpense && !method) refuse('methodNotFound');
  const sameMethod = before !== undefined && isExpense && before.paymentMethodId === draft.methodId;
  const accountId = isExpense ? (sameMethod ? before.accountId : method?.accountId) : draft.accountId;
  const account = setup.account(accountId);
  if (!account || accountId === undefined) return refuse('accountNotFound');

  const toAccountId = isTransfer ? draft.toAccountId : undefined;
  const toAccount = setup.account(toAccountId);
  if (isTransfer) {
    if (!toAccount) refuse('accountNotFound');
    if (toAccountId === accountId) refuse('sameAccount');
    // Money goes to a card (a payment), never out of it: that would be a loan with its own fees.
    if (account.type === 'creditCard') refuse('cardTransfer');
  }
  const direction = isSettlement ? (draft.direction ?? before?.direction) : before?.direction;
  if (isSettlement) {
    if (!direction) refuse('directionMissing');
    // It would be a loan too, or a payment that no statement knows about.
    if (account.type === 'creditCard') refuse('cardSettlement');
  }
  const thirdParty = isTransfer ? undefined : thirdPartyOf(draft, setup, before, isSettlement);

  if (draft.date > setup.today) refuse('dateInFuture');
  if (draft.date < account.openingDate || (toAccount && draft.date < toAccount.openingDate)) refuse('dateBeforeOpening');

  const paidCard = toAccount?.creditCard;
  const payments =
    paidCard && toAccountId !== undefined
      ? allocatePayment({ id: toAccountId, card: paidCard }, draft.amountCents, setup, before)
      : undefined;

  const system = systemCategory(type, paidCard !== undefined);
  const categoryId = system ?? draft.category.categoryId;
  const sameCategory = stored !== undefined && stored.categoryId === categoryId;
  if (categoryId !== undefined && !system) {
    const category = setup.category(categoryId);
    // Its kind decides the effects.
    if (!category) return refuse('categoryNotFound');
    if (!sameCategory && !allowsCategory(type, category.kind)) refuse('categoryNotAllowed');
  }

  // Month and statement are kept unless the date or the account changed.
  const sameMonth = before !== undefined && before.transactionDate === draft.date && before.accountId === accountId;
  const period = !sameMonth && account.creditCard ? cardPeriodOf(draft.date, account.creditCard) : undefined;
  const statementId = sameMonth ? before.statementId : period && statementIdOf(accountId, period);
  let statement = period && statementId !== undefined ? { id: statementId, accountId, period } : undefined;
  if (paidCard && toAccountId !== undefined && payments) {
    // A payment may leave credit in a statement in progress that has nothing yet.
    const open = cardPeriodOf(setup.today, paidCard);
    const id = statementIdOf(toAccountId, open);
    if (id in payments) statement = { id, accountId: toAccountId, period: open };
  }

  const tx: FinanceTransaction = {
    type,
    status: 'confirmed',
    transactionDate: draft.date,
    accountingMonth: sameMonth ? before.accountingMonth : (period?.accountingMonth ?? monthOf(draft.date)),
    description,
    entityId,
    entityName,
    categoryId,
    categorySource: sameCategory ? stored.categorySource : system ? 'manual' : draft.category.source,
    amountCents: draft.amountCents,
    accountId,
    paymentMethodId: isExpense ? draft.methodId : undefined,
    toAccountId,
    direction,
    statementId,
    statementPayments: payments,
    roundUp: method && roundUpFor(draft, method, sameMethod ? before : undefined),
    thirdParty,
    recurringId: stored?.recurringId,
    warrantyId: stored?.warrantyId,
    receipt: stored?.receipt,
    receiptPending: stored?.receiptPending,
    notes: draft.notes.trim() || undefined,
    schemaVersion: 1,
  };
  return { tx: compact(tx), statement, newEntity };
}

type KnownEntity = Pick<FinanceTransaction, 'entityId' | 'entityName'>;

/** A name nobody touched keeps the entity it had, even if it was renamed since. */
function entityOf(draft: Draft, setup: LedgerSetup, stored: KnownEntity | undefined) {
  const name = draft.entityName.trim().replace(/\s+/g, ' ');
  if (!name) return {};
  if (stored?.entityId !== undefined && stored.entityName === name) return { entityId: stored.entityId, entityName: name };
  const found = setup.entityNamed(name);
  if (found) return { entityId: found.id, entityName: found.name };
  const newEntity: FinanceEntity = { name, normalizedName: normalizeText(name), schemaVersion: 1 };
  return { entityId: setup.newEntityId, entityName: name, newEntity };
}

/** The part of the other person. A settlement is all theirs, and stays with who it was made with. */
function thirdPartyOf(draft: Draft, setup: LedgerSetup, before: FinanceTransaction | undefined, isSettlement: boolean): FinanceThirdPartyShare | undefined {
  const knownId = before?.thirdParty?.thirdPartyId;
  let { part } = draft;
  if (isSettlement) part = { thirdPartyId: knownId ?? part?.thirdPartyId ?? refuse('thirdPartyNotFound'), percent: 100 };
  if (!part) return undefined;
  if (part.thirdPartyId !== knownId && !setup.hasThirdParty(part.thirdPartyId)) refuse('thirdPartyNotFound');
  return shareOf(part, draft.amountCents) ?? refuse('shareNotPossible');
}

/** Nothing changed that decides the Round Up → what was applied stays, even if the terms are different now. */
export function roundUpFor(
  { amountCents, skipRoundUp }: Pick<Draft, 'amountCents' | 'skipRoundUp'>,
  { roundUp: terms }: FinancePaymentMethod,
  before: FinanceTransaction | undefined,
): FinanceTransactionRoundUp | undefined {
  if (before && before.amountCents === amountCents && (before.roundUp?.skipped ?? false) === skipRoundUp) return before.roundUp;
  if (!terms?.enabled) return undefined;
  return {
    cents: roundUpOf(amountCents, 'expense', terms, skipRoundUp),
    skipped: skipRoundUp,
    portfolioId: terms.destinationPortfolioId,
  };
}

type PaidCard = { id: string; card: NonNullable<FinanceAccount['creditCard']> };

/**
 * How a payment is split among the statements of the card (RF-FIN-30). An edit that changes neither the amount nor
 * the card keeps what was stored.
 */
export function allocatePayment(
  { id, card }: PaidCard,
  amountCents: number,
  { statements, today }: Pick<LedgerSetup, 'statements' | 'today'>,
  before?: FinanceTransaction,
): Record<string, number> {
  const stored = before?.statementPayments;
  if (stored && before.toAccountId === id && before.amountCents === amountCents) return stored;
  const bills = billsOf(id, card.paymentDay, statements, today, stored);
  return allocate(amountCents, bills, statementIdOf(id, cardPeriodOf(today, card)));
}

/**
 * Fields that move a number, or decide whether they do. The rules refuse a change of one of these that does not
 * follow the stored version (firebase/firestore.rules); the app has the same list.
 */
const VERSIONED = [
  'type',
  'status',
  'transactionDate',
  'accountingMonth',
  'categoryId',
  'amountCents',
  'accountId',
  'toAccountId',
  'direction',
  'statementId',
  'statementPayments',
  'roundUp',
  'thirdParty',
  'deletedAt',
] as const satisfies readonly (keyof FinanceTransaction)[];

export const needsVersion = (changed: Iterable<string>) => {
  const fields: ReadonlySet<string> = new Set(VERSIONED);
  return [...changed].some((field) => fields.has(field));
};
