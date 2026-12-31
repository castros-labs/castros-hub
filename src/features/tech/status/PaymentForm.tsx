import { useState } from 'react';
import { AmountField, BAD_AMOUNT, Choice, DateField, dateError } from '../../../components/fields.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { ModalForm } from '../../../components/ui/modal.tsx';
import type { TechPayment, TechPaymentKind, TechPaymentMethod, TechWorkOrder } from '../../../contracts/index.ts';
import { euroInput, formatCents } from '../../../core/i18n/format.ts';
import { useToday } from '../../../core/today.ts';
import { parseEuros } from '../../../domain/shared/money.ts';
import { paymentSummary, signed, takesDeposit } from '../../../domain/tech/payments.ts';
import type { PaymentDraft } from '../data/orderWrites.ts';
import { KIND_LABELS, METHOD_LABELS } from '../texts.tsx';
import type { Frame } from './dialogs.tsx';

const entries = <K extends string>(labels: Record<K, string>) => Object.entries(labels) as [K, string][];

type Props = {
  order: TechWorkOrder;
  /** The one to correct. */
  payment?: TechPayment | undefined;
  /** Why it is asked now. */
  intro?: string | undefined;
  frame: Frame;
  /** Without a draft, it is annulled. */
  onSave: (draft?: PaymentDraft) => void;
};

/** Money received from the client or given back (RF-TECH-25, 27). */
export function PaymentForm({ order, payment, intro, frame, onSave }: Props) {
  const today = useToday();
  const isClosed = order.status === 'closed';
  /** Paid by the client without counting the one being corrected. */
  const paid = paymentSummary(order).paid - (payment ? signed(payment) : 0);
  const price = isClosed ? undefined : order.finalPriceCents;

  const [kind, setKind] = useState<TechPaymentKind>(payment?.kind ?? (isClosed ? 'refund' : takesDeposit(order) ? 'deposit' : 'payment'));
  const [method, setMethod] = useState<TechPaymentMethod | ''>(payment?.method ?? '');
  const [amount, setAmount] = useState(() => {
    if (payment) return euroInput(payment.amountCents);
    if (kind === 'refund') return paid > 0 ? euroInput(paid) : '';
    return kind === 'payment' && price !== undefined && price > paid ? euroInput(price - paid) : '';
  });
  const [on, setOn] = useState(payment?.receivedOn ?? today);
  const [attempts, setAttempts] = useState(0);
  const [isAnnulling, setAnnulling] = useState(false);

  const cents = parseEuros(amount);
  const errors = {
    amount:
      amount.trim() === ''
        ? 'Indique o valor.'
        : cents === undefined
          ? BAD_AMOUNT
          : cents === 0
            ? 'Indique um valor maior do que zero.'
            : kind === 'refund' && cents > paid
              ? 'Não pode devolver mais do que recebeu.'
              : undefined,
    method: method === '' ? 'Escolha o método.' : undefined,
    on: dateError(on, { min: order.receivedOn, max: today, early: 'Data anterior à receção.' }),
  };
  const shown: Partial<typeof errors> = attempts > 0 ? errors : {};

  if (isAnnulling) {
    return (
      <ModalForm {...frame} title="Anular este movimento?" submitLabel="Anular" cancelLabel="Voltar" destructive onCancel={() => setAnnulling(false)} onSubmit={() => onSave()}>
        <p className="text-sm">Continua na lista, mas deixa de contar. Se a Finance já o tratou, recebe um estorno para confirmar.</p>
      </ModalForm>
    );
  }
  return (
    <ModalForm
      {...frame}
      title={payment ? 'Corrigir movimento' : 'Registar movimento'}
      submitLabel="Guardar"
      cancelLabel={intro ? 'Agora não' : undefined}
      attempts={attempts}
      onSubmit={() => {
        setAttempts(attempts + 1);
        if (errors.amount || errors.on || cents === undefined || method === '') return;
        onSave({ kind, amountCents: cents, method, receivedOn: on });
      }}
      extra={
        payment && (
          <Button variant="outline" onClick={() => setAnnulling(true)} disabled={frame.isBusy || frame.disabled}>
            Anular movimento
          </Button>
        )
      }
    >
      {intro && <p className="text-sm">{intro}</p>}
      {/* Nothing to give back yet. */}
      <Choice label="Tipo" isTitled options={entries(KIND_LABELS).filter(([id]) => id !== 'refund' || paid > 0 || payment?.kind === id)} value={kind} onChange={setKind} />
      <AmountField value={amount} error={shown.amount} hint={hintOf(kind, cents, paid, price)} autoFocus selects onChange={setAmount} />
      <Choice label="Método" isTitled options={entries(METHOD_LABELS)} value={method} error={shown.method} onChange={setMethod} />
      <DateField label={kind === 'refund' ? 'Devolvido a' : 'Recebido a'} value={on} min={order.receivedOn} max={today} error={shown.on} onChange={setOn} />
    </ModalForm>
  );
}

function hintOf(kind: TechPaymentKind, cents: number | undefined, paid: number, price: number | undefined): string | undefined {
  if (kind === 'refund') return `O cliente pagou ${formatCents(paid)}.`;
  if (price === undefined || cents === undefined) return undefined;
  const rest = price - paid - cents;
  if (rest < 0) return `São ${formatCents(-rest)} a mais do que o valor da reparação.`;
  return rest === 0 ? 'Fica pago.' : `Ficam a faltar ${formatCents(rest)}.`;
}
