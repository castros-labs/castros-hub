// Parts of a work order (castros-tech docs/04-domain/parts-and-stock.md; `tech-part-orders.json`,
// `tech-cancelled-parts.json`). Only what reading them needs: the changes are in the app.
import type { TechOpenOrder, TechPart, TechReturnShipment, TechWorkOrder } from '../../contracts/index.ts';
import { addDays } from '../shared/dates.ts';
import { sum } from '../shared/money.ts';

export type PartCosts = { parts: number; shipping: number; warranty: { partsCents: number; shippingCents: number } | undefined };

export const isBought = (part: TechPart) => part.orderedOn !== undefined;
export const isHere = (part: TechPart) => part.state === 'received' || part.state === 'installed';
const isFromStock = (part: TechPart) => part.source === 'stock';
const isInQuote = (part: TechPart) => !part.isDropped && !part.isExtra;

/** Of a cancelled work order: the owner still has to say what happens to it. */
export const isUndecided = (part: TechPart) =>
  part.deletedAt === undefined && !isFromStock(part) && (part.state === 'ordered' || isHere(part)) && !part.keepOnArrival;

/** The first day on which an order is late: after the expected one or, without it, `lateDays` after it was made (RF-TECH-85). */
export const lateFrom = (order: TechOpenOrder, lateDays: number) =>
  order.expectedOn === undefined ? addDays(order.orderedOn, lateDays) : addDays(order.expectedOn, 1);

const partCost = (part: TechPart) => part.unitCostCents * (part.quantity - (part.expensedUnits ?? 0));
const shippingOf = (parts: readonly TechPart[]) => sum(parts.map((part) => part.shippingCents ?? 0));

/**
 * While a part of the quote is still to buy, its shipping is at least the one of the quote; the others always add
 * theirs. Cancelled, only what was bought or was already here counts. `warranty` came after the first delivery.
 */
export function partCosts(order: TechWorkOrder, parts: readonly TechPart[]): PartCosts {
  const isClosed = order.status === 'closed';
  const all = parts.filter(
    (part) => part.deletedAt === undefined && part.state !== 'backToStock' && !(isClosed && part.state === 'planned'),
  );
  const quoted = all.filter(isInQuote);
  let shipping = shippingOf(quoted);
  if (!isClosed && (quoted.some((part) => part.state === 'planned') || !quoted.some(isBought))) {
    const approved = order.quote?.approvedOn === undefined ? order.previousQuote?.internal : order.quoteInternal;
    shipping = Math.max(shipping, approved?.input.shippingCostCents ?? 0);
  }
  const rework = all.filter((part) => part.isWarrantyWork);
  const warranty = { partsCents: sum(rework.map(partCost)), shippingCents: shippingOf(rework) };
  return {
    parts: sum(all.map(partCost)),
    shipping: shipping + shippingOf(all.filter((part) => !isInQuote(part))),
    warranty: warranty.partsCents + warranty.shippingCents === 0 ? undefined : warranty,
  };
}

/** `order` with its costs added up from the parts: the sums kept in it can be behind. */
export function withCosts(order: TechWorkOrder, parts: readonly TechPart[]): TechWorkOrder {
  const { parts: partsCostCents, shipping: shippingCostCents, warranty: warrantyCost } = partCosts(order, parts);
  return { ...order, partsCostCents, shippingCostCents, warrantyCost };
}

/** Cancelled, with something bought whose destination is still to choose. Before this was asked, while it has costs. */
export function needsDecision({ closure, partsCostCents, shippingCostCents }: TechWorkOrder): boolean {
  if (closure === undefined) return false;
  return closure.undecidedParts === undefined ? partsCostCents + shippingCostCents !== 0 : closure.undecidedParts > 0;
}

export const awaitsRefund = (order: TechWorkOrder) =>
  Object.values(order.returnShipments ?? {}).some(({ refund }) => refund === 'expected');

export const shipmentOf = (order: TechWorkOrder, partId: string): TechReturnShipment | undefined =>
  Object.values(order.returnShipments ?? {}).find(({ partIds }) => partIds.includes(partId));
