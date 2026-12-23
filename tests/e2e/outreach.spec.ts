import { test, expect } from '@playwright/test';
import { E2E_PROSPECT, STORAGE } from './fixtures';

test.describe('Outreach Hub (editor)', () => {
  test.use({ storageState: STORAGE.editor });

  test('Quick Send opens and needs an active sender', async ({ page }) => {
    await page.goto('/outreach');
    await page.getByRole('button', { name: 'Quick Send' }).click();
    await expect(page.getByRole('heading', { name: 'Send one email now' })).toBeVisible();
    await expect(page.getByText(/No active sender/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send now' })).toBeDisabled();
  });

  test('suppressed addresses are listed and blocked in Quick Send', async ({ page }) => {
    await page.goto('/outreach');
    await page.getByRole('button', { name: /^Do not contact/ }).click();

    await page.getByPlaceholder(/someone@company.com/).fill(E2E_PROSPECT.businessEmail);
    await page.getByPlaceholder(/Note \(optional\)/).fill('E2E check');
    await page.getByRole('button', { name: 'Suppress', exact: true }).click();
    await expect(page.getByRole('cell', { name: E2E_PROSPECT.businessEmail })).toBeVisible();

    await page.getByRole('button', { name: 'Quick Send' }).click();
    await page.getByPlaceholder(/search prospects\/clients/).fill('e2e arctic');
    await page.getByRole('button', { name: new RegExp(E2E_PROSPECT.company) }).click();
    await expect(page.getByText(/on the suppression list and cannot be emailed/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send now' })).toBeDisabled();
  });
});
