import { test, expect, type Page } from '@playwright/test';
import { E2E_MAIL, E2E_PROSPECT, STORAGE } from './fixtures';

const BLOCKED = 'blocked@e2e-other.test';

/** What the ERP handed to the mail server. */
const sent = async (): Promise<{ to: string; raw: string }[]> => (await fetch(`${E2E_MAIL.web}/sent`)).json();
const header = (raw: string, name: string) => raw.replace(/\r\n[ \t]+/g, ' ').match(new RegExp(`^${name}: (.*)$`, 'im'))?.[1]?.trim() || '';

/** Everything a mail program sees as advertising. */
const bulk = /unsubscribe|track\/(open|click)|list-|precedence|x-mailer|display:none/i;
const joined = (raw: string) => raw.replace(/=\r\n/g, '');

/** The job on the server reads the accounts, with or without a page open. */
const readByTheServer = async () => {
  const res = await fetch(`http://localhost:${process.env.E2E_PORT || 3100}/api/outreach/cron/sync-replies`, { method: 'POST', headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
  expect(res.status).toBe(200);
};

/** Runs in the page: writes down which sound files are played. */
function listen() {
  const w = window as any;
  w.played = [];
  w.loaded = 0;
  const names = new WeakMap<object, string>();
  const get = w.fetch;
  w.fetch = async (...args: any[]) => {
    const res = await get(...args);
    const name = String(args[0]?.url || args[0]).match(/\/sounds\/(\w+)\.wav/)?.[1];
    if (name) {
      const read = res.arrayBuffer.bind(res);
      res.arrayBuffer = async () => {
        const data = await read();
        names.set(data, name);
        return data;
      };
    }
    return res;
  };
  const decode = AudioContext.prototype.decodeAudioData;
  AudioContext.prototype.decodeAudioData = function (this: AudioContext, data: ArrayBuffer, done?: any, fail?: any) {
    const name = names.get(data);
    return decode.call(this, data, (buffer) => {
      if (name) names.set(buffer, name);
      w.loaded += 1;
      done?.(buffer);
    }, fail);
  } as any;
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args: any[]) {
    const name = this.buffer && names.get(this.buffer);
    if (name) w.played.push(name);
    return start.apply(this, args as any);
  };
}
/** A browser plays nothing before the first press on a page. */
const readyToPlay = async (page: Page) => {
  await page.keyboard.press('Shift');
  await expect.poll(() => page.evaluate(() => (window as any).loaded)).toBeGreaterThanOrEqual(30);
};
const heard = (page: Page, sound: string) => page.evaluate((s) => (window as any).played.filter((x: string) => x === s).length, sound);

let counter = 0;
/** Someone answers from their own mail program. */
async function receive(mail: { from: string; subject: string; body: string; inReplyTo?: string; type?: string; folder?: string; to?: string }) {
  const raw = [
    `From: ${mail.from}`,
    `To: ${mail.to || E2E_MAIL.address}`,
    `Subject: ${mail.subject}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <e2e-${Date.now()}-${++counter}@e2e-other.test>`,
    ...(mail.inReplyTo ? [`In-Reply-To: ${mail.inReplyTo}`, `References: ${mail.inReplyTo}`] : []),
    'MIME-Version: 1.0',
    `Content-Type: ${mail.type || 'text/plain'}; charset=utf-8`,
    'Content-Transfer-Encoding: 8bit',
    '',
    mail.body,
  ].join('\r\n');
  await fetch(`${E2E_MAIL.web}/inbox`, { method: 'POST', body: JSON.stringify({ raw, folder: mail.folder }) });
}

const list = (page: Page) => page.getByRole('region', { name: 'Conversations' });
const reader = (page: Page) => page.getByRole('region', { name: 'Open conversation' });
const folder = (page: Page, name: string) => page.getByRole('navigation', { name: 'Mailbox' }).getByRole('button', { name: new RegExp(`^${name}`) });
const look = (page: Page) => page.getByRole('button', { name: 'Look for new mail' }).click();

async function write(page: Page, mail: { to: string; name?: string; subject: string; body: string }) {
  await page.getByRole('button', { name: 'New mail', exact: true }).click();
  const window = page.getByRole('dialog', { name: 'New mail' });
  await window.getByLabel('To', { exact: true }).fill(mail.to);
  if (mail.name) await window.getByLabel('Name of the person').fill(mail.name);
  await window.getByLabel('Subject').fill(mail.subject);
  await window.getByLabel('Message').fill(mail.body);
  return window;
}

test.describe('Outreach mailbox (editor)', () => {
  // One story: each test goes on with the conversations of the one before.
  test.describe.configure({ mode: 'serial' });
  test.use({ storageState: STORAGE.editor });
  test.beforeAll(async () => {
    await fetch(`${E2E_MAIL.web}/reset`, { method: 'POST' });
  });

  test('a mail to a lead, two replies and an answer stay one conversation', async ({ page }) => {
    await page.goto('/outreach');
    await expect(list(page).getByText(/No replies here/)).toBeVisible();

    // The lead is found by its name, not by typing the address.
    const window = await write(page, { to: 'e2e arctic', subject: 'Your homepage on phones', body: 'x' });
    await expect(window.getByRole('button', { name: 'Add an unsubscribe link' })).toBeHidden();
    await window.getByLabel('To', { exact: true }).fill('e2e arctic');
    await window.getByRole('button', { name: new RegExp(E2E_PROSPECT.company) }).click();
    await window.getByLabel('Message').fill('Hi {{company}},\n\nThe list takes 9 seconds & I can fix it.\nShall I send my notes?\n\nhttps://e2e-studio.test/work');
    // A lead nobody has heard from: the unsubscribe link is offered, not put in.
    await expect(window.getByRole('button', { name: 'Add an unsubscribe link' })).toBeVisible();
    await window.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(window).toBeHidden();

    const [first] = await sent();
    expect(first.to).toBe(E2E_PROSPECT.businessEmail);
    const firstId = header(first.raw, 'Message-ID');
    expect(firstId).toMatch(/^<.+>$/);
    // It arrives as an ordinary mail: nothing hidden, and the link goes where it says.
    expect(joined(first.raw)).not.toMatch(bulk);
    expect(header(first.raw, 'Reply-To')).toBe('');
    expect(joined(first.raw)).toMatch(/href=3D"https:\/\/e2e-studio\.test\/work"|href="https:\/\/e2e-studio\.test\/work"/);

    // Nobody answered, so it is under Sent and not in the inbox.
    await folder(page, 'Sent').click();
    await expect(list(page).getByRole('button', { name: /Your homepage on phones/ })).toBeVisible();
    await expect(list(page).getByText('Not opened yet')).toHaveCount(0);

    // A stranger writes too. That mail stays out of the ERP.
    await receive({ from: 'Shop <news@e2e-shop.test>', subject: 'Big sale', body: 'Buy now' });
    await receive({
      from: `Dana Arctic <${E2E_PROSPECT.businessEmail}>`,
      subject: 'Re: Your homepage on phones',
      inReplyTo: firstId,
      body: 'Yes please, send the notes. শুভেচ্ছা!\r\n\r\nOn Mon, Dec 21, 2026 at 8:10 PM E2E Studio <hello@e2e-studio.test> wrote:\r\n> Shall I send my notes?',
    });
    await folder(page, 'Inbox').click();
    await look(page);
    const row = list(page).getByRole('button', { name: /Your homepage on phones/ });
    await expect(row).toContainText('Yes please, send the notes. শুভেচ্ছা!');
    await expect(row).toContainText('Unread');
    await expect(folder(page, 'Inbox')).toContainText('1');
    await expect(list(page).getByText('Big sale')).toHaveCount(0);

    // Opening it shows both mails, the lead, and marks it as read.
    await row.click();
    await expect(reader(page).getByRole('article')).toHaveCount(2);
    await expect(reader(page).getByRole('article').first()).toContainText('The list takes 9 seconds & I can fix it.');
    await expect(reader(page).getByText('Austin, TX')).toBeVisible();
    await expect(reader(page).getByLabel('Lead status')).toHaveValue('Reply received');
    await expect(reader(page).getByText('> Shall I send my notes?')).toHaveCount(0);
    await reader(page).getByRole('button', { name: 'Show the earlier mail' }).click();
    await expect(reader(page).getByText('> Shall I send my notes?')).toBeVisible();
    await expect(row).not.toContainText('Unread');

    // The answer goes under their mail, without tracking or an unsubscribe line.
    await reader(page).getByLabel('Reply template').selectOption({ label: 'E2E price question' });
    await expect(reader(page).getByLabel('Reply', { exact: true })).toHaveValue(/I will send the prices for E2E Arctic Air HVAC today\./);
    await reader(page).getByRole('button', { name: 'Send reply' }).click();
    await expect(reader(page).getByRole('article')).toHaveCount(3);
    await expect(reader(page).getByLabel('Reply', { exact: true })).toHaveValue('');
    const answer = (await sent()).at(-1)!;
    expect(answer.to).toBe(E2E_PROSPECT.businessEmail);
    expect(header(answer.raw, 'Subject')).toBe('Re: Your homepage on phones');
    expect(header(answer.raw, 'In-Reply-To')).toMatch(/^<e2e-/);
    expect(header(answer.raw, 'References')).toContain(firstId);
    expect(answer.raw).not.toMatch(/unsubscribe|track\/open/i);

    // A second reply used to be lost. It arrives while the conversation is open.
    await receive({ from: `Dana Arctic <${E2E_PROSPECT.businessEmail}>`, subject: 'Re: Your homepage on phones', inReplyTo: header(answer.raw, 'Message-ID'), body: 'Great, call me Tuesday.' });
    // What was written in another mail program belongs to the conversation as well.
    await receive({ folder: 'Sent Mail', from: `E2E Studio <${E2E_MAIL.address}>`, to: E2E_PROSPECT.businessEmail, subject: 'Re: Your homepage on phones', inReplyTo: firstId, body: 'Written on my phone.' });
    await look(page);
    await expect(reader(page).getByText('Great, call me Tuesday.')).toBeVisible();
    await expect(reader(page).getByText('Written on my phone.')).toBeVisible();
    await expect(reader(page).getByRole('article')).toHaveCount(5);
    await look(page);
    await expect(reader(page).getByRole('article')).toHaveCount(5);
  });

  test('status and interest are saved on the lead and can be taken back', async ({ page }) => {
    await page.goto('/outreach');
    await list(page).getByRole('button', { name: /Your homepage on phones/ }).click();
    await reader(page).getByLabel('Is this person interested?').selectOption({ label: 'Interested' });
    await expect(list(page).getByRole('button', { name: /Your homepage on phones/ })).toContainText('Interested');
    await list(page).getByRole('button', { name: 'Interested', exact: true }).click();
    await expect(list(page).getByRole('button', { name: /Your homepage on phones/ })).toBeVisible();

    await reader(page).getByLabel('Lead status').selectOption('Call booked');
    await expect(page.getByText('Dana Arctic: Call booked').or(page.getByText(/: Call booked/))).toBeVisible();
    await expect(list(page).getByRole('button', { name: /Your homepage on phones/ })).toContainText('Call booked');
    await page.getByRole('button', { name: 'Undo' }).first().click();
    await expect(reader(page).getByLabel('Lead status')).toHaveValue('Reply received');
  });

  test('star, reminder and done move a conversation, and a new mail brings it back', async ({ page }) => {
    await page.goto('/outreach');
    const row = list(page).getByRole('button', { name: /Your homepage on phones/ });
    await row.click();
    await reader(page).getByRole('button', { name: 'Star' }).click();
    await expect(folder(page, 'Starred')).toContainText('1');

    await reader(page).getByRole('button', { name: 'Remind me later' }).click();
    await page.getByRole('menuitem', { name: 'Tomorrow' }).click();
    await expect(row).toHaveCount(0);
    await folder(page, 'Scheduled').click();
    await expect(row).toContainText('Comes back Tomorrow, 9:00 AM');
    await row.click();
    await reader(page).getByRole('button', { name: 'Remind me later' }).click();
    await page.getByRole('menuitem', { name: 'No reminder' }).click();
    await folder(page, 'Inbox').click();

    await row.click();
    await reader(page).getByRole('button', { name: 'Done' }).click();
    await expect(row).toHaveCount(0);
    await folder(page, 'Done').click();
    await expect(row).toBeVisible();

    await receive({ from: `Dana Arctic <${E2E_PROSPECT.businessEmail}>`, subject: 'RE: Your homepage on phones', body: 'One more thing.' });
    await folder(page, 'Inbox').click();
    await look(page);
    await expect(row).toContainText('One more thing.');
  });

  test('unfinished words are kept in Drafts', async ({ page }) => {
    await page.goto('/outreach');
    const window = await write(page, { to: 'later@e2e-other.test', subject: 'Half a mail', body: 'I was going to say' });
    await window.getByRole('button', { name: 'Close and keep as draft' }).click();
    await expect(folder(page, 'Drafts')).toContainText('1');

    await list(page).getByRole('button', { name: /Your homepage on phones/ }).click();
    await reader(page).getByLabel('Reply', { exact: true }).fill('An answer without an end');
    await expect(folder(page, 'Drafts')).toContainText('1');
    await folder(page, 'Drafts').click();
    await expect(list(page).getByRole('button', { name: /An answer without an end/ })).toBeVisible();
    await page.reload();
    await list(page).getByRole('button', { name: /An answer without an end/ }).click();
    await expect(reader(page).getByLabel('Reply', { exact: true })).toHaveValue('An answer without an end');
    await reader(page).getByLabel('Reply', { exact: true }).fill('');

    await list(page).getByRole('button', { name: /Half a mail/ }).click();
    const again = page.getByRole('dialog', { name: 'New mail' });
    await expect(again.getByLabel('Message')).toHaveValue('I was going to say');
    await again.getByRole('button', { name: 'Throw this mail away' }).click();
    await expect(list(page).getByRole('button', { name: /Half a mail/ })).toHaveCount(0);
  });

  test('tracking and the unsubscribe link go out only when ticked, and a draft remembers them', async ({ page }) => {
    await page.goto('/outreach');
    const window = await write(page, { to: 'cold@e2e-other.test', subject: 'For a stranger', body: 'See https://e2e-studio.test/work' });
    await window.getByRole('button', { name: 'Add an unsubscribe link' }).click();
    await expect(window.getByText('This mail has an unsubscribe link.')).toBeVisible();
    await window.getByRole('button', { name: 'More choices' }).click();
    await expect(window.getByLabel('Unsubscribe link')).toBeChecked();
    await expect(window.getByLabel('Count link clicks')).not.toBeChecked();
    await window.getByLabel('Count link clicks').check();
    await window.getByLabel('See when it is opened').check();
    await window.getByRole('button', { name: 'Close and keep as draft' }).click();

    await folder(page, 'Drafts').click();
    await page.reload();
    await list(page).getByRole('button', { name: /For a stranger/ }).click();
    await expect(window.getByText('This mail has an unsubscribe link.')).toBeVisible();
    await window.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(window).toBeHidden();
    const mail = (await sent()).at(-1)!;
    expect(header(mail.raw, 'List-Unsubscribe')).toContain('/api/outreach/unsubscribe/');
    expect(joined(mail.raw)).toContain('/track/open/');
    expect(joined(mail.raw)).toContain('/track/click/');
    await folder(page, 'Sent').click();
    await expect(list(page).getByRole('button', { name: /For a stranger/ })).toContainText('Not opened yet');
  });

  test('a dangerous mail cannot run anything or load pictures by itself', async ({ page }) => {
    await page.goto('/outreach');
    const window = await write(page, { to: 'attacker@e2e-other.test', name: 'Eve Other', subject: 'Hello Eve', body: 'Hi Eve' });
    await window.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(window).toBeHidden();
    const asked: string[] = [];
    page.on('request', (r) => asked.push(r.url()));
    await receive({
      from: 'Eve Other <attacker@e2e-other.test>',
      subject: 'Re: Hello Eve',
      type: 'text/html',
      body: '<table><tr><td><b>Look at this</b><script>parent.document.title="owned"</script><img src="https://e2e-spy.test/pixel.png" onerror="parent.document.title=\'owned\'"><a href="javascript:parent.document.title=\'owned\'">press</a></td></tr></table>',
    });
    await look(page);
    await list(page).getByRole('button', { name: /Hello Eve/ }).click();
    await expect(reader(page).getByRole('article').last()).toContainText('Look at this');
    await reader(page).getByRole('button', { name: 'Show as it was designed' }).click();
    const frame = reader(page).frameLocator('iframe');
    await expect(frame.getByText('Look at this')).toBeVisible();
    await frame.getByRole('link', { name: 'press' }).click();
    await page.waitForTimeout(500);
    expect(asked.filter((u) => u.includes('e2e-spy'))).toEqual([]);
    expect(await page.title()).not.toBe('owned');
    await reader(page).getByRole('button', { name: 'Show pictures' }).click();
    await expect.poll(() => asked.some((u) => u.includes('e2e-spy.test/pixel.png'))).toBe(true);
    expect(await page.title()).not.toBe('owned');
  });

  test('search looks inside the mails', async ({ page }) => {
    await page.goto('/outreach');
    await page.getByRole('searchbox', { name: 'Search mail' }).fill('phone.');
    await expect(list(page).getByRole('button', { name: /Your homepage on phones/ })).toBeVisible();
    await expect(list(page).getByRole('button', { name: /Hello Eve/ })).toHaveCount(0);
    await page.getByRole('searchbox', { name: 'Search mail' }).fill('(nothing like this');
    await expect(list(page).getByText('No mail matches your search.')).toBeVisible();
  });

  test('suppressed addresses are listed and cannot be mailed', async ({ page }) => {
    await page.goto('/outreach?view=settings');
    await page.getByRole('button', { name: /^Do not contact/ }).click();
    await page.getByPlaceholder(/someone@company.com/).fill(`attacker@e2e-other.test ${BLOCKED}`);
    await page.getByPlaceholder(/Note \(optional\)/).fill('E2E check');
    await page.getByRole('button', { name: 'Suppress', exact: true }).click();
    await expect(page.getByRole('cell', { name: BLOCKED })).toBeVisible();

    const before = (await sent()).length;
    const window = await write(page, { to: BLOCKED, subject: 'Hello', body: 'Hello' });
    await window.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(window.getByRole('alert')).toContainText('suppression list');
    await window.getByRole('button', { name: 'Throw this mail away' }).click();

    await folder(page, 'Inbox').click();
    await list(page).getByRole('button', { name: /Hello Eve/ }).click();
    await expect(reader(page).getByText(/Do not contact” list/)).toBeVisible();
    await expect(reader(page).getByRole('button', { name: 'Send reply' })).toHaveCount(0);
    expect((await sent()).length).toBe(before);
  });

  test('on a phone the conversation takes the whole screen and Back returns to the list', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/outreach');
    await list(page).getByRole('button', { name: /Your homepage on phones/ }).click();
    await expect(reader(page).getByRole('button', { name: 'Send reply' })).toBeInViewport();
    await page.goBack();
    await expect(reader(page)).toBeHidden();
    await expect(list(page).getByRole('button', { name: /Your homepage on phones/ })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });

  test('a mail that went out is heard, one that did not is not', async ({ page }) => {
    await page.addInitScript(listen);
    await page.goto('/outreach');
    await readyToPlay(page);
    let window = await write(page, { to: 'nobody@e2e-other.test', subject: 'Into the void', body: 'Hello?' });
    await window.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(window.getByRole('alert')).toBeVisible();
    expect(await heard(page, 'mailSend1')).toBe(0);
    await window.getByRole('button', { name: 'Throw this mail away' }).click();

    window = await write(page, { to: 'sound@e2e-other.test', name: 'Sam Sound', subject: 'Can you hear it', body: 'Hi Sam' });
    await window.getByRole('button', { name: 'Send', exact: true }).click();
    await expect(window).toBeHidden();
    expect(await heard(page, 'mailSend1')).toBe(1);

    // Two sounds within 300 ms are played as one, and this test is that quick.
    await page.waitForTimeout(400);
    await list(page).getByRole('button', { name: /Your homepage on phones/ }).click();
    await reader(page).getByLabel('Reply', { exact: true }).fill('Heard as well');
    await reader(page).getByRole('button', { name: 'Send reply' }).click();
    await expect.poll(() => heard(page, 'mailSend1')).toBe(2);
    expect(await heard(page, 'mailReceive1')).toBe(0);
  });

  test('a mail that the server finds rings once on any page, and its message opens it', async ({ page, context }) => {
    // The bell looks every 15 seconds, and this waits for it several times.
    test.setTimeout(150_000);
    await context.addInitScript(listen);
    await page.goto('/tasks');
    await readyToPlay(page);
    // What earlier tests left in the bell.
    await page.getByRole('button', { name: /^Notifications, \d+ unread/ }).click();
    await page.getByRole('button', { name: 'Mark all read' }).click();
    await page.getByRole('button', { name: 'Notifications', exact: true }).click();
    const second = await context.newPage();
    await second.goto('/proposals');
    await readyToPlay(second);

    await receive({ from: 'Sam Sound <sound@e2e-other.test>', subject: 'Re: Can you hear it', body: 'Loud and clear' });
    await readByTheServer();
    const message = page.getByText('New mail from Sam Sound', { exact: true });
    await expect(message).toBeVisible({ timeout: 25_000 });
    await expect(second.getByText('New mail from Sam Sound', { exact: true })).toBeVisible({ timeout: 25_000 });
    const rings = async () => (await heard(page, 'mailReceive1')) + (await heard(second, 'mailReceive1'));
    await expect.poll(rings).toBe(1);
    // Neither its subject nor its words are shown on other pages.
    await expect(page.getByText(/Loud and clear|Can you hear it/)).toHaveCount(0);

    await page.getByRole('status').filter({ hasText: 'Sam Sound' }).getByRole('button', { name: 'Open' }).click();
    await expect(reader(page).getByText('Loud and clear')).toBeVisible();

    // The same mail again, a reload, and time for one more look: still one ring.
    await readByTheServer();
    await second.reload();
    await readyToPlay(second);
    await second.waitForTimeout(16_000);
    expect(await heard(second, 'mailReceive1')).toBe(0);
    await expect(second.getByText('New mail from Sam Sound', { exact: true })).toHaveCount(0);
    expect(await heard(page, 'mailReceive1')).toBeLessThanOrEqual(1);
    await second.close();

    // The next one comes in while the conversation is open: it rings and shows up by itself.
    const before = await heard(page, 'mailReceive1');
    await receive({ from: 'Sam Sound <sound@e2e-other.test>', subject: 'Re: Can you hear it', body: 'And once more' });
    await readByTheServer();
    await expect(reader(page).getByText('And once more')).toBeVisible({ timeout: 25_000 });
    await expect.poll(() => heard(page, 'mailReceive1')).toBe(before + 1);
    // Whoever has read it finds nothing new in the bell.
    await page.reload();
    await page.getByRole('button', { name: /^Notifications/ }).click();
    await expect(page.getByText('New mail from Sam Sound', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Mark all read' })).toHaveCount(0);
  });

  test('the sound for new mail can be chosen and switched off', async ({ page }) => {
    await page.addInitScript(listen);
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Notifications', exact: true }).last().click();
    await readyToPlay(page);
    const row = page.locator('div.rounded-2xl').filter({ has: page.getByText('New mail', { exact: true }) }).last();
    await row.getByRole('button', { name: 'Doorbell' }).click();
    await row.getByRole('button', { name: 'Twin Bell' }).click();
    await expect.poll(() => heard(page, 'mailReceive3')).toBe(1);
    await row.getByRole('checkbox').uncheck({ force: true });

    await page.goto('/outreach');
    await readyToPlay(page);
    await receive({ from: 'Sam Sound <sound@e2e-other.test>', subject: 'Re: Can you hear it', body: 'Quietly now' });
    await look(page);
    await expect(page.getByText('New mail from Sam Sound', { exact: true })).toBeVisible({ timeout: 25_000 });
    expect((await heard(page, 'mailReceive1')) + (await heard(page, 'mailReceive3'))).toBe(0);
  });
});

test.describe('Outreach mailbox (viewer)', () => {
  test.use({ storageState: STORAGE.viewer });

  test('the mails are not shown to an account without Outreach', async ({ page }) => {
    const res = await page.request.get('/api/outreach/mailbox?folder=inbox');
    expect(res.status()).toBe(403);
    await page.goto('/outreach');
    await expect(page.getByText('Your homepage on phones')).toHaveCount(0);
    await page.goto('/dashboard');
    await page.getByRole('button', { name: /^Notifications/ }).click();
    await expect(page.getByRole('heading', { name: 'Notifications' })).toBeVisible();
    await expect(page.getByText(/New mail from/)).toHaveCount(0);
  });
});
