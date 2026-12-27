import { createLazyRoute, Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Button, buttonClass } from '../../../components/ui/button.tsx';
import type { FinanceTransaction } from '../../../contracts/index.ts';
import { formatCents, formatDate, formatDay, formatMonth } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { useToday } from '../../../core/today.ts';
import { FLOWS, matches, totalOf, UNCATEGORIZED, type TransactionFilter } from '../../../domain/finance/transactions.ts';
import { billsOf } from '../../../domain/finance/statements.ts';
import { monthOf } from '../../../domain/shared/dates.ts';
import {
  categoryKey,
  categoryTransactions,
  monthTransactions,
  pendingTransactions,
  recurringTransactions,
  statementTransactions,
  thirdPartyTransactions,
} from '../data/finance.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import { MonthPicker } from '../../../core/MonthPicker.tsx';
import { transactionsHref, type TransactionsSearch } from '../search.ts';
import { billText, counted, FLOW_LABELS, InvalidNotice, thirdPartyBalance, UNCATEGORIZED_LABEL } from '../texts.tsx';
import { BulkChange } from './BulkChange.tsx';
import { exportCsv } from './csv.ts';
import { TransactionDetail } from './TransactionDetail.tsx';
import { useNames, type LedgerNames } from './names.ts';
import { SelectableRow, TransactionRow } from './TransactionRow.tsx';

export const Route = createLazyRoute('/finance/movimentos')({ component: TransactionsPage });

type List = 'month' | 'category' | 'statement' | 'recurring' | 'person' | 'pending';

function listOf(search: TransactionsSearch): List {
  if (search.extrato) return 'statement';
  if (search.recorrente) return 'recurring';
  if (search.pessoa) return 'person';
  if (search.estado) return 'pending';
  return search.de && search.categoria !== undefined ? 'category' : 'month';
}

/** The documents behind an address: a month, or one of the other lists. */
function storeOf(list: List, search: TransactionsSearch, month: string) {
  switch (list) {
    case 'statement':
      return statementTransactions(search.extrato ?? '');
    case 'recurring':
      return recurringTransactions(search.recorrente ?? '');
    case 'person':
      return thirdPartyTransactions(search.pessoa ?? '');
    case 'pending':
      return pendingTransactions;
    case 'category':
      return categoryTransactions(categoryKey(search.de ?? month, month, search.categoria ?? UNCATEGORIZED));
    case 'month':
      return monthTransactions(month);
  }
}

