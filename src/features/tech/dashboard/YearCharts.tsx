import { useNavigate } from '@tanstack/react-router';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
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
import { counted } from '../../../domain/shared/text.ts';
import { dashboardHref } from '../search.ts';

export type MonthPoint = { month: string; revenue: number; costs: number; profit: number; delivered: number };

const hrefOf = (month: string) => dashboardHref({ em: month });

/** 12 months. Every chart has its numbers in a table, where each month opens its own dashboard. */
export function YearCharts({ points }: { points: readonly MonthPoint[] }) {
  const navigate = useNavigate();
  const data = [...points];
  const period = `${formatMonth(points[0]?.month ?? '')} a ${formatMonth(points.at(-1)?.month ?? '')}`;
  const open = (month: unknown) => {
    if (typeof month === 'string') void navigate({ to: '/tech/painel', search: { em: month } });
  };
  return (
    <>
      <Section title="Faturação, custos e lucro" className="lg:col-span-2">
        <p className="text-muted-foreground text-xs">{period}, em euros</p>
        <ChartLegend names={['Faturação', 'Custos', 'Lucro']} />
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <ComposedChart data={data} barGap={2} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} onClick={(state) => open(state.activeLabel)} className="cursor-pointer">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="month" tickFormatter={shortMonth} {...chartAxis} />
            <YAxis tickFormatter={wholeEuros} width={56} {...chartAxis} />
            <ReferenceLine y={0} stroke="var(--muted-foreground)" />
            <Tooltip cursor={{ fill: 'var(--accent)' }} content={MoneyTip} />
            <Bar dataKey="revenue" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} />
            <Bar dataKey="costs" fill="var(--series-2)" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} />
            <Line
              dataKey="profit"
              stroke="var(--series-3)"
              strokeWidth={2}
              dot={{ r: 4, fill: 'var(--series-3)', stroke: 'var(--card)', strokeWidth: 2 }}
              activeDot={{ r: 6 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
        <ChartTable
          hrefOf={hrefOf}
          head={['Faturação', 'Custos', 'Lucro']}
          rows={points.map(({ month, revenue, costs, profit }) => [month, [revenue, costs, profit].map(formatCents)])}
        />
      </Section>
      <Section title="Reparações entregues" className="lg:col-span-2">
        <p className="text-muted-foreground text-xs">{period}</p>
        <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
          <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} onClick={(state) => open(state.activeLabel)} className="cursor-pointer">
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="month" tickFormatter={shortMonth} {...chartAxis} />
            <YAxis allowDecimals={false} width={32} {...chartAxis} />
            <Tooltip cursor={{ fill: 'var(--accent)' }} content={DeliveredTip} />
            <Bar dataKey="delivered" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
        <ChartTable hrefOf={hrefOf} head={['Entregues']} rows={points.map(({ month, delivered }) => [month, [String(delivered)]])} />
      </Section>
    </>
  );
}

type TipProps = Pick<TooltipContentProps, 'active' | 'label' | 'payload'>;

const pointOf = ({ active, label, payload }: TipProps) =>
  active && typeof label === 'string' ? (payload[0]?.payload as MonthPoint | undefined) : undefined;

function MoneyTip(props: TipProps) {
  const point = pointOf(props);
  return point ? (
    <ChartTip month={point.month}>
      <p>Faturação {formatCents(point.revenue)}</p>
      <p>Custos {formatCents(point.costs)}</p>
      <p>Lucro {formatCents(point.profit)}</p>
    </ChartTip>
  ) : null;
}

function DeliveredTip(props: TipProps) {
  const point = pointOf(props);
  return point ? (
    <ChartTip month={point.month}>
      <p>{counted(point.delivered, 'entregue', 'entregues')}</p>
    </ChartTip>
  ) : null;
}
