// What the Hub changes in the suppliers (RF-TECH-81). None is deleted: an archived one is no longer offered.
import { doc, getDocs, type Transaction } from 'firebase/firestore/lite';
import { TechSupplierSchema, type TechSupplier } from '../../../contracts/index.ts';
import { docsOf } from '../../../core/firebase/documents.ts';
import { created, run } from '../../../core/firebase/serverWrites.ts';
import { stable } from '../../../domain/shared/stable.ts';
import { refuse } from '../../../domain/tech/refusal.ts';
import { editSupplier, isTaken, newSupplier, type SupplierDraft } from '../../../domain/tech/suppliers.ts';
import { inTech, put, read, readable, stored, withEdits } from './server.ts';

const supplierRef = (id: string) => doc(inTech('suppliers'), id);
const readSupplier = async (t: Transaction, id: string): Promise<TechSupplier> => (await read(t, supplierRef(id), TechSupplierSchema)) ?? refuse('supplierGone');

export const newSupplierId = () => doc(inTech('suppliers')).id;

/** With what is on the server now, also the archived ones. */
async function checkName(name: string, except: string): Promise<void> {
  const { docs } = await getDocs(inTech('suppliers'));
  if (isTaken(docsOf(docs, TechSupplierSchema).list, name, except)) refuse('supplierExists');
}

/** The same `id` is used again when the owner repeats it. */
export const createSupplier = (id: string, draft: SupplierDraft): Promise<TechSupplier> =>
  run(async (t) => {
    const ref = supplierRef(id);
    const supplier = readable(TechSupplierSchema, newSupplier(draft), 'suppliers');
    const now = await read(t, ref, TechSupplierSchema);
    // The answer to the last attempt was lost.
    if (now && stable(now) === stable(supplier)) return supplier;
    await checkName(supplier.name, id);
    if (now) put(t, ref, TechSupplierSchema, now, supplier);
    else t.set(ref, { ...stored(supplier), ...created() });
    return supplier;
  });

export const saveSupplier = (id: string, shown: TechSupplier, draft: SupplierDraft): Promise<void> =>
  run(async (t) => {
    const now = await readSupplier(t, id);
    const after = withEdits(now, shown, editSupplier(shown, draft));
    if (after.name !== now.name) await checkName(after.name, id);
    put(t, supplierRef(id), TechSupplierSchema, now, after);
  });

export const setSupplierActive = (id: string, active: boolean): Promise<void> =>
  run(async (t) => {
    const now = await readSupplier(t, id);
    put(t, supplierRef(id), TechSupplierSchema, now, { ...now, active });
  });
