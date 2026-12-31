// From "Mudar estado" to the end: what is missing is asked in one dialog, the server confirms, and then come "Desfazer"
// and the money that usually changes hands at that moment. Each page has one flow, which outlives the card it began in.
import { useNavigate } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { Modal } from '../../../components/ui/modal.tsx';
import { showNotice } from '../../../components/notice.tsx';
import type { TechClosureReason, TechPayment, TechWorkOrderStatus } from '../../../contracts/index.ts';
import { useAttempt } from '../../../core/attempt.ts';
import { formatCents } from '../../../core/i18n/format.ts';
import { useOnline } from '../../../core/online.ts';
import { useToday } from '../../../core/today.ts';
import { paymentSummary } from '../../../domain/tech/payments.ts';
import { check, isBack, type StatusChange } from '../../../domain/tech/status.ts';
import { deviceName, numberOf, type Order } from '../../../domain/tech/workOrders.ts';
import {
  approveQuote,
  canUndo,
  changeOf,
  changeStatus,
  decideParts,
  decisionOf,
  paymentChangeOf,
  putBackQuote,
  savePayment,
  undo,
  type Change,
  type Decision,
  type Done,
  type Extras,
  type PaymentChange,
} from '../data/orderWrites.ts';
import { quoteHref } from '../search.ts';
import { STATUS_LABELS } from '../texts.tsx';
import { ApprovalForm, ClosureForm, DecisionForm, DeliveryForm, PutBackForm, ReasonForm, ReopenForm, ResolutionForm, ReturnForm, StatusMenu, type Frame } from './dialogs.tsx';
import { errorText, noticeUndo } from './errors.ts';
import { PaymentForm } from './PaymentForm.tsx';

/** What is being asked. Whatever is repeated after a failure is the same change. */
type Step = { order: Order } & (
  | { ask: 'menu' }
  | { ask: 'status'; change: Change; to: TechWorkOrderStatus; reason?: TechClosureReason | undefined }
  | { ask: 'approval'; change: Change; to?: TechWorkOrderStatus | undefined }
  | { ask: 'putBack'; change: Change }
  | { ask: 'decision'; decision: Decision }
  | { ask: 'payment'; change: PaymentChange; payment?: TechPayment | undefined; intro?: string | undefined; then?: (() => void) | undefined }
);

export type StatusFlow = {
  /** Every state that `order` can go to. */
  choose: (order: Order) => void;
  start: (order: Order, to: TechWorkOrderStatus) => void;
  approve: (order: Order) => void;
  decline: (order: Order) => void;
  decide: (order: Order) => void;
  pay: (order: Order, payment?: { id: string; value: TechPayment }) => void;
  /** The one that is changing without a dialog. */
  busyId: string | undefined;
  /** No connection, or another change is being made. */
  disabled: boolean;
};

