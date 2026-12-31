// Quote prices (castros-tech docs/04-domain/pricing-payments-profit.md; `tech-pricing.json`). Integer cents only. The app
// has the same rules in lib/domain/pricing/pricing.dart.
import type {
  TechMargin,
  TechPricing,
  TechQuote,
  TechQuoteAdjustment,
  TechQuoteChannel,
  TechQuoteComparison,
  TechQuoteInput,
  TechQuoteInternal,
  TechQuoteLineInput,
  TechQuoteStep,
  TechQuoteStepReason,
  TechQuoteWarning,
  TechReferenceShop,
} from '../../contracts/index.ts';
import { ratio, sum } from '../shared/money.ts';

/** What applies until the owner changes something. */
export const DEFAULT_PRICING: TechPricing = {
  brackets: [
    { upToCents: 5_000, rateBp: 1_000 },
    { upToCents: 15_000, rateBp: 600 },
    { upToCents: null, rateBp: 300 },
  ],
  minMarginCents: 100,
  maxMarginCents: null,
  lineRoundingStepCents: 100,
  totalStepCents: 500,
  defaultLaborCents: 2_000,
  competitorBrackets: [
    { upToCents: 5_000, rateBp: 8_500 },
    { upToCents: 15_000, rateBp: 8_000 },
    { upToCents: 30_000, rateBp: 7_500 },
    { upToCents: null, rateBp: 7_000 },
  ],
  competitorCeilingGapBp: 1_000,
  competitorStepCents: 500,
  minProfitCents: 2_000,
  referenceShops: [
    { id: 'shopA', name: 'Loja A', includesLabor: true, active: true },
    { id: 'shopB', name: 'Loja B', includesLabor: true, active: true },
  ],
  referenceStaleAfterDays: 60,
  marginProfiles: [],
};

const BP = 10_000;

/** A line with its price. `baseUnit` is the cost the margin was applied to: undefined for a gift. */
export type PricedLine = { input: TechQuoteLineInput; baseUnit: number | undefined; clientUnit: number };

/** A quote worked out from what the owner typed. Internal: what the client may see comes only from `toQuote`. */
export type PricedQuote = {
  input: TechQuoteInput;
  lines: PricedLine[];
  shippingClient: number;
  partsClient: number;
  partsCost: number;
  /** Undefined when the total was typed. */
  roundedTotal: number | undefined;
  adjustments: TechQuoteAdjustment[];
  total: number;
  labor: number;
  profit: number;
  /** Undefined without comparable parts. */
  comparison: TechQuoteComparison | undefined;
  /** What each shop charges for the same; undefined when it misses a price. */
  perShop: { shop: TechReferenceShop; total: number | undefined }[];
  warnings: TechQuoteWarning[];
};

const roundUp = (amount: number, step: number) => Math.trunc((amount + step - 1) / step) * step;

/** Each slice of `amount` at its own rate, so a bracket never makes a price jump. */
function marginal(amount: number, brackets: TechPricing['brackets']): number {
  let from = 0;
  let scaled = 0;
  for (const { upToCents, rateBp } of brackets) {
    const to = upToCents === null || upToCents > amount ? amount : upToCents;
    if (to > from) scaled += (to - from) * rateBp;
    if (upToCents === null || upToCents >= amount) break;
    from = upToCents;
  }
  return ratio(scaled, 1, BP);
}

function autoMargin(cost: number, { brackets, minMarginCents, maxMarginCents }: TechPricing): number {
  const margin = Math.max(marginal(cost, brackets), minMarginCents);
  return maxMarginCents === null ? margin : Math.min(margin, maxMarginCents);
}

export function clientUnit(cost: number, { mode, value = 0 }: TechMargin, pricing: TechPricing): number {
  switch (mode) {
    case 'price':
      return value;
    case 'auto':
      return roundUp(cost + autoMargin(cost, pricing), pricing.lineRoundingStepCents);
    case 'percent':
      return roundUp(cost + ratio(cost, value, BP), pricing.lineRoundingStepCents);
    case 'amount':
      return roundUp(cost + value, pricing.lineRoundingStepCents);
  }
}

export const targetOf = (reference: number, pricing: TechPricing) => marginal(reference, pricing.competitorBrackets);
export const ceilingOf = (reference: number, pricing: TechPricing) => targetOf(reference, pricing) + ratio(reference, pricing.competitorCeilingGapBp, BP);

export const isWholeEuros = (price: number, pricing: TechPricing) => price % pricing.lineRoundingStepCents === 0;
export const isValidTotal = (total: number, pricing: TechPricing) => total % pricing.totalStepCents === 0;

/** The shops that a quote is compared with: their prices include the labour. */
export const activeShops = ({ referenceShops }: TechPricing) => referenceShops.filter(({ active, includesLabor }) => active && includesLabor);

/** The line that carries the cost of `gift`: the one chosen, or the dearest. */
export function hostOf(gift: TechQuoteLineInput, lines: readonly TechQuoteLineInput[]): TechQuoteLineInput | undefined {
  const paid = lines.filter(({ isGift }) => !isGift);
  const dearest = paid.reduce<TechQuoteLineInput | undefined>((best, line) => (best && best.unitCostCents >= line.unitCostCents ? best : line), undefined);
  return paid.find(({ id }) => id === gift.giftHostId) ?? dearest;
}

