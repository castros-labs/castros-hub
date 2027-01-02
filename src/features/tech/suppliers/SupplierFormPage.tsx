import { createLazyRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { TechSupplier } from '../../../contracts/index.ts';
import { useAttempt } from '../../../core/attempt.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { createSupplier, newSupplierId, saveSupplier, setSupplierActive } from '../data/supplierWrites.ts';
import { suppliers } from '../data/tech.ts';
import { EditPage, SaveForm } from '../EditPage.tsx';
import { linkOf, Outside } from '../parts.tsx';
import { suppliersHref } from '../search.ts';
import { errorText } from '../status/errors.ts';
import { SupplierFields, supplierDraft, supplierErrors, supplierText } from './SupplierFields.tsx';

export const Route = createLazyRoute('/tech/fornecedores/$id')({ component: SupplierPage });
export const NewRoute = createLazyRoute('/tech/fornecedores/novo')({ component: NewSupplierPage });

/** RF-TECH-81. */
function NewSupplierPage() {
  const [id] = useState(newSupplierId);
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Novo fornecedor</h1>
      <Form id={id} />
    </div>
  );
}

function SupplierPage() {
  const { id } = Route.useParams();
  return (
    <div className="space-y-6">
      <EditPage key={id} id={id} store={suppliers} title={(supplier) => supplier?.name ?? 'Fornecedor'} what="Este fornecedor">
        {(props) => <Form {...props} />}
      </EditPage>
      <Status key={`status ${id}`} id={id} />
    </div>
  );
}

function Form({ id, shown, onReload }: { id: string; shown?: TechSupplier; onReload?: () => void }) {
  const [text, setText] = useState(() => supplierText(shown));
  const [isTried, setTried] = useState(false);
  const errors = supplierErrors(text);
  const save = async () => {
    if (shown) await saveSupplier(id, shown, supplierDraft(text));
    else await createSupplier(id, supplierDraft(text));
  };
  return (
    <SaveForm href={suppliersHref} onReload={onReload ?? (() => undefined)} onAttempt={() => setTried(true)} save={Object.values(errors).some(Boolean) ? undefined : save}>
      <SupplierFields text={text} errors={isTried ? errors : {}} autoFocus={!shown} onChange={setText} />
    </SaveForm>
  );
}

/** Its site, and whether it is still offered. */
function Status({ id }: { id: string }) {
  const online = useOnline();
  const supplier = useLive(suppliers).data?.find(id);
  const { attempt, isBusy, error } = useAttempt(errorText);
  if (!supplier) return null;
  const { active, website } = supplier;
  const site = linkOf(website);
  return (
    <div className="mx-auto max-w-xl space-y-3 border-t pt-4">
      {site && (
        <p className="text-sm">
          <Outside href={site}>Abrir o site</Outside>
        </p>
      )}
      <p className="text-muted-foreground text-sm">
        {active ? 'Um fornecedor arquivado deixa de aparecer ao encomendar. As peças que já lhe comprou ficam como estão.' : 'Arquivado: não aparece ao encomendar.'}
      </p>
      <Button
        variant="outline"
        disabled={!online || isBusy}
        onClick={() =>
          void attempt(async () => {
            await setSupplierActive(id, !active);
            showNotice(active ? 'Fornecedor arquivado' : 'Fornecedor reposto');
          })
        }
      >
        {active ? 'Arquivar' : 'Repor'}
      </Button>
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
    </div>
  );
}
