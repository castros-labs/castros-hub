// From the quote to the parts of the work order (castros-tech docs/04-domain/wo-lifecycle.md; `quotes` of
// `tech-work-orders.json`). The app has the same rules in lib/domain/workorders/quote_rules.dart. The prices are in
// pricing.ts.
import type { TechPart, TechQuote, TechQuoteInternal, TechQuoteLineInput, TechWorkOrder, TechWorkOrderStatus } from '../../contracts/index.ts';
import { sum } from '../shared/money.ts';
import { changed, isAwaited, isBought, isFromStock, isHere, merged, withCosts, withOpenOrders, type Outcome, type Part, type PartEdit } from './parts.ts';
import { withSummary } from './payments.ts';
import { priceBookId } from './priceBook.ts';
import { refuse } from './refusal.ts';
import { enter, isApproved, isPending } from './status.ts';
import type { Stock } from './stock.ts';

const PUT_BACK = 'Cliente recusou o novo orçamento: reposto o aprovado';

const CAN_ISSUE: readonly TechWorkOrderStatus[] = ['received', 'diagnosing', 'awaitingApproval', 'awaitingParts', 'awaitingRepair', 'repairing'];

export const canIssue = (order: TechWorkOrder) => order.deliveredOn === undefined && CAN_ISSUE.includes(order.status);

/** Undefined when a quote can be sent. */
export function checkIssue(order: TechWorkOrder, reason?: string): 'notAllowed' | 'needsReason' | undefined {
  if (!canIssue(order)) return 'notAllowed';
  return isApproved(order) && !reason?.trim() ? 'needsReason' : undefined;
}

/** Kept in the history: the total the client had accepted, and why it changed. */
const newQuoteNote = (approved: number, reason: string) => `Novo orçamento (antes ${Math.trunc(approved / 100)} €): ${reason.trim()}`.slice(0, 200);

/**
 * `order` with `quote` sent. The approved one, if any, waits behind it: its parts and its price stay until the client
 * answers. Correcting one that the client did not accept yet is not a change of state.
 */
export function issue(order: TechWorkOrder, quote: TechQuote, internal: TechQuoteInternal, { reason, at }: { reason?: string | undefined; at: string }): TechWorkOrder {
  if (checkIssue(order, reason)) refuse('statusChange');
  const { quote: before, quoteInternal: beforeInternal, status } = order;
  const approved = isApproved(order) && before && beforeInternal ? { quote: before, internal: beforeInternal, status } : undefined;
  const after: TechWorkOrder = { ...order, quote, quoteInternal: internal, quoteDraft: undefined, previousQuote: approved ?? order.previousQuote };
  if (status === 'awaitingApproval') return after;
  return enter(after, 'awaitingApproval', at, approved && newQuoteNote(approved.quote.totalCents, reason ?? ''));
}

type Approval = { on: string; at: string; stock: Stock; to?: TechWorkOrderStatus | undefined };

/**
 * The client accepted: the lines become parts with the price frozen. Without `to`, it waits for the parts still to buy,
 * if any.
 */
export function approve(order: TechWorkOrder, parts: readonly Part[], { on, at, stock, to }: Approval): Outcome {
  const { quote, quoteInternal: internal } = order;
  if (!quote || !internal || !isPending(order)) return refuse('statusChange');
  const stored = new Map(parts.filter(({ value }) => !value.isExtra).map(({ id, value }) => [id, value]));
  const edits = internal.input.lines.map((line, i): PartEdit => {
    const before = stored.get(line.id);
    stored.delete(line.id);
    const price = quote.lines[i]?.clientUnitCents ?? refuse('statusChange');
    return { id: line.id, before, after: partOf(order, line, price, before, on, stock) };
  });
  edits.push(...leaveOut(stored, at, stock));
  const all = merged(parts, edits);
  const after = withSummary({
    ...order,
    quote: { ...quote, approvedOn: on },
    previousQuote: undefined,
    finalPriceCents: quote.totalCents,
    laborCents: quote.laborCents,
    shippingClientCents: quote.shippingCents,
    partsClientCents: sum(quote.lines.map(({ clientUnitCents, quantity }) => clientUnitCents * quantity)),
  });
  return {
    order: enter(withOpenOrders(withCosts(after, all), edits), to ?? (all.some(isAwaited) ? 'awaitingParts' : 'awaitingRepair'), at),
    parts: changed(edits),
    stock: stock.writes,
  };
}

