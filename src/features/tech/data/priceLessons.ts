// What quotes and purchases teach the price book (castros-tech docs/04-domain/price-references.md).
import { arrayUnion, collection, doc, type Transaction } from 'firebase/firestore/lite';
import { TechPriceBookEntrySchema, TechPriceObservationSchema, type TechPriceBookEntry } from '../../../contracts/index.ts';
import { parse } from '../../../core/firebase/documents.ts';
import { created } from '../../../core/firebase/serverWrites.ts';
import type { Lesson } from '../../../domain/tech/priceBook.ts';
import { inTech, put, readable, stored } from './server.ts';

type Entries = ReadonlyMap<string, TechPriceBookEntry | undefined>;

const entryRef = (id: string) => doc(inTech('priceBook'), id);

/** One that breaks its contract does not stop anything: what is learned completes it, as in the app. */
export async function readEntries(t: Transaction, ids: readonly string[]): Promise<Entries> {
  return new Map(
    await Promise.all(
      [...new Set(ids)].map(async (id) => {
        const data = (await t.get(entryRef(id))).data();
        return [id, data && parse(TechPriceBookEntrySchema, data, 'priceBook')] as const;
      }),
    ),
  );
}

/** `before`: the entries of the lessons, read in this transaction. */
export function putLessons(t: Transaction, woId: string, before: Entries, lessons: readonly Lesson[]): void {
  // Two parts of the work order can be the same one.
  for (const [id, all] of Map.groupBy(lessons, (lesson) => lesson.id)) {
    const ref = entryRef(id);
    const known = before.get(id);
    const competitors: TechPriceBookEntry['competitors'] = all.reduce((merged, { prices }) => ({ ...merged, ...prices }), { ...known?.competitors });
    const quotedIn = known?.quotedIn ?? [];
    const entry = {
      ...known,
      ...all.reduce<Lesson['fields']>((merged, { fields }) => ({ ...merged, ...fields }), {}),
      ...(Object.keys(competitors ?? {}).length > 0 && { competitors }),
      quotedIn: all.some(({ isQuoted }) => isQuoted) ? [...new Set([...quotedIn, woId])] : quotedIn,
    };
    if (known) put(t, ref, TechPriceBookEntrySchema, known, { ...known, ...entry });
    else t.set(ref, { ...stored(readable(TechPriceBookEntrySchema, entry, 'priceBook')), quotedIn: arrayUnion(woId), ...created() }, { merge: true });
    const observations = new Map(all.flatMap(({ observations }) => observations.map(({ id, value }) => [id, value] as const)));
    for (const [key, value] of observations) {
      t.set(doc(collection(ref, 'observations'), key), { ...stored(readable(TechPriceObservationSchema, value, 'observations')), ...created() });
    }
  }
}
