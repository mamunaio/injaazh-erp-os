'use client';

import { useEffect, useSyncExternalStore } from 'react';
import type { PictureAction, SavedPicture } from './pictures';
import type { MissingReason, StopResult } from './server';
import { act, currentTimer, isIdle, loadTimer, serverNow, setBusy, useWorkTimer, type Result } from './client';
import { isPaused, isRunning, nextPictureIn, unanswered } from './time';

/**
 * Pictures of the screen while the timer runs. The person shares the whole screen once, and the
 * browser keeps showing that it is shared. The sharing belongs to the page where it was given and
 * ends when that page is closed or reloaded. So a small window of its own holds it (SCREEN_WINDOW),
 * and the ERP can be reloaded and closed meanwhile. Where that window cannot open, the tab itself does.
 */
interface ScreenStore {
  /** here: this page takes the pictures. other: the small window or another ERP tab in this browser does. */
  sharing: 'here' | 'other' | 'off';
  /** The small window is open and the person has to choose the screen there. */
  choosing: boolean;
  /** The last pictures did not reach the server. */
  failing: boolean;
  /** Just taken, shown in a small popup until it was seen. */
  taken: SavedPicture | null;
}

let state: ScreenStore = { sharing: 'off', choosing: false, failing: false, taken: null };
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
let lockAsked = false;
const LOCK = 'injaazh-screen';

/** Held while this tab shares, so the other tabs of this browser can see that one does. */
function holdLock() {
  if (lockAsked || !navigator.locks) return;
  lockAsked = true;
  navigator.locks
    // It may only be granted after the sharing ended, then it must not stay.
    .request(LOCK, () => (stream ? new Promise<void>((done) => (releaseLock = done)) : undefined))
    .then(() => {
      lockAsked = false;
      releaseLock = null;
      if (stream) holdLock();
    })
    .catch(() => (lockAsked = false));
}

/** A tab that is closed or reloaded says nothing reliable, so this is asked anew instead of remembered. */
async function lookForOtherTab() {
  if (stream) return;
  const held = (await navigator.locks?.query().catch(() => null))?.held?.some((l) => l.name === LOCK) ?? false;
  const sharing = held ? 'other' : 'off';
  if (!stream && state.sharing !== sharing) set({ sharing });
}

let channel: BroadcastChannel | null = null;

export function stopSharing() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  releaseLock?.();
  set({ sharing: 'off', failing: false });
  channel?.postMessage('changed');
}

export const NOT_SHARED = 'The screen was not shared.';

/** Best called from a press. Returns what to tell the person, or null when it worked. */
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
    return NOT_SHARED;
  }
  const track = next.getVideoTracks()[0];
  if (track?.getSettings().displaySurface !== 'monitor') {
    next.getTracks().forEach((t) => t.stop());
    return 'That was only a tab or a window. Choose "Entire screen".';
  }
  stream?.getTracks().forEach((t) => t.stop());
  stream = next;
  track.addEventListener('ended', () => stream === next && stopSharing());
  holdLock();
  set({ sharing: 'here', failing: false });
  channel?.postMessage('changed');
  return null;
}

export const SCREEN_WINDOW = '/timer-screen';

/**
 * Lets the person share in the small window, or right here where the browser does not open one.
 * Has to be called from a press. Returns what to tell the person, or null when it worked.
 */
