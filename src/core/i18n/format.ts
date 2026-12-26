// pt-PT formatting (RF-HUB-08): 1 234,56 €, dd/MM/yyyy, Europe/Lisbon.
import { assertCents, groupThousands } from '../../domain/shared/money.ts';

const THIN_NBSP = '\u202F';
const NBSP = '\u00A0';
export const TIME_ZONE = 'Europe/Lisbon';

/**
 * Integer cents → "1 234,56 €" (grouped with a narrow no-break space, also from 1 000).
 * Intl's pt-PT does not group 4-digit numbers, hence the integer formatting.
 */
export function formatCents(cents: number): string {
  assertCents(cents);
  const abs = Math.abs(cents);
  const euros = groupThousands(Math.trunc(abs / 100), THIN_NBSP);
  const rest = String(abs % 100).padStart(2, '0');
  return `${cents < 0 ? '-' : ''}${euros},${rest}${NBSP}€`;
}

/** Integer cents → "1234,56", to edit in a field. */
export function euroInput(cents: number): string {
  assertCents(cents);
  const abs = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}${Math.trunc(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

/** Calendar date "YYYY-MM-DD" → "dd/MM/yyyy" (no time zone involved). */
export function formatDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) throw new RangeError(`Not a YYYY-MM-DD date: ${isoDate}`);
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

const dateFormat = new Intl.DateTimeFormat('pt-PT', { timeZone: TIME_ZONE, day: '2-digit', month: '2-digit', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat('pt-PT', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const isoParts = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Instant → "dd/MM/yyyy" in Lisbon. */
export function formatInstantDate(instant: Date): string {
  return dateFormat.format(instant);
}

/** Instant → "dd/MM/yyyy HH:mm" in Lisbon. */
export function formatInstant(instant: Date): string {
  return `${dateFormat.format(instant)} ${timeFormat.format(instant)}`;
}

/** The Lisbon calendar date of an instant, "YYYY-MM-DD". */
export function lisbonDate(instant: Date = new Date()): string {
  return isoParts.format(instant);
}

/** The instant at which a Lisbon calendar date starts: 00:00 UTC in the winter, 23:00 UTC of the day before in the summer. */
export function startOfLisbonDay(isoDate: string): Date {
  const midnight = Date.parse(`${isoDate}T00:00:00Z`);
  const summer = new Date(midnight - 3_600_000);
  return lisbonDate(summer) === isoDate ? summer : new Date(midnight);
}

const MONTHS = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
] as const;
const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'] as const;

/** "YYYY-MM" or "YYYY-MM-DD" → "dezembro". */
export function monthName(isoMonth: string): string {
  const name = MONTHS[Number(isoMonth.slice(5, 7)) - 1];
  if (!name) throw new RangeError(`Not a YYYY-MM month: ${isoMonth}`);
  return name;
}

/** "YYYY-MM" → "dezembro de 2026". */
export function formatMonth(isoMonth: string): string {
  return `${monthName(isoMonth)} de ${isoMonth.slice(0, 4)}`;
}

/** Calendar date → "Sexta, 25/12/2026". */
export function formatDay(isoDate: string): string {
  return `${WEEKDAYS[new Date(`${isoDate}T00:00:00Z`).getUTCDay()]}, ${formatDate(isoDate)}`;
}

/** Instant → "HH:mm" in Lisbon. */
export function formatTime(instant: Date): string {
  return timeFormat.format(instant);
}

/** Size of a file: "340 KB", "2,4 MB". */
export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}${NBSP}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')}${NBSP}MB`;
}
