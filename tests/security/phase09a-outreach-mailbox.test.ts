/**
 * Phase 09A: The mailbox in Outreach
 *
 * Verifies:
 * 1. Words: typed text becomes safe HTML and comes back unchanged, quotes are split off, subjects match.
 * 2. Received HTML is shown without scripts, and without pictures until they are asked for.
 * 3. Every reply is kept once, in the right conversation, and brings it back to the inbox.
 * 4. Campaign follow-ups go under the first mail, and a waiting one can be stopped.
 * 5. A reply goes only to someone in the conversation, never to a suppressed address, under the right mail.
 * 6. Only roles with Outreach in their menu can read mail, and drafts belong to one person.
 *
 * Uses an in-memory stand-in for the Mongoose models (no database, no network).
 * Run via: npx tsx tests/security/phase09a-outreach-mailbox.test.ts
 */

import './test-env';

import { simpleParser } from 'mailparser';
import { POSTAL_LINE } from '../../lib/companyInfo';
import { canSee } from '../../lib/access';
import { encrypt } from '../../lib/encryption';
import { LeadGenProspectModel } from '../../models/leadGen';
import { OutreachCampaign, OutreachEvent, OutreachRecipient, OutreachSender, OutreachSuppression } from '../../models/outreach';
import { OutreachConversation, OutreachDraft, OutreachMessage } from '../../models/outreach/mailbox';
import { sentFolderOf } from '../../lib/outreach/imapSync';
import { changeConversation, saveDraft, sendReply, stopQueuedMail } from '../../lib/outreach/mailbox';
import { keepBounce, keepMailSentElsewhere, keepReceivedMail, keepSentMail } from '../../lib/outreach/mailStore';
import { processOutreachQueue } from '../../lib/outreach/queueProcessor';
import { htmlToPlainText, isPlainHtml, plainSubject, sameSubject, splitLinks, splitQuoted, textToHtml } from '../../lib/outreach/text';
import { frameDocument, websiteLink } from '../../app/outreach/mailbox/parts';
import { memModel, type Doc } from './helpers/mem-model';

const senders = memModel(OutreachSender, 'sender');
const campaigns = memModel(OutreachCampaign, 'campaign');
const recipients = memModel(OutreachRecipient, 'recipient', { unique: ['campaignId', 'email'] });
const events = memModel(OutreachEvent, 'event');
const suppressions = memModel(OutreachSuppression, 'suppression', { unique: ['email'] });
const conversations = memModel(OutreachConversation, 'conversation');
const messages = memModel(OutreachMessage, 'message', { unique: ['mailKey'] });
const drafts = memModel(OutreachDraft, 'draft');
const leads = memModel(LeadGenProspectModel, 'prospect');
const stores = [senders, campaigns, recipients, events, suppressions, conversations, messages, drafts, leads];

