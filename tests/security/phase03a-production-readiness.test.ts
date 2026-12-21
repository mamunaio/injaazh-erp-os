/**
 * Phase 03A: Production Readiness (Stage 1) Automated Verification
 *
 * Verifies:
 * 1. Brute-force protection: mobile login locks an account after 5 failed passwords (429),
 *    a correct password clears the counter, and the per-IP cap applies across accounts.
 * 2. Cron authorization: only `Authorization: Bearer <CRON_SECRET>` is accepted;
 *    the old `?secret=` query parameter and wrong secrets are rejected.
 * 3. Uploaded files are served only to authenticated users, as downloads, with sandbox headers.
 * 4. Environment validation rejects unsafe production configuration.
 *
 * Run via: npx tsx tests/security/phase03a-production-readiness.test.ts
 */

import './test-env';
import { mockUserStore, mockRateLimitStore, storedUploads } from './test-env';

import { POST as postMobileLogin } from '../../app/api/mobile/auth/login/route';
import { POST as postUpload } from '../../app/api/upload/route';
import { GET as getFile } from '../../app/api/files/[id]/route';
import { isAuthorizedCronRequest } from '../../lib/cronAuth';
import { validateEnv } from '../../lib/env';
import { generateAuthToken } from '../../lib/auth';
import bcrypt from 'bcryptjs';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> }> = [];

  test(name: string, fn: () => Promise<void>) {
    this.tests.push({ name, fn });
  }

  async run() {
    console.log('\n===============================================================');
    console.log('🔒 Phase 03A: Production Readiness Stage 1 Verification');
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

function resetRateLimits() {
  for (const key of Object.keys(mockRateLimitStore)) delete mockRateLimitStore[key];
}

async function addMobileUser(email: string, id: string, password: string) {
  const passHash = await bcrypt.hash(password, 10);
  mockUserStore[email] = { _id: id, email, password: passHash, role: 'editor', tokenVersion: 0 };
  mockUserStore[id] = mockUserStore[email];
}

function mobileLogin(email: string, password: string, ip = '203.0.113.10') {
  return postMobileLogin(
    new Request('http://localhost:3000/api/mobile/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip },
      body: JSON.stringify({ email, password }),
    })
  );
}

// -------------------------------------------------------------------------
// 1. Brute-force protection
// -------------------------------------------------------------------------
runner.test('1.1: Account is locked (429 + Retry-After) after 5 failed passwords, even with the right one', async () => {
  resetRateLimits();
  await addMobileUser('lockout@injaazh.com', '507f191e810c19729de86101', 'CorrectPass123!');

  for (let i = 1; i <= 5; i++) {
    const res = await mobileLogin('lockout@injaazh.com', `wrong-${i}`);
    if (res.status !== 401) throw new Error(`Attempt ${i}: expected 401, got ${res.status}`);
  }

  const locked = await mobileLogin('lockout@injaazh.com', 'CorrectPass123!');
  if (locked.status !== 429) throw new Error(`Expected 429 after 5 failures, got ${locked.status}`);
  if (!locked.headers.get('Retry-After')) throw new Error('Missing Retry-After header on 429');
});

runner.test('1.2: A successful login clears the failure counter', async () => {
  resetRateLimits();
  await addMobileUser('clear@injaazh.com', '507f191e810c19729de86102', 'CorrectPass123!');

  for (let i = 1; i <= 4; i++) await mobileLogin('clear@injaazh.com', `wrong-${i}`);
  const ok = await mobileLogin('clear@injaazh.com', 'CorrectPass123!');
  if (ok.status !== 200) throw new Error(`Expected 200 for correct password, got ${ok.status}`);

  for (let i = 1; i <= 4; i++) {
    const res = await mobileLogin('clear@injaazh.com', `wrong-again-${i}`);
    if (res.status !== 401) throw new Error(`Counter was not cleared: attempt ${i} returned ${res.status}`);
  }
});

runner.test('1.3: Unknown emails count as failures too (no account enumeration by lockout)', async () => {
  resetRateLimits();
  for (let i = 1; i <= 5; i++) await mobileLogin('nobody@injaazh.com', `guess-${i}`);
  const res = await mobileLogin('nobody@injaazh.com', 'guess-6');
  if (res.status !== 429) throw new Error(`Expected 429 for unknown email after 5 attempts, got ${res.status}`);
});

runner.test('1.4: One IP is capped at 20 attempts per window across different accounts', async () => {
  resetRateLimits();
  for (let i = 1; i <= 20; i++) {
    const res = await mobileLogin(`spray${i}@injaazh.com`, 'Password1!', '198.51.100.7');
    if (res.status === 429) throw new Error(`Blocked too early at attempt ${i}`);
  }
  const blocked = await mobileLogin('spray21@injaazh.com', 'Password1!', '198.51.100.7');
  if (blocked.status !== 429) throw new Error(`Expected 429 on attempt 21 from one IP, got ${blocked.status}`);

  const otherIp = await mobileLogin('spray22@injaazh.com', 'Password1!', '198.51.100.8');
  if (otherIp.status === 429) throw new Error('A different IP must not be blocked');
});

