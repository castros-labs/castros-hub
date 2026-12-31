import { cn } from '../../../components/cn.ts';
import { Section } from '../../../components/Section.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { isOverdue, paymentSummary } from '../../../domain/tech/payments.ts';
import type { Order } from '../../../domain/tech/workOrders.ts';
import { Amount } from '../parts.tsx';
import type { StatusFlow } from '../status/useStatusFlow.tsx';
import { KIND_LABELS, METHOD_LABELS, PAYMENT_LABELS } from '../texts.tsx';

/** What the client paid and still owes (RF-TECH-25…28, 55). */
export function PaymentSection({ order: { id: orderId, value: order }, flow }: { order: Order; flow: StatusFlow }) {
  const payments = Object.entries(order.payments ?? {}).sort(([a], [b]) => a.localeCompare(b));
  // Cancelled without any money: there is nothing to say.
  if (order.status === 'closed' && payments.length === 0) return null;
  const { status, paid, due } = paymentSummary(order);
  const isRefundDue = status === 'depositToRefund';
  return (
    <Section
      title="Pagamentos"
      action={
        <Button variant="outline" size="sm" disabled={flow.disabled} onClick={() => flow.pay({ id: orderId, value: order })}>
          Registar
        </Button>
      }
    >
      {(payments.length > 0 || due !== null) && (
        <p className={cn('text-sm font-medium', (isRefundDue || isOverdue(order)) && 'text-destructive font-semibold')}>
          {due === null && status === 'partial' ? 'Sinal recebido' : PAYMENT_LABELS[status]}
        </p>
      )}
      {payments.length === 0 && due === null && <p className="text-muted-foreground text-sm">Ainda sem valor a cobrar.</p>}
      {paid < 0 && <p className="text-sm">Devolveu {formatCents(-paid)} a mais do que recebeu. Confirme os reembolsos.</p>}
      <dl className="space-y-1">
        {order.finalPriceCents !== undefined && order.status !== 'closed' && <Amount label="Valor final" value={formatCents(order.finalPriceCents)} />}
        {isRefundDue ? <Amount label="A devolver" value={formatCents(paid)} isStrong /> : payments.length > 0 && <Amount label="Recebido" value={formatCents(paid)} />}
        {due !== null && due > 0 && <Amount label="Falta receber" value={formatCents(due)} isStrong />}
      </dl>
      {payments.length > 0 && (
        <ul className="divide-y border-t">
          {payments.map(([id, payment]) => {
            const { kind, amountCents, method, receivedOn, annulledAt } = payment;
            return (
              <li key={id} className="flex items-start justify-between gap-2 py-2 text-sm last:pb-0">
                <span className="min-w-0">
                  <span className={cn('block', annulledAt && 'line-through')}>
                    {KIND_LABELS[kind]} · <span className="tabular-nums">{formatCents(amountCents)}</span>
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    {formatDate(receivedOn)} · {METHOD_LABELS[method]}
                    {annulledAt && ' · anulado'}
                  </span>
                </span>
                {!annulledAt && (
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Corrigir ${KIND_LABELS[kind].toLowerCase()} de ${formatCents(amountCents)}`}
                    disabled={flow.disabled}
                    onClick={() => flow.pay({ id: orderId, value: order }, { id, value: payment })}
                  >
                    Corrigir
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
