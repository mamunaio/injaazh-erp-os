/**
 * Phase 06D: LinkedIn numbers, today's messages and automatic Daily Log counts
 *
 * Verifies:
 * 1. Each step counts once per prospect, on the day it was first reached, and corrections take it back.
 * 2. Records from before steps existed: what they prove is used, but no day is made up.
 * 3. The LinkedIn funnel follows the people invited in a period.
 * 4. Email rates never include LinkedIn; replies synced from the Outreach Hub are never counted twice.
 * 5. Today's message queue, missing dates and the dates suggested for them.
 * 6. The API: steps recorded by the server, undo, several dates at once, read-only accounts.
 *
 * All people here are invented. Run via: npx tsx tests/security/phase06d-leadgen-daily-work.test.ts
 */

import './test-env';
import { LeadGenDailyLogModel, LeadGenProspectModel } from '../../models/leadGen';
import { PATCH } from '../../app/api/lead-gen/prospects/route';
import { PUT } from '../../app/api/lead-gen/prospects/[id]/route';
import { generateAuthToken } from '../../lib/auth';
import { statusPatch } from '../../lib/leadGen/channels';
import { activitySeries, getRange, outreachTotals } from '../../lib/leadGen/dashboardMetrics';
import {
  autoDailyLogs,
  linkedInFunnel,
  messageQueue,
  recordSteps,
  sentPatch,
  suggestedFollowUp,
  undoPatch,
  withoutDate,
} from '../../lib/leadGen/steps';
import { syncOutreachToLeadGen } from '../../lib/outreach/leadGenSync';
import type { DailyLog, Prospect, ProspectStatus } from '../../types/leadGen';
import { memModel } from './helpers/mem-model';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\nPhase 06D: Lead Gen Daily Work\n');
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
    console.log(`\nResults: ${this.passed} passed, ${this.failed} failed out of ${this.tests.length} tests.\n`);
    process.exit(this.failed > 0 ? 1 : 0);
  }
}