/** Stand-in for the Resend API: keeps what would have been sent. */
let sent: Doc[] = [];
(globalThis as any).fetch = async (url: string, init: any) => {
  if (!String(url).includes('api.resend.com')) throw new Error(`Unexpected fetch ${url}`);
  sent.push(JSON.parse(init.body));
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
    console.log('\nPhase 09A: Outreach Mailbox\n');
    for (const t of this.tests) {
      stores.forEach((s) => (s.length = 0));
      sent = [];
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

const SENDER = { email: 'hello@injaazh.test', fromName: 'Injaazh' };
const newSender = (more: Doc = {}) =>
  (OutreachSender as any).create({
    ...SENDER, name: 'Main', providerType: 'resend', apiKey: encrypt('re_test_key'), usageMode: 'both', status: 'active',
    dailyLimit: 50, sentToday: 0, lastResetDate: new Date().toISOString().slice(0, 10), minDelaySeconds: 0, ...more,
  });

let n = 0;
const mailFrom = (from: string, subject: string, body: string, more: string[] = []) =>
  simpleParser([`From: ${from}`, `To: ${SENDER.email}`, `Subject: ${subject}`, `Date: ${new Date().toUTCString()}`, `Message-ID: <in-${++n}@x.test>`, ...more, '', body].join('\r\n'));

const runner = new TestRunner();

// ---------- 1. Words ----------
runner.test('1.1: typed words become plain, safe HTML and come back as they were', () => {
  const typed = 'Hi Dana,\n\nPrice < $500 & "fixed".\nSee https://a.test/x?a=1&b=2.\n\n<script>alert(1)</script>';
  const html = textToHtml(typed);
  if (/<script/i.test(html)) throw new Error('markup was not escaped');
  if (!html.includes('<a href="https://a.test/x?a=1&amp;b=2">')) throw new Error(`no link in ${html}`);
  eq(isPlainHtml(html), true, 'own HTML counts as plain');
  eq(htmlToPlainText(html), typed, 'round trip');
  eq(htmlToPlainText('&amp;lt;b&amp;gt;'), '&lt;b&gt;', 'an escaped entity is decoded once');
});

runner.test('1.2: a layout, a named link or a style is not plain', () => {
  for (const html of ['<table><tr><td>x</td></tr></table>', '<p style="color:red">x</p>', '<a href="https://a.test">press</a>', '<p>x <img src="a"></p>']) eq(isPlainHtml(html), false, html);
  for (const html of ['<p>x</p>', 'x<br/>y', '<div>x</div>', '']) eq(isPlainHtml(html), true, html);
});

runner.test('1.3: links end where the sentence goes on', () => {
  eq(splitLinks('See (https://a.test/b), or https://a.test/c_(d).').filter((p) => p.href).map((p) => p.href), ['https://a.test/b', 'https://a.test/c_(d)'], 'links');
  eq(splitLinks('javascript:alert(1)').some((p) => p.href), false, 'only web addresses');
});

runner.test('1.4: the repeated mail is split off, answers between the lines are not', () => {
  const gmail = splitQuoted('Yes please.\n\nOn Mon, Dec 21, 2026 at 8:10 PM Mamun <\nhello@injaazh.test> wrote:\n\n> Shall I send it?');
  eq([gmail.own, gmail.quoted.startsWith('On Mon')], ['Yes please.', true], 'gmail');
  eq(splitQuoted('Fine.\n\nFrom: Mamun\nSent: Monday\nTo: Dana\nSubject: x\n\nOld').own, 'Fine.', 'outlook');
  eq(splitQuoted('Fine.\n\n-----Original Message-----\nOld').own, 'Fine.', 'old outlook');
  const between = 'On Monday Mamun wrote:\n> When?\nTuesday.\n> Where?\nHere.';
  eq(splitQuoted(`Hi\n${between}`), { own: `Hi\n${between}`, quoted: '' }, 'answers inside');
  eq(splitQuoted('> only a quote').own, '> only a quote', 'nothing but a quote');
  eq(splitQuoted('No quote here').quoted, '', 'plain');
});

runner.test('1.5: subjects match without Re: and Fwd:', () => {
  eq(plainSubject('RE: Fwd: AW: Your  site'), 'Your site', 'prefixes');
  eq(sameSubject('Re[2]: Your site', 'your site'), true, 'same');
  eq(sameSubject('Regarding your site', 'your site'), false, 'a word that starts with Re');
});

// ---------- 2. Showing received mail ----------
runner.test('2.1: received HTML gets a policy without scripts, and pictures only on request', () => {
  const html = '<img src="https://spy.test/p.png"><script>alert(1)</script>';
  const closed = frameDocument(html, false);
  if (!closed.includes("default-src 'none'")) throw new Error('no policy');
  if (/script-src/.test(closed) || /img-src[^;"]*https:/.test(closed)) throw new Error('the policy is too open');
  if (/\ssrc="https/.test(closed)) throw new Error('the picture still has its address');
  if (!/img-src data: https:/.test(frameDocument(html, true))) throw new Error('pictures are not shown on request');
  eq([websiteLink('javascript:alert(1)'), websiteLink('cedar.test')?.href], [null, 'https://cedar.test/'], 'website links');
});

// ---------- 3. Keeping mail ----------
runner.test('3.1: every reply is kept once, under the mail it answers', async () => {
  const sender = await newSender();
  await keepSentMail({ sender, to: 'dana@x.test', toName: 'Dana', subject: 'Your site', html: '<p>Hello</p>', messageId: '<out-1@injaazh.test>', sentBy: 'me' });
  await keepSentMail({ sender, to: 'dana@x.test', toName: 'Dana', subject: 'Another thing', html: '<p>Hello</p>', messageId: '<out-2@injaazh.test>', sentBy: 'me' });
  eq(conversations.length, 2, 'two mails, two conversations');
  const reply = await mailFrom('Dana <Dana@x.test>', 'Something else', 'Yes', ['In-Reply-To: <out-1@injaazh.test>']);
  eq([await keepReceivedMail(reply, sender, null), await keepReceivedMail(reply, sender, null)], [true, false], 'kept once');
  await keepReceivedMail(await mailFrom('Dana <dana@x.test>', 'Re: Your site', 'And one more'), sender, null);
  const first = conversations.find((c) => c.subject === 'Your site')!;
  eq(messages.filter((m) => m.conversationId === first._id).map((m) => m.text), ['Hello', 'Yes', 'And one more'], 'one conversation');
  eq([first.unread, first.lastFromMe, first.snippet], [true, false, 'And one more'], 'state');
});

runner.test('3.2: a new subject from a known person starts a conversation with the same details', async () => {
  const sender = await newSender();
  await keepSentMail({ sender, to: 'dana@x.test', toName: 'Dana', company: 'Cedar', prospectId: 'P1', subject: 'Your site', html: '<p>Hello</p>', messageId: '<o@i.test>' });
  await keepReceivedMail(await mailFrom('Dana <dana@x.test>', 'Invoice question', 'Hi'), sender, null);
  eq(conversations.map((c) => [c.subject, c.company, c.prospectId]), [['Your site', 'Cedar', 'P1'], ['Invoice question', 'Cedar', 'P1']], 'conversations');
});

runner.test('3.3: mail from strangers is not kept', async () => {
  const sender = await newSender();
  eq(await keepReceivedMail(await mailFrom('Shop <news@shop.test>', 'Sale', 'Buy'), sender, null), false, 'stranger');
  eq([conversations.length, messages.length], [0, 0], 'nothing saved');
});

runner.test('3.4: a reply takes a finished or snoozed conversation back to the inbox', async () => {
  const sender = await newSender();
  await keepSentMail({ sender, to: 'dana@x.test', subject: 'Your site', html: '<p>Hello</p>', messageId: '<o@i.test>' });
  const id = String(conversations[0]._id);
  await changeConversation(id, { remindAt: new Date(Date.now() + 86_400_000) });
  eq(new Date(conversations[0].sortAt) > new Date(), true, 'comes back on top on its day');
  await changeConversation(id, { done: true });
  eq([conversations[0].done, conversations[0].remindAt], [true, null], 'done');
  await keepReceivedMail(await mailFrom('dana@x.test', 'Re: Your site', 'Wait'), sender, null);
  eq([conversations[0].done, conversations[0].unread], [false, true], 'back');
});

runner.test('3.5: an answer from another mail program is added, the ERP\'s own copy is not', async () => {
  const sender = await newSender();
  await keepSentMail({ sender, to: 'dana@x.test', subject: 'Your site', html: '<p>Hello</p>', messageId: '<o@i.test>', sentBy: 'me' });
  const own = await simpleParser(`From: ${SENDER.email}\r\nTo: dana@x.test\r\nSubject: Your site\r\nDate: ${new Date().toUTCString()}\r\nMessage-ID: <changed-by-server@y.test>\r\n\r\nHello`);
  eq(await keepMailSentElsewhere(own, sender), false, 'own copy with another id');
  const phone = await simpleParser(`From: ${SENDER.email}\r\nTo: dana@x.test\r\nSubject: Re: Your site\r\nDate: ${new Date().toUTCString()}\r\nMessage-ID: <phone@y.test>\r\n\r\nFrom my phone`);
  eq(await keepMailSentElsewhere(phone, sender), true, 'written elsewhere');
  const other = await simpleParser(`From: ${SENDER.email}\r\nTo: mother@y.test\r\nSubject: Dinner\r\nMessage-ID: <private@y.test>\r\n\r\nSee you`);
  eq(await keepMailSentElsewhere(other, sender), false, 'private mail stays out');
  eq(messages.map((m) => m.text), ['Hello', 'From my phone'], 'messages');
});

runner.test('3.6: a mail that came back is marked, and is not a reply', async () => {
  const sender = await newSender();
  await keepSentMail({ sender, to: 'gone@x.test', subject: 'Your site', html: '<p>Hello</p>', messageId: '<o@i.test>', recipientId: 'r1' });
  await keepBounce(await mailFrom('MAILER-DAEMON@mx.test', 'Undelivered Mail', 'gone@x.test: no such user'), { _id: 'r1', email: 'gone@x.test' } as any);
  eq([conversations[0].problem, conversations[0].lastInAt, messages[1].kind], ['Not delivered', undefined, 'bounce'], 'bounce');
});

runner.test('3.7: the Sent folder is found by its mark, whatever its name', () => {
  const box = (attribs: string[], children: any = null) => ({ attribs, children, delimiter: '/' });
  eq(sentFolderOf({ INBOX: box([]), '[Gmail]': box(['\\Noselect'], { 'Gesendet': box(['\\Sent']) }) }), '[Gmail]/Gesendet', 'gmail in German');
  eq(sentFolderOf({ INBOX: box([]), Sent: box([]) }), '', 'no guess');
});

// ---------- 4. Campaigns ----------
runner.test('4.1: a follow-up goes under the first mail and can be stopped before it leaves', async () => {
  const sender = await newSender();
  const step = (stepNumber: number) => ({ stepNumber, delayDays: 2, subject: `Mail ${stepNumber} for {{name}}`, bodyHtml: '<p>Hi {{name}}</p>' });
  const campaign = await (OutreachCampaign as any).create({ name: 'C', mode: 'client_update', status: 'running', senderIds: [sender._id], steps: [step(1), step(2), step(3)], trackOpens: true, includeUnsubscribe: true, stats: {} });
  await (OutreachRecipient as any).create({ campaignId: String(campaign._id), email: 'pat@x.test', name: 'Pat', variables: {}, currentStep: 0, status: 'scheduled', messageIds: [], attempts: 0, lockedUntil: null, trackingToken: 't1' });
  await processOutreachQueue({ baseUrl: 'https://erp.test' });
  recipients[0].nextSendAt = new Date(Date.now() - 1000);
  await processOutreachQueue({ baseUrl: 'https://erp.test' });
  eq([sent.length, conversations.length, messages.map((m) => m.subject)], [2, 1, ['Mail 1 for Pat', 'Mail 2 for Pat']], 'one conversation');
  eq([messages[1].stepNumber, /unsubscribe|track/.test(messages[1].text + messages[1].html)], [2, false], 'kept as written');
  recipients[0].lockedUntil = new Date(Date.now() + 60_000);
  eq(await stopQueuedMail(recipients[0]._id), false, 'on its way out');
  recipients[0].lockedUntil = null;
  eq(await stopQueuedMail(recipients[0]._id), true, 'stopped');
  await processOutreachQueue({ baseUrl: 'https://erp.test' });
  eq([sent.length, recipients[0].status], [2, 'sent'], 'nothing more goes out');
});

// ---------- 5. Replying ----------
const me = { userId: 'u1', userEmail: 'me@injaazh.test', baseUrl: 'https://erp.test' };

runner.test('5.1: a reply goes under the last mail, without tracking', async () => {
  const sender = await newSender();
  await keepSentMail({ sender, to: 'dana@x.test', toName: 'Dana', subject: 'Your site', html: '<p>Hello</p>', messageId: 'api-id-without-brackets' });
  await keepReceivedMail(await mailFrom('Dana <dana@x.test>', 'Re: Your site', 'Yes'), sender, null);
  await saveDraft('u1', { conversationId: String(conversations[0]._id), body: 'half' });
  const res = await sendReply({ conversationId: conversations[0]._id, to: 'dana@x.test', text: 'Great <b>news</b>' }, me);
  eq(res.success, true, res.error || 'sent');
  eq([sent[0].subject, sent[0].to, sent[0].html], ['Re: Your site', ['dana@x.test'], '<p>Great &lt;b&gt;news&lt;/b&gt;</p>'], 'mail');
  eq(sent[0].headers['In-Reply-To'], messages[1].messageId, 'answers their mail');
  eq([messages.length, drafts.length, senders[0].sentToday], [3, 0, 1], 'kept, draft gone, counted');
});

runner.test('5.2: someone who never wrote back keeps the unsubscribe link', async () => {
  const sender = await newSender();
  await (OutreachRecipient as any).create({ _id: 'r1', campaignId: 'c', email: 'pat@x.test', trackingToken: 'tok', status: 'sent' });
  await keepSentMail({ sender, to: 'pat@x.test', subject: 'Hello', html: '<p>Hi</p>', messageId: '<o@i.test>', recipientId: 'r1' });
  await sendReply({ conversationId: conversations[0]._id, to: 'pat@x.test', text: 'One more thing' }, me);
  if (!sent[0].html.includes('/unsubscribe/tok') || !sent[0].headers['List-Unsubscribe']) throw new Error('no way out in the mail');
  eq(sent[0].html.includes(POSTAL_LINE), false, 'no address line on a single mail');
  // In a cold campaign the address stays under every mail as well.
  await (OutreachCampaign as any).create({ _id: 'c', name: 'C', mode: 'cold_outreach', status: 'running', senderIds: [], steps: [] });
  await sendReply({ conversationId: conversations[0]._id, to: 'pat@x.test', text: 'And another' }, me);
  eq(sent[1].html.includes(POSTAL_LINE), true, 'address under a cold mail');
});

runner.test('5.3: no reply to an address outside the conversation, a suppressed one, or over the limit', async () => {
  const sender = await newSender({ dailyLimit: 1 });
  await keepSentMail({ sender, to: 'dana@x.test', subject: 'Your site', html: '<p>Hello</p>', messageId: '<o@i.test>' });
  const reply = (to: string) => sendReply({ conversationId: conversations[0]._id, to, text: 'Hi' }, me);
  eq((await reply('other@x.test')).code, 'invalid', 'outsider');
  await (OutreachSuppression as any).create({ email: 'dana@x.test', reason: 'unsubscribed' });
  eq((await reply('dana@x.test')).code, 'suppressed', 'suppressed');
  suppressions.length = 0;
  senders[0].sentToday = 1;
  eq((await reply('dana@x.test')).code, 'quota', 'limit');
  senders[0].status = 'paused';
  eq((await reply('dana@x.test')).code, 'sender', 'no account');
  eq([sent.length, messages.length], [0, 1], 'nothing went out');
});

// ---------- 6. Who sees what ----------
runner.test('6.1: roles', () => {
  eq(['owner', 'admin', 'editor', 'marketplace_team', 'viewer', 'team_member', undefined].map((r) => canSee(r, '/outreach')), [true, true, true, true, false, false, false], 'who reads mail');
});

runner.test('6.2: a draft without words is removed, and nobody touches the draft of another person', async () => {
  const id = await saveDraft('u1', { to: 'a@x.test', subject: 'S', body: 'B' });
  eq(await saveDraft('u1', { id, to: 'a@x.test', subject: 'S', body: 'Longer' }), id, 'same draft');
  await saveDraft('u2', { id, body: 'Mine now' });
  eq(drafts.map((d) => [d.userId, d.body]), [['u1', 'Longer'], ['u2', 'Mine now']], 'two people');
  await saveDraft('u1', { id, to: '', subject: '', body: ' ' });
  eq(drafts.map((d) => d.userId), ['u2'], 'removed');
});

runner.run();
