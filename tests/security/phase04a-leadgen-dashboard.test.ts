/**
 * Phase 04A: Lead Gen Dashboard (analytics + SOP persistence)
 *
 * Verifies:
 * 1. Date ranges: local "today", previous-period windows, month arithmetic.
 * 2. KPI totals respect the selected window (no all-time sums labelled "30-day").
 * 3. Funnel uses one source and reports step conversions.
 * 4. Action Center: computed deliverable status, local-date follow-ups, sorting.
 * 5. MRR forecast and SOP streak.
 * 6. /api/lead-gen/sop: auth, validation, per-user upsert, read-only viewers.
 *
 * Run via: npx tsx tests/security/phase04a-leadgen-dashboard.test.ts
 */

import './test-env';
import { LeadGenSopLogModel } from '../../models/leadGen/SopLog';
import { GET as getSop, PUT as putSop } from '../../app/api/lead-gen/sop/route';
import { generateAuthToken } from '../../lib/auth';
import {
  activitySeries,
  addMonths,
  buildActionItems,
  buildFunnel,
  cashflowSeries,
  deliverableStatus,
  getRange,
  localDateStr,
  mrrForecast,
  mrrOnDate,
  outreachTotals,
  sopStreak,
} from '../../lib/leadGen/dashboardMetrics';
import type { Client, DailyLog, DeliveryItem, Invoice, Prospect, TeamTask } from '../../types/leadGen';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];

  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }

  async run() {
    console.log('\n===============================================================');
    console.log('📊 Phase 04A: Lead Gen Dashboard Verification');
    console.log('===============================================================\n');
    for (const t of this.tests) {
      try {
        await t.fn();
        console.log(`  ✅ PASS: ${t.name}`);
        this.passed++;
      } catch (error: any) {
        console.error(`  ❌ FAIL: ${t.name}`);
        console.error(`     Error: ${error.message}\n`);
        this.failed++;
      }
    }
    console.log('\n---------------------------------------------------------------');
    console.log(`Results: ${this.passed} passed, ${this.failed} failed out of ${this.tests.length} tests.`);
    console.log('---------------------------------------------------------------\n');
    if (this.failed > 0) process.exit(1);
  }
}

function eq<T>(actual: T, expected: T, label: string) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

const runner = new TestRunner();
const TODAY = '2026-12-15';

const log = (date: string, sent: number, extra: Partial<DailyLog> = {}): DailyLog => ({
  id: `L${date}`,
  date,
  emailsSent: sent,
  bounced: 0,
  replies: 0,
  positiveReplies: 0,
  auditsSent: 0,
  callsBooked: 0,
  ...extra,
});

// -------------------------------------------------------------------------
// 1. Dates & ranges
// -------------------------------------------------------------------------
runner.test('1.1: localDateStr uses the local calendar day, not UTC', () => {
  // 00:30 local time on Dec 16 must be Dec 16 even where UTC is still Dec 15.
  const d = new Date(2026, 11, 16, 0, 30);
  eq(localDateStr(d), '2026-12-16', 'local date');
});

runner.test('1.2: Range presets produce equal-length previous windows', () => {
  const r30 = getRange('30d', TODAY);
  eq([r30.current.start, r30.current.end, r30.current.days], ['2026-11-16', TODAY, 30], '30d current');
  eq([r30.previous?.start, r30.previous?.end], ['2026-10-17', '2026-11-15'], '30d previous');

  const month = getRange('month', TODAY);
  eq([month.current.start, month.current.days], ['2026-12-01', 15], 'month current');
  eq([month.previous?.start, month.previous?.end], ['2026-11-01', '2026-11-15'], 'month previous');

  const all = getRange('all', TODAY, '2026-01-01');
  eq([all.current.start, all.previous], [null, null], 'all-time has no comparison');

  eq(addMonths('2026-01-31', 1), '2026-02-28', 'month-end clamp');
});

// -------------------------------------------------------------------------
// 2. Windowed totals
// -------------------------------------------------------------------------
runner.test('2.1: Outreach totals only include logs inside the window', () => {
  const logs = [
    log('2026-12-14', 100, { bounced: 3, replies: 5, positiveReplies: 2 }),
    log('2026-11-20', 50),
    log('2026-06-01', 999), // outside 30 days, used to inflate the old "30-day" card
  ];
  const t = outreachTotals(logs, getRange('30d', TODAY).current);
  eq([t.sent, t.bounced, t.replies, t.daysLogged], [150, 3, 5, 2], 'totals');
  eq(t.bounceRate.toFixed(1), '2.0', 'bounce rate');

  const series = activitySeries(logs, getRange('7d', TODAY).current, null);
  eq(series.length, 7, 'one bucket per day, gaps included');
  eq(series[series.length - 2].sent, 100, 'Dec 14 bucket');
});

