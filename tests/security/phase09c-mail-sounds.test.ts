/**
 * Phase 09C: Sounds for mail
 *
 * Verifies:
 * 1. A mail that arrives puts one notification in the bell: who wrote and where to read it, never what.
 * 2. Quiet: the first look at an account, old mail, mail between our own accounts, mail from strangers.
 * 3. Only roles with Outreach in their menu get it, and opening the conversation clears it for that person alone.
 * 4. One tab of a browser rings for a mail, once, also after a refresh.
 * 5. The two mail sounds have their own switch, obey the master switch, and are not saved up before the first click.
 *
 * Uses an in-memory stand-in for the Mongoose models (no database, no network).
 * Run via: npx tsx tests/security/phase09c-mail-sounds.test.ts
 */

import './test-env';

import { simpleParser } from 'mailparser';
import { memModel, type Doc } from './helpers/mem-model';

// ---------- A browser with sound ----------
const storage = new Map<string, string>();
const localStorageMock = {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => void storage.set(k, v),
  removeItem: (k: string) => void storage.delete(k),
};
let notes = 0;
const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} };
class FakeAudio {
  state = 'suspended';
  currentTime = 0;
  destination = {};
  resume = async () => {};
  createGain = () => ({ gain: param, connect() {}, disconnect() {} });
  createBiquadFilter = () => ({ frequency: param, Q: param, connect() {}, disconnect() {} });
  createOscillator = () => ({ frequency: param, detune: param, connect() {}, disconnect() {}, stop() {}, start: () => void notes++ });
}
const activation = { hasBeenActive: true };
const lockQueue = { last: Promise.resolve() as Promise<unknown> };
const navigatorMock = {
  userActivation: activation,
  locks: { request: (_name: string, fn: () => unknown) => (lockQueue.last = lockQueue.last.then(fn)) },
};
Object.defineProperty(globalThis, 'navigator', { value: navigatorMock, configurable: true });
(globalThis as any).localStorage = localStorageMock;

let passed = 0;
let failed = 0;
const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => void tests.push([name, fn]);
function eq(actual: unknown, expected: unknown, message: string) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) throw new Error(`${message}\n       expected: ${e}\n       actual:   ${a}`);
}

