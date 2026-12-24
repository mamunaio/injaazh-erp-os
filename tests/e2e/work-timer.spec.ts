import mongoose from 'mongoose';
import { test, expect, type Page } from '@playwright/test';
import { E2E_PROJECT, STORAGE, assertLocalDatabase } from './fixtures';

/**
 * The server keeps the time, so the tests cannot wait for it. They move the start of the running
 * timer back in the throwaway database instead.
 */
test.skip(!!process.env.E2E_BASE_URL, 'Needs direct access to the throwaway database.');
test.describe.configure({ mode: 'serial' });

const timers = () => mongoose.connection.db!.collection('worktimers');
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

test.beforeAll(async () => {
  assertLocalDatabase(process.env.MONGODB_URI);
  await mongoose.connect(process.env.MONGODB_URI!);
  await timers().deleteMany({});
  await mongoose.connection.db!.collection('timelogs').deleteMany({});
});
test.afterAll(() => mongoose.disconnect());
// Like a phone, which cannot share its screen. Screenshots have their own tests in screenshots.spec.ts.
test.beforeEach(({ page }) => page.addInitScript(() => delete (MediaDevices.prototype as any).getDisplayMedia));

async function start(page: Page, task: string) {
  await page.getByRole('button', { name: 'Start work timer' }).click();
  await page.getByLabel('Project', { exact: true }).selectOption(E2E_PROJECT);
  await page.getByLabel('Task', { exact: true }).fill(task);
  await page.getByRole('button', { name: 'Start timer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Timer details' })).toContainText(task);
}

test.describe('Work timer (member)', () => {
  test.use({ storageState: STORAGE.editor });

  test('one timer on every page, saved once with project and task', async ({ page }) => {
    await page.goto('/tasks');
    await start(page, 'Header design');
    await timers().updateOne({}, { $set: { 'segments.0.start': ago(75), lastSeenAt: new Date() } });

    await page.goto('/projects');
    await expect(page.getByRole('button', { name: 'Timer details' })).toContainText('01:15:');
    await page.goto('/timesheets');
    await expect(page.getByLabel('Time in this session')).toContainText('01:15:');
    await expect(page.getByRole('button', { name: 'Timer details' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await expect(page.getByText('Timer paused')).toBeVisible();
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await page.getByRole('button', { name: 'Stop and save' }).click();

    // Past midnight the session becomes two rows, so check the total instead of one row.
    await expect(page.getByRole('cell', { name: 'Header design' }).first()).toBeVisible();
    await expect(page.getByRole('main').getByText('This week').locator('..')).toContainText('1h 15m');
    await page.reload();
    await expect(page.getByRole('cell', { name: 'Header design' }).first()).toBeVisible();
    await expect(page.getByRole('main').getByText('This week').locator('..')).toContainText('1h 15m');
    expect(await timers().countDocuments()).toBe(0);
  });

  test('time with the ERP closed is asked about and can be taken out', async ({ page }) => {
    await page.goto('/tasks');
    await start(page, 'Research');
    await timers().updateOne({}, { $set: { 'segments.0.start': ago(60), lastSeenAt: ago(40) } });
    await page.reload();

    const question = page.getByRole('alertdialog', { name: 'Time away' });
    await expect(question).toContainText('For 40m the ERP was closed');
    await expect(page.getByRole('button', { name: 'Timer details' })).toContainText('00:20:');
    await page.getByRole('button', { name: 'Stop work timer' }).click();
    await expect(page.getByText('One question first, then stop.')).toBeVisible();
    await question.getByRole('button', { name: 'Take it out and stop the timer' }).click();
    await expect(page.getByText('20m saved to Timesheets')).toBeVisible();
    await expect(question).toHaveCount(0);
  });

  test('a project card opens the timer with that project', async ({ page }) => {
    await page.goto('/projects');
    await page.getByRole('button', { name: /^(Start )?Timer$/ }).first().click();
    await expect(page.getByLabel('Project', { exact: true })).toHaveValue(E2E_PROJECT);
    await page.getByLabel('Task', { exact: true }).fill('Footer');
    await page.getByRole('button', { name: 'Start timer', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Timer details' })).toContainText('Footer');
  });

  test('the team page is closed for a member', async ({ page }) => {
    await page.goto('/timesheets/team');
    await expect(page).toHaveURL(/\/timesheets$/);
    await expect(page.getByRole('link', { name: 'Team time' })).toHaveCount(0);
    expect((await page.request.get('/api/work-timer/team')).status()).toBe(403);
  });
});

test.describe('Team time (owner)', () => {
  test.use({ storageState: STORAGE.owner });

  test('shows who works on what and the hours of the week', async ({ page }) => {
    await page.goto('/timesheets/team');
    const row = page.getByRole('row').filter({ hasText: 'E2E Editor' });
    await expect(row).toContainText('Footer');
    await expect(row).toContainText('1h 35m');
    await expect(page.getByText('1 of 2')).toBeVisible();
    await page.getByRole('button', { name: 'Entries of E2E Editor' }).click();
    await expect(page.getByText('running now')).toBeVisible();
    await expect(page.getByText('Research').first()).toBeVisible();
    await expect(page.getByText('E2E Viewer')).toHaveCount(0);
    await page.getByRole('button', { name: 'Week before' }).click();
    await expect(page.getByText('No time in this week yet.').first()).toBeVisible();
  });
});