export function priceQuote(input: TechQuoteInput, pricing: TechPricing): PricedQuote {
  const { lines: typed, shippingCostCents } = input;
  const hosted = new Map<string, number>();
  for (const gift of typed.filter(({ isGift }) => isGift)) {
    const host = hostOf(gift, typed);
    if (host) hosted.set(host.id, (hosted.get(host.id) ?? 0) + gift.unitCostCents * gift.quantity);
  }
  const lines = typed.map((line): PricedLine => {
    if (line.isGift) return { input: line, baseUnit: undefined, clientUnit: 0 };
    const baseUnit = line.unitCostCents + ratio(hosted.get(line.id) ?? 0, 1, line.quantity);
    return { input: line, baseUnit, clientUnit: clientUnit(baseUnit, line.margin, pricing) };
  });
  const partsClient = sum(lines.map((line) => line.clientUnit * line.input.quantity));
  const partsCost = sum(typed.map(({ unitCostCents, quantity }) => unitCostCents * quantity));
  const shippingClient = roundUp(shippingCostCents, pricing.lineRoundingStepCents);
  const profitAt = (total: number) => total - partsCost - shippingCostCents;

  const comparable = typed.filter((line) => line.comparable && !line.isGift);
  const perShop = comparable.length === 0 ? [] : activeShops(pricing).map((shop) => ({ shop, total: shopTotal(shop.id, comparable) }));
  const cheapest = perShop.reduce<Reference | undefined>(
    (best, { shop, total }) => (total === undefined || (best && total >= best.total) ? best : { id: shop.id, total }),
    undefined,
  );

  let total = input.totalCents;
  let roundedTotal: number | undefined;
  let adjustments: TechQuoteAdjustment[] = [];
  if (total === undefined) {
    roundedTotal = roundUp(partsClient + shippingClient + (input.laborCents ?? pricing.defaultLaborCents), pricing.totalStepCents);
    adjustments = [{ step: 'roundUpTo5', totalCents: roundedTotal }, ...(cheapest ? adjust(roundedTotal, cheapest.total, profitAt, pricing) : [])];
    total = adjustments.at(-1)?.totalCents ?? roundedTotal;
  }

  const comparison = comparable.length === 0 ? undefined : compare(total, cheapest, pricing);
  const labor = total - partsClient - shippingClient;
  const profit = profitAt(total);
  const warnings: TechQuoteWarning[] = [];
  if (profit < pricing.minProfitCents) warnings.push('belowMinProfit');
  if (labor < 0) warnings.push('negativeLabor');
  if (comparison?.status === 'aboveCompetitor') warnings.push('aboveCompetitor');
  if (comparison?.status === 'incomplete') warnings.push('referenceMissing');
  return { input, lines, shippingClient, partsClient, partsCost, roundedTotal, adjustments, total, labor, profit, comparison, perShop, warnings };
}

/** The cheapest shop with a price for everything. */
type Reference = { id: string; total: number };

function shopTotal(shopId: string, lines: readonly TechQuoteLineInput[]): number | undefined {
  let total = 0;
  for (const { competitors, quantity } of lines) {
    const price = competitors[shopId];
    if (!price) return undefined;
    total += price.priceCents * quantity;
  }
  return total;
}

/** Up to the target without passing the ceiling, or one step down without losing the least profit. */
function adjust(rounded: number, reference: number, profitAt: (total: number) => number, pricing: TechPricing): TechQuoteAdjustment[] {
  const target = targetOf(reference, pricing);
  const ceiling = ceilingOf(reference, pricing);
  const { competitorStepCents, minProfitCents } = pricing;
  const at = (step: TechQuoteStep, totalCents: number, reason: TechQuoteStepReason): TechQuoteAdjustment => ({ step, totalCents, reason });
  if (rounded > ceiling) {
    const lower = rounded - competitorStepCents;
    return [profitAt(lower) < minProfitCents ? at('keep', rounded, 'minProfitFloor') : at('minus5', lower, 'aboveTarget')];
  }
  if (rounded >= target) return [at('keep', rounded, 'betweenTargetAndCeiling')];
  const steps: TechQuoteAdjustment[] = [];
  let total = rounded;
  while (total < target) {
    if (total + competitorStepCents > ceiling) return [...steps, at('stop', total, 'plus5WouldExceedCeiling')];
    total += competitorStepCents;
    steps.push(at('plus5', total, 'belowTarget'));
  }
  return steps;
}

function compare(total: number, cheapest: Reference | undefined, pricing: TechPricing): TechQuoteComparison {
  if (!cheapest) return { status: 'incomplete' };
  const { id, total: reference } = cheapest;
  const ceilingCents = ceilingOf(reference, pricing);
  return {
    status: total <= ceilingCents ? 'competitive' : total <= reference ? 'close' : 'aboveCompetitor',
    cheapestShopId: id,
    competitorTotalCents: reference,
    targetCents: targetOf(reference, pricing),
    ceilingCents,
    ratioBp: ratio(total, BP, reference),
  };
}

/** Client prices only (RF-TECH-66). */
export const toQuote = (priced: PricedQuote, sentOn: string, channel: TechQuoteChannel): TechQuote => ({
  lines: priced.lines.map(({ input: { id, description, quantity, isGift }, clientUnit: clientUnitCents }) => ({
    partId: id,
    description,
    quantity,
    clientUnitCents,
    isGift,
  })),
  laborCents: priced.labor,
  shippingCents: priced.shippingClient,
  totalCents: priced.total,
  sentOn,
  channel,
});

/** How the total was reached. Only for the owner. */
export const toInternal = ({ input, roundedTotal, adjustments, comparison, partsCost, profit, warnings }: PricedQuote): TechQuoteInternal => ({
  input,
  mode: roundedTotal === undefined ? 'manual' : 'auto',
  roundedTotalCents: roundedTotal,
  adjustments,
  comparison,
  partsCostCents: partsCost,
  profitCents: profit,
  warnings,
});