async function main() {
  const { OutreachSender } = await import('../../models/outreach');
  const { OutreachConversation, OutreachMessage } = await import('../../models/outreach/mailbox');
  const { LeadGenProspectModel } = await import('../../models/leadGen');
  const { default: Notification } = await import('../../models/Notification');
  const { keepReceivedMail, keepSentMail } = await import('../../lib/outreach/mailStore');
  const { mailWasSeen, tellAboutMail } = await import('../../lib/outreach/mailAlert');
  const { claimOncePerBrowser } = await import('../../lib/oncePerBrowser');
  const { sounds, soundSettings, _testing } = await import('../../lib/sound');
  const { notify } = await import('../../lib/notify');

  // Only now: the library for messages looks for a whole page when it finds a window.
  (globalThis as any).window = { localStorage: localStorageMock, AudioContext: FakeAudio, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };

  const senders = memModel(OutreachSender, 'sender');
  const conversations = memModel(OutreachConversation, 'conversation');
  const messages = memModel(OutreachMessage, 'message', { unique: ['mailKey'] });
  const bell = memModel(Notification, 'notification');
  const leads = memModel(LeadGenProspectModel, 'prospect');

  let n = 0;
  const mailFrom = (from: string, subject: string, date = new Date()) =>
    simpleParser([`From: ${from}`, 'To: hello@injaazh.test', `Subject: ${subject}`, `Date: ${date.toUTCString()}`, `Message-ID: <in-${++n}@x.test>`, '', 'The secret words'].join('\r\n'));
  const newSender = (more: Doc = {}) =>
    (OutreachSender as any).create({ email: 'hello@injaazh.test', fromName: 'Injaazh', status: 'active', lastImapSyncAt: new Date(), ...more });
  /** What the reading of an account does with one mail. */
  const arrive = async (mail: any, sender: any) => {
    if (await keepReceivedMail(mail, sender, null)) await tellAboutMail(mail, sender);
  };
  const mailed = async (sender: any, to = 'dana@x.test', toName = 'Dana Arctic') =>
    keepSentMail({ sender, to, toName, subject: 'Your site', html: '<p>Hello</p>', messageId: `<out-${++n}@injaazh.test>`, sentBy: 'me' });

  test('1.1: one mail, one notification, with the name and the way to it, not the words', async () => {
    const sender = await newSender();
    await mailed(sender);
    const reply = await mailFrom('D <dana@x.test>', 'Re: Your site');
    await arrive(reply, sender);
    await arrive(reply, sender);
    eq(bell.map((b) => [b.type, b.message, b.link]), [['mail', 'New mail from Dana Arctic', `/outreach?mail=${conversations[0]._id}`]], 'bell');
    if (/secret|Your site/.test(JSON.stringify(bell))) throw new Error('the bell holds words of the mail');
    await arrive(await mailFrom('dana@x.test', 'Re: Your site'), sender);
    eq(bell.length, 2, 'the next mail is news again');
  });

  test('1.2: a colleague who answers is named, and a long or broken name is made tidy', async () => {
    const sender = await newSender();
    await mailed(sender);
    const reply = await mailFrom('Colleague <boss@x.test>', 'Re: Your site');
    (reply as any).inReplyTo = messages[0].messageId;
    await arrive(reply, sender);
    eq(bell.at(-1)?.message, 'New mail from Colleague', 'colleague');
    await mailed(sender, 'long@x.test', `Eve\r\n\u202e${'x'.repeat(300)}`);
    await arrive(await mailFrom('long@x.test', 'Re: Your site'), sender);
    eq(/^New mail from Eve x{76}$/.test(bell.at(-1)?.message), true, 'tidy');
  });

  test('2.1: quiet at the first look at an account and for old mail', async () => {
    const fresh = await newSender({ lastImapSyncAt: null });
    await mailed(fresh);
    await arrive(await mailFrom('dana@x.test', 'Re: Your site'), fresh);
    const known = await newSender({ email: 'b@injaazh.test' });
    await arrive(await mailFrom('dana@x.test', 'Re: Your site', new Date(Date.now() - 25 * 3600_000)), known);
    eq([messages.length, bell.length], [3, 0], 'both kept, none rings');
  });

  test('2.2: quiet for mail between our own accounts and from strangers', async () => {
    const sender = await newSender();
    await newSender({ email: 'me@gmail.test' });
    await mailed(sender, 'me@gmail.test', 'Me');
    await arrive(await mailFrom('Me <me@gmail.test>', 'Re: Your site'), sender);
    await arrive(await mailFrom('Shop <news@shop.test>', 'Sale'), sender);
    eq([messages.length, bell.length], [2, 0], 'quiet');
  });

  test('2.3: a problem with the bell does not stop the reading', async () => {
    const sender = await newSender();
    await mailed(sender);
    const create = (Notification as any).create;
    const findOne = (OutreachSender as any).findOne;
    const logged = console.error;
    console.error = () => {};
    try {
      (Notification as any).create = async () => { throw new Error('down'); };
      await arrive(await mailFrom('dana@x.test', 'Re: Your site'), sender);
      (OutreachSender as any).findOne = () => { throw new Error('down'); };
      await arrive(await mailFrom('dana@x.test', 'Re: Your site'), sender);
    } finally {
      (Notification as any).create = create;
      (OutreachSender as any).findOne = findOne;
      console.error = logged;
    }
    eq(messages.length, 3, 'both mails kept');
  });

  test('3.1: only for roles with Outreach, and cleared for one person', async () => {
    const sender = await newSender();
    await mailed(sender);
    await arrive(await mailFrom('dana@x.test', 'Re: Your site'), sender);
    eq(bell[0].targetRoles, ['owner', 'admin', 'editor', 'marketplace_team'], 'roles');
    await mailWasSeen('another', 'u1');
    eq(bell[0].readBy, [], 'another conversation');
    await mailWasSeen(String(conversations[0]._id), 'u1');
    await mailWasSeen(String(conversations[0]._id), 'u1');
    eq(bell[0].readBy, ['u1'], 'seen by one');
  });

  test('4.1: the first tab that asks gets the mail, the others and a refresh do not', async () => {
    const tabs = await Promise.all([1, 2, 3].map(() => claimOncePerBrowser('t', ['a', 'b'])));
    eq(tabs, [true, false, false], 'three tabs');
    eq(await claimOncePerBrowser('t', ['a']), false, 'after a refresh');
    eq(await claimOncePerBrowser('t', ['b', 'c']), true, 'one new mail among old ones');
    for (let i = 0; i < 300; i++) await claimOncePerBrowser('t', [`m${i}`]);
    eq(JSON.parse(storage.get('injaazh_once_t')!).length, 200, 'the list does not grow for ever');
    storage.set('injaazh_once_t', 'broken');
    eq(await claimOncePerBrowser('t', ['z']), true, 'broken storage still rings');
  });

  const heard = (fn: () => void) => {
    _testing.resetRateLimiter();
    notes = 0;
    fn();
    return notes > 0;
  };

  test('5.1: each mail sound has its own switch, and the master switch stops both', async () => {
    soundSettings.resetToDefaults();
    eq([heard(sounds.mailReceive), heard(sounds.mailSend)], [true, true], 'both on');
    soundSettings.setCategoryEnabled('emailReceived', false);
    eq([heard(sounds.mailReceive), heard(sounds.mailSend)], [false, true], 'received off');
    soundSettings.resetToDefaults();
    soundSettings.setCategoryEnabled('emailSent', false);
    eq([heard(sounds.mailReceive), heard(sounds.mailSend)], [true, false], 'sent off');
    soundSettings.resetToDefaults();
    soundSettings.setMasterMute(true);
    eq([heard(sounds.mailReceive), heard(sounds.mailSend)], [false, false], 'master off');
    soundSettings.resetToDefaults();
  });

  test('5.2: settings saved before this sound existed leave it on', async () => {
    storage.set('injaazh_sound_events', JSON.stringify({ emailSent: false }));
    soundSettings.refreshFromStorage();
    eq([soundSettings.isCategoryEnabled('emailReceived'), soundSettings.isCategoryEnabled('emailSent')], [true, false], 'categories');
    soundSettings.resetToDefaults();
  });

  test('5.3: before the first click nothing plays and the mail is left to another tab', async () => {
    activation.hasBeenActive = false;
    eq(heard(sounds.mailReceive), false, 'held back');
    await notify.mailArrived(['early']);
    eq(notes, 0, 'no ring');
    activation.hasBeenActive = true;
    _testing.resetRateLimiter();
    await notify.mailArrived(['early']);
    eq(notes > 0, true, 'a tab that may play rings');
    notes = 0;
    _testing.resetRateLimiter();
    await notify.mailArrived(['early']);
    eq(notes, 0, 'once');
  });

  console.log('\nPhase 09C: Sounds for mail\n');
  for (const [name, fn] of tests) {
    [senders, conversations, messages, bell, leads].forEach((s) => (s.length = 0));
    storage.clear();
    try {
      await fn();
      console.log(`  ✅ PASS: ${name}`);
      passed++;
    } catch (error: any) {
      console.error(`  ❌ FAIL: ${name}\n     Error: ${error.message}\n`);
      failed++;
    }
  }
  console.log(`\nResults: ${passed} passed, ${failed} failed out of ${tests.length} tests.\n`);
  process.exit(failed ? 1 : 0);
}

void main();
