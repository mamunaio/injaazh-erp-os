/**
 * Phase 04B: Outreach delivery safety + Quick Send
 *
 * Verifies:
 * 1. Retry policy: temporary vs permanent errors, backoff.
 * 2. Queue: two parallel runs never send the same step twice.
 * 3. Queue: daily sender limit holds; suppressed recipients are skipped.
 * 4. Queue: temporary failures retry with backoff and give the quota slot back.
 * 5. Unsubscribe asks first, then adds the address to the global suppression list.
 * 6. Quick Send: sends, reuses the recipient row, blocks suppressed/over-quota.
 * 7. Campaign creation leaves suppressed addresses out; viewers cannot Quick Send.
 *
 * Uses an in-memory stand-in for the Mongoose models (no database, no network).
 * Run via: npx tsx tests/security/phase04b-outreach-delivery.test.ts
 */

import './test-env';

let currentTestCookie: string | null = null;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextHeaders = require('next/headers');
nextHeaders.cookies = async () => ({
  get: (name: string) =>
    name === 'user_token' && currentTestCookie ? { name: 'user_token', value: currentTestCookie } : undefined,
});
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextCache = require('next/cache');
nextCache.revalidatePath = () => {};

import crypto from 'crypto';
import {
  OutreachCampaign,
  OutreachEvent,
  OutreachRecipient,
  OutreachSender,
  OutreachSuppression,
} from '../../models/outreach';
import { OutreachConversation, OutreachMessage } from '../../models/outreach/mailbox';
import { LeadGenProspectModel } from '../../models/leadGen';
import { encrypt } from '../../lib/encryption';
import { processOutreachQueue } from '../../lib/outreach/queueProcessor';
import { sendQuickEmail } from '../../lib/outreach/quickSend';
import { isTransientHttpStatus, isTransientSmtpError, retryDelayMs, shouldRetry } from '../../lib/outreach/retryPolicy';
import { GET as unsubscribeGet, POST as unsubscribePost } from '../../app/api/outreach/unsubscribe/[token]/route';
import { createOutreachCampaign, sendOutreachQuickEmail } from '../../app/actions/outreachActions';
import { generateAuthToken } from '../../lib/auth';
import { memModel, type Doc } from './helpers/mem-model';

const senders = memModel(OutreachSender, 'sender');
const campaigns = memModel(OutreachCampaign, 'campaign');
const recipients = memModel(OutreachRecipient, 'recipient', { unique: ['campaignId', 'email'] });
const events = memModel(OutreachEvent, 'event');
const suppressions = memModel(OutreachSuppression, 'suppression', { unique: ['email'] });

const conversations = memModel(OutreachConversation, 'conversation');
const messages = memModel(OutreachMessage, 'message', { unique: ['mailKey'] });
memModel(LeadGenProspectModel, 'prospect');

function resetStores() {
  for (const s of [senders, campaigns, recipients, events, suppressions, conversations, messages]) s.length = 0;
}

// ============================================================================
// Fake email API (Resend) — records every send
// ============================================================================
let sendCalls: Array<{ to: string; subject: string; html: string; text: string; headers: Record<string, string> }> = [];
let nextApiStatus = 200;
(globalThis as any).fetch = async (url: string, init: any) => {
  if (!String(url).includes('api.resend.com')) throw new Error(`Unexpected fetch ${url}`);
  // Yield so parallel queue runs interleave like real network calls.
  await new Promise((r) => setTimeout(r, 5));
  if (nextApiStatus !== 200) {
    return { ok: false, status: nextApiStatus, json: async () => ({ message: `HTTP ${nextApiStatus}` }) } as any;
  }
  const body = JSON.parse(init.body);
  sendCalls.push({ to: body.to[0], subject: body.subject, html: body.html, text: body.text, headers: body.headers || {} });
  return { ok: true, status: 200, json: async () => ({ id: `msg-${sendCalls.length}` }) } as any;
};

const TODAY = new Date().toISOString().split('T')[0];

async function seedSender(overrides: Doc = {}) {
  return (OutreachSender as any).create({
    name: 'Main',
    email: 'hello@injaazh.test',
    fromName: 'Injaazh',
    providerType: 'resend',
    apiKey: encrypt('re_test_key'),
    usageMode: 'both',
    dailyLimit: 50,
    sentToday: 0,
    lastResetDate: TODAY,
    minDelaySeconds: 0,
    status: 'active',
    ...overrides,
  });
}

