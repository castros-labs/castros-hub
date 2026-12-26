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

/** "1 234,56", "1234.5" or "1.234,56" → cents; undefined when it is not an amount. */
export function parseEuros(text: string): number | undefined {
  const plain = text.replace(/[\s€]/g, '');
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(plain.includes(',') ? plain.replaceAll('.', '').replace(',', '.') : plain);
  return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : undefined;
}

/** The same, for an amount that can be negative. */
export function parseSignedEuros(text: string): number | undefined {
  const [, sign, rest = ''] = /^\s*([-−])?(.*)$/s.exec(text) ?? [];
  const cents = parseEuros(rest);
  return sign && cents ? -cents : cents;
}

/** value × numerator / denominator, rounded half to even. The denominator is positive. */
export function ratio(value: number, numerator: number, denominator: number): number {
  const divisor = BigInt(denominator);
  const product = BigInt(value) * BigInt(numerator);
  let quotient = product / divisor;
  const rest = product - quotient * divisor;
  const twice = (rest < 0n ? -rest : rest) * 2n;
  if (twice > divisor || (twice === divisor && quotient % 2n !== 0n)) quotient += product < 0n ? -1n : 1n;
  return Number(quotient);
}

export function sum(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) total += value;
  return total;
}
