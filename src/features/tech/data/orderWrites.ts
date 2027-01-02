// Everything the Hub changes in a repair: its texts, its state, its parts, the stock and the payments (RF-TECH-07, 09…15,
// 25…27, 31, 33, 70, 71). A new one is in intakeWrites.ts, its quote in quoteWrites.ts, and what the owner buys for it in
// partWrites.ts. Each change is one transaction
// on the server, calculated from what is stored now, that writes the same as the app (castros-tech lib/data/firestore).
// Nothing waits in a queue: without a connection there is no change.
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDocs,
  Timestamp,
  type DocumentData,
  type Transaction,
} from 'firebase/firestore/lite';
import {
  BridgeEventSchema,
  TechClaimSchema,
  TechPartSchema,
  TechSettingsSchema,
  TechStockItemSchema,
  TechWorkOrderSchema,
  type TechPayment,
  type TechPaymentKind,
  type TechPaymentMethod,
  type TechStatusChange,
  type TechStockItem,
  type TechWorkOrder,
  type TechWorkOrderStatus,
} from '../../../contracts/index.ts';
import { docsOf } from '../../../core/firebase/documents.ts';
import { created, differences, run, stamp, writeAudit } from '../../../core/firebase/serverWrites.ts';
import { lisbonDate } from '../../../core/i18n/format.ts';
import type { Entry } from '../../../domain/shared/entry.ts';
import { stable } from '../../../domain/shared/stable.ts';
import { eventIdAfter, movesMoney, paymentEventId, paymentEvents, shipmentEvents, type BridgeWrite } from '../../../domain/tech/bridge.ts';
import { reopen, settle, shipmentsOf, type Destinations } from '../../../domain/tech/closure.ts';
import { editRepair, needsResolution, type CodeAnswer, type RepairEdit } from '../../../domain/tech/intake.ts';
import { current, installAll, isBought, isFromStock, withOpenOrders, type Outcome, type Part, type PartEdit } from '../../../domain/tech/parts.ts';
import { fundingOf, newPaymentId, withPayment, withSummary } from '../../../domain/tech/payments.ts';
import { approve, putBack, takeBackApproval } from '../../../domain/tech/quotes.ts';
import { refuse } from '../../../domain/tech/refusal.ts';
import { applyChange, finishesRepair, isApproved, MAX_HISTORY, type StatusChange } from '../../../domain/tech/status.ts';
import { Stock, type StockWrite } from '../../../domain/tech/stock.ts';
import { numberOf, type Order } from '../../../domain/tech/workOrders.ts';
import { answerCode } from './deviceWrites.ts';
import { deleteForGood, eventRef, inTech, main, read, readable, stored, withEdits } from './server.ts';

const orderRef = (id: string) => doc(inTech('workOrders'), id);
const partsOf = (id: string) => collection(orderRef(id), 'parts');

// -------------------------------------------------------------------- reads

type Stored = { id: string; order: TechWorkOrder; raw: DocumentData };

export async function readOrder(t: Transaction, id: string): Promise<Stored> {
  const raw = (await t.get(orderRef(id))).data() ?? refuse('gone');
  return { id, order: readable(TechWorkOrderSchema, raw, 'workOrders'), raw };
}

/**
 * Whoever changes a part also writes its work order: reading that one first, in the transaction, is enough to start
 * again when a part moves meanwhile.
 */
async function readParts(id: string): Promise<Part[]> {
  const { list, invalid } = docsOf((await getDocs(partsOf(id))).docs, TechPartSchema);
  if (invalid > 0) throw new Error('part not readable');
  return [...list];
}

/** Parts with a claim to their supplier. A claim has the id of its part, and opening it does not write the work order. */
async function readClaimed(t: Transaction, parts: readonly Part[]): Promise<Set<string>> {
  const found = await Promise.all(
    parts.map(async ({ id }) => {
      const claim = await read(t, doc(inTech('claims'), id), TechClaimSchema);
      return claim && claim.deletedAt === undefined ? [id] : [];
    }),
  );
  return new Set(found.flat());
}

async function readItems(t: Transaction, ids: readonly (string | undefined)[]): Promise<Entry<TechStockItem>[]> {
  const unique = [...new Set(ids)].filter((id) => id !== undefined);
  const found = await Promise.all(
    unique.map(async (id) => {
      const value = await read(t, doc(inTech('stockItems'), id), TechStockItemSchema);
      return value ? [{ id, value }] : [];
    }),
  );
  return found.flat();
}

