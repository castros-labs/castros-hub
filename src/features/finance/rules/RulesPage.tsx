import { createLazyRoute, Link } from '@tanstack/react-router';
import { ChevronDown, ChevronUp, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, buttonClass } from '../../../components/ui/button.tsx';
import { Switch } from '../../../components/ui/switch.tsx';
import type { FinanceRuleKind } from '../../../contracts/index.ts';
import { formatInstantDate } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { LEVELS, type Rule } from '../../../domain/finance/categorize.ts';
import { hasOrder, moved, ofLevel } from '../../../domain/finance/rules.ts';
import { normalizeText } from '../../../domain/shared/text.ts';
import { categoryRules, entities } from '../data/finance.ts';
import { saveOrder, setRuleEnabled } from '../data/ruleWrites.ts';
import { control } from '../fields.tsx';
import { counted, InvalidNotice } from '../texts.tsx';
import { errorText } from '../transactions/ledger.ts';
import { useNames, type LedgerNames } from '../transactions/names.ts';
import { ApplyRules } from './ApplyRules.tsx';
import { KIND_LABELS, ruleTitle, typeText } from './rules.ts';

export const Route = createLazyRoute('/finance/regras')({ component: RulesPage });

/** Order inside a level only says something when two rules catch the same words. */
const LEVEL_NOTES: Record<FinanceRuleKind, string> = {
  entityKeyword: 'Contam primeiro. Se duas servirem, ganha a que está mais acima.',
  globalKeyword: 'Contam a seguir. Se duas servirem, ganha a que está mais acima.',
  entityType: 'Contam no fim, quando nenhuma palavra serviu.',
};

