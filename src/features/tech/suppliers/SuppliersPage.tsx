import { createLazyRoute } from '@tanstack/react-router';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Empty, InvalidNotice } from '../../../components/states.tsx';
import { buttonClass } from '../../../components/ui/button.tsx';
import { formatCents } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { counted } from '../../../domain/shared/text.ts';
import { claimStats } from '../../../domain/tech/claims.ts';
import type { Supplier } from '../../../domain/tech/suppliers.ts';
import { claims, suppliers } from '../data/tech.ts';
import { Waiting } from '../parts.tsx';
import { newSupplierHref, supplierHref } from '../search.ts';
import { supplierWarrantyLabel } from '../texts.tsx';

export const Route = createLazyRoute('/tech/fornecedores')({ component: SuppliersPage });

/** Where the parts come from, and how each supplier answers to a claim (RF-TECH-81). */
function SuppliersPage() {
  const { data, failed } = useLive(suppliers);
  const allClaims = useLive(claims).data;
  const archived = data?.list.filter(({ value }) => !value.active) ?? [];
  const active = data?.list.filter(({ value }) => value.active) ?? [];

  const list = (some: readonly Supplier[]) => (
    <ul className="bg-card divide-y rounded-lg border">
      {some.map(({ id, value }) => {
        const { open, accepted, decided } = claimStats(allClaims?.list.filter((claim) => claim.value.supplierId === id).map((claim) => claim.value) ?? []);
        const claimed = [open > 0 && counted(open, 'reclamação por resolver', 'reclamações por resolver'), decided > 0 && `${accepted} de ${decided} aceites`].filter(Boolean);
        return (
          <li key={id}>
            <HrefLink href={supplierHref(id)} className="hover:bg-accent focus-visible:ring-ring/50 block px-4 py-2.5 text-sm outline-none focus-visible:ring-[3px]">
              <span className="block font-medium break-words">{value.name}</span>
              <span className="text-muted-foreground block text-xs">
                {[supplierWarrantyLabel(value.warranty), value.returnShippingRefundCapCents !== undefined && `Reembolsa portes até ${formatCents(value.returnShippingRefundCapCents)}`]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {claimed.length > 0 && <span className="block text-xs">{claimed.join(' · ')}</span>}
            </HrefLink>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Fornecedores</h1>
        <HrefLink href={newSupplierHref} className={buttonClass()}>
          Novo fornecedor
        </HrefLink>
      </div>
      {data === undefined ? (
        <Waiting failed={failed} />
      ) : (
        <>
          <InvalidNotice count={data.invalid} />
          {active.length > 0 ? (
            list(active)
          ) : (
            <Empty>{archived.length > 0 ? 'Todos os fornecedores estão arquivados.' : 'Ainda não há fornecedores. A garantia de cada um passa para as peças que lhe comprar.'}</Empty>
          )}
          {archived.length > 0 && (
            <section className="space-y-1.5">
              <h2 className="text-sm font-medium">Arquivados · {archived.length}</h2>
              {list(archived)}
            </section>
          )}
        </>
      )}
    </div>
  );
}
