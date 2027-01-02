import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import { HrefLink } from '../../../components/HrefLink.tsx';
import { Section } from '../../../components/Section.tsx';
import { InvalidNotice } from '../../../components/states.tsx';
import { Button } from '../../../components/ui/button.tsx';
import type { TechPriceObservation, TechPricing } from '../../../contracts/index.ts';
import { CHART_HEIGHT, chartAxis, ChartLegend, wholeEuros } from '../../../core/charts.tsx';
import type { Doc } from '../../../core/firebase/documents.ts';
import { formatCents, formatDate } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { numberOf } from '../../../domain/tech/workOrders.ts';
import { observations, workOrders } from '../data/tech.ts';
import { linkClass, Waiting } from '../parts.tsx';
import { orderHref } from '../search.ts';

const COST = 'Custo';

const nameOf = ({ kind, shopId }: TechPriceObservation, { referenceShops }: TechPricing) =>
  kind === 'cost' ? COST : (referenceShops.find(({ id }) => id === shopId)?.name ?? 'Outra loja');

/** What the part cost and what the shops asked, over time (RF-TECH-68). */
export function PriceHistory({ id, pricing }: { id: string; pricing: TechPricing }) {
  const { data, failed } = useLive(observations(id));
  return (
    <Section title="Evolução">
      {data === undefined ? (
        <Waiting failed={failed} />
      ) : (
        <>
          <InvalidNotice count={data.invalid} />
          {data.list.length === 0 ? <p className="text-muted-foreground text-sm">Ainda sem histórico.</p> : <History list={data.list} pricing={pricing} />}
        </>
      )}
    </Section>
  );
}

type Point = { at: number; day: string } & Record<string, number | string>;

function History({ list, pricing }: { list: readonly Doc<TechPriceObservation>[]; pricing: TechPricing }) {
  const orders = useLive(workOrders).data;
  /** One place for each colour: a shop keeps its own while it is there. */
  const [chosen, setChosen] = useState<readonly (string | undefined)[]>();
  const shops = [...new Set(list.flatMap(({ value }) => (value.kind === 'cost' ? [] : [nameOf(value, pricing)])))].sort((a, b) => a.localeCompare(b, 'pt'));
  const places = chosen ?? [shops[0], shops[1]];
  const isFull = !places.includes(undefined);
  const series = [COST, ...places];
  const byDay = new Map<string, Point>();
  for (const { value } of list) {
    const day = value.observedOn;
    const point = byDay.get(day) ?? { at: Date.parse(`${day}T00:00:00Z`), day };
    // Two costs on the same day: the last one.
    byDay.set(day, { ...point, [nameOf(value, pricing)]: value.priceCents });
  }
  const points = [...byDay.values()];
  const toggle = (name: string) => {
    const place = places.includes(name) ? places.indexOf(name) : places.indexOf(undefined);
    setChosen(places.map((now, i) => (i !== place ? now : now === name ? undefined : name)));
  };
  return (
    <>
      {points.length < 2 ? (
        <p className="text-muted-foreground text-sm">O gráfico aparece com preços de dois dias diferentes.</p>
      ) : (
        <>
          {shops.length > 2 && (
            <div role="group" aria-label="Lojas no gráfico" className="flex flex-wrap items-center gap-1">
              {shops.map((name) => {
                const isPicked = places.includes(name);
                return (
                  <Button key={name} size="sm" variant={isPicked ? 'default' : 'outline'} aria-pressed={isPicked} disabled={isFull && !isPicked} onClick={() => toggle(name)}>
                    {name}
                  </Button>
                );
              })}
              <span className="text-muted-foreground text-xs">Até 2 de cada vez</span>
            </div>
          )}
          <p className="text-muted-foreground text-xs">
            {formatDate(points[0]?.day ?? '')} a {formatDate(points.at(-1)?.day ?? '')}, em euros. As lojas incluem a mão de obra; o custo é só da peça.
          </p>
          <ChartLegend names={series} />
          <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
            <LineChart data={points} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="at" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={shortDay} minTickGap={32} {...chartAxis} />
              <YAxis tickFormatter={wholeEuros} width={48} {...chartAxis} />
              <Tooltip cursor={{ stroke: 'var(--border)' }} content={Tip} />
              {series.map(
                (name, i) =>
                  name !== undefined && (
                    <Line
                      key={name}
                      dataKey={(point: Point) => point[name]}
                      name={name}
                      // A price stays until another one is seen.
                      type="stepAfter"
                      connectNulls
                      stroke={`var(--series-${i + 1})`}
                      strokeWidth={2}
                      dot={{ r: 4, fill: `var(--series-${i + 1})`, stroke: 'var(--card)', strokeWidth: 2 }}
                      activeDot={{ r: 6 }}
                      isAnimationActive={false}
                    />
                  ),
              )}
            </LineChart>
          </ResponsiveContainer>
        </>
      )}
      <details className="text-sm" open={points.length < 2 || undefined}>
        <summary className="text-muted-foreground focus-visible:ring-ring/50 w-fit cursor-pointer rounded-sm text-xs outline-none focus-visible:ring-[3px]">Ver em tabela</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left">
            <thead className="text-muted-foreground text-xs">
              <tr>
                {['Data', 'O quê', 'Preço', 'Reparação'].map((title) => (
                  <th key={title} scope="col" className="py-1 pr-4 font-medium last:pr-0">
                    {title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {[...list].reverse().map(({ id, value }) => {
                const order = orders?.find(value.woId);
                return (
                  <tr key={id}>
                    <th scope="row" className="py-1 pr-4 font-normal whitespace-nowrap tabular-nums">
                      {formatDate(value.observedOn)}
                    </th>
                    <td className="py-1 pr-4">{nameOf(value, pricing)}</td>
                    <td className="py-1 pr-4 whitespace-nowrap tabular-nums">{formatCents(value.priceCents)}</td>
                    <td className="py-1 whitespace-nowrap">
                      {order && value.woId !== undefined ? (
                        <HrefLink href={orderHref(value.woId)} className={linkClass}>
                          {numberOf(order)}
                        </HrefLink>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

const shortDay = (at: number) => formatDate(new Date(at).toISOString().slice(0, 10)).slice(0, 5);

function Tip({ active, payload }: Pick<TooltipContentProps, 'active' | 'payload'>) {
  const point = active ? (payload[0]?.payload as Point | undefined) : undefined;
  if (!point) return null;
  return (
    <div className="bg-popover text-popover-foreground rounded-md border px-3 py-2 text-xs shadow-md">
      <p className="font-medium">{formatDate(point.day)}</p>
      {payload.map(({ name, value }) => typeof value === 'number' && <p key={String(name)}>{`${String(name)} ${formatCents(value)}`}</p>)}
    </div>
  );
}
