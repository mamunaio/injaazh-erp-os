'use client';

import { useEffect, useSyncExternalStore } from 'react';
import type { PictureAction, SavedPicture } from './pictures';
import type { MissingReason, StopResult } from './server';
import { act, currentTimer, isIdle, loadTimer, serverNow, setBusy, useWorkTimer, type Result } from './client';
import { isPaused, isRunning, nextPictureIn, unanswered } from './time';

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
  /** Just taken, shown in a small popup until it was seen. */
  taken: SavedPicture | null;
}

let state: ScreenStore = { sharing: 'off', failing: false, taken: null };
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

// ─── Telling the person ───────────────────────────────────────────────────────

/** Fired in every ERP tab after a screenshot was deleted, so lists and totals can load again. */
export const PICTURE_DELETED_EVENT = 'work-picture-deleted';

export const closeTaken = () => set({ taken: null });

function forget(id: string) {
  if (state.taken?.id === id) closeTaken();
  window.dispatchEvent(new CustomEvent(PICTURE_DELETED_EVENT, { detail: id }));
  void loadTimer();
}

/** Deletes a screenshot of your own. The time it stands for goes with it. */
export async function deletePicture(id: string): Promise<{ removedSeconds: number } | { error: string }> {
  try {
    const res = await (await fetch(`/api/work-timer/pictures/${id}`, { method: 'DELETE' })).json();
    if (!res.success) return { error: res.error };
    forget(id);
    channel?.postMessage({ deleted: id });
    return { removedSeconds: res.removedSeconds };
  } catch {
    return { error: 'No connection, please try again.' };
  }
}

/** Mostly another app is in front when a screenshot is taken. Only a notification of the system is seen there. */
export const popupPermission = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

export async function askPopupPermission(): Promise<void> {
  try {
    if (popupPermission() === 'default') await Notification.requestPermission();
  } catch {
    // The popup inside the ERP is still there.
  }
}

