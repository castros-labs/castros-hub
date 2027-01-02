import { useState } from 'react';
import { AmountField, BAD_AMOUNT, Check, DateField, dateError, Field, Select, TextField } from '../../../components/fields.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { Modal, ModalForm } from '../../../components/ui/modal.tsx';
import type { TechPart, TechSupplier } from '../../../contracts/index.ts';
import { euroInput } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { addDays } from '../../../domain/shared/dates.ts';
import { parseEuros } from '../../../domain/shared/money.ts';
import { isBought, isHere, type Part } from '../../../domain/tech/parts.ts';
import { fundingOf } from '../../../domain/tech/payments.ts';
import type { PurchaseDraft } from '../../../domain/tech/purchases.ts';
import { settings, suppliers } from '../data/tech.ts';
import { Waiting } from '../parts.tsx';
import type { Frame } from '../status/dialogs.tsx';
import { UNTOLD } from '../status/destinations.ts';
import { SupplierWarrantyFields, supplierWarrantyError, supplierWarrantyOf, supplierWarrantyText, type WarrantyText } from '../suppliers/SupplierFields.tsx';
import { partName } from '../workorders/PartsSection.tsx';
import { NewSupplierForm } from './NewSupplierForm.tsx';
import { SeenByFinance } from './SeenByFinance.tsx';

const CHOOSE = 'Escolha uma opção.';
/** Nothing is ordered for later than this. */
const MAX_WAIT_DAYS = 730;

type Supplier = { id: string; name: string | undefined };
type Text = {
  costs: Readonly<Record<string, string>>;
  isInHand: boolean;
  supplier: Supplier | undefined;
  warranty: WarrantyText;
  funding: string;
  shipping: string;
  orderedOn: string;
  receivedOn: string;
  expectedOn: string;
  orderRef: string;
  tracking: string;
};

const isEmpty = (text: string) => text.trim() === '';

function textOf(parts: readonly Part[], first: TechPart, today: string): Text {
  return {
    costs: Object.fromEntries(parts.map(({ id, value }) => [id, euroInput(value.unitCostCents)])),
    isInHand: false,
    supplier: first.supplierId === undefined ? undefined : { id: first.supplierId, name: first.supplierName },
    warranty: supplierWarrantyText(first.warranty),
    funding: isBought(first) ? (first.fundingKey ?? UNTOLD) : '',
    shipping: first.shippingCents === undefined ? '' : euroInput(first.shippingCents),
    orderedOn: first.orderedOn ?? first.receivedOn ?? today,
    receivedOn: first.receivedOn ?? '',
    expectedOn: first.expectedOn ?? '',
    orderRef: first.orderRef ?? '',
    tracking: first.trackingNumber ?? '',
  };
}

function expectedError(day: string, orderedOn: string): string | undefined {
  if (day === '') return undefined;
  if (day < orderedOn) return 'Data anterior à compra.';
  return day > addDays(orderedOn, MAX_WAIT_DAYS) ? 'Confirme o ano.' : undefined;
}

type Props = {
  /** The ones that can be bought together, or the one whose purchase is corrected. */
  parts: readonly [Part, ...Part[]];
  frame: Frame;
  onSave: (draft: PurchaseDraft) => void;
};

