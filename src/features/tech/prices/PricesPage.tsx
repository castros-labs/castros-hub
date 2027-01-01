import { createLazyRoute } from '@tanstack/react-router';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { showNotice } from '../../../components/notice.tsx';
import { Empty, InvalidNotice } from '../../../components/states.tsx';
import { Button } from '../../../components/ui/button.tsx';
import { DeviceCategorySchema, TechPartTypeSchema, type TechPriceBookEntry } from '../../../contracts/index.ts';
import { arrival, useLive } from '../../../core/live.ts';
import { useOnline } from '../../../core/online.ts';
import { useToday } from '../../../core/today.ts';
import { stable } from '../../../domain/shared/stable.ts';
import { counted } from '../../../domain/shared/text.ts';
import { matchesEntry, passesFilter, PRICE_FILTERS } from '../../../domain/tech/priceBook.ts';
import { activeShops, DEFAULT_PRICING } from '../../../domain/tech/pricing.ts';
import { savePrices, type PriceChanges } from '../data/priceWrites.ts';
import { priceBook, settings } from '../data/tech.ts';
import { useMore, useSearchText } from '../hooks.ts';
import { More, searchClass, selectClass, Waiting } from '../parts.tsx';
import type { PricesSearch } from '../search.ts';
import { errorText } from '../status/errors.ts';
import { CATEGORY_LABELS, PART_LABELS, PRICE_FILTER_LABELS } from '../texts.tsx';
import { exportCsv } from './csv.ts';
import { changesOf, editOf, errorsOf, withShop, type PriceEdit } from './edit.ts';
import { DropDialog, LeaveGuard } from './LeaveGuard.tsx';
import { columnsOf, PriceEditRow, PriceHead, PriceRow } from './PriceRow.tsx';

export const Route = createLazyRoute('/tech/precos')({ component: PricesPage });

/** Parts saved at the same time. */
const AT_ONCE = 10;

