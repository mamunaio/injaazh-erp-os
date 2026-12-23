import { test, expect } from '@playwright/test';
import { E2E_LEADS, STORAGE } from './fixtures';

test.describe('Lead Gen dashboard (editor)', () => {
  test.use({ storageState: STORAGE.editor });

  test('renders the main panels and switches period', async ({ page }) => {
    await page.goto('/lead-gen/dashboard');
    await expect(page.getByRole('heading', { name: 'Action Center' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'MRR Goals & Forecast' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Outreach activity' })).toBeVisible();

    const sevenDays = page.getByRole('button', { name: '7 days', exact: true });
    await sevenDays.click();
    await expect(sevenDays).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(/compared with previous 7 days/)).toBeVisible();
  });

  test('Daily SOP checklist is saved across reloads', async ({ page }) => {
    await page.goto('/lead-gen/dashboard');
    const step = page.getByRole('button', { name: /^Log team hours/ });
    await expect(step).toHaveAttribute('aria-pressed', 'false');

    const saved = page.waitForResponse((r) => r.url().includes('/api/lead-gen/sop') && r.request().method() === 'PUT');
    await step.click();
    expect((await saved).status()).toBe(200);
    await expect(step).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await expect(page.getByRole('button', { name: /^Log team hours/ })).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('Lead Gen daily work (editor)', () => {
  test.use({ storageState: STORAGE.editor, permissions: ['clipboard-read', 'clipboard-write'] });
  const [first, second] = E2E_LEADS;

  test('from an accepted invitation to a sent message, counted along the way', async ({ page }) => {
    await page.goto('/lead-gen/dashboard');
    const numbers = page.locator('section', { has: page.getByRole('heading', { name: 'LinkedIn outreach' }) });
    const count = (label: string) => numbers.getByRole('listitem').filter({ has: page.getByText(label, { exact: true }) }).locator('p').nth(1);
    await expect(count('Invited')).toHaveText('3');
    await expect(count('Accepted')).toHaveText('0');

    // Every lead without a date gets one in a single press, and it can be taken back.
    const undated = page.getByRole('heading', { name: 'No follow-up date' });
    await expect(undated).toBeVisible();
    await page.getByRole('button', { name: /^Set all \d+ dates$/ }).click();
    await expect(undated).toHaveCount(0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(undated).toBeVisible();

    const write = page.locator('section', { has: page.getByRole('heading', { name: 'Write to today' }) });
    await write.getByRole('combobox').selectOption({ label: `${first.contactName}, ${first.company}` });
    await expect(count('Accepted')).toHaveText('1');
    const card = write.getByRole('listitem').filter({ hasText: first.contactName });
    await card.getByRole('button', { name: 'Copy message' }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(first.followUpMessage);
    await card.getByRole('button', { name: 'I sent it' }).click();
    await expect(card).toHaveCount(0);
    await expect(count('Messaged')).toHaveText('1');

    // Saved, and in the Daily Log without anyone typing it in.
    await page.reload();
    await expect(count('Messaged')).toHaveText('1');
    await page.goto('/lead-gen/daily-outreach');
    await expect(page.getByText('1 accepted, 1 message', { exact: true })).toBeVisible();
    await expect(page.getByText('3 invites', { exact: true })).toBeVisible();
  });

  test('undo takes a wrong acceptance out of the numbers', async ({ page }) => {
    await page.goto('/lead-gen/dashboard');
    const write = page.locator('section', { has: page.getByRole('heading', { name: 'Write to today' }) });
    await write.getByRole('combobox').selectOption({ label: `${second.contactName}, ${second.company}` });
    const card = write.getByRole('listitem').filter({ hasText: second.contactName });
    await expect(card).toBeVisible();
    const saved = page.waitForResponse((r) => r.url().includes(second.id) && r.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Undo' }).click();
    expect((await (await saved).json()).status).toBe('Invite sent');
    await page.reload();
    await expect(write.getByRole('combobox')).toBeVisible();
    await expect(card).toHaveCount(0);
  });
});

test.describe('Lead Gen dashboard (viewer)', () => {
  test.use({ storageState: STORAGE.viewer });

  test('is read-only', async ({ page }) => {
    page.on('console', (m) => console.log('DBG console', m.type(), m.text().slice(0, 400)));
    page.on('pageerror', (e) => console.log('DBG pageerror', String(e.stack).slice(0, 900)));
    page.on('response', async (r) => { if (r.url().includes('/api/')) console.log('DBG', r.status(), r.url().slice(0, 120), r.status() >= 400 ? (await r.text().catch(() => '')).slice(0, 200) : ''); });
    await page.goto('/lead-gen/dashboard');
    await page.waitForTimeout(6000);
    console.log('DBG url', page.url(), 'body', (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 900));
    await expect(page.getByRole('heading', { name: 'Action Center' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Log today’s stats/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Log team hours/ })).toBeDisabled();
    await expect(page.getByRole('button', { name: /^Set (all|the)/ })).toBeDisabled();
    await expect(page.getByText('Someone accepted on LinkedIn?')).toHaveCount(0);
  });
});
