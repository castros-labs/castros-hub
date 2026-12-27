import { createLazyRoute } from '@tanstack/react-router';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Empty, InvalidNotice } from '../../../components/states.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { TechClaim } from '../../../contracts/index.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { isStalledClaim } from '../../../domain/tech/alerts.ts';
import { claimCost, isOpenClaim, lastStepOn } from '../../../domain/tech/claims.ts';
import { numberOf } from '../../../domain/tech/workOrders.ts';
import { claims, workOrders } from '../data/tech.ts';
import { useAlertDays } from '../hooks.ts';
import { Waiting } from '../parts.tsx';
import { orderHref } from '../search.ts';
import { CLAIM_LABELS, claimCostText } from '../texts.tsx';
import { ClaimAge } from './ClaimDetails.tsx';

export const Route = createLazyRoute('/tech/reclamacoes')({ component: ClaimsPage });

const FILTERS = [
  [undefined, 'Todas'],
  ['por-resolver', 'Por resolver'],
  ['paradas', 'Paradas'],
] as const;

/** Claims to the suppliers, the ones to solve first (RF-TECH-86). Each one opens its work order. */
function ClaimsPage() {
  const { ver } = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = useToday();
  const days = useAlertDays();
  const { data, failed } = useLive(claims);
  const orders = useLive(workOrders).data;
  const all = [...(data?.list ?? [])].sort((a, b) => lastStepOn(a.value).localeCompare(lastStepOn(b.value)));
  const open = all.filter(({ value }) => (ver === 'paradas' ? isStalledClaim(value, today, days) : isOpenClaim(value)));
  const solved = ver ? [] : all.filter(({ value }) => !isOpenClaim(value)).reverse();

  const list = (title: string, some: readonly Doc<TechClaim>[]) =>
    some.length > 0 && (
      <section className="space-y-1.5">
        <h2 className="text-sm font-medium">
          {title} · {some.length}
        </h2>
        <ul className="bg-card divide-y rounded-lg border">
          {some.map(({ id, value }) => {
            const order = orders?.find(value.woId);
            const cost = claimCost(value);
            return (
              <li key={id}>
                <HrefLink href={orderHref(value.woId)} className="hover:bg-accent focus-visible:ring-ring/50 block px-4 py-2.5 text-sm outline-none focus-visible:ring-[3px]">
                  <span className="block font-medium break-words">{value.partName}</span>
                  <span className="text-muted-foreground block text-xs">
                    {[order && numberOf(order), value.supplierName].filter(Boolean).join(' · ')}
                  </span>
                  <span className="block text-xs">
                    {CLAIM_LABELS[value.status]} · <ClaimAge claim={value} today={today} days={days} />
                    {cost !== 0 && ` · ${claimCostText(cost)}`}
                  </span>
                </HrefLink>
              </li>
            );
          })}
        </ul>
      </section>
    );

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Reclamações</h1>
      <div role="group" aria-label="Mostrar" className="flex flex-wrap gap-1">
        {FILTERS.map(([id, label]) => (
          <Button key={label} size="sm" variant={ver === id ? 'default' : 'outline'} aria-pressed={ver === id} onClick={() => void navigate({ search: { ver: id }, replace: true })}>
            {label}
          </Button>
        ))}
      </div>
      {data === undefined ? (
        <Waiting failed={failed} />
      ) : (
        <>
          <InvalidNotice count={data.invalid} />
          {open.length + solved.length === 0 && <Empty>{all.length === 0 ? 'Sem reclamações. Abrem-se na app, na peça da reparação.' : 'Nada por resolver.'}</Empty>}
          {list(ver === 'paradas' ? 'Paradas' : 'Por resolver', open)}
          {list('Resolvidas', solved)}
        </>
      )}
    </div>
  );
}
