/**
 * Pure analytics for the Lead Gen dashboard.
 *
 * Every function takes plain data plus a "today" date string (YYYY-MM-DD in the
 * user's LOCAL time zone) and returns plain values, so the dashboard never mixes
 * time windows and every number can be unit-tested.
 */
import type {
  Client,
  DailyLog,
  DatabaseState,
  DeliveryItem,
  Expense,
  Invoice,
  Prospect,
  TeamTask,
} from '@/types/leadGen';
import { prospectTitle } from '@/lib/leadGen/channels';
import { addDays, fromUtc, isValidDate, localDateStr, toUtc } from '@/lib/leadGen/dates';
import { needsMessage } from '@/lib/leadGen/steps';

// ============================================================================
// Dates (all as YYYY-MM-DD strings; arithmetic in UTC to avoid DST drift)
// ============================================================================

export { addDays, localDateStr };

export function addMonths(dateStr: string, months: number): string {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return fromUtc(target.getTime());
}

/** Whole days from `a` to `b` (positive when b is later). */
export function diffDays(a: string, b: string): number {
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

const monthKey = (dateStr: string) => dateStr.slice(0, 7);

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatMonth(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${String(y).slice(2)}`;
}

export function formatShortDate(dateStr: string): string {
  const [, m, d] = dateStr.split('-').map(Number);
  return `${MONTH_NAMES[m - 1]} ${d}`;
}

// ============================================================================
// Ranges
// ============================================================================

export type RangePreset = '7d' | '30d' | '90d' | 'month' | 'all';

export const RANGE_PRESETS: { id: RangePreset; label: string }[] = [
  { id: '7d', label: '7 days' },
  { id: '30d', label: '30 days' },
  { id: '90d', label: '90 days' },
  { id: 'month', label: 'This month' },
  { id: 'all', label: 'All time' },
];

export interface DateRange {
  /** Inclusive start; null means "since the first record". */
  start: string | null;
  /** Inclusive end. */
  end: string;
  /** Number of days covered (for pace targets); for "all" it spans the data. */
  days: number;
  label: string;
}

export interface RangeWithPrevious {
  current: DateRange;
  /** The equally long window right before `current`; null for "all time". */
  previous: DateRange | null;
}

export function getRange(preset: RangePreset, today: string, earliestDate?: string | null): RangeWithPrevious {
  const label = RANGE_PRESETS.find((p) => p.id === preset)?.label || preset;

  if (preset === 'all') {
    const start = earliestDate && earliestDate < today ? earliestDate : today;
    return {
      current: { start: null, end: today, days: diffDays(start, today) + 1, label },
      previous: null,
    };
  }

  if (preset === 'month') {
    const start = `${today.slice(0, 7)}-01`;
    const days = diffDays(start, today) + 1;
    const prevStart = addMonths(start, -1);
    const prevEnd = addDays(prevStart, days - 1);
    const prevMonthEnd = addDays(start, -1);
    return {
      current: { start, end: today, days, label },
      previous: {
        start: prevStart,
        end: prevEnd < prevMonthEnd ? prevEnd : prevMonthEnd,
        days,
        label: 'Same days last month',
      },
    };
  }

  const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90;
  const start = addDays(today, -(days - 1));
  return {
    current: { start, end: today, days, label },
    previous: { start: addDays(start, -days), end: addDays(start, -1), days, label: `Previous ${days} days` },
  };
}

export function inRange(dateStr: string | undefined | null, range: DateRange): boolean {
  if (!isValidDate(dateStr)) return false;
  const d = dateStr.slice(0, 10);
  return (range.start === null || d >= range.start) && d <= range.end;
}

/** Earliest date found in the time-based records (used to size the "all time" range). */
export function earliestRecordDate(data: DatabaseState): string | null {
  const dates = [
    ...data.dailyLogs.map((l) => l.date),
    ...data.clients.map((c) => c.startDate),
    ...data.invoices.map((i) => i.issueDate),
    ...data.expenses.map((e) => e.date),
  ].filter(isValidDate);
  return dates.length ? dates.map((d) => d.slice(0, 10)).sort()[0] : null;
}

// ============================================================================
// Email outreach (from Daily Logs)
// ============================================================================

export interface OutreachTotals {
  sent: number;
  bounced: number;
  replies: number;
  positive: number;
  audits: number;
  calls: number;
  bounceRate: number; // percent
  replyRate: number; // percent
  positiveRate: number; // percent
  daysLogged: number;
}

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const pct = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);

/** Email only: LinkedIn rows stay out, or their replies would inflate the reply rate of the emails. */
export function outreachTotals(logs: DailyLog[], range: DateRange | null): OutreachTotals {
  const rows = range ? logs.filter((l) => l.channel !== 'linkedin' && inRange(l.date, range)) : [];
  const sent = rows.reduce((a, l) => a + num(l.emailsSent), 0);
  const bounced = rows.reduce((a, l) => a + num(l.bounced), 0);
  const replies = rows.reduce((a, l) => a + num(l.replies), 0);
  const positive = rows.reduce((a, l) => a + num(l.positiveReplies), 0);
  const audits = rows.reduce((a, l) => a + num(l.auditsSent), 0);
  const calls = rows.reduce((a, l) => a + num(l.callsBooked), 0);
  return {
    sent,
    bounced,
    replies,
    positive,
    audits,
    calls,
    bounceRate: pct(bounced, sent),
    replyRate: pct(replies, sent),
    positiveRate: pct(positive, sent),
    daysLogged: new Set(rows.map((l) => l.date.slice(0, 10))).size,
  };
}

// ============================================================================
// Revenue
// ============================================================================

const activeMrr = (clients: Client[], onDate?: string) =>
  clients
    .filter((c) => c.status === 'Active' && (!onDate || !isValidDate(c.startDate) || c.startDate.slice(0, 10) <= onDate))
    .reduce((a, c) => a + num(c.monthlyRetainer), 0);

export function currentMrr(clients: Client[]): number {
  return activeMrr(clients);
}

/**
 * MRR as of a past date. Approximation: there is no churn date, so clients that
 * are Active today are counted from their start date; paused/churned are left out.
 */
export function mrrOnDate(clients: Client[], date: string): number {
  return activeMrr(clients, date);
}

export function newClientsInRange(clients: Client[], range: DateRange): Client[] {
  return clients.filter((c) => c.status !== 'Example' && inRange(c.startDate, range));
}

function invoiceCashDate(inv: Invoice): string | undefined {
  return (isValidDate(inv.paidDate) ? inv.paidDate : inv.issueDate) || undefined;
}

export interface MoneyTotals {
  collected: number;
  invoiced: number;
  expenses: number;
  net: number;
  outstanding: number;
}

export function moneyTotals(invoices: Invoice[], expenses: Expense[], range: DateRange): MoneyTotals {
  const collected = invoices
    .filter((i) => i.status === 'Paid' && inRange(invoiceCashDate(i), range))
    .reduce((a, i) => a + num(i.amount), 0);
  const invoiced = invoices.filter((i) => inRange(i.issueDate, range)).reduce((a, i) => a + num(i.amount), 0);
  const spent = expenses.filter((e) => inRange(e.date, range)).reduce((a, e) => a + num(e.amount), 0);
  const outstanding = invoices
    .filter((i) => i.status === 'Sent' || i.status === 'Overdue')
    .reduce((a, i) => a + num(i.amount), 0);
  return { collected, invoiced, expenses: spent, net: collected - spent, outstanding };
}

// ============================================================================
// KPI deltas
// ============================================================================

export interface Delta {
  /** Percentage change vs the previous period; null when there is nothing to compare. */
  percent: number | null;
  /** Absolute change (same unit as the value). */
  absolute: number;
}

export function delta(current: number, previous: number | null | undefined): Delta {
  if (previous === null || previous === undefined) return { percent: null, absolute: 0 };
  return {
    absolute: current - previous,
    percent: previous === 0 ? (current === 0 ? 0 : null) : ((current - previous) / Math.abs(previous)) * 100,
  };
}

// ============================================================================
// Funnel (one source, one window: Daily Logs + clients started in the window)
// ============================================================================

export interface FunnelStep {
  key: string;
  label: string;
  value: number;
  /** Conversion from the previous step, in percent; null for the first step. */
  conversion: number | null;
  /** Share of the first step, 0..100 (used for the bar width). */
  share: number;
}

export function buildFunnel(totals: OutreachTotals, wonClients: number): FunnelStep[] {
  const raw: [string, string, number][] = [
    ['sent', 'Cold emails sent', totals.sent],
    ['replies', 'Replies', totals.replies],
    ['positive', 'Positive replies', totals.positive],
    ['calls', 'Calls booked', totals.calls],
    ['won', 'Clients won', wonClients],
  ];
  return raw.map(([key, label, value], i) => ({
    key,
    label,
    value,
    conversion: i === 0 ? null : raw[i - 1][2] > 0 ? (value / raw[i - 1][2]) * 100 : null,
    share: totals.sent > 0 ? Math.min(100, (value / totals.sent) * 100) : 0,
  }));
}

// ============================================================================
// Time series
// ============================================================================

export interface ActivityPoint {
  key: string;
  label: string;
  sent: number;
  replies: number;
  positive: number;
  bounced: number;
  /** LinkedIn invitations. */
  invites: number;
}

/**
 * Emails and LinkedIn invitations per day (ranges up to 92 days) or per week (longer ranges), with empty
 * buckets filled in so gaps in logging are visible instead of silently skipped.
 */
export function activitySeries(logs: DailyLog[], range: DateRange, earliest: string | null): ActivityPoint[] {
  const start = range.start ?? earliest ?? range.end;
  const totalDays = diffDays(start, range.end) + 1;
  const weekly = totalDays > 92;
  const bucketDays = weekly ? 7 : 1;

  const buckets: ActivityPoint[] = [];
  const index = new Map<string, ActivityPoint>();
  for (let d = start; d <= range.end; d = addDays(d, bucketDays)) {
    const point: ActivityPoint = {
      key: d,
      label: weekly ? `Wk of ${formatShortDate(d)}` : formatShortDate(d),
      sent: 0,
      replies: 0,
      positive: 0,
      bounced: 0,
      invites: 0,
    };
    buckets.push(point);
    index.set(d, point);
  }

  for (const log of logs) {
    if (!isValidDate(log.date)) continue;
    const day = log.date.slice(0, 10);
    if (day < start || day > range.end) continue;
    const offset = diffDays(start, day);
    const bucketKey = addDays(start, Math.floor(offset / bucketDays) * bucketDays);
    const point = index.get(bucketKey);
    if (!point) continue;
    point.sent += num(log.emailsSent);
    point.replies += num(log.replies);
    point.positive += num(log.positiveReplies);
    point.bounced += num(log.bounced);
    point.invites += num(log.invites);
  }
  return buckets;
}

export interface RatePoint {
  key: string;
  label: string;
  bounceRate: number | null;
  replyRate: number | null;
  sent: number;
}

/** Weekly bounce and reply rates (daily rates are too noisy at low volume). */
export function weeklyRateSeries(logs: DailyLog[], range: DateRange, earliest: string | null): RatePoint[] {
  const start = range.start ?? earliest ?? range.end;
  const points: RatePoint[] = [];
  for (let wk = start; wk <= range.end; wk = addDays(wk, 7)) {
    const wkEnd = addDays(wk, 6) < range.end ? addDays(wk, 6) : range.end;
    const t = outreachTotals(logs, { start: wk, end: wkEnd, days: 7, label: '' });
    points.push({
      key: wk,
      label: formatShortDate(wk),
      sent: t.sent,
      bounceRate: t.sent > 0 ? Number(t.bounceRate.toFixed(2)) : null,
      replyRate: t.sent > 0 ? Number(t.replyRate.toFixed(2)) : null,
    });
  }
  return points;
}

export interface MonthPoint {
  key: string;
  label: string;
  mrr: number;
}

/** Month-end MRR for the last `months` months (approximation, see mrrOnDate). */
export function mrrHistory(clients: Client[], today: string, months = 12): MonthPoint[] {
  const points: MonthPoint[] = [];
  const thisMonthStart = `${today.slice(0, 7)}-01`;
  for (let i = months - 1; i >= 0; i--) {
    const mStart = addMonths(thisMonthStart, -i);
    const mEnd = i === 0 ? today : addDays(addMonths(mStart, 1), -1);
    points.push({ key: monthKey(mStart), label: formatMonth(monthKey(mStart)), mrr: mrrOnDate(clients, mEnd) });
  }
  return points;
}

export interface CashflowPoint {
  key: string;
  label: string;
  revenue: number;
  expenses: number;
  net: number;
}

/** Collected revenue (paid invoices) and expenses per month, last `months` months. */
export function cashflowSeries(invoices: Invoice[], expenses: Expense[], today: string, months = 6): CashflowPoint[] {
  const thisMonthStart = `${today.slice(0, 7)}-01`;
  const points: CashflowPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const mStart = addMonths(thisMonthStart, -i);
    const mEnd = addDays(addMonths(mStart, 1), -1);
    const t = moneyTotals(invoices, expenses, { start: mStart, end: mEnd, days: 0, label: '' });
    points.push({ key: monthKey(mStart), label: formatMonth(monthKey(mStart)), revenue: t.collected, expenses: t.expenses, net: t.net });
  }
  return points;
}

// ============================================================================
// MRR goals & forecast
// ============================================================================

export interface GoalForecast {
  target: number;
  label: string;
  progress: number; // 0..100
  remaining: number;
  reached: boolean;
  /** Months until the target at the recent pace; null when the pace is zero or negative. */
  monthsToGo: number | null;
  /** YYYY-MM the target is reached at the recent pace. */
  projectedMonth: string | null;
  /** New clients needed at the current average retainer. */
  clientsNeeded: number | null;
}

export interface MrrForecast {
  current: number;
  /** Average net new MRR per month over the last 3 months. */
  monthlyPace: number;
  averageRetainer: number;
  goals: GoalForecast[];
}

export function mrrForecast(clients: Client[], today: string, targets: { label: string; value: number }[]): MrrForecast {
  const current = currentMrr(clients);
  const history = mrrHistory(clients, today, 4); // 3 completed months + current
  const monthlyPace = history.length > 1 ? (history[history.length - 1].mrr - history[0].mrr) / (history.length - 1) : 0;
  const active = clients.filter((c) => c.status === 'Active');
  const averageRetainer = active.length ? current / active.length : 0;

  const goals = targets
    .filter((t) => t.value > 0)
    .map((t) => {
      const remaining = Math.max(0, t.value - current);
      const reached = remaining === 0;
      const monthsToGo = reached ? 0 : monthlyPace > 0 ? Math.ceil(remaining / monthlyPace) : null;
      return {
        target: t.value,
        label: t.label,
        progress: Math.min(100, (current / t.value) * 100),
        remaining,
        reached,
        monthsToGo,
        projectedMonth: monthsToGo === null ? null : monthKey(addMonths(today, monthsToGo)),
        clientsNeeded: reached ? 0 : averageRetainer > 0 ? Math.ceil(remaining / averageRetainer) : null,
      };
    });

  return { current, monthlyPace, averageRetainer, goals };
}

// ============================================================================
// Action center
// ============================================================================

export type ActionKind = 'followup' | 'deliverable' | 'invoice' | 'task';
export type ActionSeverity = 'overdue' | 'today' | 'soon' | 'blocked';

export interface ActionItem {
  id: string;
  kind: ActionKind;
  severity: ActionSeverity;
  title: string;
  subtitle: string;
  /** YYYY-MM-DD the item is/was due. */
  due: string | null;
  /** Days past due (negative = days left). */
  daysLate: number;
  amount?: number;
  refId: string;
  /** A LinkedIn invitation that hasn't been accepted: the job is to look, not to write. */
  awaitingInvite?: boolean;
  /** Everyone behind a row that stands for several invitations. */
  refIds?: string[];
}

const CLOSED_PROSPECT = new Set(['Won', 'Lost', 'Suppressed']);
const SEVERITY_ORDER: Record<ActionSeverity, number> = { overdue: 0, blocked: 1, today: 2, soon: 3 };

/** A deliverable's real status, computed from its due date instead of the stored label. */
export function deliverableStatus(item: DeliveryItem, today: string, soonDays = 3): DeliveryItem['status'] {
  if (item.status === 'Completed') return 'Completed';
  if (!isValidDate(item.nextDue)) return item.status;
  const due = item.nextDue.slice(0, 10);
  if (due < today) return 'Overdue';
  if (due <= addDays(today, soonDays)) return 'Due soon';
  return 'Good';
}

export function nextDueAfter(date: string, frequency: DeliveryItem['frequency']): string {
  switch (frequency) {
    case 'Weekly':
      return addDays(date, 7);
    case 'Bi-weekly':
      return addDays(date, 14);
    case 'Monthly':
      return addMonths(date, 1);
    case 'Quarterly':
      return addMonths(date, 3);
    case 'Bi-annual':
      return addMonths(date, 6);
    default:
      return addMonths(date, 1);
  }
}

export function buildActionItems(
  data: Pick<DatabaseState, 'prospects' | 'deliveryCalendar' | 'invoices' | 'teamTasks'>,
  today: string
): ActionItem[] {
  const items: ActionItem[] = [];
  const invites: ActionItem[] = [];

  data.prospects.forEach((p: Prospect) => {
    // LinkedIn leads that are owed a message have their own list on the dashboard.
    if (!isValidDate(p.nextFollowUp) || CLOSED_PROSPECT.has(p.status) || needsMessage(p, today)) return;
    const awaitingInvite = p.status === 'Invite sent';
    const due = p.nextFollowUp.slice(0, 10);
    if (due > today) return;
    (awaitingInvite ? invites : items).push({
      id: `followup-${p.id}`,
      kind: 'followup',
      severity: due < today ? 'overdue' : 'today',
      title: prospectTitle(p),
      subtitle: `${awaitingInvite ? 'Check if they accepted' : 'Follow-up'} · ${p.status}${p.city ? ` · ${p.city}${p.state ? `, ${p.state}` : ''}` : ''}`,
      due,
      daysLate: diffDays(due, today),
      refId: p.id,
      ...(awaitingInvite ? { awaitingInvite } : {}),
    });
  });

  // One look at LinkedIn answers for all of them, so they take one row instead of pushing other work off the list.
  if (invites.length > 1) {
    const oldest = invites.reduce((a, b) => (b.daysLate > a.daysLate ? b : a));
    items.push({
      ...oldest,
      id: 'invites',
      title: `Check ${invites.length} LinkedIn invitations`,
      subtitle: 'Mark who accepted under “Write to today”, then move the rest',
      refId: '',
      refIds: invites.map((i) => i.refId),
    });
  } else {
    items.push(...invites);
  }

  data.deliveryCalendar.forEach((d: DeliveryItem) => {
    const status = deliverableStatus(d, today);
    if (status !== 'Overdue' && status !== 'Due soon') return;
    const due = d.nextDue.slice(0, 10);
    items.push({
      id: `deliverable-${d.id}`,
      kind: 'deliverable',
      severity: status === 'Overdue' ? 'overdue' : due === today ? 'today' : 'soon',
      title: d.task,
      subtitle: `Deliverable · ${d.client} · ${d.frequency}`,
      due,
      daysLate: diffDays(due, today),
      refId: d.id,
    });
  });

  data.invoices.forEach((inv: Invoice) => {
    if (inv.status !== 'Sent' && inv.status !== 'Overdue') return;
    const due = isValidDate(inv.dueDate) ? inv.dueDate.slice(0, 10) : null;
    if (inv.status !== 'Overdue' && (!due || due >= today)) return;
    items.push({
      id: `invoice-${inv.id}`,
      kind: 'invoice',
      severity: 'overdue',
      title: `${inv.invoiceNumber} · ${inv.client}`,
      subtitle: 'Unpaid invoice',
      due,
      daysLate: due ? diffDays(due, today) : 0,
      amount: num(inv.amount),
      refId: inv.id,
    });
  });

  data.teamTasks.forEach((t: TeamTask) => {
    if (t.status === 'Done') return;
    const due = isValidDate(t.deadline) ? t.deadline.slice(0, 10) : null;
    const blocked = t.status === 'Blocked' || t.flag === 'Blocked';
    const late = due !== null && due < today;
    if (!blocked && !late && due !== today) return;
    items.push({
      id: `task-${t.id}`,
      kind: 'task',
      severity: late ? 'overdue' : blocked ? 'blocked' : 'today',
      title: t.task,
      subtitle: `Team task · ${t.owner || 'Unassigned'} · ${t.lane}${blocked ? ' · Blocked' : ''}`,
      due,
      daysLate: due ? diffDays(due, today) : 0,
      refId: t.id,
    });
  });

  return items.sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.daysLate - a.daysLate
  );
}

// ============================================================================
// Daily SOP streak
// ============================================================================

export interface SopDay {
  date: string;
  completed: number[];
}

/** Consecutive fully completed days, counting back from today (or yesterday if today is unfinished). */
export function sopStreak(history: SopDay[], today: string, totalSteps: number): number {
  const done = new Set(
    history.filter((h) => new Set(h.completed).size >= totalSteps).map((h) => h.date.slice(0, 10))
  );
  let day = done.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (done.has(day)) {
    streak++;
    day = addDays(day, -1);
  }
  return streak;
}