function announce(taken: SavedPicture, thumb: Blob) {
  set({ taken });
  if (document.hasFocus() || popupPermission() !== 'granted') return;
  const image = URL.createObjectURL(thumb);
  try {
    const popup = new Notification('Screenshot taken', {
      body: `${taken.task}\nClick here to see or delete it.`,
      icon: '/fav.png',
      image,
      tag: 'work-screenshot',
      silent: true,
    } as NotificationOptions);
    popup.onclick = () => {
      window.focus();
      // It may have been closed in the meantime.
      set({ taken });
      popup.close();
    };
    // Otherwise the picture would stay in the notification list of the computer.
    setTimeout(() => popup.close(), 10_000);
  } catch {
    // Some systems refuse it, the popup inside the ERP is still there.
  }
  setTimeout(() => URL.revokeObjectURL(image), 15_000);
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

async function pictureForm(track: MediaStreamTrack, sessionId: string): Promise<{ form: FormData; thumb: Blob }> {
  const image = await grab(track);
  try {
    const form = new FormData();
    form.set('sessionId', sessionId);
    form.set('full', await shrink(image, LONG_SIDE, 0.6));
    const thumb = await shrink(image, THUMB_SIDE, 0.6);
    form.set('thumb', thumb);
    return { form, thumb };
  } finally {
    image.close();
  }
}

// ─── Work begins and ends with a picture ──────────────────────────────────────

type ActionAnswer = Result<{ picture?: SavedPicture; result?: StopResult }>;
export interface StartFields {
  project: string;
  projectId?: string;
  task: string;
  billable: boolean;
}

const withPicture = async (action: PictureAction, start?: object): Promise<ActionAnswer | 'no-picture'> => {
  const track = stream?.getVideoTracks()[0];
  if (!track) return 'no-picture';
  let taken: Awaited<ReturnType<typeof pictureForm>>;
  try {
    taken = await pictureForm(track, currentTimer()?.sessionId ?? '');
  } catch {
    return 'no-picture';
  }
  taken.form.set('action', action);
  if (start) taken.form.set('start', JSON.stringify(start));
  const res: ActionAnswer = await act(taken.form);
  if (res.success && res.picture) {
    announce(res.picture, taken.thumb);
    channel?.postMessage({ taken: res.picture });
  }
  return res;
};

const refused = (error: string): ActionAnswer => ({ success: false, error });

/** Shows the buttons as busy from the press on, also while the browser asks for the screen. */
async function busily(work: () => Promise<ActionAnswer>): Promise<ActionAnswer> {
  setBusy(true);
  try {
    return await work();
  } finally {
    setBusy(false);
  }
}

/** Starts or goes on once the first picture is saved. Has to be called from a press. */
async function beginWork(action: 'start' | 'resume', start?: object): Promise<ActionAnswer> {
  const what = action === 'start' ? 'The timer has not started.' : 'The timer is still paused.';
  if (!canShareScreen()) return refused(`A screenshot is needed. Use Chrome or Edge on a computer. ${what}`);
  if (action === 'resume' && !stream && state.sharing === 'other') {
    const res = await askOtherTab(action);
    if (res) return res;
  }
  if (!stream) {
    const problem = await shareScreen();
    if (problem) return refused(`${problem} ${what}`);
    void askPopupPermission();
    // The browser's own question is still fading out.
    await new Promise((r) => setTimeout(r, 700));
  }
  const res = await withPicture(action, start);
  if (res !== 'no-picture' && res.success) return res;
  if (action === 'start') stopSharing();
  return res === 'no-picture' ? refused(`The screenshot could not be taken. ${what}`) : refused(res.notSaved ? `The screenshot could not be saved. ${what}` : res.error);
}

export const startWork = (input: StartFields, pictures: boolean): Promise<ActionAnswer> => {
  const start = { ...input, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  return pictures ? busily(() => beginWork('start', start)) : act({ action: 'start', ...start });
};

export const resumeWork = (): Promise<ActionAnswer> => {
  const timer = currentTimer();
  return timer?.pictures && isPaused(timer) ? busily(() => beginWork('resume')) : act({ action: 'resume', sessionId: timer?.sessionId });
};

/** Takes the last picture first. Nobody loses time when that fails, but the owner sees that it is missing. */
export const endWork = (action: 'pause' | 'stop') => busily(() => takeLast(action));

async function takeLast(action: 'pause' | 'stop'): Promise<ActionAnswer> {
  const timer = currentTimer();
  const without = (missing?: MissingReason): Promise<ActionAnswer> => act({ action, sessionId: timer?.sessionId, missing });
  if (!timer?.pictures || !isRunning(timer)) return without();
  // The question about time away comes first, the server would only ask the same.
  if (action === 'stop' && unanswered(timer).length) return { success: true, now: serverNow(), timer, result: { status: 'question', timer } };
  if (!canShareScreen()) return without('device');
  if (!stream && state.sharing === 'other') {
    const res = await askOtherTab(action);
    if (res) return res;
  }
  if (!stream) {
    const problem = await shareScreen();
    if (problem) return refused(`${problem} A last screenshot is needed, so the timer is still running.`);
    await new Promise((r) => setTimeout(r, 700));
  }
  const res = await withPicture(action);
  return res === 'no-picture' || (!res.success && res.notSaved) ? without('failed') : res;
}

/** The screen is shared in another ERP tab, so that one takes the picture and does the rest. */
const waiting = new Map<string, (res: ActionAnswer) => void>();
function askOtherTab(action: 'resume' | 'pause' | 'stop'): Promise<ActionAnswer | null> {
  const id = crypto.randomUUID();
  return new Promise((done) => {
    const give = (res: ActionAnswer | null) => {
      waiting.delete(id);
      clearTimeout(late);
      done(res);
    };
    const late = setTimeout(() => give(null), 20_000);
    waiting.set(id, give);
    channel?.postMessage({ act: action, id });
  });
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
    const { form, thumb } = await pictureForm(track, timer.sessionId);
    const res = await fetch('/api/work-timer/pictures', { method: 'POST', body: form });
    // 409: the timer changed meanwhile, or another tab was faster. Loading it again settles that.
    if (!res.ok && res.status !== 409) throw new Error(String(res.status));
    failures = 0;
    retryAt = res.ok ? 0 : now + 60_000;
    if (state.failing) set({ failing: false });
    if (res.ok) {
      const { id, takenAt, task, seconds }: SavedPicture = await res.json();
      const taken = { id, takenAt, task, seconds };
      announce(taken, thumb);
      channel?.postMessage({ taken });
    }
    await loadTimer();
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
    if (channel) channel.onmessage = ({ data }) => {
      if (data?.taken) {
        set({ taken: data.taken });
        void loadTimer();
      } else if (data?.deleted) forget(data.deleted);
      else if (data?.act && stream) void (data.act === 'resume' ? resumeWork() : endWork(data.act)).then((res) => channel?.postMessage({ acted: data.id, res }));
      else if (data?.acted) {
        void loadTimer();
        waiting.get(data.acted)?.(data.res);
      }
      else if (data === 'changed') setTimeout(() => void lookForOtherTab(), 300);
    };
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
