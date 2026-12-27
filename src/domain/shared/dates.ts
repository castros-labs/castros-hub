// Calendar dates and months as text, "YYYY-MM-DD" and "YYYY-MM" (RNF-11): they sort as they are.
const DAY_MS = 86_400_000;

const pad = (value: number) => String(value).padStart(2, '0');

/** Months since year 0. */
function monthIndex(month: string): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
}

export function monthOf(date: string): string {
  return date.slice(0, 7);
}

export function dayOf(date: string): number {
  return Number(date.slice(8, 10));
}

export function addMonths(month: string, count: number): string {
  const index = monthIndex(month) + count;
  return `${String(Math.floor(index / 12)).padStart(4, '0')}-${pad((index % 12) + 1)}`;
}

/** How many months from one to the other; negative when `last` is before. */
export function monthsBetween(first: string, last: string): number {
  return monthIndex(last) - monthIndex(first);
}

export function daysInMonth(month: string): number {
  return new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
}

export function dateIn(month: string, day: number): string {
  return `${month}-${pad(day)}`;
}

export function addDays(date: string, count: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10);
}

/** The `count` months that end in `last`, the oldest first. */
export function monthsUntil(last: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addMonths(last, i - count + 1));
}

/** January to `month` of the same year. */
export function yearUntil(month: string): string[] {
  return monthsUntil(month, Number(month.slice(5, 7)));
}

/** What the current month is compared with (docs/08-daily-dashboards.md). */
export type PreviousMonth = {
  /** Same day of the previous month, or its last one when all of it counts. */
  previousDate: string;
  isWholeMonth: boolean;
};

/** All of the previous month on the last day of this one, or on a day that the previous one does not have. */
export function previousMonth(today: string): PreviousMonth {
  const month = monthOf(today);
  const before = addMonths(month, -1);
  const day = dayOf(today);
  const lastDay = daysInMonth(before);
  const isWholeMonth = day >= lastDay || day === daysInMonth(month);
  return { previousDate: dateIn(before, isWholeMonth ? lastDay : day), isWholeMonth };
}

/** How many days from one to the other; negative when `last` is before. */
export function daysBetween(first: string, last: string): number {
  return Math.round((Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / DAY_MS);
}

const lisbon = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' });

/** The Lisbon day of an instant of a contract. */
export function dateOfInstant(instant: string): string {
  return lisbon.format(new Date(instant));
}
