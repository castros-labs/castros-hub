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

type TextProps = { label: string; value: string; error?: string | undefined; hint?: string | undefined; autoFocus?: boolean | undefined; maxLength?: number; onChange: (value: string) => void };

type LineProps = TextProps & {
  inputMode?: 'text' | 'tel' | 'email' | 'numeric' | undefined;
  /** Personal data: a browser with an online spelling checker would send it away. */
  isPersonal?: boolean;
};

/** One line of text. Names and the like go up to 60 characters. */
export function TextField({ label, value, error, hint, autoFocus, maxLength = MAX_NAME, inputMode, isPersonal, onChange }: LineProps) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(aria) => (
        <input {...aria} value={value} onChange={(e) => onChange(e.target.value)} autoFocus={autoFocus} autoComplete="off" inputMode={inputMode} spellCheck={isPersonal ? false : undefined} maxLength={maxLength} className={control} />
      )}
    </Field>
  );
}

export function TextArea({ label, value, error, hint, autoFocus, maxLength, rows = 3, onChange }: TextProps & { rows?: number }) {
  return (
    <Field label={label} error={error} hint={hint}>
      {(aria) => (
        <textarea {...aria} value={value} onChange={(e) => onChange(e.target.value)} autoFocus={autoFocus} maxLength={maxLength} rows={rows} className={cn(control, 'h-auto py-2')} />
      )}
    </Field>
  );
}

const BAD_DATE = 'Escolha a data.';

/** What is wrong with a day typed between two others, all "YYYY-MM-DD". */
export function dateError(date: string, { min, max, early }: { min?: string | undefined; max: string; early?: string }): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return BAD_DATE;
  if (date > max) return 'A data não pode ser futura.';
  return min !== undefined && date < min ? early : undefined;
}

export function DateField({ label, value, error, min, max, onChange }: { label: string; value: string; error?: string | undefined; min?: string | undefined; max: string; onChange: (value: string) => void }) {
  return (
    <Field label={label} error={error}>
      {(aria) => <input {...aria} type="date" value={value} min={min} max={max} onChange={(e) => onChange(e.target.value)} className={control} />}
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

/** `isTitled` shows the label, for a choice that does not explain itself. */
export function Choice<T extends string>({
  label,
  options,
  value,
  error,
  isTitled = false,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  error?: string | undefined;
  isTitled?: boolean;
  onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={isTitled ? 'mb-1 text-sm font-medium' : 'sr-only'}>{label}</legend>
      <div className={cn('flex flex-wrap rounded-md border p-1', error && 'border-destructive')}>
        {options.map(([id, text]) => (
          <label
            key={id}
            className="has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-ring/50 flex min-h-8 flex-1 cursor-pointer items-center justify-center rounded px-3 text-center text-sm font-medium has-focus-visible:ring-[3px]"
          >
            <input
              type="radio"
              name={name}
              checked={value === id}
              onChange={() => onChange(id)}
              aria-invalid={error !== undefined}
              aria-describedby={error && `${name}-note`}
              className="sr-only"
            />
            {text}
          </label>
        ))}
      </div>
      {error && (
        <p id={`${name}-note`} className="text-destructive mt-1 text-sm">
          {error}
        </p>
      )}
    </fieldset>
  );
}
