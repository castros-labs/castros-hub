// What is typed in the quote window, and the quote that it makes.
import type {
  DeviceCategory,
  TechMargin,
  TechMarginProfile,
  TechPartType,
  TechPriceBookEntry,
  TechPricing,
  TechQuoteInput,
  TechQuoteLineInput,
  TechShopPrice,
  TechStockItem,
} from '../../../contracts/index.ts';
import { BAD_AMOUNT, REQUIRED } from '../../../components/fields.tsx';
import { euroInput, formatCents } from '../../../core/i18n/format.ts';
import { parseEuros } from '../../../domain/shared/money.ts';
import { isComparable, priceBookId } from '../../../domain/tech/priceBook.ts';
import { isValidTotal, isWholeEuros } from '../../../domain/tech/pricing.ts';
import { withHosts } from '../../../domain/tech/quoteInput.ts';
import { PART_LABELS } from '../texts.tsx';

export type Origin = 'toBuy' | 'stock' | 'inHand';

/** `choice`: empty for automatic, a mode, or `p:` and the id of a profile, which is `kept` as it was chosen. */
type MarginText = { choice: string; text: string; kept?: TechMargin | undefined };

/** `seen` is a price with its day: the text can still be it. `isConfirmed`: seen again today. */
export type ShopText = { text: string; seen?: TechShopPrice | undefined; isConfirmed?: boolean };

export type LineText = {
  id: string;
  type: TechPartType | '';
  description: string;
  model: string;
  quantity: string;
  cost: string;
  origin: Origin;
  stockItemId: string | undefined;
  margin: MarginText;
  isGift: boolean;
  /** Empty: the dearest part. */
  hostId: string;
  comparable: boolean;
  shops: Record<string, ShopText>;
  /** Id in the price book of the part whose shop prices are in the form. */
  pricedId: string | undefined;
};

export type QuoteText = { lines: LineText[]; labor: string; shipping: string; isTyped: boolean; total: string };

export type Update = (line: LineText) => LineText;
export type Book = (id: string) => TechPriceBookEntry | undefined;

const AUTO: MarginText = { choice: '', text: '' };
const FREE: MarginText = { choice: 'price', text: euroInput(0) };

/** More than this is a typing mistake. */
const MAX_CENTS = 9_999_999;
const MAX_PERCENT_BP = 1_000_000;
/** What the contract keeps: the shops cost thousands more. */
const MAX_ADJUSTMENTS = 400;

export function amountOf(text: string): number | undefined {
  const cents = parseEuros(text);
  return cents !== undefined && cents <= MAX_CENTS ? cents : undefined;
}

const percentText = (basisPoints: number) => (basisPoints % 100 === 0 ? String(basisPoints / 100) : euroInput(basisPoints));

function marginText(margin: TechMargin, profiles: readonly TechMarginProfile[]): MarginText {
  const { mode, value = 0, profileId } = margin;
  if (mode === 'auto') return AUTO;
  if (profiles.some(({ id }) => id === profileId)) return { choice: `p:${profileId}`, text: '', kept: margin };
  return { choice: mode, text: mode === 'percent' ? percentText(value) : euroInput(value) };
}

/** Chosen in the list. */
export function chooseMargin(choice: string, profiles: readonly TechMarginProfile[]): MarginText {
  const profile = profiles.find(({ id }) => choice === `p:${id}`);
  return profile ? { choice, text: '', kept: { mode: profile.mode, value: profile.value, profileId: profile.id } } : { choice, text: '' };
}

function marginOf({ choice, text, kept }: MarginText): TechMargin | undefined {
  if (choice === '') return { mode: 'auto' };
  if (kept) return kept;
  const value = choice === 'percent' ? parseEuros(text) : amountOf(text);
  if (value === undefined || (choice === 'percent' && value > MAX_PERCENT_BP)) return undefined;
  return { mode: choice as TechMargin['mode'], value };
}

const shopTexts = (prices: Readonly<Record<string, TechShopPrice>> = {}): LineText['shops'] =>
  Object.fromEntries(Object.entries(prices).map(([shop, seen]) => [shop, { text: euroInput(seen.priceCents), seen }]));

/** What is written about a shop. Undefined without a price. */
export function shopPriceOf({ text, seen, isConfirmed }: ShopText, today: string): TechShopPrice | undefined {
  const priceCents = amountOf(text);
  // 0 is no price, as in the app.
  if (!priceCents) return undefined;
  return seen && priceCents === seen.priceCents && !isConfirmed ? seen : { priceCents, observedOn: today };
}

