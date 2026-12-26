import { useId } from 'react';

/** The app offers the same ones (lib/features/accounts/account_form_page.dart). */
const COLORS = [
  ['#0F766E', 'Verde-azulado'],
  ['#1D4ED8', 'Azul'],
  ['#7C3AED', 'Violeta'],
  ['#BE185D', 'Rosa'],
  ['#B91C1C', 'Vermelho'],
  ['#C2410C', 'Laranja'],
  ['#A16207', 'Amarelo-torrado'],
  ['#4D7C0F', 'Verde'],
] as const;

export function ColorField({ value, onChange }: { value: string | undefined; onChange: (color: string | undefined) => void }) {
  const name = useId();
  const choice =
    'has-checked:border-foreground has-focus-visible:ring-ring/50 flex h-10 min-w-10 cursor-pointer items-center justify-center rounded-md border-2 border-transparent has-focus-visible:ring-[3px]';
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">Cor</legend>
      <div className="flex flex-wrap gap-1">
        <label className={`${choice} px-3 text-sm`}>
          <input type="radio" name={name} checked={value === undefined} onChange={() => onChange(undefined)} className="sr-only" />
          Nenhuma
        </label>
        {COLORS.map(([hex, label]) => (
          <label key={hex} title={label} className={choice}>
            <input type="radio" name={name} checked={value === hex} onChange={() => onChange(hex)} aria-label={label} className="sr-only" />
            <span aria-hidden className="size-6 rounded-full" style={{ backgroundColor: hex }} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
