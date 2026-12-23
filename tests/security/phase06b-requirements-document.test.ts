/**
 * Phase 06B: Requirements document
 *
 * Verifies:
 * 1. The scope sentence and labels match the features in the document.
 * 2. The form stops on missing fields and on text that a save would drop.
 * 3. A new document carries no ready-made text, and old ready-made text is pointed out.
 * 4. The PDF never cuts through a block, never loses a part, and keeps a heading with its text.
 * 5. Editing keeps the client's link, and a deleted document does not block the next number.
 * 6. No page still carries the placeholder address.
 *
 * Run via: npx tsx tests/security/phase06b-requirements-document.test.ts
 */

import { mockUserStore } from './test-env';

// Intercept next/headers cookies() before importing actions (same pattern as phase05a)
let currentTestCookie: string | null = null;
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('next/headers').cookies = async () => ({
  get: (name: string) =>
    name === 'user_token' && currentTestCookie ? { name: 'user_token', value: currentTestCookie } : undefined,
});
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('next/cache').revalidatePath = () => {};

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { clientStatus, findBlockingIssues, findGaps, paginate, scopeSentence, type PageBlock } from '../../lib/requirements/document';
import { STARTER_EXCLUSIONS, STARTER_MODULES, STARTER_NEEDS, findOldSampleText } from '../../lib/requirements/starters';
import { COMPANY } from '../../lib/companyInfo';
import { generateAuthToken } from '../../lib/auth';
import { ProjectRequirement } from '../../models/ProjectRequirement';
import { createRequirement, updateRequirement } from '../../app/actions/requirementActions';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\nPhase 06B: Requirements Document\n');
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

