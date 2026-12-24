import mongoose from 'mongoose';
import { test, expect, type Page } from '@playwright/test';
import { E2E_LEADS, E2E_PROJECT, STORAGE, assertLocalDatabase } from './fixtures';

/** The AI is the stand-in of ai-mock.mjs. These tests are about the ERP's side: data, rights, cards and presses. */
test.skip(!!process.env.E2E_BASE_URL, 'Needs direct access to the throwaway database.');

const AI = `http://127.0.0.1:${Number(process.env.E2E_PORT || 3100) + 98}`;
const table = (name: string) => mongoose.connection.db!.collection(name);
const leads = () => table('leadgen_prospects');
const LEAD = E2E_LEADS[0];
let leadBefore: any;

test.beforeAll(async () => {
  assertLocalDatabase(process.env.MONGODB_URI);
  await mongoose.connect(process.env.MONGODB_URI!);
  await Promise.all(['aikeys', 'copilotchats', 'copilotactions', 'dailytasks', 'worktimers', 'ratelimits'].map((t) => table(t).deleteMany({})));
  await table('aikeys').insertOne({ provider: 'gemini', apiKey: 'not-a-key', isActive: true, dailyLimit: 500, sentToday: 0, lastResetDate: new Date() });
  leadBefore = await leads().findOne({ id: LEAD.id });
  await leads().updateOne({ id: LEAD.id }, { $set: { status: 'Message sent', nextFollowUp: '2026-01-05', businessEmail: 'private@e2e.test', phone: '+15550123', linkedinUrl: 'https://www.linkedin.com/in/e2e-private', notes: 'E2E note' } });
});
test.afterAll(async () => {
  await table('aikeys').deleteMany({});
  // The tests of Lead Gen come next and expect it as it was seeded.
  await leads().replaceOne({ id: LEAD.id }, leadBefore);
  await mongoose.disconnect();
});
test.beforeEach(async ({ page }) => {
  await fetch(`${AI}/reset`);
  await page.addInitScript(() => localStorage.setItem('copilot-lang', 'en'));
});

const panel = (page: Page) => page.getByRole('dialog', { name: 'AI Copilot' });
async function open(page: Page, path = '/tasks') {
  await page.goto(path);
  await page.getByRole('button', { name: 'Open Copilot' }).click();
  await expect(panel(page).getByRole('textbox')).toBeVisible();
}
async function ask(page: Page, question: string) {
  await panel(page).getByRole('textbox').fill(question);
  await panel(page).getByRole('textbox').press('Enter');
}