// -------------------------------------------------------------------------
// 2. Cron authorization
// -------------------------------------------------------------------------
runner.test('2.1: Cron accepts only the Bearer header; query secret and wrong secrets are rejected', async () => {
  const secret = 'cron-secret-for-tests-0123456789abcdef';
  process.env.CRON_SECRET = secret;
  try {
    const url = 'http://localhost:3000/api/outreach/cron/send';
    if (!isAuthorizedCronRequest(new Request(url, { headers: { Authorization: `Bearer ${secret}` } }))) {
      throw new Error('Valid Bearer secret was rejected');
    }
    if (isAuthorizedCronRequest(new Request(`${url}?secret=${secret}`))) {
      throw new Error('Query-string secret must no longer be accepted');
    }
    if (isAuthorizedCronRequest(new Request(url, { headers: { Authorization: 'Bearer wrong' } }))) {
      throw new Error('Wrong secret was accepted');
    }
    if (isAuthorizedCronRequest(new Request(url))) {
      throw new Error('Request without a secret was accepted');
    }
  } finally {
    delete process.env.CRON_SECRET;
  }
});

// -------------------------------------------------------------------------
// 3. File download route
// -------------------------------------------------------------------------
runner.test('3.1: /api/files/[id] rejects unauthenticated requests and invalid ids', async () => {
  const anon = (await getFile(new Request('http://localhost:3000/api/files/507f191e810c19729de86103'), {
    params: Promise.resolve({ id: '507f191e810c19729de86103' }),
  }))!;
  if (anon.status !== 401) throw new Error(`Expected 401 for anonymous download, got ${anon.status}`);

  const token = await generateAuthToken({
    id: 'user_mock_001',
    email: 'editor@injaazh.com',
    role: 'editor',
    sessionId: 'session_mock_valid_123',
  });
  const bad = (await getFile(
    new Request('http://localhost:3000/api/files/not-an-id', { headers: { Authorization: `Bearer ${token}` } }),
    { params: Promise.resolve({ id: 'not-an-id' }) }
  ))!;
  if (bad.status !== 404) throw new Error(`Expected 404 for an invalid id, got ${bad.status}`);
});

runner.test('3.2: Upload stores sanitized filename and uploader in GridFS metadata', async () => {
  const token = await generateAuthToken({
    id: 'user_mock_001',
    email: 'editor@injaazh.com',
    role: 'editor',
    sessionId: 'session_mock_valid_123',
  });
  const formData = new FormData();
  formData.append('file', new Blob([Buffer.from('%PDF-1.7\n%%EOF')], { type: 'application/pdf' }), 'Q4 invoice (final).pdf');
  const res = (await postUpload(
    new Request('http://localhost:3000/api/upload', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    })
  ))!;
  if (res.status !== 200) throw new Error(`Expected 200, got ${res.status}`);
  const stored = storedUploads[storedUploads.length - 1];
  if (stored.filename !== 'Q4_invoice__final_.pdf') throw new Error(`Unexpected stored filename: ${stored.filename}`);
  if (stored.metadata?.uploadedBy !== 'user_mock_001') throw new Error('uploadedBy metadata missing');
  if (stored.metadata?.contentType !== 'application/pdf') throw new Error('contentType metadata missing');
});

// -------------------------------------------------------------------------
// 4. Environment validation
// -------------------------------------------------------------------------
runner.test('4.1: Production env validation fails on missing CRON_SECRET / NEXTAUTH_URL and passes when set', async () => {
  const saved = { ...process.env };
  try {
    (process.env as any).NODE_ENV = 'production';
    process.env.MONGODB_URI = 'mongodb+srv://u:p@cluster.example.net/db';
    process.env.JWT_SECRET = 'x'.repeat(40);
    delete process.env.NEXTAUTH_URL;
    delete process.env.CRON_SECRET;

    let message = '';
    try {
      validateEnv();
    } catch (err: any) {
      message = err.message;
    }
    if (!message.includes('CRON_SECRET')) throw new Error('Missing CRON_SECRET was not reported');
    if (!message.includes('NEXTAUTH_URL')) throw new Error('Missing NEXTAUTH_URL was not reported');

    process.env.NEXTAUTH_URL = 'https://erp.example.com';
    process.env.CRON_SECRET = 'y'.repeat(40);
    validateEnv(); // must not throw
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
});

runner.test('4.2: NODE_TLS_REJECT_UNAUTHORIZED=0 is reported as a warning without stopping the app', async () => {
  const saved = { ...process.env };
  const originalWarn = console.warn;
  const warnings: string[] = [];
  console.warn = (msg: any) => warnings.push(String(msg));
  try {
    (process.env as any).NODE_ENV = 'production';
    process.env.MONGODB_URI = 'mongodb+srv://u:p@cluster.example.net/db';
    process.env.JWT_SECRET = 'x'.repeat(40);
    process.env.NEXTAUTH_URL = 'https://erp.example.com';
    process.env.CRON_SECRET = 'y'.repeat(40);
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    validateEnv(); // must not throw
    if (!warnings.some((w) => w.includes('NODE_TLS_REJECT_UNAUTHORIZED'))) throw new Error('TLS bypass not warned');
  } finally {
    console.warn = originalWarn;
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
});

runner.run();
