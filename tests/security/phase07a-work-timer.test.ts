/**
 * Phase 07A: One work timer for everyone, and the owner's team page
 *
 * Verifies:
 * 1. Time comes from start and end, not from ticks: other apps, sleeping tabs and reloads change nothing.
 * 2. Long silence or an idle computer is not counted until the person answers, and both answers work.
 * 3. Work past midnight lands on the right day where the person is.
 * 4. Stopping saves once, also when it is pressed twice or fails halfway.
 * 5. Everyone reaches only their own timer; only the owner sees the team; read-only accounts cannot track.
 * 6. Entries from before this timer keep their values and their day.
 *
 * All people here are invented. Run via: npx tsx tests/security/phase07a-work-timer.test.ts
 */

import { mockUserStore, mockSessionStore } from './test-env';
import DailyTask from '../../models/DailyTask';
import { Project } from '../../models/Project';
import { SystemSettings } from '../../models/SystemSettings';
import TimeLog from '../../models/TimeLog';
import User from '../../models/User';
import WorkPicture from '../../models/WorkPicture';
import WorkTimer from '../../models/WorkTimer';
import { GET, POST } from '../../app/api/work-timer/route';
import { GET as TEAM } from '../../app/api/work-timer/team/route';
import { generateAuthToken } from '../../lib/auth';
import { startTimer, stopTimer, teamTime, timerEvent } from '../../lib/workTimer/server';
import {
  applyEvent, clockTime, countedSeconds, cutSegments, dayKey, keptAwayMs, newTimerState, splitByDay, weekDays, countedSegments, safeTimeZone,
  type TimerState,
} from '../../lib/workTimer/time';
import { navGroupsFor } from '../../components/layout/navigation';
import { memModel } from './helpers/mem-model';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\nPhase 07A: Work Timer\n');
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

const runner = new TestRunner();
const eq = (actual: unknown, expected: unknown, what = 'value') => {
  const [a, b] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== b) throw new Error(`${what}: expected ${b}, got ${a}`);
};
const ok = (cond: unknown, what: string) => {
  if (!cond) throw new Error(what);
};

const MIN = 60_000;
const HOUR = 60 * MIN;
const DHAKA = 'Asia/Dhaka';
/** A moment in Dhaka (UTC+6) */
const dhaka = (day: string, time: string) => Date.parse(`${day}T${time}:00+06:00`);
/** Heartbeats every minute, as an open tab sends them */
const alive = (t: TimerState, from: number, to: number) => {
  for (let at = from; at <= to; at += MIN) t = applyEvent(t, { type: 'touch' }, at);
  return t;
};

const logs = memModel(TimeLog, 'timelogs', { unique: ['_id'] });
const timers = memModel(WorkTimer, 'worktimers', { unique: ['_id'] });
const projects = memModel(Project, 'projects');
const settings = memModel(SystemSettings, 'settings');
memModel(WorkPicture, 'workpictures');
memModel(DailyTask, 'dailytasks');
(User as any).find = () => {
  const c: any = { select: () => c, lean: async () => Object.values(mockUserStore).filter((u: any) => String(u._id).startsWith('aaaa')) };
  return c;
};

const ANIKA = 'aaaaaaaaaaaaaaaaaaaaaa01';
const RAFI = 'aaaaaaaaaaaaaaaaaaaaaa02';
const BOSS = 'aaaaaaaaaaaaaaaaaaaaaa03';
const GUEST = 'aaaaaaaaaaaaaaaaaaaaaa04';
const ADMIN = 'aaaaaaaaaaaaaaaaaaaaaa05';
for (const [id, name, role] of [[ANIKA, 'Anika Sample', 'editor'], [RAFI, 'Rafi Sample', 'marketplace_team'], [BOSS, 'Boss Sample', 'owner'], [GUEST, 'Guest Sample', 'viewer'], [ADMIN, 'Admin Sample', 'admin']]) {
  mockUserStore[id] = { _id: id, name, email: `${name.split(' ')[0].toLowerCase()}@example.test`, role, tokenVersion: 0 };
  mockSessionStore[`s_${id}`] = { sessionId: `s_${id}`, isValid: true, userId: id };
}
const reset = () => {
  logs.length = timers.length = projects.length = settings.length = 0;
};