function eq(actual: unknown, expected: unknown, label: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}\n       expected: ${e}\n       actual:   ${a}`);
}

const runner = new TestRunner();
const DAY1 = '2026-12-22';
const DAY2 = '2026-12-23';
const DAY3 = '2026-12-24';

const lead = (id: string, extra: Partial<Prospect> = {}): Prospect =>
  ({ id, company: 'Oak Realty', contactName: id, channel: 'linkedin', status: 'Invite sent', replyTag: 'None', invitedOn: DAY1, ...extra }) as Prospect;
/** Applies a status change the way the app does: the patch from the browser, the steps from the server. */
const move = (p: Prospect, status: ProspectStatus, day: string): Prospect => {
  const patch = statusPatch(p, status, day);
  return { ...p, ...patch, steps: recordSteps(p, patch, day) ?? p.steps };
};
const tag = (p: Prospect, replyTag: Prospect['replyTag'], day: string): Prospect => ({
  ...p, replyTag, steps: recordSteps(p, { replyTag }, day) ?? p.steps,
});
/** Daily rows as [date, channel, invites, accepted, messages, replies, positive, audits, calls]. */
const rows = (prospects: Prospect[]) =>
  autoDailyLogs(prospects).map((r) => [r.date, r.channel, r.invites, r.accepted, r.messages, r.replies, r.positiveReplies, r.auditsSent, r.callsBooked]);

runner.test('1.1: a lead moving through the steps is counted on each day', () => {
  let p = lead('Alex');
  p = move(p, 'Connected', DAY2);
  p = move(p, 'Message sent', DAY2);
  p = move(p, 'Reply received', DAY3);
  p = tag(p, 'Positive', DAY3);
  p = move(p, 'Call booked', DAY3);
  eq(rows([p]), [
    [DAY3, 'linkedin', 0, 0, 0, 1, 1, 0, 1],
    [DAY2, 'linkedin', 0, 1, 1, 0, 0, 0, 0],
    [DAY1, 'linkedin', 1, 0, 0, 0, 0, 0, 0],
  ], 'rows');
});

runner.test('1.2: back and forth never counts twice', () => {
  let p = move(lead('Alex'), 'Reply received', DAY2);
  p = move(p, 'Message sent', DAY2);
  p = move(p, 'Reply received', DAY3);
  p = move(p, 'Message sent', DAY3);
  eq(rows([p]), [[DAY2, 'linkedin', 0, 1, 1, 1, 0, 0, 0], [DAY1, 'linkedin', 1, 0, 0, 0, 0, 0, 0]], 'first days kept');
});

runner.test('1.3: a wrong status or reply that is put right leaves no count behind', () => {
  let p = move(lead('Alex'), 'Call booked', DAY2);
  p = move(p, 'Invite sent', DAY2);
  eq(rows([p]), [[DAY1, 'linkedin', 1, 0, 0, 0, 0, 0, 0]], 'status');
  let q = move(lead('Bo'), 'Connected', DAY2);
  q = tag(tag(q, 'Neutral', DAY2), 'None', DAY2);
  eq(q.steps, { accepted: DAY2 }, 'reply tag');
});

runner.test('1.4: closing a lead keeps what happened, and proves nothing new', () => {
  const p = move(move(lead('Alex'), 'Connected', DAY2), 'Lost', DAY3);
  eq(p.steps, { accepted: DAY2 }, 'lost after accepting');
  eq(move(lead('Bo'), 'Lost', DAY3).steps, {}, 'lost while waiting');
});

runner.test('2.1: an older record keeps its steps when it moves on, without a made-up day', () => {
  const old = lead('Alex', { status: 'Message sent' });
  eq(rows([old]), [[DAY1, 'linkedin', 1, 0, 0, 0, 0, 0, 0]], 'only the invitation has a day');
  const moved = move(old, 'Reply received', DAY3);
  eq(moved.steps, { accepted: 'undated', messaged: 'undated', replied: DAY3 }, 'steps');
  eq(rows([moved])[0], [DAY3, 'linkedin', 0, 0, 0, 1, 0, 0, 0], 'only the reply counts today');
  eq(linkedInFunnel([moved], { start: DAY1, end: DAY3 }).messaged, 1, 'still messaged in the funnel');
});

runner.test('3.1: the funnel follows the people invited in the period', () => {
  const people = [
    ...Array.from({ length: 8 }, (_, i) => lead(`Waiting ${i}`)),
    lead('Accepted', { status: 'Message sent' }),
    tag(move(lead('Replied'), 'Reply received', DAY3), 'Positive', DAY3),
    lead('Before', { invitedOn: '2026-10-01', status: 'Connected' }),
    lead('Undated', { invitedOn: '', status: 'Connected' }),
    lead('Not invited', { invitedOn: '', status: 'New' }),
    { ...lead('Email'), channel: 'email', status: 'Reply received' } as Prospect,
  ];
  eq(linkedInFunnel(people, { start: '2026-12-01', end: DAY3 }),
    { invited: 10, accepted: 2, messaged: 1, replied: 1, positive: 1, called: 0, waiting: 8, undated: 1 }, 'period');
  eq(linkedInFunnel(people, { start: null, end: DAY3 }).invited, 12, 'all time');
  eq(linkedInFunnel([], { start: null, end: DAY3 }).invited, 0, 'nobody');
});

runner.test('4.1: LinkedIn replies stay out of the email reply rate', () => {
  const emails = { id: 'L', date: DAY2, emailsSent: 100, bounced: 0, replies: 2, positiveReplies: 0, auditsSent: 0, callsBooked: 0 } as DailyLog;
  const logs = [emails, ...autoDailyLogs([move(lead('Alex'), 'Reply received', DAY2)])];
  const range = getRange('7d', DAY3).current;
  const totals = outreachTotals(logs, range);
  eq([totals.sent, totals.replies, totals.replyRate], [100, 2, 2], 'email totals');
  const days = activitySeries(logs, range, null);
  eq(days.slice(-3).map((d) => [d.sent, d.invites, d.replies]), [[0, 1, 0], [100, 0, 3], [0, 0, 0]], 'activity shows both');
});

const prospects = memModel(LeadGenProspectModel, 'prospect');
const dailyLogs = memModel(LeadGenDailyLogModel, 'dailylog');
const reset = async () => {
  prospects.length = 0;
  dailyLogs.length = 0;
  await (LeadGenProspectModel as any).create({ id: 'mail', company: 'Arctic Air', businessEmail: 'hi@arctic.test', status: 'Email 1 sent', replyTag: 'None' });
  await (LeadGenProspectModel as any).create(lead('lead'));
  await (LeadGenProspectModel as any).create(lead('lead2'));
};
const stored = (id: string) => prospects.find((p) => p.id === id) as Prospect;
const replied = () => syncOutreachToLeadGen({ recipient: { sourceType: 'lead_gen_prospect', sourceId: 'mail', email: 'x@y.test' } as any, eventType: 'replied' });
const allReplies = () =>
  [...(dailyLogs as unknown as DailyLog[]), ...autoDailyLogs(prospects as unknown as Prospect[])].reduce((n, l) => n + l.replies, 0);

runner.test('4.2: one email reply is one reply, whoever notices it first', async () => {
  await reset();
  await replied();
  eq([dailyLogs[0].replies, stored('mail').replySynced, allReplies()], [1, true, 1], 'inbox first');
  await call('mail', { status: 'Audit sent' });
  await call('mail', { status: 'Reply received' });
  eq(allReplies(), 1, 'then changed by hand');

  await reset();
  await call('mail', { status: 'Reply received' });
  eq(allReplies(), 1, 'by hand');
  await replied();
  eq([dailyLogs.length, allReplies()], [0, 1], 'then the inbox');
});

runner.test('5.1: the queue holds people owed a message today, most urgent first', () => {
  const people = [
    lead('Nudge due', { status: 'Message sent', nextFollowUp: DAY3 }),
    lead('Nudge later', { status: 'Message sent', nextFollowUp: '2026-12-30' }),
    lead('Accepted', { status: 'Connected' }),
    lead('Snoozed', { status: 'Connected', nextFollowUp: '2026-12-30' }),
    lead('Answered', { status: 'Reply received', nextFollowUp: DAY2 }),
    lead('Waiting', { nextFollowUp: DAY3 }),
    { ...lead('Email'), channel: 'email', status: 'Reply received' } as Prospect,
  ];
  eq(messageQueue(people, DAY3).map((p) => p.id), ['Answered', 'Accepted', 'Nudge due'], 'queue');
});

runner.test('5.2: accepting overrides a later check date, and sending sets the next one', () => {
  const p = move(lead('Alex', { nextFollowUp: '2026-12-27' }), 'Connected', DAY3);
  eq(messageQueue([p], DAY3).length, 1, 'in the queue the same day');
  eq(sentPatch(p, DAY3), { status: 'Message sent', lastContact: DAY3, nextFollowUp: '2026-12-29' }, 'first message');
  eq(sentPatch({ ...p, status: 'Reply received' }, DAY3), { lastContact: DAY3, nextFollowUp: '2026-12-27' }, 'an answer keeps the status');
});

runner.test('5.3: only open leads that nothing else shows are listed as undated', () => {
  const people = [
    lead('Waiting'),
    lead('Dated', { nextFollowUp: DAY3 }),
    lead('Accepted', { status: 'Connected' }),
    lead('Messaged', { status: 'Message sent', lastContact: DAY1 }),
    lead('Lost', { status: 'Lost' }),
    { ...lead('Email'), channel: 'email', status: 'Email 1 sent', lastContact: DAY1 } as Prospect,
  ];
  const undated = withoutDate(people, DAY3);
  eq(undated.map((p) => p.id), ['Waiting', 'Messaged', 'Email'], 'list');
  eq(undated.map((p) => suggestedFollowUp(p, DAY3)), ['2026-12-27', '2026-12-27', '2026-12-25'], 'suggested dates');
  eq(suggestedFollowUp(lead('Old', { invitedOn: '2026-10-01' }), DAY3), DAY3, 'never in the past');
});

const tokenFor = (id: string, role: string) =>
  generateAuthToken({ id, email: `${id}@mock.com`, role, sessionId: 'session_mock_valid_123' });
const request = async (method: string, body: unknown, viewer = false) =>
  new Request('http://localhost:3000/api/lead-gen/prospects', {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${await (viewer ? tokenFor('u_v', 'viewer') : tokenFor('user_mock_001', 'editor'))}`,
    },
    body: JSON.stringify(body),
  });
