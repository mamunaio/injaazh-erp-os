/**
 * Phase 04C: CSV recipient import + suppression backfill
 *
 * Verifies:
 * 1. CSV parsing: quotes, embedded commas/newlines, header mapping, extra
 *    columns as variables, delimiters (comma/semicolon/tab), invalid + duplicate rows.
 * 2. Backfill plan: finds old unsubscribes/bounces in Outreach + Lead Gen,
 *    picks the strongest reason, ignores existing entries, only reads.
 * 3. Backfill apply: adds entries, keeps existing ones, stops queued emails.
 *
 * Run via: npx tsx tests/security/phase04c-outreach-csv-backfill.test.ts
 */

import './test-env';
import { OutreachRecipient, OutreachSuppression } from '../../models/outreach';
import { LeadGenProspectModel } from '../../models/leadGen';
import { parseRecipientCsv, toVariableName } from '../../lib/outreach/csvRecipients';
import { applySuppressionBackfill, maskEmail, planSuppressionBackfill } from '../../lib/outreach/suppressionBackfill';
import { memModel } from './helpers/mem-model';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\n===============================================================');
    console.log('📥 Phase 04C: CSV Import & Suppression Backfill');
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

// ---------------------------------------------------------------------------
// 1. CSV
// ---------------------------------------------------------------------------
runner.test('1.1: Legacy rows without a header still work (email, name, company, city)', () => {
  const r = parseRecipientCsv('john@acme.com, John Doe, Acme HVAC, Newark\nsarah@bright.com,Sarah,Bright Dental');
  eq(r.headers, null, 'no header');
  eq(
    r.recipients.map((x) => [x.email, x.name, x.company, x.variables.city]),
    [
      ['john@acme.com', 'John Doe', 'Acme HVAC', 'Newark'],
      ['sarah@bright.com', 'Sarah', 'Bright Dental', ''],
    ],
    'rows'
  );
});

runner.test('1.2: Quoted cells keep commas, quotes and line breaks', () => {
  const csv = 'email,name,company\n"a@x.com","Lee, Sam","Acme, Inc. ""HQ"""\nb@x.com,Bo,"Two\nLines"';
  const r = parseRecipientCsv(csv);
  eq(r.recipients.map((x) => [x.name, x.company]), [['Lee, Sam', 'Acme, Inc. "HQ"'], ['Bo', 'Two Lines']], 'quoted');
});

runner.test('1.3: Header row maps columns by name; extra columns become variables', () => {
  const csv = 'First Name,Last Name,Work Email,Business Name,Maps Rank,Website\nSam,Lee,SAM@Acme.com,Acme,4,acme.com';
  const r = parseRecipientCsv(csv);
  const x = r.recipients[0];
  eq([x.email, x.name, x.company], ['sam@acme.com', 'Sam Lee', 'Acme'], 'mapped');
  eq([x.variables.firstName, x.variables.mapsRank, x.variables.website], ['Sam', '4', 'acme.com'], 'variables');
  eq(toVariableName('Google Reviews #'), 'googleReviews', 'variable name');
  eq(toVariableName('2024 Revenue'), 'col2024Revenue', 'leading digit');
});

runner.test('1.4: Semicolon and tab (Excel paste) delimiters are detected', () => {
  eq(parseRecipientCsv('email;name\na@x.com;Ann').recipients[0].name, 'Ann', 'semicolon');
  const tab = parseRecipientCsv('email\tname\tcompany\na@x.com\tAnn\tAcme, Inc.');
  eq([tab.delimiter, tab.recipients[0].company], ['\t', 'Acme, Inc.'], 'tab');
});

runner.test('1.5: Invalid, empty and duplicate rows are skipped with line numbers', () => {
  const csv = 'email,name\na@x.com,A\nnot-an-email,B\n,C\nA@X.com,Dup\n"Ann <ann@y.com>",Ann\nmailto:bob@z.com,Bob';
  const r = parseRecipientCsv(csv);
  eq(r.recipients.map((x) => x.email), ['a@x.com', 'ann@y.com', 'bob@z.com'], 'kept');
  eq(
    r.skipped.map((s) => [s.line, s.reason]),
    [
      [3, 'invalid_email'],
      [4, 'empty'],
      [5, 'duplicate'],
    ],
    'skipped'
  );
});

