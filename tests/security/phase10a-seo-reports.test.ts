/**
 * Phase 10A: SEO reports for clients
 *
 * Verifies:
 * 1. A tracker (.xlsx) and a finished report (.md) become a draft without losing or inventing anything.
 * 2. The words above the numbers follow the numbers, and a report with gaps cannot go out.
 * 3. What a client answers stays, and nothing but web addresses becomes a link.
 * 4. Changing, publishing and sending need a signed-in person who may write; a wrong link gives nothing.
 * 5. No page puts words or a signature in the client's name, and the old open actions are gone.
 * 6. The paper copy has the size that is usual where the client is.
 *
 * The way through the pages, with a database and a mail account, is in tests/e2e/seo-reports.spec.ts.
 *
 * Run via: npx tsx tests/security/phase10a-seo-reports.test.ts
 */
import { mockSessionStore, mockUserStore } from './test-env';

let currentTestCookie: string | null = null;
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('next/headers').cookies = async () => ({
  get: (name: string) => (name === 'user_token' && currentTestCookie ? { name: 'user_token', value: currentTestCookie } : undefined),
});

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { seoReportEmail } from '../../lib/emailTemplates';
import { generateAuthToken } from '../../lib/auth';
import { NothingFound, readMarkdown, readTracker, sheetDay } from '../../lib/seo/readReport';
import { NotASpreadsheet, readXlsx } from '../../lib/seo/xlsxCells';
import { changeOf, cleanContent, clientPath, contentFromTasks, emailDraft, emptyNumber, keepAnswers, numberGroups, publishProblems, whatsappDraft } from '../../lib/seo/report';
import { paperFor, printCss } from '../../lib/seo/paper';
import { getClientReports } from '../../lib/seo/clientReport';
import * as actions from '../../app/actions/seoReportActions';
import * as projectActions from '../../app/actions/seoActions';
import SeoProject from '../../models/SeoProject';
import { SAMPLE_TRACKER, makeXlsx } from '../e2e/xlsx-file';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\nPhase 10A: SEO Reports\n');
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
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) throw new Error(`${label}\n       expected: ${e}\n       actual:   ${a}`);
}
const ok = (value: unknown, label: string) => equal(!!value, true, label);
function throws(fn: () => unknown, kind: new (...a: any[]) => Error, label: string) {
  try {
    fn();
  } catch (e) {
    if (e instanceof kind) return;
    throw new Error(`${label}: got ${e}`);
  }
  throw new Error(`${label}: nothing was thrown`);
}

const runner = new TestRunner();
const number = (before: string, now: string, better: 'up' | 'down' = 'up') => ({ ...emptyNumber(), label: 'x', before, now, better });

