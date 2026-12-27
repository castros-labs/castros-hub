// What the client paid and still owes, and what a repair costs (castros-tech docs/04-domain/pricing-payments-profit.md;
// `tech-pricing.json` paymentStatus, `tech-payments.json`). The app has the same rules in lib/domain/payments.
import type { TechPayment, TechPaymentStatus, TechWorkOrder } from '../../contracts/index.ts';
import { sum } from '../shared/money.ts';

export type PaymentSummary = {
  status: TechPaymentStatus;
  /** Received minus refunded. Negative when more was given back. */
  paid: number;
  deposit: number;
  /** Null while there is no final price to charge. */
  due: number | null;
};

/** Money of a cancelled or repaired work order, at cost. Only for the owner. */
export type WorkOrderCost = { parts: number; shipping: number; returnShipping: number; refunds: number; total: number };

const signed = ({ kind, amountCents }: TechPayment) => (kind === 'refund' ? -amountCents : amountCents);

/** Always added up from `payments`: the summary kept in the work order can be behind. */
export function paymentSummary(order: Pick<TechWorkOrder, 'payments' | 'status' | 'finalPriceCents'>): PaymentSummary {
  const counted = Object.values(order.payments ?? {}).filter((payment) => payment.annulledAt === undefined);
  const paid = sum(counted.map(signed));
  const isClosed = order.status === 'closed';
  const price = isClosed ? undefined : order.finalPriceCents;
  return {
    status: isClosed
      ? paid > 0
        ? 'depositToRefund'
        : 'settled'
      : price !== undefined && paid >= price
        ? 'paid'
        : paid > 0
          ? 'partial'
          : 'unpaid',
    paid,
    deposit: sum(counted.filter(({ kind }) => kind === 'deposit').map(({ amountCents }) => amountCents)),
    due: price === undefined ? null : Math.max(price - paid, 0),
  };
}

/** Repaired and not paid in full yet: what is owed. Null when nothing is (RF-TECH-51). */
export function receivable(order: TechWorkOrder): number | null {
  if (order.status !== 'ready' && order.status !== 'delivered' && order.status !== 'inWarranty') return null;
  const { due } = paymentSummary(order);
  return due !== null && due > 0 ? due : null;
}

/** The client already has the device and still owes (RF-TECH-55). */
export const isOverdue = (order: TechWorkOrder) => order.status !== 'ready' && receivable(order) !== null;

/** Cancelled, and the client did not get the money back yet. */
export const owesDeposit = (order: TechWorkOrder) => paymentSummary(order).status === 'depositToRefund';

/** With what was sent back to the suppliers. A refund counts from the moment it is expected. */
export function costOf(
  order: Pick<TechWorkOrder, 'partsCostCents' | 'shippingCostCents' | 'returnShipments'>,
): WorkOrderCost {
  const shipments = Object.values(order.returnShipments ?? {});
  const returnShipping = sum(shipments.map(({ shippingCents }) => shippingCents));
  const refunds = sum(shipments.map(({ refund, refundCents }) => (refund === 'none' ? 0 : refundCents)));
  const { partsCostCents: parts, shippingCostCents: shipping } = order;
  return { parts, shipping, returnShipping, refunds, total: parts + shipping + returnShipping - refunds };
}

/**
 * Null while there is no final price. Cancelled, it is the loss; null when that was before the destination of the
 * parts was asked (RF-TECH-28).
 */
export function profitOf(order: TechWorkOrder): number | null {
  const { total } = costOf(order);
  if (order.status === 'closed') return order.closure?.undecidedParts === undefined ? null : -total;
  return order.finalPriceCents === undefined ? null : order.finalPriceCents - total;
}
