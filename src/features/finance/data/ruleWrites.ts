// The categorisation rules (RF-FIN-24, 26). Like the ficha of a merchant, they are written on the server in
// transactions, so without a connection nothing changes and nothing stays in a queue. Rules never touch transactions:
// "Aplicar" goes through the Ledger Writer.
import {
  addDoc,
  collection,
  deleteField,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type Transaction,
} from 'firebase/firestore/lite';
import { FinanceCategoryRuleSchema, type FinanceCategoryRule, type FinanceTransactionType } from '../../../contracts/index.ts';
import { getServerDb } from '../../../core/firebase/firestoreLite.ts';
import { trackWrite } from '../../../core/firebase/pendingWrites.ts';
import { identityOf, PRIORITIES } from '../../../domain/finance/rules.ts';
import { docsOf, parse, type Doc } from './documents.ts';

const main = () => doc(getServerDb(), 'finance', 'main');
const rules = () => collection(main(), 'categoryRules');
const audit = () => collection(getServerDb(), 'audit', 'main', 'entries');

const run = <T>(change: (t: Transaction) => Promise<T>): Promise<T> => trackWrite(runTransaction(getServerDb(), change));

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
      t.set(ref, { ...next, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      return;
    }
    const fields = Object.fromEntries(FIELDS.map((field) => [field, next[field] ?? deleteField()]));
    // In another level its place is another one.
    t.update(ref, { ...fields, ...(data.kind !== next.kind && { priority: next.priority }), updatedAt: serverTimestamp() });
  });
  return undefined;
}

export const setRuleEnabled = (id: string, enabled: boolean) =>
  run(async (t) => {
    const ref = doc(rules(), id);
    if (!(await t.get(ref)).exists()) throw new RuleGone();
    t.update(ref, { enabled, updatedAt: serverTimestamp() });
  });

/** The new order of a level, whole or not at all. */
export const saveOrder = (priorities: ReadonlyMap<string, number>) =>
  run(async (t) => {
    const refs = [...priorities].map(([id, priority]) => ({ ref: doc(rules(), id), priority }));
    const found = await Promise.all(refs.map(({ ref }) => t.get(ref)));
    if (found.some((snapshot) => !snapshot.exists())) throw new RuleGone();
    for (const { ref, priority } of refs) t.update(ref, { priority, updatedAt: serverTimestamp() });
  });

/** What it already decided stays. Deleted for good: a rule has no history to keep. */
export const deleteRule = (id: string) =>
  run(async (t) => {
    const ref = doc(rules(), id);
    if (!(await t.get(ref)).exists()) return;
    t.delete(ref);
    // The other devices only ask for changes and would never notice.
    t.set(main(), { schemaVersion: 1, lastDeletionAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
    t.set(doc(audit()), entry('delete', ref.path, 'Regra de categoria eliminada'));
  });

/** Append-only (RF-HUB-38). No names in the summary. */
const entry = (action: 'delete' | 'recategorize', targetPath: string, summary: string) => ({
  at: serverTimestamp(),
  app: 'hub',
  action,
  targetPath,
  summary,
  schemaVersion: 1,
});

/** Before "Aplicar" changes anything: if the server refuses it, nothing is changed. */
export const auditApply = (count: number) =>
  trackWrite(
    addDoc(audit(), entry('recategorize', collection(main(), 'transactions').path, `Aplicar as regras a ${count} ${count === 1 ? 'movimento' : 'movimentos'} por categorizar`)),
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
      t.update(ref, { categoryId: next.categoryId, enabled: true, updatedAt: serverTimestamp() });
    } else {
      t.set(ref, { ...next, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
  });
}
