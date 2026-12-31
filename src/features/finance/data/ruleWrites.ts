// The categorisation rules (RF-FIN-24, 26). Like the ficha of a merchant, they are written on the server in
// transactions, so without a connection nothing changes and nothing stays in a queue. Rules never touch transactions:
// "Aplicar" goes through the Ledger Writer.
import {
  addDoc,
  deleteField,
  doc,
  getDocs,
  query,
  where,
} from 'firebase/firestore/lite';
import { FinanceCategoryRuleSchema, type FinanceCategoryRule, type FinanceTransactionType } from '../../../contracts/index.ts';
import { trackWrite } from '../../../core/firebase/pendingWrites.ts';
import { identityOf, PRIORITIES } from '../../../domain/finance/rules.ts';
import { docsOf, parse, type Doc } from '../../../core/firebase/documents.ts';
import { auditEntries, auditEntry, created, run, stamp } from '../../../core/firebase/serverWrites.ts';
import { deleteForGood, inFinance } from './server.ts';

const rules = () => inFinance('categoryRules');

export const newRuleId = () => doc(rules()).id;

/** What the owner decides. The order and the statistics are apart. */
export type RuleDraft = Pick<FinanceCategoryRule, 'kind' | 'entityId' | 'keyword' | 'transactionType' | 'categoryId'>;

export class RuleGone extends Error {}

const FIELDS = ['kind', 'entityId', 'keyword', 'transactionType', 'categoryId'] as const;

export function ruleFrom(draft: RuleDraft, source: FinanceCategoryRule['source']): FinanceCategoryRule {
  return { ...draft, priority: PRIORITIES[draft.kind], enabled: true, source, schemaVersion: 1 };
}

/** Rules with the same keyword or, without one, of the same entity. */
async function near({ keyword, entityId }: RuleDraft): Promise<readonly Doc<FinanceCategoryRule>[]> {
  const [field, value] = keyword === undefined ? ['entityId', entityId] : ['keyword', keyword];
  return docsOf((await getDocs(query(rules(), where(field, '==', value)))).docs, FinanceCategoryRuleSchema).list;
}

/**
 * Creates the rule, or changes the one with this id. When another one is for the same thing nothing is written, and its
 * id is returned: there are never two. The id of a new rule is chosen before, so trying again creates nothing twice.
 */
export async function saveRule(id: string, draft: RuleDraft, isNew: boolean): Promise<string | undefined> {
  const next = FinanceCategoryRuleSchema.parse(ruleFrom(draft, 'manual'));
  const same = (await near(next)).find((rule) => rule.id !== id && identityOf(rule.value) === identityOf(next));
  if (same) return same.id;
  await run(async (t) => {
    const ref = doc(rules(), id);
    const data = (await t.get(ref)).data();
    if (!data) {
      if (!isNew) throw new RuleGone();
      t.set(ref, { ...next, ...created() });
      return;
    }
    const fields = Object.fromEntries(FIELDS.map((field) => [field, next[field] ?? deleteField()]));
    // In another level its place is another one.
    t.update(ref, { ...fields, ...(data.kind !== next.kind && { priority: next.priority }), ...stamp() });
  });
  return undefined;
}

export const setRuleEnabled = (id: string, enabled: boolean) =>
  run(async (t) => {
    const ref = doc(rules(), id);
    if (!(await t.get(ref)).exists()) throw new RuleGone();
    t.update(ref, { enabled, ...stamp() });
  });

/** The new order of a level, whole or not at all. */
export const saveOrder = (priorities: ReadonlyMap<string, number>) =>
  run(async (t) => {
    const refs = [...priorities].map(([id, priority]) => ({ ref: doc(rules(), id), priority }));
    const found = await Promise.all(refs.map(({ ref }) => t.get(ref)));
    if (found.some((snapshot) => !snapshot.exists())) throw new RuleGone();
    for (const { ref, priority } of refs) t.update(ref, { priority, ...stamp() });
  });

/** What it already decided stays. Deleted for good: a rule has no history to keep. */
export const deleteRule = (id: string) =>
  run(async (t) => {
    const ref = doc(rules(), id);
    if (!(await t.get(ref)).exists()) return;
    deleteForGood(t, ref, 'Regra de categoria eliminada');
  });

/** Before "Aplicar" changes anything: if the server refuses it, nothing is changed. */
export const auditApply = (count: number) =>
  trackWrite(
    addDoc(
      auditEntries(),
      auditEntry(inFinance('transactions'), {
        action: 'recategorize',
        summary: `Aplicar as regras a ${count} ${count === 1 ? 'movimento' : 'movimentos'} por categorizar`,
      }),
    ),
  );

/**
 * "Guardar como regra?" for a transaction of this type. The same question asked twice changes the rule there is and
 * switches it on: also one without a type, which is for this type too.
 */
export async function learnRule(draft: RuleDraft, type: FinanceTransactionType): Promise<void> {
  const next = FinanceCategoryRuleSchema.parse(ruleFrom(draft, 'learned'));
  const wanted = identityOf({ ...next, transactionType: type });
  const same = (await near(next)).find(({ value }) => identityOf({ ...value, transactionType: value.transactionType ?? type }) === wanted);
  await run(async (t) => {
    const ref = same ? doc(rules(), same.id) : doc(rules());
    const data = same && (await t.get(ref)).data();
    if (data && parse(FinanceCategoryRuleSchema, data, 'categoryRules')) {
      t.update(ref, { categoryId: next.categoryId, enabled: true, ...stamp() });
    } else {
      t.set(ref, { ...next, ...created() });
    }
  });
}
