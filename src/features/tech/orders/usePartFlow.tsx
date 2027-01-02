// From the button of a part to the end: what is missing is asked in one dialog, the server confirms, and "Desfazer" comes
// when the repair moved on by itself.
import { useState, type ReactNode } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { Modal } from '../../../components/ui/modal.tsx';
import type { TechStockItem } from '../../../contracts/index.ts';
import { useAttempt } from '../../../core/attempt.ts';
import { useOnline } from '../../../core/online.ts';
import type { Part } from '../../../domain/tech/parts.ts';
import { deviceName, numberOf, type Order } from '../../../domain/tech/workOrders.ts';
import { undo } from '../data/orderWrites.ts';
import { changePart, partChangeOf, type PartAction, type PartChange, type PartResult } from '../data/partWrites.ts';
import { newLineId } from '../data/quoteWrites.ts';
import { StockPicker } from '../quote/StockPicker.tsx';
import type { Frame } from '../status/dialogs.tsx';
import { errorText, noticeUndo } from '../status/errors.ts';
import { STATUS_LABELS } from '../texts.tsx';
import { AnnulForm, ArrivalForm, ExtraForm, RemoveForm, ShortStockForm } from './dialogs.tsx';
import { PurchaseForm } from './PurchaseForm.tsx';

/** What is being asked. Whatever is repeated after a failure is the same change. */
type Step = { change: PartChange } & (
  | { ask: 'purchase'; parts: readonly [Part, ...Part[]]; isCorrection: boolean }
  | { ask: 'arrival' | 'annul' | 'remove' | 'stock'; part: Part }
  | { ask: 'shortStock'; part: Part; itemId: string; item: TechStockItem }
  | { ask: 'extra'; id: string }
);

export type PartFlow = {
  buy: (parts: readonly Part[]) => void;
  correct: (part: Part) => void;
  ask: (ask: 'arrival' | 'annul' | 'remove' | 'stock', part: Part) => void;
  addExtra: () => void;
  /** Nothing to ask. */
  run: (action: PartAction) => void;
  /** No connection, or another change is being made. */
  disabled: boolean;
};

const DONE: Record<PartAction['kind'], string> = {
  buy: 'Compra registada',
  correct: 'Compra corrigida',
  annul: 'Compra anulada',
  arrive: 'Peça recebida',
  unarrive: 'Guardado',
  install: 'Guardado',
  addExtra: 'Peça adicionada',
  useStock: 'Peça tirada do stock',
  returnToStock: 'Peça devolvida ao stock',
  remove: 'Peça tirada da reparação',
};

function finish(orderId: string, action: PartAction, result: PartResult) {
  const { before, outcome, isReversed, isTold } = result;
  const { status } = outcome.order;
  const hasMoved = status !== before.status;
  const text = [`${DONE[action.kind]}${hasMoved ? `. ${numberOf(before)}: ${STATUS_LABELS[status]}` : ''}`, isReversed && 'Confirme o estorno na Finance.'].filter(Boolean).join('. ');
  // A purchase that Finance knows is annulled, not undone.
  if (hasMoved && !isTold) noticeUndo(text, () => undo(orderId, result));
  else showNotice(text);
}

export function usePartFlow(order: Order, parts: readonly Part[]): { flow: PartFlow; dialog: ReactNode } {
  const online = useOnline();
  const { attempt, isBusy, error, clear } = useAttempt(errorText);
  const [step, setStep] = useState<Step>();

  const go = (next: Step | undefined) => {
    clear();
    setStep(next);
  };
  const changeOf = () => partChangeOf(order.id, parts);
  const make = (change: PartChange, action: PartAction) =>
    void attempt(async () => {
      const result = await changePart(change, action);
      setStep(undefined);
      finish(order.id, action, result);
    });

  const flow: PartFlow = {
    buy: ([first, ...others]) => first && go({ ask: 'purchase', change: changeOf(), parts: [first, ...others], isCorrection: false }),
    correct: (part) => go({ ask: 'purchase', change: changeOf(), parts: [part], isCorrection: true }),
    ask: (ask, part) => go({ ask, change: changeOf(), part }),
    addExtra: () => go({ ask: 'extra', change: changeOf(), id: newLineId() }),
    run: (action) => {
      go(undefined);
      void attempt(async () => {
        try {
          finish(order.id, action, await changePart(changeOf(), action));
        } catch (failure) {
          showNotice(errorText(failure));
        }
      });
    },
    disabled: !online || isBusy,
  };

  const close = () => !isBusy && go(undefined);
  const frame: Frame = {
    about: [numberOf(order.value), deviceName(order.value.deviceSnapshot)].join(' · '),
    onCancel: close,
    isBusy,
    disabled: !online,
    error: online ? error : 'Sem ligação. O Hub só guarda com ligação; a app funciona sem rede.',
  };

  const body = (): ReactNode => {
    if (!step) return null;
    const { change } = step;
    switch (step.ask) {
      case 'purchase': {
        const { isCorrection, parts: bought } = step;
        return <PurchaseForm parts={bought} frame={frame} onSave={(draft) => make(change, isCorrection ? { kind: 'correct', id: bought[0].id, draft } : { kind: 'buy', draft })} />;
      }
      case 'arrival': {
        const { id, value } = step.part;
        return <ArrivalForm part={value} frame={frame} onSave={(on) => make(change, { kind: 'arrive', id, on })} />;
      }
      case 'annul': {
        const { id, value } = step.part;
        return <AnnulForm part={value} frame={frame} onAnnul={() => make(change, { kind: 'annul', id })} />;
      }
      case 'remove': {
        const { id, value } = step.part;
        return <RemoveForm part={value} frame={frame} onRemove={() => make(change, { kind: 'remove', id })} />;
      }
      case 'shortStock': {
        const { part, item, itemId } = step;
        return <ShortStockForm part={part.value} item={item} frame={frame} onUse={() => make(change, { kind: 'useStock', id: part.id, itemId })} />;
      }
      case 'extra': {
        const { id } = step;
        return <ExtraForm order={order.value} frame={frame} onSave={(draft) => make(change, { kind: 'addExtra', id, draft })} />;
      }
      case 'stock':
        return null;
    }
  };

  const picking = step?.ask === 'stock' ? step.part : undefined;
  return {
    flow,
    dialog: (
      <>
        <Modal open={step !== undefined && !picking} onClose={close}>
          {body()}
        </Modal>
        <StockPicker
          open={picking !== undefined}
          onClose={close}
          model={picking?.value.model ?? ''}
          onPick={(itemId, item) => {
            if (!picking || !step) return;
            if (item.quantityOnHand < picking.value.quantity) go({ ask: 'shortStock', change: step.change, part: picking, itemId, item });
            else flow.run({ kind: 'useStock', id: picking.id, itemId });
          }}
        />
      </>
    ),
  };
}
