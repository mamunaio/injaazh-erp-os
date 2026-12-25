import mongoose from 'mongoose';
import { test, expect, type Page } from '@playwright/test';
import { E2E_MAIL, STORAGE, assertLocalDatabase } from './fixtures';

/**
 * One campaign from the first click to the last follow-up, with the pretend mail account of mail-mock.mjs.
 * The database is moved on by hand where the campaign would wait for days.
 */
test.skip(!!process.env.E2E_BASE_URL, 'Needs direct access to the throwaway database.');

const table = (name: string) => mongoose.connection.db!.collection(name);
const LEAD = { id: 'E2E-CAMPAIGN-1', company: 'E2E Cedar & Sons Painting', businessEmail: 'office@e2e-cedar.test' };
const OLD_LEAD = { id: 'E2E-CAMPAIGN-2', company: 'E2E Birch Painting', businessEmail: 'office@e2e-birch.test' };
/** The mock refuses every address that starts with "nobody". */
const PEOPLE = 'email,name,company,city\ndana@e2e-oak.test,Dana Oak,Oak Painting,Raleigh\nnobody@e2e-elm.test,Lee Elm,Elm Painting,Durham\nleaver@e2e-ash.test,Kim Ash,Ash Painting,Cary\nsilent@e2e-fir.test,Sam Fir,Fir Painting,Apex';

const sent = async (): Promise<{ to: string; raw: string }[]> => (await fetch(`${E2E_MAIL.web}/sent`)).json();
const header = (raw: string, name: string) => raw.replace(/\r\n[ \t]+/g, ' ').match(new RegExp(`^${name}: (.*)$`, 'im'))?.[1]?.trim() || '';
const words = (raw: string) => raw.replace(/=\r\n/g, '').replace(/=3D/g, '=');
const to = async (email: string) => (await sent()).filter((m) => m.to === email);

const receive = (raw: string[]) => fetch(`${E2E_MAIL.web}/inbox`, { method: 'POST', body: JSON.stringify({ raw: raw.join('\r\n') }) });
/** What a mail server writes when it could not deliver, or is still trying. */
const report = (kind: 'Delay' | 'Failure', email: string, about: string) => [
  'From: Mail Delivery Subsystem <mailer-daemon@googlemail.com>', `To: ${E2E_MAIL.address}`, `Subject: Delivery Status Notification (${kind})`, `Date: ${new Date().toUTCString()}`,
  `Message-ID: <e2e-${kind}@googlemail.com>`, `In-Reply-To: ${about}`, 'MIME-Version: 1.0', 'Content-Type: multipart/report; boundary="b1"; report-type=delivery-status', '',
  '--b1', 'Content-Type: text/plain; charset=utf-8', '', `Your message to ${email}: ${kind}.`,
  '--b1', 'Content-Type: message/delivery-status', '', 'Reporting-MTA: dns; googlemail.com', '', `Final-Recipient: rfc822; ${email}`, `Action: ${kind === 'Delay' ? 'delayed' : 'failed'}`, '--b1--', '',
];

const job = async (secret = process.env.CRON_SECRET) => {
  const res = await fetch(`http://localhost:${process.env.E2E_PORT || 3100}/api/outreach/cron/send`, { method: 'POST', headers: { Authorization: `Bearer ${secret}` } });
  return { status: res.status, ...((await res.json()) as any) };
};
/** An open page reads the account too. Without this the job would leave it alone for some seconds. */
const notReadLately = () => table('outreach_senders').updateOne({ _id: accountBefore._id }, { $set: { lastImapCheckAt: null } });
const rowOf = (email: string) => table('outreach_recipients').findOne({ email });
const wizard = (page: Page) => page.getByRole('heading', { name: 'Create New Email Campaign' }).locator('xpath=ancestor::div[contains(@class,"max-w-4xl")]');

let accountBefore: any;

