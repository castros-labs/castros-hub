// What "Preços de referência" changes in the price book (RF-TECH-68). The app corrects it the same way
// (castros-tech lib/application/price_book/price_book_actions.dart); only the Hub merges two parts.
import { collection, doc, getDocs, limit, query, type Transaction } from 'firebase/firestore/lite';
import {
  TechPriceBookEntrySchema,
  TechPriceObservationSchema,
  type TechPriceBookEntry,
  type TechPriceObservation,
  type TechShopPrice,
} from '../../../contracts/index.ts';
import { created, run, stamp } from '../../../core/firebase/serverWrites.ts';
import { stable } from '../../../domain/shared/stable.ts';
import { mergeEntries } from '../../../domain/tech/priceBook.ts';
import { refuse } from '../../../domain/tech/refusal.ts';
import { deleteForGood, inTech, put, read, readable, stored } from './server.ts';

const entryRef = (id: string) => doc(inTech('priceBook'), id);
const historyOf = (id: string) => collection(entryRef(id), 'observations');
const readEntry = async (t: Transaction, id: string): Promise<TechPriceBookEntry> => (await read(t, entryRef(id), TechPriceBookEntrySchema)) ?? refuse('priceGone');

/** Only what the owner changed. A shop without a price is taken out. */
export type PriceChanges = { shops: Readonly<Record<string, TechShopPrice | undefined>>; comparable?: boolean };

/**
 * Refused when another device changed one of the same prices since `shown`, unless it left the same. Gives back what is
 * stored now.
 */
export const savePrices = (id: string, shown: TechPriceBookEntry, { shops, comparable }: PriceChanges): Promise<TechPriceBookEntry> =>
  run(async (t) => {
    const now = await readEntry(t, id);
    const competitors: Record<string, TechShopPrice | undefined> = { ...now.competitors };
    const seen: [id: string, value: TechPriceObservation][] = [];
    for (const [shopId, price] of Object.entries(shops)) {
      const found = stable(now.competitors?.[shopId]);
      if (found === stable(price)) continue;
      if (found !== stable(shown.competitors?.[shopId])) refuse('fieldsChanged');
      competitors[shopId] = price;
      // One a day for each shop: typed twice, it is the same one.
      if (price) seen.push([`${shopId}-${price.observedOn}`, { kind: 'competitor', shopId, ...price, schemaVersion: 1 }]);
    }
    const known = Object.fromEntries(Object.entries(competitors).flatMap(([shopId, price]) => (price ? [[shopId, price]] : [])));
    const after = {
      ...now,
      competitors: Object.keys(known).length > 0 ? known : undefined,
      comparable: comparable ?? now.comparable,
    };
    put(t, entryRef(id), TechPriceBookEntrySchema, now, after);
    for (const [key, value] of seen) {
      t.set(doc(historyOf(id), key), { ...stored(readable(TechPriceObservationSchema, value, 'observations')), ...created() });
    }
    return after;
  });

/** Observations per commit. Each one is written and deleted, and the limit of Firestore is 500 writes. */
const PAGE = 200;

/**
 * `from` goes, and `to` keeps its history, its quotes and the newest prices. There is no way back. A long history takes
 * more than one commit, and merging again finishes one that stopped halfway.
 */
export async function mergePrices(from: string, to: string): Promise<void> {
  if (from === to) throw new Error('same part');
  // The last one read. Gone at the next try, it was this merge that did it and only the answer was lost.
  let gone: TechPriceBookEntry | undefined;
  const page = async (t: Transaction): Promise<boolean> => {
    const [drop, keep] = await Promise.all([read(t, entryRef(from), TechPriceBookEntrySchema), readEntry(t, to)]);
    if (!drop && gone?.quotedIn.every((woId) => keep.quotedIn.includes(woId))) return false;
    gone = drop ?? refuse('priceGone');
    return mergePage(t, [from, gone], [to, keep]);
  };
  while (await run(page));
}

type Stored = readonly [id: string, entry: TechPriceBookEntry];

/** True while there is more to move. */
async function mergePage(t: Transaction, [from, drop]: Stored, [to, keep]: Stored): Promise<boolean> {
  const page = (await getDocs(query(historyOf(from), limit(PAGE)))).docs;
  const known = await Promise.all(page.map(({ id }) => t.get(doc(historyOf(to), id))));
  page.forEach((observation, i) => {
    // The same shop, or the same repair, on the same day: the one of the part that stays.
    if (!known[i]?.exists()) t.set(doc(historyOf(to), observation.id), { ...observation.data(), ...stamp() });
  });
  const moved = page.map(({ ref }) => ref);
  if (page.length === PAGE) {
    for (const ref of moved) t.delete(ref);
    return true;
  }
  put(t, entryRef(to), TechPriceBookEntrySchema, keep, mergeEntries(keep, drop));
  deleteForGood(t, entryRef(from), 'Peça juntada a outra nos preços de referência', moved);
  return false;
}
