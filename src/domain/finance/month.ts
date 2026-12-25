// Figures of a month, from its summary only (castros-finance docs/04-domain/net-worth-and-dashboards.md;
// finance-month-comparison.json). The app has the same rules in lib/domain/home/month_comparison.dart.
import type { FinanceMonthSummary } from '../../contracts/index.ts';
import { addMonths, dateIn, dayOf, daysInMonth, monthOf } from '../shared/dates.ts';
import { ratio, sum } from '../shared/money.ts';

export type MonthFigures = {
  income: number;
  expense: number;
  /** Activities: in minus out. */
  activity: number;
};

/** What the rules read of a summary; a field that is missing is zero. */
export type MonthTotals = Partial<
  Pick<
    FinanceMonthSummary,
    | 'incomeCents'
    | 'expenseCents'
    | 'activityInCents'
    | 'activityOutCents'
    | 'byCategory'
    | 'incomeByDay'
    | 'expenseByDay'
    | 'activityByDay'
  >
>;

export function figuresOf(summary: MonthTotals | undefined): MonthFigures {
  return {
    income: summary?.incomeCents ?? 0,
    expense: summary?.expenseCents ?? 0,
    activity: (summary?.activityInCents ?? 0) - (summary?.activityOutCents ?? 0),
  };
}

export function savings({ income, expense, activity }: MonthFigures): number {
  return income + activity - expense;
}

/** Whole percent; null without income. */
export function savingsRatePct(figures: MonthFigures): number | null {
  return figures.income > 0 ? ratio(savings(figures), 100, figures.income) : null;
}

export type MonthComparison = {
  current: MonthFigures;
  /** The previous month up to `previousDate`; null when there is nothing fair to compare with. */
  previous: MonthFigures | null;
  /** Same day of the previous month, or its last one when all of it counts. */
  previousDate: string;
  isWholeMonth: boolean;
};

export function compareMonth(
  today: string,
  current: MonthTotals | undefined,
  previous: MonthTotals | undefined,
): MonthComparison {
  const month = monthOf(today);
  const before = addMonths(month, -1);
  const day = dayOf(today);
  const lastDay = daysInMonth(before);
  const isWhole = day >= lastDay || day === daysInMonth(month);
  return {
    current: figuresOf(current),
    previous: previous === undefined ? null : isWhole ? figuresOf(previous) : upTo(day, previous),
    previousDate: dateIn(before, isWhole ? lastDay : day),
    isWholeMonth: isWhole,
  };
}

/** Null when the days do not add up to the totals: the month was recorded before they existed. */
function upTo(day: number, summary: MonthTotals): MonthFigures | null {
  const total = figuresOf(summary);
  const part = (days: Record<string, number> = {}, whole: number): number | null => {
    if (sum(Object.values(days)) !== whole) return null;
    return sum(Object.entries(days).flatMap(([key, value]) => (Number(key) <= day ? [value] : [])));
  };
  const income = part(summary.incomeByDay, total.income);
  const expense = part(summary.expenseByDay, total.expense);
  const activity = part(summary.activityByDay, total.activity);
  return income === null || expense === null || activity === null ? null : { income, expense, activity };
}

/** Without an id: "Por categorizar", what the categories do not explain. */
export type CategoryAmount = { categoryId: string | null; cents: number };

/** Expense categories above zero of one or more months, the highest first. */
export function expenseCategories(
  summaries: readonly (MonthTotals | undefined)[],
  isExpense: (categoryId: string) => boolean,
): CategoryAmount[] {
  const byId = new Map<string, number>();
  for (const summary of summaries) {
    for (const [id, cents] of Object.entries(summary?.byCategory ?? {})) {
      if (isExpense(id)) byId.set(id, (byId.get(id) ?? 0) + cents);
    }
  }
  const total = sum(summaries.map((summary) => summary?.expenseCents ?? 0));
  const amounts: CategoryAmount[] = [...byId].map(([categoryId, cents]) => ({ categoryId, cents }));
  amounts.push({ categoryId: null, cents: total - sum(byId.values()) });
  // Ties: by id, with "Por categorizar" at the end.
  const order = (a: string | null, b: string | null) => (a === null ? 1 : b === null ? -1 : a < b ? -1 : 1);
  return amounts.filter(({ cents }) => cents > 0).sort((a, b) => b.cents - a.cents || order(a.categoryId, b.categoryId));
}