/**
 * One step back to "Aguarda Aprovação", where `order` already is: the parts still to buy go, the ones from the stock go
 * back to it, and the others stay as a cost.
 */
export function takeBackApproval(order: TechWorkOrder, parts: readonly Part[], { at, stock }: { at: string; stock: Stock }): Outcome {
  const { quote } = order;
  if (quote?.approvedOn === undefined) return { order, parts: [], stock: [] };
  const edits = leaveOut(new Map(parts.filter(({ value }) => !value.isExtra).map(({ id, value }) => [id, value])), at, stock);
  const after = withSummary({
    ...order,
    quote: { ...quote, approvedOn: undefined },
    finalPriceCents: undefined,
    laborCents: undefined,
    shippingClientCents: undefined,
    partsClientCents: 0,
  });
  return { order: withCosts(after, merged(parts, edits)), parts: changed(edits), stock: stock.writes };
}

/** The client refused the new quote: back to the approved one, whose parts never left. */
export function putBack(order: TechWorkOrder, at: string): Outcome {
  const { previousQuote: previous } = order;
  if (!previous || order.status !== 'awaitingApproval') return refuse('statusChange');
  const after = { ...order, quote: previous.quote, quoteInternal: previous.internal, quoteDraft: undefined, previousQuote: undefined };
  return { order: enter(after, previous.status, at, PUT_BACK), parts: [], stock: [] };
}

/** To buy, or already here: nothing left of the stock but the number of its last movement. */
const notFromStock = (part: TechPart): TechPart => ({
  ...part,
  source: 'purchase',
  receivedOn: undefined,
  installedOn: undefined,
  stockItemId: undefined,
  expensedUnits: undefined,
  expensedWoIds: undefined,
});

/** The part of `line`. One that is not just to buy keeps its order and its state, and what it really cost. */
function partOf(order: TechWorkOrder, line: TechQuoteLineInput, clientUnitCents: number, before: TechPart | undefined, on: string, stock: Stock): TechPart {
  let kept = before?.deletedAt === undefined ? before : undefined;
  const wasBought = kept !== undefined && isBought(kept);
  const stockItemId = wasBought ? undefined : line.stockItemId;
  // The same units stay where they are.
  if (kept && isFromStock(kept) && (kept.stockItemId !== stockItemId || kept.quantity !== line.quantity)) {
    kept = { ...notFromStock(stock.putBack(line.id, kept)), state: 'planned' };
  }
  // Buying more of it is another line: this purchase is what it is.
  if (kept && wasBought && kept.quantity !== line.quantity) refuse('orderedQuantity');
  const { partType, description, model, quantity, unitCostCents, margin, isGift } = line;
  const isIn = (line.isInHand && !wasBought) || (kept !== undefined && isHere(kept));
  const bookId = priceBookId(order.deviceSnapshot.category, model, partType, description);
  const part: TechPart = kept ?? {
    source: 'purchase',
    state: 'planned',
    bridgeEventId: before?.bridgeEventId,
    stockMovementId: before?.stockMovementId,
    priceBookId: bookId,
    partType,
    description,
    model,
    quantity,
    unitCostCents,
    margin,
    clientUnitCents,
    isGift,
    schemaVersion: 1,
  };
  const isTaken = isFromStock(part);
  const after: TechPart = {
    ...part,
    state: isIn && part.state === 'planned' ? 'received' : part.state,
    receivedOn: isIn ? (part.receivedOn ?? on) : undefined,
    priceBookId: bookId,
    partType,
    description,
    model,
    quantity,
    unitCostCents: wasBought || isTaken ? part.unitCostCents : unitCostCents,
    margin,
    clientUnitCents,
    isGift,
    giftHostPartId: line.giftHostId,
    isDropped: undefined,
  };
  return stockItemId === undefined || isTaken ? after : stock.take(line.id, after, stockItemId);
}

const leaveOut = (parts: ReadonlyMap<string, TechPart>, at: string, stock: Stock): PartEdit[] =>
  [...parts]
    .filter(([, part]) => part.deletedAt === undefined)
    .map(([id, part]) => ({
      id,
      before: part,
      after:
        isFromStock(part) && !stock.claimed.has(id)
          ? { ...stock.putBack(id, part), deletedAt: at }
          : part.state === 'planned'
            ? { ...part, deletedAt: at }
            : { ...part, isDropped: true, clientUnitCents: 0 },
    }));
