// Pattern on a 3 × 3 grid, dots numbered from 1 by rows (castros-tech docs/04-domain/device-passcode.md).

/** The least Android accepts. */
export const MIN_DOTS = 4;

export const positionOf = (dot: number) => ({ row: Math.trunc((dot - 1) / 3), column: (dot - 1) % 3 });

/** The dot in the middle of two others, when there is one. */
function between(a: number, b: number): number | undefined {
  const [from, to] = [positionOf(a), positionOf(b)];
  const rows = from.row + to.row;
  const columns = from.column + to.column;
  return rows % 2 === 1 || columns % 2 === 1 ? undefined : (rows / 2) * 3 + columns / 2 + 1;
}

/**
 * `path` with `dot` at the end. As on the phone, a dot is used once, and a line that goes over a free one takes it too:
 * 1 → 3 is 1 → 2 → 3.
 */
export function addDot(path: readonly number[], dot: number): readonly number[] {
  if (path.includes(dot)) return path;
  const last = path.at(-1);
  const middle = last === undefined ? undefined : between(last, dot);
  return [...path, ...(middle !== undefined && !path.includes(middle) ? [middle] : []), dot];
}

export const encodePattern = (path: readonly number[]) => path.join('-');

/** Empty when it is not a pattern. */
export function decodePattern(value: string): readonly number[] {
  const dots = value.split('-').map(Number);
  const isValid = dots.length >= MIN_DOTS && new Set(dots).size === dots.length && dots.every((dot) => Number.isInteger(dot) && dot >= 1 && dot <= 9);
  return isValid ? dots : [];
}
