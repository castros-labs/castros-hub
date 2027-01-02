import { cn } from '../../../components/cn.ts';
import { Section } from '../../../components/Section.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { InvalidNotice } from '../../../components/states.tsx';
import type { TechAlerts, TechClaim, TechPart, TechPartState, TechWorkOrder } from '../../../contracts/index.ts';
import type { Docs } from '../../../core/firebase/documents.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { daysBetween } from '../../../domain/shared/dates.ts';
import { isBought, isHere, lateFrom } from '../../../domain/tech/parts.ts';
import { canAddExtra, isPlanned } from '../../../domain/tech/purchases.ts';
import { numberOf } from '../../../domain/tech/workOrders.ts';
import { PartActions } from '../orders/PartActions.tsx';
import type { PartFlow } from '../orders/usePartFlow.tsx';
import { Tracking } from '../parts.tsx';
import { CLAIM_LABELS, daysAgo } from '../texts.tsx';

export const partName = ({ quantity, description }: TechPart) => (quantity === 1 ? description : `${quantity} × ${description}`);

/** A part that a claim brought: the claim has its id. */
const isReplacement = (id: string, claims: Docs<TechClaim> | undefined) =>
  claims?.list.some(({ value }) => value.replacement?.partId === id) ?? false;

function stateText(part: TechPart, order: TechWorkOrder, isClaimed: boolean): string {
  const on = (day: string | undefined) => (day === undefined ? '' : ` a ${formatDate(day)}`);
  const texts: Record<TechPartState, string> = {
    planned: order.status === 'closed' ? 'Não chegou a ser comprada' : 'Pendente de compra',
    ordered: `Encomendada${on(part.orderedOn)}`,
    received: part.source === 'stock' ? `Do stock,${on(part.receivedOn)}` : `Rececionada${on(part.receivedOn)}`,
    installed: `Instalada${on(part.installedOn)}`,
    keptInInventory: 'Guardada em inventário',
    returnedToSupplier: isClaimed ? 'Em reclamação ao fornecedor' : 'Devolvida ao fornecedor',
    backToStock: 'Voltou ao stock',
  };
  return [texts[part.state], part.supplierName].filter(Boolean).join(' · ');
}

/** Its cost is already the loss of a cancelled work order (RF-TECH-71). */
function expensedText({ quantity, expensedUnits, expensedWoIds }: TechPart, orders: Docs<TechWorkOrder>): string {
  const numbers = (expensedWoIds ?? []).flatMap((id) => {
    const order = orders.find(id);
    return order ? [numberOf(order)] : [];
  });
  return [
    expensedUnits === quantity ? 'Custo já contabilizado' : `Custo de ${expensedUnits} já contabilizado`,
    numbers.length === 0 ? 'noutra reparação' : `na ${new Intl.ListFormat('pt', { type: 'disjunction' }).format(numbers)}`,
  ].join(' ');
}

function warrantyText({ warranty, warrantyUntil }: TechPart, today: string): string | undefined {
  if (warrantyUntil === undefined) return warranty ? undefined : 'Sem garantia do fornecedor';
  return `Garantia do fornecedor ${today > warrantyUntil ? 'terminou a' : 'até'} ${formatDate(warrantyUntil)}`;
}

