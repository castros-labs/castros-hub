import { createLazyRoute, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { Section } from '../../../components/Section.tsx';
import { buttonClass } from '../../../components/ui/button.tsx';
import type { FinanceAccount } from '../../../contracts/index.ts';
import { formatCents } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { reordered } from '../../../domain/finance/setup.ts';
import { Arrows } from '../Arrows.tsx';
import type { Doc } from '../../../core/firebase/documents.ts';
import { accounts } from '../data/finance.ts';
import { savePlaces } from '../data/setupWrites.ts';
import { Waiting } from '../FormPage.tsx';
import { Empty, InvalidNotice } from '../texts.tsx';
import { useChange } from '../useChange.ts';
import { AccountRow } from './AccountRow.tsx';

export const Route = createLazyRoute('/finance/contas')({ component: AccountsPage });

const isActive = ({ value }: Doc<FinanceAccount>) => !value.archived;

/** Accounts and credit cards (RF-FIN-02…04), in the order of the owner. */
function AccountsPage() {
  const online = useOnline();
  const { data: all, failed } = useLive(accounts);
  const { change, error, said } = useChange();
  const active = all?.list.filter(isActive) ?? [];
  const archived = all?.list.filter((each) => !isActive(each)) ?? [];

  const move = ({ id, value }: Doc<FinanceAccount>, places: 1 | -1) => {
    const position = active.findIndex((each) => each.id === id) + places + 1;
    void change(() => savePlaces('accounts', reordered(all?.list ?? [], id, places, isActive)), `${value.name}: posição ${position} de ${active.length}.`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Contas e cartões</h1>
        <div className="flex flex-wrap gap-2">
          <Link to="/finance/contas/nova" search={{ tipo: 'cartao' }} className={buttonClass({ variant: 'outline' })}>
            <Plus aria-hidden />
            Novo cartão
          </Link>
          <Link to="/finance/contas/nova" className={buttonClass()}>
            <Plus aria-hidden />
            Nova conta
          </Link>
        </div>
      </div>
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. Pode ver, mas não alterar.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      <p role="status" className="sr-only">
        {said}
      </p>
      {all ? <InvalidNotice count={all.invalid} /> : <Waiting failed={failed} />}
      {all?.list.length === 0 && (
        <Empty>
          Ainda não há contas.{' '}
          <Link to="/finance/configuracao" className="text-foreground underline underline-offset-4">
            Começar a configuração inicial
          </Link>
        </Empty>
      )}
      {active.length > 0 && (
        <ul className="bg-card divide-y rounded-lg border">
          {active.map((each, position) => (
            <li key={each.id} className="flex items-center gap-1 pr-2">
              <AccountRow account={each} amount={formatCents(each.value.balanceCents)} />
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
        <Section title={`Arquivadas (${archived.length})`}>
          <ul className="-mx-4 divide-y border-t">
            {archived.map((each) => (
              <li key={each.id}>
                <AccountRow account={each} amount={formatCents(each.value.balanceCents)} />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
