import { createLazyRoute, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { Section } from '../../../components/Section.tsx';
import { buttonClass } from '../../../components/ui/button.tsx';
import { useToday } from '../../../core/today.ts';
import { Waiting } from '../FormPage.tsx';
import { InvalidNotice } from '../texts.tsx';
import { recurringAmount, recurringName, useReview, whenText, type RecurringDoc } from './recurring.ts';

export const Route = createLazyRoute('/finance/recorrentes')({ component: RecurringListPage });

const byDate = (a: RecurringDoc, b: RecurringDoc) =>
  a.value.nextDueDate.localeCompare(b.value.nextDueDate) || recurringName(a.value).localeCompare(recurringName(b.value), 'pt');

/** What repeats every month (RF-FIN-18): what needs the owner, then the next ones, then the ones that stopped. */
function RecurringListPage() {
  const { recurring, toReview, failed } = useReview();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Recorrentes</h1>
        <Link to="/finance/recorrentes/novo" className={buttonClass()}>
          <Plus aria-hidden />
          Novo recorrente
        </Link>
      </div>
      <p className="text-muted-foreground text-sm">No dia certo, o movimento aparece nos pendentes. Só conta depois de o confirmar.</p>
      {recurring && toReview ? <Lists all={recurring.list} invalid={recurring.invalid} toReview={toReview} /> : <Waiting failed={failed} />}
    </div>
  );
}

function Lists({ all, invalid, toReview }: { all: readonly RecurringDoc[]; invalid: number; toReview: ReadonlySet<string> }) {
  const sorted = all.toSorted(byDate);
  const review = sorted.filter(({ id }) => toReview.has(id));
  const active = sorted.filter(({ id, value }) => value.active && !toReview.has(id));
  const stopped = sorted.filter(({ value }) => !value.active);
  return (
    <>
      <InvalidNotice count={invalid} />
      {all.length === 0 && (
        <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
          Ainda não há recorrentes. Adicione a renda, uma subscrição ou o ordenado.
        </p>
      )}
      {review.length > 0 && (
        <Section title={`Por rever (${review.length})`}>
          <p className="text-muted-foreground text-sm">Usam algo que foi arquivado ou apagado. Não criam movimentos até escolher outra coisa.</p>
          <Items items={review} />
        </Section>
      )}
      {active.length > 0 && (
        <Section title="Ativos">
          <Items items={active} />
        </Section>
      )}
      {stopped.length > 0 && (
        <Section title={`Parados (${stopped.length})`}>
          <Items items={stopped} />
        </Section>
      )}
    </>
  );
}

function Items({ items }: { items: readonly RecurringDoc[] }) {
  const today = useToday();
  return (
    <ul className="-mx-4 divide-y border-t">
      {items.map(({ id, value }) => (
        <li key={id}>
          <Link
            to="/finance/recorrentes/$id"
            params={{ id }}
            className="hover:bg-accent focus-visible:ring-ring/50 flex items-center gap-4 px-4 py-2.5 text-sm outline-none focus-visible:ring-[3px]"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{recurringName(value)}</span>
              <span className="text-muted-foreground block text-xs">{[value.template.entityName !== undefined && value.template.description !== value.template.entityName && value.template.description, whenText(value, today)].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="font-medium whitespace-nowrap tabular-nums">{recurringAmount(value)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