// --- 1. Bringing one in ---
runner.test('1.1: the client list of the tracker is read, not the internal one', () => {
  const { content, notes } = readTracker(readXlsx(SAMPLE_TRACKER));
  equal(content.done.map((d) => [d.title, d.date, d.link]), [['Order button on phones', '2025-12-23', 'https://bakery.example.test/'], ['Page titles', '2025-12-21', ''], ['Contact form', '2025-12-01', '']], 'finished');
  equal(content.done[0].detail, 'It now stands at the top & stays there.', 'text in pieces and with &');
  equal([content.doing.length, content.next.length, content.questions.map((q) => q.title)], [1, 1, ['Opening hours', 'Cake photos']], 'other groups');
  ok(notes.some((n) => n.startsWith('1 link did not come')), 'a link that is missing is said');
});
runner.test('1.2: start values come without a made-up "now", and jargon stays out', () => {
  const { content } = readTracker(readXlsx(SAMPLE_TRACKER));
  equal(content.numbers.map((n) => [n.label, n.before, n.beforeWhen, n.now, n.better]), [
    ['Phone speed score (out of 100)', '41', 'Dec 2, 2025', '', 'up'],
    ['Wait for the main content on a phone, in seconds', '9.8', 'Dec 2, 2025', '', 'down'],
    ['Clicks from Google search', '40', 'Last 28 days', '', 'up'],
  ], 'numbers');
});
runner.test('1.3: work from an earlier report is left out, and that is said', () => {
  const { content, notes } = readTracker(readXlsx(SAMPLE_TRACKER), '2025-12-21');
  equal(content.done.map((d) => d.title), ['Order button on phones'], 'only newer work');
  ok(notes.some((n) => n.startsWith('2 items finished on or before 2025-12-21')), 'note');
});
runner.test('1.4: a sheet with Before and Now wins over the start values', () => {
  const file = makeXlsx({ Numbers: [['Measure', 'Before', 'Now', 'Before date', 'Now date'], ['Calls', 3, 5, 'October', 'November'], ['Average position', 12.5, 8, 'October', 'November']] });
  equal(readTracker(readXlsx(file)).content.numbers.map((n) => [n.label, n.before, n.beforeWhen, n.now, n.nowWhen, n.better]), [['Calls', '3', 'October', '5', 'November', 'up'], ['Average position', '12.5', 'October', '8', 'November', 'down']], 'numbers');
});
runner.test('1.5: other files get a clear answer instead of a crash', () => {
  throws(() => readXlsx(Buffer.from('not a zip')), NotASpreadsheet, 'text');
  throws(() => readXlsx(Buffer.alloc(0)), NotASpreadsheet, 'empty');
  throws(() => readXlsx(SAMPLE_TRACKER.subarray(0, 900)), NotASpreadsheet, 'cut off');
  throws(() => readTracker(readXlsx(makeXlsx({ A: [['Name', 'Price'], ['x', 1]] }))), NothingFound, 'no work in it');
  throws(() => readMarkdown('just a line'.slice(0, 0)), NothingFound, 'empty text');
});
runner.test('1.6: a finished report keeps its numbers, dates, links and questions', () => {
  const r = readMarkdown(
    [
      '# Sample Bakery: December report', '', 'Dec 25, 2025 · @Someone', '', 'Your site is faster. Clicks have **not** grown yet.', '',
      '## What has improved', '', '| Measure | Before | Now |', '| --- | --- | --- |', '| Phone speed score | 41 on Dec 2 | 88 on Dec 25 |', '| Wait for the page | 9.8 seconds | 2.1 seconds |', '',
      '## What has not improved yet', '', 'Two equal periods.', '', '| Measure | Nov 1 to Nov 28 | Nov 29 to Dec 26 |', '| --- | --- | --- |', '| Clicks | 1,240 | 900 |', '', '- **Small numbers:** a few clicks change much.', '',
      '## Finished work you can check', '', '| What changed | See it |', '| --- | --- |', '| New order button | [Homepage](https://bakery.example.test/) |', '',
      '## What comes next', '', '1. **Write the wedding page.** You read it first.', '',
      '## Two questions for you', '', '1. **Hours:** are you open on Mondays?', '2. May we use your photos?', '', 'Sources: Search Console, read on Dec 25.',
    ].join('\r\n')
  );
  equal([r.title, r.date, r.content.summary], ['Sample Bakery: December report', '2025-12-25', 'Your site is faster. Clicks have **not** grown yet.'], 'top');
  equal(r.content.numbers.map((n) => [n.before, n.beforeWhen, n.now, n.nowWhen, n.better]), [['41', 'Dec 2', '88', 'Dec 25', 'up'], ['9.8 seconds', '', '2.1 seconds', '', 'down'], ['1,240', 'Nov 1 to Nov 28', '900', 'Nov 29 to Dec 26', 'up']], 'numbers');
  equal(r.content.numbersNote, 'Two equal periods.\n\n- **Small numbers:** a few clicks change much.', 'note');
  equal([r.content.done, r.content.next], [[{ title: 'New order button', detail: '', date: '', link: 'https://bakery.example.test/' }], [{ title: 'Write the wedding page', detail: 'You read it first.', date: '', link: '' }]], 'work');
  equal(r.content.questions.map((q) => [q.title, q.detail]), [['Hours', 'Are you open on Mondays?'], ['May we use your photos?', '']], 'questions');
  equal(r.content.sources, 'Search Console, read on Dec 25.', 'sources');
});
runner.test('1.7: days are read the same in every time zone', () => {
  equal([sheetDay('46014'), sheetDay('46014.75'), sheetDay('2025-12-23'), sheetDay('Dec 23, 2025'), sheetDay('Open page'), sheetDay('12')], ['2025-12-23', '2025-12-23', '2025-12-23', '2025-12-23', '', ''], 'days');
});
runner.test('1.8: tasks of the workspace become a draft in the right groups', () => {
  const c = contentFromTasks([
    { taskId: 'S1', status: 'Verified', task: 'A', doneProposedAction: 'a', completedDate: '2025-12-01', evidence: 'User PDF, p. 3' },
    { taskId: 'S2', status: 'Needs Approval', task: 'B' }, { taskId: 'S3', status: 'In Progress', task: 'C' }, { taskId: 'S4', status: 'Pending', task: 'D' },
  ]);
  equal([c.done, c.questions[0].title, c.doing[0].title, c.next[0].title], [[{ title: 'A', detail: 'a', date: '2025-12-01', link: '' }], 'B', 'C', 'D'], 'groups');
});

