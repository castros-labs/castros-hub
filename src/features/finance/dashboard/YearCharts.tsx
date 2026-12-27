import { useNavigate } from '@tanstack/react-router';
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
import { Section } from '../../../components/Section.tsx';
import { CHART_HEIGHT, chartAxis, ChartLegend, ChartTable, ChartTip, shortMonth, wholeEuros } from '../../../core/charts.tsx';
import { formatCents, formatMonth } from '../../../core/i18n/format.ts';
import { savings, savingsRatePct, type MonthFigures } from '../../../domain/finance/month.ts';
import { transactionsHref } from '../search.ts';

export type MonthPoint = { month: string; figures: MonthFigures };

const hrefOf = (month: string) => transactionsHref({ mes: month });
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
        <ChartLegend names={['Rendimentos', 'Gastos']} />
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <BarChart data={data} barGap={2} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} onClick={(state) => open(state.activeLabel)} className="cursor-pointer">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="month" tickFormatter={shortMonth} {...chartAxis} />
            <YAxis tickFormatter={wholeEuros} width={56} {...chartAxis} />
            <ReferenceLine y={0} stroke="var(--muted-foreground)" />
            <Tooltip cursor={{ fill: 'var(--accent)' }} content={AmountsTip} />
            <Bar dataKey="income" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            <Bar dataKey="expense" fill="var(--series-2)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
        <ChartTable
          hrefOf={hrefOf}
          head={['Rendimentos', 'Gastos', 'Atividades', 'Poupança']}
          rows={points.map(({ month, figures }) => [
            month,
            [figures.income, figures.expense, figures.activity, savings(figures)].map(formatCents),
          ])}
        />
      </Section>

      <Section title="Taxa de poupança" className="lg:col-span-2">
        <p className="text-muted-foreground text-xs">{period}, em % dos rendimentos</p>
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} onClick={(state) => open(state.activeLabel)} className="cursor-pointer">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="month" tickFormatter={shortMonth} {...chartAxis} />
            {/* A month with almost no income would flatten all the others. */}
            <YAxis domain={[(min: number) => Math.max(Math.min(min, 0), -100), 100]} allowDataOverflow tickFormatter={(v: number) => `${v} %`} width={56} {...chartAxis} />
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
        <ChartTable hrefOf={hrefOf} head={['Taxa de poupança']} rows={data.map(({ month, rate }) => [month, [percent(rate)]])} />
      </Section>
    </>
  );
}

type TipProps = Pick<TooltipContentProps, 'active' | 'label' | 'payload'>;

function AmountsTip({ active, label, payload }: TipProps) {
  const point = payload[0]?.payload as MonthFigures | undefined;
  if (!active || typeof label !== 'string' || !point) return null;
  return (
    <ChartTip month={label}>
      <p>Rendimentos {formatCents(point.income)}</p>
      <p>Gastos {formatCents(point.expense)}</p>
      <p>Poupança {formatCents(savings(point))}</p>
    </ChartTip>
  );
}

function RateTip({ active, label, payload }: TipProps) {
  const point = payload[0]?.payload as { rate: number | null } | undefined;
  if (!active || typeof label !== 'string' || !point) return null;
  return (
    <ChartTip month={label}>
      <p>{point.rate === null ? 'Sem rendimentos' : `Taxa de poupança ${percent(point.rate)}`}</p>
    </ChartTip>
  );
}