export type Shelf = { parts: Part[]; stock: Stock; claimed: ReadonlySet<string> };

/** The parts of a work order, and the stock with everything that they may take or put back, and the item `itemId`. */
export async function readShelf(t: Transaction, { id, order }: Stored, at: string, itemId?: string): Promise<Shelf> {
  const parts = await readParts(id);
  const now = current(parts);
  const [claimed, items] = await Promise.all([
    readClaimed(t, now),
    readItems(t, [
      itemId,
      ...now.flatMap(({ value }) => [value.stockItemId, value.priceBookId]),
      ...(order.quoteInternal?.input.lines ?? []).map(({ stockItemId }) => stockItemId),
    ]),
  ]);
  return { parts, stock: new Stock(items, { at, today: lisbonDate(), woId: id, claimed }), claimed };
}

// ------------------------------------------------------------------- writes

type HistoryEdit = { add: TechStatusChange } | { remove: TechStatusChange };

function historyField(edit: HistoryEdit, { order, raw }: Stored): unknown {
  if ('remove' in edit) return arrayRemove(stored(edit.remove));
  if (order.statusHistory.length < MAX_HISTORY) return arrayUnion(stored(edit.add));
  // Full: the oldest leave. The others go as they are, because the apps keep more digits of the time.
  const all = (raw.statusHistory as { at: Timestamp }[]).toSorted((a, b) => a.at.valueOf().localeCompare(b.at.valueOf()));
  return [...all.slice(1 - MAX_HISTORY), stored(edit.add)];
}

export function putOrder(t: Transaction, was: Stored, { order }: Outcome, history?: HistoryEdit, more: DocumentData = {}): void {
  // One by one, and only by the payments themselves.
  const { statusHistory: _, payments: __, ...before } = was.order;
  const { statusHistory: ___, payments: ____, ...after } = readable(TechWorkOrderSchema, order, 'workOrders');
  t.update(orderRef(was.id), {
    ...stored(differences(before, after)),
    ...(history && { statusHistory: historyField(history, was) }),
    ...more,
    ...stamp(),
  });
}

export function putParts(t: Transaction, orderId: string, edits: readonly PartEdit[]): void {
  for (const { id, before, after } of edits) {
    const ref = doc(partsOf(orderId), id);
    const value = readable(TechPartSchema, after, 'parts');
    if (before) t.update(ref, { ...stored(differences(before, value)), ...stamp() });
    else t.set(ref, { ...stored(value), ...created() });
  }
}

/** The movements can only be created: the same one made on another device refuses everything. */
export function putStock(t: Transaction, writes: readonly StockWrite[]): void {
  for (const { id, movement } of writes) t.set(doc(inTech('stockMovements'), id), { ...stored(movement), ...created() });
  for (const [itemId, [first, ...others]] of Map.groupBy(writes, ({ movement }) => movement.itemId)) {
    if (!first) continue;
    const ref = doc(inTech('stockItems'), itemId);
    const after = readable(TechStockItemSchema, (others.at(-1) ?? first).after, 'stockItems');
    if (first.before) t.update(ref, { ...stored(differences(first.before, after)), ...stamp() });
    else t.set(ref, { ...stored(after), ...created() });
  }
}

export function putEvents(t: Transaction, writes: readonly BridgeWrite[]): void {
  for (const { kind, event } of writes) {
    const ref = eventRef(event.eventId);
    const fields = stored(readable(BridgeEventSchema, event, 'events'));
    if (kind === 'same') t.update(ref, { ...fields, ...stamp() });
    else t.set(ref, { ...fields, ...created() });
    if (kind === 'reversal') writeAudit(t, ref, { action: 'bridgeReversal', summary: 'Estorno de um movimento que a Finance já tratou' });
  }
}

// ----------------------------------------------------------- changes of state

/** What a change did, to take it back. */
export type Done = {
  before: TechWorkOrder;
  outcome: Outcome;
  /** Exactly as it was: the apps keep more digits of the time than the browser reads. */
  lastStatusChangeAt: unknown;
};

/** One thing the owner is doing to one repair. The same object is used again when they repeat it. */
export type Change = {
  readonly id: string;
  /** As it was on the screen. */
  readonly shown: TechWorkOrder;
  /** What this change may have written, by the time it gave to the new state: the answer can be lost. */
  readonly tried: Map<string, Done>;
};

