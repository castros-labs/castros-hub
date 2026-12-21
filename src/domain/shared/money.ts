// Money is integer cents (RNF-10). Never floats.

export function assertCents(value: number): void {
  if (!Number.isSafeInteger(value)) throw new RangeError(`Not an integer amount of cents: ${value}`);
}

/** Digits of a non-negative integer, grouped by three from the right. */
export function groupThousands(value: number, separator: string): string {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`Not a non-negative integer: ${value}`);
  const digits = String(value);
  const head = digits.length % 3 || 3;
  const groups = [digits.slice(0, head)];
  for (let i = head; i < digits.length; i += 3) groups.push(digits.slice(i, i + 3));
  return groups.join(separator);
}
