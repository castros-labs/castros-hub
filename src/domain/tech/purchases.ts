// What the owner does to the parts of a work order, from the purchase to the installation (RF-TECH-16, 18, 21, 82;
// castros-tech docs/04-domain/parts-and-stock.md; `tech-part-orders.json`). The app has the same rules in
// lib/domain/parts/part_rules.dart.
import type { TechPart, TechPartType, TechSupplierWarranty, TechWorkOrder } from '../../contracts/index.ts';
import { addDays, addMonths, dateIn, dayOf, daysInMonth, monthOf } from '../shared/dates.ts';
import { current, isAwaited, isBought, isFromStock, isHere, merged, notFromStock, settled, type Outcome, type Part, type PartEdit } from './parts.ts';
import { priceBookId } from './priceBook.ts';
import { refuse } from './refusal.ts';
import { enter } from './status.ts';
import type { Stock } from './stock.ts';
import { isOpen } from './workOrders.ts';

const ALL_HERE = 'Todas as peças rececionadas';

/** A purchase as the owner typed it. */
export type PurchaseDraft = {
  supplierId: string | undefined;
  supplierName: string | undefined;
  warranty: TechSupplierWarranty | undefined;
  orderedOn: string;
  /** Undefined while it is on its way. */
  receivedOn: string | undefined;
  expectedOn: string | undefined;
  orderRef: string;
  tracking: string;
  /** Undefined: already paid, castros-finance is not told. */
  fundingKey: string | undefined;
  shippingCents: number;
  /** What each part really cost. The first one carries the shipping. */
  costs: readonly { id: string; unitCostCents: number }[];
};

/** A part added outside the quote. `stockItemId`: taken from the stock. */
export type ExtraDraft = {
  partType: TechPartType;
  description: string;
  model: string;
  quantity: number;
  unitCostCents: number;
  stockItemId: string | undefined;
};

type When = { at: string };
type WithStock = When & { stock: Stock };

/** Last day of the supplier warranty (RF-TECH-18). Months are clamped to the end of the month. */
export function warrantyUntil(receivedOn: string | undefined, warranty: TechSupplierWarranty | undefined): string | undefined {
  if (receivedOn === undefined || warranty === undefined) return undefined;
  if (warranty.unit === 'days') return addDays(receivedOn, warranty.value);
  const month = addMonths(monthOf(receivedOn), warranty.value);
  return dateIn(month, Math.min(dayOf(receivedOn), daysInMonth(month)));
}

export const isPlanned = (part: TechPart) => part.deletedAt === undefined && part.state === 'planned';
export const canAddExtra = (order: TechWorkOrder) => isOpen(order.status);
export const canReturnToStock = (order: TechWorkOrder, part: TechPart) =>
  isFromStock(part) && isHere(part) && part.deletedAt === undefined && order.status !== 'closed';

/** Only one added by the owner and not bought: the others leave with a new quote. One from the stock goes back to it. */
export const canRemove = (part: TechPart) => part.isExtra === true && !isBought(part) && !isFromStock(part);

const text = (typed: string) => typed.trim() || undefined;

const find = (parts: readonly Part[], id: string): TechPart => current(parts).find((part) => part.id === id)?.value ?? refuse('workOrderChanged');

/** The cost before it was bought. */
const quotedCost = (order: TechWorkOrder, id: string) =>
  (order.previousQuote?.internal ?? order.quoteInternal)?.input.lines.find((line) => line.id === id)?.unitCostCents;

/** `hasArrival`: with the last one here, the repair can start (RF-TECH-82). */
function settle(order: TechWorkOrder, parts: readonly Part[], edits: PartEdit[], { at, hasArrival = false, stock }: When & { hasArrival?: boolean; stock?: Stock }): Outcome {
  const all = merged(parts, edits);
  const after = settled(order, all, edits);
  const canStart = hasArrival && order.status === 'awaitingParts' && !all.some(isAwaited);
  return { order: canStart ? enter(after, 'awaitingRepair', at, ALL_HERE) : after, parts: edits, stock: stock?.writes ?? [] };
}

const purchased = (part: TechPart, id: string, draft: PurchaseDraft, receivedOn: string | undefined): TechPart => ({
  ...part,
  supplierId: draft.supplierId,
  supplierName: draft.supplierName,
  orderedOn: draft.orderedOn,
  orderRef: text(draft.orderRef),
  trackingNumber: text(draft.tracking),
  expectedOn: draft.expectedOn,
  receivedOn,
  warranty: draft.warranty,
  warrantyUntil: warrantyUntil(receivedOn, draft.warranty),
  unitCostCents: draft.costs.find((cost) => cost.id === id)?.unitCostCents ?? refuse('workOrderChanged'),
  shippingCents: draft.shippingCents > 0 && draft.costs[0]?.id === id ? draft.shippingCents : undefined,
  fundingKey: draft.fundingKey,
});

/** Something was bought. What the owner already has at the counter arrives at once. */
export function buy(order: TechWorkOrder, parts: readonly Part[], draft: PurchaseDraft, { at }: When): Outcome {
  const edits = draft.costs.map(({ id }): PartEdit => {
    const part = find(parts, id);
    // Kept, sent back or from the stock: not one to buy.
    if (isBought(part) || isFromStock(part) || !(isPlanned(part) || isHere(part))) refuse('workOrderChanged');
    const arrivedOn = part.receivedOn ?? draft.receivedOn;
    const state = isHere(part) ? part.state : arrivedOn === undefined ? 'ordered' : 'received';
    return { id, before: part, after: { ...purchased(part, id, draft, arrivedOn), state } };
  });
  return settle(order, parts, edits, { at, hasArrival: draft.receivedOn !== undefined });
}

