// The work orders as columns, as a list by state, or as a table (RF-TECH-11).
import { ArrowRightLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../../components/cn.ts';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { TechAlerts, TechWorkOrder, TechWorkOrderStatus } from '../../../contracts/index.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { profitOf } from '../../../domain/tech/payments.ts';
import { deviceName, numberOf, type Order } from '../../../domain/tech/workOrders.ts';
import { DeviceIcon, linkClass } from '../parts.tsx';
import { orderHref } from '../search.ts';
import type { StatusFlow } from '../status/useStatusFlow.tsx';
import { closureText, STATUS_LABELS } from '../texts.tsx';
import { ExtraTargets, useDragging } from './drag.tsx';
import { OrderAge } from './OrderAge.tsx';

export type Group = { status: TechWorkOrderStatus; orders: readonly Order[] };

export type ViewProps = {
  groups: readonly Group[];
  clientOf: (order: TechWorkOrder) => string;
  today: string;
  days: TechAlerts;
  flow: StatusFlow;
};

const cardClass = 'hover:bg-accent focus-visible:ring-ring/50 block text-sm outline-none focus-visible:ring-[3px]';

/** Its loss, only for the owner like the rest of the bench. */
function lossText(order: TechWorkOrder): string | undefined {
  const profit = order.status === 'closed' ? profitOf(order) : null;
  return profit ? `prejuízo ${formatCents(-profit)}` : undefined;
}

/** What dragging does, for a finger and for the keyboard. */
function ChangeButton({ order, flow, className }: { order: Order; flow: StatusFlow; className?: string }) {
  const label = `Mudar estado de ${numberOf(order.value)}`;
  return (
    <Button variant="ghost" size="icon" aria-label={label} title="Mudar estado" disabled={flow.disabled} onClick={() => flow.choose(order)} className={className}>
      <ArrowRightLeft aria-hidden />
    </Button>
  );
}

export function Columns({ groups, clientOf, today, days, flow }: ViewProps) {
  const dragging = useDragging(flow);
  return (
    <>
      {/* The keyboard can scroll it sideways, too. */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Reparações por estado"
        className="focus-visible:ring-ring/50 grid auto-cols-[minmax(11.5rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2 outline-none focus-visible:ring-[3px]"
      >
        {groups.map(({ status, orders }) => (
          <section
            key={status}
            {...dragging.ofTarget(status)}
            className={cn('bg-muted/60 rounded-lg p-2', status === 'awaitingRepair' && 'ring-module ring-2 ring-inset', dragging.look(status))}
          >
            <StateTitle status={status} count={orders.length} className="px-1 pb-2" />
            <ul className="space-y-2">
              {orders.map(({ id, value }) => (
                <li
                  key={id}
                  {...dragging.ofCard({ id, value })}
                  className={cn('bg-card relative cursor-grab rounded-md border', (flow.busyId === id || dragging.dragged?.id === id) && 'opacity-50')}
                >
                  <HrefLink href={orderHref(id)} draggable={false} className={cn(cardClass, 'rounded-md p-2.5 pb-3')}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{numberOf(value)}</span>
                      <DeviceIcon category={value.deviceSnapshot.category} />
                    </span>
                    <span className="block break-words">{deviceName(value.deviceSnapshot)}</span>
                    <span className="text-muted-foreground block text-xs break-words">{clientOf(value)}</span>
                    <span className="mt-1 block pr-8 text-xs">
                      <OrderAge order={value} today={today} days={days} />
                    </span>
                  </HrefLink>
                  <ChangeButton order={{ id, value }} flow={flow} className="text-muted-foreground absolute right-1 bottom-1 size-8" />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <ExtraTargets dragging={dragging} />
    </>
  );
}

function StateTitle({ status, count, className }: { status: TechWorkOrderStatus; count: number; className?: string }) {
  return (
    <h2 className={cn('text-sm font-medium', className)}>
      {STATUS_LABELS[status]} <span className="text-muted-foreground tabular-nums">· {count}</span>
    </h2>
  );
}

/** On a phone, as in the app: one list from top to bottom, only with the states that have something. */
export function ByState({ groups, clientOf, today, days, flow }: ViewProps) {
  return (
    <div className="space-y-4">
      {groups.map(({ status, orders }) => (
        <section key={status} className="space-y-1.5">
          <StateTitle status={status} count={orders.length} className={cn(status === 'awaitingRepair' && 'text-module font-semibold')} />
          <ul className="bg-card divide-y rounded-lg border">
            {orders.map(({ id, value }) => (
              <li key={id} className={cn('flex items-center', flow.busyId === id && 'opacity-50')}>
                <HrefLink href={orderHref(id)} className={cn(cardClass, 'flex min-w-0 flex-1 items-start gap-3 px-3 py-2.5')}>
                  <DeviceIcon category={value.deviceSnapshot.category} className="mt-0.5" />
                  <span className="min-w-0">
                    <span className="block break-words">
                      <span className="font-semibold">{numberOf(value)}</span> {deviceName(value.deviceSnapshot)}
                    </span>
                    <span className="text-muted-foreground block text-xs break-words">
                      {[clientOf(value), value.closure && closureText(value.closure), lossText(value)].filter(Boolean).join(' · ')} ·{' '}
                      <OrderAge order={value} today={today} days={days} />
                    </span>
                  </span>
                </HrefLink>
                <ChangeButton order={{ id, value }} flow={flow} className="text-muted-foreground mr-1" />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const Th = ({ children, className }: { children: ReactNode; className?: string }) => (
  <th scope="col" className={cn('px-3 py-2 text-left font-medium whitespace-nowrap', className)}>
    {children}
  </th>
);

export function Table({ groups, clientOf, today, days, flow }: ViewProps) {
  return (
    <div className="bg-card overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="text-muted-foreground border-b text-xs">
          <tr>
            <Th>Número</Th>
            <Th>Equipamento</Th>
            <Th>Cliente</Th>
            <Th>Estado</Th>
            <Th>Há quanto tempo</Th>
            <Th>Entrada</Th>
            <Th>Saída</Th>
            <Th className="text-right">Valor</Th>
            <Th>
              <span className="sr-only">Mudar estado</span>
            </Th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {groups.flatMap(({ orders }) =>
            orders.map(({ id, value }) => {
              const end = value.closure?.closedOn ?? value.deliveredOn;
              return (
                <tr key={id} className={cn('hover:bg-accent', flow.busyId === id && 'opacity-50')}>
                  <th scope="row" className="px-3 py-2 text-left font-semibold whitespace-nowrap">
                    <HrefLink href={orderHref(id)} className={linkClass}>
                      {numberOf(value)}
                    </HrefLink>
                  </th>
                  <td className="px-3 py-2">{deviceName(value.deviceSnapshot)}</td>
                  <td className="px-3 py-2">{clientOf(value)}</td>
                  <td className="px-3 py-2">
                    {STATUS_LABELS[value.status]}
                    {value.closure && (
                      <span className="text-muted-foreground block text-xs">
                        {[closureText(value.closure), lossText(value)].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <OrderAge order={value} today={today} days={days} />
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatDate(value.receivedOn)}</td>
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">{end && formatDate(end)}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
                    {value.status !== 'closed' && value.finalPriceCents !== undefined && formatCents(value.finalPriceCents)}
                  </td>
                  <td className="px-1 py-0.5 text-right">
                    <ChangeButton order={{ id, value }} flow={flow} className="text-muted-foreground size-9" />
                  </td>
                </tr>
              );
            }),
          )}
        </tbody>
      </table>
    </div>
  );
}
