import { createLazyRoute, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { createElement } from 'react';
import { Section } from '../../../components/Section.tsx';
import { buttonClass } from '../../../components/ui/button.tsx';
import type { FinanceCategory, FinanceCategoryGroup } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { reordered } from '../../../domain/finance/setup.ts';
import { Arrows } from '../Arrows.tsx';
import { SettingsLink } from '../BackLink.tsx';
import type { Doc } from '../../../core/firebase/documents.ts';
import { categories } from '../data/finance.ts';
import { savePlaces } from '../data/setupWrites.ts';
import { Waiting } from '../FormPage.tsx';
import { Empty, GROUP_LABELS, InvalidNotice } from '../texts.tsx';
import { useChange } from '../useChange.ts';
import { categoryIcon } from './icons.ts';

export const Route = createLazyRoute('/finance/categorias')({ component: CategoriesPage });

const GROUPS = Object.keys(GROUP_LABELS) as FinanceCategoryGroup[];

/** Categories by group (RF-FIN-07). Each one moves inside its group. */
function CategoriesPage() {
  const online = useOnline();
  const { data: all, failed } = useLive(categories);
  const { change, error, said } = useChange();
  const archived = all?.list.filter(({ value }) => value.archived) ?? [];

  return (
    <div className="space-y-4">
      <SettingsLink />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Categorias</h1>
        <Link to="/finance/categorias/nova" className={buttonClass()}>
          <Plus aria-hidden />
          Nova categoria
        </Link>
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
          Ainda não há categorias. As 23 iniciais criam-se na{' '}
          <Link to="/finance/configuracao" className="text-foreground underline underline-offset-4">
            configuração inicial
          </Link>
          .
        </Empty>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {GROUPS.map((group) => {
          const isShown = ({ value }: Doc<FinanceCategory>) => value.group === group && !value.archived;
          const own = all?.list.filter(isShown) ?? [];
          if (own.length === 0) return null;
          return (
            <Section key={group} title={GROUP_LABELS[group]}>
              <ul className="-mx-4 divide-y border-t">
                {own.map((category, position) => (
                  <li key={category.id} className="flex items-center gap-1 pr-2">
                    <CategoryRow category={category} />
                    <Arrows
                      title={category.value.name}
                      isFirst={position === 0}
                      isLast={position === own.length - 1}
                      disabled={!online}
                      position={position}
                      onMove={(places) =>
                        void change(
                          () => savePlaces('categories', reordered(all?.list ?? [], category.id, places, isShown)),
                          `${category.value.name}: posição ${position + places + 1} de ${own.length}.`,
                        )
                      }
                    />
                  </li>
                ))}
              </ul>
            </Section>
          );
        })}
        {archived.length > 0 && (
          <Section title={`Arquivadas (${archived.length})`}>
            <ul className="-mx-4 divide-y border-t">
              {archived.map((category) => (
                <li key={category.id} className="flex">
                  <CategoryRow category={category} />
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </div>
  );
}

const CategoryRow = ({ category: { id, value } }: { category: Doc<FinanceCategory> }) => (
  <Link
    to="/finance/categorias/$id"
    params={{ id }}
    className="hover:bg-accent focus-visible:ring-ring/50 flex min-w-0 flex-1 items-center gap-3 rounded-md px-4 py-2.5 text-sm outline-none focus-visible:ring-[3px]"
  >
    {createElement(categoryIcon(value.icon), { 'aria-hidden': true, className: 'text-muted-foreground size-5 shrink-0' })}
    <span className="min-w-0 font-medium break-words">{value.name}</span>
  </Link>
);