/** Transactions of a month, or of another list (RF-FIN-41). The filters are in the address; the text of the search is not. */
function TransactionsPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = useToday();
  const current = monthOf(today);
  const month = search.mes ?? current;
  const list = listOf(search);
  const [text, setText] = useState('');
  const names = useNames();
  /** Undefined: nothing is being chosen, and a row opens its detail. */
  const [selection, setSelection] = useState<ReadonlySet<string>>();
  const [isChanging, setChanging] = useState(false);
  const { data, failed } = useLive(storeOf(list, search, month));

  const filter: TransactionFilter = {
    text,
    flow: search.tipo,
    accountId: search.conta,
    categoryId: search.categoria,
    thirdPartyId: search.terceiro,
    hasRoundUp: search.roundup === 'sim',
  };
  // The type of a transaction comes from its category, so the filters wait for it.
  const shown = names.isReady ? data?.list.filter(({ value }) => matches(value, filter, names)) : undefined;
  const total = shown && totalOf(shown.map(({ value }) => value), filter);
  const isFiltered =
    text.trim() !== '' || Boolean(search.tipo ?? search.conta ?? search.categoria ?? search.terceiro ?? search.roundup);

  // What a filter hides is not changed without being seen.
  const selected = shown?.filter(({ id }) => selection?.has(id)) ?? [];
  const select = (ids: Iterable<string>, isSelected: boolean) =>
    setSelection((before) => {
      const next = new Set(before);
      for (const id of ids) {
        if (isSelected) next.add(id);
        else next.delete(id);
      }
      return next;
    });

  const change = (next: TransactionsSearch) => void navigate({ search: { ...search, ...next, mov: undefined }, replace: true });
  const closeDetail = () => void navigate({ search: { ...search, mov: undefined }, replace: true });
  const clear = () => {
    setText('');
    change({ tipo: undefined, conta: undefined, categoria: undefined, terceiro: undefined, roundup: undefined, de: undefined });
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Movimentos</h1>
          <Link to="/finance/movimentos/novo" title="Tecla N" className={buttonClass({ size: 'sm' })}>
            <Plus aria-hidden />
            Novo movimento
          </Link>
        </div>
        {list === 'month' ? (
          <MonthPicker month={month} current={current} onChange={(mes) => change({ mes })} />
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void navigate({ search: list === 'category' ? { mes: month } : {} })}
          >
            Ver o mês
          </Button>
        )}
      </header>

      <ListIntro list={list} search={search} month={month} names={names} today={today} />

      <Filters list={list} search={search} names={names} text={text} onText={setText} onChange={change} />

      {data && <InvalidNotice count={data.invalid} />}
      {failed && (
        <p role="alert" className="text-destructive text-sm">
          Não foi possível ler os movimentos. Verifique a ligação e volte a abrir a página.
        </p>
      )}
      {shown === undefined ? (
        !failed && <p className="text-muted-foreground text-sm">A carregar…</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="status" className="text-muted-foreground text-sm">
              {counted(shown.length, 'movimento', 'movimentos')}
              {total !== undefined && (
                <>
                  {' · '}
                  {filter.hasRoundUp ? 'Round Up' : FLOW_LABELS[filter.flow ?? 'neutral']}{' '}
                  <strong className="text-foreground font-semibold">{formatCents(total)}</strong>
                </>
              )}
            </p>
            {(shown.length > 0 || selection) && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" disabled={isChanging} aria-pressed={selection !== undefined} onClick={() => setSelection(selection ? undefined : new Set())}>
                  {selection ? 'Terminar seleção' : 'Selecionar'}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={!names.isComplete || shown.length === 0}
                  onClick={() => exportCsv(selected.length > 0 ? selected : shown, names, list === 'month' ? month : today)}
                >
                  {selected.length > 0 ? `Exportar ${selected.length} para CSV` : 'Exportar CSV'}
                </Button>
              </div>
            )}
          </div>
          {selection && (
            <BulkChange list={shown} selected={selected} names={names} onSelect={select} onClear={() => setSelection(new Set())} onBusy={setChanging} />
          )}
          {shown.length === 0 ? (
            <div className="space-y-3 rounded-lg border border-dashed p-6 text-center">
              <p className="text-muted-foreground text-sm">
                {isFiltered ? 'Nenhum movimento com estes filtros.' : list === 'month' ? 'Sem movimentos neste mês.' : 'Sem movimentos.'}
              </p>
              {isFiltered && (
                <Button variant="outline" size="sm" onClick={clear}>
                  Limpar filtros
                </Button>
              )}
            </div>
          ) : (
            <Days
              transactions={shown}
              row={({ id, value }) =>
                selection ? (
                  <SelectableRow id={id} tx={value} names={names} isSelected={selection.has(id)} disabled={isChanging} onSelect={(one, isSelected) => select([one], isSelected)} />
                ) : (
                  <TransactionRow id={id} tx={value} names={names} search={search} />
                )
              }
            />
          )}
        </>
      )}

      {search.mov && (
        <TransactionDetail
          id={search.mov}
          known={data?.find(search.mov)}
          names={names}
          onClose={closeDetail}
          onEdit={() => {
            const id = search.mov;
            if (id === undefined) return;
            // Coming back from the form shows the list, where "Desfazer" can be reached.
            closeDetail();
            void navigate({ to: '/finance/movimentos/$id/editar', params: { id } });
          }}
        />
      )}
    </div>
  );
}

