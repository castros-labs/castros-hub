import { createLazyRoute } from '@tanstack/react-router';
import { Columns3, Plus, Table2, X } from 'lucide-react';
import { useState } from 'react';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Empty, InvalidNotice } from '../../../components/states.tsx';
import { Button, buttonClass } from '../../../components/ui/button.tsx';
import type { TechWorkOrder, TechWorkOrderStatus } from '../../../contracts/index.ts';
import { formatCents } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useMedia } from '../../../core/media.ts';
import { useToday } from '../../../core/today.ts';
import { sum } from '../../../domain/shared/money.ts';
import { counted } from '../../../domain/shared/text.ts';
import { BENCH_FILTERS, hasFilter } from '../../../domain/tech/alerts.ts';
import { isListed, type List } from '../../../domain/tech/kpis.ts';
import { paymentSummary, receivable } from '../../../domain/tech/payments.ts';
import { BENCH_ORDER, COLUMN_ORDER, isOpen, matchesOrder, STATUSES, type Order } from '../../../domain/tech/workOrders.ts';
import { clients, workOrders } from '../data/tech.ts';
import { useAlertDays, useMore, useSearchText } from '../hooks.ts';
import { More, searchClass, selectClass, Waiting } from '../parts.tsx';
import { intakeHref, type BenchSearch } from '../search.ts';
import { useStatusFlow } from '../status/useStatusFlow.tsx';
import { CATEGORY_LABELS, DELETED_CLIENT, FILTER_LABELS, PAYMENT_LABELS, periodName, STATUS_LABELS } from '../texts.tsx';
import { ByState, Columns, Table, type Group } from './views.tsx';

export const Route = createLazyRoute('/tech/')({ component: BenchPage });

const VIEW_KEY = 'castros.tech.bench';

const TABS = [
  [undefined, 'Em curso'],
  ['entregues', 'Entregues'],
  ['concluidas', 'Concluídas'],
] as const;

const LIST_LABELS: Record<List, string> = {
  delivered: 'Entregues',
  quoted: 'Orçamentos enviados',
  accepted: 'Orçamentos aprovados',
  declined: 'Orçamentos sem aprovação',
  waiting: 'Orçamentos à espera de resposta',
  competitive: 'Orçamentos com preço competitivo',
  close: 'Orçamentos perto do preço da concorrência',
  aboveCompetitor: 'Orçamentos acima da concorrência',
  incomplete: 'Orçamentos sem referência completa',
};

const entries = <K extends string>(labels: Record<K, string>) => Object.entries(labels) as [K, string][];

/** The states that the page shows. A filter or a search looks everywhere, also in what is finished. */
function statesOf({ ver, estado }: BenchSearch, isEverywhere: boolean, order: readonly TechWorkOrderStatus[]): readonly TechWorkOrderStatus[] {
  if (estado) return [estado];
  if (isEverywhere) return [...order, 'delivered', 'closed'];
  return ver === 'entregues' ? ['delivered'] : ver === 'concluidas' ? ['closed'] : order;
}

/** The list comes with the newest first; on the bench, the ones that wait for longer are on top. Only what is finished can be long. */
function groupsOf(found: readonly Order[], states: readonly TechWorkOrderStatus[], limit: number, withEmpty: boolean): Group[] {
  const groups: Group[] = [];
  let left = limit;
  for (const status of states) {
    const all = found.filter(({ value }) => value.status === status);
    const orders = isOpen(status) ? all.reverse() : all.slice(0, left);
    if (!isOpen(status)) left -= orders.length;
    if (orders.length > 0 || withEmpty) groups.push({ status, orders });
  }
  return groups;
}

