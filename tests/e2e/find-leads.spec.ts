import mongoose from 'mongoose';
import { expect, test } from '@playwright/test';
import { E2E_MAIL, STORAGE, assertLocalDatabase } from './fixtures';

/** The search in the database is over made-up websites (findLeadsSeed.ts); no real site is opened here. */
test.describe('Find leads', () => {
  test.describe.configure({ mode: 'serial' });

  test.describe('as the owner', () => {
    test.use({ storageState: STORAGE.owner });

    test('stands in the main menu under Lead Gen, on a phone too, and not among its tabs', async ({ page }) => {
      await page.goto('/lead-gen/dashboard');
      await expect(page.getByRole('navigation', { name: 'Lead Gen' }).getByRole('link', { name: 'Find leads' })).toHaveCount(0);
      const sales = page.getByRole('button', { name: 'Sales', exact: true });
      const items = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^(Lead Gen|Find leads|Outreach)$/ });
      await sales.click();
      await expect(items).toHaveText(['Lead Gen', 'Find leads', 'Outreach']);
      await items.nth(1).click();
      await expect(page).toHaveURL(/\/find-leads$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Find leads' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Lead Gen' })).toHaveCount(0);

      await page.setViewportSize({ width: 360, height: 740 });
      await sales.click();
      await expect(items.nth(1)).toHaveAttribute('aria-current', 'page');
      await expect(items.nth(0)).not.toHaveAttribute('aria-current', 'page');
      for (const link of await page.getByRole('navigation', { name: 'Main' }).getByRole('link').all()) {
        if (await link.isVisible()) await expect(link).toBeInViewport({ ratio: 1 });
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });

    test('shows what was read and where, and adds a lead to Prospects once', async ({ page }) => {
      await page.goto('/find-leads');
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

    test('an added lead can be mailed from a campaign, and its answer comes back to Prospects', async ({ page }) => {
      test.skip(!!process.env.E2E_BASE_URL, 'Needs direct access to the throwaway database.');
      assertLocalDatabase(process.env.MONGODB_URI);
      await mongoose.connect(process.env.MONGODB_URI!);
      const table = (name: string) => mongoose.connection.db!.collection(name);
      const account = (await table('outreach_senders').findOne({ email: E2E_MAIL.address }))!;
      const email = 'rosa@oakline-painting.example';
      const lead = () => table('leadgen_prospects').findOne({ businessEmail: email });
      const mails = async (): Promise<{ to: string; raw: string }[]> => (await fetch(`${E2E_MAIL.web}/sent`)).json();
      const job = async () => {
        await table('outreach_senders').updateOne({ _id: account._id }, { $set: { lastImapCheckAt: null } });
        return page.request.post('/api/outreach/cron/send', { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
      };
      try {
        await fetch(`${E2E_MAIL.web}/reset`, { method: 'POST' });
        await table('outreach_senders').updateOne({ _id: account._id }, { $set: { usageMode: 'cold', dailyLimit: 50, minDelaySeconds: 0, lastSentAt: null } });
        await page.goto('/outreach?view=campaigns');
        await page.getByRole('button', { name: 'New campaign' }).click();
        const w = page.getByRole('heading', { name: 'Create New Email Campaign' }).locator('xpath=ancestor::div[contains(@class,"max-w-4xl")]');
        await w.getByPlaceholder(/HVAC Cold Outreach/).fill('E2E found leads');
        await w.getByRole('checkbox', { name: /Oakline Painting/ }).check();
        // The text the wizard starts with has to read well around a finding, which is a whole sentence.
        await w.getByRole('button', { name: '3. Senders & Launch' }).click();
        await expect(w.getByRole('region', { name: 'Before you launch' })).toContainText('1 person gets this campaign.');
        await w.getByRole('button', { name: 'Launch Campaign' }).click();
        await expect(page.getByText(/E2E found leads. started/)).toBeVisible();
        await table('outreach_campaigns').updateOne({ name: 'E2E found leads' }, { $set: { schedule: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startHour: 0, endHour: 23, timezone: 'UTC' } } });

        expect((await job()).ok()).toBe(true);
        const [mail, ...more] = await mails();
        expect([mail.to, more.length]).toEqual([email, 0]);
        const words = mail.raw.replace(/=\r\n/g, '').replace(/=3D/g, '=');
        expect(words).toContain('Hi Rosa,');
        expect(words).toContain('I noticed Oakline Painting in Raleigh and one thing stood out:');
        expect(words).toMatch(/On the home page, the email shows rosa@oakline-painting\.example but the link writes to info@mysite\.com, an address left over from the template\.(?!\.)/);
        expect((await lead())?.status).toBe('Email 1 sent');

        const id = mail.raw.match(/^Message-ID: (.*)$/im)![1].trim();
        const raw = [`From: Rosa Delgado <${email}>`, `To: ${E2E_MAIL.address}`, 'Subject: Re: Quick question', `Date: ${new Date().toUTCString()}`, 'Message-ID: <e2e-found-1@oakline-painting.example>', `In-Reply-To: ${id}`, '', 'Oh no, thank you!'].join('\r\n');
        await fetch(`${E2E_MAIL.web}/inbox`, { method: 'POST', body: JSON.stringify({ raw }) });
        await job();
        expect((await lead())?.status).toBe('Reply received');
      } finally {
        for (const t of ['campaigns', 'recipients', 'events', 'suppressions', 'conversations', 'messages', 'jobs']) await table(`outreach_${t}`).deleteMany({});
        await table('outreach_senders').replaceOne({ _id: account._id }, account);
        await mongoose.disconnect();
      }
    });

    test('keeps a doubtful finding out of the mail until it is taken over', async ({ page }) => {
      await page.goto('/find-leads');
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
      await page.goto('/find-leads');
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
      await page.goto('/find-leads');
      await expect(page.getByRole('article', { name: 'Pinecrest Walls' }).or(page.getByRole('article', { name: 'Oakline Painting' }))).toBeVisible();
      await expect(page.getByRole('button', { name: 'Find leads', exact: true })).toBeDisabled();
      await expect(page.getByRole('button', { name: 'Add to Prospects' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Delete this search' })).toHaveCount(0);
      const res = await page.request.post('/api/lead-gen/find-leads', { data: { city: 'Raleigh', state: 'NC', trade: 'painting', miles: 5 } });
      expect(res.status()).toBe(403);
    });
  });
});