runner.test('2.2: Funnel uses one source and reports step conversion', () => {
  const totals = outreachTotals(
    [log('2026-12-10', 200, { replies: 10, positiveReplies: 4, callsBooked: 2 })],
    getRange('30d', TODAY).current
  );
  const f = buildFunnel(totals, 1);
  eq(f.map((s) => s.value), [200, 10, 4, 2, 1], 'values');
  eq(f.map((s) => (s.conversion === null ? null : Math.round(s.conversion))), [null, 5, 40, 50, 50], 'conversions');
  eq(f[1].share, 5, 'bar share is proportional (no fake minimum width)');
});

runner.test('2.3: Cash flow buckets paid invoices by paid date and expenses by month', () => {
  const invoices: Invoice[] = [
    { id: 'I1', invoiceNumber: 'INV-1', client: 'A', issueDate: '2026-11-25', amount: 500, status: 'Paid', dueDate: '2026-12-05', paidDate: '2026-12-02' },
    { id: 'I2', invoiceNumber: 'INV-2', client: 'B', issueDate: '2026-12-01', amount: 300, status: 'Sent', dueDate: '2026-12-10' },
  ];
  const cf = cashflowSeries(invoices, [{ id: 'E1', date: '2026-12-03', category: 'Tools', vendor: 'X', amount: 120 } as any], TODAY, 2);
  eq(cf.map((p) => [p.key, p.revenue, p.expenses]), [['2026-11', 0, 0], ['2026-12', 500, 120]], 'cash flow');
});

// -------------------------------------------------------------------------
// 3. Action Center
// -------------------------------------------------------------------------
runner.test('3.1: Deliverable status is computed from the due date, not the stored label', () => {
  const base: DeliveryItem = { id: 'D1', client: 'A', task: 'Report', frequency: 'Monthly', nextDue: '2026-12-01', status: 'Good' };
  eq(deliverableStatus(base, TODAY), 'Overdue', 'stale "Good" that is past due');
  eq(deliverableStatus({ ...base, nextDue: '2026-12-17' }, TODAY), 'Due soon', 'due within 3 days');
  eq(deliverableStatus({ ...base, nextDue: '2027-01-30' }, TODAY), 'Good', 'far future');
  eq(deliverableStatus({ ...base, status: 'Completed' }, TODAY), 'Completed', 'completed stays completed');
});

runner.test('3.2: Action items are filtered, typed and sorted by urgency', () => {
  const prospect = (id: string, nextFollowUp: string, status: Prospect['status'] = 'Email 1 sent') =>
    ({ id, company: id, city: '', state: '', status, nextFollowUp }) as Prospect;
  const items = buildActionItems(
    {
      prospects: [
        prospect('today', TODAY),
        prospect('late5', '2026-12-10'),
        prospect('late1', '2026-12-14'),
        prospect('future', '2026-12-20'),
        prospect('won', '2026-12-01', 'Won'),
      ],
      deliveryCalendar: [{ id: 'D1', client: 'A', task: 'Report', frequency: 'Monthly', nextDue: '2026-12-16', status: 'Good' }],
      invoices: [
        { id: 'I1', invoiceNumber: 'INV-1', client: 'A', issueDate: '2026-11-01', amount: 900, status: 'Sent', dueDate: '2026-12-01' },
        { id: 'I2', invoiceNumber: 'INV-2', client: 'B', issueDate: '2026-12-01', amount: 100, status: 'Sent', dueDate: '2026-12-30' },
      ],
      teamTasks: [
        { id: 'T1', task: 'Fix', lane: 'Tech', owner: 'X', created: '', deadline: '2026-12-30', status: 'Blocked', reviewedByMe: false, flag: 'Normal' } as TeamTask,
        { id: 'T2', task: 'Done one', lane: 'Tech', owner: 'X', created: '', deadline: '2026-12-01', status: 'Done', reviewedByMe: false, flag: 'Normal' } as TeamTask,
      ],
    },
    TODAY
  );
  eq(
    items.map((i) => i.id),
    ['invoice-I1', 'followup-late5', 'followup-late1', 'task-T1', 'followup-today', 'deliverable-D1'],
    'order: overdue (most late first) → blocked → today → soon'
  );
});

runner.test('3.3: LinkedIn follow-ups ask about the invitation; people owed a message are listed elsewhere', () => {
  const lead = (id: string, status: Prospect['status'], nextFollowUp: string) =>
    ({ id, company: 'Oak Realty', contactName: id, channel: 'linkedin', city: '', state: '', status, nextFollowUp }) as Prospect;
  const items = buildActionItems(
    { prospects: [lead('invited', 'Invite sent', TODAY), lead('accepted', 'Connected', TODAY), lead('audited', 'Audit sent', TODAY)], deliveryCalendar: [], invoices: [], teamTasks: [] },
    TODAY
  );
  eq(items.map((i) => [i.refId, Boolean(i.awaitingInvite)]), [['audited', false], ['invited', true]], 'items');
  const many = buildActionItems(
    { prospects: ['a', 'b', 'c'].map((id, i) => lead(id, 'Invite sent', `2026-12-1${3 + i}`)), deliveryCalendar: [], invoices: [], teamTasks: [] },
    TODAY
  );
  eq(many.map((i) => [i.title, i.daysLate, i.refIds]), [['Check 3 LinkedIn invitations', 2, ['a', 'b', 'c']]], 'several invitations share a row');
});

