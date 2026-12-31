import type { ReactNode } from 'react';
import { Button } from '../../../components/ui/button.tsx';
import type { TechWorkOrderStatus } from '../../../contracts/index.ts';
import { beforeClosing, isPending, nextOf } from '../../../domain/tech/status.ts';
import type { Order } from '../../../domain/tech/workOrders.ts';
import { InTheApp } from '../parts.tsx';
import { STATUS_LABELS } from '../texts.tsx';
import type { StatusFlow } from './useStatusFlow.tsx';

const nextLabel = (to: TechWorkOrderStatus) => (to === 'ready' ? 'Marcar como Pronta' : to === 'delivered' ? 'Entregar' : `Passar a ${STATUS_LABELS[to]}`);

/** The usual next step of a repair, and the other ones under "Mudar estado" (RF-TECH-09). */
export function StatusActions({ order, flow, toBuy }: { order: Order; flow: StatusFlow; toBuy: number }) {
  const { value } = order;
  const { disabled } = flow;
  const next = nextOf(value);
  const needsQuote = next === 'awaitingApproval' && !value.quote;
  const isAsked = value.status === 'awaitingApproval' && isPending(value);
  const button = (label: string, run: () => void, isMain = true): ReactNode => (
    <Button variant={isMain ? 'default' : 'outline'} disabled={disabled} onClick={run} className="h-auto min-h-10 max-w-full whitespace-normal">
      {label}
    </Button>
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {isAsked ? (
          <>
            {button('Cliente aprovou', () => flow.approve(order))}
            {button('Cliente recusou', () => flow.decline(order), false)}
          </>
        ) : (
          next && !needsQuote && button(nextLabel(next), () => flow.start(order, next), toBuy === 0)
        )}
        {value.status === 'closed'
          ? button('Reabrir', () => flow.start(order, beforeClosing(value)))
          : value.status === 'delivered' && button('Voltou em garantia', () => flow.start(order, 'inWarranty'))}
        {value.status !== 'closed' && button('Mudar estado', () => flow.choose(order), false)}
      </div>
      {needsQuote && <InTheApp>O orçamento faz-se na app Tech.</InTheApp>}
      {value.status === 'awaitingParts' && toBuy > 0 && <InTheApp>{`${toBuy === 1 ? 'Falta encomendar uma peça' : `Faltam encomendar ${toBuy} peças`}. As encomendas fazem-se na app Tech.`}</InTheApp>}
    </div>
  );
}
