import mongoose from 'mongoose';
import { test, expect, type Page } from '@playwright/test';
import { E2E_PROJECT, STORAGE, assertLocalDatabase } from './fixtures';

/**
 * A test browser has no real screen to share, so the page gets a drawn one. Everything after that
 * is real: taking the picture, sending it, storing it, showing it and deleting it.
 */
test.skip(!!process.env.E2E_BASE_URL, 'Needs direct access to the throwaway database.');
test.describe.configure({ mode: 'serial' });

const collection = (name: string) => mongoose.connection.db!.collection(name);
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

test.beforeAll(async () => {
  assertLocalDatabase(process.env.MONGODB_URI);
  await mongoose.connect(process.env.MONGODB_URI!);
  for (const c of ['worktimers', 'timelogs', 'workpictures']) await collection(c).deleteMany({});
});
test.afterAll(() => mongoose.disconnect());

/** surface: what the person picks in the browser's question, null when they cancel it. */
const pick = (page: Page, surface: 'monitor' | 'browser' | null) =>
  page.evaluate((s) => void ((window as any).pickedSurface = s), surface);

async function openWithScreen(page: Page, path: string) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const surface = (window as any).pickedSurface;
      if (!surface) throw new DOMException('cancelled', 'NotAllowedError');
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [1920, 1080];
      const ctx = canvas.getContext('2d')!;
      setInterval(() => {
        ctx.fillStyle = '#dbeafe';
        ctx.fillRect(0, 0, 1920, 1080);
        ctx.fillStyle = '#1e3a8a';
        ctx.font = '90px sans-serif';
        ctx.fillText('A drawn test screen', 200, 300);
      }, 200);
      const stream = canvas.captureStream(5);
      const track = stream.getVideoTracks()[0];
      const settings = track.getSettings.bind(track);
      track.getSettings = () => ({ ...settings(), displaySurface: surface });
      (window as any).sharedTrack = track;
      return stream;
    };
  });
  await page.goto(path);
}

/** As if the timer had run for a while: the next screenshot is due at once. */
async function takeNext(page: Page, startedMinutesAgo: number) {
  await page.evaluate(() => void (Math.random = () => 0.01));
  await collection('worktimers').updateOne({}, { $set: { segments: [{ start: ago(startedMinutesAgo), end: null }], lastPictureAt: ago(7), lastSeenAt: new Date() } });
  await page.evaluate(() => new BroadcastChannel('injaazh-work-timer').postMessage('changed'));
  const popup = page.getByRole('status', { name: 'Screenshot taken' });
  await expect(popup).toBeVisible({ timeout: 30_000 });
  return popup;
}

/** Records the notifications of the system, and acts as if another app were in front. */
const inAnotherApp = (page: Page) =>
  page.addInitScript(() => {
    (window as any).shown = [];
    (window as any).Notification = class {
      static permission = 'granted';
      onclick?: () => void;
      constructor(title: string, options: object) {
        (window as any).shown.push({ title, options, popup: this });
      }
      close() {}
    };
    document.hasFocus = () => false;
  });

