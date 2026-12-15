/**
 * Phase 03B: Production Readiness (Stage 2) Automated Verification
 *
 * Verifies:
 * 1. Public self-registration is disabled (server action, proxy, auth-page redirect).
 * 2. An active 2FA secret can no longer be overwritten by generateTwoFactorSecret().
 * 3. All AI features share one per-user budget (30 requests / 10 minutes).
 * 4. Production security headers are configured on every route.
 *
 * Run via: npx tsx tests/security/phase03b-production-readiness.test.ts
 */

import './test-env';
import { mockUserStore, mockRateLimitStore } from './test-env';

// Intercept next/headers cookies() before importing actions (same pattern as phase02l)
let currentTestCookie: string | null = null;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextHeaders = require('next/headers');
nextHeaders.cookies = async () => ({
  get: (name: string) =>
    name === 'user_token' && currentTestCookie ? { name: 'user_token', value: currentTestCookie } : undefined,
});

import { NextRequest } from 'next/server';
import { registerUser } from '../../app/actions/authActions';
import { generateTwoFactorSecret } from '../../app/actions/twoFactorActions';
import { proxy } from '../../proxy';
import { checkAiRateLimit } from '../../lib/rateLimit';
import { generateAuthToken } from '../../lib/auth';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> }> = [];

  test(name: string, fn: () => Promise<void>) {
    this.tests.push({ name, fn });
  }

  async run() {
    console.log('\n===============================================================');
    console.log('🔒 Phase 03B: Production Readiness Stage 2 Verification');
    console.log('===============================================================\n');

    for (const test of this.tests) {
      try {
        await test.fn();
        console.log(`  ✅ PASS: ${test.name}`);
        this.passed++;
      } catch (error: any) {
        console.error(`  ❌ FAIL: ${test.name}`);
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

const runner = new TestRunner();

// -------------------------------------------------------------------------
// 1. Registration disabled
// -------------------------------------------------------------------------
runner.test('1.1: registerUser() refuses to create accounts', async () => {
  const before = Object.keys(mockUserStore).length;
  const form = new FormData();
  form.set('name', 'Attacker');
  form.set('email', 'attacker@example.com');
  form.set('password', 'Password123!');
  form.set('confirmPassword', 'Password123!');

  const result = await registerUser(form);
  if (result.success) throw new Error('Registration succeeded but must be disabled');
  if (!/disabled/i.test(result.message)) throw new Error(`Unexpected message: ${result.message}`);
  if (Object.keys(mockUserStore).length !== before) throw new Error('A user was created');
});

runner.test('1.2: /register is no longer a public path in the proxy', async () => {
  const res = await proxy(new NextRequest('http://localhost:3000/register'));
  const location = res.headers.get('location') || '';
  if (res.status !== 307 || !location.includes('/login')) {
    throw new Error(`Expected redirect to /login, got ${res.status} ${location}`);
  }
});

// -------------------------------------------------------------------------
// 2. 2FA secret overwrite
// -------------------------------------------------------------------------
runner.test('2.1: generateTwoFactorSecret() keeps the secret of an active 2FA setup', async () => {
  const userId = '507f191e810c19729de86201';
  const user: any = {
    _id: userId,
    email: 'secured@injaazh.com',
    role: 'editor',
    tokenVersion: 0,
    twoFactorEnabled: true,
    twoFactorSecret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
    save: async () => {
      throw new Error('save() must not be called for an enabled 2FA user');
    },
  };
  mockUserStore[userId] = user;

  currentTestCookie = await generateAuthToken({
    id: userId,
    email: user.email,
    role: 'editor',
    sessionId: 'session_mock_valid_123',
    tokenVersion: 0,
  });
  try {
    const result = await generateTwoFactorSecret();
    if (result.success) throw new Error('A new secret was generated while 2FA is enabled');
    if (!/already enabled/i.test(result.message || '')) throw new Error(`Unexpected refusal reason: ${result.message}`);
    if (user.twoFactorSecret !== 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP') throw new Error('Secret was changed');
  } finally {
    currentTestCookie = null;
  }
});

// -------------------------------------------------------------------------
// 3. Shared AI budget
// -------------------------------------------------------------------------
runner.test('3.1: AI budget allows 30 requests per user, then blocks with a message', async () => {
  for (const key of Object.keys(mockRateLimitStore)) delete mockRateLimitStore[key];
  for (let i = 1; i <= 30; i++) {
    const r = await checkAiRateLimit('ai_user_1');
    if (!r.allowed) throw new Error(`Blocked too early at request ${i}`);
  }
  const blocked = await checkAiRateLimit('ai_user_1');
  if (blocked.allowed || !blocked.message) throw new Error('Request 31 was not blocked');
  const other = await checkAiRateLimit('ai_user_2');
  if (!other.allowed) throw new Error('Another user must have a separate budget');
});

// -------------------------------------------------------------------------
// 4. Security headers
// -------------------------------------------------------------------------
runner.test('4.1: Production config sends CSP, HSTS, frame and sniffing protections on all routes', async () => {
  const env = process.env as any;
  const previous = env.NODE_ENV;
  env.NODE_ENV = 'production';
  try {
    const mod = await import(`../../next.config?prod=${Date.now()}`).catch(() => import('../../next.config'));
    const config = mod.default?.default ?? mod.default;
    const rules = await config.headers();
    const all = rules.find((r: any) => r.source === '/:path*');
    const headers = Object.fromEntries(all.headers.map((h: any) => [h.key, h.value]));
    for (const key of [
      'Content-Security-Policy',
      'Strict-Transport-Security',
      'X-Frame-Options',
      'X-Content-Type-Options',
      'Referrer-Policy',
      'Permissions-Policy',
    ]) {
      if (!headers[key]) throw new Error(`Missing ${key}`);
    }
    const csp = headers['Content-Security-Policy'];
    if (!csp.includes("frame-ancestors 'none'") || !csp.includes("object-src 'none'")) {
      throw new Error(`CSP is missing frame-ancestors/object-src restrictions: ${csp}`);
    }
    if (csp.includes("'unsafe-eval'")) throw new Error("Production CSP must not allow 'unsafe-eval'");
    if (config.poweredByHeader !== false) throw new Error('X-Powered-By header should be disabled');
  } finally {
    env.NODE_ENV = previous;
  }
});

runner.run();
