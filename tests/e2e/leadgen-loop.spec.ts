import { test } from '@playwright/test';
import { E2E_USERS, STORAGE, readSeededPasswords } from './fixtures';
test.setTimeout(400_000);
test('loop', async ({ browser }) => {
  let bad = 0;
  for (let i = 0; i < 40; i++) {
    const fresh = i % 4 === 3;
    const ctx = await browser.newContext(fresh ? {} : { storageState: STORAGE.viewer });
    const page = await ctx.newPage();
    const log: string[] = [];
    page.on('console', (m) => m.type() !== 'log' && log.push(`console ${m.type()} ${m.text().slice(0, 500)}`));
    page.on('pageerror', (e) => log.push('pageerror ' + String(e.stack).slice(0, 1200)));
    page.on('requestfailed', (r) => log.push(`failed ${r.url().slice(0, 140)} ${r.failure()?.errorText}`));
    page.on('response', async (r) => { if (r.url().includes('/api/') || r.status() >= 400) log.push(`${r.status()} ${r.url().slice(0, 140)} ${r.status() >= 400 ? (await r.text().catch(() => '')).slice(0, 200) : ''}`); });
    if (fresh) {
      await page.goto('http://localhost:3100/login');
      await page.getByPlaceholder('name@company.com').fill(E2E_USERS.viewer.email);
      await page.locator('input[name="password"]').fill(readSeededPasswords().viewer);
      await page.getByRole('button', { name: /Sign In to Workspace/i }).click();
      await page.waitForURL(/\/dashboard/, { timeout: 30_000 }).catch(() => log.push('no login'));
    }
    await page.goto('http://localhost:3100/lead-gen/dashboard');
    const ok = await page.getByRole('heading', { name: 'Action Center' }).waitFor({ timeout: 6000 }).then(() => true, () => false);
    if (!ok) {
      bad++;
      const html = await page.content();
      console.log('DBG BAD', i, page.url(), JSON.stringify(log).slice(0, 3500));
      console.log('DBG BODY', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 700), '| ariaHidden', (html.match(/aria-hidden="true"/g) || []).length, 'len', html.length);
    }
    await ctx.close();
  }
  console.log('DBG loop bad', bad, 'of 40');
});