async function request(userId: string, body?: object, query = '', handler: (r: Request) => Promise<Response> = body ? POST : GET) {
  const u = mockUserStore[userId];
  const token = await generateAuthToken({ id: userId, email: u.email, role: u.role, sessionId: `s_${userId}`, tokenVersion: 0 } as any);
  const res = await handler(new Request(`http://localhost/api/work-timer${query}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }));
  return { status: res.status, body: await res.json() };
}

// ── Rules ────────────────────────────────────────────────────────────────────

runner.test('cutting a piece out of running and finished stretches', () => {
  eq(cutSegments([{ start: 0, end: 100 }], 20, 30), [{ start: 0, end: 20 }, { start: 30, end: 100 }], 'middle');
  eq(cutSegments([{ start: 0, end: 100 }], -5, 40), [{ start: 40, end: 100 }], 'front');
  eq(cutSegments([{ start: 0, end: null }], 20, 30), [{ start: 0, end: 20 }, { start: 30, end: null }], 'still running');
  eq(cutSegments([{ start: 0, end: 10 }, { start: 20, end: 30 }], 5, 25), [{ start: 0, end: 5 }, { start: 25, end: 30 }], 'across a pause');
  eq(cutSegments([{ start: 0, end: 10 }], 0, 10), [], 'everything');
});

runner.test('an hour in another app counts as an hour, however few signs of life came through', () => {
  const t0 = dhaka('2026-03-10', '10:00');
  const slow = [5, 14, 22, 31, 40, 49, 58].reduce((t, m) => applyEvent(t, { type: 'touch' }, t0 + m * MIN), newTimerState(t0));
  eq(countedSeconds(slow, t0 + HOUR), 3600);
});

runner.test('pauses are not counted', () => {
  const t0 = dhaka('2026-03-10', '10:00');
  let t = alive(newTimerState(t0), t0, t0 + 20 * MIN);
  t = applyEvent(t, { type: 'pause' }, t0 + 20 * MIN);
  eq(countedSeconds(t, t0 + 3 * HOUR), 1200, 'while paused');
  t = applyEvent(t, { type: 'resume' }, t0 + 3 * HOUR);
  eq(t.away.length, 0, 'a pause is no reason for a question');
  eq(countedSeconds(t, t0 + 3 * HOUR + 5 * MIN), 1500, 'after resume');
});

runner.test('closed ERP: waits for an answer, then counts or drops exactly that time', () => {
  const t0 = dhaka('2026-03-10', '10:00');
  const before = alive(newTimerState(t0), t0, t0 + 30 * MIN);
  eq(countedSeconds(before, t0 + 90 * MIN), 1800, 'nobody vouches for it yet');
  const back = applyEvent(before, { type: 'touch' }, t0 + 90 * MIN);
  eq(back.away, [{ from: t0 + 30 * MIN, to: t0 + 90 * MIN, kind: 'closed', answer: null }]);
  eq(countedSeconds(back, t0 + 95 * MIN), 35 * 60, 'still open');
  const kept = applyEvent(back, { type: 'answer', from: t0 + 30 * MIN, keep: true }, t0 + 91 * MIN);
  eq(countedSeconds(kept, t0 + 95 * MIN), 95 * 60, 'kept');
  eq(keptAwayMs(countedSegments(kept, t0 + 95 * MIN), kept.away), HOUR, 'the owner sees how much was kept');
  const removed = applyEvent(back, { type: 'answer', from: t0 + 30 * MIN, keep: false }, t0 + 91 * MIN);
  eq(countedSeconds(removed, t0 + 95 * MIN), 35 * 60, 'removed');
});

runner.test('idle computer: stops counting at once, asks on return, forgets short breaks', () => {
  const t0 = dhaka('2026-03-10', '10:00');
  let t = alive(newTimerState(t0), t0, t0 + 40 * MIN);
  t = applyEvent(t, { type: 'touch', idleSince: t0 + 30 * MIN }, t0 + 40 * MIN);
  t = applyEvent(t, { type: 'touch' }, t0 + 45 * MIN);
  eq(countedSeconds(t, t0 + 50 * MIN), 1800, 'a second tab that cannot tell does not end the idle state');
  const back = applyEvent(t, { type: 'touch', idleSince: null }, t0 + 60 * MIN);
  eq(back.away, [{ from: t0 + 30 * MIN, to: t0 + 60 * MIN, kind: 'idle', answer: null }]);
  eq(applyEvent(back, { type: 'touch', idleSince: null }, t0 + 60 * MIN).away.length, 1, 'asked once');
  const short = applyEvent(applyEvent(alive(newTimerState(t0), t0, t0 + 40 * MIN), { type: 'touch', idleSince: t0 + 40 * MIN }, t0 + 40 * MIN), { type: 'touch', idleSince: null }, t0 + 45 * MIN);
  eq(short.away.length, 0, 'locked for five minutes');
  eq(countedSeconds(short, t0 + 45 * MIN), 45 * 60);
});

runner.test('an idle time before the session cannot reach back into it', () => {
  const t0 = dhaka('2026-03-10', '10:00');
  const t = applyEvent(newTimerState(t0), { type: 'touch', idleSince: t0 - 5 * HOUR }, t0 + MIN);
  eq(t.idleSince, t0);
});

runner.test('stop asks first when time away is open', () => {
  const t0 = dhaka('2026-03-10', '10:00');
  const t = applyEvent(alive(newTimerState(t0), t0, t0 + 30 * MIN), { type: 'end' }, t0 + 5 * HOUR);
  eq(t.endedAt, null);
  const done = applyEvent(applyEvent(t, { type: 'answer', from: t0 + 30 * MIN, keep: false }, t0 + 5 * HOUR), { type: 'end' }, t0 + 5 * HOUR);
  eq(countedSeconds(done, t0 + 9 * HOUR), 1800);
});

runner.test('days follow the clock of the person', () => {
  const start = dhaka('2026-03-10', '23:30');
  eq(splitByDay([{ start, end: start + 2 * HOUR }], DHAKA).map((d) => [d.day, d.seconds]), [['2026-03-10', 1800], ['2026-03-11', 5400]]);
  const early = dhaka('2026-03-11', '02:00');
  eq([dayKey(early, DHAKA), clockTime(early, DHAKA), clockTime(dhaka('2026-03-11', '00:05'), DHAKA)], ['2026-03-11', '02:00', '00:05'], 'early morning');
  // 23-hour day in Austin when the clocks change
  const austin = Date.parse('2026-03-08T00:00:00-06:00');
  eq(splitByDay([{ start: austin, end: austin + 24 * HOUR }], 'America/Chicago').map((d) => [d.day, d.seconds / 3600]), [['2026-03-08', 23], ['2026-03-09', 1]]);
  eq(weekDays('2026-03-15'), ['2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14', '2026-03-15'], 'Sunday ends the week');
  eq([safeTimeZone('Not/AZone'), safeTimeZone(null)], [DHAKA, DHAKA]);
});

// ── Saving ───────────────────────────────────────────────────────────────────

runner.test('start takes the project from the database and the rate the person set', async () => {
  reset();
  projects.push({ _id: 'bbbbbbbbbbbbbbbbbbbbbb01', title: 'Sample Website', hourlyRate: 40 });
  eq((await startTimer(ANIKA, { project: 'spoofed name', projectId: 'bbbbbbbbbbbbbbbbbbbbbb01', task: '  Header   design ', timeZone: DHAKA })).project, 'Sample Website');
  eq([timers[0].hourlyRate, timers[0].task, timers[0].billable], [40, 'Header design', true]);
  timers.length = 0;
  settings.push({ key: `project_hourly_rates_${ANIKA}`, value: { 'Sample Website': 55 } });
  eq((await startTimer(ANIKA, { project: 'Sample Website', task: 'x' })).hourlyRate, 55, 'own rate wins');
  timers.length = 0;
  eq((await startTimer(ANIKA, { project: 'General', task: 'Team call' })).billable, false, 'no project is not billed');
});

runner.test('a second start does not touch the running timer', async () => {
  reset();
  await startTimer(ANIKA, { project: 'A', task: 'first' });
  const second = await request(ANIKA, { action: 'start', project: 'B', task: 'second' });
  eq([second.status, timers.length, timers[0].task], [409, 1, 'first']);
});

runner.test('stop saves one entry per day, tied to the session, once', async () => {
  reset();
  const t0 = dhaka('2026-03-10', '23:00');
  const { sessionId } = await startTimer(ANIKA, { project: 'Sample Website', task: 'Late work', timeZone: DHAKA }, t0);
  for (let m = 5; m <= 120; m += 5) await timerEvent(ANIKA, sessionId, { type: 'touch' }, t0 + m * MIN);
  const [a, b] = await Promise.all([stopTimer(ANIKA, sessionId, t0 + 2 * HOUR), stopTimer(ANIKA, sessionId, t0 + 2 * HOUR + 300)]);
  ok([a, b].some((r) => r.status === 'saved'), 'saved');
  eq(logs.map((l) => [l.day, l.startTime, l.endTime, l.durationSeconds, l.source, l.sessionId === sessionId]), [
    ['2026-03-10', '23:00', '00:00', 3600, 'timer', true],
    ['2026-03-11', '00:00', '01:00', 3600, 'timer', true],
  ]);
  eq(logs.map((l) => l.date.toISOString()), ['2026-03-10T00:00:00.000Z', '2026-03-11T00:00:00.000Z']);
  eq([timers.length, (await stopTimer(ANIKA, sessionId)).status], [0, 'none']);
});

runner.test('a save that fails halfway can be repeated without double time', async () => {
  reset();
  const t0 = dhaka('2026-03-10', '23:00');
  const { sessionId } = await startTimer(ANIKA, { project: 'P', task: 'T', timeZone: DHAKA }, t0);
  for (let m = 5; m <= 120; m += 5) await timerEvent(ANIKA, sessionId, { type: 'touch' }, t0 + m * MIN);
  const create = (TimeLog as any).create;
  let calls = 0;
  (TimeLog as any).create = async (d: any) => {
    if (++calls === 2) throw new Error('connection lost');
    return create(d);
  };
  let failed = false;
  await stopTimer(ANIKA, sessionId, t0 + 2 * HOUR).catch(() => (failed = true));
  (TimeLog as any).create = create;
  eq([failed, logs.length, timers.length], [true, 1, 1], 'nothing is lost');
  const team = await teamTime({ timeZone: DHAKA, week: '2026-03-10' }, t0 + 3 * HOUR);
  eq(Object.values(team.members.find((m) => m.id === ANIKA)!.days), [3600, 3600], 'and nothing is shown twice');
  await stopTimer(ANIKA, sessionId, t0 + 8 * HOUR);
  eq([logs.map((l) => l.durationSeconds), timers.length], [[3600, 3600], 0], 'the late second try keeps the first end');
});

runner.test('under a minute is not saved', async () => {
  reset();
  const { sessionId } = await startTimer(ANIKA, { project: 'P', task: 'T' }, 1000);
  eq([(await stopTimer(ANIKA, sessionId, 50_000)).status, logs.length, timers.length], ['too-short', 0, 0]);
});

// ── Who may do and see what ──────────────────────────────────────────────────

runner.test('everyone reaches only their own timer', async () => {
  reset();
  const { sessionId } = await startTimer(ANIKA, { project: 'P', task: 'Private work' });
  for (const action of ['pause', 'stop', 'discard', 'task']) {
    const r = await request(RAFI, { action, sessionId, userId: ANIKA, task: 'changed' });
    eq([r.status, r.body.timer], [200, null], action);
  }
  eq([timers.length, timers[0].task, timers[0].segments.length, timers[0].segments[0].end], [1, 'Private work', 1, null], 'untouched');
  eq((await request(RAFI)).body.timer, null);
  eq((await request(ANIKA)).body.timer.task, 'Private work');
});

runner.test('no session, no timer; read-only accounts cannot track', async () => {
  reset();
  eq((await POST(new Request('http://localhost/api/work-timer', { method: 'POST', body: '{}' }))).status, 401);
  eq((await TEAM(new Request('http://localhost/api/work-timer/team'))).status, 401);
  eq([(await request(GUEST, { action: 'start', project: 'P', task: 'T' })).status, timers.length], [403, 0]);
});

runner.test('only the owner opens the team page', async () => {
  reset();
  for (const id of [ANIKA, RAFI, GUEST, ADMIN]) eq((await request(id, undefined, '/team', TEAM)).status, 403, mockUserStore[id].role);
  const own = await request(BOSS, undefined, '/team?tz=Asia/Dhaka', TEAM);
  eq(own.status, 200);
  ok(!JSON.stringify(own.body).includes('@example.test'), 'no addresses in the answer');
  const sees = (role: string) => navGroupsFor(role).flatMap((g) => g.items).some((i) => i.href === '/timesheets/team');
  eq(['owner', 'admin', 'editor', 'marketplace_team', 'viewer'].map(sees), [true, false, false, false, false], 'menu');
  ok(navGroupsFor('marketplace_team').flatMap((g) => g.items).some((i) => i.href === '/timesheets'), 'every member finds their own hours');
});

runner.test('team page: who does what now, today and this week, old entries included', async () => {
  reset();
  const now = dhaka('2026-03-11', '02:30');
  // From before this timer: no day, no source, saved at midnight UTC or at midnight of a computer in Dhaka.
  logs.push(
    { _id: 'cccccccccccccccccccccc01', userId: RAFI, project: 'Old', task: 'Before', date: new Date('2026-03-09T00:00:00Z'), startTime: '09:00', endTime: '10:00', durationSeconds: 3600 },
    { _id: 'cccccccccccccccccccccc02', userId: RAFI, project: 'Old', task: 'Office PC', date: new Date('2026-03-09T18:00:00Z'), startTime: '09:00', endTime: '09:30', durationSeconds: 1800 },
    { _id: 'cccccccccccccccccccccc03', userId: RAFI, project: 'Old', task: 'Last week', date: new Date('2026-03-08T00:00:00Z'), startTime: '09:00', endTime: '10:00', durationSeconds: 3600 },
    { _id: 'cccccccccccccccccccccc04', userId: RAFI, project: 'P', task: 'By hand', date: new Date('2026-03-11T00:00:00Z'), day: '2026-03-11', source: 'manual', startTime: '01:00', endTime: '01:15', durationSeconds: 900 }
  );
  const { sessionId } = await startTimer(ANIKA, { project: 'P', task: 'Night work', timeZone: DHAKA }, now - 3 * HOUR);
  for (let m = 5; m <= 180; m += 5) await timerEvent(ANIKA, sessionId, { type: 'touch' }, now - 3 * HOUR + m * MIN);
  const team = await teamTime({ timeZone: DHAKA }, now);
  eq([team.today, team.days[0], team.days[6]], ['2026-03-11', '2026-03-09', '2026-03-15']);
  const [first] = team.members;
  eq([first.name, first.status, first.now!.task, first.now!.seconds], ['Anika Sample', 'working', 'Night work', 3 * 3600]);
  eq(first.days, { '2026-03-10': 1800, '2026-03-11': 9000 }, 'split at midnight while running');
  const rafi = team.members.find((m) => m.id === RAFI)!;
  eq([rafi.status, rafi.days['2026-03-09'], rafi.days['2026-03-10'], rafi.days['2026-03-11']], ['off', 3600, 1800, 900]);
  eq(rafi.entries.map((e) => !!e.manual), [true, false, false], 'old entries are not called typed in');
  ok(!team.members.some((m) => m.id === GUEST), 'read-only accounts are left out');
  eq((await teamTime({ timeZone: DHAKA }, now + HOUR)).members[0].status, 'unseen', 'silent for an hour');
  eq(logs[0].day, undefined, 'reading changes nothing');
});

void runner.run();
