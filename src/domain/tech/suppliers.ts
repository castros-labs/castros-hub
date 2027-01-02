// Where the parts come from (RF-TECH-81). The app has the same rules in lib/domain/suppliers/supplier_rules.dart.
import type { TechSupplier, TechSupplierWarranty } from '../../contracts/index.ts';
import type { Entry } from '../shared/entry.ts';
import { normalizeText } from '../shared/text.ts';
import { cleanName } from './intake.ts';

export type Supplier = Entry<TechSupplier>;

/** Fields of the form. Empty text is "not given". */
export type SupplierDraft = {
  name: string;
  website: string;
  contact: string;
  warranty: TechSupplierWarranty | undefined;
  refundCapCents: number | undefined;
  carrier: string;
  notes: string;
};

/** Another one with the same name, archived or not. */
export function isTaken(suppliers: readonly Supplier[], name: string, except?: string): boolean {
  const wanted = normalizeText(name);
  return suppliers.some(({ id, value }) => id !== except && normalizeText(value.name) === wanted);
}

const text = (typed: string) => typed.trim() || undefined;

const filled = (draft: SupplierDraft) => ({
  name: cleanName(draft.name),
  website: text(draft.website),
  contact: text(draft.contact),
  warranty: draft.warranty,
  returnShippingRefundCapCents: draft.refundCapCents,
  defaultCarrier: text(draft.carrier),
  notes: text(draft.notes),
});

export const newSupplier = (draft: SupplierDraft): TechSupplier => ({ ...filled(draft), active: true, schemaVersion: 1 });
export const editSupplier = (supplier: TechSupplier, draft: SupplierDraft): TechSupplier => ({ ...supplier, ...filled(draft) });
