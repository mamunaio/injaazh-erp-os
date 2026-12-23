/**
 * Phase 06A: Prospects Focus queue
 *
 * The Focus view decides which prospect to show next, so its grouping and order are pinned here.
 *
 * Verifies:
 * 1. Each prospect lands in the right group for its follow-up date and status.
 * 2. The list runs overdue, today, tomorrow, later, no date, closed.
 * 3. "Contacted, show next" moves to the next open prospect and never to a closed one.
 * 4. Dates read correctly across months, years and unreadable values.
 *
 * Run via: npx tsx tests/security/phase06a-prospects-focus.test.ts
 */

import { daysUntil, dueLabel, focusGroup, nextInQueue, sortByFollowUp, stageIndex } from '../../lib/leadGen/focusQueue';
import type { Prospect, ProspectStatus } from '../../types/leadGen';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\nPhase 06A: Prospects Focus Queue\n');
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
    if (this.failed > 0) process.exit(1);
  }
}

function assertEqual(actual: unknown, expected: unknown, message: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${message}\n       expected: ${e}\n       actual:   ${a}`);
}

const TODAY = '2026-12-23';

function prospect(id: string, nextFollowUp: string, status: ProspectStatus = 'New'): Prospect {
  return {
    id, company: `Company ${id}`, city: '', state: '', website: '', businessEmail: `${id}@example.com`,
    emailVerified: 'Pending', mapsRank: '', reviewCount: 0, rating: 0, gap: '', screenshotLink: '',
    status, replyTag: 'None', nextFollowUp, notes: '',
  } as Prospect;
}

const runner = new TestRunner();

runner.test('1.1: follow-up dates fall into the right group', () => {
  const group = (date: string) => focusGroup(prospect('x', date), TODAY);
  assertEqual(
    ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '', 'soon'].map(group),
    ['late', 'today', 'tomorrow', 'later', 'unscheduled', 'unscheduled'],
    'groups by date'
  );
});

runner.test('1.2: Won, Lost and Suppressed are closed, even with an old follow-up date', () => {
  const statuses: ProspectStatus[] = ['Won', 'Lost', 'Suppressed'];
  assertEqual(statuses.map((s) => focusGroup(prospect('x', '2026-12-01', s), TODAY)), ['closed', 'closed', 'closed'], 'closed group');
});

runner.test('2.1: the list runs oldest overdue first and closed last, without changing its input', () => {
  const input = [
    prospect('won', '2026-12-20', 'Won'), prospect('none', ''), prospect('later', '2027-01-04'),
    prospect('today', '2026-12-23'), prospect('late2', '2026-12-21'), prospect('late1', '2026-12-10'),
    prospect('tomorrow', '2026-12-24'),
  ];
  const before = input.map((p) => p.id);
  assertEqual(sortByFollowUp(input, TODAY).map((p) => p.id), ['late1', 'late2', 'today', 'tomorrow', 'later', 'none', 'won'], 'order');
  assertEqual(input.map((p) => p.id), before, 'input order');
});

runner.test('3.1: the next prospect is the next one down, then back to the top', () => {
  const queue = sortByFollowUp([prospect('a', '2026-12-20'), prospect('b', '2026-12-23'), prospect('c', '2026-12-24')], TODAY);
  assertEqual(['a', 'b', 'c'].map((id) => nextInQueue(queue, id, TODAY)?.id), ['b', 'c', 'a'], 'next');
});

runner.test('3.2: closed prospects are never next, and the last open one has no next', () => {
  const queue = sortByFollowUp([prospect('a', '2026-12-20'), prospect('done', '2026-12-21', 'Won')], TODAY);
  assertEqual(nextInQueue(queue, 'a', TODAY), null, 'nothing left');
  assertEqual(nextInQueue([], 'a', TODAY), null, 'empty queue');
});

runner.test('4.1: days are counted across months and years', () => {
  assertEqual(
    [daysUntil('2027-01-01', TODAY), daysUntil('2026-11-30', TODAY), daysUntil(undefined, TODAY), daysUntil('2026-12-24T18:30:00.000Z', TODAY)],
    [9, -23, null, 1],
    'days'
  );
});

runner.test('4.2: due labels read naturally', () => {
  assertEqual(
    ['2026-12-22', '2026-12-13', '2026-12-23', '2026-12-24', '2026-12-28', '2027-01-04', '2026-09-01', ''].map((d) => dueLabel(d, TODAY)),
    ['1 day late', '10 days late', 'Today', 'Tomorrow', 'Dec 28', 'Jan 4, 2027', 'Sep 1', ''],
    'labels'
  );
  assertEqual(['2026-12-20', '2026-12-23'].map((d) => dueLabel(d, TODAY, true)), ['3 days ago', 'today'], 'past labels');
});

runner.test('4.3: every status has a place on the stage bar, Lost and Suppressed have none', () => {
  const statuses: ProspectStatus[] = ['New', 'Verified', 'Email 1 sent', 'Follow-up 1', 'Follow-up 2', 'Reply received', 'Audit sent', 'Call booked', 'Won', 'Lost', 'Suppressed'];
  assertEqual(statuses.map(stageIndex), [0, 0, 1, 1, 1, 2, 2, 3, 4, -1, -1], 'stages');
});

runner.run();
