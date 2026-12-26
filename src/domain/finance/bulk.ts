// The same change in several transactions (RF-FIN-88).
import type { FinanceTransaction } from '../../contracts/index.ts';
import { stable } from '../shared/stable.ts';
import { allowsCategory } from './categorize.ts';
import { addEffects, effectsOf, reverse } from './effects.ts';
import { compact, isEditable, LedgerError, type LedgerSetup } from './record.ts';
import { shareOf } from './share.ts';

/** A category, or whose part it is: undefined is nobody. Euros are not the same part in every transaction. */
export type BulkChange = { categoryId: string } | { part: { thirdPartyId: string; percent: number } | undefined };

type Entry = { id: string; value: FinanceTransaction };

/** The other types have a category of their own, and are never shared. */
export const canSelect = (tx: FinanceTransaction) => isEditable(tx) && (tx.type === 'expense' || tx.type === 'income');

/** A category that suits all of them. */
export const suitsAll = (types: Iterable<FinanceTransaction['type']>, kind: Parameters<typeof allowsCategory>[1]) =>
  [...types].every((type) => allowsCategory(type, kind));

/** The transaction with the change; undefined when it is like that already. */
export function changedBy(tx: FinanceTransaction, change: BulkChange): FinanceTransaction | undefined {
  if ('categoryId' in change) {
    return tx.categoryId === change.categoryId ? undefined : { ...tx, categoryId: change.categoryId, categorySource: 'manual' };
  }
  const thirdParty = change.part && shareOf(change.part, tx.amountCents);
  if (change.part && !thirdParty) throw new LedgerError('shareNotPossible');
  return stable(tx.thirdParty) === stable(thirdParty) ? undefined : compact({ ...tx, thirdParty });
}

/** What the change replaced, as it was in `before`. The rest stays as it is now. */
export function restoredFrom(tx: FinanceTransaction, before: FinanceTransaction, change: BulkChange): FinanceTransaction {
  const { categoryId, categorySource, thirdParty } = before;
  return compact('categoryId' in change ? { ...tx, categoryId, categorySource } : { ...tx, thirdParty });
}

export type BulkPlan<T extends Entry> = {
  changes: T[];
  /** Already like that. */
  same: number;
  /** What each person starts to owe, or less when it is negative. Only the ones that change. */
  balances: Map<string, number>;
};

/** What the change does, before it is done. */
export function planChange<T extends Entry>(entries: readonly T[], change: BulkChange, category: LedgerSetup['category']): BulkPlan<T> {
  const changes: T[] = [];
  const balances = new Map<string, number>();
  for (const entry of entries) {
    const next = changedBy(entry.value, change);
    if (!next) continue;
    changes.push(entry);
    const moved = addEffects(reverse(effectsOf(entry.value, category(entry.value.categoryId))), effectsOf(next, category(next.categoryId)));
    for (const { doc, id, value } of moved) {
      if (doc === 'thirdParty') balances.set(id, (balances.get(id) ?? 0) + value);
    }
  }
  return { changes, same: entries.length - changes.length, balances: new Map([...balances].filter(([, cents]) => cents !== 0)) };
}
