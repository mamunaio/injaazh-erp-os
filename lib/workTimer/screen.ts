'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { currentTimer, isIdle, loadTimer, serverNow, useWorkTimer } from './client';
import { isRunning, nextPictureIn } from './time';

/**
 * Pictures of the screen while the timer runs. The person shares the whole screen once with a
 * press, and the browser keeps showing that it is shared. The sharing belongs to the tab where it
 * was given and ends when that tab is closed or reloaded; then the person is asked again.
 */
interface ScreenStore {
  /** here: this tab takes the pictures. other: another ERP tab in this browser does. */
  sharing: 'here' | 'other' | 'off';
  /** The last pictures did not reach the server. */
  failing: boolean;
}

let state: ScreenStore = { sharing: 'off', failing: false };
const initial = state;
const listeners = new Set<() => void>();
const set = (patch: Partial<ScreenStore>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const useScreen = () => useSyncExternalStore(subscribe, () => state, () => initial);

/** Phones cannot share a screen, and Firefox does not tell whether it is the whole one. */
export const canShareScreen = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia && 'displaySurface' in navigator.mediaDevices.getSupportedConstraints();

let stream: MediaStream | null = null;
let releaseLock: (() => void) | null = null;
const LOCK = 'injaazh-screen';

/** Other tabs of this browser see who holds the lock. */
async function lookForOtherTab() {
  if (stream) return;
  const held = (await navigator.locks?.query().catch(() => null))?.held?.some((l) => l.name === LOCK) ?? false;
  if (!stream) set({ sharing: held ? 'other' : 'off' });
}

let channel: BroadcastChannel | null = null;

export function stopSharing() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  releaseLock?.();
  releaseLock = null;
  set({ sharing: 'off', failing: false });
  channel?.postMessage('changed');
}

/** Has to be called from a press. Returns what to tell the person, or null when it worked. */
export async function shareScreen(): Promise<string | null> {
  let next: MediaStream;
  try {
    next = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: 'monitor', frameRate: 2 },
      audio: false,
      monitorTypeSurfaces: 'include',
      surfaceSwitching: 'exclude',
      selfBrowserSurface: 'exclude',
    } as DisplayMediaStreamOptions);
  } catch {
    return 'The screen was not shared.';
  }
  const track = next.getVideoTracks()[0];
  if (track?.getSettings().displaySurface !== 'monitor') {
    next.getTracks().forEach((t) => t.stop());
    return 'That was only a tab or a window. Choose "Entire screen".';
  }
  stream?.getTracks().forEach((t) => t.stop());
  stream = next;
  track.addEventListener('ended', () => stream === next && stopSharing());
  if (!releaseLock) void navigator.locks?.request(LOCK, () => new Promise<void>((done) => (releaseLock = done))).catch(() => {});
  set({ sharing: 'here', failing: false });
  channel?.postMessage('changed');
  return null;
}

// ─── Taking a picture ─────────────────────────────────────────────────────────

const LONG_SIDE = 1600;
const THUMB_SIDE = 320;

/** The newest image of the screen. Works while another app covers the browser. */
async function grab(track: MediaStreamTrack): Promise<ImageBitmap> {
  const Capture = (globalThis as any).ImageCapture;
  if (Capture) {
    const frame = await Promise.race([
      (new Capture(track).grabFrame() as Promise<ImageBitmap>).catch(() => null),
      new Promise<null>((r) => setTimeout(() => r(null), 5000)),
    ]);
    if (frame) return frame;
  }
  const video = document.createElement('video');
  video.muted = true;
  video.srcObject = new MediaStream([track]);
  try {
    // A tab in the background may never start to play.
    await Promise.race([video.play(), new Promise((_, no) => setTimeout(() => no(new Error('no image')), 5000))]);
    return await createImageBitmap(video);
  } finally {
    video.srcObject = null;
  }
}

async function shrink(image: ImageBitmap, side: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, side / Math.max(image.width, image.height));
  const [width, height] = [Math.round(image.width * scale), Math.round(image.height * scale)];
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image, 0, 0, width, height);
  const webp = await canvas.convertToBlob({ type: 'image/webp', quality });
  // Safari cannot write WebP and answers with something else.
  return webp.type === 'image/webp' ? webp : canvas.convertToBlob({ type: 'image/jpeg', quality });
}

let taking = false;
let failures = 0;
let retryAt = 0;
/** When the next one is due, for the session and the picture it was drawn for. */
let due: { key: string; at: number } | null = null;

async function takeIfDue() {
  const timer = currentTimer();
  const track = stream?.getVideoTracks()[0];
  // Never while paused, and not while nobody is at the computer.
  if (taking || !timer || !isRunning(timer) || !track || track.readyState !== 'live' || isIdle()) return;
  const now = serverNow();
  const last = timer.lastPictureAt ?? timer.segments[0]?.start ?? now;
  const key = `${timer.sessionId}:${last}`;
  if (due?.key !== key) due = { key, at: Math.max(last + nextPictureIn(), now + Math.random() * 60_000) };
  if (now < due.at || now < retryAt) return;

  taking = true;
  try {
    const image = await grab(track);
    const form = new FormData();
    form.set('sessionId', timer.sessionId);
    form.set('full', await shrink(image, LONG_SIDE, 0.6));
    form.set('thumb', await shrink(image, THUMB_SIDE, 0.6));
    image.close();
    const res = await fetch('/api/work-timer/pictures', { method: 'POST', body: form });
    // 409: the timer changed meanwhile, or another tab was faster. Loading it again settles that.
    if (!res.ok && res.status !== 409) throw new Error(String(res.status));
    failures = 0;
    retryAt = res.ok ? 0 : now + 60_000;
    if (state.failing) set({ failing: false });
    await loadTimer();
    channel?.postMessage('picture');
  } catch {
    retryAt = now + 60_000;
    if (++failures >= 3) set({ failing: true });
  } finally {
    taking = false;
  }
}

/** Runs once, next to the timer connection. */
export function useScreenPictures() {
  const { timer, ready } = useWorkTimer();
  const active = !!timer;

  useEffect(() => {
    channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('injaazh-screen');
    // The lock is taken or freed a moment after the message.
    if (channel) channel.onmessage = (e) => (e.data === 'picture' ? void loadTimer() : setTimeout(() => void lookForOtherTab(), 300));
    void lookForOtherTab();
    return () => {
      channel?.close();
      channel = null;
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => void takeIfDue(), 10_000);
    return () => {
      clearInterval(id);
      // Stopped or discarded, here or in another tab.
      if (stream) stopSharing();
    };
  }, [active]);

  return { missing: useScreen().sharing === 'off' && ready && !!timer?.pictures && isRunning(timer) && canShareScreen() };
}
