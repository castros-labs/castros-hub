// The price book (castros-tech docs/04-domain/price-references.md): which part is which, how old its prices are, and what
// each quote teaches it. The app has the same rules in lib/domain/price_book/price_book_rules.dart.
import type {
  DeviceCategory,
  TechPart,
  TechPartType,
  TechPriceBookEntry,
  TechPriceObservation,
  TechPricing,
  TechReferenceShop,
  TechShopPrice,
} from '../../contracts/index.ts';
import { daysBetween } from '../shared/dates.ts';
import { stable } from '../shared/stable.ts';
import { normalizeText } from '../shared/text.ts';
import { activeShops, type PricedQuote } from './pricing.ts';

type Prices = Readonly<Record<string, TechShopPrice>>;

export const PRICE_FILTERS = ['withoutReference', 'stale', 'aboveCompetitor'] as const;
export type PriceFilter = (typeof PRICE_FILTERS)[number];

/** A film and an adhesive are both accessories: the description tells them apart. */
function partKey(category: DeviceCategory, model: string, type: TechPartType, description: string): string {
  const what = type === 'other' || type === 'accessory' ? normalizeText(description) : type;
  return [normalizeText(category), normalizeText(model), what].join('|');
}

const idOf = (key: string) => key.replaceAll('/', '-');

/** Id of a part in the price book and in the stock, the same in every device. */
export const priceBookId = (category: DeviceCategory, model: string, type: TechPartType, description: string) =>
  idOf(partKey(category, model, type, description));

/** A shop already includes the adhesive and the screws in its service. */
export const isComparable = (type: TechPartType) => type !== 'accessory';

export const isStale = ({ observedOn }: TechShopPrice, today: string, pricing: TechPricing) => daysBetween(observedOn, today) > pricing.referenceStaleAfterDays;

/** Shops whose price is missing or old. */
export const shopsToAsk = (prices: Prices, today: string, pricing: TechPricing): TechReferenceShop[] =>
  activeShops(pricing).filter(({ id }) => {
    const price = prices[id];
    return price === undefined || isStale(price, today, pricing);
  });

export function passesFilter(entry: TechPriceBookEntry, filter: PriceFilter, today: string, pricing: TechPricing): boolean {
  const prices = activeShops(pricing).map(({ id }) => entry.competitors?.[id]);
  switch (filter) {
    case 'withoutReference':
      return entry.comparable && prices.every((price) => price === undefined);
    case 'stale':
      return entry.comparable && prices.some((price) => price !== undefined && isStale(price, today, pricing));
    case 'aboveCompetitor':
      return entry.lastStatus === 'aboveCompetitor';
  }
}

/** Every word of the search, in the model or in the description. */
export function matchesEntry({ model, description }: TechPriceBookEntry, query: string): boolean {
  const text = normalizeText(`${model} ${description}`);
  return normalizeText(query)
    .split(' ')
    .every((word) => text.includes(word));
}

/** Parts already quoted for that model. */
export const isOfModel = (entry: TechPriceBookEntry, category: DeviceCategory, model: string) =>
  entry.deviceCategory === category && normalizeText(entry.model) === normalizeText(model);

const isOlder = (price: TechShopPrice, known: TechShopPrice | undefined) => known !== undefined && known.observedOn > price.observedOn;

/** `prices` with the ones of the book that are at least as recent. */
export const newestPrices = (prices: Prices, known: Prices = {}): Record<string, TechShopPrice> => ({
  ...prices,
  ...Object.fromEntries(Object.entries(known).filter(([shop, price]) => !isOlder(price, prices[shop]))),
});

/**
 * `keep` with what `drop` knows: the newest price of each shop, and the cost and the price to the client of the last quote.
 * A last quote that was a gift says nothing about the price to the client.
 */
export function mergeEntries(keep: TechPriceBookEntry, drop: TechPriceBookEntry): TechPriceBookEntry {
  const [last, other] = drop.lastQuotedOn > keep.lastQuotedOn ? [drop, keep] : [keep, drop];
  const { lastClientUnitCents, lastMargin, lastStatus } = last.lastClientUnitCents === undefined ? other : last;
  const competitors = newestPrices(drop.competitors ?? {}, keep.competitors);
  return {
    ...keep,
    competitors: Object.keys(competitors).length > 0 ? competitors : undefined,
    lastCostCents: last.lastCostCents,
    lastClientUnitCents,
    lastMargin,
    lastStatus,
    lastQuotedOn: last.lastQuotedOn,
    quotedIn: [...new Set([...keep.quotedIn, ...drop.quotedIn])],
  };
}

/** What one line of a quote, or one purchase, writes in the book. */
export type Lesson = {
  id: string;
  /** A gift says nothing about the price of the part, and a purchase only about its cost. */
  fields: Partial<Omit<TechPriceBookEntry, 'competitors' | 'quotedIn'>>;
  /** Only the ones that the book does not have yet. */
  prices: Record<string, TechShopPrice>;
  observations: { id: string; value: TechPriceObservation }[];
  /** The work order joins the ones where it was quoted. */
  isQuoted: boolean;
};

const costSeen = (woId: string, on: string, priceCents: number) => ({
  id: `cost-${woId}-${on}`,
  value: { kind: 'cost' as const, priceCents, observedOn: on, woId, schemaVersion: 1 },
});

/** The real cost of a part bought for the work order `woId`. One that was never quoted needs the whole entry. */
export function costLesson(part: TechPart, category: DeviceCategory, woId: string, on: string, isKnown: boolean): Lesson {
  const { priceBookId: id, model, partType, description, unitCostCents: lastCostCents } = part;
  const all = {
    partKey: partKey(category, model, partType, description),
    deviceCategory: category,
    model,
    partType,
    description,
    comparable: isComparable(partType),
    lastQuotedOn: on,
    schemaVersion: 1,
  };
  return { id, fields: { ...(!isKnown && all), lastCostCents }, prices: {}, observations: [costSeen(woId, on, lastCostCents)], isQuoted: !isKnown };
}

/** Every part of a quote sent for the work order `woId`. `known`: the prices already in the book, by its id. */
export function lessonsOf(priced: PricedQuote, category: DeviceCategory, woId: string, today: string, known: (id: string) => Prices | undefined): Lesson[] {
  return priced.lines.map(({ input, clientUnit }) => {
    const key = partKey(category, input.model, input.partType, input.description);
    const id = idOf(key);
    const before = known(id) ?? {};
    const prices = Object.entries(input.competitors).filter(([shop, price]) => stable(price) !== stable(before[shop]) && !isOlder(price, before[shop]));
    return {
      id,
      fields: {
        partKey: key,
        deviceCategory: category,
        model: input.model,
        partType: input.partType,
        description: input.description,
        comparable: input.comparable,
        lastCostCents: input.unitCostCents,
        ...(!input.isGift && {
          lastClientUnitCents: clientUnit,
          lastMargin: input.margin,
          ...(input.comparable && priced.comparison && { lastStatus: priced.comparison.status }),
        }),
        lastQuotedOn: today,
        schemaVersion: 1,
      },
      prices: Object.fromEntries(prices),
      observations: [
        costSeen(woId, today, input.unitCostCents),
        ...prices.map(([shopId, { priceCents, observedOn }]) => ({
          id: `${shopId}-${observedOn}`,
          value: { kind: 'competitor' as const, shopId, priceCents, observedOn, woId, schemaVersion: 1 },
        })),
      ],
      isQuoted: true,
    };
  });
}
