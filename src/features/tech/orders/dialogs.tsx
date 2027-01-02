// The other questions about a part (RF-TECH-18, 21, 82).
import { useState } from 'react';
import { AmountField, BAD_AMOUNT, DateField, dateError, Field, REQUIRED, Select, TextField } from '../../../components/fields.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { ModalForm } from '../../../components/ui/modal.tsx';
import { TechPartTypeSchema, type TechPart, type TechPartType, type TechStockItem, type TechWorkOrder } from '../../../contracts/index.ts';
import { formatDate } from '../../../core/i18n/format.ts';
import { useToday } from '../../../core/today.ts';
import { parseEuros } from '../../../domain/shared/money.ts';
import { isHere } from '../../../domain/tech/parts.ts';
import { warrantyUntil, type ExtraDraft } from '../../../domain/tech/purchases.ts';
import { canIssue } from '../../../domain/tech/quotes.ts';
import { deviceName } from '../../../domain/tech/workOrders.ts';
import { StockPicker, stockNote } from '../quote/StockPicker.tsx';
import type { Frame } from '../status/dialogs.tsx';
import { PART_LABELS } from '../texts.tsx';
import { partName } from '../workorders/PartsSection.tsx';
import { SeenByFinance } from './SeenByFinance.tsx';

const TYPES = TechPartTypeSchema.options.map((id) => ({ id, value: { name: PART_LABELS[id] } }));

/** The day it arrived, and the warranty that follows from it. */
export function ArrivalForm({ part, frame, onSave }: { part: TechPart; frame: Frame; onSave: (on: string) => void }) {
  const today = useToday();
  const [on, setOn] = useState(today);
  const [attempts, setAttempts] = useState(0);
  const error = dateError(on, { min: part.orderedOn, max: today, early: 'Data anterior à compra.' });
  const until = error ? undefined : warrantyUntil(on, part.warranty);
  return (
    <ModalForm
      {...frame}
      title={`Chegou: ${partName(part)}`}
      submitLabel="Guardar"
      attempts={attempts}
      onSubmit={() => {
        setAttempts(attempts + 1);
        if (!error) onSave(on);
      }}
    >
      <DateField label="Chegou a" value={on} min={part.orderedOn} max={today} error={attempts > 0 ? error : undefined} onChange={setOn} />
      <p className="text-sm">{part.warranty ? until && `Garantia do fornecedor até ${formatDate(until)}.` : 'Sem garantia do fornecedor.'}</p>
      {part.keepOnArrival && <p className="text-sm">A reparação foi cancelada: a peça entra no stock.</p>}
    </ModalForm>
  );
}

export function AnnulForm({ part, frame, onAnnul }: { part: TechPart; frame: Frame; onAnnul: () => void }) {
  return (
    <ModalForm {...frame} title={isHere(part) ? 'Anular esta compra?' : 'Anular esta encomenda?'} submitLabel="Anular" cancelLabel="Voltar" destructive onSubmit={onAnnul}>
      <p className="text-sm font-medium break-words">{partName(part)}</p>
      <p className="text-sm">
        {isHere(part) ? 'A peça continua cá, com o custo do orçamento.' : part.isDropped ? 'A peça sai da reparação.' : 'A peça volta a ficar por comprar.'}
      </p>
      <SeenByFinance part={part}>A Finance já a tratou: vai receber um estorno para confirmar.</SeenByFinance>
    </ModalForm>
  );
}

export function RemoveForm({ part, frame, onRemove }: { part: TechPart; frame: Frame; onRemove: () => void }) {
  return (
    <ModalForm {...frame} title="Tirar esta peça da reparação?" submitLabel="Tirar" cancelLabel="Voltar" onSubmit={onRemove}>
      <p className="text-sm break-words">{partName(part)}: o seu custo deixa de contar.</p>
    </ModalForm>
  );
}

/** There are fewer in stock than the repair needs. */
export function ShortStockForm({ part, item, frame, onUse }: { part: TechPart; item: TechStockItem; frame: Frame; onUse: () => void }) {
  return (
    <ModalForm {...frame} title="Usar do stock?" submitLabel="Usar" cancelLabel="Voltar" onSubmit={onUse}>
      <p className="text-sm break-words">
        {partName(part)}. {stockNote(item.quantityOnHand, part.quantity)}
      </p>
    </ModalForm>
  );
}

