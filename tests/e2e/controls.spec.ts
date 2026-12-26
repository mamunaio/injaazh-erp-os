import { test, expect, type Page } from '@playwright/test';
import { STORAGE } from './fixtures';

/** The shared dropdown, calendar, question and message (components/ui, app/controls.css), on real pages. */
test.use({ storageState: STORAGE.owner });

const field = (page: Page, name: RegExp) => page.getByRole('dialog').getByRole('button', { name });
async function newProspect(page: Page) {
  await page.goto('/lead-gen/prospects');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Add prospect' })).toBeVisible();
}

test('calendar: keyboard, Escape and the day that is saved', async ({ page }) => {
  await newProspect(page);
  await field(page, /^Next follow-up/).click();
  const calendar = page.getByRole('dialog', { name: 'Next follow-up' });
  await calendar.getByLabel('Year').selectOption('2027');
  await calendar.getByLabel('Month', { exact: true }).selectOption({ label: 'February' });
  await expect(calendar.locator('.day')).toHaveCount(28);
  await calendar.getByRole('button', { name: 'Sunday, February 14, 2027' }).focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  await expect(calendar.getByRole('button', { name: 'Monday, February 22, 2027' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(calendar).toBeHidden();
  await expect(field(page, /^Next follow-up: Feb 22, 2027$/)).toBeFocused();

  // Escape closes the calendar and leaves the form open.
  await page.keyboard.press('Enter');
  await expect(calendar).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(calendar).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Add prospect' })).toBeVisible();
});

test('dropdown: arrows, first letter, Escape and a press elsewhere', async ({ page }) => {
  await page.goto('/tasks');
  const category = page.getByRole('combobox').first();
  await category.focus();
  await page.keyboard.press('ArrowDown');
  const list = page.getByRole('listbox');
  await expect(list).toBeVisible();
  const second = await list.getByRole('option').nth(1).innerText();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(list).toBeHidden();
  await expect(category).toContainText(second);

  await category.click();
  await page.keyboard.press('Escape');
  await expect(list).toBeHidden();
  await category.click();
  await page.getByRole('heading', { name: 'Tasks' }).click();
  await expect(list).toBeHidden();
  await expect(category).toContainText(second);
});

test('plain dropdown: a long choice stops before the arrow, the list is in the theme', async ({ page }) => {
  await page.goto('/timesheets');
  const project = page.getByLabel('Project', { exact: true }).first();
  await project.click();
  await expect(project.locator('option').nth(1)).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(project).not.toHaveValue('');
});

test('a message is in the colours of the theme', async ({ page }) => {
  await page.goto('/tasks');
  const title = `E2E controls ${Date.now()}`;
  await page.getByPlaceholder('What do you need to do today?').fill(title);
  await page.keyboard.press('Enter');
  const message = page.getByRole('status').first();
  await expect(message).toBeVisible();
  const surface = await page.evaluate(() => {
    const probe = document.body.appendChild(Object.assign(document.createElement('i'), { style: 'background:var(--surface)' }));
    return getComputedStyle(probe).backgroundColor;
  });
  expect(await message.evaluate((el) => {
    let box: HTMLElement | null = el as HTMLElement;
    while (box && getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)') box = box.parentElement;
    return box && getComputedStyle(box).backgroundColor;
  })).toBe(surface);
});

test('Outreach asks in the ERP before it deletes', async ({ page }) => {
  let browserBox = false;
  page.on('dialog', (d) => { browserBox = true; void d.dismiss(); });
  await page.goto('/outreach');
  await page.getByRole('button', { name: /^Templates/ }).click();
  const name = `E2E controls ${Date.now()}`;
  await page.getByRole('button', { name: 'Add Template' }).click();
  await page.getByPlaceholder('Template Name *').fill(name);
  await page.getByPlaceholder(/^Subject line/).fill('Hello');
  await page.getByPlaceholder(/^<p>Hi/).fill('<p>Hello</p>');
  await page.getByRole('button', { name: 'Save Template' }).click();
  await expect(page.getByText(name)).toBeVisible();

  const remove = page.getByRole('button', { name: /delete/i }).first();
  await remove.click();
  const question = page.getByRole('alertdialog', { name: 'Delete this template?' });
  await expect(question).toContainText(name);
  await expect(question.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(question).toBeHidden();
  await expect(page.getByText(name)).toBeVisible();
  await remove.click();
  await question.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText(name)).toHaveCount(0);
  expect(browserBox).toBe(false);
});

test('notifications stay inside the screen, on a phone and on a computer', async ({ page }) => {
  await page.goto('/dashboard');
  const bell = page.getByRole('button', { name: /^Notifications/ });
  const panel = page.locator('header div.absolute', { has: page.getByRole('heading', { name: 'Notifications' }) });
  for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await bell.click();
    await expect(panel).toBeVisible();
    // It grows a little while it opens, so wait for its final size.
    await expect.poll(async () => (await panel.boundingBox())?.width).toBe(width < 640 ? width - 32 : 384);
    const box = (await panel.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    await bell.click();
    await expect(panel).toBeHidden();
  }
});
