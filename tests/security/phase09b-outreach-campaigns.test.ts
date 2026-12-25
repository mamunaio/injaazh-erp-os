/**
 * Phase 09B: Outreach campaigns
 *
 * Verifies:
 * 1. Words: nobody is called by a company name, typed lines stay, details of a lead are never HTML, holes are found.
 * 2. An account kept for clients never sends cold mail: not at the launch, the start or in the queue.
 * 3. Nobody is written to by two campaigns, after a reply, or while being talked to.
 * 4. Follow-ups: never before the account was read, never after an answer, always from the first address.
 * 5. Trouble with the mail account or a stopped run costs no lead, and no mail goes out twice.
 * 6. Unsubscribe links outlive the campaign, sending hours are right, and "goes by itself" is only said when true.
 *
 * Uses an in-memory stand-in for the Mongoose models (no database, no network).
 * Run via: npx tsx tests/security/phase09b-outreach-campaigns.test.ts
 */

import './test-env';

let currentTestCookie: string | null = null;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextHeaders = require('next/headers');
nextHeaders.cookies = async () => ({
  get: (name: string) => (name === 'user_token' && currentTestCookie ? { name: 'user_token', value: currentTestCookie } : undefined),
});
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextCache = require('next/cache');
nextCache.revalidatePath = () => {};

import { createOutreachCampaign, deleteOutreachCampaign, previewCampaignAudience, updateCampaignStatus } from '../../app/actions/outreachActions';
import { POST as unsubscribePost } from '../../app/api/outreach/unsubscribe/[token]/route';
import { generateAuthToken } from '../../lib/auth';
import { POSTAL_LINE } from '../../lib/companyInfo';
import { encrypt } from '../../lib/encryption';
import { hourWords, isSendingTime, mayUseSender, scheduleProblem, sendsByItself } from '../../lib/outreach/campaignRules';
import { isDelayNotice } from '../../lib/outreach/imapSync';
import { brokenPlaceholders, holesFor, renderStep, wordsFor } from '../../lib/outreach/personalize';
import { processOutreachQueue } from '../../lib/outreach/queueProcessor';
import { isBadAddress, senderProblemOf } from '../../lib/outreach/retryPolicy';
import { LeadGenDailyLogModel, LeadGenProspectModel } from '../../models/leadGen';
import { OutreachCampaign, OutreachEvent, OutreachRecipient, OutreachSender, OutreachSuppression } from '../../models/outreach';
import { OutreachConversation, OutreachMessage } from '../../models/outreach/mailbox';
import { memModel, type Doc } from './helpers/mem-model';

const senders = memModel(OutreachSender, 'sender');
const campaigns = memModel(OutreachCampaign, 'campaign');
const recipients = memModel(OutreachRecipient, 'recipient', { unique: ['campaignId', 'email'] });
const events = memModel(OutreachEvent, 'event');
const suppressions = memModel(OutreachSuppression, 'suppression', { unique: ['email'] });
const conversations = memModel(OutreachConversation, 'conversation');
const messages = memModel(OutreachMessage, 'message', { unique: ['mailKey'] });
const leads = memModel(LeadGenProspectModel, 'prospect');
memModel(LeadGenDailyLogModel, 'log');
const stores = [senders, campaigns, recipients, events, suppressions, conversations, messages, leads];

