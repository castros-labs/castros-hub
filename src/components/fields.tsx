// Form fields used by more than one feature.
import { useId, type ReactNode } from 'react';
import { cn } from './cn.ts';

export const control =
  'border-input bg-background focus-visible:ring-ring/50 aria-invalid:border-destructive h-10 w-full min-w-0 rounded-md border px-3 text-sm outline-none focus-visible:ring-[3px] disabled:opacity-60';

const MAX_NAME = 60;

export type Aria = { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined };

export function Field({ label, error, hint, children }: { label: string; error?: string | undefined; hint?: string | undefined; children: (aria: Aria) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      {children({ id, 'aria-invalid': error !== undefined, 'aria-describedby': note ? `${id}-note` : undefined })}
      {note && (
        <p id={`${id}-note`} className={cn('text-sm', error ? 'text-destructive' : 'text-muted-foreground')}>
          {note}
        </p>
      )}
    </div>
  );
}

/** One line of text. Names and the like go up to 60 characters. */
export function TextField({ label, value, error, hint, autoFocus, onChange }: { label: string; value: string; error?: string | undefined; hint?: string | undefined; autoFocus?: boolean; onChange: (value: string) => void }) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(aria) => (
        <input {...aria} value={value} onChange={(e) => onChange(e.target.value)} autoFocus={autoFocus} autoComplete="off" maxLength={MAX_NAME} className={control} />
      )}
    </Field>
  );
}

/** A box to tick, with what it does under it. */
export function Check({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={cn('flex items-start gap-2 text-sm', disabled && 'opacity-60')}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 size-4" />
      <span>
        {label}
        {hint && <span className="text-muted-foreground block">{hint}</span>}
      </span>
    </label>
  );
}

export const REQUIRED = 'Preencha este campo.';
export const BAD_AMOUNT = 'Valor inválido. Exemplo: 1234,56';

export function AmountField({
  value,
  error,
  hint,
  autoFocus,
  selects,
  label = 'Valor',
  onChange,
}: {
  value: string;
  error?: string | undefined;
  hint?: string | undefined;
  autoFocus?: boolean | undefined;
  /** The whole amount is chosen on focus, ready to be replaced. */
  selects?: boolean | undefined;
  label?: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(aria) => (
        <span className="relative block">
          <input
            {...aria}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={(e) => selects && e.target.select()}
            autoFocus={autoFocus}
            inputMode="decimal"
            autoComplete="off"
            maxLength={16}
            className={cn(control, 'h-12 pr-8 text-lg font-medium tabular-nums')}
          />
          <span aria-hidden className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center">
            €
          </span>
        </span>
      )}
    </Field>
  );
}

export function Select({
  value,
  options,
  empty = 'Escolher…',
  onChange,
  ...aria
}: Aria & { value: string; options: readonly { id: string; value: { name: string } }[]; empty?: string; onChange: (id: string) => void }) {
  return (
    <select {...aria} value={value} onChange={(e) => onChange(e.target.value)} className={control}>
      <option value="">{empty}</option>
      {options.map(({ id, value: { name } }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
}

export function Choice<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">{label}</legend>
      <div className="flex rounded-md border p-1">
        {options.map(([id, text]) => (
          <label
            key={id}
            className="has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-ring/50 flex h-8 flex-1 cursor-pointer items-center justify-center rounded px-3 text-sm font-medium has-focus-visible:ring-[3px]"
          >
            <input type="radio" name={name} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
