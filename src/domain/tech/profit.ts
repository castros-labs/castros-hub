// Profit of a month or of a year (RF-TECH-29, 30, 51, 52; castros-tech docs/04-domain/pricing-payments-profit.md,
// `tech-profit.json`). Worked out each time from the work orders: no totals are stored, so none can be left behind.
// Only for the owner.
import type { DeviceCategory, TechClaim, TechOverheadExpense, TechWorkOrder } from '../../contracts/index.ts';
import { addMonths, monthOf, previousMonth, type PreviousMonth } from '../shared/dates.ts';
import type { Entry } from '../shared/entry.ts';
import { ratio, sum } from '../shared/money.ts';
import { claimCosts } from './claims.ts';
import { needsDecision } from './parts.ts';
import { costOf } from './payments.ts';
import type { Order } from './workOrders.ts';

/** `of`: "2026-12" or "2026". `until`: only up to that day. */
export type Period = { of: string; until?: string | undefined };

export const isIn = ({ of, until }: Period, day: string) => day.startsWith(of) && (until === undefined || day <= until);

/** What a work order, or a claim of one, adds to the profit of a period. A cost is negative. */
export type ProfitEntry = {
  kind: 'delivered' | 'warranty' | 'cancelled' | 'claim';
  /** Of the work order. */
  orderId: string;
  /** Missing when it was deleted, or cannot be read. */
  order: TechWorkOrder | undefined;
  claimId?: string;
  on: string;
  amount: number;
  /** Of a delivered one: price, parts and shipping that make its amount. */
  made?: { revenue: number; parts: number; shipping: number };
};

export type Profit = {
  revenue: number;
  /** Without the ones of returns in warranty, which are in `warranty`. */
  parts: number;
  /** With what was sent back to the suppliers, less their refunds: it can be below zero. */
  shipping: number;
  /** Returns in warranty, and the claims to the suppliers: below zero when they gave back more. */
  warranty: number;
  closedLoss: number;
  overhead: number;
  /** After every cost. */
  total: number;
  /** Of each delivered work order, without the cancelled ones and the overhead. Null when nothing was delivered. */
  average: number | null;
  deliveredCount: number;
  closedCount: number;
  /** Cancelled ones with parts that may still be kept or sent back: `closedLoss` can change. */
  undecidedCount: number;
  byCategory: Partial<Record<DeviceCategory, number>>;
  /** The newest first. */
  entries: ProfitEntry[];
};

/** What the accounts of the Tech are made of. */
export type Books = {
  orders: readonly Order[];
  expenses: readonly TechOverheadExpense[];
  claims: readonly Entry<TechClaim>[];
};

const reworkOf = ({ warrantyCost }: TechWorkOrder) => (warrantyCost ? warrantyCost.partsCents + warrantyCost.shippingCents : 0);

/** The costs of a return in warranty count at the last delivery. Undefined before the first return was delivered. */
const reworkDay = (order: TechWorkOrder) =>
  order.redeliveredOn ?? (order.status === 'delivered' ? order.deliveredOn : undefined);

/** Day on which a work order counts as delivered. A cancelled one never does. */
export const deliveredOn = (order: TechWorkOrder) => (order.status === 'closed' ? undefined : order.deliveredOn);

export function profitIn({ orders, expenses, claims }: Books, period: Period): Profit {
  const entries: ProfitEntry[] = [];
  const byCategory: Partial<Record<DeviceCategory, number>> = {};
  let [revenue, parts, shipping, warranty, closedLoss, undecidedCount] = [0, 0, 0, 0, 0, 0];
  for (const { id: orderId, value: order } of orders) {
    const cost = costOf(order);
    if (order.status === 'closed' && order.closure) {
      const { closedOn } = order.closure;
      if (!isIn(period, closedOn)) continue;
      closedLoss += cost.total;
      if (needsDecision(order)) undecidedCount += 1;
      entries.push({ kind: 'cancelled', orderId, order, on: closedOn, amount: -cost.total });
      continue;
    }
    const day = order.deliveredOn;
    if (day === undefined) continue;
    if (isIn(period, day)) {
      const price = order.finalPriceCents ?? 0;
      const quoted = cost.parts - (order.warrantyCost?.partsCents ?? 0);
      // Sent back: of a work order that was cancelled and then reopened.
      const sent = cost.shipping - (order.warrantyCost?.shippingCents ?? 0) + cost.returnShipping - cost.refunds;
      revenue += price;
      parts += quoted;
      shipping += sent;
      const { category } = order.deviceSnapshot;
      byCategory[category] = (byCategory[category] ?? 0) + 1;
      entries.push({ kind: 'delivered', orderId, order, on: day, amount: price - quoted - sent, made: { revenue: price, parts: quoted, shipping: sent } });
    }
    const [rework, on] = [reworkOf(order), reworkDay(order)];
    if (rework !== 0 && on !== undefined && isIn(period, on)) {
      warranty += rework;
      entries.push({ kind: 'warranty', orderId, order, on, amount: -rework });
    }
  }
  const byId = new Map(orders.map(({ id, value }) => [id, value]));
  for (const { id: claimId, value: claim } of claims) {
    for (const { on, amount } of claimCosts(claim)) {
      if (!isIn(period, on)) continue;
      warranty += amount;
      entries.push({ kind: 'claim', orderId: claim.woId, order: byId.get(claim.woId), claimId, on, amount: -amount });
    }
  }
  const overhead = sum(
    expenses.filter((e) => e.deletedAt === undefined && isIn(period, e.spentOn)).map(({ totalCents }) => totalCents),
  );
  const margin = revenue - parts - shipping - warranty;
  const deliveredCount = sum(Object.values(byCategory));
  return {
    revenue,
    parts,
    shipping,
    warranty,
    closedLoss,
    overhead,
    total: margin - closedLoss - overhead,
    average: deliveredCount === 0 ? null : ratio(margin, 1, deliveredCount),
    deliveredCount,
    closedCount: entries.filter(({ kind }) => kind === 'cancelled').length,
    undecidedCount,
    byCategory,
    entries: entries.sort((a, b) => (a.on === b.on ? 0 : a.on < b.on ? 1 : -1)),
  };
}

const isNothing = ({ entries, overhead }: Profit) => entries.length === 0 && overhead === 0;

/** "Este mês" against the same day of the previous one (RF-TECH-51; `comparisons` of `tech-profit.json`). */
export type ProfitComparison = PreviousMonth & {
  current: Profit;
  /** Null when nothing at all happened in the previous month. */
  previous: Profit | null;
};

export function compareProfit(books: Books, today: string): ProfitComparison {
  const compared = previousMonth(today);
  const month = monthOf(compared.previousDate);
  return {
    ...compared,
    current: profitIn(books, { of: monthOf(today) }),
    previous: isNothing(profitIn(books, { of: month })) ? null : profitIn(books, { of: month, until: compared.previousDate }),
  };
}

/** The period of the same length before `of`. */
export const periodBefore = (of: string) => (of.length === 4 ? String(Number(of) - 1).padStart(4, '0') : addMonths(of, -1));