test.describe('Outreach campaigns (editor)', () => {
  test.describe.configure({ mode: 'serial' });
  test.use({ storageState: STORAGE.editor });

  test.beforeAll(async () => {
    assertLocalDatabase(process.env.MONGODB_URI);
    await mongoose.connect(process.env.MONGODB_URI!);
    await fetch(`${E2E_MAIL.web}/reset`, { method: 'POST' });
    accountBefore = await table('outreach_senders').findOne({ email: E2E_MAIL.address });
    const base = { city: 'Raleigh', state: 'NC', website: '', mapsRank: '', reviewCount: 0, rating: 0, gap: '', replyTag: 'None', channel: 'email' };
    await table('leadgen_prospects').insertMany([
      { ...base, ...LEAD, emailVerified: 'Pending', status: 'New' },
      { ...base, ...OLD_LEAD, emailVerified: 'Yes', status: 'Won' },
    ]);
  });
  test.afterAll(async () => {
    // The mailbox tests start with an empty Outreach.
    for (const t of ['campaigns', 'recipients', 'events', 'suppressions', 'conversations', 'messages', 'jobs']) await table(`outreach_${t}`).deleteMany({});
    await table('leadgen_prospects').deleteMany({ id: { $in: [LEAD.id, OLD_LEAD.id] } });
    await table('outreach_senders').replaceOne({ _id: accountBefore._id }, accountBefore);
    await mongoose.disconnect();
  });

  test('the account of the clients cannot be used for cold mail', async ({ page }) => {
    await table('outreach_senders').updateOne({ _id: accountBefore._id }, { $set: { usageMode: 'client' } });
    await page.goto('/outreach?view=campaigns');
    await expect(page.getByRole('status').filter({ hasText: 'the sending job was never started' })).toBeVisible();
    await page.getByRole('button', { name: 'New campaign' }).click();
    await wizard(page).getByRole('button', { name: '3. Senders & Launch' }).click();
    await expect(wizard(page).getByRole('alert')).toContainText('No mail account is kept for cold mail');
    const account = wizard(page).getByRole('button', { name: new RegExp(E2E_MAIL.address) });
    await expect(account).toBeDisabled();
    await expect(account).toContainText('never used for cold mail');
    await expect(wizard(page).getByRole('button', { name: 'Launch Campaign' })).toBeDisabled();
    // The same account is there, and chosen, for a client update.
    await wizard(page).getByRole('button', { name: '1. Setup & Audience' }).click();
    await wizard(page).getByRole('button', { name: 'Client Update' }).click();
    await wizard(page).getByRole('button', { name: '3. Senders & Launch' }).click();
    await expect(account).toHaveAttribute('aria-pressed', 'true');
  });

  test('a campaign is made for the right people, with their own names', async ({ page }) => {
    await table('outreach_senders').updateOne({ _id: accountBefore._id }, { $set: { usageMode: 'cold', dailyLimit: 3, minDelaySeconds: 0, lastSentAt: null } });
    await page.goto('/outreach?view=campaigns');
    await page.getByRole('button', { name: 'New campaign' }).click();
    const w = wizard(page);
    await w.getByPlaceholder(/HVAC Cold Outreach/).fill('E2E painters');

    // "Select" leaves out a lead that is already a client. That one can't be ticked either.
    await expect(w.getByText(OLD_LEAD.company)).toBeVisible();
    await expect(w.getByRole('checkbox', { name: new RegExp(OLD_LEAD.company) })).toBeDisabled();
    await expect(w.getByRole('checkbox', { name: /Cedar & Sons/ }).locator('xpath=ancestor::label')).toContainText('Not verified');
    await w.getByRole('checkbox', { name: /Cedar & Sons/ }).check();
    await w.getByRole('button', { name: /Paste CSV/ }).click();
    await w.locator('textarea').fill(PEOPLE);
    await w.getByRole('button', { name: 'Continue' }).click();

    await w.getByPlaceholder('Email subject...').fill('A question about {{company}}');
    await w.locator('textarea').fill('Hi {{name}},\n\nI looked at the site of {{company}}.\nShall I send my notes?');
    await w.getByRole('button', { name: /Add a follow-up/ }).click();
    await w.getByRole('button', { name: 'Live Preview' }).click();
    await expect(w.getByText(`Subject: A question about ${LEAD.company}`, { exact: true })).toBeVisible();
    await expect(w.frameLocator('iframe').first().getByText('Injaazh Global, Hazi Akbar Ali Super Market')).toBeVisible();
    await w.getByRole('button', { name: 'Continue' }).click();
    for (const name of ['Track Opens', 'Track Clicks']) await expect(w.getByRole('checkbox', { name })).not.toBeChecked();

    // The lead has no name of a person, so the mail would begin with "Hi ,".
    const check = w.getByRole('region', { name: 'Before you launch' });
    await expect(check).toContainText('5 people get this campaign.');
    await expect(check).toContainText('{{name}} is empty for 1 person');
    await expect(check).toContainText('1 address is not verified');
    await expect(w.getByRole('button', { name: 'Launch Campaign' })).toBeDisabled();
    await w.getByRole('button', { name: '2. Sequence & Content' }).click();
    await w.getByRole('button', { name: 'Edit Mode' }).click();
    await w.locator('textarea').first().fill('Hi {{name|there}},\n\nI looked at the site of {{company}}.\nShall I send my notes?');
    await w.getByRole('button', { name: 'Continue' }).click();
    await expect(check).not.toContainText('is empty for');
    await expect(w.getByLabel('Time of the leads')).toHaveValue('America/New_York');
    await expect(w.getByText(/Monday to Friday, 9 AM to 5 PM/)).toBeVisible();
    await w.getByRole('button', { name: 'Launch Campaign' }).click();
    await expect(page.getByText('“E2E painters” started').or(page.getByText('"E2E painters" started with 5 people.'))).toBeVisible();
    await expect(page.getByText('It waits for the sending job')).toBeVisible();
    // Tests run on any day and at any hour.
    await table('outreach_campaigns').updateOne({ name: 'E2E painters' }, { $set: { schedule: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startHour: 0, endHour: 23, timezone: 'UTC' } } });
  });

  test('the job sends up to the daily limit, and a wrong address is dropped for good', async ({ page }) => {
    expect((await job('wrong')).status).toBe(401);
    await notReadLately();
    expect((await job()).data).toMatchObject({ accountsRead: 1, accountsNotRead: 0 });
    // Three a day, and the address that does not exist takes one of them.
    expect(await sent()).toHaveLength(2);
    expect((await job()).data.sent).toBe(0);
    await table('outreach_senders').updateOne({ _id: accountBefore._id }, { $set: { dailyLimit: 50 } });
    expect((await job()).data.sent).toBe(2);
    expect((await sent()).map((m) => m.to).sort()).toEqual(['dana@e2e-oak.test', 'leaver@e2e-ash.test', LEAD.businessEmail, 'silent@e2e-fir.test'].sort());

    const [lead] = await to(LEAD.businessEmail);
    expect(words(lead.raw)).toContain('Hi there,');
    expect(words(lead.raw)).toContain('Cedar &amp; Sons');
    expect(words(lead.raw)).toMatch(/Painting\.<br>Shall I send/);
    expect(header(lead.raw, 'To')).toBe(LEAD.businessEmail);
    expect(words(lead.raw)).toContain('Injaazh Global, Hazi Akbar Ali Super Market, 3rd Floor, Pabna Sadar, Pabna 6600, Bangladesh');
    expect(words(lead.raw)).not.toContain('/api/outreach/track/');
    expect(header(lead.raw, 'List-Unsubscribe-Post')).toBe('List-Unsubscribe=One-Click');
    expect(words((await to('dana@e2e-oak.test'))[0].raw)).toContain('Hi Dana Oak,');

    expect((await rowOf('nobody@e2e-elm.test'))?.status).toBe('bounced');
    expect(await table('outreach_suppressions').findOne({ email: 'nobody@e2e-elm.test' })).toMatchObject({ reason: 'bounced' });
    await page.goto('/outreach?view=campaigns');
    await expect(page.getByRole('status').filter({ hasText: 'Campaigns go out by themselves. Last run' })).toBeVisible();
    await expect(page.getByText('It waits for the sending job')).toHaveCount(0);
  });

  test('opening the unsubscribe link changes nothing, the button on it does', async ({ browser }) => {
    const [mail] = await to('leaver@e2e-ash.test');
    const link = header(mail.raw, 'List-Unsubscribe').replace(/[<>]/g, '');
    // Someone outside, not signed in to the ERP. First a virus scanner, then the person.
    const outside = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    expect((await outside.request.get(link)).status()).toBe(200);
    expect((await rowOf('leaver@e2e-ash.test'))?.status).toBe('scheduled');
    const page = await outside.newPage();
    await page.goto(link);
    await expect(page.getByRole('heading', { name: 'Stop these emails?' })).toBeVisible();
    await page.getByRole('button', { name: 'Unsubscribe' }).click();
    await expect(page.getByRole('heading', { name: 'You are unsubscribed' })).toBeVisible();
    expect((await rowOf('leaver@e2e-ash.test'))?.status).toBe('unsubscribed');
    await outside.close();
  });

  test('an answer that came in a moment ago stops the follow-up, the others get theirs', async ({ page }) => {
    const [first] = await to('dana@e2e-oak.test');
    await table('outreach_recipients').updateMany({ status: 'scheduled' }, { $set: { nextSendAt: new Date(Date.now() - 1000) } });
    await receive(['From: Dana Oak <dana@e2e-oak.test>', `To: ${E2E_MAIL.address}`, 'Subject: Re: A question', `Date: ${new Date().toUTCString()}`, 'Message-ID: <e2e-campaign-1@e2e-oak.test>', `In-Reply-To: ${header(first.raw, 'Message-ID')}`, '', 'Yes, send them.']);

    // Nobody has looked at the inbox since. The job reads it before it sends.
    await notReadLately();
    expect((await job()).data.sent).toBe(2);
    expect((await rowOf('dana@e2e-oak.test'))?.status).toBe('replied');
    expect([await to('dana@e2e-oak.test'), await to('leaver@e2e-ash.test')].map((m) => m.length)).toEqual([1, 1]);
    const [one, two] = await to(LEAD.businessEmail);
    expect(header(two.raw, 'Subject')).toBe(`Re: ${header(one.raw, 'Subject')}`);
    expect(header(two.raw, 'In-Reply-To')).toBe(header(one.raw, 'Message-ID'));
    expect(await to('silent@e2e-fir.test')).toHaveLength(2);

    // "Still trying" is no reason to give up on someone, "failed" is.
    const about = header((await to('silent@e2e-fir.test'))[1].raw, 'Message-ID');
    await receive(report('Delay', 'silent@e2e-fir.test', about));
    await notReadLately();
    await job();
    expect((await rowOf('silent@e2e-fir.test'))?.status).toBe('sent');
    await receive(report('Failure', 'silent@e2e-fir.test', about));
    await notReadLately();
    await job();
    expect((await rowOf('silent@e2e-fir.test'))?.status).toBe('bounced');

    // Everyone had the last mail, so the campaign is closed.
    expect(await sent()).toHaveLength(6);
    await page.goto('/outreach?view=campaigns');
    const card = page.getByRole('heading', { name: 'E2E painters' }).locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
    await expect(card).toContainText('completed');
    await expect(card).toContainText('Sent: 6');
    await expect(card).toContainText('Replied: 1');
    await expect(card).toContainText('Bounced: 2');
    await expect(card).toContainText('Unsubscribed: 1');
  });

  test('the next campaign knows whom it may write to', async ({ page }) => {
    await page.goto('/outreach?view=campaigns');
    await page.getByRole('button', { name: 'New campaign' }).click();
    const w = wizard(page);
    await expect(w.getByRole('checkbox', { name: /Cedar & Sons/ }).locator('xpath=ancestor::label')).toContainText(/Mailed \w+ \d+/);
    await w.getByRole('checkbox', { name: /Cedar & Sons/ }).check();
    await w.getByRole('button', { name: /Paste CSV/ }).click();
    await w.locator('textarea').fill(PEOPLE);
    await w.getByRole('button', { name: '3. Senders & Launch' }).click();
    const check = w.getByRole('region', { name: 'Before you launch' });
    await expect(check).toContainText('0 people get this campaign.');
    await expect(check).toContainText('1 replied before, 3 on “Do not contact”');
    await check.getByLabel(/1 person was mailed before/).check();
    await expect(check).toContainText('1 person gets this campaign.');
  });
});
