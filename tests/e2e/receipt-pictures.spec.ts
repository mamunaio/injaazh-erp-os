import { test, expect, type Page } from '@playwright/test';
import mongoose from 'mongoose';
import { STORAGE } from './fixtures';

const day = 86_400_000;
const LIST = [
  ['Tea and snacks for the team', 320, 'Food & Dining', 'Cash', 0],
  ['Printer paper', 550, 'Office Supplies', 'Cash', 1],
  ['Office internet', 1200, 'Utilities', 'Mobile Banking', 3],
  ['Rickshaw to the bank', 60, 'Transportation', 'Cash', 4],
  ['Desk lamp', 890, 'Office Supplies', 'Cash', 12],
  ['Phone recharge', 299, 'Utilities', 'Mobile Banking', 21],
] as const;
test.use({ storageState: STORAGE.owner, channel: 'chromium' });
test.describe.configure({ mode: 'serial' });
let html = '';
test.beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI!);
  const c = mongoose.connection.db!.collection('dailyexpenses');
  await c.deleteMany({});
  await c.insertMany(LIST.map(([description, amount, category, paymentMethod, ago]) => ({ description, amount, category, paymentMethod, date: new Date(Date.now() - ago * day) })));
});
test.afterAll(() => mongoose.disconnect());
html = `<body style="margin:0;background:#8a6f55;padding:90px 130px;width:940px;box-sizing:border-box"><div style="background:#fdfcf7;padding:60px 50px;font:30px/1.7 monospace;color:#222;transform:rotate(-1.2deg);box-shadow:0 12px 40px #0006">
<div style="text-align:center;font-size:44px;font-weight:bold">SAMPLE TEA HOUSE</div><div style="text-align:center">Made-up receipt no. 0042</div><hr>
<div>Milk tea x 8 <span style="float:right">160.00</span></div><div>Samosa x 10 <span style="float:right">100.00</span></div><div>Biscuits <span style="float:right">60.00</span></div><hr>
<div style="font-size:38px;font-weight:bold">TOTAL <span style="float:right">320.00</span></div><div style="text-align:center;margin-top:50px">Thank you, come again</div></div></body>`;

const row = (page: Page, t: string) => page.getByRole('row').filter({ hasText: t });
const field = (page: Page) => page.getByRole('group', { name: 'Receipt' });
const theme = (page: Page, t: string) => page.addInitScript((v) => localStorage.setItem('theme', v), t);
const shot = (page: Page, name: string) => page.waitForTimeout(900).then(() => page.screenshot({ path: `shots/${name}.png` }));

async function files(page: Page) {
  const p = await page.context().newPage();
  await p.setViewportSize({ width: 940, height: 1000 });
  await p.setContent(html);
  const photo = await p.screenshot({ fullPage: true, type: 'png', scale: 'device' });
  const pdf = await p.pdf({ width: '940px', height: '1100px', printBackground: true }).catch(() => null);
  await p.close();
  return { photo: { name: 'IMG_2041.jpg', mimeType: 'image/png', buffer: photo }, pdf: pdf && { name: 'internet-bill.pdf', mimeType: 'application/pdf', buffer: pdf } };
}