// -------------------------------------------------------------------------
// 4. Forecast & streak
// -------------------------------------------------------------------------
runner.test('4.1: MRR history and forecast use client start dates', () => {
  const clients: Client[] = [
    { id: 'C1', name: 'A', startDate: '2026-08-01', monthlyRetainer: 1000, status: 'Active' } as Client,
    { id: 'C2', name: 'B', startDate: '2026-11-10', monthlyRetainer: 500, status: 'Active' } as Client,
    { id: 'C3', name: 'C', startDate: '2026-05-01', monthlyRetainer: 800, status: 'Churned' } as Client,
  ];
  eq(mrrOnDate(clients, '2026-10-31'), 1000, 'MRR before C2 started');
  const f = mrrForecast(clients, TODAY, [
    { label: 'M6', value: 3000 },
    { label: 'Done', value: 1000 },
  ]);
  eq(f.current, 1500, 'current MRR');
  eq(Math.round(f.monthlyPace), 167, 'pace = (1500 - 1000) / 3 months');
  eq([f.goals[0].monthsToGo, f.goals[0].clientsNeeded, f.goals[0].projectedMonth], [9, 2, '2027-09'], 'M6 projection');
  eq(f.goals[1].reached, true, 'reached goal');
});

runner.test('4.2: SOP streak counts consecutive fully completed days', () => {
  const full = [1, 2, 3, 4, 5];
  const history = [
    { date: '2026-12-14', completed: full },
    { date: '2026-12-13', completed: full },
    { date: '2026-12-12', completed: [1, 2] },
    { date: '2026-12-11', completed: full },
  ];
  eq(sopStreak(history, TODAY, 5), 2, 'today unfinished → streak through yesterday');
  eq(sopStreak([{ date: TODAY, completed: full }, ...history], TODAY, 5), 3, 'today finished');
});

// -------------------------------------------------------------------------
// 5. SOP API
// -------------------------------------------------------------------------
const sopStore: Array<{ userId: string; date: string; completed: number[] }> = [];
(LeadGenSopLogModel as any).updateOne = async (filter: any, update: any, opts: any) => {
  const row = sopStore.find((r) => r.userId === filter.userId && r.date === filter.date);
  if (row) row.completed = update.$set.completed;
  else if (opts?.upsert) sopStore.push({ ...filter, completed: update.$set.completed });
  return { acknowledged: true };
};
(LeadGenSopLogModel as any).find = (filter: any) => {
  const rows = sopStore.filter((r) => r.userId === filter.userId && r.date >= filter.date.$gte);
  const chain: any = {
    select: () => chain,
    sort: () => chain,
    limit: () => chain,
    lean: async () => rows.map(({ date, completed }) => ({ date, completed })),
  };
  return chain;
};

const tokenFor = (id: string, role: string) =>
  generateAuthToken({ id, email: `${id}@mock.com`, role, sessionId: 'session_mock_valid_123' });

const put = async (token: string | null, body: unknown) =>
  (await putSop(
    new Request('http://localhost:3000/api/lead-gen/sop', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    })
  ))!;

runner.test('5.1: SOP API requires auth and blocks viewers from writing', async () => {
  const anon = await put(null, { date: TODAY, completed: [1] });
  if (anon.status !== 401) throw new Error(`Expected 401 for anonymous, got ${anon.status}`);

  const viewer = await put(await tokenFor('u_v', 'viewer'), { date: TODAY, completed: [1] });
  if (viewer.status !== 403) throw new Error(`Expected 403 for viewer, got ${viewer.status}`);
});

runner.test('5.2: SOP API validates input', async () => {
  const token = await tokenFor('user_mock_001', 'editor');
  for (const body of [
    { date: '15-12-2026', completed: [1] },
    { date: TODAY, completed: [0] },
    { date: TODAY, completed: [6] },
    { date: TODAY, completed: ['1'] },
    { date: TODAY, completed: { $gt: 1 } },
  ]) {
    const res = await put(token, body);
    if (res.status !== 400) throw new Error(`Expected 400 for ${JSON.stringify(body)}, got ${res.status}`);
  }
});

runner.test('5.3: SOP API saves per user and de-duplicates steps', async () => {
  const editor = await tokenFor('user_mock_001', 'editor');
  const admin = await tokenFor('user_admin_001', 'admin');

  const res = await put(editor, { date: TODAY, completed: [3, 1, 3] });
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  eq((await res.json()).completed, [1, 3], 'sorted unique steps');
  await put(admin, { date: TODAY, completed: [5] });

  const read = (await getSop(
    new Request('http://localhost:3000/api/lead-gen/sop?from=2026-12-01', { headers: { Authorization: `Bearer ${editor}` } })
  ))!;
  eq((await read.json()).days, [{ date: TODAY, completed: [1, 3] }], "editor sees only their own checklist");
});

runner.run();
