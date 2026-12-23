/**
 * Phase 05B: Retired public demo login
 *
 * The login page used to offer a "1-click demo login" and print the demo password. Anyone
 * could sign in as demo@injaazh.com, a viewer with view:all, and read every record.
 *
 * Verifies:
 * 1. isRetiredDemoAccount() matches the demo address in any case or spacing, nothing else.
 * 2. loginUser refuses the demo address even when the account exists with the old password,
 *    and never creates it.
 * 3. A session token issued to the demo account before it was retired is rejected by
 *    authenticateApiRequest, while an ordinary viewer token still works.
 * 4. The login page, the auth actions, the proxy and the scripts no longer offer it.
 *
 * Run via: npx tsx tests/security/phase05b-retired-demo-login.test.ts
 */

import './test-env';
import { mockSessionStore, mockUserStore, dbMutationCalls } from './test-env';

// Intercept next/headers cookies() before importing actions (same pattern as phase02l)
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextHeaders = require('next/headers');
nextHeaders.cookies = async () => ({ get: () => undefined, set: () => {}, delete: () => {} });

import fs from 'fs';
import path from 'path';
import { generateAuthToken, authenticateApiRequest } from '../../lib/auth';
import { isRetiredDemoAccount } from '../../lib/retiredAccounts';
import User from '../../models/User';
import * as authActions from '../../app/actions/authActions';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\n===============================================================');
    console.log('🛡️  Phase 05B: Retired Public Demo Login');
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

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const ROOT = path.resolve(__dirname, '../..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const DEMO_EMAIL = 'demo@injaazh.com';
const DEMO_ID = 'user_retired_demo_05b';
const VIEWER_ID = 'user_viewer_05b';
const VIEWER_EMAIL = 'viewer05b@injaazh.com';

// A copy of the old demo account still in the database, with the old password.
mockUserStore[DEMO_ID] = {
  _id: DEMO_ID,
  email: DEMO_EMAIL,
  role: 'viewer',
  tokenVersion: 0,
  comparePassword: async (p: string) => p === 'demo123456',
};
mockUserStore[DEMO_EMAIL] = mockUserStore[DEMO_ID];
mockSessionStore['session_demo_05b'] = { sessionId: 'session_demo_05b', isValid: true, userId: DEMO_ID };

mockUserStore[VIEWER_ID] = { _id: VIEWER_ID, email: VIEWER_EMAIL, role: 'viewer', tokenVersion: 0 };
mockUserStore[VIEWER_EMAIL] = mockUserStore[VIEWER_ID];
mockSessionStore['session_viewer_05b'] = { sessionId: 'session_viewer_05b', isValid: true, userId: VIEWER_ID };

// Record any attempt to create a user.
const userCreates: any[] = [];
(User as any).create = async (doc: any) => {
  userCreates.push(doc);
  return { _id: 'created', ...doc };
};

const runner = new TestRunner();

runner.test('1.1: isRetiredDemoAccount matches the demo address in any case or spacing', () => {
  assert(isRetiredDemoAccount('demo@injaazh.com'), 'exact');
  assert(isRetiredDemoAccount('  Demo@Injaazh.COM '), 'case and spaces');
});

runner.test('1.2: isRetiredDemoAccount does not match other addresses or non-strings', () => {
  assert(!isRetiredDemoAccount('owner@injaazh.com'), 'other address');
  assert(!isRetiredDemoAccount('demo@injaazh.com.evil.test'), 'look-alike');
  assert(!isRetiredDemoAccount(undefined), 'undefined');
  assert(!isRetiredDemoAccount({ email: DEMO_EMAIL }), 'object');
});

runner.test('2.1: loginUser refuses the demo account even with the old password', async () => {
  const sessionsBefore = dbMutationCalls.filter((c) => c.method === 'Session.create').length;
  const fd = new FormData();
  fd.append('email', DEMO_EMAIL);
  fd.append('password', 'demo123456');
  const res = await authActions.loginUser(fd);
  assert(res.success === false, 'demo login must fail');
  assert(/invalid/i.test(res.message || ''), `generic message expected, got "${res.message}"`);
  const sessionsAfter = dbMutationCalls.filter((c) => c.method === 'Session.create').length;
  assert(sessionsAfter === sessionsBefore, 'no session may be created');
});

runner.test('2.2: loginUser never creates the demo account', async () => {
  delete mockUserStore[DEMO_EMAIL];
  try {
    const fd = new FormData();
    fd.append('email', 'DEMO@injaazh.com');
    fd.append('password', 'demo123456');
    const res = await authActions.loginUser(fd);
    assert(res.success === false, 'demo login must fail');
    assert(userCreates.length === 0, 'User.create must not be called');
  } finally {
    mockUserStore[DEMO_EMAIL] = mockUserStore[DEMO_ID];
  }
});

runner.test('2.3: the 1-click demo action is gone', () => {
  assert(!('loginAsDemoUser' in authActions), 'loginAsDemoUser must not be exported');
});

runner.test('3.1: a session token issued to the demo account is rejected', async () => {
  const token = await generateAuthToken({
    id: DEMO_ID,
    email: DEMO_EMAIL,
    role: 'viewer',
    sessionId: 'session_demo_05b',
    tokenVersion: 0,
  } as any);
  const req = new Request('https://example.test/api/x', { headers: { authorization: `Bearer ${token}` } });
  assert((await authenticateApiRequest(req)) === null, 'demo token must be rejected');
});

runner.test('3.2: an ordinary viewer token still authenticates', async () => {
  const token = await generateAuthToken({
    id: VIEWER_ID,
    email: VIEWER_EMAIL,
    role: 'viewer',
    sessionId: 'session_viewer_05b',
    tokenVersion: 0,
  } as any);
  const req = new Request('https://example.test/api/x', { headers: { authorization: `Bearer ${token}` } });
  const user = await authenticateApiRequest(req);
  assert(user && user.email === VIEWER_EMAIL, 'viewer token must still work');
});

runner.test('4.1: the login page no longer offers or prints the demo login', () => {
  const page = read('app/(auth)/login/page.tsx');
  assert(!/demo123456/.test(page), 'demo password printed on the page');
  assert(!/demo@injaazh\.com/i.test(page), 'demo address printed on the page');
  assert(!/loginAsDemoUser|Demo Login/i.test(page), 'demo login button still present');
});

runner.test('4.2: no source file still carries the demo password', () => {
  assert(!/demo123456/.test(read('app/actions/authActions.ts')), 'authActions still has the password');
  assert(!fs.existsSync(path.join(ROOT, 'scripts/seed-demo-user.ts')), 'seed-demo-user script still present');
});

runner.test('4.3: the proxy refuses demo tokens before any page renders', () => {
  const proxy = read('proxy.ts');
  assert(/isRetiredDemoAccount\(verified\.payload\.email\)/.test(proxy), 'proxy must check the retired account');
});

runner.run();
