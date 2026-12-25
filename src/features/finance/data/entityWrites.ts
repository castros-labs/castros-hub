// What the ficha of a merchant writes (RF-FIN-85…87). It never touches balances, statements or summaries: those are
// kept by account and by category, not by entity.
//
// Everything here talks to the server and never to the local copy, which cannot tell whether a name or a NIF is taken.
// The pages see the result through their own listeners. Changes run in transactions, so nothing stays in a queue, and
// two devices that merge the same entities at the same time do not count anything twice: every page reads the entity
// it writes to, and the second one starts again.
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  documentId,
  getCount,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  where,
  type DocumentReference,
  type DocumentSnapshot,
  type QueryConstraint,
  type QueryDocumentSnapshot,
  type Transaction,
} from 'firebase/firestore/lite';
import {
  FinanceCategoryRuleSchema,
  FinanceEntitySchema,
  FinanceTransactionSchema,
  type FinanceCategory,
  type FinanceEntity,
} from '../../../contracts/index.ts';
import { getServerDb } from '../../../core/firebase/firestoreLite.ts';
import { trackWrite } from '../../../core/firebase/pendingWrites.ts';
import { countedCategory, isActive, mergeDetails, mergedInto, mergeRules, renamed } from '../../../domain/finance/entities.ts';
import { normalizeText } from '../../../domain/shared/text.ts';
import { docsOf, parse, type Doc, type Docs } from './documents.ts';

/** Transactions per commit; the limit of Firestore is 500 writes. */
const PAGE = 400;
/** Values that fit in one `in`. */
const MAX_IN = 30;

const main = () => doc(getServerDb(), 'finance', 'main');
const inFinance = (name: string) => collection(main(), name);
const transactions = () => inFinance('transactions');
const entity = (id: string) => doc(inFinance('entities'), id);
const ofEntity = (id: string) => where('entityId', '==', id);

const run = <T>(change: (t: Transaction) => Promise<T>): Promise<T> => trackWrite(runTransaction(getServerDb(), change));

function read(snapshot: DocumentSnapshot): FinanceEntity {
  const value = parse(FinanceEntitySchema, snapshot.data() ?? {}, 'entities');
  if (!value) throw new Error('entity not readable');
  return value;
}

async function readActive(t: Transaction, ref: DocumentReference): Promise<FinanceEntity> {
  const value = read(await t.get(ref));
  if (!isActive(value)) throw new Error('entity merged meanwhile');
  return value;
}

// ------------------------------------------------------------------ progress

/** The one long change that is running. It goes on when the owner opens another page. */
export type EntityJob = { kind: 'rename' | 'merge'; name: string; done: number; total: number };

let job: EntityJob | null = null;
const listeners = new Set<() => void>();

function setJob(next: EntityJob | null): void {
  job = next;
  for (const listener of listeners) listener();
}

