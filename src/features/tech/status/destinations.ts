// The destination of the bought parts of a cancelled repair, while it is being chosen (RF-TECH-13, 70).
import { useState } from 'react';
import { BAD_AMOUNT, dateError } from '../../../components/fields.tsx';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { parseEuros, sum } from '../../../domain/shared/money.ts';
import type { Destinations, ReturnDraft } from '../../../domain/tech/closure.ts';
import { current, isUndecided, partCost, type Part } from '../../../domain/tech/parts.ts';
import { claims, parts } from '../data/tech.ts';

export type Shelf = { parts: readonly Part[]; claimed: ReadonlySet<string> };

/** The parts of a repair, and the ones whose claim says what happens to them. */
export function useShelf(woId: string): { shelf: Shelf | undefined; failed: boolean } {
  const own = useLive(parts(woId));
  const all = useLive(claims);
  return {
    failed: own.failed || all.failed,
    shelf: own.data && all.data && { parts: own.data.list, claimed: new Set(all.data.list.filter(({ value }) => value.woId === woId).map(({ id }) => id)) },
  };
}

export type Destination = 'later' | 'keep' | 'return';

/** Already paid: castros-finance is not told. */
export const UNTOLD = 'untold';

/** `refund` is what its parts cost until another amount is typed. */
export type ShipmentText = { shipping: string; funding: string; refund?: string | undefined; sentOn: string; tracking: string };

export type ShipmentErrors = { shipping?: string | undefined; funding?: string | undefined; refund?: string | undefined; sentOn?: string | undefined };

export type Shipment = { key: string; parts: Part[]; cost: number; text: ShipmentText; draft: ReturnDraft; errors: ShipmentErrors };

export type Choices = ReturnType<typeof useDestinations>;

export function useDestinations(shelf: Shelf | undefined) {
  const today = useToday();
  const [chosen, setChosen] = useState<Record<string, Destination>>({});
  const [alone, setAlone] = useState<ReadonlySet<string>>(new Set());
  const [texts, setTexts] = useState<Record<string, ShipmentText>>({});

  const bought = shelf ? current(shelf.parts).filter(({ id, value }) => isUndecided(value) && !shelf.claimed.has(id)) : [];
  const of = (id: string): Destination => chosen[id] ?? 'later';
  // By supplier, unless one goes on its own.
  const groups = Map.groupBy(
    bought.filter(({ id }) => of(id) === 'return'),
    ({ id, value }) => (alone.has(id) ? `part ${id}` : `from ${value.supplierId ?? ''}`),
  );
  const shipments = [...groups].map(([key, sent]): Shipment => {
    const text = texts[key] ?? { shipping: '', funding: '', sentOn: today, tracking: '' };
    const cost = sum(sent.map(({ value }) => partCost(value)));
    const shipping = text.shipping.trim() === '' ? 0 : parseEuros(text.shipping);
    const refund = text.refund === undefined ? cost : text.refund.trim() === '' ? 0 : parseEuros(text.refund);
    const isPaid = shipping !== undefined && shipping > 0;
    return {
      key,
      parts: sent,
      cost,
      text,
      draft: {
        supplierId: sent[0]?.value.supplierId,
        supplierName: sent[0]?.value.supplierName,
        partIds: sent.map(({ id }) => id),
        sentOn: text.sentOn,
        trackingNumber: text.tracking.trim() || undefined,
        shippingCents: shipping ?? 0,
        fundingKey: isPaid && text.funding !== UNTOLD ? text.funding || undefined : undefined,
        refundCents: refund ?? 0,
      },
      errors: {
        shipping: shipping === undefined ? BAD_AMOUNT : undefined,
        funding: isPaid && !text.funding ? 'Escolha uma opção.' : undefined,
        refund: refund === undefined ? BAD_AMOUNT : undefined,
        sentOn: dateError(text.sentOn, { max: today }),
      },
    };
  });

  const destinations: Destinations = {
    keep: bought.filter(({ id }) => of(id) === 'keep').map(({ id }) => id),
    returns: shipments.map(({ draft }) => draft),
  };
  return {
    bought,
    of,
    shipments,
    destinations,
    isWrong: shipments.some(({ errors }) => Object.values(errors).some(Boolean)),
    choose: (ids: readonly string[], destination: Destination) => {
      setChosen({ ...chosen, ...Object.fromEntries(ids.map((id) => [id, destination])) });
      if (destination !== 'return') setAlone(new Set([...alone].filter((id) => !ids.includes(id))));
    },
    isAlone: (id: string) => alone.has(id),
    split: (id: string) => setAlone(new Set([...alone, id])),
    join: (id: string) => setAlone(new Set([...alone].filter((other) => other !== id))),
    write: ({ key, text }: Shipment, next: Partial<ShipmentText>) => setTexts({ ...texts, [key]: { ...text, ...next } }),
  };
}
