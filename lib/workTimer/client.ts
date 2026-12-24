'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import type { TimerChoices } from './server';
import { AWAY_AFTER_MS, HEARTBEAT_MS, countedSeconds, isRunning, unanswered, type TimerView } from './time';

/**
 * One timer for the whole app. The corner widget and the Timesheets page both read this store, and
 * open tabs tell each other about changes. The truth is on the server, the browser only draws it.
 */

interface TimerStore {
  ready: boolean;
  timer: TimerView | null;
  /** server clock minus this computer's clock */
  offset: number;
  busy: boolean;
  signedOut: boolean;
}

let state: TimerStore = { ready: false, timer: null, offset: 0, busy: false, signedOut: false };
const listeners = new Set<() => void>();
const initial = state;

function set(patch: Partial<TimerStore>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const useWorkTimer = () => useSyncExternalStore(subscribe, () => state, () => initial);
export const setBusy = (busy: boolean) => set({ busy });
export const currentTimer = () => state.timer;
export const serverNow = () => Date.now() + state.offset;

/** Seconds that count right now, redrawn every second. */
export function useTimerSeconds(): number {
  const { timer } = useWorkTimer();
  const [, redraw] = useState(0);
  const running = !!timer && isRunning(timer);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => redraw((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  return timer ? countedSeconds(timer, serverNow()) : 0;
}

// ─── Talking to the server ────────────────────────────────────────────────────

export type Result<T = object> = ({ success: true; now: number; timer: TimerView | null } & T) | { success: false; error: string; notSaved?: boolean; noAnswer?: boolean };

let channel: BroadcastChannel | null = null;
/** Answers that arrive out of order must not bring an older state back. */
let lastRequest = 0;

async function call<T = object>(body?: object | FormData, patience = 20_000): Promise<Result<T>> {
  const request = ++lastRequest;
  const sentAt = Date.now();
  const signal = AbortSignal.timeout(patience);
  try {
    const res = body instanceof FormData ? await fetch('/api/work-timer/pictures', { method: 'POST', body, signal }) : await fetch('/api/work-timer', body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal }
      : { cache: 'no-store', signal });
    if (res.status === 401) set({ signedOut: true });
    const data: Result<T> = await res.json();
    if (data.success && request === lastRequest) {
      const receivedAt = Date.now();
      set({ ready: true, timer: data.timer, offset: Math.round(data.now - (sentAt + receivedAt) / 2) });
    }
    return data;
  } catch {
    return { success: false, noAnswer: true, error: 'No connection. The timer keeps counting, please try again.' };
  }
}

/** For something the person pressed: shows as busy, and other tabs hear about it. patience: when to give up, in ms. */
export async function act<T = object>(body: object | FormData, patience?: number): Promise<Result<T>> {
  set({ busy: true });
  const res = await call<T>(body, patience);
  set({ busy: false });
  channel?.postMessage('changed');
  return res;
}

/** After signing out: a window that still takes screenshots then ends. */
export function tellOtherTabs() {
  const c = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('injaazh-work-timer');
  c?.postMessage('changed');
  c?.close();
}

const session = () => ({ sessionId: state.timer?.sessionId });

export const loadTimer = () => call();
export const discardTimer = () => act({ action: 'discard', ...session() });
export const answerAway = (from: number, keep: boolean) => act({ action: 'answer', from, keep, ...session() });
export const renameTask = (task: string) => act({ action: 'task', task, ...session() });

export async function loadChoices(): Promise<TimerChoices | null> {
  try {
    const data = await (await fetch('/api/work-timer?choices=1', { cache: 'no-store' })).json();
    return data.success ? data.choices : null;
  } catch {
    return null;
  }
}

// ─── Is someone at the computer? ──────────────────────────────────────────────

/** Chrome and Edge can report that the whole computer is idle or locked, whichever app is in front. */
interface IdleDetectorLike extends EventTarget {
  userState: 'active' | 'idle' | null;
  screenState: 'locked' | 'unlocked' | null;
  start(o: { threshold: number; signal: AbortSignal }): Promise<void>;
}
const idleApi = () =>
  (globalThis as any).IdleDetector as { new (): IdleDetectorLike; requestPermission(): Promise<'granted' | 'denied'> } | undefined;

export async function idlePermission(): Promise<PermissionState | 'unsupported'> {
  if (!idleApi()) return 'unsupported';
  try {
    return (await navigator.permissions.query({ name: 'idle-detection' as PermissionName })).state;
  } catch {
    return 'unsupported';
  }
}

/** Has to be called from a press, the browser then asks the person. */
export async function askIdlePermission(): Promise<void> {
  try {
    const answer = await idleApi()?.requestPermission();
    if (answer === 'granted' && watching && idleSince === undefined) void watchIdle(watching);
  } catch {
    // Without it the timer still works, it just cannot ask about time away.
  }
}

/** undefined: this browser cannot tell. */
let idleSince: number | null | undefined;
export const isIdle = () => !!idleSince;

/** Set while a timer runs in this tab. */
let watching: AbortSignal | null = null;

async function watchIdle(signal: AbortSignal) {
  if ((await idlePermission()) !== 'granted' || signal.aborted) return;
  try {
    const detector = new (idleApi()!)();
    detector.addEventListener('change', () => {
      const locked = detector.screenState === 'locked';
      const idle = locked || detector.userState === 'idle';
      const before = idleSince;
      idleSince = idle ? idleSince ?? serverNow() - (locked ? 0 : AWAY_AFTER_MS) : null;
      if ((before ?? null) !== idleSince) void beat();
    });
    await detector.start({ threshold: AWAY_AFTER_MS, signal });
    idleSince = null;
  } catch {
    idleSince = undefined;
  }
}

// ─── Sign of life ─────────────────────────────────────────────────────────────

function beat() {
  if (!state.timer || !isRunning(state.timer) || state.busy) return;
  return call({ action: 'touch', idleSince, ...session() });
}

/** Runs once, from the widget that is on every page. */
export function useTimerConnection() {
  const { timer } = useWorkTimer();
  const running = !!timer && isRunning(timer);

  useEffect(() => {
    channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('injaazh-work-timer');
    if (channel) channel.onmessage = () => void loadTimer();
    void loadTimer().then(beat);
    return () => {
      channel?.close();
      channel = null;
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const stop = new AbortController();
    watching = stop.signal;
    void watchIdle(stop.signal);
    const id = setInterval(() => void beat(), HEARTBEAT_MS);
    const back = () => document.visibilityState === 'visible' && void beat();
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    // Browsers put quiet background tabs to sleep, but not while they hold a lock.
    navigator.locks
      ?.request('injaazh-work-timer', { mode: 'shared', signal: stop.signal }, () => new Promise<void>((done) => stop.signal.addEventListener('abort', () => done())))
      .catch(() => {});
    return () => {
      stop.abort();
      watching = null;
      idleSince = undefined;
      clearInterval(id);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('online', back);
    };
  }, [running]);
}

export const openQuestion = (t: TimerView | null) => (t ? unanswered(t)[0] ?? null : null);