async function seedCampaign(senderId: string, emails: string[], overrides: Doc = {}) {
  const campaign = await (OutreachCampaign as any).create({
    name: 'Test campaign',
    mode: 'client_update', // no sending window / throttle in the way
    status: 'running',
    senderIds: [senderId],
    steps: [{ stepNumber: 1, delayDays: 0, subject: 'Hi {{name}}', bodyHtml: '<p>Hello</p>', sendIfNoReply: true }],
    trackOpens: false,
    trackClicks: false,
    includeUnsubscribe: true,
    stats: { total: emails.length, sent: 0, opened: 0, clicked: 0, replied: 0, bounced: 0, unsubscribed: 0, failed: 0 },
    ...overrides,
  });
  for (const email of emails) {
    await (OutreachRecipient as any).create({
      campaignId: String(campaign._id),
      sourceType: 'csv_import',
      email,
      name: 'Pat',
      variables: {},
      currentStep: 0,
      status: 'scheduled',
      nextSendAt: new Date(Date.now() - 1000),
      messageIds: [],
      attempts: 0,
      lockedUntil: null,
      trackingToken: crypto.randomBytes(8).toString('hex'),
    });
  }
  return campaign;
}

// ============================================================================
// Runner
// ============================================================================
class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\n===============================================================');
    console.log('📬 Phase 04B: Outreach Delivery Safety & Quick Send');
    console.log('===============================================================\n');
    for (const t of this.tests) {
      resetStores();
      sendCalls = [];
      nextApiStatus = 200;
      currentTestCookie = null;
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
const ctx = { userEmail: 'owner@injaazh.test', baseUrl: 'https://erp.injaazh.test' };

// ---------------------------------------------------------------------------
runner.test('1.1: Retry policy separates temporary from permanent errors', () => {
  eq(isTransientSmtpError({ responseCode: 421, message: 'Service not available' }), true, '421');
  eq(isTransientSmtpError({ responseCode: 550, message: 'User unknown' }), false, '550');
  eq(isTransientSmtpError({ code: 'ETIMEDOUT', message: 'x' }), true, 'timeout');
  eq(isTransientSmtpError({ message: 'Invalid login: 535 auth failed' }), false, 'auth failure');
  eq(isTransientSmtpError({ message: 'fetch failed' }), true, 'network');
  eq([isTransientHttpStatus(429), isTransientHttpStatus(503), isTransientHttpStatus(422)], [true, true, false], 'http');
  eq([retryDelayMs(1), retryDelayMs(2), retryDelayMs(3)].map((ms) => ms / 60000), [5, 30, 120], 'backoff minutes');
  eq([shouldRetry(1, true), shouldRetry(4, true), shouldRetry(1, false)], [true, false, false], 'shouldRetry');
});

runner.test('2.1: Two parallel queue runs send each step exactly once', async () => {
  const sender = await seedSender();
  await seedCampaign(String(sender._id), ['a@x.test', 'b@x.test', 'c@x.test']);

  const [r1, r2] = await Promise.all([
    processOutreachQueue({ maxBatch: 10, baseUrl: ctx.baseUrl }),
    processOutreachQueue({ maxBatch: 10, baseUrl: ctx.baseUrl }),
  ]);

  eq(sendCalls.map((c) => c.to).sort(), ['a@x.test', 'b@x.test', 'c@x.test'], 'each address once');
  eq(r1.sent + r2.sent, 3, 'combined sent count');
  eq(senders[0].sentToday, 3, 'quota counted once per email');
  eq(recipients.every((r) => r.status === 'sent' && r.lockedUntil === null), true, 'all sent and unlocked');
});

runner.test('2.2: Daily sender limit holds across parallel runs', async () => {
  const sender = await seedSender({ dailyLimit: 2 });
  await seedCampaign(String(sender._id), ['a@x.test', 'b@x.test', 'c@x.test', 'd@x.test']);
  await Promise.all([
    processOutreachQueue({ maxBatch: 10, baseUrl: ctx.baseUrl }),
    processOutreachQueue({ maxBatch: 10, baseUrl: ctx.baseUrl }),
  ]);
  eq(sendCalls.length, 2, 'only two emails');
  eq(senders[0].sentToday, 2, 'counter at limit');
  eq(recipients.filter((r) => r.status === 'scheduled').length, 2, 'rest still queued');
});

runner.test('3.1: Suppressed recipients are skipped and marked', async () => {
  const sender = await seedSender();
  await seedCampaign(String(sender._id), ['keep@x.test', 'gone@x.test']);
  await (OutreachSuppression as any).create({ email: 'gone@x.test', reason: 'unsubscribed' });

  const res = await processOutreachQueue({ maxBatch: 10, baseUrl: ctx.baseUrl });
  eq(sendCalls.map((c) => c.to), ['keep@x.test'], 'only the allowed address');
  eq(res.suppressed, 1, 'summary counts suppressed');
  eq(recipients.find((r) => r.email === 'gone@x.test')?.status, 'suppressed', 'status');
});

runner.test('4.1: Temporary failures retry with backoff, then fail after 4 attempts', async () => {
  const sender = await seedSender();
  await seedCampaign(String(sender._id), ['flaky@x.test']);
  nextApiStatus = 503;

  const first = await processOutreachQueue({ maxBatch: 10, baseUrl: ctx.baseUrl });
  let r = recipients[0];
  eq([first.retried, first.failed, r.status, r.attempts], [1, 0, 'scheduled', 1], 'first failure re-queued');
  const waitMin = Math.round((new Date(r.nextSendAt).getTime() - Date.now()) / 60000);
  eq(waitMin, 5, 'retries in 5 minutes');
  eq(senders[0].sentToday, 0, 'quota slot returned');

  for (let i = 0; i < 3; i++) {
    recipients[0].nextSendAt = new Date(Date.now() - 1000);
    await processOutreachQueue({ maxBatch: 10, baseUrl: ctx.baseUrl });
  }
  r = recipients[0];
  eq([r.status, r.attempts], ['failed', 4], 'gives up after 4 attempts');
  eq(campaigns[0].stats.failed, 1, 'failed counted once');
});

runner.test('4.2: Permanent API errors fail immediately without retry', async () => {
  const sender = await seedSender();
  await seedCampaign(String(sender._id), ['bad@x.test']);
  nextApiStatus = 422;
  const res = await processOutreachQueue({ maxBatch: 10, baseUrl: ctx.baseUrl });
  eq([res.failed, res.retried, recipients[0].status], [1, 0, 'failed'], 'no retry');
});

runner.test('5.1: Unsubscribe link puts the address on the global list', async () => {
  const sender = await seedSender();
  await seedCampaign(String(sender._id), ['leaver@x.test']);
  const token = recipients[0].trackingToken;
  const visit = (init?: RequestInit) => new Request(`https://erp.injaazh.test/api/outreach/unsubscribe/${token}`, init) as any;
  const context = { params: Promise.resolve({ token }) };

  // A virus scanner opens the link. That only shows a question.
  const asked = await (await unsubscribeGet(visit(), context)).text();
  eq([asked.includes('<form method="post">'), suppressions.length, recipients[0].status], [true, 0, 'scheduled'], 'opening the link changes nothing');

  const done = await (await unsubscribePost(visit({ method: 'POST', body: 'from=page' }), context)).text();
  eq(done.includes('You are unsubscribed'), true, 'the button answers with a page');
  eq(suppressions.map((s) => [s.email, s.reason]), [['leaver@x.test', 'unsubscribed']], 'suppressed');

  const quick = await sendQuickEmail(
    { senderId: String(sender._id), to: 'LEAVER@x.test', subject: 'Hi', bodyHtml: '<p>Hi</p>' },
    ctx
  );
  eq([quick.success, quick.code], [false, 'suppressed'], 'Quick Send refuses an unsubscribed person');
  eq(sendCalls.length, 0, 'nothing sent');
});

runner.test('6.1: Quick Send delivers, tracks and reuses one recipient row', async () => {
  const sender = await seedSender();
  const input = {
    senderId: String(sender._id),
    to: 'Client@Example.test',
    toName: 'Sam Lee',
    subject: 'Hello {{firstName}}',
    bodyHtml: '<p>Hi {{firstName}}, <a href="https://injaazh.com">see</a></p>',
  };
  const first = await sendQuickEmail(input, ctx);
  const second = await sendQuickEmail({ ...input, subject: 'Follow up' }, ctx);

  eq([first.success, second.success], [true, true], 'both sent');
  eq(sendCalls.map((c) => [c.to, c.subject]), [['client@example.test', 'Hello Sam'], ['client@example.test', 'Follow up']], 'rendered');
  eq(campaigns.filter((c) => c.isQuickSend).length, 1, 'one system campaign');
  eq([campaigns[0].status, campaigns[0].stats.sent, campaigns[0].stats.total], ['completed', 2, 1], 'stats');
  eq(recipients.length, 1, 'one recipient row');
  eq([recipients[0].messageIds.length, recipients[0].status], [2, 'sent'], 'thread ids for reply matching');
  eq(events.filter((e) => e.type === 'sent' && e.metadata.quickSend).length, 2, 'events logged');
  eq(senders[0].sentToday, 2, 'quota used');

  // The queue must never pick up the Quick Send campaign.
  const q = await processOutreachQueue({ maxBatch: 10, baseUrl: ctx.baseUrl });
  eq([q.processed, sendCalls.length], [0, 2], 'queue ignores quick sends');
});

runner.test('6.2: Quick Send validates input and respects the daily limit', async () => {
  const sender = await seedSender({ dailyLimit: 1, sentToday: 1 });
  const base = { senderId: String(sender._id), subject: 'Hi', bodyHtml: '<p>Hi</p>' };

  eq((await sendQuickEmail({ ...base, to: 'not-an-email' }, ctx)).code, 'invalid', 'bad email');
  eq((await sendQuickEmail({ ...base, to: 'a@x.test', bodyHtml: '<p> </p>' }, ctx)).code, 'invalid', 'empty body');
  eq((await sendQuickEmail({ ...base, to: 'a@x.test' }, ctx)).code, 'quota', 'over limit');

  senders[0].status = 'paused';
  eq((await sendQuickEmail({ ...base, to: 'a@x.test' }, ctx)).code, 'sender', 'paused sender');

  senders[0].status = 'active';
  senders[0].sentToday = 0;
  nextApiStatus = 500;
  const failed = await sendQuickEmail({ ...base, to: 'a@x.test' }, ctx);
  eq([failed.code, senders[0].sentToday], ['failed', 0], 'failed send gives the slot back');
  if (!/temporary/i.test(failed.error || '')) throw new Error('Expected a "temporary problem" hint');
});

runner.test('6.3: A mail to one person is plain unless tracking or the unsubscribe link is asked for', async () => {
  const sender = await seedSender();
  const input = { senderId: String(sender._id), to: 'sam@x.test', subject: 'Hi', bodyHtml: '<p>Hi, <a href="https://injaazh.com">see</a></p>' };
  await sendQuickEmail(input, ctx);
  eq([sendCalls[0].html, sendCalls[0].headers], [input.bodyHtml, {}], 'sent as written');
  if (/unsubscribe/i.test(sendCalls[0].text)) throw new Error('unsubscribe line in the plain text');
  eq(events[0].metadata.opens, false, 'does not count for the open rate');

  await sendQuickEmail({ ...input, trackOpens: true, trackClicks: true, includeUnsubscribe: true }, ctx);
  const { html, headers } = sendCalls[1];
  eq(['/track/open/', '/track/click/', '/unsubscribe/'].every((x) => html.includes(x)), true, 'all three in the mail');
  eq(Boolean(headers['List-Unsubscribe']), true, 'header');
});

runner.test('6.4: Campaign mail keeps its tracking and unsubscribe link', async () => {
  const sender = await seedSender();
  await seedCampaign(String(sender._id), ['cold@x.test']);
  Object.assign(campaigns[0], { trackOpens: true, trackClicks: true });
  await processOutreachQueue({ maxBatch: 10, baseUrl: ctx.baseUrl });
  eq(['/track/open/', '/unsubscribe/'].every((x) => sendCalls[0].html.includes(x)), true, 'still in the mail');
  eq(Boolean(sendCalls[0].headers['List-Unsubscribe']), true, 'header');
});

runner.test('7.1: Campaign creation leaves suppressed addresses out', async () => {
  const sender = await seedSender();
  await (OutreachSuppression as any).create({ email: 'blocked@x.test', reason: 'bounced' });
  currentTestCookie = await generateAuthToken({
    id: 'user_mock_001',
    email: 'user@mock.com',
    role: 'editor',
    sessionId: 'session_mock_valid_123',
    tokenVersion: 0,
  });
  const res: any = await createOutreachCampaign({
    name: 'Mixed',
    mode: 'cold_outreach',
    senderIds: [String(sender._id)],
    steps: [{ stepNumber: 1, delayDays: 0, subject: 'Hi', bodyHtml: '<p>Hi</p>', sendIfNoReply: true }],
    recipients: [
      { sourceType: 'csv_import', email: 'ok@x.test' },
      { sourceType: 'csv_import', email: 'Blocked@x.test' },
    ],
  });
  if (!res.success) throw new Error(res.error);
  eq(recipients.map((r) => r.email), ['ok@x.test'], 'only allowed recipient queued');
  if (!/1 suppressed/.test(res.message)) throw new Error(`Message should mention the skip: ${res.message}`);
});

runner.test('7.2: Viewers cannot use Quick Send', async () => {
  const sender = await seedSender();
  currentTestCookie = await generateAuthToken({
    id: 'u_v',
    email: 'v@i.com',
    role: 'viewer',
    sessionId: 'session_mock_valid_123',
    tokenVersion: 0,
  });
  const res: any = await sendOutreachQuickEmail({
    senderId: String(sender._id),
    to: 'a@x.test',
    subject: 'Hi',
    bodyHtml: '<p>Hi</p>',
  });
  eq(res.success, false, 'refused');
  eq(sendCalls.length, 0, 'nothing sent');
});

runner.run();
