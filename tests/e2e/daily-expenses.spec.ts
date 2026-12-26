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

test('an archived expense can be added, edited, moved by its date and deleted', async ({ page }) => {
  const name = `E2E archive ${Date.now()}`;
  await page.goto('/daily-expenses/archive');
  await page.getByRole('button', { name: 'Add expense' }).click();
  await expect(page.getByRole('heading', { name: 'Record Expense' })).toBeVisible();
  await page.getByPlaceholder('0.00').fill('500');
  await page.getByPlaceholder('e.g. Client Dinner').fill(name);
  await page.getByRole('button', { name: /^Date:/ }).click();
  const calendar = page.getByRole('dialog', { name: 'Date' });
  await calendar.getByLabel('Previous month').click();
  await calendar.getByLabel('Previous month').click();
  await calendar.locator('.day').first().click();
  await page.getByRole('button', { name: 'Save Expense' }).click();
  await expect(row(page, name)).toContainText('৫০০');

  await row(page, name).getByTitle('Edit this archived record').click();
  await expect(page.getByRole('heading', { name: 'Expense Details' })).toBeVisible();
  await expect(page.getByPlaceholder('e.g. Client Dinner')).toHaveValue(name);
  await page.getByPlaceholder('0.00').fill('750');
  await page.getByRole('button', { name: 'Save Expense' }).click();
  await expect(page.getByRole('heading', { name: 'Expense Details' })).toHaveCount(0);
  await expect(row(page, name)).toContainText('৭৫০');
  // Saved, not only shown.
  await page.reload();
  await expect(row(page, name)).toContainText('৭৫০');

  // With today's date it belongs to the last 7 days.
  await row(page, name).getByTitle('Edit this archived record').click();
  await page.getByRole('button', { name: /^Date:/ }).click();
  await calendar.getByRole('button', { name: 'Today' }).click();
  await page.getByRole('button', { name: 'Save Expense' }).click();
  await expect(page.getByText('Moved out of the Archive, now under 7 days')).toBeVisible();
  await expect(row(page, name)).toHaveCount(0);
  await tab(page, /^7 days/).click();
  await expect(row(page, name)).toBeVisible();
  await page.reload();
  await row(page, name).hover();
  await row(page, name).getByRole('button').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(row(page, name)).toHaveCount(0);
});

test('the first press on a tab works after opening the archive directly', async ({ page }) => {
  for (const [name, shows] of [[/^30 days/, 'Average of the last 30 days'], [/^7 days/, 'Average of the last 7 days'], [/^Loans/, 'Net Balance']] as const) {
    await page.goto('/daily-expenses/archive');
    await expect(page.getByRole('heading', { name: 'Older expenses' })).toBeVisible();
    await tab(page, name).click();
    await expect(page.getByText(shows)).toBeVisible();
    await expect(tab(page, name)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('heading', { name: 'Older expenses' })).toHaveCount(0);
  }
});

test('every button of a loan opens its window', async ({ page }) => {
  const person = `E2E person ${Date.now()}`;
  await page.goto('/daily-expenses?tab=loans');
  await page.getByRole('button', { name: 'Add Debt / Loan' }).click();
  await expect(page.getByRole('heading', { name: 'Add Debt / Loan Record' })).toBeVisible();
  const form = page.locator('#loan-form');
  await form.locator('input[type="text"]').first().fill(person);
  await form.locator('input[type="number"]').first().fill('1000');
  await page.locator('button[form="loan-form"]').click();
  await expect(row(page, person)).toBeVisible();

  const close = async (title: string | RegExp) => {
    const heading = page.getByRole('heading', { name: title });
    await expect(heading).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(heading).toHaveCount(0);
  };
  await row(page, person).getByTitle('Edit Record').click();
  await close('Edit Debt / Loan Record');
  await row(page, person).getByRole('button', { name: 'Collect' }).click();
  await close('Record Collected Amount');
  await row(page, person).getByTitle('View Installment History').click();
  await close('Installment Payment Logs');
  await row(page, person).getByTitle('Delete Record').click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(row(page, person)).toHaveCount(0);
});