export const entityJob = {
  get: () => job,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

/** Takes the turn before anything is written: the pages finish a merge that nobody is running. */
async function asJob(kind: EntityJob['kind'], name: string, id: string, work: (add: (count: number) => void) => Promise<void>) {
  if (job) throw new Error('another change is running');
  let done = 0;
  setJob({ kind, name, done, total: 0 });
  try {
    const total = await count(ofEntity(id));
    setJob({ kind, name, done, total });
    await work((count) => {
      done += count;
      setJob({ kind, name, done, total: Math.max(total, done) });
    });
  } finally {
    setJob(null);
  }
}

// -------------------------------------------------------------------- counts

const count = async (...filters: QueryConstraint[]) =>
  (await getCount(query(transactions(), ...filters))).data().count;

export type EntityCounts = {
  /** Without the deleted ones. */
  transactions: number;
  /** Written with another name: a rename that stopped, or a phone that was offline. */
  oldName: number;
};

export async function countTransactions(id: string, name: string): Promise<EntityCounts> {
  const [all, kept, named] = await Promise.all([
    count(ofEntity(id)),
    count(ofEntity(id), where('deletedAt', '==', null)),
    count(ofEntity(id), where('entityName', '==', name)),
  ]);
  return { transactions: kept, oldName: Math.max(0, all - named) };
}

// ------------------------------------------------------------------- details

export type EntityRef = { id: string; name: string };

async function activeWith(field: 'normalizedName' | 'nifs', value: string, except: string): Promise<EntityRef | undefined> {
  const found = await getDocs(
    query(inFinance('entities'), where(field, field === 'nifs' ? 'array-contains' : '==', value)),
  );
  const other = docsOf(found.docs, FinanceEntitySchema, { keep: isActive }).list.find(({ id }) => id !== except);
  return other && { id: other.id, name: other.value.name };
}

/** Another entity with this name, whatever the case and the accents. */
export const ownerOfName = (name: string, except: string) => activeWith('normalizedName', normalizeText(name), except);

export const ownerOfNif = (nif: string, except: string) => activeWith('nifs', nif, except);

export type EntityDetails = {
  name: string;
  legalName: string | undefined;
  defaultPaymentMethodId: string | undefined;
  notes: string | undefined;
};

/** Saves the ficha. A new name goes to the recurring transactions at once, and then to every transaction (RF-FIN-86). */
export async function saveDetails(id: string, details: EntityDetails): Promise<void> {
  const { name, ...optional } = details;
  const before = await run(async (t) => {
    const value = await readActive(t, entity(id));
    if (value.name !== name) await nameTemplates(t, id, name);
    t.update(entity(id), {
      name,
      normalizedName: normalizeText(name),
      ...Object.fromEntries(Object.entries(optional).map(([field, text]) => [field, text ?? deleteField()])),
      updatedAt: serverTimestamp(),
    });
    return value;
  });
  if (before.name !== name) await updateNames(id, name);
}

/** Writes the name of the entity in the transactions and recurring transactions that still have another. */
export async function updateNames(id: string, name: string): Promise<void> {
  await asJob('rename', name, id, async (add) => {
    await run(async (t) => {
      await readNamed(t, id, name);
      await nameTemplates(t, id, name);
    });
    let last: QueryDocumentSnapshot | undefined;
    do {
      const page = await getDocs(
        query(transactions(), ofEntity(id), orderBy(documentId()), ...(last ? [startAfter(last)] : []), limit(PAGE)),
      );
      const old = page.docs.filter((tx) => tx.get('entityName') !== name);
      if (old.length > 0) {
        await run(async (t) => {
          await readNamed(t, id, name);
          for (const tx of old) t.update(tx.ref, { ...renamed(named(tx), name), updatedAt: serverTimestamp() });
        });
      }
      add(page.size);
      last = page.size === PAGE ? page.docs.at(-1) : undefined;
    } while (last);
  });
}

/** Another device may have given it one more name. */
async function readNamed(t: Transaction, id: string, name: string): Promise<void> {
  if ((await readActive(t, entity(id))).name !== name) throw new Error('entity renamed meanwhile');
}

async function nameTemplates(t: Transaction, id: string, name: string): Promise<void> {
  for (const template of await templatesOf(id)) {
    if (template.get('template.entityName') !== name) updateTemplate(t, template, id, name);
  }
}

const named = (snapshot: QueryDocumentSnapshot, prefix = '') => ({
  entityName: snapshot.get(`${prefix}entityName`) as string | undefined,
  description: snapshot.get(`${prefix}description`) as string,
});

const templatesOf = async (id: string) =>
  (await getDocs(query(inFinance('recurring'), where('template.entityId', '==', id)))).docs;

/** The app creates the next months from the template, so it needs the entity too. */
function updateTemplate(t: Transaction, template: QueryDocumentSnapshot, id: string, name: string): void {
  const { entityName, description } = renamed(named(template, 'template.'), name);
  t.update(template.ref, {
    'template.entityId': id,
    'template.entityName': entityName,
    ...(description !== undefined && { 'template.description': description }),
    updatedAt: serverTimestamp(),
  });
}

// ----------------------------------------------------------------------- NIF

/** The other entity when the NIF already has one: then nothing changes. */
export async function addNif(id: string, nif: string): Promise<EntityRef | undefined> {
  const owner = await ownerOfNif(nif, id);
  if (owner) return owner;
  await run(async (t) => {
    await readActive(t, entity(id));
    t.update(entity(id), { nifs: arrayUnion(nif), updatedAt: serverTimestamp() });
  });
  return undefined;
}

export const removeNif = (id: string, nif: string) =>
  run(async (t) => {
    await readActive(t, entity(id));
    t.update(entity(id), { nifs: arrayRemove(nif), updatedAt: serverTimestamp() });
  });

/** The transactions stay where they are. */
export const moveNif = (from: string, to: string, nif: string) =>
  run(async (t) => {
    await Promise.all([readActive(t, entity(from)), readActive(t, entity(to))]);
    t.update(entity(from), { nifs: arrayRemove(nif), updatedAt: serverTimestamp() });
    t.update(entity(to), { nifs: arrayUnion(nif), updatedAt: serverTimestamp() });
  });

// --------------------------------------------------------------------- merge

type Categories = Docs<FinanceCategory>;

/** Merges `from` into `to` (RF-FIN-87). There is no way back. */
export async function mergeEntities(from: string, to: EntityRef, categories: Categories): Promise<void> {
  if (from === to.id) throw new Error('same entity');
  await asJob('merge', to.name, from, async (add) => {
    await run(async (t) => {
      await Promise.all([readActive(t, entity(from)), readActive(t, entity(to.id))]);
      // From here on, another device can finish it.
      t.update(entity(from), { mergingInto: to.id, updatedAt: serverTimestamp() });
    });
    await moveAll(from, to.id, categories, add);
  });
}

/** Also for an entity that was already merged and got something later, from a phone that was offline. */
async function moveAll(from: string, to: string, categories: Categories, add: (count: number) => void): Promise<void> {
  for (let moved = PAGE; moved === PAGE; ) {
    moved = await run((t) => movePage(t, from, to, categories));
    add(moved);
  }
  await run((t) => moveRest(t, from, to));
  finished.add(from);
}

/**
 * Read in every transaction, so that a page of another device or a correction on the phone makes this one start again.
 * There is no way back, so the server has to say that the merge was asked for: the local copy may be out of date.
 */
async function readMerging(t: Transaction, from: string, to: string) {
  const [snapshot, target] = await Promise.all([t.get(entity(from)), readActive(t, entity(to))]);
  const source = read(snapshot);
  if (source.mergingInto === undefined) throw new Error('entity not being merged');
  return { snapshot, source, target };
}

async function movePage(t: Transaction, from: string, to: string, categories: Categories): Promise<number> {
  const { target } = await readMerging(t, from, to);
  const page = await getDocs(query(transactions(), ofEntity(from), limit(PAGE)));
  if (page.empty) return 0;
  const history = new Map<string, number>();
  for (const snapshot of page.docs) {
    t.update(snapshot.ref, { entityId: to, ...renamed(named(snapshot), target.name), updatedAt: serverTimestamp() });
    const tx = parse(FinanceTransactionSchema, snapshot.data(), 'transactions');
    const category = tx && countedCategory(tx, categories.find(tx.categoryId));
    if (category !== undefined) history.set(category, (history.get(category) ?? 0) + 1);
  }
  const stats = (sign: 1 | -1) =>
    Object.fromEntries([...history].map(([category, uses]) => [`categoryStats.${category}`, increment(sign * uses)]));
  t.update(entity(from), { ...stats(-1), updatedAt: serverTimestamp() });
  t.update(entity(to), { ...stats(1), updatedAt: serverTimestamp() });
  return page.size;
}

/** NIFs, rules, recurring transactions and what the ficha says. Then the entity that goes is deleted. */
async function moveRest(t: Transaction, from: string, to: string): Promise<void> {
  const { snapshot, source, target } = await readMerging(t, from, to);
  const rulesOf = async (id: string) =>
    docsOf((await getDocs(query(inFinance('categoryRules'), ofEntity(id)))).docs, FinanceCategoryRuleSchema).list;
  const [rules, known, templates] = await Promise.all([rulesOf(from), rulesOf(to), templatesOf(from)]);
  const { moved, repeated } = mergeRules(rules, known);
  const rule = (id: string) => doc(inFinance('categoryRules'), id);
  for (const { id } of moved) t.update(rule(id), { entityId: to, updatedAt: serverTimestamp() });
  for (const { id } of repeated) t.delete(rule(id));
  if (repeated.length > 0) {
    // The other devices only ask for changes and would never notice.
    t.set(main(), { schemaVersion: 1, lastDeletionAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
  }
  for (const template of templates) updateTemplate(t, template, to, target.name);

  // The details were already copied when it was deleted.
  const { lastUsedAt, ...details } = source.deletedAt ? {} : mergeDetails(source, target);
  t.update(entity(to), {
    ...details,
    ...(lastUsedAt !== undefined && { lastUsedAt: snapshot.get('lastUsedAt') as unknown }),
    ...(source.nifs?.length && { nifs: arrayUnion(...source.nifs) }),
    updatedAt: serverTimestamp(),
  });
  t.update(entity(from), {
    // A NIF belongs to one entity only.
    nifs: deleteField(),
    ...(!source.deletedAt && { deletedAt: serverTimestamp() }),
    updatedAt: serverTimestamp(),
  });
  if (source.deletedAt) return;
  // Append-only (RF-HUB-38). No names in the summary.
  t.set(doc(collection(getServerDb(), 'audit', 'main', 'entries')), {
    at: serverTimestamp(),
    app: 'hub',
    action: 'delete',
    targetPath: entity(from).path,
    summary: 'Entidade fundida noutra',
    schemaVersion: 1,
  });
}

/** Finished here: the local copy takes a moment to hear about it. */
const finished = new Set<string>();

/** Merges that stopped halfway. */
export const isMerging = ({ id, value: { mergingInto, deletedAt } }: Doc<FinanceEntity>) =>
  mergingInto !== undefined && !deletedAt && !finished.has(id);

/**
 * Finishes the merges that stopped halfway, and moves what a phone without a connection still gave to an entity that
 * is gone. `usedBy` has the entity ids of the rules and of the recurring transactions.
 */
export async function finishMerges(all: Docs<FinanceEntity>, usedBy: ReadonlySet<string>, categories: Categories): Promise<void> {
  const merged = all.list.filter(({ value }) => value.mergingInto !== undefined);
  const late = new Set(
    merged.filter((e) => isMerging(e) || e.value.nifs?.length || usedBy.has(e.id)).map(({ id }) => id),
  );
  for (let i = 0; i < merged.length; i += MAX_IN) {
    const ids = merged.slice(i, i + MAX_IN).map(({ id }) => id);
    // One read when there is nothing to move.
    const found = await getDocs(query(transactions(), where('entityId', 'in', ids), limit(PAGE)));
    for (const tx of found.docs) late.add(tx.get('entityId') as string);
  }
  for (const from of late) {
    const to = mergedInto(from, all.find);
    const name = all.find(to)?.name;
    if (to === undefined || name === undefined) continue;
    await asJob('merge', name, from, (add) => moveAll(from, to, categories, add));
  }
}
