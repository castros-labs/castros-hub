// What the quote window starts with, and how its parts depend on each other. The app does the same in
// lib/features/quote/quote_page.dart.
import type { TechPart, TechPriceBookEntry, TechQuoteInput, TechQuoteLineInput, TechWorkOrder } from '../../contracts/index.ts';
import { isBought, isFromStock, type Part } from './parts.ts';
import { newestPrices, priceBookId } from './priceBook.ts';
import { isApproved } from './status.ts';

export const MAX_LINES = 30;

export const EMPTY_QUOTE: TechQuoteInput = { lines: [], shippingCostCents: 0 };

/** The part that a line of an earlier quote became, once it was bought or taken from the stock. */
export function partOfLine(parts: readonly Part[], id: string): { purchased?: TechPart; taken?: TechPart } {
  const part = parts.find((other) => other.id === id)?.value;
  if (!part || part.deletedAt !== undefined) return {};
  return { ...(isBought(part) && { purchased: part }), ...(isFromStock(part) && { taken: part }) };
}

/** The draft or, without it, the last quote sent: with the real cost of what was bought since, and newer prices of the shops. */
export function openingInput(order: TechWorkOrder, parts: readonly Part[], book: (id: string) => TechPriceBookEntry | undefined): TechQuoteInput {
  const { quoteDraft, quoteInternal, deviceSnapshot } = order;
  const input = quoteDraft ?? quoteInternal?.input ?? EMPTY_QUOTE;
  const withRealCost = (line: TechQuoteLineInput): TechQuoteLineInput => {
    const { purchased, taken } = partOfLine(parts, line.id);
    if (purchased) return { ...line, unitCostCents: purchased.unitCostCents, stockItemId: undefined };
    // A draft already has what the owner chose after that.
    if (quoteDraft || !isApproved(order)) return line;
    return taken
      ? { ...line, unitCostCents: taken.unitCostCents, stockItemId: taken.stockItemId, isInHand: false }
      : { ...line, stockItemId: undefined };
  };
  return {
    ...input,
    lines: input.lines.map(withRealCost).map((line) => {
      const known = book(priceBookId(deviceSnapshot.category, line.model, line.partType, line.description));
      return { ...line, competitors: newestPrices(line.competitors, known?.competitors) };
    }),
  };
}

/** A host that left, or became a gift itself, is chosen again. */
export function withHosts(lines: readonly TechQuoteLineInput[]): TechQuoteLineInput[] {
  const hosts = new Set(lines.filter(({ isGift }) => !isGift).map(({ id }) => id));
  return lines.map((line) => (line.isGift && line.giftHostId !== undefined && hosts.has(line.giftHostId) ? line : { ...line, giftHostId: undefined }));
}