/** The parts, from the purchase to the installation (RF-TECH-16, 18, 82, 85). Without costs: they are under "Só para si". */
export function PartsSection({
  order,
  parts,
  claims,
  orders,
  today,
  days,
  flow,
}: {
  order: TechWorkOrder;
  parts: Docs<TechPart>;
  claims: Docs<TechClaim> | undefined;
  orders: Docs<TechWorkOrder>;
  today: string;
  days: TechAlerts;
  flow: PartFlow;
}) {
  const current = parts.list.filter(({ value }) => value.deletedAt === undefined);
  const toBuy = current.filter(({ value }) => isPlanned(value));
  return (
    <Section
      title={`Peças${current.length > 0 ? ` · ${current.length}` : ''}`}
      action={
        canAddExtra(order) && (
          <div className="flex flex-wrap gap-2">
            {/* While it waits for them, it is the next step of the repair. */}
            {toBuy.length > 1 && order.status !== 'awaitingParts' && (
              <Button variant="outline" size="sm" disabled={flow.disabled} onClick={() => flow.buy(toBuy)}>
                Encomendar peças
              </Button>
            )}
            <Button variant="outline" size="sm" disabled={flow.disabled} onClick={flow.addExtra}>
              Adicionar peça
            </Button>
          </div>
        )
      }
    >
      <InvalidNotice count={parts.invalid} />
      {current.length === 0 && <p className="text-muted-foreground text-sm">Sem peças.</p>}
      <ul className="divide-y">
        {current.map(({ id, value: part }) => {
          const claim = claims?.find(id);
          const isTracked = part.state === 'ordered';
          const notes = [
            isTracked && part.orderRef && `Encomenda ${part.orderRef}`,
            isHere(part) && isBought(part) && warrantyText(part, today),
            claim && `Reclamação · ${CLAIM_LABELS[claim.status]}`,
            isReplacement(id, claims) && 'Peça de substituição do fornecedor, sem custo',
            part.keepOnArrival && 'Entra no stock quando chegar',
            part.state === 'installed' && part.source === 'stock' && 'Do stock',
            isHere(part) && part.expensedUnits !== undefined && expensedText(part, orders),
            part.isDropped && 'Ficou fora do orçamento: não é cobrada',
            part.isWarrantyWork ? 'Usada em garantia: não é cobrada' : part.isExtra && 'Fora do orçamento: não é cobrada',
          ].filter((note) => typeof note === 'string' && note !== '');
          return (
            <li key={id} className="space-y-0.5 py-2 text-sm first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium break-words">{partName(part)}</p>
                  <p>{stateText(part, order, claim !== undefined)}</p>
                </div>
                <PartActions part={{ id, value: part }} order={order} isFree={claim === undefined && !isReplacement(id, claims)} flow={flow} />
              </div>
              {isTracked && <Arrival order={order} id={id} today={today} days={days} />}
              {notes.map((note) => (
                <p key={String(note)} className="text-muted-foreground text-xs break-words">
                  {note}
                </p>
              ))}
              {isTracked && part.trackingNumber && (
                <p className="text-xs break-all">
                  <Tracking text={part.trackingNumber} label="Seguir encomenda" />
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <Returns order={order} parts={parts} />
    </Section>
  );
}

/** "Prevista para 05/12/2026". A late one is bold, not only coloured. */
function Arrival({ order, id, today, days }: { order: TechWorkOrder; id: string; today: string; days: TechAlerts }) {
  const open = order.openOrders?.[id];
  if (!open) return null;
  const isLate = today >= lateFrom(open, days.partLateDays);
  if (open.expectedOn === undefined && !isLate) return null;
  const when =
    open.expectedOn === undefined
      ? `encomendada ${daysAgo(daysBetween(open.orderedOn, today))}`
      : `prevista para ${formatDate(open.expectedOn)}`;
  return <p className={cn(isLate && 'text-destructive font-semibold')}>{isLate ? `Atrasada: ${when}` : `P${when.slice(1)}`}</p>;
}

/** What went back to the suppliers when the work order was cancelled (RF-TECH-70). */
function Returns({ order, parts }: { order: TechWorkOrder; parts: Docs<TechPart> }) {
  const shipments = Object.entries(order.returnShipments ?? {}).sort(([a], [b]) => a.localeCompare(b));
  if (shipments.length === 0) return null;
  return (
    <div className="space-y-2 border-t pt-3">
      <h3 className="text-sm font-medium">Devoluções ao fornecedor</h3>
      <ul className="divide-y">
        {shipments.map(([number, shipment]) => {
          const names = shipment.partIds.flatMap((id) => {
            const part = parts.find(id);
            return part ? [partName(part)] : [];
          });
          return (
            <li key={number} className="space-y-0.5 py-2 text-sm first:pt-0 last:pb-0">
              <p className="font-medium break-words">{names.join(', ') || 'Peças devolvidas'}</p>
              <p>{[`Devolvida a ${formatDate(shipment.sentOn)}`, shipment.supplierName].filter(Boolean).join(' · ')}</p>
              <p className={cn(shipment.refund === 'expected' && 'font-semibold')}>
                {shipment.refund === 'none'
                  ? 'Sem reembolso'
                  : shipment.refund === 'expected'
                    ? 'Reembolso por receber'
                    : `Reembolso recebido${shipment.refundedOn ? ` a ${formatDate(shipment.refundedOn)}` : ''}`}
              </p>
              {shipment.trackingNumber && (
                <p className="text-xs break-all">
                  <Tracking text={shipment.trackingNumber} label="Seguir devolução" />
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Cost of each part, under "Só para si". */
export function partCostRows(parts: Docs<TechPart>): [string, string][] {
  return parts.list
    .filter(({ value }) => value.deletedAt === undefined && value.state !== 'backToStock')
    .map(({ value }) => [
      partName(value),
      `${formatCents(value.unitCostCents * (value.quantity - (value.expensedUnits ?? 0)))}${value.shippingCents ? ` + ${formatCents(value.shippingCents)} de portes` : ''}`,
    ]);
}