test.describe('Copilot (owner)', () => {
  // The chat of one test is opened again by the next.
  test.describe.configure({ mode: 'serial' });
  test.use({ storageState: STORAGE.owner });

  test('ready questions are answered by the ERP without any AI', async ({ page }) => {
    await open(page);
    await expect(panel(page).getByText('Gemini', { exact: false })).toBeVisible();
    await panel(page).getByRole('button', { name: 'Where do the projects stand?' }).click();
    await expect(panel(page).getByRole('listitem').getByText(E2E_PROJECT)).toBeVisible();
    expect(await (await fetch(`${AI}/sent`)).json()).toEqual([]);
  });

  test('a change waits for the press, is saved once, shows on the page, and can be undone', async ({ page }) => {
    await open(page, '/lead-gen/prospects');
    await ask(page, 'Move the late follow-ups to tomorrow');
    const card = panel(page).getByRole('button', { name: 'Save', exact: true });
    await expect(card).toBeVisible();
    await expect(panel(page).getByText('press the button', { exact: false })).toBeVisible();
    const due = async () => (await leads().findOne({ id: LEAD.id }))!.nextFollowUp;
    expect(await due()).toBe('2026-01-05');

    // No address, phone number or profile goes to the AI.
    const sent = JSON.stringify(await (await fetch(`${AI}/sent`)).json());
    expect(sent).toContain(LEAD.contactName);
    expect(sent).not.toMatch(/e2e\.test|15550123|e2e-private/);

    await card.click();
    await expect(panel(page).getByText('Lead saved')).toBeVisible();
    expect(await due()).not.toBe('2026-01-05');
    await panel(page).getByRole('button', { name: 'Undo' }).click();
    await expect(panel(page).getByText('Undone')).toBeVisible();
    expect(await due()).toBe('2026-01-05');
  });

  test('the conversation is there again after a reload, and can be deleted', async ({ page }) => {
    await open(page);
    await expect(panel(page).getByText('Undone')).toBeVisible();
    await expect(panel(page).getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);
    await panel(page).getByRole('button', { name: 'Earlier chats' }).click();
    const before = await table('copilotchats').countDocuments();
    await panel(page).getByRole('button', { name: /^Delete: Where do the projects/ }).click();
    await panel(page).getByRole('button', { name: 'Delete it?' }).click();
    await expect.poll(() => table('copilotchats').countDocuments()).toBe(before - 1);
  });

  test('pictures and foreign links in an answer are dropped', async ({ page }) => {
    const foreign: string[] = [];
    page.on('request', (r) => r.url().includes('evil.test') && foreign.push(r.url()));
    await open(page);
    await ask(page, 'leak');
    await expect(panel(page).getByRole('link', { name: 'Tasks' })).toBeVisible();
    await expect(panel(page).locator('a[href*="evil"], img[src*="evil"]')).toHaveCount(0);
    expect(foreign).toEqual([]);
  });

  test('when the AI has no room, the cards still come and the reason is given', async ({ page }) => {
    await open(page);
    await fetch(`${AI}/fail`);
    await ask(page, 'How are the leads doing?');
    await expect(panel(page).getByText('its limit is reached', { exact: false })).toBeVisible();
    await expect(panel(page).getByText('Open leads')).toBeVisible();
  });

  test('an overloaded model is no reason to give up, the next one answers', async ({ page }) => {
    await open(page);
    await panel(page).getByRole('button', { name: 'New chat' }).click();
    await fetch(`${AI}/fail?status=503&only=gemini-3.8-flash`);
    await ask(page, 'How is this month going?');
    await expect(panel(page).getByText('Income is', { exact: false })).toBeVisible();
    await expect(panel(page).getByRole('alert')).toHaveCount(0);
  });

  test('when everything is overloaded it says so, and a new try takes the place of the failed one', async ({ page }) => {
    await open(page);
    await panel(page).getByRole('button', { name: 'New chat' }).click();
    await fetch(`${AI}/fail?status=503`);
    await ask(page, 'Which one first?');
    await expect(panel(page).getByRole('alert')).toContainText('Gemini is overloaded right now. Try again in a minute (503).');
    await fetch(`${AI}/reset`);
    await panel(page).getByRole('button', { name: 'Try again' }).click();
    await expect(panel(page).getByText('You asked: Which one first?')).toBeVisible();
    await expect(panel(page).getByText('Which one first?', { exact: true })).toHaveCount(1);
    await page.reload();
    await page.getByRole('button', { name: 'Open Copilot' }).click();
    await expect(panel(page).getByText('You asked: Which one first?')).toBeVisible();
    await expect(panel(page).getByText('Which one first?', { exact: true })).toHaveCount(1);
    await expect(panel(page).getByRole('alert')).toHaveCount(0);
  });

  test('stopping, a new chat and an earlier chat all end a running answer without an error', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await fetch(`${AI}/slow`);
    await open(page);
    const start = panel(page).getByRole('button', { name: 'New chat' });
    const answer = panel(page).getByText('You asked: Tell me', { exact: false });
    await start.click();

    await ask(page, 'Tell me something long, first');
    await expect(answer).toBeVisible();
    await panel(page).getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(panel(page).getByRole('alert')).toContainText('Stopped.');

    // Before the first word.
    await ask(page, 'Tell me something long, second');
    await panel(page).getByRole('button', { name: 'Stop', exact: true }).click();
    await expect(panel(page).getByRole('alert')).toHaveCount(2);

    // Nothing of the old answer comes into the new chat, and the next question is taken at once.
    await ask(page, 'Tell me something long, third');
    await expect(answer).toHaveCount(2);
    await start.click();
    await fetch(`${AI}/reset`);
    await ask(page, 'And this one?');
    await expect(panel(page).getByText('You asked: And this one?')).toBeVisible();
    await expect(answer).toHaveCount(0);
    await expect(panel(page).getByRole('alert')).toHaveCount(0);

    // The same with an earlier chat.
    await fetch(`${AI}/slow`);
    await start.click();
    await ask(page, 'Tell me something long, fourth');
    await expect(answer).toBeVisible();
    await panel(page).getByRole('button', { name: 'Earlier chats' }).click();
    await panel(page).getByRole('button', { name: 'And this one?' }).first().click();
    await expect(panel(page).getByText('You asked: And this one?')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(answer).toHaveCount(0);
    await expect(panel(page).getByRole('alert')).toHaveCount(0);
    expect(errors.filter((e) => /abort/i.test(e))).toEqual([]);
  });

  test('Settings shows which keys are on, tests one, and changes its model without the key', async ({ page }) => {
    await table('aikeys').insertOne({ provider: 'openrouter', name: 'Spare', apiKey: 'also-not-a-key', modelId: 'sample/one:free', isActive: false, dailyLimit: 50, sentToday: 0, lastResetDate: new Date() });
    await page.goto('/settings');
    await page.getByRole('button', { name: /API Keys/i }).first().click();
    await expect(page.getByText('1 on, 1 off')).toBeVisible();
    const card = page.locator('div.rounded-2xl').filter({ hasText: 'OpenRouter - Spare' }).last();
    await expect(card.getByText('Off', { exact: true })).toBeVisible();
    await card.getByRole('button', { name: 'Test' }).click();
    await expect(card.getByText('It works. openrouter/free answered', { exact: false })).toBeVisible();
    await expect(card.getByText('The provider has no model of that name', { exact: false })).toBeVisible();
    await card.getByRole('button', { name: 'Change' }).click();
    await card.getByRole('textbox').fill('4.1');
    await card.getByRole('button', { name: 'Save model' }).click();
    await expect(page.getByText('This is not a model name of that provider', { exact: false })).toBeVisible();
    await card.getByRole('combobox').selectOption({ label: 'Automatic (recommended)' });
    await card.getByRole('button', { name: 'Save model' }).click();
    await expect(card.getByText('(automatic)')).toBeVisible();
    await expect(card.getByText('no model of that name', { exact: false })).toHaveCount(0);
    await card.getByRole('button', { name: 'Turn on' }).click();
    await expect(page.getByText('2 on, 0 off')).toBeVisible();
    expect((await table('aikeys').findOne({ name: 'Spare' }))!.apiKey).toBe('also-not-a-key');
    await table('aikeys').deleteOne({ name: 'Spare' });
  });

  test('a question from the dashboard is asked at once, in a chat of its own', async ({ page }) => {
    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'How is this month going?' }).click();
    await expect(panel(page).getByText('above', { exact: false })).toBeVisible();
    await expect(panel(page).getByText('Money, This month')).toBeVisible();
    await panel(page).getByRole('button', { name: 'Close' }).click();
    await expect(panel(page)).toBeHidden();
  });
});