/** Stand-in for the Resend API. The key names the account, so the test sees who sent. */
let sent: { from: string; to: string; subject: string; html: string; text: string; headers: Record<string, string> }[] = [];
let answer = { status: 200, message: '' };
(globalThis as any).fetch = async (url: string, init: any) => {
  if (!String(url).includes('api.resend.com')) throw new Error(`Unexpected fetch ${url}`);
  if (answer.status !== 200) return { ok: false, status: answer.status, json: async () => ({ message: answer.message }) } as any;
  const body = JSON.parse(init.body);
  sent.push({ from: body.from.match(/<(.*)>/)[1], to: body.to[0], subject: body.subject, html: body.html, text: body.text, headers: body.headers });
  return { ok: true, status: 200, json: async () => ({ id: `api-${sent.length}` }) } as any;
};

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\nPhase 09B: Outreach Campaigns\n');
    currentTestCookie = await generateAuthToken({ id: 'user_mock_001', email: 'user@mock.com', role: 'editor', sessionId: 'session_mock_valid_123', tokenVersion: 0 });
    for (const t of this.tests) {
      stores.forEach((s) => (s.length = 0));
      sent = [];
      answer = { status: 200, message: '' };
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

function eq(actual: unknown, expected: unknown, message: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${message}\n       expected: ${e}\n       actual:   ${a}`);
}
const has = (text: string | undefined, part: string, message: string) => {
  if (!text?.includes(part)) throw new Error(`${message}\n       "${part}" is not in: ${text}`);
};

const newSender = (name: string, more: Doc = {}) =>
  (OutreachSender as any).create({
    name, email: `${name}@studio.test`, fromName: 'Studio', providerType: 'resend', apiKey: encrypt('re_test_key'), usageMode: 'cold', status: 'active',
    dailyLimit: 50, sentToday: 0, lastResetDate: new Date().toISOString().slice(0, 10), minDelaySeconds: 0, ...more,
  });

const STEPS = [
  { stepNumber: 1, delayDays: 0, subject: 'About {{company|your site}}', bodyHtml: 'Hi {{firstName|there}},\n\nFirst mail', sendIfNoReply: true },
  { stepNumber: 2, delayDays: 3, subject: 'Re: About {{company|your site}}', bodyHtml: 'Second mail', sendIfNoReply: true },
];
const ALWAYS = { daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startHour: 0, endHour: 23, timezone: 'UTC' };
const person = (email: string, more: Doc = {}) => ({ sourceType: 'csv_import' as const, email, ...more });
const launch = (senderIds: string[], people: Doc[], more: Doc = {}): Promise<any> =>
  createOutreachCampaign({ name: 'Painters', mode: 'cold_outreach', senderIds, steps: STEPS, schedule: ALWAYS, launchImmediately: true, recipients: people as any, ...more });
const run = (more: Doc = {}) => processOutreachQueue({ maxBatch: 10, baseUrl: 'https://erp.studio.test', ...more });
/** Days pass: whatever waits for a later day is due. */
const daysPass = () => recipients.forEach((r) => r.nextSendAt && (r.nextSendAt = new Date(Date.now() - 1000)));
const rowOf = (email: string) => recipients.find((r) => r.email === email)!;

const runner = new TestRunner();

// ---------- 1. Words ----------
runner.test('1.1: nobody is called by the name of their company', () => {
  const avery = { email: 'a@x.test', name: 'Avery Roofing', company: 'Avery Roofing' };
  eq(renderStep(STEPS[0], avery), { subject: 'About Avery Roofing', html: '<p>Hi there,</p><p>First mail</p>', text: 'Hi there,\n\nFirst mail' }, 'company as a name');
  eq(wordsFor({ ...avery, name: 'Dana Avery' }).firstName, 'Dana', 'a real name');
  eq(wordsFor({ email: 'a@x.test', company: 'Avery', variables: { firstName: 'Avery' } }).firstName, 'Avery', 'a first name that was given is kept');
});

runner.test('1.2: typed lines stay lines, and details of a lead are never read as HTML', () => {
  const bad = { email: 'a@x.test', company: 'Smith & <img src=x onerror=alert(1)>' };
  eq(renderStep({ subject: 's', bodyHtml: 'One\nTwo\n\n{{company}}' }, bad).html, '<p>One<br>Two</p><p>Smith &amp; &lt;img src=x onerror=alert(1)&gt;</p>', 'typed');
  eq(renderStep({ subject: 's', bodyHtml: '<p>{{company}}</p>' }, bad).html, '<p>Smith &amp; &lt;img src=x onerror=alert(1)&gt;</p>', 'designed');
  eq(renderStep({ subject: '{{company}}', bodyHtml: 'x' }, { email: 'a@x.test', company: 'Smith & Co' }).subject, 'Smith & Co', 'a subject is no HTML');
});

runner.test('1.3: a word that would leave a hole is found', () => {
  const steps = [{ subject: 'For {{company}}', bodyHtml: 'Hi {{name}}, {{city|your area}} {{gap|}}' }];
  eq(holesFor(steps, wordsFor({ email: 'a@x.test', company: 'Cedar' })), ['name', 'gap'], 'holes');
});

runner.test('1.4: spaces in a placeholder are fine, a slip in one is found', () => {
  const words = { email: 'a@x.test', company: 'Cedar' };
  eq(renderStep({ subject: '{{ company }}', bodyHtml: 'About {{gap | your online visibility}}.' }, words).text, 'About your online visibility.', 'space before the bar');
  const slips = (bodyHtml: string) => brokenPlaceholders([{ subject: 'For {{ company | you }}', bodyHtml }]);
  eq(slips('<style>p{color:red}</style>Hi {{name|there}}, {{gap}}'), [], 'nothing wrong');
  eq(slips('Hi {{gap your online visibility}}'), ['{{gap your online visibility}}'], 'no bar');
  eq([slips('Hi {name},'), slips('Hi {{name},'), slips('Hi {name}},'), slips('Hi {{first name|there}},')], [['{name}'], ['{{name}'], ['{name}}'], ['{{first name|there}}']], 'braces and spaces');
});

runner.test('1.5: a cold mail says who writes and from where, and carries no tracking unless ticked', async () => {
  const account = await newSender('main', { usageMode: 'both' });
  await launch([account._id], [person('a@x.test')]);
  await launch([account._id], [person('b@x.test')], { mode: 'client_update' });
  await launch([account._id], [person('c@x.test')], { includeUnsubscribe: false, trackOpens: true, trackClicks: true });
  await run();
  const mail = (email: string) => sent.find((m) => m.to === email)!;
  has(mail('a@x.test').html, POSTAL_LINE, 'under the mail');
  has(mail('a@x.test').text, POSTAL_LINE, 'in the plain text');
  has(mail('a@x.test').html, '/unsubscribe/', 'next to the way out');
  eq(/\/track\//.test(mail('a@x.test').html), false, 'no tracking');
  eq(mail('b@x.test').html.includes(POSTAL_LINE), false, 'clients know who writes');
  has(mail('c@x.test').html, POSTAL_LINE, 'also without the unsubscribe link');
  has(mail('c@x.test').html, '/track/open/', 'tracking when ticked');
});

// ---------- 2. Accounts ----------
runner.test('2.1: an account for clients cannot be used for a cold campaign', async () => {
  const client = await newSender('gmail', { usageMode: 'client' });
  const refused = await launch([client._id], [person('a@x.test')]);
  eq([refused.success, campaigns.length], [false, 0], 'nothing was made');
  has(refused.error, 'kept for clients', 'says why');
  eq((await launch([client._id], [person('a@x.test')], { mode: 'client_update' })).success, true, 'client updates may');
  eq([mayUseSender('cold_outreach', 'both'), mayUseSender('client_update', 'cold')], [true, false], 'rules');
});

runner.test('2.2: an account that became one for clients later stops sending the cold campaign', async () => {
  const account = await newSender('main');
  await launch([account._id], [person('a@x.test'), person('b@x.test')]);
  senders[0].usageMode = 'client';
  const res = await run();
  eq([sent.length, res.processed], [0, 0], 'nothing goes out');
  has(res.skippedReasons.join(' '), 'no account that can send it', 'says why');
  await updateCampaignStatus(campaigns[0]._id, 'paused');
  has(((await updateCampaignStatus(campaigns[0]._id, 'running')) as any).error, 'kept for clients', 'it cannot be started either');
});

// ---------- 3. People ----------
runner.test('3.1: a person waits in one campaign only', async () => {
  const account = await newSender('main');
  await launch([account._id], [person('a@x.test')]);
  const second = await launch([account._id], [person('A@x.test'), person('b@x.test')]);
  has(second.message, '1 in another campaign', 'told');
  eq(recipients.map((r) => r.email), ['a@x.test', 'b@x.test'], 'one row each');
  eq((await launch([account._id], [person('a@x.test')])).success, false, 'nobody left');
});

runner.test('3.2: who replied or is being talked to gets no cold mail, who was only mailed gets one when asked', async () => {
  const account = await newSender('main');
  await (OutreachConversation as any).create({ contactEmail: 'wrote@x.test', lastInAt: new Date() });
  await (LeadGenProspectModel as any).create({ id: 'L1', businessEmail: 'won@x.test', status: 'Won' });
  await (OutreachRecipient as any).create({ campaignId: 'old', email: 'cold@x.test', status: 'sent', lastSentAt: new Date(Date.now() - 86_400_000) });
  const people = ['wrote@x.test', 'won@x.test', 'cold@x.test', 'new@x.test'].map((e) => person(e));
  const look: any = await previewCampaignAudience({ mode: 'cold_outreach', steps: STEPS, recipients: people });
  eq([look.data.count, look.data.left], [1, { suppressed: 0, waiting: 0, replied: 1, talking: 1, mailed: 1 }], 'shown before the launch');
  await launch([account._id], people, { includeMailed: true });
  eq(recipients.filter((r) => r.campaignId !== 'old').map((r) => r.email), ['cold@x.test', 'new@x.test'], 'who is in');
  eq(((await previewCampaignAudience({ mode: 'client_update', steps: STEPS, recipients: people })) as any).data.count, 4, 'client updates go to all');
});

runner.test('3.3: no launch with a hole in the mail, a draft may have one', async () => {
  const account = await newSender('main');
  const steps = [{ ...STEPS[0], bodyHtml: 'Hi {{name}},\n\nx' }];
  has((await launch([account._id], [person('a@x.test')], { steps })).error, '{{name|there}}', 'says what to write');
  has((await launch([account._id], [person('a@x.test')], { steps: [{ ...STEPS[0], bodyHtml: 'About {{gap your site}}' }] })).error, 'would go out as it stands', 'a slip');
  eq(campaigns.length, 0, 'nothing was made');
  eq((await launch([account._id], [person('a@x.test')], { steps, launchImmediately: false })).success, true, 'draft');
  has(((await updateCampaignStatus(campaigns[0]._id, 'running')) as any).error, 'Not started', 'the draft cannot start');
});

runner.test('3.4: a draft that is started later leaves out who was mailed or unsubscribed meanwhile', async () => {
  const account = await newSender('main');
  await launch([account._id], ['a@x.test', 'b@x.test', 'c@x.test'].map((e) => person(e)), { launchImmediately: false });
  await (OutreachRecipient as any).create({ campaignId: 'other', email: 'a@x.test', status: 'sent', lastSentAt: new Date(Date.now() + 1000) });
  await (OutreachSuppression as any).create({ email: 'b@x.test', reason: 'unsubscribed' });
  eq(((await updateCampaignStatus(campaigns[0]._id, 'running')) as any).success, true, 'started');
  await run();
  eq(sent.map((m) => m.to), ['c@x.test'], 'only the third');
});

// ---------- 4. Follow-ups ----------
runner.test('4.1: the whole sequence goes out once, from the same address', async () => {
  const [one, two] = [await newSender('one'), await newSender('two')];
  await launch([one._id, two._id], [person('a@x.test', { company: 'Cedar' }), person('b@x.test')]);
  await run();
  eq(new Set(sent.map((m) => m.from)).size, 2, 'the accounts take turns');
  await run();
  eq(sent.length, 2, 'the follow-up waits for its day');
  const first = new Map(sent.map((m) => [m.to, m.from]));
  daysPass();
  // The first account is full. Its person waits instead of hearing from a stranger.
  const full = senders.find((s) => s.email === first.get('a@x.test'))!;
  full.sentToday = full.dailyLimit;
  await run();
  eq(sent.slice(2).map((m) => [m.to, m.from]), [['b@x.test', first.get('b@x.test')]], 'only from the first address');
  full.sentToday = 0;
  await run();
  eq([sent.length, sent[3].from, sent[3].subject], [4, first.get('a@x.test'), 'Re: About Cedar'], 'later');
  await run();
  eq([sent.length, campaigns[0].status, campaigns[0].stats.sent], [4, 'completed', 4], 'finished');
});

runner.test('4.2: no follow-up while the account cannot be read, first mails go on', async () => {
  // Nothing listens on this port, as when the mail server is down or the password changed.
  const account = await newSender('main', { imapEnabled: true, imapHost: '127.0.0.1', imapPort: 1, smtpPass: encrypt('x') });
  await launch([account._id], [person('a@x.test')]);
  await run();
  daysPass();
  await launch([account._id], [person('b@x.test')], { name: 'Second' });
  recipients.find((r) => r.email === 'b@x.test')!.campaignId = campaigns[0]._id;
  const res = await run();
  eq(sent.map((m) => m.to), ['a@x.test', 'b@x.test'], 'the follow-up to a waits');
  has(res.skippedReasons.join(' '), 'could not be read', 'says why');
});

runner.test('4.3: who wrote back in another conversation, or was called, gets no follow-up', async () => {
  const account = await newSender('main');
  await (LeadGenProspectModel as any).create({ id: 'L1', businessEmail: 'lead@x.test', status: 'New' });
  await launch([account._id], [person('a@x.test'), person('lead@x.test', { sourceType: 'lead_gen_prospect', sourceId: 'L1' })]);
  await run();
  daysPass();
  await (OutreachConversation as any).create({ contactEmail: 'a@x.test', lastInAt: new Date(Date.now() + 1000) });
  leads[0].status = 'Call booked';
  await run();
  eq(sent.length, 2, 'no follow-up');
  has(rowOf('a@x.test').lastError, 'they wrote to you', 'reason');
  has(rowOf('lead@x.test').lastError, 'Call booked', 'reason');
});

runner.test('4.4: follow-ups go before new people', async () => {
  const account = await newSender('main');
  await launch([account._id], [person('a@x.test'), person('b@x.test'), person('c@x.test')]);
  await run({ maxBatch: 1 });
  recipients.find((r) => r.currentStep === 1)!.nextSendAt = new Date(Date.now() - 1000);
  await run({ maxBatch: 1 });
  eq(sent.map((m) => m.to), ['a@x.test', 'a@x.test'], 'second mail to the first person');
});

// ---------- 5. Trouble ----------
runner.test('5.1: a mail account that is refused costs no lead', async () => {
  const account = await newSender('main');
  await launch([account._id], ['a@x.test', 'b@x.test', 'c@x.test'].map((e) => person(e)));
  answer = { status: 401, message: 'API key is invalid' };
  const res = await run();
  eq([res.failed, res.bounced, senders[0].status, senders[0].sentToday], [0, 0, 'error', 0], 'the account is stopped');
  eq(recipients.map((r) => r.status), ['scheduled', 'scheduled', 'scheduled'], 'all still wait');
  answer = { status: 200, message: '' };
  senders[0].status = 'active';
  await run();
  eq(sent.length, 3, 'all go out after the repair');
});

runner.test('5.2: only a wrong address counts as a bounce', () => {
  const smtp = (responseCode: number, message: string, command = 'RCPT TO') => ({ responseCode, message, command });
  eq([isBadAddress(smtp(550, '550 5.1.1 User unknown')), isBadAddress(smtp(550, '550 No such user here'))], [true, true], 'wrong address');
  const limit = smtp(550, '550-5.4.5 Daily user sending limit exceeded', 'DATA');
  eq([isBadAddress(limit), senderProblemOf(limit)], [false, 'limit'], 'the daily limit of Gmail');
  const spam = smtp(550, '550-5.7.1 Our system has detected that this message is likely unsolicited mail', 'DATA');
  eq([isBadAddress(spam), senderProblemOf(spam)], [false, 'account'], 'called spam');
  eq(senderProblemOf({ code: 'EAUTH', responseCode: 535, message: 'Invalid login' }), 'account', 'password');
  eq(senderProblemOf(smtp(552, '552 5.2.2 Mailbox quota exceeded')), undefined, 'a full mailbox is about one person');
  eq(senderProblemOf(smtp(450, '450 4.2.1 try again later')), undefined, 'wait and retry');
});

runner.test('5.3: a run that stopped in the middle of a mail does not send it again', async () => {
  const account = await newSender('main');
  await launch([account._id], [person('a@x.test'), person('b@x.test')]);
  Object.assign(rowOf('a@x.test'), { sendingStep: 1, lockedUntil: new Date(Date.now() - 1000) });
  await run();
  eq([sent.map((m) => m.to), rowOf('a@x.test').status], [['b@x.test'], 'failed'], 'left for a person to decide');
  has(rowOf('a@x.test').lastError, 'may have arrived', 'reason');
});

runner.test('5.4: an ERP on a PC does not send links that lead nowhere', async () => {
  const account = await newSender('main');
  await launch([account._id], [person('a@x.test')]);
  const res = await run({ baseUrl: 'http://localhost:3000' });
  eq(sent.length, 0, 'nothing sent');
  has(res.skippedReasons.join(' '), 'runs on a PC', 'reason');
});

runner.test('5.5: two runs at once keep the pause between two cold mails', async () => {
  const account = await newSender('main', { minDelaySeconds: 120 });
  await launch([account._id], ['a@x.test', 'b@x.test', 'c@x.test'].map((e) => person(e)));
  await Promise.all([run(), run()]);
  eq(sent.length, 1, 'one mail');
});

runner.test('5.6: "still trying" is not a failed delivery', () => {
  eq(isDelayNotice({ subject: 'Delivery Status Notification (Delay)', text: 'x', attachments: [] }), true, 'gmail');
  eq(isDelayNotice({ subject: 'Delivery Status Notification (Failure)', text: 'x', attachments: [] }), false, 'failure');
  const report = (action: string) => [{ contentType: 'message/delivery-status', content: Buffer.from(`Final-Recipient: rfc822; a@x.test\r\nAction: ${action}\r\n`) }] as any;
  eq([isDelayNotice({ subject: 'Warning', text: '', attachments: report('delayed') }), isDelayNotice({ subject: 'Mail delayed?', text: '', attachments: report('failed') })], [true, false], 'report');
});

// ---------- 6. The rest ----------
runner.test('6.1: the unsubscribe link of a deleted campaign still works, and its people are not forgotten', async () => {
  const account = await newSender('main');
  await launch([account._id], [person('a@x.test'), person('b@x.test')]);
  await run({ maxBatch: 1 });
  const token = rowOf('a@x.test').trackingToken;
  eq(((await deleteOutreachCampaign(campaigns[0]._id)) as any).success, true, 'deleted');
  eq(recipients.map((r) => [r.email, r.status]), [['a@x.test', 'sent']], 'only who was mailed is kept, without a follow-up');
  await unsubscribePost(new Request('https://erp.studio.test/x', { method: 'POST', body: 'List-Unsubscribe=One-Click' }) as any, { params: Promise.resolve({ token }) });
  eq(suppressions.map((s) => s.email), ['a@x.test'], 'unsubscribed');
});

runner.test('6.2: sending hours are those of the leads', () => {
  const hours = { daysOfWeek: [1, 2, 3, 4, 5], startHour: 9, endHour: 16, timezone: 'America/New_York' };
  // Thursday, December 24, 2026: 16:59 and 17:00 in New York, then Saturday noon.
  eq(['2026-12-24T14:00:00Z', '2026-12-24T21:59:00Z', '2026-12-24T22:00:00Z', '2026-12-26T17:00:00Z'].map((t) => isSendingTime(hours, new Date(t))), [true, true, false, false], 'window');
  eq([scheduleProblem(hours), Boolean(scheduleProblem({ ...hours, timezone: 'Texas' })), Boolean(scheduleProblem({ ...hours, endHour: 24 }))], ['', true, true], 'checked before saving');
  eq([hourWords(0), hourWords(12), hourWords(17), hourWords(24)], ['12 AM', '12 PM', '5 PM', '12 AM'], 'words');
});

runner.test('6.3: "goes out by itself" needs a run a few minutes ago', () => {
  const now = Date.now();
  eq([sendsByItself(null), sendsByItself(new Date(now - 6 * 60_000), now), sendsByItself(new Date(now - 60 * 60_000), now)], [false, true, false], 'automatic');
});

runner.run();