export const changeOf = ({ id, value }: Order): Change => ({ id, shown: value, tried: new Map() });

/** What decides which changes are possible, and what was agreed with the client. */
export const stateOf = ({ status, lastStatusChangeAt, quote }: TechWorkOrder) => stable({ status, lastStatusChangeAt, quote });

type Work = { outcome: Outcome; events?: BridgeWrite[] | undefined };

function runChange({ id, shown, tried }: Change, work: (t: Transaction, now: Stored, at: string) => Promise<Work>): Promise<Done> {
  return run(async (t) => {
    const now = await readOrder(t, id);
    const written = tried.get(now.order.lastStatusChangeAt);
    if (written) return written;
    if (stateOf(now.order) !== stateOf(shown)) refuse('workOrderChanged');
    const last = Math.max(0, ...[...tried.keys()].map(Date.parse));
    const at = new Date(Math.max(Date.now(), last + 1)).toISOString();
    const { outcome, events = [] } = await work(t, now, at);
    const add = outcome.order.statusHistory.at(-1) ?? refuse('statusChange');
    const done: Done = { before: now.order, outcome, lastStatusChangeAt: now.raw.lastStatusChangeAt };
    tried.set(at, done);
    putOrder(t, now, outcome, { add });
    putParts(t, id, outcome.parts);
    putStock(t, outcome.stock);
    putEvents(t, events);
    return done;
  });
}

export type Extras = {
  /** Of the bought parts, when it is cancelled. */
  destinations?: Destinations | undefined;
  /** About the code of the device, when it is needed to check the fault (RF-TECH-78). */
  code?: CodeAnswer | undefined;
};

/**
 * Going back to "Aguarda Aprovação" also takes back the approval, and a repair that is ready has the parts that were
 * here installed. Cancelling it sends its parts to their destinations, and reopening it brings back the ones that can.
 */
export const changeStatus = (change: Change, wanted: StatusChange, { destinations, code }: Extras = {}): Promise<Done> =>
  runChange(change, async (t, now, at) => {
    const today = lisbonDate();
    const { order: before, id } = now;
    const order = applyChange(before, wanted, { at, today });
    if (code) await answerCode(t, before.deviceId, code, at, id);
    if (wanted.to === 'awaitingApproval' && isApproved(order)) {
      const { parts, stock } = await readShelf(t, now, at);
      return { outcome: takeBackApproval(order, parts, { at, stock }) };
    }
    if (wanted.to === 'closed') {
      const { parts, stock } = await readShelf(t, now, at);
      const shipments = shipmentsOf(id, destinations?.returns ?? [], Date.parse(at));
      return { outcome: settle(order, parts, stock, destinations?.keep, shipments), events: toldOf(id, before, shipments) };
    }
    if (before.status === 'closed') {
      const { parts, stock } = await readShelf(t, now, at);
      return { outcome: reopen(order, parts, stock) };
    }
    const installed = finishesRepair(before.status, wanted.to) ? installAll(await readParts(id), wanted.deliveredOn ?? today) : [];
    return { outcome: { order, parts: installed, stock: [] } };
  });

const toldOf = (woId: string, order: TechWorkOrder, shipments: NonNullable<TechWorkOrder['returnShipments']>) =>
  Object.values(shipments).flatMap((shipment) => shipmentEvents({ woId, woNumber: numberOf(order) }, shipment));

/** The client accepted the quote. `to` skips waiting for the parts. */
export const approveQuote = (change: Change, { on, to }: { on: string; to?: TechWorkOrderStatus | undefined }): Promise<Done> =>
  runChange(change, async (t, now, at) => {
    const { parts, stock } = await readShelf(t, now, at);
    return { outcome: approve(now.order, parts, { on, at, stock, to }) };
  });

/** The client refused the new quote: back to the one approved before. */
export const putBackQuote = (change: Change): Promise<Done> =>
  runChange(change, (_, { order }, at) => Promise.resolve({ outcome: putBack(order, at) }));

/** Something was sent to a supplier and Finance was told: it is annulled in the app, and not by one touch. */
export const canUndo = ({ before, outcome }: Done) =>
  Object.keys(outcome.order.returnShipments ?? {}).length === Object.keys(before.returnShipments ?? {}).length;

