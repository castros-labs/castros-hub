// What is typed about the prices of a part, in its page and in the list.
import type { TechPriceBookEntry } from '../../../contracts/index.ts';
import { stable } from '../../../domain/shared/stable.ts';
import type { PriceChanges } from '../data/priceWrites.ts';
import { shopErrors, shopPriceOf, shopTexts, type ShopText } from '../shopPrices.ts';

export type PriceEdit = {
  /** As it was when the typing started. */
  shown: TechPriceBookEntry;
  shops: Record<string, ShopText>;
  comparable: boolean;
};

export const editOf = (entry: TechPriceBookEntry): PriceEdit => ({ shown: entry, shops: shopTexts(entry.competitors), comparable: entry.comparable });

export const withShop = (edit: PriceEdit, shop: string, text: ShopText): PriceEdit => ({ ...edit, shops: { ...edit.shops, [shop]: text } });

export const errorsOf = ({ shops }: PriceEdit) => shopErrors(shops);

/** Undefined when nothing is different. A price that is wrong counts as a change, so it is not lost without a word. */
export function changesOf(edit: PriceEdit, today: string): PriceChanges | undefined {
  const { shown, shops, comparable } = edit;
  const wrong = errorsOf(edit);
  const changed = Object.entries(shops).flatMap(([shop, text]) => {
    const price = shopPriceOf(text, today);
    return shop in wrong || stable(price) !== stable(shown.competitors?.[shop]) ? [[shop, price] as const] : [];
  });
  if (changed.length === 0 && comparable === shown.comparable) return undefined;
  return { shops: Object.fromEntries(changed), ...(comparable !== shown.comparable && { comparable }) };
}
