import { HrefLink } from '../../../components/HrefLink.tsx';
import { Section } from '../../../components/Section.tsx';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { deviceName, numberOf, type Order } from '../../../domain/tech/workOrders.ts';
import { orderHref } from '../search.ts';
import { closureText, STATUS_LABELS } from '../texts.tsx';

/** The work orders of a client, or of one device (RF-TECH-05). The last intake first. */
export function OrderHistory({ orders, hasDevice = false }: { orders: readonly Order[]; hasDevice?: boolean }) {
  const all = [...orders].sort((a, b) => b.value.receivedOn.localeCompare(a.value.receivedOn));
  return (
    <Section title={`Reparações · ${all.length}`}>
      {all.length === 0 ? (
        <p className="text-muted-foreground text-sm">Ainda não há reparações.</p>
      ) : (
        <ul className="-mx-2 divide-y">
          {all.map(({ id, value }) => {
            const end = value.deliveredOn ?? value.closure?.closedOn;
            const price = value.deliveredOn === undefined ? undefined : value.finalPriceCents;
            return (
              <li key={id}>
                <HrefLink href={orderHref(id)} className="hover:bg-accent focus-visible:ring-ring/50 block rounded-md px-2 py-2 text-sm outline-none focus-visible:ring-[3px]">
                  <span className="block font-medium">
                    {numberOf(value)} · {STATUS_LABELS[value.status]}
                  </span>
                  <span className="text-muted-foreground block text-xs break-words">
                    {[
                      hasDevice && deviceName(value.deviceSnapshot),
                      `${formatDate(value.receivedOn)}${end ? ` a ${formatDate(end)}` : ''}`,
                      price !== undefined && formatCents(price),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <span className="block text-xs break-words">{value.closure ? closureText(value.closure) : value.resolution}</span>
                </HrefLink>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