// --- 2. Honest numbers ---
runner.test('2.1: better, worse and about the same follow the figures', () => {
  equal([changeOf(number('48', '86')), changeOf(number('1,240', '900')), changeOf(number('6.4', '10.7', 'down')), changeOf(number('17.8 seconds', '2.9 seconds', 'down')), changeOf(number('271', '286')), changeOf(number('0', '0')), changeOf(number('0', '3')), changeOf(number('', '5')), changeOf(number('none', 'some'))],
    ['better', 'worse', 'worse', 'better', 'same', 'same', 'better', 'unknown', 'unknown'], 'changes');
});
runner.test('2.2: a drop never stands under "improved"', () => {
  equal(numberGroups([number('48', '86'), number('11', '7'), number('', '5')]).map((g) => [g.title, g.numbers.length]), [['What has improved', 1], ['What has not improved yet', 1], ['Other numbers', 1]], 'groups');
});
runner.test('2.3: a report with gaps cannot go out', () => {
  const c = cleanContent({ summary: 'Hi', numbers: [{ label: 'Clicks', before: '4', now: '' }] });
  equal(publishProblems('T', c).length, 1, 'missing now');
  equal(publishProblems('', cleanContent({})).length, 2, 'title and summary');
  equal(publishProblems('T', cleanContent({ summary: 'Hi', numbers: [{ label: 'Clicks', before: '4', now: '0' }] })), [], 'zero is a figure');
});

// --- 3. What goes in and what comes back ---
runner.test('3.1: only web addresses become links, and odd input does no harm', () => {
  const c = cleanContent({ done: [{ title: 'a', link: 'javascript:alert(1)' }, { title: 'b', link: 'https://ok.example.test/x' }, { title: '' }, null, 'x'], numbers: 'no', questions: [{ id: '$ne', title: 'q' }, { id: 'q1', title: 'r' }] });
  equal(c.done.map((d) => d.link), ['', 'https://ok.example.test/x'], 'links');
  equal([c.numbers, c.questions.map((q) => q.id)], [[], ['q1', 'q1x']], 'ids stay safe and different');
});
runner.test('3.2: saving in the ERP cannot write or lose an answer of the client', () => {
  const saved = cleanContent({ questions: [{ id: 'a', title: 'A', answer: 'Yes', answeredAt: '2025-12-24T10:00:00.000Z' }] });
  const next = keepAnswers(cleanContent({ questions: [{ id: 'b', title: 'B', answer: 'invented' }, { id: 'a', title: 'A2', answer: '' }] }), saved);
  equal(next.questions.map((q) => [q.title, q.answer]), [['B', ''], ['A2', 'Yes']], 'answers');
});
runner.test('3.3: the letter shows typed text as text, with the link and the address', () => {
  const html = seoReportEmail({ message: 'Hi <b>Ana</b>,\n\nReady & done.\n\nSam', viewUrl: 'https://erp.example.test/seo/x/y?a=1&b=2', companyLine: 'Company, Street 1' });
  ok(html.includes('Hi &lt;b&gt;Ana&lt;/b&gt;,') && html.includes('href="https://erp.example.test/seo/x/y?a=1&amp;b=2"') && html.includes('Company, Street 1'), 'escaped');
  ok(html.indexOf('Open the report') < html.indexOf('>Sam<'), 'the button stands above the name');
});
runner.test('3.4: the ready messages fit the report and carry the link', () => {
  const c = cleanContent({ questions: [{ title: 'a' }, { title: 'b', answer: 'done' }] });
  ok(emailDraft('Ana Sample', 'December', c, 'Sam').message.startsWith('Hi Ana,') && emailDraft('Ana', 'T', c, 'S').message.includes('one question'), 'open questions only');
  const chat = whatsappDraft('Ana Sample', cleanContent({}), 'https://x.test/l');
  ok(chat.endsWith('\n\nhttps://x.test/l') && !chat.includes('question'), 'chat');
});