test('computer', async ({ page }) => {
  await theme(page, 'light');
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/daily-expenses');
  const f = await files(page);
  await page.getByRole('button', { name: 'Upload receipt' }).click();
  await shot(page, '01-computer-upload');
  const d = page.getByRole('dialog', { name: 'Upload receipt' });
  await d.getByLabel('Receipt file').setInputFiles(f.photo);
  await shot(page, '02-computer-which-expense');
  await d.getByRole('listitem').filter({ hasText: 'Tea and snacks' }).getByRole('button').click();
  await shot(page, '03-computer-form');
  await page.getByRole('button', { name: 'Save Expense' }).click();
  await expect(page.getByText('Expense and receipt saved')).toBeVisible();
  if (f.pdf) {
    await row(page, 'Office internet').getByText('Office internet').click();
    await field(page).getByLabel('Receipt file').setInputFiles(f.pdf);
    await page.getByRole('button', { name: 'Save Expense' }).click();
    await expect(page.getByRole('button', { name: 'Save Expense' })).toHaveCount(0);
    const got = page.context().waitForEvent('page');
    await row(page, 'Office internet').getByRole('link', { name: /^Open the receipt/ }).click();
    const tab = await got;
    tab.on('console', (m) => errors.push('pdf tab: ' + m.text()));
    await tab.waitForTimeout(4000);
    await tab.screenshot({ path: 'shots/04-computer-pdf-tab.png' });
    console.log('PDF TAB', tab.url(), await tab.evaluate(() => document.contentType + ' ' + document.body?.innerHTML.slice(0, 300)).catch(String));
    await tab.close();
  }
  await page.waitForTimeout(5000);
  await row(page, 'Office internet').scrollIntoViewIfNeeded();
  await shot(page, '05-computer-list');
  await row(page, 'Tea and snacks').getByRole('button', { name: /^Open the receipt/ }).click();
  await shot(page, '06-computer-open');
  await page.getByRole('button', { name: 'Make it bigger' }).click();
  await shot(page, '07-computer-big');
  console.log('CONSOLE', JSON.stringify(errors, null, 1));
});

test('computer dark', async ({ page }) => {
  await theme(page, 'dark');
  await page.goto('/daily-expenses');
  await row(page, 'Office internet').scrollIntoViewIfNeeded();
  await shot(page, '10-dark-list');
  await row(page, 'Tea and snacks').getByRole('button', { name: /^Open the receipt/ }).click();
  await shot(page, '11-dark-open');
  await page.getByRole('button', { name: 'Replace or remove' }).click();
  await shot(page, '12-dark-form');
});

for (const mode of ['light', 'dark'])
  test.describe(`phone ${mode}`, () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    test(`phone ${mode}`, async ({ page }) => {
      const s = (n: string) => shot(page, `phone-${mode}-${n}`);
      await theme(page, mode);
      await page.goto('/daily-expenses?days=30');
      const f = await files(page);
      await page.getByRole('button', { name: 'Add expense' }).click();
      await page.getByPlaceholder('0.00').fill('890');
      await page.getByPlaceholder('e.g. Client Dinner').fill('Lunch with the team');
      await field(page).scrollIntoViewIfNeeded();
      await s('1-form');
      await field(page).getByLabel('Receipt file').setInputFiles({ name: 'big.pdf', mimeType: 'application/pdf', buffer: Buffer.concat([Buffer.from('%PDF-1.4'), Buffer.alloc(8e6)]) });
      await page.getByRole('button', { name: 'Save Expense' }).scrollIntoViewIfNeeded();
      await s('2-too-big');
      await field(page).getByLabel('Receipt file').setInputFiles(f.photo);
      await s('3-chosen');
      await page.route('**/api/expenses/*/receipt', (r) => r.abort());
      await page.getByRole('button', { name: 'Save Expense' }).click();
      await expect(page.getByRole('alert').filter({ hasText: 'The expense is saved' })).toBeVisible();
      await page.getByRole('button', { name: 'Save Expense' }).scrollIntoViewIfNeeded();
      await s('4-failed');
      await page.unroute('**/api/expenses/*/receipt');
      await page.getByRole('button', { name: 'Save Expense' }).click();
      await expect(page.getByRole('button', { name: 'Save Expense' })).toHaveCount(0);
      await page.waitForTimeout(5000);
      await row(page, 'Printer paper').scrollIntoViewIfNeeded();
      await s('5-list');
      await row(page, 'Tea and snacks').getByRole('button', { name: /^Open the receipt/ }).click();
      await s('6-open');
      await page.getByRole('button', { name: 'Close' }).last().click();
      await page.getByRole('button', { name: 'Upload receipt' }).click();
      await page.getByRole('dialog').getByLabel('Receipt file').setInputFiles(f.photo);
      await s('7-which');
      await page.goto('/daily-expenses/archive');
      await row(page, 'Desk lamp').getByText('Desk lamp').scrollIntoViewIfNeeded();
      await s('8-archive');
    });
  });
