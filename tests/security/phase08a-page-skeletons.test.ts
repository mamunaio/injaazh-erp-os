/**
 * Phase 08A: Page skeletons
 *
 * While a page loads, its own shape stands in the content area and the menu stays in place.
 *
 * Verifies:
 * 1. Every page in app/ has a skeleton of its own, so a new page is not forgotten.
 * 2. Whoever a page sends away sees the plain skeleton, not the shape of a page they may not open.
 * 3. Sign-in and client pages are kept apart from the ERP pages.
 * 4. Nested pages have a loading file of their own, and nothing covers the whole screen.
 *
 * Run via: npx tsx tests/security/phase08a-page-skeletons.test.ts
 */

import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { isPublicPage } from '../../components/layout/publicPages';
import { skeletonFor } from '../../components/skeletons/routes';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\nPhase 08A: Page Skeletons\n');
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

const APP = join(__dirname, '../../app');
const files = readdirSync(APP, { recursive: true, encoding: 'utf8' }).map((f) => f.replace(/\\/g, '/'));

/** Every page with the address it answers to, e.g. app/proposals/[id]/edit is /proposals/sample/edit. */
const PAGES = files
  .filter((f) => f === 'page.tsx' || f.endsWith('/page.tsx'))
  .map((f) => ({
    folder: f.replace(/\/?page\.tsx$/, ''),
    path: '/' + f.replace(/\/?page\.tsx$/, '').replace(/\([^)]*\)\/?/g, '').replace(/\[[^\]]+\]/g, 'sample'),
    source: readFileSync(join(APP, f), 'utf8'),
  }));
/** The small screenshot window has no menu and shows the plain spinner. */
const OWN_WINDOW = '/timer-screen';
const INTERNAL = PAGES.filter((p) => !isPublicPage(p.path) && p.path !== OWN_WINDOW);

const runner = new TestRunner();

runner.test('1.1: every internal page has its own skeleton', () => {
  if (INTERNAL.length < 30) throw new Error(`only ${INTERNAL.length} pages found`);
  assertEqual(INTERNAL.filter((p) => skeletonFor(p.path, 'owner') === 'plain').map((p) => p.path), [], 'pages without a shape');
});

runner.test('1.2: an unknown address and a trailing slash are handled', () => {
  assertEqual(skeletonFor('/no-such-page', 'owner'), 'plain', 'unknown');
  assertEqual(skeletonFor('/tasks/', 'viewer'), 'tasks', 'trailing slash');
});

runner.test('2.1: the skeleton follows the redirects written in each page', () => {
  const rules: [RegExp, string][] = [
    [/role !== 'owner'/, 'admin'],
    [/!\['owner', 'admin', 'marketplace_team'\]\.includes/, 'editor'],
    [/role === ["']team_member["']/, 'team_member'],
  ];
  for (const [rule, sentAway] of rules) {
    const pages = INTERNAL.filter((p) => rule.test(p.source));
    if (!pages.length) throw new Error(`no page matches ${rule}`);
    assertEqual(pages.filter((p) => skeletonFor(p.path, sentAway) !== 'plain').map((p) => p.path), [], `shape shown to ${sentAway}`);
    assertEqual(pages.filter((p) => skeletonFor(p.path, undefined) !== 'plain').map((p) => p.path), [], 'shape shown before the role is known');
  }
});

runner.test('2.2: pages open to everyone show their shape to every role', () => {
  assertEqual(['/dashboard', '/tasks', '/seo', '/proposals'].map((p) => skeletonFor(p, 'viewer')), ['dashboard', 'tasks', 'seo', 'proposals'], 'viewer');
});

runner.test('3.1: client pages are public, the pages that write them are not', () => {
  assertEqual(['/', '/login', '/proposal/abc', '/requirements/abc', '/seo/abc'].map(isPublicPage), [true, true, true, true, true], 'public');
  assertEqual(
    ['/dashboard', '/proposals', '/requirements', '/requirements/create', '/requirements/abc/edit', '/seo', '/seo/abc/manage'].map(isPublicPage),
    [false, false, false, false, false, false, false],
    'internal'
  );
});

runner.test('4.1: moving between pages of one section shows a skeleton too', () => {
  // Next.js needs a loading file in the folder both pages share, below the root one.
  const shared = new Set<string>();
  for (const p of INTERNAL) {
    const parts = p.folder.split('/');
    for (let depth = 1; depth < parts.length; depth++) {
      const parent = parts.slice(0, depth).join('/');
      if (INTERNAL.some((other) => other.folder === parent)) shared.add(parent);
    }
  }
  assertEqual([...shared].filter((f) => !existsSync(join(APP, f, 'loading.tsx'))), [], 'folders without a loading file');
});

runner.test('4.2: no loading file draws its own screen', () => {
  const own = files.filter((f) => f === 'loading.tsx' || f.endsWith('/loading.tsx')).filter((f) => !/^export .* from '@\/components\/skeletons\/PageSkeleton';\s*$/.test(readFileSync(join(APP, f), 'utf8')));
  assertEqual(own, [], 'loading files');
});

runner.run();