export function useStatusFlow(): { flow: StatusFlow; dialog: ReactNode } {
  const online = useOnline();
  const today = useToday();
  const navigate = useNavigate();
  const { attempt, isBusy, error, clear, isHere } = useAttempt(errorText);
  const [step, setStep] = useState<Step>();
  const [busyId, setBusyId] = useState<string>();

  const go = (next: Step | undefined) => {
    clear();
    setStep(next);
  };

  const finish = (id: string, done: Done) => {
    const after = done.outcome.order;
    const text = `${numberOf(after)}: ${STATUS_LABELS[after.status]}${after.status === 'delivered' ? '. O resumo para o cliente faz-se na app.' : ''}`;
    const notice = () => (canUndo(done) ? noticeUndo(text, () => undo(id, done)) : showNotice(text));
    const { paid, due } = paymentSummary(after);
    const intro =
      after.status === 'delivered' && due !== null && due > 0
        ? 'A reparação foi entregue. O cliente pagou?'
        : after.status === 'closed' && paid > 0
          ? `O cliente tinha pago ${formatCents(paid)}. Já devolveu?`
          : undefined;
    if (intro === undefined || !isHere.current) {
      setStep(undefined);
      notice();
    } else {
      // "Desfazer" only after it: the question is on top of the notice.
      setStep({ ask: 'payment', order: { id, value: after }, change: paymentChangeOf(id), intro, then: notice });
    }
  };

  const make = (change: Change, wanted: StatusChange, extras?: Extras) => void attempt(async () => finish(change.id, await changeStatus(change, wanted, extras)));

  const start = (order: Order, to: TechWorkOrderStatus) => {
    if (isBusy || !online) return;
    const { id, value } = order;
    // That state starts with a quote.
    if (to === 'awaitingApproval' && !value.quote) return void navigate({ href: quoteHref(id) });
    const change = changeOf(order);
    const issue = check(value, { to }, today);
    if (issue === 'needsApproval') return go({ ask: 'approval', order, change, to });
    const asks = issue !== undefined || to === 'delivered' || value.status === 'closed' || value.status === 'delivered';
    if (asks) return go({ ask: 'status', order, change, to });
    // Nothing is missing: it changes at once, and what fails is said in the notice.
    go(undefined);
    setBusyId(id);
    void attempt(async () => {
      try {
        finish(id, await changeStatus(change, { to }));
      } catch (failure) {
        showNotice(errorText(failure));
      } finally {
        setBusyId(undefined);
      }
    });
  };

  const close = () => {
    if (isBusy) return;
    go(undefined);
    if (step?.ask === 'payment') step.then?.();
  };

  const flow: StatusFlow = {
    choose: (order) => go({ ask: 'menu', order }),
    start,
    approve: (order) => go({ ask: 'approval', order, change: changeOf(order) }),
    decline: (order) =>
      go(order.value.previousQuote ? { ask: 'putBack', order, change: changeOf(order) } : { ask: 'status', order, change: changeOf(order), to: 'closed', reason: 'quoteDeclined' }),
    decide: (order) => go({ ask: 'decision', order, decision: decisionOf(order.id) }),
    pay: (order, payment) => go({ ask: 'payment', order, change: paymentChangeOf(order.id, payment?.id, payment?.value), payment: payment?.value }),
    busyId,
    disabled: !online || isBusy,
  };

  const about = step ? [numberOf(step.order.value), deviceName(step.order.value.deviceSnapshot)].join(' · ') : '';
  const frame: Frame = { about, onCancel: close, isBusy, disabled: !online, error: online ? error : 'Sem ligação. O Hub só guarda com ligação; a app funciona sem rede.' };

  const body = (): ReactNode => {
    if (!step) return null;
    const { order } = step;
    switch (step.ask) {
      case 'menu':
        return <StatusMenu order={order} frame={frame} onChoose={(to) => start(order, to)} />;
      case 'approval': {
        const { change, to } = step;
        return <ApprovalForm order={order} to={to} frame={frame} onApprove={(on) => void attempt(async () => finish(order.id, await approveQuote(change, { on, to })))} />;
      }
      case 'putBack': {
        const { change } = step;
        return (
          <PutBackForm
            order={order}
            frame={frame}
            onPutBack={() => void attempt(async () => finish(order.id, await putBackQuote(change)))}
            onEnd={() => go({ ask: 'status', order, change, to: 'closed', reason: 'quoteDeclined' })}
          />
        );
      }
      case 'decision': {
        const { decision } = step;
        return (
          <DecisionForm
            order={order}
            frame={frame}
            onDecide={(destinations) =>
              void attempt(async () => {
                await decideParts(decision, destinations);
                setStep(undefined);
                showNotice('Guardado');
              })
            }
          />
        );
      }
      case 'payment': {
        const { change, payment, intro, then } = step;
        return (
          <PaymentForm
            order={order.value}
            payment={payment}
            intro={intro}
            frame={frame}
            onSave={(draft) =>
              void attempt(async () => {
                await savePayment(change, draft);
                setStep(undefined);
                if (then) then();
                else showNotice(draft ? 'Guardado' : 'Movimento anulado');
              })
            }
          />
        );
      }
      case 'status': {
        const { change, to, reason } = step;
        const { value } = order;
        const props = { order, frame, onChange: (wanted: StatusChange, extras?: Extras) => make(change, wanted, extras) };
        if (to === 'closed') return <ClosureForm {...props} reason={reason} />;
        if (value.status === 'closed') return <ReopenForm {...props} />;
        if (value.status === 'delivered' && to === 'inWarranty') return <ReturnForm {...props} />;
        if (isBack(value, to)) return <ReasonForm {...props} to={to} />;
        return to === 'delivered' ? <DeliveryForm {...props} /> : <ResolutionForm {...props} />;
      }
    }
  };

  return {
    flow,
    dialog: (
      <Modal open={step !== undefined} onClose={close}>
        {body()}
      </Modal>
    ),
  };
}
