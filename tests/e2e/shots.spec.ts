import { mkdirSync } from 'fs';
import { test, expect } from '@playwright/test';
import { STORAGE } from './fixtures';
test.use({ storageState: STORAGE.owner });
mkdirSync('shots', { recursive: true });
test('pictures', async ({ browser }) => {
  for (const [name, t, w, h] of [['phone', 'light', 360, 740], ['phone-dark', 'dark', 360, 740], ['computer', 'light', 1440, 900]] as const) {
    const c = await browser.newContext({ storageState: STORAGE.owner, timezoneId: 'Asia/Dhaka', deviceScaleFactor: w < 500 ? 2 : 1, isMobile: w < 500, hasTouch: w < 500, viewport: { width: w, height: h } });
    const page = await c.newPage();
    await page.addInitScript((v) => localStorage.setItem('theme', v), t);
    await page.goto('/daily-expenses/archive');
    await page.waitForTimeout(2000);
    const edit = page.getByTitle('Edit this archived record').first();
    await edit.scrollIntoViewIfNeeded();
    await edit.click();
    await expect(page.getByRole('heading', { name: 'Expense Details' })).toBeVisible();
    await page.waitForTimeout(900);
    await page.screenshot({ path: `shots/${name}.png` });
    await c.close();
  }
});
