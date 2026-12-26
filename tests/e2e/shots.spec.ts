import { mkdirSync, writeFileSync } from 'fs';
import { test, expect, type Page } from '@playwright/test';
import { STORAGE } from './fixtures';
test.use({ storageState: STORAGE.owner });
const out = 'shots';
mkdirSync(out, { recursive: true });
const report: any = { errors: [], widths: {} };
const theme = (page: Page, t: string) => page.addInitScript((v) => localStorage.setItem('theme', v), t);
const go = async (page: Page, path: string, w: number, h: number) => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(path);
  await expect(page.getByRole('heading', { level: 1, name: 'Expenses' })).toBeVisible();
  await page.waitForTimeout(2500);
};
test('pictures', async ({ browser }) => {
  test.setTimeout(240_000);
  for (const t of ['light', 'dark']) {
    const c = await browser.newContext({ storageState: STORAGE.owner, timezoneId: 'Asia/Dhaka', deviceScaleFactor: 1 });
    const page = await c.newPage();
    page.on('console', (m) => m.type() === 'error' && report.errors.push(m.text().slice(0, 300)));
    page.on('pageerror', (e) => report.errors.push('PAGE ' + e.message.slice(0, 300)));
    await theme(page, t);
    await go(page, '/daily-expenses?days=30', 1440, 1000);
    await page.screenshot({ path: `${out}/computer-30-${t}.png` });
    const p = await browser.newContext({ storageState: STORAGE.owner, timezoneId: 'Asia/Dhaka', deviceScaleFactor: 2, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
    const phone = await p.newPage();
    await theme(phone, t);
    await go(phone, '/daily-expenses?days=30', 390, 844);
    await phone.screenshot({ path: `${out}/phone-30-${t}.png` });
    const days = phone.getByLabel('Days', { exact: true });
    await days.scrollIntoViewIfNeeded();
    await phone.evaluate(() => { const y = document.querySelector('select[aria-label="Days"]')!.getBoundingClientRect().top; const s = document.scrollingElement!; s.scrollBy(0, y - 300); });
    await phone.waitForTimeout(500);
    await days.click();
    await phone.waitForTimeout(700);
    await phone.screenshot({ path: `${out}/phone-days-${t}.png` });
    if (t === 'light') {
      await phone.keyboard.press('Escape');
      await go(phone, '/daily-expenses', 390, 844);
      await phone.screenshot({ path: `${out}/phone-7-${t}.png` });
      await go(phone, '/daily-expenses/archive', 390, 844);
      await phone.screenshot({ path: `${out}/phone-archive-${t}.png` });
      for (const w of [320, 360, 390, 768, 1024, 1440]) {
        await go(page, '/daily-expenses?days=30', w, 900);
        report.widths[w] = await page.evaluate(() => {
          const g = document.querySelector('[role=group][aria-label=Expenses]') as HTMLElement;
          return { page: document.documentElement.scrollWidth, tabs: [g.scrollWidth, g.clientWidth], ticks: [...document.querySelectorAll('.recharts-xAxis .recharts-cartesian-axis-tick-value')].map((e) => e.textContent), figures: [...document.querySelectorAll('dl > *')].map((e) => (e as HTMLElement).innerText.replace(/\n/g, ' | ')) };
        });
      }
      await page.getByLabel('Days', { exact: true }).selectOption('today');
      await page.waitForTimeout(1500);
      report.today = await page.evaluate(() => [...document.querySelectorAll('dl > *')].map((e) => (e as HTMLElement).innerText.replace(/\n/g, ' | ')));
      await page.screenshot({ path: `${out}/computer-today.png` });
      await go(page, '/daily-expenses?days=30', 1440, 1000);
      await page.screenshot({ path: `${out}/computer-30-full.png`, fullPage: true });
      await go(page, '/daily-expenses/archive', 1440, 1000);
      await page.getByTitle('Edit this archived record').first().click();
      await page.waitForTimeout(800);
      report.archiveEditOpensForm = await page.getByText('Expense Details').isVisible();
    }
  }
  writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
});