test.describe('Screenshots (member)', () => {
  test.use({ storageState: STORAGE.editor });

  test('says what is recorded, wants the entire screen, takes a picture and shows it', async ({ page }) => {
    await inAnotherApp(page);
    await openWithScreen(page, '/timesheets');
    await expect(page.getByText('share your "Entire screen"')).toBeVisible();
    await expect(page.getByText('Only you and the owner can see them')).toBeVisible();
    await page.getByLabel('Project', { exact: true }).selectOption(E2E_PROJECT);
    await page.getByLabel('Task', { exact: true }).fill('Header design');
    const start = page.getByRole('button', { name: 'Start timer', exact: true });

    await pick(page, null);
    await start.click();
    await expect(page.getByText('The screen was not shared. The timer has not started.')).toBeVisible();
    await pick(page, 'browser');
    await start.click();
    await expect(page.getByText('That was only a tab or a window.')).toBeVisible();
    expect(await collection('worktimers').countDocuments()).toBe(0);
    expect(await page.evaluate(() => (window as any).sharedTrack.readyState)).toBe('ended');

    await pick(page, 'monitor');
    await start.click();
    await expect(page.getByText('Screenshots are on, the first one comes soon')).toBeVisible();

    const popup = await takeNext(page, 12);
    await expect(popup).toContainText('Header design');
    await expect(popup).toContainText('Delete it and 7m are not saved.');
    expect(await page.evaluate(() => (window as any).shown.length)).toBe(1);
    await popup.getByRole('button', { name: 'Close the screenshot popup' }).click();
    await expect(popup).toHaveCount(0);
    // A press on the notification of the system brings it back.
    await page.evaluate(() => (window as any).shown[0].popup.onclick());
    await expect(popup).toBeVisible();
    await popup.getByRole('button', { name: 'Close the screenshot popup' }).click();
    await expect(page.getByRole('button', { name: /^Screenshot at/ })).toHaveCount(1);
    await expect(page.getByText(/Screenshots are on, last one at/)).toBeVisible();

    await page.getByRole('button', { name: /^Screenshot at/ }).click();
    const picture = page.getByRole('dialog').getByRole('img');
    await expect.poll(() => picture.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([1600, 900]);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('after a reload it asks for the screen again', async ({ page }) => {
    await openWithScreen(page, '/tasks');
    await expect(page.getByText('Your screen is not shared any more')).toBeVisible();
    await pick(page, 'monitor');
    await page.getByRole('button', { name: 'Share entire screen' }).click();
    await expect(page.getByText('Your screen is not shared any more')).toHaveCount(0);
    // The person ends it with the browser's own button.
    await page.evaluate(() => (window as any).sharedTrack.dispatchEvent(new Event('ended')));
    await expect(page.getByText('Your screen is not shared any more')).toBeVisible();
  });
});

test.describe('Screenshots (owner)', () => {
  test.use({ storageState: STORAGE.owner });

  test('sees and downloads the team\'s screenshots, without a delete button', async ({ page }) => {
    await page.goto('/timesheets/team');
    await page.getByRole('button', { name: 'Entries of E2E Editor' }).click();
    await page.getByRole('button', { name: '1 screenshot' }).click();
    await page.getByRole('button', { name: /^Screenshot at/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('button', { name: 'Delete' })).toHaveCount(0);
    const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('link', { name: 'Download' }).click()]);
    expect(download.suggestedFilename()).toMatch(/^screen-.*\.webp$/);
  });
});

test.describe('Screenshots (member again)', () => {
  test.use({ storageState: STORAGE.editor });

  test('deleting one takes its minutes off the time', async ({ page }) => {
    await openWithScreen(page, '/timesheets');
    await page.getByRole('button', { name: /^Screenshot at/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('alertdialog', { name: 'Delete this screenshot?' }).getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText(/Screenshot deleted, [78]m taken off/)).toBeVisible();
    await expect(page.getByText('Deleted', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Time in this session')).toContainText(/00:0[4-7]:/);
    const row = await collection('workpictures').findOne({});
    expect([row!.full, row!.thumb]).toEqual([undefined, undefined]);
  });

  test('deleted from the popup, its time is not saved', async ({ page }) => {
    await openWithScreen(page, '/tasks');
    await pick(page, 'monitor');
    await page.getByRole('button', { name: 'Share entire screen' }).click();
    const popup = await takeNext(page, 20);
    await popup.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('alertdialog', { name: 'Delete this screenshot?' }).getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText('Screenshot deleted, 7m taken off')).toBeVisible();
    await expect(popup).toHaveCount(0);
    await page.getByRole('button', { name: 'Stop work timer' }).click();
    await expect(page.getByText('13m saved to Timesheets')).toBeVisible();
  });
});
