// Managing the categorisation rules (RF-FIN-24, 26): their order, which are for the same thing, and what they would do
// to transactions that are stored already. The engine is in categorize.ts.
import type { FinanceCategoryKind, FinanceCategoryRule, FinanceRuleKind, FinanceTransaction } from '../../contracts/index.ts';
import { beforeRule, suggestCategory, type Categorization, type Rule } from './categorize.ts';
import { ruleKey } from './entities.ts';
import { isEditable } from './record.ts';

export const MAX_KEYWORD = 60;
/** A shorter keyword catches too many words. */
export const SHORT_KEYWORD = 3;

/** Of a new rule. The app uses the same ones (lib/application/categorization/rules_actions.dart). */
export const PRIORITIES: Readonly<Record<FinanceRuleKind, number>> = { entityKeyword: 10, globalKeyword: 20, entityType: 50 };
const STEP = 10;

/** An entity has one rule for each type: two of them never catch the same transaction, so their order says nothing. */
export const hasOrder = (kind: FinanceRuleKind) => kind !== 'entityType';

export const ofLevel = (rules: readonly Rule[], kind: FinanceRuleKind): Rule[] =>
  rules.filter(({ value }) => value.kind === kind).sort(beforeRule);

/** Two rules with the same one are for the same thing, whatever the category. */
export const identityOf = (rule: FinanceCategoryRule) => `${rule.entityId ?? ''}/${ruleKey(rule)}`;

/** The new priorities of its level when a rule goes one place up or down. Only the ones that change. */
export function moved(rules: readonly Rule[], id: string, places: 1 | -1): Map<string, number> {
  const kind = rules.find((rule) => rule.id === id)?.value.kind;
  if (kind === undefined) return new Map();
  const level = ofLevel(rules, kind);
  const from = level.findIndex((rule) => rule.id === id);
  const [rule, other] = [level[from], level[from + places]];
  if (!rule || !other) return new Map();
  level[from + places] = rule;
  level[from] = other;
  return new Map(
    level.map((item, i) => [item, (i + 1) * STEP] as const).flatMap(([item, priority]) => (item.value.priority === priority ? [] : [[item.id, priority]])),
  );
}

type KindOf = (categoryId: string) => FinanceCategoryKind | undefined;
type Entry = { id: string; value: FinanceTransaction };

/** What the rules alone say about a stored transaction. The history is only a suggestion, so it does not count here. */
function decide({ type, description, entityId, entityName = '' }: FinanceTransaction, rules: readonly Rule[], kindOf: KindOf): Categorization {
  // A description left empty is stored as the name of the entity.
  return suggestCategory({ type, description: description === entityName ? '' : description, entityName, entityId, rules, kindOf });
}

const isCounted = ({ type, status }: FinanceTransaction) => status === 'confirmed' && (type === 'expense' || type === 'income');

export type Trial = {
  /** Transactions the rule decides, with the category it gives. */
  decided: Entry[];
  /** How many it catches but another rule decides. */
  lost: number;
  /** Rules of the same level that catch some of the same transactions and give another category. */
  conflicts: Rule[];
};

/** "Testar": what `rule` would decide, with the other rules as they are. Nothing is stored. */
export function tryRule(rule: Rule, rules: readonly Rule[], transactions: readonly Entry[], kindOf: KindOf): Trial {
  const tried: Rule = { ...rule, value: { ...rule.value, enabled: true } };
  const others = rules.filter(({ id }) => id !== rule.id);
  const all = [...others, tried];
  const level = others.filter(({ value }) => value.kind === tried.value.kind && value.categoryId !== tried.value.categoryId);
  const caught = transactions.filter(({ value }) => isCounted(value) && decide(value, [tried], kindOf).ruleId !== undefined);
  const decided = caught.filter(({ value }) => decide(value, all, kindOf).ruleId === tried.id);
  return {
    decided,
    lost: caught.length - decided.length,
    conflicts: level.filter((other) => caught.some(({ value }) => decide(value, [other], kindOf).ruleId !== undefined)),
  };
}

export type Applied = Entry & { result: Categorization & { categoryId: string; ruleId: string } };

/** "Aplicar aos por categorizar": the ones a rule decides, and how many stay as they are. */
export function applyRules(rules: readonly Rule[], transactions: readonly Entry[], kindOf: KindOf): { changes: Applied[]; left: number } {
  const waiting = transactions.filter(({ value }) => canCategorize(value));
  const changes = waiting.flatMap((entry) => {
    const { categoryId, ruleId, source } = decide(entry.value, rules, kindOf);
    return categoryId === undefined || ruleId === undefined ? [] : [{ ...entry, result: { categoryId, ruleId, source } }];
  });
  return { changes, left: waiting.length - changes.length };
}

/** Only what has no category: a rule never changes one that is there (RF-FIN-26). */
export const canCategorize = (tx: FinanceTransaction) => tx.categorySource === 'uncategorized' && isCounted(tx) && isEditable(tx);
