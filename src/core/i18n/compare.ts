// The current month in words, against the previous one (docs/08-daily-dashboards.md, "Same day last month").
import { dayOf } from '../../domain/shared/dates.ts';
import { counted } from '../../domain/shared/text.ts';
import { formatCents, monthName } from './format.ts';

/** "a 10 de novembro", or "em novembro" when all of it counts. */
export function comparedSince({ previousDate, isWholeMonth }: { previousDate: string; isWholeMonth: boolean }): string {
  return isWholeMonth ? `em ${monthName(previousDate)}` : `a ${dayOf(previousDate)} de ${monthName(previousDate)}`;
}

/** `size` is the difference without its sign, in words. */
export function compared(difference: number, size: string, since: string): string {
  return difference === 0 ? `O mesmo que ${since}` : `${difference < 0 ? 'Menos' : 'Mais'} ${size} do que ${since}`;
}

export const comparedAmount = (cents: number, since: string) => compared(cents, formatCents(Math.abs(cents)), since);

export const comparedPoints = (points: number, since: string) =>
  compared(points, counted(Math.abs(points), 'ponto', 'pontos'), since);