const call = async (id: string, body: unknown, viewer = false) =>
  (await PUT(await request('PUT', body, viewer), { params: Promise.resolve({ id }) }))!;

runner.test('6.1: the server records the step on the day the browser names, and undo takes it back', async () => {
  await reset();
  // Shortly after midnight in Dhaka it is still the day before in UTC.
  const local = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  const before = structuredClone(stored('lead'));
  const res = await call('lead', { ...statusPatch(before, 'Connected', local), today: local });
  const body = await res.json();
  eq([res.status, body.steps ?? body], [200, { accepted: local }], 'recorded');
  await call('lead', { ...undoPatch(before), today: local });
  eq([stored('lead').status, stored('lead').steps], ['Invite sent', {}], 'undone');
  eq('today' in stored('lead') || 'undo' in stored('lead'), false, 'nothing extra stored');
});

runner.test('6.2: steps cannot be sent along with an ordinary save, and a wild date is ignored', async () => {
  await reset();
  await call('lead', { city: 'Austin', steps: { called: DAY1 }, replySynced: true });
  eq([stored('lead').steps, stored('lead').replySynced], [undefined, undefined], 'ignored');
  await call('lead', { status: 'Connected', today: '2020-01-01' });
  eq(stored('lead').steps, { accepted: new Date().toISOString().slice(0, 10) }, 'server day');
});

