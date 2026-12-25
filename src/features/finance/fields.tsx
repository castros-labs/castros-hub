// Form fields used by more than one page of the module.
import { useId, type ReactNode } from 'react';
import { cn } from '../../components/cn.ts';
import type { FinanceCategory, FinanceCategoryGroup, FinanceTransactionType } from '../../contracts/index.ts';
import { allowsCategory } from '../../domain/finance/categorize.ts';
import type { Doc } from './data/documents.ts';
import { GROUP_LABELS } from './texts.tsx';

export const control =
  'border-input bg-background focus-visible:ring-ring/50 aria-invalid:border-destructive h-10 w-full min-w-0 rounded-md border px-3 text-sm outline-none focus-visible:ring-[3px] disabled:opacity-60';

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
}: Aria & { value: string; options: readonly Doc<{ name: string }>[]; empty?: string; onChange: (id: string) => void }) {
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

const GROUPS = Object.keys(GROUP_LABELS) as FinanceCategoryGroup[];

/** The categories that one of the types can have, by group, and the chosen one. */
export function CategorySelect({
  value,
  types,
  categories,
  empty,
  onChange,
  ...aria
}: Aria & { value: string; types: readonly FinanceTransactionType[]; categories: readonly Doc<FinanceCategory>[]; empty: string; onChange: (id: string) => void }) {
  const options = categories.filter(({ id, value: { kind } }) => id === value || types.some((type) => allowsCategory(type, kind)));
  return (
    <select {...aria} value={value} onChange={(e) => onChange(e.target.value)} className={control}>
      <option value="">{empty}</option>
      {GROUPS.map((group) => {
        const own = options.filter((option) => option.value.group === group);
        return (
          own.length > 0 && (
            <optgroup key={group} label={GROUP_LABELS[group]}>
              {own.map(({ id, value: { name } }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </optgroup>
          )
        );
      })}
    </select>
  );
}