/** Every part already quoted (RF-TECH-68). The filters are in the address; the text of the search is not. */
function PricesPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = useToday();
  const online = useOnline();
  const [text, setText] = useSearchText();
  const { limit, more } = useMore();
  const { data, failed } = useLive(priceBook);
  const chosen = useLive(settings);
  const pricing = chosen.data?.pricing ?? DEFAULT_PRICING;
  /** What was typed, by part. Undefined: nothing can be typed. */
  const [edits, setEdits] = useState<Readonly<Record<string, PriceEdit>>>();
  const [failures, setFailures] = useState<Readonly<Record<string, string>>>({});
  const [isBusy, setBusy] = useState(false);
  const [isDropping, setDropping] = useState(false);

  // The button that was pressed goes away: the focus goes to what took its place.
  const start = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLElement>(null);
  const isEditing = edits !== undefined;
  const wasEditing = useRef(isEditing);
  useEffect(() => {
    if (wasEditing.current === isEditing) return;
    wasEditing.current = isEditing;
    (isEditing ? bar : start).current?.focus({ preventScroll: true });
  }, [isEditing]);

  const { ver, tipo, categoria } = search;
  const all = data?.list ?? [];
  const found = all.filter(
    ({ value }) =>
      (!ver || passesFilter(value, ver, today, pricing)) &&
      (!tipo || value.partType === tipo) &&
      (!categoria || value.deviceCategory === categoria) &&
      matchesEntry(value, text),
  );
  const shops = activeShops(pricing);
  const change = (next: PricesSearch) => void navigate({ search: { ...search, ...next }, replace: true });

  const changed = Object.entries(edits ?? {}).flatMap(([id, edit]) => {
    const changes = changesOf(edit, today);
    return changes ? [{ id, edit, changes }] : [];
  });
  const isWrong = changed.some(({ edit }) => Object.keys(errorsOf(edit)).length > 0);
  const hidden = changed.filter(({ id }) => !found.some((entry) => entry.id === id)).length;

  const set = (id: string, edit: PriceEdit | undefined) => {
    setEdits((now) => {
      if (!now) return now;
      const { [id]: _, ...others } = now;
      return edit ? { ...others, [id]: edit } : others;
    });
    setFailures(({ [id]: _, ...others }) => others);
  };
  const stop = () => {
    setEdits(undefined);
    setFailures({});
  };

  const save = async () => {
    if (isBusy || isWrong || !online) return;
    setBusy(true);
    setFailures({});
    const saved = new Map<string, TechPriceBookEntry>();
    const wrong: Record<string, string> = {};
    const one = async ({ id, edit, changes }: { id: string; edit: PriceEdit; changes: PriceChanges }) => {
      try {
        saved.set(id, await savePrices(id, edit.shown, changes));
      } catch (error) {
        wrong[id] = errorText(error);
      }
    };
    for (let i = 0; i < changed.length; i += AT_ONCE) await Promise.all(changed.slice(i, i + AT_ONCE).map(one));
    await arrival(priceBook, (docs) => [...saved].every(([id, value]) => stable(docs.find(id)) === stable(value)));
    setBusy(false);
    const left = Object.keys(wrong).length;
    if (saved.size > 0 || left > 0) {
      showNotice([counted(saved.size, 'peça guardada', 'peças guardadas'), left > 0 && counted(left, 'não foi guardada', 'não foram guardadas')].filter(Boolean).join(', '));
    }
    if (left === 0) return stop();
    setEdits((now) => now && Object.fromEntries(Object.entries(now).filter(([id]) => id in wrong)));
    setFailures(wrong);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Preços de referência</h1>
        <p className="text-muted-foreground text-sm">Cada orçamento enviado junta aqui as suas peças. Só para si.</p>
      </div>
      <div role="search" className="flex flex-wrap items-center gap-2">
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} aria-label="Pesquisar por modelo ou peça" placeholder="Modelo ou peça" autoComplete="off" className={searchClass} />
        <select aria-label="Tipo de peça" value={tipo ?? ''} onChange={(e) => change({ tipo: TechPartTypeSchema.options.find((id) => id === e.target.value) })} className={selectClass}>
          <option value="">Tipo: todos</option>
          {TechPartTypeSchema.options.map((id) => (
            <option key={id} value={id}>
              {PART_LABELS[id]}
            </option>
          ))}
        </select>
        <select aria-label="Categoria" value={categoria ?? ''} onChange={(e) => change({ categoria: DeviceCategorySchema.options.find((id) => id === e.target.value) })} className={selectClass}>
          <option value="">Categoria: todas</option>
          {DeviceCategorySchema.options.map((id) => (
            <option key={id} value={id}>
              {CATEGORY_LABELS[id]}
            </option>
          ))}
        </select>
        <div role="group" aria-label="Mostrar" className="flex flex-wrap gap-1">
          {[undefined, ...PRICE_FILTERS].map((id) => (
            <Button key={id ?? ''} size="sm" variant={ver === id ? 'default' : 'outline'} aria-pressed={ver === id} onClick={() => change({ ver: id })}>
              {id ? PRICE_FILTER_LABELS[id] : 'Todas'}
            </Button>
          ))}
        </div>
      </div>

      {data === undefined || chosen.data === undefined ? (
        <Waiting failed={failed || chosen.failed} />
      ) : (
        <>
          <InvalidNotice count={data.invalid} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="text-muted-foreground text-sm">
              {counted(found.length, 'peça', 'peças')}
            </p>
            <div className="flex flex-wrap gap-2">
              {!edits && (
                <Button ref={start} variant="outline" size="sm" disabled={!online || found.length === 0 || shops.length === 0} onClick={() => setEdits({})}>
                  Atualizar preços
                </Button>
              )}
              <Button variant="outline" size="sm" disabled={found.length === 0} onClick={() => exportCsv(found, pricing, today)}>
                Exportar CSV
              </Button>
            </div>
          </div>
          {edits && (
            <section ref={bar} tabIndex={-1} aria-label="Atualizar preços" className="bg-card focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] sticky top-16 z-30 flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm shadow-sm">
              <p role="status" className="min-w-0">
                {!online
                  ? 'Sem ligação. O Hub só guarda com ligação.'
                  : changed.length === 0
                    ? 'Escreva os preços do serviço completo nas lojas.'
                    : [
                        counted(changed.length, 'peça por guardar', 'peças por guardar'),
                        isWrong && 'há um valor inválido',
                        hidden > 0 && `${hidden} fora desta lista`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={!online || isBusy || isWrong || changed.length === 0} onClick={() => void save()}>
                  {isBusy ? 'A guardar…' : 'Guardar'}
                </Button>
                <Button variant="ghost" size="sm" disabled={isBusy} onClick={() => (changed.length > 0 ? setDropping(true) : stop())}>
                  {changed.length > 0 ? 'Cancelar' : 'Terminar'}
                </Button>
              </div>
            </section>
          )}
          {found.length === 0 ? (
            <Empty>{all.length === 0 ? 'Ainda não há preços. Cada orçamento enviado junta aqui as suas peças.' : 'Nenhuma peça encontrada.'}</Empty>
          ) : (
            <div className="bg-card overflow-x-auto rounded-lg border" style={columnsOf(shops.length) as CSSProperties}>
              <PriceHead shops={shops} />
              <ul className="divide-y">
                {found.slice(0, limit).map(({ id, value }) => (
                  <li key={id}>
                    {edits ? (
                      <PriceEditRow
                        id={id}
                        entry={value}
                        pricing={pricing}
                        today={today}
                        edit={edits[id] ?? editOf(value)}
                        isBusy={isBusy}
                        failure={failures[id]}
                        onChange={(shop, typed) => set(id, withShop(edits[id] ?? editOf(value), shop, typed))}
                        onDrop={() => set(id, undefined)}
                      />
                    ) : (
                      <PriceRow id={id} entry={value} pricing={pricing} today={today} />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {found.length > limit && <More left={found.length - limit} onMore={more} />}
        </>
      )}
      <LeaveGuard isDirty={changed.length > 0} />
      <DropDialog open={isDropping} onClose={() => setDropping(false)} onDrop={stop} />
    </div>
  );
}
