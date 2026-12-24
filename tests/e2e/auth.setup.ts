import { test as setup, expect } from '@playwright/test';
import { E2E_USERS, STORAGE, assertLocalDatabase, readSeededPasswords } from './fixtures';

// Guard: the app under test must be talking to the throwaway database.
if (!process.env.E2E_BASE_URL) assertLocalDatabase(process.env.MONGODB_URI);

for (const role of ['editor', 'owner', 'viewer'] as const) {
  setup(`sign in as ${role}`, async ({ page }) => {
    const user = E2E_USERS[role];
    const password = readSeededPasswords()[role];
    await page.goto('/login');
    await page.getByPlaceholder('name@company.com').fill(user.email);
    await page.locator('input[name="password"]').fill(password);
    await page.getByRole('button', { name: /Sign In to Workspace/i }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });
    await page.context().storageState({ path: STORAGE[role] });
  });
}