export function lineText(line: TechQuoteLineInput, category: DeviceCategory, pricing: TechPricing): LineText {
  return {
    id: line.id,
    type: line.partType,
    description: line.description,
    model: line.model,
    quantity: String(line.quantity),
    cost: euroInput(line.unitCostCents),
    origin: line.stockItemId !== undefined ? 'stock' : line.isInHand ? 'inHand' : 'toBuy',
    stockItemId: line.stockItemId,
    margin: marginText(line.margin, pricing.marginProfiles),
    isGift: line.isGift,
    hostId: line.giftHostId ?? '',
    comparable: line.comparable,
    shops: shopTexts(line.competitors),
    pricedId: priceBookId(category, line.model, line.partType, line.description),
  };
}

export const newLine = (id: string, model: string): LineText => ({
  id,
  type: '',
  description: '',
  model,
  quantity: '1',
  cost: '',
  origin: 'toBuy',
  stockItemId: undefined,
  margin: AUTO,
  isGift: false,
  hostId: '',
  comparable: true,
  shops: {},
  pricedId: undefined,
});

export const quoteText = (input: TechQuoteInput, category: DeviceCategory, pricing: TechPricing): QuoteText => ({
  lines: input.lines.map((line) => lineText(line, category, pricing)),
  labor: input.laborCents === undefined ? '' : euroInput(input.laborCents),
  shipping: input.shippingCostCents === 0 ? '' : euroInput(input.shippingCostCents),
  isTyped: input.totalCents !== undefined,
  total: input.totalCents === undefined ? '' : euroInput(input.totalCents),
});

// ------------------------------------------------------- what one field does to others

const bookId = ({ type, model, description }: LineText, category: DeviceCategory) => (type === '' ? undefined : priceBookId(category, model, type, description));

/** The shop prices of the part as it is now. */
function learn(line: LineText, category: DeviceCategory, book: Book): LineText {
  const pricedId = bookId(line, category);
  if (line.type === '' || pricedId === undefined) return line;
  const known = book(pricedId);
  return { ...line, comparable: known?.comparable ?? isComparable(line.type), shops: shopTexts(known?.competitors), pricedId };
}

/** A description still as proposed follows the type. */
export function changeType(line: LineText, type: TechPartType, category: DeviceCategory, book: Book): LineText {
  const isProposed = line.description.trim() === '' || (line.type !== '' && line.description === PART_LABELS[line.type]);
  const description = isProposed ? (type === 'other' ? '' : PART_LABELS[type]) : line.description;
  return learn({ ...line, type, description }, category, book);
}

/** Once the model is typed: another one is another part, with other prices. */
export const afterModel = (line: LineText, category: DeviceCategory, book: Book): LineText => (bookId(line, category) === line.pricedId ? line : learn(line, category, book));

/** The description may have turned it into a part already priced. What was typed stays. */
export function afterDescription(line: LineText, category: DeviceCategory, book: Book): LineText {
  const pricedId = bookId(line, category);
  if (pricedId === undefined || pricedId === line.pricedId) return line;
  const typed = Object.fromEntries(Object.entries(line.shops).filter(([, { text }]) => text.trim() !== ''));
  return { ...line, shops: { ...shopTexts(book(pricedId)?.competitors), ...typed }, pricedId };
}

/** A part that the client brings costs 0, and nothing is charged for it. */
export function changeCost(line: LineText, cost: string): LineText {
  const cents = amountOf(cost);
  const isFree = line.margin.choice === 'price' && amountOf(line.margin.text) === 0;
  if (cents === 0 && line.margin.choice === '') return { ...line, cost, margin: FREE };
  return cents !== undefined && cents > 0 && isFree ? { ...line, cost, margin: AUTO } : { ...line, cost };
}

/** A part already quoted for this model. */
export const fromEntry = (line: LineText, id: string, entry: TechPriceBookEntry, pricing: TechPricing): LineText => ({
  ...line,
  type: entry.partType,
  description: entry.description,
  cost: euroInput(entry.lastCostCents),
  margin: entry.lastMargin ? marginText(entry.lastMargin, pricing.marginProfiles) : AUTO,
  comparable: entry.comparable,
  shops: shopTexts(entry.competitors),
  pricedId: id,
});

export function fromStock(line: LineText, id: string, item: TechStockItem, category: DeviceCategory, book: Book): LineText {
  // What the client reads can already be written.
  const description = line.type !== item.partType || line.description.trim() === '' ? item.description : line.description;
  const learned = learn({ ...line, type: item.partType, description }, category, book);
  return changeCost({ ...learned, origin: 'stock', stockItemId: id }, euroInput(item.avgUnitCostCents));
}

// ------------------------------------------------------------------------ errors

