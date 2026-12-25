// Which total a transaction adds to, and the filters of a month. The same rules as the app
// (lib/domain/ledger/transaction_flow.dart, lib/features/transactions/transaction_filter.dart).
import type { FinanceCategory, FinanceCategoryKind, FinanceThirdParty, FinanceTransaction } from '../../contracts/index.ts';
import { sum } from '../shared/money.ts';
import { normalizeText } from '../shared/text.ts';

/** neutral: transfers, payments, settlements, investments and the bridge. */
export const FLOWS = ['income', 'expense', 'activity', 'neutral'] as const;
export type Flow = (typeof FLOWS)[number];

/** `kind` is the one of its category; undefined while it has none. */
export function flowOf(type: FinanceTransaction['type'], kind: FinanceCategoryKind | undefined): Flow {
  if (kind === 'neutral' || kind === 'activity') return kind;
  return type === 'income' || type === 'expense' ? type : 'neutral';
}

/** The owner's part: what counts in the totals of income, expenses and activities. */
export function ownCents(tx: Pick<FinanceTransaction, 'amountCents' | 'thirdParty'>): number {
  return tx.amountCents - (tx.thirdParty?.shareCents ?? 0);
}

/**
 * What the transactions of a filter add up to: the number of the dashboard that opened the list. Undefined when the
 * filter mixes amounts that are never added up (transfers, or income with expenses).
 */
export function totalOf(transactions: readonly FinanceTransaction[], filter: TransactionFilter): number | undefined {
  const counted = transactions.filter((tx) => tx.status === 'confirmed');
  if (filter.hasRoundUp) return sum(counted.map((tx) => tx.roundUp?.cents ?? 0));
  switch (filter.flow) {
    case 'income':
    case 'expense':
      return sum(counted.map(ownCents));
    case 'activity':
      return sum(counted.map((tx) => (tx.type === 'income' ? ownCents(tx) : -ownCents(tx))));
    default:
      return undefined;
  }
}

/** Value of `categoryId` for "Por categorizar". */
export const UNCATEGORIZED = '';

export type TransactionFilter = {
  text?: string | undefined;
  flow?: Flow | undefined;
  accountId?: string | undefined;
  categoryId?: string | undefined;
  thirdPartyId?: string | undefined;
  hasRoundUp?: boolean | undefined;
};

type Names = {
  category: (id: string | undefined) => FinanceCategory | undefined;
  thirdParty: (id: string | undefined) => FinanceThirdParty | undefined;
};

export function matches(tx: FinanceTransaction, filter: TransactionFilter, names: Names): boolean {
  const category = names.category(tx.categoryId);
  if (filter.flow !== undefined && flowOf(tx.type, category?.kind) !== filter.flow) return false;
  if (filter.hasRoundUp && !((tx.roundUp?.cents ?? 0) > 0)) return false;
  if (filter.accountId !== undefined && tx.accountId !== filter.accountId && tx.toAccountId !== filter.accountId) return false;
  if (filter.categoryId !== undefined && (tx.categoryId ?? UNCATEGORIZED) !== filter.categoryId) return false;
  if (filter.thirdPartyId !== undefined && tx.thirdParty?.thirdPartyId !== filter.thirdPartyId) return false;
  const wanted = normalizeText(filter.text ?? '');
  if (!wanted) return true;
  return [tx.description, tx.entityName, tx.notes, category?.name, names.thirdParty(tx.thirdParty?.thirdPartyId)?.name].some(
    (value) => value !== undefined && normalizeText(value).includes(wanted),
  );
}
