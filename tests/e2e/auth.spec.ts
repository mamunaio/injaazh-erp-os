import { test, expect } from '@playwright/test';
import { E2E_USERS } from './fixtures';

test.describe('Authentication & access', () => {
  test('public registration is closed', async ({ page }) => {
    await page.goto('/register');
    await expect(page).toHaveURL(/\/login/);
  });

  test('protected pages redirect anonymous visitors to login', async ({ page }) => {
    await page.goto('/lead-gen/dashboard');
    await expect(page).toHaveURL(/\/login\?redirect=%2Flead-gen%2Fdashboard/);
  });

  test('wrong password is rejected', async ({ page }) => {
    await page.goto('/login');
    await page.getByPlaceholder('name@company.com').fill(E2E_USERS.viewer.email);
    await page.locator('input[name="password"]').fill(`wrong-${Date.now()}`);
    await page.getByRole('button', { name: /Sign In to Workspace/i }).click();
    await expect(page.getByText('Invalid credentials')).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
  });

  test('security headers are sent', async ({ request }) => {
    const res = await request.get('/login');
    expect(res.status()).toBe(200);
    const h = res.headers();
    expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['strict-transport-security']).toContain('max-age=');
    expect(h['x-powered-by']).toBeUndefined();
  });
});