export type LineErrors = { type?: string; description?: string; model?: string; quantity?: string; cost?: string; margin?: string; shops: Record<string, string> };

/** `bought`: units already bought for an earlier quote. */
export function lineErrors(line: LineText, bought: number | undefined, pricing: TechPricing): LineErrors {
  const { type, description, model, quantity, cost, margin, isGift, comparable } = line;
  const errors: LineErrors = { shops: {} };
  if (type === '') errors.type = 'Escolha o tipo.';
  if (description.trim() === '') errors.description = REQUIRED;
  if (model.trim() === '') errors.model = REQUIRED;
  if (!/^[1-9]\d?$/.test(quantity.trim())) errors.quantity = 'Indique um número de 1 a 99.';
  else if (bought !== undefined && bought !== Number(quantity)) errors.quantity = `Já comprou ${bought}. Para mais, junte outra peça.`;
  if (amountOf(cost) === undefined) errors.cost = cost.trim() === '' ? 'Indique o custo. Trazida pelo cliente: 0.' : BAD_AMOUNT;
  if (isGift) return errors;
  const value = marginOf(margin);
  if (!value) errors.margin = margin.choice === 'percent' ? 'Percentagem inválida. Exemplo: 150' : BAD_AMOUNT;
  else if (value.mode === 'price' && !isWholeEuros(value.value ?? 0, pricing)) errors.margin = 'O preço tem de ser em euros inteiros.';
  if (comparable) {
    for (const [shop, { text }] of Object.entries(line.shops)) if (text.trim() !== '' && amountOf(text) === undefined) errors.shops[shop] = BAD_AMOUNT;
  }
  return errors;
}

export const hasErrors = ({ shops, ...others }: LineErrors) => Object.keys(others).length > 0 || Object.keys(shops).length > 0;

export type ValueErrors = { labor?: string; shipping?: string; total?: string };

export function valueErrors({ labor, shipping, isTyped, total }: QuoteText, pricing: TechPricing): ValueErrors {
  const errors: ValueErrors = {};
  if (labor.trim() !== '' && amountOf(labor) === undefined) errors.labor = BAD_AMOUNT;
  if (shipping.trim() !== '' && amountOf(shipping) === undefined) errors.shipping = BAD_AMOUNT;
  if (isTyped) {
    const cents = amountOf(total);
    if (cents === undefined) errors.total = total.trim() === '' ? REQUIRED : BAD_AMOUNT;
    else if (!isValidTotal(cents, pricing)) errors.total = `O total tem de ser múltiplo de ${formatCents(pricing.totalStepCents)}.`;
  }
  return errors;
}

export const isTooFar = (adjustments: readonly unknown[]) => adjustments.length > MAX_ADJUSTMENTS;

// ----------------------------------------------------------------- the quote it makes

/** Undefined while something is missing. */
function inputOfLine(line: LineText, today: string): TechQuoteLineInput | undefined {
  const unitCostCents = amountOf(line.cost);
  // The margin of a gift is not used, but it is there for when it stops being one.
  const margin = marginOf(line.margin) ?? (line.isGift ? { mode: 'auto' as const } : undefined);
  if (line.type === '' || unitCostCents === undefined || !margin) return undefined;
  const competitors = Object.entries(line.shops).flatMap(([shop, text]) => {
    const price = shopPriceOf(text, today);
    return price ? [[shop, price] as const] : [];
  });
  return {
    id: line.id,
    partType: line.type,
    description: line.description.trim(),
    model: line.model.trim(),
    quantity: Number(line.quantity),
    unitCostCents,
    margin,
    isGift: line.isGift,
    giftHostId: line.isGift && line.hostId !== '' ? line.hostId : undefined,
    isInHand: line.origin === 'inHand',
    stockItemId: line.origin === 'stock' ? line.stockItemId : undefined,
    comparable: line.comparable,
    competitors: Object.fromEntries(competitors),
  };
}

/** Parts and values that are still wrong are left out: the total is of what is complete. */
export function inputOf(text: QuoteText, isReady: (line: LineText) => boolean, today: string, pricing: TechPricing): TechQuoteInput {
  const errors = valueErrors(text, pricing);
  const labor = amountOf(text.labor);
  const total = text.isTyped && !errors.total ? amountOf(text.total) : undefined;
  return {
    lines: withHosts(text.lines.filter(isReady).flatMap((line) => inputOfLine(line, today) ?? [])),
    shippingCostCents: amountOf(text.shipping) ?? 0,
    ...(labor !== undefined && { laborCents: labor }),
    ...(total !== undefined && { totalCents: total }),
  };
}
