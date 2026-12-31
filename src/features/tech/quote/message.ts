import type { TechQuote, TechWorkOrder } from '../../../contracts/index.ts';
import { formatCents } from '../../../core/i18n/format.ts';
import { deviceName } from '../../../domain/tech/workOrders.ts';

/** "70 €": prices for the client have no cents. */
const euros = (cents: number) => (cents % 100 === 0 && Math.abs(cents) < 100_000 ? `${cents / 100}\u00A0€` : formatCents(cents));

/** The same as in the app. It is built from `TechQuote`, which has no cost, margin or shop (RF-TECH-66). */
export function quoteMessage({ clientSnapshot, deviceSnapshot }: TechWorkOrder, { lines, shippingCents, laborCents, totalCents }: TechQuote): string {
  const items = [
    ...lines.map(({ quantity, description, isGift, clientUnitCents }) =>
      [quantity > 1 && `${quantity} ×`, description, isGift ? 'oferta' : euros(clientUnitCents * quantity)].filter(Boolean).join(' '),
    ),
    shippingCents > 0 && `portes ${euros(shippingCents)}`,
    laborCents > 0 && `mão de obra ${euros(laborCents)}`,
    laborCents < 0 && `desconto ${euros(-laborCents)}`,
  ].filter(Boolean);
  return [
    `Olá ${clientSnapshot.name}! O orçamento para o ${deviceName(deviceSnapshot)}`,
    `é de ${euros(totalCents)}${items.length === 0 ? '' : ` (${items.join(', ')})`}.`,
    'O orçamento é gratuito. Avanço com a reparação?',
  ].join(' ');
}

/** With the text already written, for the owner to send. */
export const whatsAppHref = (phoneE164: string, text: string) => `https://wa.me/${phoneE164.slice(1)}?text=${encodeURIComponent(text)}`;
