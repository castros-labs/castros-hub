// Shared by the charts of 12 months. Every chart has its numbers in a table (WCAG AA).
import type { ReactNode } from 'react';
import { HrefLink } from '../components/HrefLink.tsx';
import { groupThousands } from '../domain/shared/money.ts';
import { formatMonth, monthName } from './i18n/format.ts';

export const CHART_HEIGHT = 240;
export const chartAxis = { tickLine: false, axisLine: false, tick: { fill: 'var(--muted-foreground)', fontSize: 12 } } as const;
export const shortMonth = (month: string) => monthName(month).slice(0, 3);
/** Cents → "1 234", for an axis. */
export const wholeEuros = (cents: number) =>
  `${cents < 0 ? '-' : ''}${groupThousands(Math.round(Math.abs(cents) / 100), '\u202F')}`;

const SERIES = ['bg-series-1', 'bg-series-2', 'bg-series-3'] as const;

/** Names in the order of the series. Undefined: a colour that is free. */
export function ChartLegend({ names }: { names: readonly (string | undefined)[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {names.map(
        (name, i) =>
          name !== undefined && (
            <li key={name} className="flex items-center gap-1.5">
              <span aria-hidden className={`${SERIES[i]} size-2.5 rounded-sm`} />
              {name}
            </li>
          ),
      )}
    </ul>
  );
}

export function ChartTip({ month, children }: { month: string; children: ReactNode }) {
  return (
    <div className="bg-popover text-popover-foreground rounded-md border px-3 py-2 text-xs shadow-md">
      <p className="font-medium">{formatMonth(month)}</p>
      {children}
    </div>
  );
}

/** The numbers of a chart. Each month opens `hrefOf`. */
export function ChartTable({
  head,
  rows,
  hrefOf,
}: {
  head: readonly string[];
  rows: readonly (readonly [month: string, values: readonly string[]])[];
  hrefOf: (month: string) => string;
}) {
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
                  <HrefLink href={hrefOf(month)} className="underline-offset-4 hover:underline">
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
