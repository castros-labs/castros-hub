// Order of the cards of a "Hoje" screen (RF-HUB-43). "Atenção" is not one of them: it is always there, at the top. The
// apps have the same rules (packages/castros_core lib/src/home/home_layout.dart).
import type { DashboardLayout } from '../../contracts/index.ts';

export type CardSlot<C extends string> = { card: C; visible: boolean };

/** Every one of `cards` once, in the stored order. One that did not exist when it was stored goes last. */
export function cardSlots<C extends string>(cards: readonly C[], stored: DashboardLayout | null | undefined): CardSlot<C>[] {
  const known = (stored?.order ?? []).flatMap((id) => cards.filter((card) => card === id));
  const hidden = new Set<string>(stored?.hiddenCards);
  return [...new Set([...known, ...cards])].map((card) => ({ card, visible: !hidden.has(card) }));
}

export const layoutOf = (slots: readonly CardSlot<string>[]): DashboardLayout => ({
  order: slots.map(({ card }) => card),
  hiddenCards: slots.filter(({ visible }) => !visible).map(({ card }) => card),
});
