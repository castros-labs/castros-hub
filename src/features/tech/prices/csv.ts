// "Exportar CSV": what the list shows. It has the costs, so it is only for the owner.
import { showNotice } from '../../../components/notice.tsx';
import type { TechPriceBookEntry, TechPricing } from '../../../contracts/index.ts';
import { download } from '../../../core/download.ts';
import type { Doc } from '../../../core/firebase/documents.ts';
import { toCsv, type Cell } from '../../../core/i18n/csv.ts';
import { formatDate } from '../../../core/i18n/format.ts';
import { counted } from '../../../domain/shared/text.ts';
import { activeShops } from '../../../domain/tech/pricing.ts';
import { CATEGORY_LABELS, COMPARISON_LABELS, PART_LABELS } from '../texts.tsx';

type Column = readonly [title: string, cell: (entry: TechPriceBookEntry) => Cell];

export function exportCsv(entries: readonly Doc<TechPriceBookEntry>[], pricing: TechPricing, today: string): void {
  const columns: readonly Column[] = [
    ['Peça', (entry) => entry.description],
    ['Modelo', (entry) => entry.model],
    ['Tipo', (entry) => PART_LABELS[entry.partType]],
    ['Categoria', (entry) => CATEGORY_LABELS[entry.deviceCategory]],
    ['Último custo', (entry) => entry.lastCostCents],
    ['Último preço ao cliente', (entry) => entry.lastClientUnitCents],
    ...activeShops(pricing).flatMap(({ id, name }): Column[] => [
      [name, (entry) => entry.competitors?.[id]?.priceCents],
      [`${name}: visto em`, (entry) => dayText(entry.competitors?.[id]?.observedOn)],
    ]),
    ['Compara com as lojas', (entry) => (entry.comparable ? 'Sim' : 'Não')],
    ['Último orçamento', (entry) => dayText(entry.lastQuotedOn)],
    ['Face às lojas', (entry) => entry.lastStatus && COMPARISON_LABELS[entry.lastStatus]],
    ['Reparações orçamentadas', (entry) => String(entry.quotedIn.length)],
  ];
  const rows = entries.map(({ value }) => columns.map(([, cell]) => cell(value)));
  download(`precos-${today}.csv`, 'text/csv;charset=utf-8', toCsv([columns.map(([title]) => title), ...rows]));
  showNotice(`${counted(rows.length, 'peça exportada', 'peças exportadas')}. O ficheiro tem os seus custos: guarde-o num sítio seguro.`);
}

const dayText = (day: string | undefined) => day && formatDate(day);
