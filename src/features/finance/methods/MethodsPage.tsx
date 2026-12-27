import { createLazyRoute, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { Section } from '../../../components/Section.tsx';
import { buttonClass } from '../../../components/ui/button.tsx';
import type { FinancePaymentMethod } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { reordered } from '../../../domain/finance/setup.ts';
import { Arrows } from '../Arrows.tsx';
import { SettingsLink } from '../BackLink.tsx';
import type { Doc } from '../../../core/firebase/documents.ts';
import { accounts, paymentMethods, settings } from '../data/finance.ts';
import { savePlaces } from '../data/setupWrites.ts';
import { Waiting } from '../FormPage.tsx';
import { Empty, InvalidNotice } from '../texts.tsx';
import { useChange } from '../useChange.ts';
import { MethodRow } from './MethodRow.tsx';

export const Route = createLazyRoute('/finance/metodos')({ component: MethodsPage });

const isActive = ({ value }: Doc<FinancePaymentMethod>) => !value.archived;

/** Payment methods (RF-FIN-05), in the order they are offered. */
function MethodsPage() {
  const online = useOnline();
  const { data: all, failed } = useLive(paymentMethods);
  const { data: debited } = useLive(accounts);
  const { data: main } = useLive(settings);
  const { change, error, said } = useChange();
  const active = all?.list.filter(isActive) ?? [];
  const archived = all?.list.filter((each) => !isActive(each)) ?? [];

  const move = ({ id, value }: Doc<FinancePaymentMethod>, places: 1 | -1) => {
    const position = active.findIndex((each) => each.id === id) + places + 1;
    void change(
      () => savePlaces('paymentMethods', reordered(all?.list ?? [], id, places, isActive)),
      `${value.name}: posição ${position} de ${active.length}.`,
    );
  };

  return (
    <div className="space-y-4">
      <SettingsLink />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Métodos de pagamento</h1>
        <Link to="/finance/metodos/novo" className={buttonClass()}>
          <Plus aria-hidden />
          Novo método
        </Link>
      </div>
      <p className="text-muted-foreground text-sm">Como paga, e que conta cada um debita. Aparecem por esta ordem ao registar uma despesa.</p>
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. Pode ver, mas não alterar.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <p role="status" className="sr-only">
        {said}
      </p>
      {all ? <InvalidNotice count={all.invalid} /> : <Waiting failed={failed} />}
      {all?.list.length === 0 && <Empty>Ainda não há métodos de pagamento.</Empty>}
      {active.length > 0 && (
        <ul className="bg-card divide-y rounded-lg border">
          {active.map((each, position) => (
            <li key={each.id} className="flex items-center gap-1 pr-2">
              <MethodRow method={each} accounts={debited} isDefault={each.id === main?.defaultPaymentMethodId} />
              <Arrows
                title={each.value.name}
                isFirst={position === 0}
                isLast={position === active.length - 1}
                disabled={!online}
                position={position}
                onMove={(places) => move(each, places)}
              />
            </li>
          ))}
        </ul>
      )}
      {archived.length > 0 && (
        <Section title={`Arquivados (${archived.length})`}>
          <ul className="-mx-4 divide-y border-t">
            {archived.map((each) => (
              <li key={each.id} className="flex">
                <MethodRow method={each} accounts={debited} isDefault={false} />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