/** `draft` is the whole purchase of the part `id` as it should have been. */
export function correct(order: TechWorkOrder, parts: readonly Part[], id: string, draft: PurchaseDraft, { at }: When): Outcome {
  const part = find(parts, id);
  if (!isBought(part)) refuse('workOrderChanged');
  const after = purchased(part, id, draft, isHere(part) ? (draft.receivedOn ?? part.receivedOn) : undefined);
  return settle(order, parts, [{ id, before: part, after }], { at });
}

/** The order was cancelled, or never existed. A part that is already here stays. */
export function annul(order: TechWorkOrder, parts: readonly Part[], id: string, { at }: When): Outcome {
  const part = find(parts, id);
  if (!isBought(part)) refuse('workOrderChanged');
  const after: TechPart = {
    ...part,
    state: isHere(part) ? part.state : 'planned',
    supplierId: undefined,
    supplierName: undefined,
    orderedOn: undefined,
    orderRef: undefined,
    trackingNumber: undefined,
    expectedOn: undefined,
    warranty: undefined,
    warrantyUntil: undefined,
    shippingCents: undefined,
    fundingKey: undefined,
    unitCostCents: quotedCost(order, id) ?? part.unitCostCents,
    // Nothing is left of a part that was only kept because of its cost.
    deletedAt: part.isDropped && !isHere(part) ? at : undefined,
  };
  return settle(order, parts, [{ id, before: part, after }], { at });
}

export function arrive(order: TechWorkOrder, parts: readonly Part[], id: string, on: string, { at, stock }: WithStock): Outcome {
  const part = find(parts, id);
  if (part.state !== 'ordered') refuse('workOrderChanged');
  const arrived: TechPart = { ...part, state: 'received', receivedOn: on, warrantyUntil: warrantyUntil(on, part.warranty) };
  // The work order was cancelled meanwhile.
  const after = part.keepOnArrival ? stock.keep(id, arrived, order.deviceSnapshot.category) : arrived;
  return settle(order, parts, [{ id, before: part, after }], { at, hasArrival: true, stock });
}

/** It did not arrive after all. */
export function unarrive(order: TechWorkOrder, parts: readonly Part[], id: string, { at }: When): Outcome {
  const part = find(parts, id);
  if (part.state !== 'received' || isFromStock(part)) refuse('workOrderChanged');
  const after: TechPart = { ...part, state: isBought(part) ? 'ordered' : 'planned', receivedOn: undefined, warrantyUntil: undefined };
  return settle(order, parts, [{ id, before: part, after }], { at });
}

/** Used in the repair, or not after all: `on` is undefined when it was not. */
export function setInstalled(order: TechWorkOrder, parts: readonly Part[], id: string, on: string | undefined, { at }: When): Outcome {
  const part = find(parts, id);
  if (!isHere(part)) refuse('workOrderChanged');
  const after: TechPart = { ...part, state: on === undefined ? 'received' : 'installed', installedOn: on };
  return settle(order, parts, [{ id, before: part, after }], { at });
}

/** A cost of the owner: the price for the client stays as it was. */
export function addExtra(order: TechWorkOrder, parts: readonly Part[], id: string, draft: ExtraDraft, { at, stock }: WithStock): Outcome {
  if (!canAddExtra(order)) refuse('statusChange');
  const { stockItemId, partType, description, model, quantity, unitCostCents } = draft;
  const part: TechPart = {
    source: 'purchase',
    state: 'planned',
    priceBookId: priceBookId(order.deviceSnapshot.category, model, partType, description),
    partType,
    description,
    model,
    quantity,
    unitCostCents,
    margin: { mode: 'price', value: 0 },
    clientUnitCents: 0,
    isGift: false,
    isExtra: true,
    isWarrantyWork: order.deliveredOn === undefined ? undefined : true,
    schemaVersion: 1,
  };
  const after = stockItemId === undefined ? part : stock.take(id, part, stockItemId);
  return settle(order, parts, [{ id, before: undefined, after }], { at, stock });
}

/** One still to buy comes from the stock after all. */
export function takeFromStock(order: TechWorkOrder, parts: readonly Part[], id: string, itemId: string, { at, stock }: WithStock): Outcome {
  const part = find(parts, id);
  if (!isPlanned(part) || order.status === 'closed') refuse('workOrderChanged');
  return settle(order, parts, [{ id, before: part, after: stock.take(id, part, itemId) }], { at, hasArrival: true, stock });
}

/** It was not used after all. One of the quote is to buy again; one added by the owner leaves. */
export function returnToStock(order: TechWorkOrder, parts: readonly Part[], id: string, { at, stock }: WithStock): Outcome {
  const part = find(parts, id);
  if (!canReturnToStock(order, part)) refuse('workOrderChanged');
  const back = stock.putBack(id, part);
  const after: TechPart = part.isExtra
    ? { ...back, deletedAt: at }
    : { ...notFromStock(back), state: 'planned', unitCostCents: quotedCost(order, id) ?? part.unitCostCents };
  return settle(order, parts, [{ id, before: part, after }], { at, stock });
}

export function remove(order: TechWorkOrder, parts: readonly Part[], id: string, { at }: When): Outcome {
  const part = find(parts, id);
  if (!canRemove(part)) refuse('workOrderChanged');
  return settle(order, parts, [{ id, before: part, after: { ...part, deletedAt: at } }], { at, hasArrival: true });
}
