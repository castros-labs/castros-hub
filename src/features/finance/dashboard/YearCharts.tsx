import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Section } from '../../../components/Section.tsx';
import { formatCents, formatMonth, monthName } from '../../../core/i18n/format.ts';
import { savings, savingsRatePct, type MonthFigures } from '../../../domain/finance/month.ts';
import { groupThousands } from '../../../domain/shared/money.ts';
import { transactionsHref } from '../search.ts';

export type MonthPoint = { month: string; figures: MonthFigures };

const HEIGHT = 240;
const axis = { tickLine: false, axisLine: false, tick: { fill: 'var(--muted-foreground)', fontSize: 12 } } as const;
const shortMonth = (month: string) => monthName(month).slice(0, 3);
const euros = (cents: number) => `${cents < 0 ? '-' : ''}${groupThousands(Math.round(Math.abs(cents) / 100), '\u202F')}`;
const percent = (rate: number | null) => (rate === null ? '—' : `${rate} %`);

/** The last 12 months. Every chart has its numbers in a table, where each month opens its transactions. */
export function YearCharts({ points }: { points: readonly MonthPoint[] }) {
  const navigate = useNavigate();
  const data = points.map(({ month, figures }) => ({ month, ...figures, rate: savingsRatePct(figures) }));
  const period = `${formatMonth(points[0]?.month ?? '')} a ${formatMonth(points.at(-1)?.month ?? '')}`;
  const open = (month: unknown) => {
    if (typeof month === 'string') void navigate({ to: '/finance/movimentos', search: { mes: month } });
  };

  return (
    <>
      <Section title="Rendimentos e gastos" className="lg:col-span-2">
        <p className="text-muted-foreground text-xs">{period}, em euros</p>
        <Legend />
        <ResponsiveContainer width="100%" height={HEIGHT}>
          <BarChart data={data} barGap={2} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} onClick={(state) => open(state.activeLabel)} className="cursor-pointer">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="month" tickFormatter={shortMonth} {...axis} />
            <YAxis tickFormatter={euros} width={56} {...axis} />
            <ReferenceLine y={0} stroke="var(--muted-foreground)" />
            <Tooltip cursor={{ fill: 'var(--accent)' }} content={AmountsTip} />
            <Bar dataKey="income" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            <Bar dataKey="expense" fill="var(--series-2)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
        <DataTable
          head={['Rendimentos', 'Gastos', 'Atividades', 'Poupança']}
          rows={points.map(({ month, figures }) => [
            month,
            [figures.income, figures.expense, figures.activity, savings(figures)].map(formatCents),
          ])}
        />
      </Section>

      <Section title="Taxa de poupança" className="lg:col-span-2">
        <p className="text-muted-foreground text-xs">{period}, em % dos rendimentos</p>
        <ResponsiveContainer width="100%" height={HEIGHT}>
          <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} onClick={(state) => open(state.activeLabel)} className="cursor-pointer">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="month" tickFormatter={shortMonth} {...axis} />
            {/* A month with almost no income would flatten all the others. */}
            <YAxis domain={[(min: number) => Math.max(Math.min(min, 0), -100), 100]} allowDataOverflow tickFormatter={(v: number) => `${v} %`} width={56} {...axis} />
            <ReferenceLine y={0} stroke="var(--muted-foreground)" />
            <Tooltip cursor={{ stroke: 'var(--muted-foreground)' }} content={RateTip} />
            <Line
              dataKey="rate"
              stroke="var(--series-1)"
              strokeWidth={2}
              dot={{ r: 4, fill: 'var(--series-1)', stroke: 'var(--card)', strokeWidth: 2 }}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
        <DataTable head={['Taxa de poupança']} rows={data.map(({ month, rate }) => [month, [percent(rate)]])} />
      </Section>
    </>
  );
}

function Legend() {
  return (
    <ul className="flex gap-4 text-xs">
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="bg-series-1 size-2.5 rounded-sm" />
        Rendimentos
      </li>
      <li className="flex items-center gap-1.5">
        <span aria-hidden className="bg-series-2 size-2.5 rounded-sm" />
        Gastos
      </li>
    </ul>
  );
}

type TipProps = Pick<TooltipContentProps, 'active' | 'label' | 'payload'>;

function Tip({ month, children }: { month: string; children: ReactNode }) {
  return (
    <div className="bg-popover text-popover-foreground rounded-md border px-3 py-2 text-xs shadow-md">
      <p className="font-medium">{formatMonth(month)}</p>
      {children}
    </div>
  );
}

function AmountsTip({ active, label, payload }: TipProps) {
  const point = payload[0]?.payload as MonthFigures | undefined;
  if (!active || typeof label !== 'string' || !point) return null;
  return (
    <Tip month={label}>
      <p>Rendimentos {formatCents(point.income)}</p>
      <p>Gastos {formatCents(point.expense)}</p>
      <p>Poupança {formatCents(savings(point))}</p>
    </Tip>
  );
}

function RateTip({ active, label, payload }: TipProps) {
  const point = payload[0]?.payload as { rate: number | null } | undefined;
  if (!active || typeof label !== 'string' || !point) return null;
  return (
    <Tip month={label}>
      <p>{point.rate === null ? 'Sem rendimentos' : `Taxa de poupança ${percent(point.rate)}`}</p>
    </Tip>
  );
}

function DataTable({ head, rows }: { head: string[]; rows: [month: string, values: string[]][] }) {
  return (
    <details className="text-sm">
      <summary className="text-muted-foreground focus-visible:ring-ring/50 w-fit cursor-pointer rounded-sm text-xs outline-none focus-visible:ring-[3px]">
        Ver em tabela
      </summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-right tabular-nums">
          <thead className="text-muted-foreground text-xs">
            <tr>
              <th scope="col" className="py-1 pr-4 text-left font-medium">
                Mês
              </th>
              {head.map((name) => (
                <th key={name} scope="col" className="py-1 pl-4 font-medium">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(([month, values]) => (
              <tr key={month}>
                <th scope="row" className="py-1 pr-4 text-left font-normal whitespace-nowrap">
                  <HrefLink href={transactionsHref({ mes: month })} className="underline-offset-4 hover:underline">
                    {formatMonth(month)}
                  </HrefLink>
                </th>
                {values.map((value, i) => (
                  <td key={head[i]} className="py-1 pl-4 whitespace-nowrap">
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
