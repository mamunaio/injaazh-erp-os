import type { Page } from '@playwright/test';

/**
 * A test browser has no real screen to share, so the page gets a drawn one. What the person picks
 * in the browser's question is `window.pickedSurface`: the entire screen unless a test says otherwise.
 */
export const withScreen = (page: Page) =>
  page.addInitScript(() => {
    (window as any).pickedSurface = 'monitor';
    (window as any).asked = 0;
    navigator.mediaDevices.getDisplayMedia = async () => {
      (window as any).asked++;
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
