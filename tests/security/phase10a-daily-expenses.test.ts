/**
 * Phase 10A: the 7-day and 30-day views of Daily Expenses
 *
 * Verifies:
 * 1. A day is the owner's day in Dhaka, whatever clock the computer runs on.
 * 2. Each range has the right days, in order.
 * 3. No expense is lost between a view and what is older than it.
 *
 * All expenses here are invented. Run via: npx tsx tests/security/phase10a-daily-expenses.test.ts
 */
import { expenseDay, expenseToday, rangeDays, rangeFilter, type ExpenseRange } from '../../lib/dailyExpenses';

let passed = 0;
let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✅ PASS: ${name}`);
    passed++;
  } catch (error: any) {
    console.error(`  ❌ FAIL: ${name}\n     Error: ${error.message}\n`);
    failed++;
  }
}
function eq(actual: unknown, expected: unknown, label: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}\n       expected: ${e}\n       actual:   ${a}`);
}

const TODAY = '2026-12-26';
/** Saved by the form as midnight UTC, by the Copilot as noon UTC. */
const on = (day: string, time = '00:00:00.000Z') => ({ date: `${day}T${time}` });
const kept = (list: { date: string }[], range: ExpenseRange) => list.filter(rangeFilter(range, TODAY)).map((e) => e.date.slice(0, 10));

console.log('\nPhase 10A: Daily Expenses\n');

test('1.1: the day changes at midnight in Dhaka', () => {
  eq(expenseToday(Date.parse('2026-12-25T17:59:00Z')), '2026-12-25', '11:59 PM');
  eq(expenseToday(Date.parse('2026-12-25T18:00:00Z')), '2026-12-26', '12:00 AM');
});

test('1.2: both ways an expense is saved land on the chosen day', () => {
  eq([on(TODAY), on(TODAY, '12:00:00Z')].map((e) => expenseDay(e.date)), [TODAY, TODAY], 'form and Copilot');
  eq(expenseDay('not a date'), '', 'unreadable date');
});

test('2.1: ranges have the right days', () => {
  const month = rangeDays('30', TODAY);
  eq([month.length, month[0], month[29]], [30, '2026-11-27', TODAY], '30 days');
  eq(rangeDays('7', TODAY)[0], '2026-12-20', '7 days');
  eq(rangeDays('3', TODAY), ['2026-12-24', '2026-12-25', TODAY], '3 days');
  eq([rangeDays('today', TODAY), rangeDays('yesterday', TODAY)], [[TODAY], ['2026-12-25']], 'single days');
});

test('2.2: the first and last day of each range count', () => {
  const list = ['2026-11-26', '2026-11-27', '2026-12-19', '2026-12-20', '2026-12-25', TODAY].map((d) => on(d));
  eq(kept(list, '30'), ['2026-11-27', '2026-12-19', '2026-12-20', '2026-12-25', TODAY], '30 days');
  eq(kept(list, '7'), ['2026-12-20', '2026-12-25', TODAY], '7 days');
  eq(kept(list, 'yesterday'), ['2026-12-25'], 'yesterday');
  eq(kept(list, 'today'), [TODAY], 'today');
});

test('3.1: an expense dated ahead stays in both views, not in the archive', () => {
  const ahead = [on('2027-01-05')];
  eq([kept(ahead, '7').length, kept(ahead, '30').length, kept(ahead, 'yesterday').length], [1, 1, 0], 'future date');
});

test('3.2: everything in the 7-day view is in the 30-day view', () => {
  const list = Array.from({ length: 60 }, (_, i) => on(new Date(Date.parse(`${TODAY}T00:00:00Z`) - i * 86_400_000).toISOString().slice(0, 10)));
  const month = kept(list, '30');
  eq([kept(list, '7').length, month.length], [7, 30], 'one expense a day');
  eq(kept(list, '7').filter((d) => !month.includes(d)), [], 'missing from 30 days');
});

console.log(`\nResults: ${passed} passed, ${failed} failed out of ${passed + failed} tests.\n`);
process.exit(failed > 0 ? 1 : 0);
