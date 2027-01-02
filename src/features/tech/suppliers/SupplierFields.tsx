import { AmountField, BAD_AMOUNT, Choice, REQUIRED, TextArea, TextField } from '../../../components/fields.tsx';
import type { TechSupplier, TechSupplierWarranty } from '../../../contracts/index.ts';
import { euroInput } from '../../../core/i18n/format.ts';
import { parseEuros } from '../../../domain/shared/money.ts';
import type { SupplierDraft } from '../../../domain/tech/suppliers.ts';

const MAX_LENGTH = 3650;

/** Warranty of the supplier as it is typed. */
export type WarrantyText = { unit: 'none' | TechSupplierWarranty['unit']; length: string };

const UNITS: readonly (readonly [WarrantyText['unit'], string])[] = [
  ['none', 'Sem garantia'],
  ['months', 'Meses'],
  ['days', 'Dias'],
];

export const supplierWarrantyText = (warranty: TechSupplierWarranty | undefined): WarrantyText =>
  warranty ? { unit: warranty.unit, length: String(warranty.value) } : { unit: 'none', length: '' };

export function supplierWarrantyError({ unit, length }: WarrantyText): string | undefined {
  const value = Number(length);
  return unit === 'none' || (length !== '' && value >= 1 && value <= MAX_LENGTH) ? undefined : `Indique entre 1 e ${MAX_LENGTH}.`;
}

export const supplierWarrantyOf = ({ unit, length }: WarrantyText): TechSupplierWarranty | undefined => (unit === 'none' ? undefined : { unit, value: Number(length) });

/** How long a new part is covered (RF-TECH-81). */
export function SupplierWarrantyFields({ value, error, onChange }: { value: WarrantyText; error: string | undefined; onChange: (value: WarrantyText) => void }) {
  return (
    <>
      <Choice label="Garantia do fornecedor" isTitled options={UNITS} value={value.unit} onChange={(unit) => onChange({ ...value, unit })} />
      {value.unit !== 'none' && (
        <TextField
          label={value.unit === 'months' ? 'Quantos meses' : 'Quantos dias'}
          value={value.length}
          error={error}
          maxLength={4}
          inputMode="numeric"
          onChange={(length) => onChange({ ...value, length: length.replace(/\D/g, '') })}
        />
      )}
    </>
  );
}

export type SupplierText = Omit<SupplierDraft, 'warranty' | 'refundCapCents'> & { warranty: WarrantyText; refundCap: string };
export type SupplierErrors = { name?: string | undefined; warranty?: string | undefined; refundCap?: string | undefined };

export const supplierText = (supplier?: TechSupplier): SupplierText => ({
  name: supplier?.name ?? '',
  warranty: supplierWarrantyText(supplier?.warranty),
  refundCap: supplier?.returnShippingRefundCapCents === undefined ? '' : euroInput(supplier.returnShippingRefundCapCents),
  website: supplier?.website ?? '',
  contact: supplier?.contact ?? '',
  carrier: supplier?.defaultCarrier ?? '',
  notes: supplier?.notes ?? '',
});

const isEmpty = (text: string) => text.trim() === '';

export const supplierErrors = (text: SupplierText): SupplierErrors => ({
  name: isEmpty(text.name) ? REQUIRED : undefined,
  warranty: supplierWarrantyError(text.warranty),
  refundCap: isEmpty(text.refundCap) || parseEuros(text.refundCap) !== undefined ? undefined : BAD_AMOUNT,
});

export const supplierDraft = ({ warranty, refundCap, ...text }: SupplierText): SupplierDraft => ({
  ...text,
  warranty: supplierWarrantyOf(warranty),
  refundCapCents: isEmpty(refundCap) ? undefined : parseEuros(refundCap),
});

export function SupplierFields({ text, errors, autoFocus, onChange }: { text: SupplierText; errors: SupplierErrors; autoFocus?: boolean; onChange: (text: SupplierText) => void }) {
  const set = (next: Partial<SupplierText>) => onChange({ ...text, ...next });
  return (
    <>
      <TextField label="Nome" value={text.name} error={errors.name} autoFocus={autoFocus} maxLength={80} onChange={(name) => set({ name })} />
      <SupplierWarrantyFields value={text.warranty} error={errors.warranty} onChange={(warranty) => set({ warranty })} />
      <AmountField
        label="Reembolsa portes até (opcional)"
        hint="Portes de devolução numa reclamação"
        value={text.refundCap}
        error={errors.refundCap}
        onChange={(refundCap) => set({ refundCap })}
      />
      <TextField label="Site (opcional)" value={text.website} maxLength={300} onChange={(website) => set({ website })} />
      <TextField label="Contacto (opcional)" value={text.contact} maxLength={200} isPersonal onChange={(contact) => set({ contact })} />
      <TextField label="Transportadora das devoluções (opcional)" value={text.carrier} maxLength={80} onChange={(carrier) => set({ carrier })} />
      <TextArea label="Notas (opcional)" value={text.notes} maxLength={1000} onChange={(notes) => set({ notes })} />
    </>
  );
}
