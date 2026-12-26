// CSV that Excel in Portuguese opens with a double click: ";" between cells, "," in the numbers, UTF-8 with its mark.
import { euroInput } from './format.ts';

/** A number is an amount in cents. */
export type Cell = string | number | undefined;

const BYTE_ORDER_MARK = '\uFEFF';

/** Excel runs a text that starts like a formula, also inside quotes. An apostrophe keeps it a text. */
const FORMULA = /^[=+\-@\t\r]/;

function cellText(cell: Cell): string {
  if (cell === undefined) return '';
  if (typeof cell === 'number') return euroInput(cell);
  const safe = FORMULA.test(cell) ? `'${cell}` : cell;
  return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export const toCsv = (rows: readonly (readonly Cell[])[]) =>
  BYTE_ORDER_MARK + rows.map((row) => `${row.map(cellText).join(';')}\r\n`).join('');
