// The categorisation engine (castros-finance docs/04-domain/categorization.md; finance-categorization.json).
// The app has the same rules in lib/domain/categorization/categorize.dart.
import type {
  FinanceCategoryKind,
  FinanceCategoryRule,
  FinanceCategorySource,
  FinanceRuleKind,
  FinanceTransactionType,
} from '../../contracts/index.ts';
import { sum } from '../shared/money.ts';
import { normalizeText } from '../shared/text.ts';

/** `ruleId` is the rule that decided it. */
export type Categorization = { categoryId?: string | undefined; source: FinanceCategorySource; ruleId?: string | undefined };

export const uncategorized: Categorization = { source: 'uncategorized' };

/** Categories the owner can choose for a type. Neutral ones belong to the app. */
export function allowsCategory(type: FinanceTransactionType, kind: FinanceCategoryKind): boolean {
  return (type === 'expense' || type === 'income') && (kind === type || kind === 'activity');
}

/** System categories of the types that are always neutral. */
export function systemCategory(type: FinanceTransactionType, toCreditCard: boolean): string | undefined {
  switch (type) {
    case 'transfer':
      return toCreditCard ? 'cardPayment' : 'transfer';
    case 'investment':
      return 'investment';
    case 'settlement':
      return 'thirdPartySettlement';
    default:
      return undefined;
  }
}

export type CategorizeInput = {
  type: FinanceTransactionType;
  description: string;
  rules: readonly Rule[];
  /** Kind of an active category; undefined for the others. */
  kindOf: (categoryId: string) => FinanceCategoryKind | undefined;
  entityId?: string | undefined;
  /** How many transactions the entity has in each category. */
  entityStats?: Readonly<Record<string, number>> | undefined;
  toCreditCard?: boolean | undefined;
};

/** From the most to the least specific. */
export const LEVELS: readonly FinanceRuleKind[] = ['entityKeyword', 'globalKeyword', 'entityType'];

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export type Rule = { id: string; value: FinanceCategoryRule };

/** Which of two rules of the same level goes first. */
export const beforeRule = (a: Rule, b: Rule) =>
  a.value.priority - b.value.priority ||
  (b.value.keyword?.length ?? 0) - (a.value.keyword?.length ?? 0) ||
  byId(a.id, b.id);

export function categorize({ type, description, rules, kindOf, entityId, entityStats = {}, toCreditCard = false }: CategorizeInput): Categorization {
  const system = systemCategory(type, toCreditCard);
  if (system) return { categoryId: system, source: 'manual' };

  const suits = (categoryId: string) => {
    const kind = kindOf(categoryId);
    return kind !== undefined && allowsCategory(type, kind);
  };
  const text = normalizeText(description);
  const matching = rules.filter(
    ({ value: rule }) =>
      rule.enabled && (rule.transactionType ?? type) === type && suits(rule.categoryId) && applies(rule, entityId, text),
  );
  for (const level of LEVELS) {
    const [best] = matching.filter(({ value }) => value.kind === level).sort(beforeRule);
    if (best) return { categoryId: best.value.categoryId, source: level === 'entityType' ? 'ruleEntity' : 'ruleCompound', ruleId: best.id };
  }

  const uses = Object.entries(entityStats)
    .filter(([id, count]) => count > 0 && suits(id))
    .sort(([idA, a], [idB, b]) => b - a || byId(idA, idB));
  const [top] = uses;
  if (top && top[1] >= 2 && top[1] * 2 >= sum(uses.map(([, count]) => count))) return { categoryId: top[0], source: 'history' };
  return uncategorized;
}

/**
 * What the form suggests. With no description yet, the rules and the history of the entity decide; only if they say
 * nothing, its name is read as if it were the description ("Farmácia A").
 */
export function suggestCategory({ entityName, ...input }: CategorizeInput & { entityName: string }): Categorization {
  const typed = categorize(input);
  return typed.categoryId === undefined && input.description.trim() === '' ? categorize({ ...input, description: entityName }) : typed;
}

const wordsOf = (text: string) => normalizeText(text).split(/[^a-z0-9]+/).filter(Boolean);

/** First word of the description that says something the name of the entity does not; empty if none (RF-FIN-24). */
export function suggestKeyword(description: string, entityName: string): string {
  const known = new Set(wordsOf(entityName));
  return wordsOf(description).find((word) => word.replace(/[^a-z]/g, '').length >= 3 && !known.has(word)) ?? '';
}

/** A keyword is a prefix that starts a word. */
export function keywordMatches(keyword: string, description: string): boolean {
  return startsWord(normalizeText(keyword), normalizeText(description));
}

/** `text` is already normalised. */
function applies(rule: FinanceCategoryRule, entityId: string | undefined, text: string): boolean {
  const sameEntity = rule.kind === 'globalKeyword' || rule.entityId === entityId;
  return sameEntity && (rule.kind === 'entityType' || startsWord(normalizeText(rule.keyword ?? ''), text));
}

function startsWord(keyword: string, text: string): boolean {
  if (!keyword) return false;
  for (let at = text.indexOf(keyword); at >= 0; at = text.indexOf(keyword, at + 1)) {
    if (at === 0 || !/[a-z0-9]/.test(text.charAt(at - 1))) return true;
  }
  return false;
}
