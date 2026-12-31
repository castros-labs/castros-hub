// Parts of a cancelled work order (RF-TECH-13, 70, 71; castros-tech docs/04-domain/parts-and-stock.md;
// `tech-cancelled-parts.json`). The app has the same rules in lib/domain/parts/closure_rules.dart.
import type { TechPart, TechReturnShipment, TechWorkOrder } from '../../contracts/index.ts';
import { sum } from '../shared/money.ts';
import { refundEventId, shippingEventId } from './bridge.ts';
import { current, isFromStock, isHere, isUndecided, merged, settled, shipmentOf, withCosts, type Outcome, type Part, type PartEdit } from './parts.ts';
import { costOf, newPaymentId, withSummary, type WorkOrderCost } from './payments.ts';
import { refuse } from './refusal.ts';
import type { Stock } from './stock.ts';

/** Parts to send back together. */
export type ReturnDraft = {
  supplierId?: string | undefined;
  supplierName?: string | undefined;
  partIds: string[];
  sentOn: string;
  trackingNumber?: string | undefined;
  shippingCents: number;
  /** Absent: already paid, castros-finance is not told. */
  fundingKey?: string | undefined;
  /** What the supplier should give back. */
  refundCents: number;
};

/** What happens to the bought parts of a cancelled work order. The ones in neither wait. */
export type Destinations = { keep: readonly string[]; returns: readonly ReturnDraft[] };

export const LATER: Destinations = { keep: [], returns: [] };

type Shipments = Record<string, TechReturnShipment>;

/** New ones, by the number that goes in the ids of their events. */
export const shipmentsOf = (woId: string, drafts: readonly ReturnDraft[], nowMs: number): Shipments =>
  Object.fromEntries(
    drafts.map((draft, i) => {
      const number = newPaymentId(nowMs + i);
      const { fundingKey, refundCents, ...rest } = draft;
      return [
        number,
        {
          ...rest,
          shippingFundingKey: fundingKey,
          shippingEventId: shippingEventId(woId, number),
          refund: 'expected',
          refundCents,
          refundEventId: refundEventId(woId, number),
        } satisfies TechReturnShipment,
      ];
    }),
  );

/**
 * `order` was just cancelled, or was before: what came from the stock goes back by itself, and the bought parts go where
 * the owner says: some are kept, others leave in new shipments.
 */
export function settle(order: TechWorkOrder, parts: readonly Part[], stock: Stock, keep: readonly string[] = [], shipments: Shipments = {}): Outcome {
  if (order.status !== 'closed') return refuse('workOrderChanged');
  const sent = new Set(Object.values(shipments).flatMap(({ partIds }) => partIds));
  const kept = new Set(keep);
  const now = current(parts);
  if ([...sent, ...kept].some((id) => !now.some((part) => part.id === id))) refuse('workOrderChanged');
  const edits = now.flatMap(({ id, value: part }): PartEdit[] => {
    const isChosen = kept.has(id) || sent.has(id);
    if (isChosen && !isUndecided(part)) refuse('workOrderChanged');
    // Faulty: it stays as a cost of this one, and its claim says what happens to it.
    const isClaimed = stock.claimed.has(id);
    if (isClaimed && isChosen) refuse('partHasClaim');
    const after = destinationOf(id, part, order, stock, { isClaimed, isKept: kept.has(id), isSent: sent.has(id) });
    return after === part ? [] : [{ id, before: part, after }];
  });
  const wanted = Object.keys(shipments).length === 0 ? order : { ...order, returnShipments: { ...order.returnShipments, ...shipments } };
  return outcomeOf(wanted, parts, edits, stock);
}

function destinationOf(id: string, part: TechPart, order: TechWorkOrder, stock: Stock, is: { isClaimed: boolean; isKept: boolean; isSent: boolean }): TechPart {
  if (isFromStock(part) && isHere(part)) return is.isClaimed ? part : stock.putBack(id, part);
  if (is.isClaimed && isUndecided(part)) return { ...part, state: 'returnedToSupplier' };
  if (is.isKept) return isHere(part) ? stock.keep(id, part, order.deviceSnapshot.category) : { ...part, keepOnArrival: true };
  return is.isSent ? { ...part, state: 'returnedToSupplier' } : part;
}

/** Its claim took it out of a cancelled work order, and no shipment of this one did. */
const isOutForClaim = (order: TechWorkOrder, id: string, part: TechPart) =>
  part.state === 'returnedToSupplier' && shipmentOf(order, id) === undefined;

/**
 * Cost with the chosen parts sent back in `returns`, before anything is written. The ones from the stock go back to it.
 */
export function previewLoss(order: TechWorkOrder, parts: readonly Part[], returns: readonly ReturnDraft[], claimed: ReadonlySet<string>): WorkOrderCost {
  const counted = current(parts).filter(({ id, value }) => !isFromStock(value) || claimed.has(id));
  const cost = costOf(withCosts({ ...order, status: 'closed' }, counted.map(({ value }) => value)));
  const shipping = sum(returns.map(({ shippingCents }) => shippingCents));
  const refunds = sum(returns.map(({ refundCents }) => refundCents));
  return { ...cost, returnShipping: cost.returnShipping + shipping, refunds: cost.refunds + refunds, total: cost.total + shipping - refunds };
}

/** Parts that a reopened work order does not get back. */
export const goneParts = (order: TechWorkOrder, parts: readonly Part[], stock: Stock): TechPart[] =>
  current(parts)
    .filter(
      ({ id, value: part }) =>
        (part.state === 'returnedToSupplier' && !(stock.claimed.has(id) && isOutForClaim(order, id, part))) ||
        (part.state === 'keptInInventory' && !stock.canTakeBack(part)),
    )
    .map(({ value }) => value);

/**
 * What the work order had comes back to it, as far as it still can: a kept part that was already used elsewhere stays a
 * cost, and so does one that was sent back.
 */
export function reopen(order: TechWorkOrder, parts: readonly Part[], stock: Stock): Outcome {
  const edits = current(parts).flatMap(({ id, value: part }): PartEdit[] => {
    const after = comesBack(order, id, part, stock);
    return after ? [{ id, before: part, after }] : [];
  });
  return outcomeOf(order, parts, edits, stock);
}

function comesBack(order: TechWorkOrder, id: string, part: TechPart, stock: Stock): TechPart | undefined {
  switch (part.state) {
    case 'backToStock':
      return stock.take(id, part, part.stockItemId ?? refuse('workOrderChanged'));
    case 'keptInInventory':
      return stock.canTakeBack(part) ? stock.takeBack(id, part) : undefined;
    case 'ordered':
      return part.keepOnArrival ? { ...part, keepOnArrival: undefined } : undefined;
    case 'returnedToSupplier':
      return stock.claimed.has(id) && isOutForClaim(order, id, part)
        ? { ...part, state: part.receivedOn === undefined ? 'ordered' : 'received' }
        : undefined;
    default:
      return undefined;
  }
}

const outcomeOf = (order: TechWorkOrder, parts: readonly Part[], edits: PartEdit[], stock: Stock): Outcome => ({
  order: withSummary(settled(order, merged(parts, edits), edits)),
  parts: edits,
  stock: stock.writes,
});
