import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import mongoose from 'mongoose';
import { STORAGE, assertLocalDatabase } from './fixtures';

/** Every receipt here is drawn or written by the test. */
test.skip(!!process.env.E2E_BASE_URL, 'Needs direct access to the throwaway database.');
test.describe.configure({ mode: 'serial' });
test.use({ storageState: STORAGE.owner });

const collection = (name: string) => mongoose.connection.db!.collection(name);
const stored = () => collection('receipts.files').countDocuments();

test.beforeAll(async () => {
  assertLocalDatabase(process.env.MONGODB_URI);
  await mongoose.connect(process.env.MONGODB_URI!);
  for (const c of ['receipts.files', 'receipts.chunks']) await collection(c).deleteMany({});
  await collection('dailyexpenses').deleteMany({ description: /^E2E receipt/ });
});
test.afterAll(async () => {
  await collection('dailyexpenses').deleteMany({ description: /^E2E receipt/ });
  await mongoose.disconnect();
});

const row = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text });
const tab = (page: Page, name: RegExp) => page.getByRole('group', { name: 'Expenses' }).getByRole('button', { name });
const field = (page: Page) => page.getByRole('group', { name: 'Receipt' });
const save = (page: Page) => page.getByRole('button', { name: 'Save Expense' }).click();
const form = (page: Page) => page.getByRole('button', { name: 'Save Expense' });