type ExtraText = { type: TechPartType | ''; description: string; cost: string; quantity: string };

/** A part outside the quote: a cost of the owner. */
export function ExtraForm({ order, frame, onSave }: { order: TechWorkOrder; frame: Frame; onSave: (draft: ExtraDraft) => void }) {
  const [text, setText] = useState<ExtraText>({ type: '', description: '', cost: '', quantity: '1' });
  const [item, setItem] = useState<{ id: string; value: TechStockItem }>();
  const [isPicking, setPicking] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const model = deviceName(order.deviceSnapshot);
  const set = (next: Partial<ExtraText>) => setText({ ...text, ...next });
  const quantity = Number(text.quantity);
  const unitCostCents = parseEuros(text.cost);
  const errors = {
    type: !item && text.type === '' ? 'Escolha o tipo.' : undefined,
    description: !item && text.description.trim() === '' ? REQUIRED : undefined,
    cost: !item && unitCostCents === undefined ? BAD_AMOUNT : undefined,
    quantity: quantity < 1 ? 'Indique 1 ou mais.' : undefined,
  };
  const shown: Partial<typeof errors> = attempts > 0 ? errors : {};

  const changeType = (type: TechPartType | '') => {
    // A description still as proposed follows the type.
    const isProposed = text.description.trim() === '' || (text.type !== '' && text.description === PART_LABELS[text.type]);
    set({ type, ...(isProposed && { description: type === '' || type === 'other' ? '' : PART_LABELS[type] }) });
  };
  const save = () => {
    setAttempts(attempts + 1);
    if (Object.values(errors).some(Boolean)) return;
    if (item) {
      const { partType, description, avgUnitCostCents } = item.value;
      onSave({ partType, description, model, quantity, unitCostCents: avgUnitCostCents, stockItemId: item.id });
    } else if (text.type !== '' && unitCostCents !== undefined) {
      onSave({ partType: text.type, description: text.description.trim(), model, quantity, unitCostCents, stockItemId: undefined });
    }
  };
  return (
    <>
      <ModalForm {...frame} title="Adicionar peça" submitLabel="Guardar" attempts={attempts} onSubmit={save}>
        <p className="text-sm">
          {canIssue(order) ? 'Fica fora do orçamento: é um custo seu. Para a cobrar, emita um orçamento novo.' : 'É um custo seu: não é cobrada ao cliente.'}
        </p>
        {item ? (
          <div className="space-y-2 rounded-md border p-3 text-sm">
            <p className="font-medium break-words">{[item.value.description, item.value.model].filter(Boolean).join(' · ')}</p>
            <p>{stockNote(item.value.quantityOnHand, quantity || 1)}</p>
            <Button variant="outline" size="sm" onClick={() => setItem(undefined)}>
              Não é do stock
            </Button>
          </div>
        ) : (
          <>
            <Button variant="outline" onClick={() => setPicking(true)}>
              Escolher do stock
            </Button>
            <Field label="Tipo de peça" error={shown.type}>
              {(aria) => <Select {...aria} value={text.type} options={TYPES} onChange={(id) => changeType(TechPartTypeSchema.safeParse(id).data ?? '')} />}
            </Field>
            <TextField label="Descrição" value={text.description} error={shown.description} maxLength={80} onChange={(description) => set({ description })} />
            <AmountField label="Custo de cada uma" value={text.cost} error={shown.cost} onChange={(cost) => set({ cost })} />
          </>
        )}
        <TextField label="Quantidade" value={text.quantity} error={shown.quantity} maxLength={2} inputMode="numeric" onChange={(next) => set({ quantity: next.replace(/\D/g, '') })} />
      </ModalForm>
      <StockPicker
        open={isPicking}
        onClose={() => setPicking(false)}
        model={model}
        onPick={(id, value) => {
          setItem({ id, value });
          setPicking(false);
        }}
      />
    </>
  );
}
