import { test } from '@playwright/test';
import { STORAGE } from '../fixtures';
const slow = (ms: number) => fetch(`http://127.0.0.1:27099/${ms}`);
test('fetching ahead', async ({ browser }) => {
  const context = await browser.newContext({ storageState: STORAGE.owner, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await slow(0); await page.goto('/settings'); await page.waitForTimeout(1500);
  page.on('requestfinished', async (r) => {
    const h = r.headers(); if (!h['rsc']) return;
    const t = r.timing(); const s = await r.sizes().catch(() => null);
    console.log('AHEAD', h['next-router-prefetch'] || '-', h['next-router-segment-prefetch'] || '-', new URL(r.url()).pathname, `${Math.round(t.responseEnd)}ms`, `${s?.responseBodySize}b`);
  });
  await slow(700);
  await page.getByRole('button', { name: 'Work', exact: true }).click();
  await page.waitForTimeout(3000);
  for (const name of ['Projects', 'Timesheets']) {
    const wait = page.evaluate(() => new Promise<number>((done) => { const t: { at?: number } = {}; addEventListener('click', () => { t.at = performance.now(); }, { capture: true, once: true }); const look = () => (t.at && document.querySelector('[data-skeleton]') ? done(performance.now() - t.at) : requestAnimationFrame(look)); look(); }));
    if (name === 'Timesheets') await page.getByRole('button', { name: 'Work', exact: true }).click({ force: true }).catch(() => {});
    await page.getByRole('link', { name, exact: true }).first().click();
    console.log('AHEAD skeleton after', name, Math.round(await wait), 'ms');
    await page.waitForTimeout(6000);
  }
  await slow(0);
});
