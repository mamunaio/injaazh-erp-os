/**
 * Phase 04B: Outreach delivery safety + Quick Send
 *
 * Verifies:
 * 1. Retry policy: temporary vs permanent errors, backoff.
 * 2. Queue: two parallel runs never send the same step twice.
 * 3. Queue: daily sender limit holds; suppressed recipients are skipped.
 * 4. Queue: temporary failures retry with backoff and give the quota slot back.
 * 5. Unsubscribe adds the address to the global suppression list.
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
import { encrypt } from '../../lib/encryption';
import { processOutreachQueue } from '../../lib/outreach/queueProcessor';
import { sendQuickEmail } from '../../lib/outreach/quickSend';
import { isTransientHttpStatus, isTransientSmtpError, retryDelayMs, shouldRetry } from '../../lib/outreach/retryPolicy';
import { GET as unsubscribeGet } from '../../app/api/outreach/unsubscribe/[token]/route';
import { createOutreachCampaign, sendOutreachQuickEmail } from '../../app/actions/outreachActions';
import { generateAuthToken } from '../../lib/auth';

// ============================================================================
// Minimal in-memory Mongoose stand-in (only the operators these modules use)
// ============================================================================
type Doc = Record<string, any>;

const getPath = (o: any, path: string) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), o);
const setPath = (o: any, path: string, value: any) => {
  const keys = path.split('.');
  let cur = o;
  keys.slice(0, -1).forEach((k) => (cur = cur[k] ??= {}));
  cur[keys[keys.length - 1]] = value;
};
const cmp = (a: any) => (a instanceof Date ? a.getTime() : a);
const same = (a: any, b: any) => String(cmp(a)) === String(cmp(b));

function matchValue(value: any, cond: any): boolean {
  if (cond !== null && typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond)) {
    return Object.entries(cond).every(([op, arg]: [string, any]) => {
      switch (op) {
        case '$in':
          return Array.isArray(value) ? value.some((v) => arg.some((a: any) => same(v, a))) : arg.some((a: any) => same(value, a));
        case '$ne':
          return !same(value, arg);
        case '$lte':
          return value != null && cmp(value) <= cmp(arg);
        case '$gt':
          return value != null && cmp(value) > cmp(arg);
        case '$gte':
          return value != null && cmp(value) >= cmp(arg);
        case '$exists':
          return arg ? value !== undefined : value === undefined;
        case '$regex':
          return new RegExp(arg).test(String(value ?? ''));
        default:
          throw new Error(`Unsupported operator ${op}`);
      }
    });
  }
  if (cond === null) return value === null || value === undefined;
  if (Array.isArray(value)) return value.some((v) => same(v, cond));
  return same(value, cond);
}

function matches(doc: Doc, filter: Doc): boolean {
  return Object.entries(filter || {}).every(([key, cond]) => {
    if (key === '$or') return (cond as Doc[]).some((f) => matches(doc, f));
    if (key === '$and') return (cond as Doc[]).every((f) => matches(doc, f));
    if (key === '$expr') {
      const [op, [a, b]] = Object.entries(cond as Doc)[0] as [string, [string, string]];
      const va = getPath(doc, a.slice(1));
      const vb = getPath(doc, b.slice(1));
      if (op === '$lt') return va < vb;
      throw new Error(`Unsupported $expr ${op}`);
    }
    return matchValue(getPath(doc, key), cond);
  });
}

function applyUpdate(doc: Doc, update: Doc, inserting: boolean) {
  for (const [op, fields] of Object.entries(update)) {
    if (op === '$set' || (op === '$setOnInsert' && inserting)) {
      Object.entries(fields as Doc).forEach(([k, v]) => setPath(doc, k, v));
    } else if (op === '$inc') {
      Object.entries(fields as Doc).forEach(([k, v]) => setPath(doc, k, (getPath(doc, k) || 0) + (v as number)));
    } else if (op === '$unset') {
      Object.keys(fields as Doc).forEach((k) => setPath(doc, k, undefined));
    } else if (op !== '$setOnInsert') {
      throw new Error(`Unsupported update ${op}`);
    }
  }
}

function chain(resultFn: () => Doc[], single = false) {
  let rows: Doc[] | null = null;
  let sortSpec: Doc | null = null;
  let limitN: number | null = null;
  const run = () => {
    rows = resultFn();
    if (sortSpec) {
      const entries = Object.entries(sortSpec);
      rows.sort((a, b) => {
        for (const [k, dir] of entries) {
          const va = cmp(getPath(a, k)) ?? 0;
          const vb = cmp(getPath(b, k)) ?? 0;
          if (va < vb) return -1 * (dir as number);
          if (va > vb) return 1 * (dir as number);
        }
        return 0;
      });
    }
    if (limitN !== null) rows = rows.slice(0, limitN);
    return single ? rows[0] ?? null : rows;
  };
  const c: any = {
    sort: (s: Doc) => ((sortSpec = s), c),
    limit: (n: number) => ((limitN = n), c),
    select: () => c,
    lean: () => c,
    exec: async () => run(),
    then: (res: any, rej: any) => Promise.resolve().then(run).then(res, rej),
  };
  return c;
}

let idCounter = 0;
const newId = () => crypto.createHash('md5').update(String(++idCounter)).digest('hex').slice(0, 24);

function memModel(model: any, name: string, opts: { unique?: string[] } = {}) {
  const store: Doc[] = [];
  // Like real Mongoose documents, callers get copies; save() writes the copy back.
  const copy = (raw: Doc) => {
    const c = structuredClone(raw);
    Object.defineProperty(c, 'save', {
      enumerable: false,
      configurable: true,
      value: async () => {
        const i = store.findIndex((d) => same(d._id, c._id));
        if (i >= 0) store[i] = structuredClone(c);
        return c;
      },
    });
    return c;
  };
  const findRaw = (filter: Doc) => store.filter((d) => matches(d, filter));
  const find = (filter: Doc) => findRaw(filter).map(copy);
  const insert = (data: Doc) => {
    if (opts.unique?.length && store.some((d) => opts.unique!.every((k) => same(d[k], data[k])))) {
      const err: any = new Error(`E11000 duplicate key (${name})`);
      err.code = 11000;
      throw err;
    }
    const doc = { _id: newId(), createdAt: new Date(), ...data };
    store.push(doc);
    return copy(doc);
  };

  model.find = (filter: Doc = {}) => chain(() => find(filter));
  model.findOne = (filter: Doc = {}) => chain(() => find(filter), true);
  model.findById = (id: string) => chain(() => find({ _id: id }), true);
  model.countDocuments = async (filter: Doc = {}) => find(filter).length;
  model.create = async (data: Doc) => insert(data);
  model.insertMany = async (rows: Doc[]) => rows.map(insert);
  model.updateOne = async (filter: Doc, update: Doc, o: Doc = {}) => {
    const doc = findRaw(filter)[0];
    if (doc) {
      applyUpdate(doc, update, false);
      return { matchedCount: 1, modifiedCount: 1 };
    }
    if (o.upsert) {
      const fresh: Doc = {};
      Object.entries(filter).forEach(([k, v]) => typeof v !== 'object' && (fresh[k] = v));
      applyUpdate(fresh, update, true);
      insert(fresh);
      return { matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
    }
    return { matchedCount: 0, modifiedCount: 0 };
  };
  model.updateMany = async (filter: Doc, update: Doc) => {
    const rows = findRaw(filter);
    rows.forEach((d) => applyUpdate(d, update, false));
    return { matchedCount: rows.length, modifiedCount: rows.length };
  };
  // Atomic in this single-threaded stand-in, like in MongoDB.
  model.findOneAndUpdate = async (filter: Doc, update: Doc) => {
    const doc = findRaw(filter)[0];
    if (!doc) return null;
    applyUpdate(doc, update, false);
    return copy(doc);
  };
  model.deleteOne = async (filter: Doc) => {
    const i = store.findIndex((d) => matches(d, filter));
    if (i >= 0) store.splice(i, 1);
    return { deletedCount: i >= 0 ? 1 : 0 };
  };
  return store;
}

const senders = memModel(OutreachSender, 'sender');
const campaigns = memModel(OutreachCampaign, 'campaign');
const recipients = memModel(OutreachRecipient, 'recipient', { unique: ['campaignId', 'email'] });
const events = memModel(OutreachEvent, 'event');
const suppressions = memModel(OutreachSuppression, 'suppression', { unique: ['email'] });

function resetStores() {
  for (const s of [senders, campaigns, recipients, events, suppressions]) s.length = 0;
}

// ============================================================================
// Fake email API (Resend) — records every send
// ============================================================================
let sendCalls: Array<{ to: string; subject: string }> = [];
let nextApiStatus = 200;
(globalThis as any).fetch = async (url: string, init: any) => {
  if (!String(url).includes('api.resend.com')) throw new Error(`Unexpected fetch ${url}`);
  // Yield so parallel queue runs interleave like real network calls.
  await new Promise((r) => setTimeout(r, 5));
  if (nextApiStatus !== 200) {
    return { ok: false, status: nextApiStatus, json: async () => ({ message: `HTTP ${nextApiStatus}` }) } as any;
  }
  const body = JSON.parse(init.body);
  sendCalls.push({ to: body.to[0], subject: body.subject });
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
  await unsubscribeGet(new Request(`https://erp.injaazh.test/api/outreach/unsubscribe/${token}`) as any, {
    params: Promise.resolve({ token }),
  } as any);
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
