// Entities: merchants, employers and brokers (RF-FIN-84…87). What a new name or a merge changes in other documents.
import type { FinanceCategory, FinanceCategoryRule, FinanceEntity, FinanceTransaction } from '../../contracts/index.ts';
import { sum } from '../shared/money.ts';
import { normalizeText } from '../shared/text.ts';
import { ownCents } from './transactions.ts';

export const MAX_NAME = 120;
export const MAX_NOTES = 1000;

type Entry<T> = { id: string; value: T };

/** A name as it is stored: without spaces to spare. */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** False for one that was merged, or is being merged, into another. */
export function isActive(entity: Pick<FinanceEntity, 'deletedAt' | 'mergingInto'>): boolean {
  return !entity.deletedAt && entity.mergingInto === undefined;
}

/** Transactions with a category. The ones without it are not counted (RF-FIN-25). */
export function usesOf(entity: Pick<FinanceEntity, 'categoryStats'>): number {
  return Math.max(0, sum(Object.values(entity.categoryStats ?? {})));
}

/** Search by name, legal name or NIF. */
export function matchesEntity(entity: FinanceEntity, text: string): boolean {
  const wanted = normalizeText(text);
  if (!wanted) return true;
  if (entity.normalizedName.includes(wanted) || normalizeText(entity.legalName ?? '').includes(wanted)) return true;
  const digits = wanted.replace(/\s/g, '');
  return /^\d+$/.test(digits) && (entity.nifs ?? []).some((nif) => nif.includes(digits));
}

/** Whole words, so that "bar a" is not found in "barbearia a". */
const wordsOf = (name: string) => ` ${name.replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

/** Groups of two or more names that are the same or contain each other ("Nome parecido"). */
export function similarGroups<T extends Entry<FinanceEntity>>(entities: readonly T[]): T[][] {
  const names = entities.map(({ value }) => wordsOf(value.normalizedName));
  const groupOf = entities.map((_, i) => i);
  const rootOf = (i: number): number => {
    const parent = groupOf[i] ?? i;
    return parent === i ? i : rootOf(parent);
  };
  names.forEach((a, i) => {
    // A name with only punctuation would be inside all the others.
    if (a.trim() === '') return;
    names.forEach((b, j) => {
      if (i !== j && b.includes(a)) groupOf[rootOf(j)] = rootOf(i);
    });
  });
  const groups = Map.groupBy(entities, (_, i) => rootOf(i));
  return [...groups.values()].filter((group) => group.length > 1);
}

/** The entity that stays, after one or more merges. Undefined when it is gone. */
export function mergedInto(
  id: string,
  find: (id: string) => FinanceEntity | undefined,
): string | undefined {
  const seen = new Set<string>();
  for (let at = id; !seen.has(at); ) {
    seen.add(at);
    const entity = find(at);
    if (!entity) return undefined;
    if (entity.mergingInto === undefined) return entity.deletedAt ? undefined : at;
    at = entity.mergingInto;
  }
  return undefined;
}

type Named = { entityName?: string | undefined; description: string };

/**
 * New name in a transaction or a template. The name is also its description when the owner typed none, so that one
 * changes too; a description that the owner typed stays.
 */
export function renamed({ entityName, description }: Named, name: string): { entityName: string; description?: string } {
  return description === entityName ? { entityName: name, description: name } : { entityName: name };
}

/** The category that a transaction adds to the history of its entity (RF-FIN-25), as in the app. */
export function countedCategory(
  tx: Pick<FinanceTransaction, 'type' | 'status' | 'deletedAt' | 'categoryId'>,
  category: Pick<FinanceCategory, 'kind'> | undefined,
): string | undefined {
  const counts = tx.status === 'confirmed' && !tx.deletedAt && (tx.type === 'expense' || tx.type === 'income');
  return counts && category && category.kind !== 'neutral' ? tx.categoryId : undefined;
}

/** Two rules with the same key are for the same thing. */
export const ruleKey = ({ kind, keyword, transactionType }: FinanceCategoryRule) => [kind, transactionType ?? '', keyword ?? ''].join('/');

/** Rules of the entity that goes: the ones that move, and the ones the entity that stays already has. */
export function mergeRules<T extends Entry<FinanceCategoryRule>>(from: readonly T[], to: readonly T[]): { moved: T[]; repeated: T[] } {
  const known = new Set(to.map(({ value }) => ruleKey(value)));
  return {
    moved: from.filter(({ value }) => !known.has(ruleKey(value))),
    repeated: from.filter(({ value }) => known.has(ruleKey(value))),
  };
}

/** What the entity that stays receives. What it already has is never replaced. */
export function mergeDetails(
  from: FinanceEntity,
  to: FinanceEntity,
): Partial<Pick<FinanceEntity, 'legalName' | 'defaultPaymentMethodId' | 'notes' | 'lastUsedAt'>> {
  const { legalName, defaultPaymentMethodId, notes, lastUsedAt } = from;
  const both = notes && to.notes && notes !== to.notes ? `${to.notes}\n${notes}` : undefined;
  return {
    ...(legalName && !to.legalName && { legalName }),
    ...(defaultPaymentMethodId && !to.defaultPaymentMethodId && { defaultPaymentMethodId }),
    ...(notes && !to.notes && { notes }),
    ...(both && [...both].length <= MAX_NOTES && { notes: both }),
    ...(lastUsedAt && (!to.lastUsedAt || Date.parse(lastUsedAt) > Date.parse(to.lastUsedAt)) && { lastUsedAt }),
  };
}

/** What the owner paid to the entity and received from it: own part, confirmed transactions only. */
export function spentWith(transactions: readonly FinanceTransaction[]): { spent: number; received: number } {
  const total = (type: FinanceTransaction['type']) =>
    sum(
      transactions
        .filter((tx) => tx.type === type && tx.status === 'confirmed')
        .map(ownCents),
    );
  return { spent: total('expense'), received: total('income') };
}