/**
 * Takes back a change of state. Nothing is undone when the state, the quote or one of the parts changed again. Only what
 * the change wrote goes back: payments and photos may have been added since.
 */
export const undo = (id: string, { before, outcome, lastStatusChangeAt }: Done): Promise<void> =>
  run(async (t) => {
    const now = await readOrder(t, id);
    const { order } = now;
    // The answer to the last attempt was lost.
    if (stateOf(order) === stateOf(before)) return;
    const { order: after } = outcome;
    if (stateOf(order) !== stateOf(after)) refuse('workOrderChanged');
    const parts = await Promise.all(outcome.parts.map((edit) => read(t, doc(partsOf(id), edit.id), TechPartSchema)));
    if (outcome.parts.some((edit, i) => stable(parts[i]) !== stable(edit.after))) refuse('workOrderChanged');
    const at = new Date().toISOString();
    const stock = new Stock(await readItems(t, outcome.stock.map(({ movement }) => movement.itemId)), { at, today: lisbonDate(), woId: id });
    const movements = new Map<string, string>();
    for (const write of outcome.stock.toReversed()) {
      const partId = write.movement.partId ?? refuse('workOrderChanged');
      movements.set(partId, stock.revert(write, movements.get(partId)));
    }
    const edits = outcome.parts.map((edit): PartEdit => {
      const restored = edit.before ?? { ...edit.after, deletedAt: at };
      const movement = movements.get(edit.id);
      // The stock already used the number of the last movement.
      return { id: edit.id, before: edit.after, after: movement === undefined ? restored : { ...restored, stockMovementId: movement } };
    });
    const untouched = <K extends keyof TechWorkOrder>(key: K) => (stable(order[key]) === stable(after[key]) ? before[key] : order[key]);
    const restored = withOpenOrders(
      withSummary({
        ...order,
        status: before.status,
        resolution: untouched('resolution'),
        quote: before.quote,
        quoteInternal: before.quoteInternal,
        quoteDraft: before.quoteDraft,
        previousQuote: before.previousQuote,
        partsCostCents: untouched('partsCostCents'),
        partsClientCents: before.partsClientCents,
        shippingCostCents: untouched('shippingCostCents'),
        warrantyCost: untouched('warrantyCost'),
        shippingClientCents: before.shippingClientCents,
        finalPriceCents: before.finalPriceCents,
        laborCents: before.laborCents,
        deliveredOn: before.deliveredOn,
        redeliveredOn: before.redeliveredOn,
        repairWarranty: before.repairWarranty,
        warrantyReopenCount: before.warrantyReopenCount,
        closure: before.closure,
      }),
      edits,
    );
    const remove = after.statusHistory.at(-1) ?? refuse('workOrderChanged');
    putOrder(t, now, { order: restored, parts: edits, stock: stock.writes }, { remove }, { lastStatusChangeAt });
    putParts(t, id, edits);
    putStock(t, stock.writes);
  });

// ------------------------------------------------------ destination of the parts

/** The destination that was left for later. */
export type Decision = { readonly id: string; readonly tried: PartEdit[][] };

export const decisionOf = (id: string): Decision => ({ id, tried: [] });

export const decideParts = ({ id, tried }: Decision, { keep, returns }: Destinations): Promise<void> =>
  run(async (t) => {
    const now = await readOrder(t, id);
    const at = new Date().toISOString();
    const { parts, stock } = await readShelf(t, now, at);
    // The answer to the last attempt was lost.
    const isDone = (edits: PartEdit[]) => edits.every((edit) => stable(parts.find((part) => part.id === edit.id)?.value) === stable(edit.after));
    if (tried.some(isDone)) return;
    const shipments = shipmentsOf(id, returns, Date.parse(at));
    const outcome = settle(now.order, parts, stock, keep, shipments);
    if (outcome.parts.length === 0) return;
    tried.push(outcome.parts);
    putOrder(t, now, outcome);
    putParts(t, id, outcome.parts);
    putStock(t, outcome.stock);
    putEvents(t, toldOf(id, now.order, shipments));
  });

// ---------------------------------------------------------- texts and the end