/** What was bought, from whom and for how much (RF-TECH-16, 18, 28, 33, 81). Only for the owner: it has the costs. */
export function PurchaseForm({ parts, frame, onSave }: Props) {
  const today = useToday();
  const [{ value: first }] = parts;
  const [text, setText] = useState(() => textOf(parts, first, today));
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(parts.map(({ id }) => id)));
  const [attempts, setAttempts] = useState(0);
  const [isCreating, setCreating] = useState(false);
  const known = useLive(suppliers);
  const config = useLive(settings);
  const isCorrection = isBought(first);
  // It is here already: only its purchase is missing.
  const wasHere = isHere(first);
  const isOnTheWay = !wasHere && !text.isInHand;
  const set = (next: Partial<Text>) => setText((now) => ({ ...now, ...next }));

  if (!known.data || config.data === undefined) return <Waiting failed={known.failed || config.failed} />;

  const { sources } = fundingOf(config.data);
  const { supplier } = text;
  const offered = known.data.list.filter(({ id, value }) => value.active || id === supplier?.id).map(({ id, value }) => ({ id, value: { name: value.name } }));
  // One of another device that is not here yet.
  if (supplier && !known.data.find(supplier.id)) offered.push({ id: supplier.id, value: { name: supplier.name ?? 'Fornecedor desconhecido' } });
  const choose = (id: string, value: TechSupplier | undefined) => set({ supplier: id === '' ? undefined : { id, name: value?.name }, warranty: supplierWarrantyText(value?.warranty) });

  const funding = sources.map(({ key, label }) => ({ id: key, value: { name: label } }));
  if (text.funding !== '' && text.funding !== UNTOLD && !sources.some(({ key }) => key === text.funding)) funding.push({ id: text.funding, value: { name: text.funding } });
  funding.push({ id: UNTOLD, value: { name: 'Já estava paga: não avisar' } });

  const costs = parts.filter(({ id }) => chosen.has(id)).map(({ id }) => ({ id, unitCostCents: parseEuros(text.costs[id] ?? '') }));
  const shippingCents = isEmpty(text.shipping) ? 0 : parseEuros(text.shipping);
  const errors = {
    none: chosen.size === 0 ? 'Escolha pelo menos uma peça.' : undefined,
    costs: costs.some(({ unitCostCents }) => unitCostCents === undefined) ? BAD_AMOUNT : undefined,
    supplier: supplier ? undefined : 'Escolha o fornecedor.',
    warranty: supplierWarrantyError(text.warranty),
    funding: text.funding === '' ? CHOOSE : undefined,
    shipping: shippingCents === undefined ? BAD_AMOUNT : undefined,
    orderedOn: dateError(text.orderedOn, { max: today }) ?? (wasHere && text.orderedOn > text.receivedOn ? 'Data posterior à chegada.' : undefined),
    receivedOn: wasHere ? dateError(text.receivedOn, { max: today }) : undefined,
    expectedOn: isOnTheWay ? expectedError(text.expectedOn, text.orderedOn) : undefined,
  };
  const shown: Partial<typeof errors> = attempts > 0 ? errors : {};

  const save = () => {
    setAttempts(attempts + 1);
    if (Object.values(errors).some(Boolean) || shippingCents === undefined) return;
    onSave({
      supplierId: supplier?.id,
      supplierName: supplier && (known.data?.find(supplier.id)?.name ?? supplier.name),
      warranty: supplierWarrantyOf(text.warranty),
      orderedOn: text.orderedOn,
      receivedOn: wasHere ? text.receivedOn : text.isInHand ? text.orderedOn : undefined,
      expectedOn: isOnTheWay ? text.expectedOn || undefined : first.expectedOn,
      orderRef: text.orderRef,
      // What is in hand has nothing to follow.
      tracking: text.isInHand ? '' : text.tracking,
      fundingKey: text.funding === UNTOLD ? undefined : text.funding,
      shippingCents,
      costs: costs.flatMap(({ id, unitCostCents }) => (unitCostCents === undefined ? [] : [{ id, unitCostCents }])),
    });
  };

  const isOne = parts.length === 1;
  return (
    <>
      <ModalForm
        {...frame}
        title={isCorrection ? 'Corrigir compra' : wasHere ? 'Registar compra' : isOne ? 'Encomendar peça' : 'Encomendar peças'}
        submitLabel="Guardar"
        attempts={attempts}
        onSubmit={save}
      >
        <p className="text-muted-foreground text-sm">Tem os seus custos. Não mostre esta janela ao cliente.</p>
        {isCorrection && <SeenByFinance part={first}>A Finance já tratou esta compra. Se mudar o valor, a data ou a origem do dinheiro, recebe um estorno para confirmar.</SeenByFinance>}
        <ul className="space-y-3">
          {parts.map(({ id, value }) => {
            const label = value.quantity === 1 ? 'Quanto custou' : 'Quanto custou cada uma';
            const cost = text.costs[id] ?? '';
            return (
              <li key={id} className="space-y-2">
                {isOne ? (
                  <p className="text-sm font-medium break-words">
                    {partName(value)} <span className="text-muted-foreground font-normal">{value.model}</span>
                  </p>
                ) : (
                  <Check
                    label={partName(value)}
                    hint={value.model}
                    checked={chosen.has(id)}
                    onChange={(isChosen) => setChosen(new Set(isChosen ? [...chosen, id] : [...chosen].filter((other) => other !== id)))}
                  />
                )}
                {chosen.has(id) && (
                  <AmountField
                    label={isOne ? label : `${label}: ${value.description}`}
                    hint="Sem os portes"
                    value={cost}
                    selects
                    error={attempts > 0 && parseEuros(cost) === undefined ? BAD_AMOUNT : undefined}
                    onChange={(next) => set({ costs: { ...text.costs, [id]: next } })}
                  />
                )}
              </li>
            );
          })}
        </ul>
        {shown.none && (
          <p role="alert" className="text-destructive text-sm">
            {shown.none}
          </p>
        )}
        {!wasHere && !isCorrection && <Check label="Já a tenho comigo" hint="Comprada ao balcão, sem esperar" checked={text.isInHand} onChange={(isInHand) => set({ isInHand })} />}
        <div className="space-y-2">
          <Field label="Fornecedor" error={shown.supplier}>
            {(aria) => <Select {...aria} value={supplier?.id ?? ''} options={offered} onChange={(id) => choose(id, known.data?.find(id))} />}
          </Field>
          <Button variant="outline" size="sm" onClick={() => setCreating(true)}>
            Novo fornecedor
          </Button>
        </div>
        <SupplierWarrantyFields value={text.warranty} error={shown.warranty} onChange={(warranty) => set({ warranty })} />
        <Field
          label="De onde saiu o dinheiro"
          error={shown.funding}
          hint={text.funding === UNTOLD ? 'Conta no custo da reparação, sem aviso para a Finance.' : 'A Finance recebe um aviso para confirmar.'}
        >
          {(aria) => <Select {...aria} value={text.funding} options={funding} onChange={(next) => set({ funding: next })} />}
        </Field>
        <AmountField label="Portes pagos (opcional)" value={text.shipping} error={shown.shipping} onChange={(shipping) => set({ shipping })} />
        <DateField label="Comprada a" value={text.orderedOn} max={wasHere && text.receivedOn ? text.receivedOn : today} error={shown.orderedOn} onChange={(orderedOn) => set({ orderedOn })} />
        {wasHere && <DateField label="Chegou a" value={text.receivedOn} min={text.orderedOn} max={today} error={shown.receivedOn} onChange={(receivedOn) => set({ receivedOn })} />}
        {isOnTheWay && (
          <DateField
            label="Data prevista (opcional)"
            value={text.expectedOn}
            min={text.orderedOn}
            max={addDays(text.orderedOn || today, MAX_WAIT_DAYS)}
            error={shown.expectedOn}
            onChange={(expectedOn) => set({ expectedOn })}
          />
        )}
        <TextField label="Número da encomenda (opcional)" value={text.orderRef} maxLength={80} onChange={(orderRef) => set({ orderRef })} />
        {!text.isInHand && <TextField label="Tracking (opcional)" hint="O número, ou o link para o seguir" value={text.tracking} maxLength={300} onChange={(tracking) => set({ tracking })} />}
      </ModalForm>
      <Modal open={isCreating} onClose={() => setCreating(false)}>
        <NewSupplierForm
          onCancel={() => setCreating(false)}
          onCreated={(id, value) => {
            choose(id, value);
            setCreating(false);
          }}
        />
      </Modal>
    </>
  );
}
