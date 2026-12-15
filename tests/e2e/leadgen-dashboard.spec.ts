import { test, expect } from '@playwright/test';
import { STORAGE } from './fixtures';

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

test.describe('Lead Gen dashboard (viewer)', () => {
  test.use({ storageState: STORAGE.viewer });

  test('is read-only', async ({ page }) => {
    await page.goto('/lead-gen/dashboard');
    await expect(page.getByRole('heading', { name: 'Action Center' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Log today’s stats/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Log team hours/ })).toBeDisabled();
  });
});