/** What the form changed: the texts, the day, the warranty and, once delivered, the price. */
export const saveOrder = ({ id, value: shown }: Order, draft: RepairEdit): Promise<void> =>
  run(async (t) => {
    const now = await readOrder(t, id);
    const order = withEdits(now.order, shown, editRepair(shown, draft));
    // Delivered, or taken back, since the form opened.
    const { deliveredOn, resolution, finalPriceCents: price } = order;
    const isLate = deliveredOn !== undefined && order.receivedOn > deliveredOn;
    const isUnsaid = resolution === undefined && now.order.resolution !== undefined && needsResolution(order);
    if (isLate || isUnsaid || (price !== now.order.finalPriceCents && deliveredOn === undefined)) refuse('fieldsChanged');
    putOrder(t, now, { order, parts: [], stock: [] });
  });

/** Only one created by mistake. Its number is not used again. */
export const deleteOrder = (id: string): Promise<void> =>
  run(async (t) => {
    const ref = orderRef(id);
    const raw = (await t.get(ref)).data();
    // The answer to the last attempt was lost.
    if (!raw) return;
    const order = readable(TechWorkOrderSchema, raw, 'workOrders');
    if (order.status !== 'received') refuse('workOrderInProgress');
    if (Object.values(order.payments ?? {}).some(({ annulledAt }) => annulledAt === undefined)) refuse('hasPayments');
    // Left from an approval that was taken back.
    const parts = await readParts(id);
    if (parts.some(({ value }) => isBought(value))) refuse('hasPurchases');
    if (current(parts).some(({ value }) => isFromStock(value))) refuse('hasStockParts');
    const files = await Promise.all(['photos', 'documents'].map((name) => getDocs(collection(ref, name))));
    if (files.some(({ empty }) => !empty)) refuse('hasFiles');
    deleteForGood(t, ref, 'WO em Receção apagada', parts.map((part) => doc(partsOf(id), part.id)));
  });

// ----------------------------------------------------------------- payments

export type PaymentDraft = { kind: TechPaymentKind; amountCents: number; method: TechPaymentMethod; receivedOn: string };

/** One payment being recorded, corrected or annulled. The same object is used again when the owner repeats it. */
export type PaymentChange = {
  readonly orderId: string;
  readonly id: string;
  /** As it was on the screen; undefined for a new one. */
  readonly shown: TechPayment | undefined;
  readonly tried: Set<string | undefined>;
};

export const paymentChangeOf = (orderId: string, id?: string, shown?: TechPayment): PaymentChange => ({
  orderId,
  id: id ?? newPaymentId(Date.now()),
  shown,
  tried: new Set(),
});

/**
 * The work order and the event for castros-finance are written together. Without a draft, the payment is annulled: it
 * stays in the list and no longer counts.
 */
export const savePayment = ({ orderId, id, shown, tried }: PaymentChange, draft?: PaymentDraft): Promise<void> =>
  run(async (t) => {
    const { order } = await readOrder(t, orderId);
    const before = order.payments?.[id];
    // The answer to the last attempt was lost.
    if (before && tried.has(stable(before))) return;
    if (stable(before) !== stable(shown) || before?.annulledAt !== undefined) refuse('paymentChanged');
    const event = before && (await read(t, eventRef(before.eventId), BridgeEventSchema));
    if (before && !event) throw new Error('payment without its event');
    const { methods } = fundingOf(await readSettings(t));
    let after: TechPayment;
    if (!draft) {
      after = { ...(before ?? refuse('paymentChanged')), annulledAt: new Date().toISOString() };
    } else if (!before || !event) {
      after = { ...draft, fundingKey: methods[draft.method], eventId: paymentEventId(orderId, id) };
    } else {
      // The settings may have changed since: only another method moves the money elsewhere.
      after = { ...before, ...draft, fundingKey: draft.method === before.method ? before.fundingKey : methods[draft.method] };
      if (movesMoney(before, after)) after.eventId = eventIdAfter(event);
    }
    if (stable(after) === stable(before)) return;
    const changed = readable(TechWorkOrderSchema, withPayment(order, id, after), 'workOrders');
    tried.add(stable(after));
    t.update(orderRef(orderId), { [`payments.${id}`]: stored(after), payment: changed.payment, ...stamp() });
    putEvents(t, paymentEvents({ woId: orderId, woNumber: numberOf(order), paymentId: id, before, after, current: event }));
  });

/** Undefined when there are none yet: `tech/main` can exist only with the mark of the last deletion. */
async function readSettings(t: Transaction) {
  const data = (await t.get(main())).data();
  return data?.schemaVersion === undefined ? undefined : readable(TechSettingsSchema, data, 'main');
}