/** "Bancada" (RF-TECH-11): the work orders by state, the ones that wait for longer first. */
function BenchPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = useToday();
  const days = useAlertDays();
  const isWide = useMedia('(min-width: 64rem)');
  const [text, setText] = useSearchText();
  const [view, setView] = useState(() => (localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'columns'));
  const { limit, more } = useMore();
  const { data, failed } = useLive(workOrders);
  const { data: people } = useLive(clients);
  const { flow, dialog } = useStatusFlow();

  const { ver, estado, categoria, cliente, pagamento, aviso, lista, em } = search;
  const clientOf = (order: TechWorkOrder) => people?.find(order.clientId)?.name ?? order.clientSnapshot.name;
  const change = (next: Partial<BenchSearch>) => void navigate({ search: { ...search, ...next }, replace: true });

  const isEverywhere = Boolean(estado ?? cliente ?? pagamento ?? aviso ?? lista) || text.trim() !== '';
  const isColumns = isWide && view === 'columns' && !ver && !lista;
  const states = statesOf(search, isEverywhere, isColumns ? COLUMN_ORDER : BENCH_ORDER);
  const found = (data?.list ?? []).filter(
    ({ value }) =>
      states.includes(value.status) &&
      (!categoria || value.deviceSnapshot.category === categoria) &&
      (!cliente || value.clientId === cliente) &&
      (!pagamento || paymentSummary(value).status === pagamento) &&
      (!aviso || hasFilter(aviso, value, today, days)) &&
      (!lista || !em || isListed(lista, value, { of: em })) &&
      matchesOrder(value, text, people?.find(value.clientId)?.name),
  );
  // An empty column still says that nothing is there.
  const groups = groupsOf(found, states, limit, isColumns && !isEverywhere);
  const shown = sum(groups.map(({ orders }) => orders.length));
  const props = { groups, clientOf, today, days, flow };

  const chips: { label: string; without: Partial<BenchSearch> }[] = [];
  if (lista && em) chips.push({ label: `${LIST_LABELS[lista]} · ${periodName(em)}`, without: { lista: undefined, em: undefined } });
  if (cliente) chips.push({ label: people?.find(cliente)?.name ?? DELETED_CLIENT, without: { cliente: undefined } });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Bancada</h1>
        <div className="flex flex-wrap items-center gap-2">
          {isWide && !ver && !lista && (
            <div role="group" aria-label="Ver como" className="flex gap-1">
              {([
                ['columns', 'Colunas', Columns3],
                ['table', 'Tabela', Table2],
              ] as const).map(([id, label, Icon]) => (
                <Button
                  key={id}
                  size="sm"
                  variant={view === id ? 'default' : 'outline'}
                  aria-pressed={view === id}
                  onClick={() => {
                    localStorage.setItem(VIEW_KEY, id);
                    setView(id);
                  }}
                >
                  <Icon aria-hidden />
                  {label}
                </Button>
              ))}
            </div>
          )}
          <HrefLink href={intakeHref()} className={buttonClass()} title="Tecla W">
            <Plus aria-hidden />
            Nova reparação
          </HrefLink>
        </div>
      </div>

      <div role="search" className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Pesquisar por número, cliente ou equipamento"
          placeholder="Número, cliente ou equipamento"
          title="Tecla /"
          autoComplete="off"
          className={searchClass}
        />
        <Filter label="Estado" all="Todos os estados" value={estado} options={STATUSES.map((id) => [id, STATUS_LABELS[id]])} onChange={(id) => change({ estado: id, ver: undefined })} />
        <Filter label="Categoria" all="Todas as categorias" value={categoria} options={entries(CATEGORY_LABELS)} onChange={(id) => change({ categoria: id })} />
        <Filter label="Pagamento" all="Qualquer pagamento" value={pagamento} options={entries(PAYMENT_LABELS)} onChange={(id) => change({ pagamento: id })} />
        <Filter label="Aviso" all="Todas, com ou sem aviso" value={aviso} options={BENCH_FILTERS.map((id) => [id, FILTER_LABELS[id]])} onChange={(id) => change({ aviso: id })} />
      </div>

      {chips.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {chips.map(({ label, without }) => (
            <li key={label}>
              <Button variant="outline" size="sm" className="h-auto min-h-8 whitespace-normal" onClick={() => change(without)}>
                {label}
                <X aria-hidden />
                <span className="sr-only">Tirar este filtro</span>
              </Button>
            </li>
          ))}
        </ul>
      )}

      {!isEverywhere && (
        <div role="group" aria-label="Mostrar" className="flex flex-wrap gap-1">
          {TABS.map(([id, label]) => (
            <Button key={label} size="sm" variant={ver === id ? 'default' : 'outline'} aria-pressed={ver === id} onClick={() => change({ ver: id })}>
              {label}
            </Button>
          ))}
        </div>
      )}

      {data === undefined ? (
        <Waiting failed={failed} />
      ) : (
        <>
          <InvalidNotice count={data.invalid} />
          <p role="status" className="text-muted-foreground text-sm">
            {counted(found.length, 'reparação', 'reparações')}
            {aviso === 'receivable' && ` · falta receber ${formatCents(sum(found.map(({ value }) => receivable(value) ?? 0)))}`}
          </p>
          {data.list.length === 0 ? (
            <Empty>Ainda não há reparações.</Empty>
          ) : groups.length === 0 ? (
            <Empty>Nenhuma reparação encontrada.</Empty>
          ) : isColumns ? (
            <Columns {...props} />
          ) : isWide ? (
            <Table {...props} />
          ) : (
            <ByState {...props} />
          )}
          {shown < found.length && <More left={found.length - shown} onMore={more} />}
        </>
      )}
      {dialog}
    </div>
  );
}

function Filter<T extends string>({
  label,
  all,
  value,
  options,
  onChange,
}: {
  label: string;
  all: string;
  value: T | undefined;
  options: readonly (readonly [T, string])[];
  onChange: (value: T | undefined) => void;
}) {
  return (
    <select aria-label={label} value={value ?? ''} onChange={(e) => onChange(options.find(([id]) => id === e.target.value)?.[0])} className={selectClass}>
      <option value="">{all}</option>
      {options.map(([id, text]) => (
        <option key={id} value={id}>
          {text}
        </option>
      ))}
    </select>
  );
}
