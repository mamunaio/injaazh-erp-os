import { expect, test } from '@playwright/test';
import { STORAGE } from './fixtures';

/** The search in the database is over made-up websites (findLeadsSeed.ts); no real site is opened here. */
test.describe('Find leads', () => {
  test.describe.configure({ mode: 'serial' });

  test.describe('as the owner', () => {
    test.use({ storageState: STORAGE.owner });

    test('shows what was read and where, and adds a lead to Prospects once', async ({ page }) => {
      await page.goto('/lead-gen/find-leads');
      const lead = page.getByRole('article', { name: 'Oakline Painting' });
      await expect(lead.getByText('info@mysite.com', { exact: false }).first()).toBeVisible();
      await expect(lead.getByText('“Meet the owner Rosa Delgado”')).toBeVisible();
      await expect(lead.getByLabel('Who you write to')).toHaveValue('Rosa Delgado');
      await lead.getByRole('button', { name: 'Add to Prospects' }).click();
      await expect(page.getByText('Added Oakline Painting to Prospects')).toBeVisible();
      // The next one opens, and the one added says so.
      await expect(page.getByRole('article', { name: 'Pinecrest Walls' })).toBeVisible();
      await page.getByRole('button', { name: /Oakline Painting/ }).click();
      await expect(page.getByText('In Prospects.', { exact: false })).toBeVisible();
      await page.getByRole('link', { name: 'Open it' }).click();
      await expect(page).toHaveURL(/\/lead-gen\/prospects/);
      const saved = (await (await page.request.get('/api/lead-gen/prospects')).json()).find((p: { company: string }) => p.company === 'Oakline Painting');
      expect(saved).toMatchObject({ contactName: 'Rosa Delgado', businessEmail: 'rosa@oakline-painting.example', status: 'New', emailVerified: 'Pending' });
      expect(saved.gap).toContain('info@mysite.com');
    });

    test('keeps a doubtful finding out of the mail until it is taken over', async ({ page }) => {
      await page.goto('/lead-gen/find-leads');
      await page.getByRole('button', { name: /Almost ready/ }).click();
      await page.getByRole('button', { name: /Bright Porch Painting/ }).click();
      const lead = page.getByRole('article', { name: 'Bright Porch Painting' });
      await expect(lead.getByText('Perhaps a problem')).toBeVisible();
      await expect(lead.getByLabel(/What you noticed/)).toHaveValue('');
      await expect(lead.getByLabel('Who you write to')).toHaveValue('');
      await lead.getByRole('button', { name: /^Use “On the home page, the phone shows/ }).click();
      await expect(lead.getByLabel(/What you noticed/)).toHaveValue(/dials \(919\) 555-0199/);
      await lead.getByRole('button', { name: 'Not for us' }).click();
      await page.reload();
      await page.getByRole('button', { name: /Almost ready/ }).click();
      await expect(page.getByRole('button', { name: /Bright Porch Painting Not for us/ })).toBeVisible();
    });

    test('picks a town from the list', async ({ page }) => {
      await page.goto('/lead-gen/find-leads');
      const town = page.getByRole('combobox', { name: 'Town in the United States' });
      await town.fill('durham');
      await page.getByRole('option', { name: 'Durham, NC' }).click();
      await expect(town).toHaveValue('Durham, NC');
      await town.fill('nowhere at all');
      await expect(page.getByText('No town in the United States fits.', { exact: false })).toBeVisible();
    });
  });

  test.describe('as a viewer', () => {
    test.use({ storageState: STORAGE.viewer });

    test('can read but not search, add or delete', async ({ page }) => {
      await page.goto('/lead-gen/find-leads');
      await expect(page.getByRole('article', { name: 'Pinecrest Walls' }).or(page.getByRole('article', { name: 'Oakline Painting' }))).toBeVisible();
      await expect(page.getByRole('button', { name: 'Find leads', exact: true })).toBeDisabled();
      await expect(page.getByRole('button', { name: 'Add to Prospects' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Delete this search' })).toHaveCount(0);
      const res = await page.request.post('/api/lead-gen/find-leads', { data: { city: 'Raleigh', state: 'NC', trade: 'painting', miles: 5 } });
      expect(res.status()).toBe(403);
    });
  });
});