runner.test('6.3: several dates are set in one request; bad input and viewers are refused', async () => {
  await reset();
  const updates = [{ id: 'lead', nextFollowUp: '2026-12-27' }, { id: 'lead2', nextFollowUp: '2026-12-28' }, { id: 'gone', nextFollowUp: DAY3 }];
  const res = (await PATCH(await request('PATCH', { updates })))!;
  eq([res.status, await res.json()], [200, { updated: 2 }], 'saved');
  eq([stored('lead').nextFollowUp, stored('lead2').nextFollowUp], ['2026-12-27', '2026-12-28'], 'dates');
  for (const bad of [{}, { updates: [] }, { updates: [{ id: 'lead', nextFollowUp: 'soon' }] }, { updates: [{ id: { $ne: '' }, nextFollowUp: DAY3 }] }]) {
    eq((await PATCH(await request('PATCH', bad)))!.status, 400, JSON.stringify(bad));
  }
  eq((await PATCH(await request('PATCH', { updates }, true)))!.status, 403, 'viewer, dates');
  eq((await call('lead', { status: 'Connected' }, true)).status, 403, 'viewer, status');
});

runner.test('6.4: the database schema keeps the steps, an empty set included', () => {
  const doc = (steps: unknown) => new LeadGenProspectModel(lead('x', { steps } as any) as any);
  eq(doc({ accepted: DAY1, replied: 'undated' }).toObject().steps, { accepted: DAY1, replied: 'undated' }, 'steps');
  eq(doc(undefined).toObject().steps, undefined, 'older records stay as they are');
  // What Mongoose would send for an undo.
  const query: any = new (LeadGenProspectModel as any).Query({}, {}, LeadGenProspectModel, LeadGenProspectModel.collection);
  const cast = query._castUpdate({ $set: { status: 'Invite sent', steps: {} } });
  eq(JSON.parse(JSON.stringify(cast.$set.steps ?? null)), {}, 'undo clears the steps');
});

runner.run();
