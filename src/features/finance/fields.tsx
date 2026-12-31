// The field that only the forms of this module have. The others are in components/fields.tsx.
import { control, type Aria } from '../../components/fields.tsx';
import type { FinanceCategory, FinanceCategoryGroup, FinanceTransactionType } from '../../contracts/index.ts';
import type { Doc } from '../../core/firebase/documents.ts';
import { allowsCategory } from '../../domain/finance/categorize.ts';
import { GROUP_LABELS } from './texts.tsx';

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
