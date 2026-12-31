// The quote: its draft, and sending it (RF-TECH-12, 21, 65, 68). The repair, its new state and what the price book learns
// are one transaction, that writes the same as the app (castros-tech lib/application/quotes/quote_actions.dart).
import { arrayUnion, collection, doc, type Transaction } from 'firebase/firestore/lite';
import {
  TechPriceBookEntrySchema,
  TechPriceObservationSchema,
  type TechPriceBookEntry,
  type TechQuoteChannel,
  type TechQuoteInput,
  type TechWorkOrder,
} from '../../../contracts/index.ts';
import { parse } from '../../../core/firebase/documents.ts';
import { created, run } from '../../../core/firebase/serverWrites.ts';
import { lisbonDate } from '../../../core/i18n/format.ts';
import { stable } from '../../../domain/shared/stable.ts';
import { lessonsOf } from '../../../domain/tech/priceBook.ts';
import { toInternal, toQuote, type PricedQuote } from '../../../domain/tech/pricing.ts';
import { issue } from '../../../domain/tech/quotes.ts';
import { refuse } from '../../../domain/tech/refusal.ts';
import type { Order } from '../../../domain/tech/workOrders.ts';
import { putOrder, readOrder, stateOf, type Done } from './orderWrites.ts';
import { inTech, put, readable, stored } from './server.ts';

/** Also the id of the part, once the quote is approved. */
export const newLineId = () => doc(inTech('workOrders')).id;

/** One visit to the quote window. The same object is used for everything done in it. */
export type Quoting = {
  readonly id: string;
  /** As it was when the window opened. */
  readonly shown: TechWorkOrder;
  /** The draft it opened with, and the ones it may have written: the answer can be lost. */
  readonly drafts: Set<string | undefined>;
  /** The quotes it may have sent. */
  readonly sent: Done[];
};

export const quotingOf = ({ id, value }: Order): Quoting => ({ id, shown: value, drafts: new Set([stable(value.quoteDraft)]), sent: [] });

/** The quote as it is stored: the draft goes when it is sent. */
const sentOf = ({ lastStatusChangeAt, quote, quoteInternal, quoteDraft }: TechWorkOrder) => stable({ lastStatusChangeAt, quote, quoteInternal, quoteDraft });

/** Another device changed the state, the quote or the draft since the window opened. */
const isChanged = ({ shown, drafts }: Quoting, now: TechWorkOrder) => stateOf(now) !== stateOf(shown) || !drafts.has(stable(now.quoteDraft));

/** Undefined forgets it. */
export const saveDraft = (quoting: Quoting, quoteDraft: TechQuoteInput | undefined): Promise<void> =>
  run(async (t) => {
    const now = await readOrder(t, quoting.id);
    if (isChanged(quoting, now.order)) refuse('quoteChanged');
    if (stable(now.order.quoteDraft) === stable(quoteDraft)) return;
    quoting.drafts.add(stable(quoteDraft));
    putOrder(t, now, { order: { ...now.order, quoteDraft }, parts: [], stock: [] });
  });

export type Sending = { channel: TechQuoteChannel; reason?: string | undefined };

/** `priced` is what the owner saw. Sent again after a lost answer, it is not a second quote. */
export const sendQuote = (quoting: Quoting, priced: PricedQuote, { channel, reason }: Sending): Promise<Done> =>
  run(async (t) => {
    const { id, sent } = quoting;
    const now = await readOrder(t, id);
    const mine = sent.find(({ outcome }) => sentOf(outcome.order) === sentOf(now.order));
    if (!mine && isChanged(quoting, now.order)) refuse('quoteChanged');
    const today = lisbonDate();
    const quote = toQuote(priced, today, channel);
    const internal = toInternal(priced);
    if (mine && stable([now.order.quote, now.order.quoteInternal]) === stable([quote, internal])) return mine;
    const last = Math.max(0, ...sent.map(({ outcome }) => Date.parse(outcome.order.lastStatusChangeAt)));
    const at = new Date(Math.max(Date.now(), last + 1)).toISOString();
    const order = issue(now.order, quote, internal, { reason, at });
    const learn = await readLessons(t, priced, { id, order, today });
    const outcome = { order, parts: [], stock: [] };
    const isNewState = order.lastStatusChangeAt !== now.order.lastStatusChangeAt;
    const add = order.statusHistory.at(-1);
    const done: Done = mine ? { ...mine, outcome } : { before: now.order, outcome, lastStatusChangeAt: now.raw.lastStatusChangeAt };
    sent.push(done);
    putOrder(t, now, outcome, isNewState && add ? { add } : undefined);
    learn();
    return done;
  });

/** Reads the entries of its parts. What it returns writes them, once everything was read. */
async function readLessons(t: Transaction, priced: PricedQuote, { id: woId, order, today }: { id: string; order: TechWorkOrder; today: string }): Promise<() => void> {
  const { category } = order.deviceSnapshot;
  const refOf = (id: string) => doc(inTech('priceBook'), id);
  const ids = new Set(lessonsOf(priced, category, woId, today, () => undefined).map(({ id }) => id));
  // One that breaks its contract does not stop a quote: what is learned completes it, as in the app.
  const before = new Map(
    await Promise.all(
      [...ids].map(async (id) => {
        const data = (await t.get(refOf(id))).data();
        return [id, data && parse(TechPriceBookEntrySchema, data, 'priceBook')] as const;
      }),
    ),
  );
  const lessons = lessonsOf(priced, category, woId, today, (id) => before.get(id)?.competitors);
  return () => {
    // Two lines can be the same part.
    for (const [id, all] of Map.groupBy(lessons, (lesson) => lesson.id)) {
      const ref = refOf(id);
      const known = before.get(id);
      const competitors = Object.assign({}, known?.competitors, ...all.map(({ prices }) => prices)) as TechPriceBookEntry['competitors'];
      const entry: TechPriceBookEntry = {
        ...known,
        ...all.map(({ fields }) => fields).reduce((merged, fields) => ({ ...merged, ...fields })),
        ...(Object.keys(competitors ?? {}).length > 0 && { competitors }),
        quotedIn: [...new Set([...(known?.quotedIn ?? []), woId])],
      };
      if (known) put(t, ref, TechPriceBookEntrySchema, known, entry);
      else t.set(ref, { ...stored(readable(TechPriceBookEntrySchema, entry, 'priceBook')), quotedIn: arrayUnion(woId), ...created() }, { merge: true });
      const observations = new Map(all.flatMap(({ observations }) => observations.map(({ id, value }) => [id, value] as const)));
      for (const [key, value] of observations) {
        t.set(doc(collection(ref, 'observations'), key), { ...stored(readable(TechPriceObservationSchema, value, 'observations')), ...created() });
      }
    }
  };
}
