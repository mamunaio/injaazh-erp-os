/** The periods of the Expenses page. A day is the owner's own day, whatever clock the server or browser runs on. */
import { DEFAULT_TIME_ZONE, addDays, dayKey } from '@/lib/workTimer/time';

/** The two views of the page. */
export type ExpenseView = '7' | '30';
/** A view, or a few days picked out of it. */
export type ExpenseRange = ExpenseView | 'today' | 'yesterday' | '3';

export const EXPENSE_RANGES: Record<ExpenseRange, { label: string; days: number; endsDaysAgo: number }> = {
  '7': { label: 'Last 7 days', days: 7, endsDaysAgo: 0 },
  '30': { label: 'Last 30 days', days: 30, endsDaysAgo: 0 },
  today: { label: 'Today', days: 1, endsDaysAgo: 0 },
  yesterday: { label: 'Yesterday', days: 1, endsDaysAgo: 1 },
  '3': { label: 'Last 3 days', days: 3, endsDaysAgo: 0 },
};

/** The day an expense counts on, as 2026-12-26. Empty for a date that cannot be read. */
export function expenseDay(date: string | Date): string {
  const ms = new Date(date).getTime();
  return Number.isNaN(ms) ? '' : dayKey(ms, DEFAULT_TIME_ZONE);
}

export const expenseToday = (now = Date.now()) => dayKey(now, DEFAULT_TIME_ZONE);

/** Every day of the range, oldest first. */
export function rangeDays(range: ExpenseRange, today = expenseToday()): string[] {
  const { days, endsDaysAgo } = EXPENSE_RANGES[range];
  return Array.from({ length: days }, (_, i) => addDays(today, i + 1 - days - endsDaysAgo));
}

/** Tells whether an expense is in the range. A date in the future counts as recent, so it stays in sight. */
export function rangeFilter(range: ExpenseRange, today = expenseToday()) {
  const days = rangeDays(range, today);
  const last = EXPENSE_RANGES[range].endsDaysAgo ? days[days.length - 1] : '9999-12-31';
  return (e: { date: string | Date }) => {
    const day = expenseDay(e.date);
    return day >= days[0] && day <= last;
  };
}