// ---------------------------------------------------------------------------
// 2–3. Backfill
// ---------------------------------------------------------------------------
const recipients = memModel(OutreachRecipient, 'recipient');
const suppressions = memModel(OutreachSuppression, 'suppression', { unique: ['email'] });
const prospects = memModel(LeadGenProspectModel, 'prospect');

async function seed() {
  recipients.length = 0;
  suppressions.length = 0;
  prospects.length = 0;
  const R = OutreachRecipient as any;
  await R.create({ campaignId: 'c1', email: 'left@x.com', status: 'unsubscribed' });
  await R.create({ campaignId: 'c1', email: 'dead@x.com', status: 'bounced' });
  await R.create({ campaignId: 'c2', email: 'dead@x.com', status: 'scheduled' }); // queued elsewhere
  await R.create({ campaignId: 'c2', email: 'fine@x.com', status: 'scheduled' });
  await R.create({ campaignId: 'c2', email: 'old@x.com', status: 'pending' });
  const P = LeadGenProspectModel as any;
  // Same address bounced in Outreach but unsubscribed in Lead Gen → unsubscribed wins.
  await P.create({ id: 'P1', businessEmail: 'DEAD@x.com', replyTag: 'Unsubscribe', status: 'Suppressed', emailVerified: 'Yes' });
  await P.create({ id: 'P2', businessEmail: 'nobox@x.com', replyTag: 'None', status: 'Suppressed', emailVerified: 'No' });
  await P.create({ id: 'P3', businessEmail: 'hand@x.com', replyTag: 'None', status: 'Suppressed', emailVerified: 'Yes' });
  await P.create({ id: 'P4', businessEmail: 'active@x.com', replyTag: 'Positive', status: 'Call booked', emailVerified: 'Yes' });
  // Already suppressed: must stay as it is.
  await (OutreachSuppression as any).create({ email: 'old@x.com', reason: 'manual', note: 'keep me' });
}

runner.test('2.1: Plan finds old unsubscribes/bounces, strongest reason wins, and only reads', async () => {
  await seed();
  const before = JSON.stringify([recipients, suppressions, prospects]);
  const plan = await planSuppressionBackfill();
  eq(JSON.stringify([recipients, suppressions, prospects]), before, 'plan made no writes');

  const map = Object.fromEntries(plan.toAdd.map((e) => [e.email, e.reason]));
  eq(map, { 'left@x.com': 'unsubscribed', 'dead@x.com': 'unsubscribed', 'nobox@x.com': 'bounced', 'hand@x.com': 'manual' }, 'entries');
  eq(plan.byReason, { unsubscribed: 2, complaint: 0, bounced: 1, manual: 1 }, 'by reason');
  eq(plan.queuedToStop, 1, 'dead@x.com has one queued email');
});

runner.test('3.1: Apply adds entries, keeps existing ones and stops queued emails', async () => {
  await seed();
  // old@x.com is already on the list but still queued (from before the list existed).
  const plan = await planSuppressionBackfill();
  const res = await applySuppressionBackfill(plan, 'test');

  eq(res.added, 4, 'added');
  eq(suppressions.length, 5, 'list size');
  eq(suppressions.find((s) => s.email === 'old@x.com')?.note, 'keep me', 'existing entry untouched');
  eq(
    recipients.filter((r) => r.status === 'suppressed').map((r) => r.email).sort(),
    ['dead@x.com', 'old@x.com'],
    'queued emails to suppressed addresses stopped'
  );
  eq(recipients.find((r) => r.email === 'fine@x.com')?.status, 'scheduled', 'others untouched');
  eq(res.stopped, 2, 'stopped count');

  const again = await planSuppressionBackfill();
  eq(again.toAdd.length, 0, 'running again adds nothing');
});

runner.test('3.2: Logs mask addresses', () => {
  eq(maskEmail('john.smith@acme.com'), 'j***@acme.com', 'masked');
});

runner.run();
