import { useState } from 'react';
import { ModalForm } from '../../../components/ui/modal.tsx';
import type { TechSupplier } from '../../../contracts/index.ts';
import { useAttempt } from '../../../core/attempt.ts';
import { useOnline } from '../../../core/online.ts';
import { createSupplier, newSupplierId } from '../data/supplierWrites.ts';
import { errorText } from '../status/errors.ts';
import { SupplierFields, supplierDraft, supplierErrors, supplierText } from '../suppliers/SupplierFields.tsx';

/** Without leaving the purchase. */
export function NewSupplierForm({ onCancel, onCreated }: { onCancel: () => void; onCreated: (id: string, supplier: TechSupplier) => void }) {
  const online = useOnline();
  const [id] = useState(newSupplierId);
  const [text, setText] = useState(() => supplierText());
  const [attempts, setAttempts] = useState(0);
  const { attempt, isBusy, error } = useAttempt(errorText);
  const errors = supplierErrors(text);
  const save = () => {
    setAttempts(attempts + 1);
    if (Object.values(errors).some(Boolean)) return;
    void attempt(async () => onCreated(id, await createSupplier(id, supplierDraft(text))));
  };
  return (
    <ModalForm title="Novo fornecedor" submitLabel="Guardar" attempts={attempts} isBusy={isBusy} disabled={!online} error={error} onSubmit={save} onCancel={() => !isBusy && onCancel()}>
      <SupplierFields text={text} errors={attempts > 0 ? errors : {}} autoFocus onChange={setText} />
    </ModalForm>
  );
}
