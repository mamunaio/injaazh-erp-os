import { test, expect, type Page, type Route } from '@playwright/test';
import { STORAGE } from './fixtures';

/** Holds the answer back until the test lets it go, so the skeleton can be looked at. */
async function hold(page: Page, url: string) {
  let release = () => {};
  const open = new Promise<void>((resolve) => { release = resolve; });
  await page.route(url, async (route: Route) => {
    await open;
    await route.continue().catch(() => {});
  });
  return release;
}

const skeleton = (page: Page) => page.locator('[data-skeleton]');
const menu = (page: Page) => page.getByRole('button', { name: 'Work', exact: true });

test.describe('Page skeletons', () => {
  test.use({ storageState: STORAGE.owner });

  test('stand beside a menu that can still be used', async ({ page }) => {
    await page.goto('/tasks');
    const release = await hold(page, '**/api/work-timer/team*');
    await menu(page).click();
    await page.getByRole('link', { name: 'Team time' }).first().click();

    await expect(page).toHaveURL(/\/timesheets\/team$/);
    await expect(skeleton(page)).toBeVisible();
    await expect(skeleton(page)).toContainText('Loading');
    // Playwright only clicks what nothing else covers.
    await menu(page).click();
    await expect(page.getByRole('link', { name: 'Projects' }).first()).toBeVisible();

    release();
    await expect(page.getByRole('heading', { name: 'People' })).toBeVisible();
    await expect(skeleton(page)).toHaveCount(0);
  });

  test('show at once, before the server has answered', async ({ page }) => {
    await page.goto('/settings');
    let release = () => {};
    const open = new Promise<void>((resolve) => { release = resolve; });
    // The menu may fetch the skeleton ahead. The page itself has to wait.
    await page.route(/\/projects\?_rsc=/, async (route) => {
      if (!route.request().headers()['next-router-prefetch']) await open;
      await route.continue().catch(() => {});
    });
    const ahead = page.waitForResponse((r) => /\/projects\?_rsc=/.test(r.url()) && !r.request().headers()['next-router-segment-prefetch']);
    await menu(page).click();
    await ahead;
    await page.getByRole('link', { name: 'Projects', exact: true }).first().click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(skeleton(page)).toBeVisible();
    release();
    await expect(page.getByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
    await expect(skeleton(page)).toHaveCount(0);
  });

  test('Lead Gen keeps its tabs while the numbers load', async ({ page }) => {
    const release = await hold(page, '**/api/lead-gen/full-state*');
    await page.goto('/lead-gen/prospects');
    await expect(page.getByRole('link', { name: 'Daily outreach' })).toBeVisible();
    await expect(skeleton(page)).toBeVisible();
    release();
    await expect(page.getByRole('heading', { name: 'Prospects' }).first()).toBeVisible();
    await expect(skeleton(page)).toHaveCount(0);
  });

  test('nothing covers the screen on the way from page to page', async ({ page }) => {
    await page.goto('/tasks');
    await page.evaluate(() => {
      const w = window as unknown as { covered: boolean };
      w.covered = false;
      const look = () => {
        // The middle of the menu rail must stay the menu.
        const rail = document.querySelector('aside, nav');
        const box = rail?.getBoundingClientRect();
        if (box) {
          const top = document.elementFromPoint(box.left + box.width / 2, box.top + 40);
          if (top && !rail!.contains(top)) w.covered = true;
        }
        requestAnimationFrame(look);
      };
      look();
    });
    for (const [name, heading] of [['Projects', 'Projects'], ['Requirements', 'Requirements'], ['Timesheets', 'Timesheets']]) {
      await menu(page).click();
      await page.getByRole('link', { name, exact: true }).first().click();
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
    }
    expect(await page.evaluate(() => (window as unknown as { covered: boolean }).covered)).toBe(false);
  });
});
