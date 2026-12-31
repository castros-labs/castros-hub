import { createLazyRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { FinanceCategoryRule } from '../../../contracts/index.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { identityOf } from '../../../domain/finance/rules.ts';
import { STARTER_RULES } from '../../../domain/finance/seed.ts';
import { categories, categoryRules } from '../data/finance.ts';
import { addStarterRules } from '../data/setupWrites.ts';
import { Check } from '../../../components/fields.tsx';
import { FormPage, Waiting } from '../FormPage.tsx';
import { useLeave } from '../../../core/leave.ts';
import { counted } from '../texts.tsx';
import { useAttempt } from '../transactions/ledger.ts';

export const Route = createLazyRoute('/finance/regras/iniciais')({ component: StarterRulesPage });

/** The 13 optional rules with generic words (RF-FIN-21), to add the ones the owner wants. */
function StarterRulesPage() {
  const online = useOnline();
  const leave = useLeave('/finance/regras');
  const { attempt, isBusy, error } = useAttempt(leave);
  const { data: rules, failed } = useLive(categoryRules);
  const { data: all, failed: noCategories } = useLive(categories);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());

  if (!rules || !all) return <FormPage title="Regras iniciais">{<Waiting failed={failed || noCategories} />}</FormPage>;

  // One the owner wrote for the same word counts too: there are never two.
  const known = new Set(rules.list.map(({ value }) => identityOf(value)));
  const isThere = (id: string, rule: FinanceCategoryRule) => rules.find(id) !== undefined || known.has(identityOf(rule));
  const starters = [...STARTER_RULES].map(([id, rule]) => {
    const category = all.find(rule.categoryId);
    return { id, rule, category, isThere: isThere(id, rule), canAdd: !isThere(id, rule) && category?.archived === false };
  });
  const chosen = starters.filter(({ id, canAdd }) => canAdd && !skipped.has(id)).map(({ id }) => id);

  const toggle = (id: string, isChosen: boolean) => {
    const next = new Set(skipped);
    if (isChosen) next.delete(id);
    else next.add(id);
    setSkipped(next);
  };

  return (
    <FormPage title="Regras iniciais">
      <p className="text-muted-foreground text-sm">Quando a descrição tem a palavra, a categoria fica escolhida. Pode desligá-las depois.</p>
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. Pode ver, mas não alterar.</p>}
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {error}
      </p>
      {all.list.length === 0 && (
        <p className="text-sm">
          As regras precisam das categorias.{' '}
          <Link to="/finance/configuracao" className="underline underline-offset-4">
            Crie-as primeiro na configuração inicial
          </Link>
          .
        </p>
      )}
      <ul className="bg-card divide-y rounded-lg border">
        {starters.map(({ id, rule, category, isThere: added, canAdd }) => (
          <li key={id} className="px-4 py-2.5">
            <Check
              label={`«${rule.keyword ?? ''}» → ${category?.name ?? '—'}`}
              {...(added ? { hint: 'Já existe.' } : category?.archived ? { hint: 'Categoria arquivada.' } : {})}
              checked={added || (canAdd && !skipped.has(id))}
              disabled={!canAdd}
              onChange={(isChosen) => toggle(id, isChosen)}
            />
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!online || isBusy || chosen.length === 0}
          onClick={() =>
            void attempt(async () => {
              const count = await addStarterRules(chosen);
              showNotice(counted(count, 'regra adicionada', 'regras adicionadas'));
            })
          }
        >
          {isBusy ? 'A guardar…' : starters.some(({ canAdd }) => canAdd) ? `Adicionar (${chosen.length})` : 'Nada por adicionar'}
        </Button>
        <Button variant="ghost" onClick={leave}>
          Voltar
        </Button>
      </div>
    </FormPage>
  );
}