export async function shareInWindow(): Promise<string | null> {
  const [width, height] = [400, 440];
  const place = `popup,width=${width},height=${height},left=${Math.max(0, window.screenX + window.outerWidth - width - 24)},top=${window.screenY + 90}`;
  const small = window.open(SCREEN_WINDOW, 'injaazh-screen', place);
  if (!small) {
    const problem = await shareScreen();
    if (!problem) void askPopupPermission();
    return problem;
  }
  set({ choosing: true });
  try {
    for (const until = Date.now() + 180_000; Date.now() < until && !small.closed; ) {
      await new Promise((r) => setTimeout(r, 250));
      await lookForOtherTab();
      if (state.sharing !== 'off') return null;
    }
    small.close();
    return NOT_SHARED;
  } finally {
    set({ choosing: false });
  }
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

/** Another ERP page was in front when this picture was shown. */
let seenElsewhere = '';

async function announce(taken: SavedPicture, thumb: Blob) {
  set({ taken });
  channel?.postMessage({ taken });
  if (document.hasFocus() || popupPermission() !== 'granted') return;
  await new Promise((r) => setTimeout(r, 400));
  if (seenElsewhere === taken.id) return;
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

const withPicture = async (action: PictureAction, start?: object, until = Date.now() + 40_000): Promise<ActionAnswer | 'no-picture'> => {
  const track = stream?.getVideoTracks()[0];
  if (!track) return 'no-picture';
  const taken = await Promise.race([
    pictureForm(track, currentTimer()?.sessionId ?? '').catch(() => null),
    new Promise<null>((r) => setTimeout(() => r(null), until - Date.now())),
  ]);
  if (!taken) return 'no-picture';
  taken.form.set('action', action);
  if (start) taken.form.set('start', JSON.stringify(start));
  const res: ActionAnswer = await act(taken.form, Math.max(0, until - Date.now()));
  if (res.success && res.picture) void announce(res.picture, taken.thumb);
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
  for (let shared = false; !stream; shared = true) {
    const res = await askOtherTab(action, start);
    if (res === 'no-answer' || (res === 'nobody' && shared)) return refused(`The screenshot window did not answer. ${what}`);
    if (res !== 'nobody') return res;
    const problem = await shareInWindow();
    if (problem) return refused(`${problem} ${what}`);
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

/** How long a press on Pause or Stop may wait for the last picture. */
const LAST_PICTURE_MS = 8_000;

/**
 * Takes the last picture first when the screen is shared, and never asks for the screen itself: who
 * stops wants to stop. Without the picture the time is saved all the same, and the owner sees why it is missing.
 */
export const endWork = (action: 'pause' | 'stop') => busily(() => takeLast(action));

async function takeLast(action: 'pause' | 'stop'): Promise<ActionAnswer> {
  const timer = currentTimer();
  const without = (missing?: MissingReason): Promise<ActionAnswer> => act({ action, sessionId: timer?.sessionId, missing });
  if (!timer?.pictures || !isRunning(timer)) return without();
  // The question about time away comes first, the server would only ask the same.
  if (action === 'stop' && unanswered(timer).length) return { success: true, now: serverNow(), timer, result: { status: 'question', timer } };
  if (!canShareScreen()) return without('device');
  if (!stream) {
    const res = await askOtherTab(action);
    return res === 'nobody' ? without('not-shared') : res === 'no-answer' ? without('failed') : res;
  }
  const res = await withPicture(action, undefined, Date.now() + LAST_PICTURE_MS);
  return res === 'no-picture' || (!res.success && (res.notSaved || res.noAnswer)) ? without('failed') : res;
}

/** The screen may be shared in the small window or another ERP tab. That page then says so at once, takes the picture and does the rest. */
const waiting = new Map<string, (res: ActionAnswer | 'on-it') => void>();
async function askOtherTab(action: PictureAction, start?: object): Promise<ActionAnswer | 'nobody' | 'no-answer'> {
  await lookForOtherTab();
  if (state.sharing !== 'other') return 'nobody';
  const id = crypto.randomUUID();
  return new Promise((done) => {
    const give = (res: ActionAnswer | 'nobody' | 'no-answer') => {
      waiting.delete(id);
      clearTimeout(late);
      done(res);
    };
    let late = setTimeout(() => give('nobody'), 1500);
    waiting.set(id, (res) => {
      if (res !== 'on-it') return give(res);
      clearTimeout(late);
      late = setTimeout(() => give('no-answer'), action === 'start' || action === 'resume' ? 45_000 : LAST_PICTURE_MS + 4000);
    });
    channel?.postMessage({ act: action, id, start });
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
      void announce({ id, takenAt, task, seconds }, thumb);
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
        if (document.hasFocus()) channel?.postMessage({ seen: data.taken.id });
        void loadTimer();
      } else if (data?.seen) {
        seenElsewhere = data.seen;
      } else if (data?.deleted) forget(data.deleted);
      else if (data?.act && stream) {
        channel?.postMessage({ onIt: data.id });
        const work = data.act === 'start' ? busily(() => beginWork('start', data.start)) : data.act === 'resume' ? resumeWork() : endWork(data.act);
        void work.then((res) => channel?.postMessage({ acted: data.id, res }));
      } else if (data?.onIt) waiting.get(data.onIt)?.('on-it');
      else if (data?.acted) {
        void loadTimer();
        waiting.get(data.acted)?.(data.res);
      }
      else if (data === 'changed') setTimeout(() => void lookForOtherTab(), 300);
    };
    const look = () => void lookForOtherTab();
    // The other tabs then ask for the screen at once.
    const leaving = () => stream && channel?.postMessage('changed');
    look();
    window.addEventListener('focus', look);
    window.addEventListener('pagehide', leaving);
    return () => {
      window.removeEventListener('focus', look);
      window.removeEventListener('pagehide', leaving);
      channel?.close();
      channel = null;
    };
  }, []);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      void lookForOtherTab();
      void takeIfDue();
    }, 10_000);
    return () => {
      clearInterval(id);
      // Stopped or discarded, here or in another tab.
      if (stream) stopSharing();
    };
  }, [active]);

  return { missing: useScreen().sharing === 'off' && ready && !!timer?.pictures && isRunning(timer) && canShareScreen() };
}