function equal(actual: unknown, expected: unknown, label: string) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${label}: got ${a}, expected ${b}`);
}

const runner = new TestRunner();
const feature = (title: string, status: any = 'Included', description = '') => ({ title, status, description });
const base = { title: 'Shop', clientName: 'Ana', clientEmail: 'ana@example.test', modules: [{ name: 'Checkout', features: [feature('Card payment')] }] };
const fieldsOf = (issues: { field: string }[]) => issues.map((i) => i.field);

// --- 1. Wording ---
runner.test('1.1: the scope sentence counts included, later and optional features', () => {
  equal(scopeSentence([]), '', 'empty');
  equal(scopeSentence([{ name: 'A', features: [feature('x')] }]), '1 module with 1 feature included.', 'one');
  equal(
    scopeSentence([{ name: 'A', features: [feature('x'), feature('y'), feature('z', 'Future Scope')] }, { name: 'B', features: [feature('o', 'Optional Add-on')] }]),
    '2 modules with 2 features included. 1 feature is planned for a later phase and 1 is an optional extra.',
    'mixed'
  );
  equal(
    scopeSentence([{ name: 'A', features: [feature('x', 'Optional Add-on'), feature('y', 'Optional Add-on')] }]),
    '1 module with 0 features included. 2 features are optional extras.',
    'optional only'
  );
});

runner.test('1.2: older documents without features or statuses still read correctly', () => {
  equal(scopeSentence([{ name: 'A' } as any]), '1 module with 0 features included.', 'module without a features list');
  equal(clientStatus('Sent').label, clientStatus('In Review').label, 'sent and in review read the same to the client');
  equal(clientStatus('Approved').tone, 'done', 'approved');
  equal(clientStatus('Changes Requested').tone, 'changes', 'changes');
});

// --- 2. Form checks ---
runner.test('2.1: title, client, email and one module are required', () => {
  equal(findBlockingIssues(base), [], 'complete document');
  equal(fieldsOf(findBlockingIssues({ title: ' ', clientName: '', clientEmail: '', modules: [] })), ['req-title', 'req-client-name', 'req-client-email', 'req-modules'], 'empty form');
  equal(fieldsOf(findBlockingIssues({ ...base, clientEmail: 'ana@shop' })), ['req-client-email'], 'incomplete email');
});

runner.test('2.2: text without a name stops the save instead of being dropped', () => {
  const modules = [
    { name: 'Checkout', features: [feature('', 'Included', 'Pay by card')] },
    { name: '', description: 'Stock', features: [] },
    { name: '', description: '', features: [feature('')] },
  ];
  equal(fieldsOf(findBlockingIssues({ ...base, modules })), ['req-feature-0-0', 'req-module-1'], 'unnamed feature and module, empty module ignored');
  equal(fieldsOf(findBlockingIssues({ ...base, clientPrerequisites: [{ title: '', notes: 'SVG' }] })), ['req-need-0'], 'unnamed item');
});

runner.test('2.3: gaps are listed but do not stop a save', () => {
  const gaps = fieldsOf(findGaps({ ...base, modules: [{ name: 'Checkout', features: [] }] }));
  equal(gaps, ['req-summary', 'req-timeline', 'req-module-0', 'req-exclusions'], 'gaps');
});

// --- 3. Ready-made text ---
runner.test('3.1: the old ready-made lines are found in a saved document', () => {
  equal(
    findOldSampleText({ ...base, timelineEstimate: '6 Sprints • 8 Weeks Total', outOfScope: ['Legacy database schema migrations older than 5 years'] }),
    ['6 Sprints • 8 Weeks Total', 'Legacy database schema migrations older than 5 years'],
    'old text'
  );
  equal(findOldSampleText({ modules: STARTER_MODULES, clientPrerequisites: STARTER_NEEDS, outOfScope: STARTER_EXCLUSIONS }), [], 'the new starters are not reported');
});

runner.test('3.2: the form does not fill in ready-made text by itself', () => {
  const form = readFileSync(join(process.cwd(), 'app/requirements/RequirementBuilderClient.tsx'), 'utf8');
  equal(/6 Sprints|Role-Based Access Control|Legacy database/.test(form), false, 'old sample text in the form');
});

// --- 4. PDF pages ---
const block = (top: number, bottom: number, keepWithNext = false): PageBlock => ({ top, bottom, keepWithNext });

runner.test('4.1: a short document is one page', () => {
  equal(paginate([block(0, 100), block(120, 400)], 1000), [{ start: 0, end: 400 }], 'one page');
  equal(paginate([], 1000), [], 'nothing to print');
});

runner.test('4.2: a block that does not fit moves whole to the next page', () => {
  equal(paginate([block(0, 600), block(620, 1100), block(1120, 1300)], 1000), [{ start: 0, end: 600 }, { start: 620, end: 1300 }], 'two pages');
});

runner.test('4.3: a heading never stays alone at the foot of a page', () => {
  equal(paginate([block(0, 900), block(910, 950, true), block(960, 1200)], 1000), [{ start: 0, end: 900 }, { start: 910, end: 1200 }], 'heading moved');
});

runner.test('4.4: a block taller than a page is cut between two lines', () => {
  const lines = Array.from({ length: 100 }, (_, i) => (i + 1) * 24);
  const pages = paginate([block(0, 2400)], 1000, lines);
  equal(pages.map((p) => p.end), [984, 1968, 2400], 'cuts fall on line gaps');
});

runner.test('4.5: long documents keep every block, in order, within the page height', () => {
  const blocks: PageBlock[] = [];
  let y = 0;
  for (let i = 0; i < 400; i++) {
    const h = 30 + ((i * 37) % 170);
    blocks.push(block(y, y + h, i % 9 === 0));
    y += h + 6;
  }
  const pages = paginate(blocks, 1011);
  for (const p of pages) equal(p.end - p.start <= 1011 && p.end > p.start, true, `page ${JSON.stringify(p)}`);
  for (const b of blocks) equal(pages.filter((p) => b.top >= p.start && b.bottom <= p.end).length, 1, `block at ${b.top} is on one page`);
});

// --- 5. Saving ---
const ID = '64b7f0c2a1b2c3d4e5f60718';
let written: any = null;
let taken: string[] = [];
const query = (value: any) => {
  const q: any = Promise.resolve(value);
  q.lean = () => q;
  return q;
};
(ProjectRequirement as any).create = async (doc: any) => (written = { _id: ID, ...doc });
(ProjectRequirement as any).findByIdAndUpdate = (id: string, update: any) => {
  written = update;
  return query({ _id: id, slug: 'online-shop-1234', docNumber: 'REQ-2026-004', ...update });
};
(ProjectRequirement as any).findOne = (filter: any) => query(taken.includes(filter.docNumber) ? { _id: ID } : null);
(ProjectRequirement as any).countDocuments = async () => 2;

async function signIn() {
  currentTestCookie = await generateAuthToken({ id: mockUserStore['u_e']._id, email: mockUserStore['u_e'].email, role: 'editor', sessionId: 'session_mock_valid_123', tokenVersion: 0 });
}

runner.test('5.1: a new title keeps the link the client already has', async () => {
  await signIn();
  const res = await updateRequirement(ID, { ...base, title: 'A completely new title', docNumber: '', slug: 'other-client' });
  equal(res.success, true, `update (${res.error})`);
  equal('slug' in written, false, 'link untouched');
  equal('docNumber' in written, false, 'an empty number does not erase the saved one');
  equal(written.title, 'A completely new title', 'title saved');
});

runner.test('5.2: after a delete the next document still gets a free number', async () => {
  await signIn();
  const year = new Date().getFullYear();
  taken = [`REQ-${year}-003`, `REQ-${year}-004`];
  const res = await createRequirement(base);
  equal(res.success, true, `create (${res.error})`);
  equal(written.docNumber, `REQ-${year}-005`, 'number');
});

runner.test('5.3: a number that is already in use gives a clear message', async () => {
  await signIn();
  const create = (ProjectRequirement as any).create;
  const log = console.error;
  console.error = () => {};
  (ProjectRequirement as any).create = async () => {
    throw Object.assign(new Error('E11000 duplicate key error collection'), { code: 11000 });
  };
  const res = await createRequirement({ ...base, docNumber: 'REQ-1' });
  (ProjectRequirement as any).create = create;
  console.error = log;
  equal(res.success, false, 'refused');
  equal(/E11000/.test(res.error || ''), false, 'no database wording');
});

// --- 6. Address ---
runner.test('6.1: the placeholder address is gone from the code', () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));
  const hits = ['app', 'lib', 'models', 'components', 'actions'].flatMap((d) => walk(join(process.cwd(), d))).filter((f) => readFileSync(f, 'utf8').includes('123 Tech Valley'));
  equal(hits, [], 'files with the placeholder');
  equal(COMPANY.address.includes('Pabna 6600'), true, 'company address');
});

runner.run().finally(() => {
  currentTestCookie = null;
});