/** What the list is, when it is not a month. */
function ListIntro({ list, search, month, names, today }: { list: List; search: TransactionsSearch; month: string; names: LedgerNames; today: string }) {
  const text = 'text-muted-foreground text-sm';
  switch (list) {
    case 'month':
      return null;
    case 'pending':
      return <p className={text}>À espera de confirmação. Ainda não contam nos saldos nem nos totais.</p>;
    case 'recurring':
      return <p className={text}>Todos os meses já criados deste recorrente.</p>;
    case 'category':
      return (
        <p className={text}>
          {search.categoria ? (names.category(search.categoria)?.name ?? '—') : UNCATEGORIZED_LABEL}, de {formatMonth(search.de ?? month)} a{' '}
          {formatMonth(month)}.
        </p>
      );
    case 'person': {
      const person = names.thirdParty(search.pessoa);
      return person ? (
        <p className={text}>
          Tudo com {person.name}. <strong className="text-foreground font-semibold">{thirdPartyBalance(person.balanceCents)}</strong>
          {person.openingBalanceCents !== 0 && ` · saldo inicial ${formatCents(person.openingBalanceCents)}`}
        </p>
      ) : null;
    }
    case 'statement': {
      const statement = names.statements?.find(search.extrato);
      const account = names.account(statement?.accountId);
      if (!statement || !account?.creditCard || !names.statements) return null;
      const bills = billsOf(statement.accountId, account.creditCard.paymentDay, names.statements.list, today);
      const at = bills.findIndex(({ id }) => id === search.extrato);
      const bill = bills[at];
      if (!bill) return null;
      const neighbours = [
        ['Extrato anterior', bills[at - 1]],
        ['Extrato seguinte', bills[at + 1]],
      ] as const;
      return (
        <div className="bg-card space-y-1 rounded-lg border p-4 text-sm">
          <p className="font-medium">
            Extrato {account.name} · {formatMonth(statement.accountingMonth)}
          </p>
          <p className="text-muted-foreground">
            {formatDate(statement.periodStart)} a {formatDate(statement.periodEnd)} · {billText(bill, today)}
          </p>
          <p>
            Total {formatCents(statement.totalCents)} · Pago {formatCents(statement.paidCents)} ·{' '}
            <strong className="font-semibold">Em dívida {formatCents(bill.due)}</strong>
          </p>
          {account.creditCard.openingStatementId === search.extrato && (
            <p className="text-muted-foreground">Inclui a dívida na abertura do cartão: {formatCents(-account.openingBalanceCents)}.</p>
          )}
          {bills.some(({ due }) => due > 0) && !account.archived && (
            <Link to="/finance/movimentos/novo" search={{ cartao: statement.accountId }} className={buttonClass({ variant: 'outline', size: 'sm' })}>
              Pagar cartão
            </Link>
          )}
          <nav aria-label="Outros extratos" className="flex flex-wrap gap-4 pt-1">
            {neighbours.map(
              ([label, other]) =>
                other && (
                  <HrefLink key={label} href={transactionsHref({ extrato: other.id })} className="underline underline-offset-4">
                    {label}
                  </HrefLink>
                ),
            )}
          </nav>
        </div>
      );
    }
  }
}

function Days({ transactions, row }: { transactions: readonly Doc<FinanceTransaction>[]; row: (transaction: Doc<FinanceTransaction>) => ReactNode }) {
  const days = Map.groupBy(transactions, ({ value }) => value.transactionDate);
  return (
    <div className="space-y-4">
      {[...days].map(([date, items]) => (
        <section key={date} aria-label={formatDay(date)}>
          <h2 className="text-muted-foreground mb-1 text-xs font-medium">{formatDay(date)}</h2>
          <ul className="bg-card divide-y rounded-lg border">
            {items.map((item) => (
              <li key={item.id}>{row(item)}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const control =
  'border-input bg-background focus-visible:ring-ring/50 h-10 min-w-0 rounded-md border px-3 text-sm outline-none focus-visible:ring-[3px]';

/** The month has all the filters. The other lists are already one filter, so they only have the search. */
function Filters({
  list,
  search,
  names,
  text,
  onText,
  onChange,
}: {
  list: List;
  search: TransactionsSearch;
  names: LedgerNames;
  text: string;
  onText: (text: string) => void;
  onChange: (next: TransactionsSearch) => void;
}) {
  // "" is "Por categorizar", so "no filter" needs a value of its own.
  const all = '*';
  const select = (label: string, everything: string, value: string | undefined, options: readonly (readonly [string, string])[], set: (value: string | undefined) => void) => (
    <select
      aria-label={label}
      value={value ?? all}
      onChange={(e) => set(e.target.value === all ? undefined : e.target.value)}
      className={control}
    >
      <option value={all}>
        {label}: {everything}
      </option>
      {options.map(([id, name]) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </select>
  );
  return (
    <div role="search" className="flex flex-wrap gap-2">
      <input
        type="search"
        value={text}
        onChange={(e) => onText(e.target.value)}
        aria-label="Pesquisar nesta lista"
        placeholder="Pesquisar nesta lista"
        className={`${control} w-full sm:w-64`}
      />
      {list === 'month' && (
        <>
          {select('Tipo', 'todos', search.tipo, FLOWS.map((flow) => [flow, FLOW_LABELS[flow]] as const), (tipo) =>
            onChange({ tipo: FLOWS.find((flow) => flow === tipo) }),
          )}
          {select('Conta', 'todas', search.conta, names.accountOptions, (conta) => onChange({ conta }))}
          {select('Categoria', 'todas', search.categoria, [[UNCATEGORIZED, UNCATEGORIZED_LABEL], ...names.categoryOptions], (categoria) =>
            onChange({ categoria }),
          )}
          {names.thirdPartyOptions.length > 0 &&
            select('Terceiro', 'todos', search.terceiro, names.thirdPartyOptions, (terceiro) => onChange({ terceiro }))}
          <label className={`${control} flex items-center gap-2`}>
            <input
              type="checkbox"
              checked={search.roundup === 'sim'}
              onChange={(e) => onChange({ roundup: e.target.checked ? 'sim' : undefined })}
            />
            Com Round Up
          </label>
        </>
      )}
    </div>
  );
}
