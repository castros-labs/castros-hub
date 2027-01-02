import { useState } from 'react';
import { Button } from '../../../components/ui/button.tsx';
import { Modal, ModalTitle } from '../../../components/ui/modal.tsx';
import type { TechPart, TechStockItem } from '../../../contracts/index.ts';
import { formatCents } from '../../../core/i18n/format.ts';
import { useLive } from '../../../core/live.ts';
import { counted, normalizeText } from '../../../domain/shared/text.ts';
import { matchesItem } from '../../../domain/tech/stock.ts';
import { stockItems } from '../data/tech.ts';
import { searchClass, Waiting } from '../parts.tsx';
import type { LineText } from './form.ts';

const SHOWN = 20;

const units = (quantity: number) => counted(quantity, 'unidade', 'unidades');

type Props = { model: string; onPick: (id: string, item: TechStockItem) => void };

/** Which part of the stock is used (RF-TECH-21). The ones of this model come first. */
export function StockPicker({ open, onClose, ...props }: Props & { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose}>
      <div className="space-y-4">
        <ModalTitle>Escolher do stock</ModalTitle>
        <Items {...props} />
        <div className="flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function Items({ model, onPick }: Props) {
  const { data, failed } = useLive(stockItems);
  const [query, setQuery] = useState('');
  if (!data) return <Waiting failed={failed} />;
  const isOther = ({ model: own }: TechStockItem) => own === undefined || normalizeText(own) !== normalizeText(model);
  const found = data.list
    .filter(({ value }) => !value.archived && matchesItem(value, query))
    .toSorted((a, b) => Number(isOther(a.value)) - Number(isOther(b.value)) || a.value.description.localeCompare(b.value.description, 'pt'));
  return (
    <>
      <input
        type="search"
        aria-label="Peça ou modelo"
        placeholder="Peça ou modelo"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
        autoFocus
        autoComplete="off"
        className={`${searchClass} sm:w-full`}
      />
      <p role="status" className="text-muted-foreground text-sm empty:hidden">
        {data.list.length === 0
          ? 'Ainda não há peças em stock. As entradas registam-se na app.'
          : found.length === 0
            ? 'Nenhuma peça encontrada.'
            : found.length > SHOWN && `${found.length} peças. Escreva mais para encontrar a certa.`}
      </p>
      {found.length > 0 && (
        <ul className="divide-y rounded-md border">
          {found.slice(0, SHOWN).map(({ id, value }) => (
            <li key={id}>
              <button type="button" onClick={() => onPick(id, value)} className="hover:bg-accent focus-visible:ring-ring/50 block w-full rounded-md px-3 py-2 text-left text-sm outline-none focus-visible:ring-[3px]">
                <span className="block font-medium break-words">{[value.description, value.model].filter(Boolean).join(' · ')}</span>
                <span className="text-muted-foreground block text-xs">
                  {units(value.quantityOnHand)} · custo médio {formatCents(value.avgUnitCostCents)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export const stockNote = (available: number, wanted: number) =>
  available >= wanted ? `Tem ${units(available)} em stock.` : `Só tem ${units(available)} em stock. Pode continuar, mas acerte depois a quantidade, na app.`;

/** Whether there are enough. The ones already taken for this same part count. */
export function StockNote({ line, taken }: { line: LineText; taken: TechPart | undefined }) {
  const { data } = useLive(stockItems);
  const item = data?.find(line.stockItemId);
  const own = taken?.stockItemId === line.stockItemId ? (taken?.quantity ?? 0) : 0;
  const available = (item?.quantityOnHand ?? 0) + own;
  const wanted = Number(line.quantity) || 1;
  return (
    <>
      Só para si.{' '}
      {data && stockNote(available, wanted)}
      {!taken && ' Sai do stock quando o cliente aprovar.'}
    </>
  );
}