// --- 4. Who may do what ---
const PROJECT = 'a'.repeat(24);
const REPORT = 'b'.repeat(24);
runner.test('4.1: every ERP action refuses a stranger and a viewer', async () => {
  let touched = false;
  (SeoProject as any).findById = () => { touched = true; return null; };
  mockUserStore.v10 = mockUserStore['v10@example.test'] = { _id: 'v10', email: 'v10@example.test', role: 'viewer', tokenVersion: 1 };
  mockSessionStore.s10 = { sessionId: 's10', isValid: true, userId: 'v10' };
  const viewer = await generateAuthToken({ id: 'v10', email: 'v10@example.test', role: 'viewer', sessionId: 's10', tokenVersion: 1 } as any);
  const form = new FormData();
  form.set('file', new File([new Uint8Array(SAMPLE_TRACKER)], 't.xlsx'));
  for (const cookie of [null, viewer]) {
    currentTestCookie = cookie;
    const results = [
      await actions.importSeoReport(PROJECT, form), await actions.startSeoReport(PROJECT, 'empty'), await actions.saveSeoReport(PROJECT, REPORT, { title: 'x', date: '', content: cleanContent({}) }),
      await actions.publishSeoReport(PROJECT, REPORT, true), await actions.deleteSeoReport(PROJECT, REPORT), await actions.renewSeoReportLink(PROJECT),
      await actions.emailSeoReport(PROJECT, REPORT, { to: 'a@example.test', subject: 's', message: 'm' }), await actions.noteWhatsappDelivery(PROJECT, REPORT),
    ];
    equal(results.map((r) => r.success), results.map(() => false), cookie ? 'viewer' : 'stranger');
    equal(await actions.getReportSender(), { from: '', name: '' }, 'the mail address is not told');
  }
  equal(touched, false, 'the database was not asked');
  currentTestCookie = null;
});
runner.test('4.2: a wrong link and a query in place of text never reach the database', async () => {
  let asked = 0;
  const count = () => { asked++; throw new Error('asked'); };
  Object.assign(SeoProject as any, { findOne: count, updateOne: count, findOneAndUpdate: count });
  for (const key of ['', 'x', 'g'.repeat(32), 'a'.repeat(31), { $ne: null } as any]) {
    equal(await getClientReports('sample', key), null, 'page');
    equal((await actions.answerReportQuestion({ slug: 'sample', key, report: REPORT }, 'q1', 'hi')).success, false, 'answer');
    await actions.noteReportOpened({ slug: 'sample', key, report: REPORT });
  }
  const key = 'a'.repeat(32);
  equal((await actions.answerReportQuestion({ slug: { $ne: '' } as any, key, report: REPORT }, 'q1', 'hi')).success, false, 'slug as a query');
  equal((await actions.answerReportQuestion({ slug: 's', key, report: REPORT }, 'q1.x$', 'hi')).success, false, 'question as a path');
  equal((await actions.answerReportQuestion({ slug: 's', key, report: REPORT }, 'q1', '   ')).success, false, 'empty answer');
  equal(asked, 0, 'the database was not asked');
});
runner.test('4.3: the link holds the key, and the old open actions are gone', () => {
  equal(clientPath('sample-bakery', 'k', 'REP-2026-01'), '/seo/sample-bakery/k?report=REP-2026-01', 'path');
  for (const name of ['getPublicSeoReport', 'clientApproveTaskAction', 'createSeoReport', 'updateSeoReport']) ok(!(name in projectActions), name);
});

// --- 5. Nobody signs for the client ---
runner.test('5.1: no SEO page carries a made-up sign-off or one client by name', () => {
  const root = join(__dirname, '../../app/seo');
  const pages = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'));
  for (const file of pages) {
    const source = readFileSync(join(root, file), 'utf8');
    // The ERP's own pages may use a client as an example in a field; what a client opens may not.
    const internal = /^_workspace|^Seo(Manager|Project)|manage/.test(file);
    const found = source.match(/Sprint Accepted|Client Sign-off|Client Acknowledg|Authorizing Signature/i) || (!internal && source.match(/Hector|Squarespace/i));
    if (found) throw new Error(`${file} has "${found[0]}"`);
  }
});

// --- 6. On paper ---
runner.test('6.1: the paper is the size the client has, and page numbers stand in its margin', () => {
  for (const place of ['New Jersey, US', 'Austin, USA', 'Boston, U.S.', 'United States', 'Toronto, Canada']) equal(paperFor(place), 'letter', place);
  for (const place of ['', 'Dhaka, Bangladesh', 'Sydney, Australia', 'Moscow, Russia', 'London, UK']) equal(paperFor(place), 'a4', place || 'not said');
  const css = printCss('letter', 'REP-2026-01');
  ok(css.includes('size: letter portrait') && css.includes('counter(pages)') && css.includes('"REP-2026-01"'), 'page rule');
  ok(printCss('a4', 'x').includes('size: A4 portrait'), 'A4');
  ok(!printCss('a4', '"; } </style><script>').includes('<script'), 'the number of a report cannot leave its quotes');
});

runner.run().then(() => process.exit(0));
