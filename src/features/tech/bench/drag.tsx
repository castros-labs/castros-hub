// Dragging a card to another state (RF-TECH-11), with what the browser already has. A finger and the keyboard use the
// button of each card instead.
import { useState, type DragEvent } from 'react';
import { cn } from '../../../components/cn.ts';
import type { TechWorkOrderStatus } from '../../../contracts/index.ts';
import { optionsOf } from '../../../domain/tech/status.ts';
import { numberOf, type Order } from '../../../domain/tech/workOrders.ts';
import type { StatusFlow } from '../status/useStatusFlow.tsx';
import { STATUS_LABELS } from '../texts.tsx';

export type Dragging = ReturnType<typeof useDragging>;

export function useDragging(flow: StatusFlow) {
  const [dragged, setDragged] = useState<Order>();
  const [over, setOver] = useState<TechWorkOrderStatus>();
  const targets = dragged ? optionsOf(dragged.value) : [];
  const end = () => {
    setDragged(undefined);
    setOver(undefined);
  };
  return {
    dragged,
    ofCard: (order: Order) => ({
      draggable: !flow.disabled,
      onDragStart: (event: DragEvent) => {
        event.dataTransfer.effectAllowed = 'move';
        // Never more than the number: it can be dropped in another program.
        event.dataTransfer.setData('text/plain', numberOf(order.value));
        // Chrome gives up when the page changes in the same instant.
        setTimeout(() => setDragged(order));
      },
      onDragEnd: end,
    }),
    ofTarget: (to: TechWorkOrderStatus) => ({
      onDragOver: (event: DragEvent) => {
        if (!targets.includes(to)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
        if (over !== to) setOver(to);
      },
      onDragLeave: (event: DragEvent) => {
        // It also fires on the way to something inside.
        if (over === to && !(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setOver(undefined);
      },
      onDrop: (event: DragEvent) => {
        if (!dragged || !targets.includes(to)) return;
        event.preventDefault();
        end();
        flow.start(dragged, to);
      },
    }),
    /** Where it cannot go is dimmed, and where it would land has a border. */
    look: (to: TechWorkOrderStatus) =>
      cn(dragged && to !== dragged.value.status && !targets.includes(to) && 'opacity-40', over === to && 'outline-ring outline-3 -outline-offset-3'),
  };
}

const EXTRA = [
  ['delivered', 'Entregue'],
  ['closed', 'Cancelada'],
] as const;

/** The two states without a column, only while a card is being dragged. */
export function ExtraTargets({ dragging }: { dragging: Dragging }) {
  if (!dragging.dragged) return null;
  return (
    <div className="fixed inset-x-0 bottom-6 z-40 mx-auto flex max-w-xl gap-3 px-4">
      {EXTRA.map(([to, label]) => (
        <div
          key={to}
          {...dragging.ofTarget(to)}
          className={cn('bg-card flex h-20 flex-1 items-center justify-center rounded-lg border-2 border-dashed text-sm font-medium shadow-lg', dragging.look(to))}
          aria-label={STATUS_LABELS[to]}
        >
          {label}
        </div>
      ))}
    </div>
  );
}
