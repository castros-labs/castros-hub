import { createLazyRoute, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { Section } from '../../../components/Section.tsx';
import { buttonClass } from '../../../components/ui/button.tsx';
import type { FinanceThirdParty } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import { thirdParties } from '../data/finance.ts';
import { Waiting } from '../FormPage.tsx';
import { InvalidNotice, thirdPartyBalance } from '../texts.tsx';

export const Route = createLazyRoute('/finance/terceiros')({ component: ThirdPartiesPage });

/** The people the owner settles with (RF-FIN-17). */
function ThirdPartiesPage() {
  const { data: people, failed } = useLive(thirdParties);
  // An edit of an old transaction can bring a balance back: whoever has one stays in sight.
  const isAway = ({ archived, balanceCents }: FinanceThirdParty) => archived && balanceCents === 0;
  const active = people?.list.filter(({ value }) => !isAway(value)) ?? [];
  const archived = people?.list.filter(({ value }) => isAway(value)) ?? [];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Terceiros</h1>
        <Link to="/finance/terceiros/nova" className={buttonClass()}>
          <Plus aria-hidden />
          Nova pessoa
        </Link>
      </div>
      {people ? <InvalidNotice count={people.invalid} /> : <Waiting failed={failed} />}
      {people?.list.length === 0 && (
        <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
          Ainda não há pessoas. Adicione alguém com quem divide despesas ou tem contas a acertar.
        </p>
      )}
      {active.length > 0 && (
        <Section title="Contas com cada pessoa">
          <People people={active} />
        </Section>
      )}
      {archived.length > 0 && (
        <Section title={`Arquivados (${archived.length})`}>
          <People people={archived} />
        </Section>
      )}
    </div>
  );
}

const People = ({ people }: { people: readonly Doc<FinanceThirdParty>[] }) => (
  <ul className="-mx-4 divide-y border-t">
    {people.map(({ id, value }) => (
      <li key={id}>
        <Link
          to="/finance/terceiros/$id"
          params={{ id }}
          className="hover:bg-accent focus-visible:ring-ring/50 flex items-center justify-between gap-4 px-4 py-2.5 text-sm outline-none focus-visible:ring-[3px]"
        >
          <span className="min-w-0 truncate font-medium">{value.name}</span>
          <span className="font-medium whitespace-nowrap tabular-nums">{thirdPartyBalance(value.balanceCents)}</span>
        </Link>
      </li>
    ))}
  </ul>
);
