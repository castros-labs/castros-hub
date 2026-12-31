// The people the owner settles with (RF-FIN-17). Their balance belongs to the Ledger Writer: here it only follows a
// corrected opening balance.
import { doc, getDocs, increment, limit, query, where } from 'firebase/firestore/lite';
import { FinanceThirdPartySchema } from '../../../contracts/index.ts';
import { LedgerError } from '../../../domain/finance/record.ts';
import { cleanName, isNameTaken } from '../../../domain/finance/thirdParties.ts';
import { docsOf } from '../../../core/firebase/documents.ts';
import { created, run, stamp } from '../../../core/firebase/serverWrites.ts';
import { deleteForGood, inFinance, read } from './server.ts';

const people = () => inFinance('thirdParties');
const person = (id: string) => doc(people(), id);

/** `opening`: what was to settle before the first transaction. The id of a new one is chosen before (`newId`). */
export async function savePerson(id: string, draft: { name: string; opening: number }, isNew: boolean): Promise<void> {
  const name = cleanName(draft.name);
  const { opening } = draft;
  if (isNameTaken(name, docsOf((await getDocs(people())).docs, FinanceThirdPartySchema).list, id)) throw new LedgerError('personNameTaken');
  await run(async (t) => {
    const stored = await read(t, 'thirdParties', FinanceThirdPartySchema, id);
    if (!stored) {
      if (!isNew) throw new LedgerError('personGone');
      const next = { name, openingBalanceCents: opening, balanceCents: opening, archived: false, schemaVersion: 1 };
      t.set(person(id), { ...FinanceThirdPartySchema.parse(next), ...created() });
      return;
    }
    const difference = opening - stored.openingBalanceCents;
    t.update(person(id), {
      name: FinanceThirdPartySchema.parse({ ...stored, name }).name,
      ...(difference !== 0 && { openingBalanceCents: opening, balanceCents: increment(difference) }),
      ...stamp(),
    });
  });
}

export const setPersonArchived = (id: string, archived: boolean): Promise<void> =>
  run(async (t) => {
    const stored = await read(t, 'thirdParties', FinanceThirdPartySchema, id);
    if (!stored) throw new LedgerError('personGone');
    if (archived && stored.balanceCents !== 0) throw new LedgerError('personNotSettled');
    if (stored.archived !== archived) t.update(person(id), { archived, ...stamp() });
  });

/** Only someone without transactions, deleted ones included. */
export const deletePerson = (id: string): Promise<void> =>
  run(async (t) => {
    // Read before the search: a transaction recorded after this moves the person, and everything starts again.
    if (!(await t.get(person(id))).exists()) return;
    const used = await getDocs(query(inFinance('transactions'), where('thirdParty.thirdPartyId', '==', id), limit(1)));
    if (!used.empty) throw new LedgerError('personInUse');
    deleteForGood(t, person(id), 'Terceiro sem movimentos apagado');
  });
