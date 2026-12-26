import { test, expect, type Page } from '@playwright/test';
import { E2E_EXPENSES, STORAGE } from './fixtures';

test.use({ storageState: STORAGE.owner });

const [recent, thisMonth, old] = E2E_EXPENSES.map((e) => e.description);
const row = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text });
const tab = (page: Page, name: RegExp) => page.getByRole('group', { name: 'Expenses' }).getByRole('button', { name });

test('the 30-day view shows what the 7-day view leaves out, and the archive still has it', async ({ page }) => {
  await page.goto('/daily-expenses');
  await expect(row(page, recent)).toBeVisible();
  await expect(row(page, thisMonth)).toHaveCount(0);

  await tab(page, /^30 days/).click();
  await expect(page).toHaveURL(/\?days=30$/);
  await expect(page.getByText('Average of the last 30 days')).toBeVisible();
  await expect(row(page, recent)).toBeVisible();
  await expect(row(page, thisMonth)).toBeVisible();
  await expect(row(page, old)).toHaveCount(0);

  // Still there after a refresh.
  await page.reload();
  await expect(row(page, thisMonth)).toBeVisible();

  await tab(page, /^Archive/).click();
  await expect(row(page, thisMonth)).toBeVisible();
  await expect(row(page, old)).toBeVisible();
  await expect(row(page, recent)).toHaveCount(0);
});

test('the dropdown above the list changes the period too', async ({ page }) => {
  await page.goto('/daily-expenses');
  const days = page.getByLabel('Days', { exact: true });
  await days.selectOption({ label: 'Last 30 days' });
  await expect(tab(page, /^30 days/)).toHaveAttribute('aria-pressed', 'true');
  await expect(row(page, thisMonth)).toBeVisible();

  await days.selectOption({ label: 'Today' });
  await expect(row(page, recent)).toBeVisible();
  await expect(row(page, thisMonth)).toHaveCount(0);
});

test('nothing sticks out of the screen on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/daily-expenses?days=30');
  await expect(row(page, thisMonth)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
