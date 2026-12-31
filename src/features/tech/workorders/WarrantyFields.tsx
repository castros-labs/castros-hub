import { Check, TextField } from '../../../components/fields.tsx';

export type WarrantyText = { isOn: boolean; days: string };

export function warrantyError({ isOn, days }: WarrantyText): string | undefined {
  const count = Number(days);
  return !isOn || (days !== '' && count >= 1 && count <= 3650) ? undefined : 'Indique entre 1 e 3650 dias.';
}

/** Warranty of the repair (RF-TECH-14). */
export function WarrantyFields({ value, error, onChange }: { value: WarrantyText; error?: string | undefined; onChange: (value: WarrantyText) => void }) {
  return (
    <>
      <Check label="Garantia da reparação" checked={value.isOn} onChange={(isOn) => onChange({ ...value, isOn })} />
      {value.isOn && (
        <TextField label="Dias de garantia" value={value.days} maxLength={4} inputMode="numeric" error={error} onChange={(days) => onChange({ ...value, days: days.replace(/\D/g, '') })} />
      )}
    </>
  );
}
