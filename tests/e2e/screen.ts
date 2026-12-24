import type { BrowserContext, Page } from '@playwright/test';

/**
 * A test browser has no real screen to share, so every page gets a drawn one. The answers to the
 * browser's question are shared by all pages, because the ERP opens a small window for it:
 * localStorage.picked is the entire screen unless a test says otherwise, empty when the person
 * cancels. localStorage.needsPress acts like a browser that only asks after a press on that page.
 */
export const withScreen = (context: BrowserContext) =>
  context.addInitScript(() => {
    const store = window.localStorage;
    if (!navigator.mediaDevices) return;
    // Not navigator.userActivation: the test tool itself switches that on.
    let pressed = false;
    window.addEventListener('click', () => (pressed = true), true);
    navigator.mediaDevices.getDisplayMedia = async () => {
      if (store.needsPress && !pressed) throw new DOMException('needs a press', 'InvalidStateError');
      store.asked = Number(store.asked || 0) + 1;
      const surface = store.picked ?? 'monitor';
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

/** The small window that holds the shared screen, once a press has opened it. */
export async function screenWindow(page: Page, press: () => Promise<unknown>): Promise<Page> {
  const [small] = await Promise.all([page.context().waitForEvent('page'), press()]);
  await small.waitForURL('**/timer-screen');
  return small;
}