const pdf = (size = 0) => Buffer.concat([Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'), Buffer.alloc(size)]);

/** As big as the photo of a phone: 12 million pixels and several MB. */
async function phonePhoto(page: Page) {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [3000, 4000];
    const ctx = canvas.getContext('2d')!;
    const noise = ctx.createImageData(3000, 4000);
    for (let i = 0; i < noise.data.length; i++) noise.data[i] = i % 4 === 3 ? 255 : 200 + Math.random() * 40;
    ctx.putImageData(noise, 0, 0);
    ctx.font = '120px sans-serif';
    ctx.fillText('E2E Tea Stall', 400, 600);
    return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
  });
  return { name: 'IMG_0001.jpeg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}

async function fillNew(page: Page, name: string) {
  await page.getByPlaceholder('0.00').fill('80');
  await page.getByPlaceholder('e.g. Client Dinner').fill(name);
}
const expenseOf = async (name: string) => (await collection('dailyexpenses').findOne({ description: name }))!;
const receiptPath = (id: unknown) => `/api/expenses/${id}/receipt`;

test('a photo goes with a new expense, is made smaller, opens, is replaced and removed', async ({ page }) => {
  const name = 'E2E receipt photo';
  await page.goto('/daily-expenses');
  // Nothing claims a receipt that is not there.
  await expect(page.getByRole('button', { name: /^Open the receipt/ })).toHaveCount(0);

  const photo = await phonePhoto(page);
  expect(photo.buffer.length).toBeGreaterThan(3 * 1024 * 1024);
  await page.getByRole('button', { name: 'Add expense' }).click();
  await fillNew(page, name);
  await field(page).getByLabel('Receipt file').setInputFiles(photo);
  await expect(field(page)).toContainText('IMG_0001.jpg');
  await expect(field(page)).toContainText('Not saved yet');
  await save(page);
  await expect(page.getByText('Receipt saved')).toBeVisible();
  await expect(form(page)).toHaveCount(0);
  await expect(row(page, name)).toHaveCount(1);

  const { _id, receipt } = await expenseOf(name);
  expect(receipt.size).toBeLessThan(2 * 1024 * 1024);
  expect(await stored()).toBe(1);

  // Saved, not only shown.
  for (const where of ['shown', 'reloaded']) {
    if (where === 'reloaded') await page.reload();
    await row(page, name).getByRole('button', { name: `Open the receipt of ${name}` }).click();
    const viewer = page.getByRole('dialog', { name: `Receipt of ${name}` });
    const picture = viewer.getByRole('img');
    await expect.poll(() => picture.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1732);
    await page.keyboard.press('Escape');
    await expect(viewer).toHaveCount(0);
    await expect(form(page)).toHaveCount(0);
  }

  // Another expense shows none.
  await expect(page.getByRole('button', { name: /^Open the receipt/ })).toHaveCount(1);

  // Editing without touching the receipt keeps it.
  await row(page, name).getByText('Cash').or(row(page, name).getByText('Credit Card')).click();
  await page.getByPlaceholder('0.00').fill('90');
  await save(page);
  await expect(row(page, name)).toContainText('৯০');
  await expect(row(page, name).getByRole('button', { name: /^Open the receipt/ })).toBeVisible();

  // Replaced by a PDF, which opens in the browser's own viewer.
  await row(page, name).getByText(name).click();
  await field(page).getByRole('button', { name: 'Replace' }).click();
  await field(page).getByLabel('Receipt file').setInputFiles({ name: 'চায়ের বিল.pdf', mimeType: 'application/pdf', buffer: pdf() });
  await expect(field(page)).toContainText('Replaces the old one');
  await save(page);
  await expect(page.getByText('Expense and receipt saved')).toBeVisible();
  const link = row(page, name).getByRole('link', { name: `Open the receipt of ${name}` });
  await expect(link).toHaveAttribute('target', '_blank');
  const opened = await page.request.get((await link.getAttribute('href'))!);
  expect(opened.headers()['content-type']).toBe('application/pdf');
  expect(opened.headers()['content-disposition']).toMatch(/^inline;/);
  expect((await page.request.get(receiptPath(_id))).headers()['content-disposition']).toMatch(/^attachment;/);
  expect(await stored()).toBe(1);

  // Removed, but only when it is saved.
  await row(page, name).getByText(name).click();
  await field(page).getByRole('button', { name: 'Remove the receipt' }).click();
  await field(page).getByRole('button', { name: 'Keep it' }).click();
  await field(page).getByRole('button', { name: 'Remove the receipt' }).click();
  await save(page);
  await expect(page.getByText('Expense updated, receipt removed')).toBeVisible();
  await expect(link).toHaveCount(0);
  expect((await page.request.get(receiptPath(_id))).status()).toBe(404);
  expect(await stored()).toBe(0);
});

test('files that cannot be used are refused with the reason', async ({ page }) => {
  await page.goto('/daily-expenses');
  await page.getByRole('button', { name: 'Add expense' }).click();
  const choose = (file: { name: string; mimeType: string; buffer: Buffer }) => field(page).getByLabel('Receipt file').setInputFiles(file);
  const reason = field(page).getByRole('alert');

  await choose({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo at all') });
  await expect(reason).toHaveText('This file cannot be used. Choose a JPG, PNG, WebP or PDF.');
  await choose({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]) });
  await expect(reason).toHaveText('This photo cannot be opened. Choose a JPG, PNG, WebP or PDF.');
  await choose({ name: 'long.pdf', mimeType: 'application/pdf', buffer: pdf(6 * 1024 * 1024) });
  await expect(reason).toHaveText('This PDF is 6.0 MB. It can be up to 5 MB.');
  // The box is still there for another try.
  await choose({ name: 'ok.pdf', mimeType: 'application/pdf', buffer: pdf() });
  await expect(field(page)).toContainText('ok.pdf');
});

test('when the receipt does not arrive it says so, and saving again does not add a second expense', async ({ page }) => {
  const name = 'E2E receipt lost';
  await page.goto('/daily-expenses');
  await page.getByRole('button', { name: 'Add expense' }).click();
  await fillNew(page, name);
  await field(page).getByLabel('Receipt file').setInputFiles({ name: 'bill.pdf', mimeType: 'application/pdf', buffer: pdf() });
  await page.route('**/api/expenses/*/receipt', (r) => r.abort());
  await save(page);
  await expect(page.getByRole('alert').filter({ hasText: 'The expense is saved, but the receipt was not. No connection to the server.' })).toBeVisible();
  await expect(page.getByText('Receipt saved')).toHaveCount(0);
  await page.unroute('**/api/expenses/*/receipt');
  await save(page);
  await expect(page.getByText('Expense and receipt saved')).toBeVisible();
  await page.reload();
  await expect(row(page, name)).toHaveCount(1);
  await expect(row(page, name).getByRole('link', { name: /^Open the receipt/ })).toBeVisible();
});

test('starting from the receipt: an expense from the archive gets it, and it goes when the expense goes', async ({ page }) => {
  const name = 'E2E receipt old';
  await collection('dailyexpenses').insertOne({ description: name, amount: 300, category: 'Utilities', paymentMethod: 'Cash', date: new Date(Date.now() - 20 * 86_400_000) });
  await page.goto('/daily-expenses');
  await page.getByRole('button', { name: 'Upload receipt' }).click();
  const dialog = page.getByRole('dialog', { name: 'Upload receipt' });
  await dialog.getByLabel('Receipt file').setInputFiles({ name: 'old.pdf', mimeType: 'application/pdf', buffer: pdf() });
  await dialog.getByPlaceholder('Search by name or amount').fill('receipt old');
  await dialog.getByRole('listitem').getByRole('button').click();
  await expect(page.getByPlaceholder('e.g. Client Dinner')).toHaveValue(name);
  await expect(field(page)).toContainText('old.pdf');
  await save(page);
  await expect(page.getByText('Expense and receipt saved')).toBeVisible();

  // Straight on to the other lists, without a reload in between.
  await tab(page, /^30 days/).click();
  await expect(row(page, name).getByRole('link', { name: /^Open the receipt/ })).toBeVisible();
  await tab(page, /^Archive/).click();
  await expect(row(page, name).getByRole('link', { name: /^Open the receipt/ })).toBeVisible();

  const before = await stored();
  await row(page, name).getByTitle('Delete permanently').click();
  const question = page.getByRole('alertdialog');
  await expect(question).toContainText('and its receipt');
  await question.getByRole('button', { name: 'Delete Permanently' }).click();
  await question.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(row(page, name)).toHaveCount(0);
  await expect.poll(stored).toBe(before - 1);
});

test('only the owner can open, change or remove a receipt', async ({ page, playwright, baseURL }) => {
  const { _id, receipt } = await expenseOf('E2E receipt lost');
  const path = receiptPath(_id);
  expect((await page.request.get(path)).status()).toBe(200);

  const file = { name: 'other.pdf', mimeType: 'application/pdf', buffer: pdf() };
  const tryAll = async (as: APIRequestContext) => {
    const answers = [await as.get(path), await as.get(`${path}?open=1`), await as.put(path, { multipart: { file } }), await as.delete(path)];
    return answers.map((a) => a.status());
  };
  for (const role of ['editor', 'viewer'] as const) {
    const member = await playwright.request.newContext({ baseURL, storageState: STORAGE[role] });
    expect(await tryAll(member)).toEqual([403, 403, 403, 403]);
    // Not by the way for all other files either, even with its id.
    expect((await member.get(`/api/files/${receipt.fileId}`)).status()).toBe(404);
    await member.dispose();
  }
  const stranger = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  expect(await tryAll(stranger)).toEqual([401, 401, 401, 401]);
  await stranger.dispose();
  expect((await expenseOf('E2E receipt lost')).receipt.fileId).toBe(receipt.fileId);

  // The server checks the file by itself too, whatever the page did.
  const put = (buffer: Buffer, name = 'x.pdf') => page.request.put(path, { multipart: { file: { name, mimeType: 'application/pdf', buffer } } });
  expect((await put(Buffer.from('<svg onload="alert(1)"></svg>'), 'x.svg')).status()).toBe(400);
  expect((await put(pdf(6 * 1024 * 1024))).status()).toBe(413);
  expect((await page.request.get(receiptPath('000000000000000000000000'))).status()).toBe(404);
  expect((await page.request.put(receiptPath('000000000000000000000000'), { multipart: { file } })).status()).toBe(404);
  expect((await expenseOf('E2E receipt lost')).receipt.fileId).toBe(receipt.fileId);
});

test('nothing sticks out of a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/daily-expenses');
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.getByRole('button', { name: 'Upload receipt' }).click();
  await fits();
  await page.keyboard.press('Escape');
  await row(page, 'E2E receipt lost').getByText('E2E receipt lost').click();
  await expect(field(page).getByRole('link', { name: 'Open' })).toBeVisible();
  await fits();
});
