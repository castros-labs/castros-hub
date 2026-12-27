import { cn } from '../../../components/cn.ts';
import { Section } from '../../../components/Section.tsx';
import type { TechPaymentKind, TechPaymentMethod, TechWorkOrder } from '../../../contracts/index.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { isOverdue, paymentSummary } from '../../../domain/tech/payments.ts';
import { Amount } from '../parts.tsx';
import { PAYMENT_LABELS } from '../texts.tsx';

const KIND_LABELS: Record<TechPaymentKind, string> = { deposit: 'Sinal', payment: 'Pagamento', refund: 'Reembolso' };
const METHOD_LABELS: Record<TechPaymentMethod, string> = { cash: 'Numerário', mbway: 'MB Way', transfer: 'Transferência' };

/** What the client paid and still owes (RF-TECH-25…28, 55). */
export function PaymentSection({ order }: { order: TechWorkOrder }) {
  const payments = Object.entries(order.payments ?? {}).sort(([a], [b]) => a.localeCompare(b));
  // Cancelled without any money: there is nothing to say.
  if (order.status === 'closed' && payments.length === 0) return null;
  const { status, paid, due } = paymentSummary(order);
  const isRefundDue = status === 'depositToRefund';
  return (
    <Section title="Pagamentos">
      {(payments.length > 0 || due !== null) && (
        <p className={cn('text-sm font-medium', (isRefundDue || isOverdue(order)) && 'text-destructive font-semibold')}>
          {due === null && status === 'partial' ? 'Sinal recebido' : PAYMENT_LABELS[status]}
        </p>
      )}
      {payments.length === 0 && due === null && <p className="text-muted-foreground text-sm">Ainda sem valor a cobrar.</p>}
      {paid < 0 && <p className="text-sm">Devolveu {formatCents(-paid)} a mais do que recebeu. Confirme os reembolsos na app.</p>}
      <dl className="space-y-1">
        {order.finalPriceCents !== undefined && order.status !== 'closed' && <Amount label="Valor final" value={formatCents(order.finalPriceCents)} />}
        {isRefundDue ? <Amount label="A devolver" value={formatCents(paid)} isStrong /> : payments.length > 0 && <Amount label="Recebido" value={formatCents(paid)} />}
        {due !== null && due > 0 && <Amount label="Falta receber" value={formatCents(due)} isStrong />}
      </dl>
      {payments.length > 0 && (
        <ul className="divide-y border-t">
          {payments.map(([id, { kind, amountCents, method, receivedOn, annulledAt }]) => (
            <li key={id} className="py-2 text-sm last:pb-0">
              <span className={cn('block', annulledAt && 'line-through')}>
                {KIND_LABELS[kind]} · <span className="tabular-nums">{formatCents(amountCents)}</span>
              </span>
              <span className="text-muted-foreground block text-xs">
                {formatDate(receivedOn)} · {METHOD_LABELS[method]}
                {annulledAt && ' · anulado'}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