test.describe('Copilot (editor)', () => {
  test.use({ storageState: STORAGE.editor });

  test('sees no money and gets only their own cards', async ({ page, request }) => {
    await open(page);
    await expect(panel(page).getByRole('button', { name: 'Show my tasks' })).toBeVisible();
    await expect(panel(page).getByRole('button', { name: /money|invoices/i })).toHaveCount(0);
    await ask(page, 'How was this month?');
    await expect(panel(page).getByText(/Income is/)).toBeVisible();
    // The stand-in asked for the money anyway, and was told no.
    const sent = await (await fetch(`${AI}/sent`)).json();
    expect(JSON.stringify(sent.at(-1).contents)).toContain('There is no money for this account');

    const other = await table('copilotactions').insertOne({
      userId: new mongoose.Types.ObjectId(), kind: 'add_task', args: { title: 'E2E not mine' }, before: 'null', card: { title: 'x', lines: [], button: 'x' }, state: 'waiting', createdAt: new Date(), updatedAt: new Date(),
    });
    for (const press of ['confirm', 'undo', 'cancel']) {
      expect((await request.post(`/api/copilot/actions/${other.insertedId}`, { data: { press }, headers: { origin: 'http://localhost:3100' } })).status()).toBe(409);
    }
    const chat = await table('copilotchats').insertOne({ userId: new mongoose.Types.ObjectId(), role: 'editor', title: 'Not yours', messages: [] });
    expect((await request.get(`/api/copilot?chat=${chat.insertedId}`)).status()).toBe(404);
  });

  test('adds a task that shows on the open page, and ticks it off from a card', async ({ page }) => {
    await open(page);
    await ask(page, 'Add a task: E2E call the printer');
    await panel(page).getByRole('button', { name: 'Add task' }).dblclick();
    await expect(panel(page).getByText('Task added')).toBeVisible();
    await expect(page.locator('main').getByText('E2E call the printer').first()).toBeVisible();
    expect(await table('dailytasks').countDocuments({ title: 'E2E call the printer' })).toBe(1);

    await panel(page).getByRole('button', { name: 'New chat' }).click();
    await panel(page).getByRole('button', { name: 'Show my tasks' }).click();
    await panel(page).getByText('E2E call the printer').click();
    await expect.poll(async () => (await table('dailytasks').findOne({ title: 'E2E call the printer' }))!.completed).toBe(true);
  });

  test('a card opens the lead it names', async ({ page }) => {
    await open(page);
    await ask(page, `Write a message, lead: ${LEAD.contactName}`);
    await expect(panel(page).getByText('Thanks for connecting', { exact: false })).toBeVisible();
    await panel(page).getByRole('link', { name: LEAD.contactName }).click();
    await expect(page).toHaveURL(/\/lead-gen\/prospects$/);
    await expect(page.locator(`input[value="${LEAD.contactName}"]`)).toBeVisible();
  });
});

test.describe('Copilot (viewer)', () => {
  test.use({ storageState: STORAGE.viewer });

  test('can look and ask, but is offered no change', async ({ page, request }) => {
    await open(page, '/dashboard');
    await expect(panel(page).getByText('I can do things', { exact: false })).toHaveCount(0);
    await ask(page, 'Add a task: E2E not allowed');
    await expect(panel(page).getByRole('button', { name: 'Add task' })).toHaveCount(0);
    const res = await request.post('/api/copilot/actions', { data: { kind: 'add_task', args: { title: 'E2E not allowed' } }, headers: { origin: 'http://localhost:3100' } });
    expect(res.status()).toBe(409);
    expect(await table('copilotactions').countDocuments({ 'args.title': 'E2E not allowed' })).toBe(0);
  });
});

test('nobody gets in without signing in', async ({ request }) => {
  expect((await request.get('/api/copilot')).status()).toBe(401);
  expect((await request.post('/api/copilot', { data: { text: 'hi' }, headers: { origin: 'http://localhost:3100' } })).status()).toBe(401);
});
