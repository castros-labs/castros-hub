// The prices of the reference shops as they are typed, in a quote and in "Preços de referência".
import { BAD_AMOUNT } from '../../components/fields.tsx';
import type { TechShopPrice } from '../../contracts/index.ts';
import { euroInput } from '../../core/i18n/format.ts';
import { parseEuros } from '../../domain/shared/money.ts';

/** `seen` is a price with its day: the text can still be it. `isConfirmed`: seen again today. */
export type ShopText = { text: string; seen?: TechShopPrice | undefined; isConfirmed?: boolean };

/** More than this is a typing mistake. */
const MAX_CENTS = 9_999_999;

export function amountOf(text: string): number | undefined {
  const cents = parseEuros(text);
  return cents !== undefined && cents <= MAX_CENTS ? cents : undefined;
}

export const shopTexts = (prices: Readonly<Record<string, TechShopPrice>> = {}): Record<string, ShopText> =>
  Object.fromEntries(Object.entries(prices).map(([shop, seen]) => [shop, { text: euroInput(seen.priceCents), seen }]));

/** What is written about a shop. Undefined without a price. */
export function shopPriceOf({ text, seen, isConfirmed }: ShopText, today: string): TechShopPrice | undefined {
  const priceCents = amountOf(text);
  // 0 is no price, as in the app.
  if (!priceCents) return undefined;
  return seen && priceCents === seen.priceCents && !isConfirmed ? seen : { priceCents, observedOn: today };
}

/** By shop. An empty one is not wrong. */
export const shopErrors = (shops: Readonly<Record<string, ShopText>>): Record<string, string> =>
  Object.fromEntries(Object.entries(shops).flatMap(([shop, { text }]) => (text.trim() !== '' && amountOf(text) === undefined ? [[shop, BAD_AMOUNT]] : [])));