/** The categorisation rules (RF-FIN-24, 26). The text of the search is not in the address. */
function RulesPage() {
  const { categoria, ver } = Route.useSearch();
  const navigate = Route.useNavigate();
  const online = useOnline();
  const names = useNames();
  const { data: rules, failed } = useLive(categoryRules);
  const { data: merchants, failed: noMerchants } = useLive(entities);
  const [text, setText] = useState('');
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [said, setSaid] = useState('');

  const change = async (work: () => Promise<void>, done: string) => {
    if (isBusy) return;
    setBusy(true);
    setError('');
    setSaid('');
    try {
      await work();
      setSaid(done);
    } catch (failure) {
      setError(errorText(failure));
    }
    setBusy(false);
  };

  const wanted = normalizeText(text);
  const isFiltered = wanted !== '' || categoria !== undefined || ver !== undefined;
  const isReady = rules !== undefined && merchants !== undefined && names.isReady;
  const shows = ({ value }: Rule) =>
    (ver === undefined || !value.enabled) &&
    (categoria === undefined || value.categoryId === categoria) &&
    normalizeText(ruleTitle(value, merchants)).includes(wanted);
  const count = rules?.list.filter(shows).length ?? 0;
  // Only the categories that have rules, and the one of the address.
  const used = new Set([categoria, ...(rules?.list.map(({ value }) => value.categoryId) ?? [])]);

  const move = (rule: Rule, places: 1 | -1) => {
    const priorities = moved(rules?.list ?? [], rule.id, places);
    const level = ofLevel(rules?.list ?? [], rule.value.kind);
    const position = level.findIndex(({ id }) => id === rule.id) + places + 1;
    void change(() => saveOrder(priorities), `${ruleTitle(rule.value, merchants)}: posição ${position} de ${level.length}.`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Regras</h1>
        <Link to="/finance/regras/nova" className={buttonClass()}>
          <Plus aria-hidden />
          Nova regra
        </Link>
      </div>
      <p className="text-muted-foreground text-sm">Dão a categoria aos movimentos novos. Não mudam os que já têm uma.</p>
      {!online && <p className="bg-muted rounded-md p-3 text-sm">Sem ligação. Pode ver, mas não alterar.</p>}
      <ApplyRules />
      <div role="search" className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Pesquisar por comerciante ou palavra"
          placeholder="Comerciante ou palavra"
          className={`${control} sm:w-64`}
        />
        <select
          aria-label="Categoria"
          value={categoria ?? ''}
          onChange={(e) => void navigate({ search: { ver, categoria: e.target.value || undefined }, replace: true })}
          className={`${control} sm:w-56`}
        >
          <option value="">Todas as categorias</option>
          {names.categoryOptions
            .filter(([id]) => used.has(id))
            .map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
        </select>
        <Button
          variant={ver ? 'default' : 'outline'}
          aria-pressed={ver !== undefined}
          onClick={() => void navigate({ search: { categoria, ver: ver ? undefined : 'desligadas' }, replace: true })}
        >
          Desligadas
        </Button>
      </div>
      <p role="alert" className="text-destructive text-sm empty:hidden">
        {failed || noMerchants ? 'Não foi possível ler as regras. Verifique a ligação e volte a abrir a página.' : error}
      </p>
      <p role="status" className="sr-only">
        {said}
      </p>
      {rules && <InvalidNotice count={rules.invalid} />}
      {!isReady ? (
        !failed && !noMerchants && <p className="text-muted-foreground text-sm">A carregar…</p>
      ) : (
        <>
          <p role="status" className="text-muted-foreground text-sm">
            {counted(count, 'regra', 'regras')}
            {isFiltered && count > 0 && ' · para mudar a ordem, tire os filtros'}
          </p>
          {count === 0 && (
            <p className="text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
              {rules.list.length === 0
                ? 'Ainda não há regras. Crie uma aqui, ou guarde-a ao escolher a categoria de um movimento.'
                : 'Nenhuma regra com estes critérios.'}
            </p>
          )}
          {LEVELS.map((kind) => {
            const level = ofLevel(rules.list, kind);
            const shown = level.filter(shows);
            if (shown.length === 0) return null;
            return (
              <section key={kind} aria-label={KIND_LABELS[kind]} className="space-y-2">
                <div>
                  <h2 className="font-medium">{KIND_LABELS[kind]}</h2>
                  <p className="text-muted-foreground text-sm">{LEVEL_NOTES[kind]}</p>
                </div>
                <ol className="bg-card divide-y rounded-lg border">
                  {shown.map((rule) => (
                    <li key={rule.id} className="flex items-center gap-3 px-4 py-2.5">
                      <RuleText rule={rule} title={ruleTitle(rule.value, merchants)} names={names} />
                      {hasOrder(kind) && (
                        <Arrows
                          title={ruleTitle(rule.value, merchants)}
                          isFirst={level[0] === rule}
                          isLast={level.at(-1) === rule}
                          disabled={!online || isFiltered}
                          position={level.indexOf(rule)}
                          onMove={(places) => move(rule, places)}
                        />
                      )}
                      <Switch
                        checked={rule.value.enabled}
                        disabled={!online}
                        aria-label={`Ligada: ${ruleTitle(rule.value, merchants)}`}
                        onChange={(enabled) => void change(() => setRuleEnabled(rule.id, enabled), enabled ? 'Regra ligada.' : 'Regra desligada.')}
                      />
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

function RuleText({ rule: { id, value }, title, names }: { rule: Rule; title: string; names: LedgerNames }) {
  const category = names.category(value.categoryId);
  const { hits = 0, lastHitAt } = value;
  return (
    <Link
      to="/finance/regras/$id"
      params={{ id }}
      className="focus-visible:ring-ring/50 min-w-0 flex-1 rounded-sm outline-none hover:underline focus-visible:ring-[3px]"
    >
      <span className="block text-sm break-words">
        <span className="font-medium">{title}</span> → {category?.name ?? '—'}
      </span>
      <span className="text-muted-foreground block text-xs break-words">
        {[
          !value.enabled && 'desligada',
          typeText(value),
          value.source === 'learned' && 'aprendida',
          hits > 0 ? counted(hits, 'acerto', 'acertos') : 'sem acertos',
          lastHitAt && `último a ${formatInstantDate(new Date(lastHitAt))}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
      {category?.archived !== false && (
        <span className="text-destructive block text-xs">
          {category ? 'Categoria arquivada: esta regra não conta.' : 'Categoria em falta: esta regra não conta.'}
        </span>
      )}
    </Link>
  );
}

type ArrowsProps = { title: string; isFirst: boolean; isLast: boolean; disabled: boolean; position: number; onMove: (places: 1 | -1) => void };

function Arrows({ title, isFirst, isLast, disabled, position, onMove }: ArrowsProps) {
  const up = useRef<HTMLButtonElement>(null);
  const down = useRef<HTMLButtonElement>(null);
  const pressed = useRef<1 | -1>(undefined);

  // The row went somewhere else and took the focus with it: it comes back, so the rule can go on moving.
  useEffect(() => {
    const places = pressed.current;
    pressed.current = undefined;
    if (places === undefined) return;
    const [same, other] = places === -1 ? [up, down] : [down, up];
    (same.current?.disabled ? other : same).current?.focus();
  }, [position]);

  const press = (places: 1 | -1) => {
    pressed.current = places;
    onMove(places);
  };
  return (
    <span className="flex">
      <Button ref={up} variant="ghost" size="icon" disabled={disabled || isFirst} aria-label={`Subir ${title}`} onClick={() => press(-1)}>
        <ChevronUp aria-hidden />
      </Button>
      <Button ref={down} variant="ghost" size="icon" disabled={disabled || isLast} aria-label={`Descer ${title}`} onClick={() => press(1)}>
        <ChevronDown aria-hidden />
      </Button>
    </span>
  );
}
