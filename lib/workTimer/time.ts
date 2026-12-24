/**
 * The rules of the work timer, without database or browser, so they can be tested on their own.
 *
 * A timer is a list of stretches of real time ("segments"). Nothing is counted second by second:
 * the total is always worked out from start and end, so sleeping tabs, other apps or a closed
 * browser cannot slow it down. Taking time out means cutting a piece from the segments. Time away
 * works that way today, and a deleted screenshot can do the same later.
 */

export interface Segment {
  start: number;
  /** null while it is still running */
  end: number | null;
}

export interface Away {
  from: number;
  to: number;
  /** idle: nobody touched the computer. closed: the ERP heard nothing (tab closed, computer asleep or offline). */
  kind: 'idle' | 'closed';
  answer: 'kept' | 'removed' | null;
}

export interface TimerState {
  segments: Segment[];
  away: Away[];
  /** Set while the computer is reported idle. */
  idleSince: number | null;
  /** Last sign of life from an open ERP tab. */
  lastSeenAt: number;
  endedAt: number | null;
}

/** What the browser gets: the state plus what is being worked on, and the server's clock. */
export interface TimerView extends TimerState {
  /** Pictures of the screen belong to this session. */
  pictures: boolean;
  lastPictureAt: number | null;
  sessionId: string;
  project: string;
  task: string;
  hourlyRate: number;
  billable: boolean;
  timeZone: string;
}

/** Shorter breaks are never asked about. */
export const AWAY_AFTER_MS = 10 * 60_000;
export const HEARTBEAT_MS = 60_000;
/** A session longer than this is pointed out, it is usually a forgotten timer. */
export const LONG_SESSION_MS = 10 * 3_600_000;
/** Pictures of the screen: at a random moment in this range, so they cannot be prepared for. */
export const PICTURE_EVERY_MS: [number, number] = [4 * 60_000, 6 * 60_000];
/** What one picture stands for at most. Deleting it takes that stretch out of the time. */
export const PICTURE_COVERS_MS = 7 * 60_000;
/** Pictures and their files are gone after this. */
export const PICTURE_KEEP_DAYS = 30;
export const DEFAULT_TIME_ZONE = 'Asia/Dhaka';
export const NO_PROJECT = 'General';

// ─── Segments ─────────────────────────────────────────────────────────────────

/** Takes [from, to] out of the segments. */
export function cutSegments(segments: Segment[], from: number, to: number): Segment[] {
  if (to <= from) return segments;
  return segments.flatMap((s) => {
    const end = s.end ?? Infinity;
    if (to <= s.start || from >= end) return [s];
    const parts: Segment[] = [];
    if (from > s.start) parts.push({ start: s.start, end: from });
    if (to < end) parts.push({ start: to, end: s.end });
    return parts;
  });
}

export const isRunning = (t: TimerState) => t.endedAt === null && t.segments.some((s) => s.end === null);
export const isPaused = (t: TimerState) => t.endedAt === null && !isRunning(t);
export const unanswered = (t: TimerState) => t.away.filter((a) => a.answer === null);

/** Until when an open stretch counts. Time nobody vouched for waits until the person answers. */
function countedUntil(t: TimerState, now: number): number {
  if (t.idleSince !== null) return t.idleSince;
  return now - t.lastSeenAt > AWAY_AFTER_MS ? t.lastSeenAt : now;
}

/** Closed stretches of time that count at this moment. */
export function countedSegments(t: TimerState, now: number): { start: number; end: number }[] {
  const until = countedUntil(t, now);
  const closed = t.segments
    .map((s) => ({ start: s.start, end: s.end ?? Math.max(s.start, until) }))
    .filter((s) => s.end > s.start);
  return unanswered(t).reduce<Segment[]>((acc, a) => cutSegments(acc, a.from, a.to), closed) as { start: number; end: number }[];
}

export const sumMs = (segments: { start: number; end: number }[]) => segments.reduce((n, s) => n + (s.end - s.start), 0);
export const countedSeconds = (t: TimerState, now: number) => Math.floor(sumMs(countedSegments(t, now)) / 1000);

// ─── What can happen to a timer ───────────────────────────────────────────────

export type TimerEvent =
  /** idleSince: a time when the computer is idle, null when someone is there, undefined when the tab cannot tell. */
  | { type: 'touch'; idleSince?: number | null }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'answer'; from: number; keep: boolean }
  /** A deleted picture takes its minutes along. */
  | { type: 'cut'; from: number; to: number }
  | { type: 'end' };

export const newTimerState = (now: number): TimerState => ({
  segments: [{ start: now, end: null }],
  away: [],
  idleSince: null,
  lastSeenAt: now,
  endedAt: null,
});

/** Someone is back: a long silence or idle stretch becomes a question. */
function settle(t: TimerState, now: number): TimerState {
  const open = t.segments.find((s) => s.end === null);
  if (!open) return { ...t, idleSince: null, lastSeenAt: now };
  const silent = now - t.lastSeenAt > AWAY_AFTER_MS;
  if (t.idleSince === null && !silent) return { ...t, lastSeenAt: now };
  const from = Math.max(open.start, t.idleSince ?? t.lastSeenAt);
  const away: Away[] =
    now - from > AWAY_AFTER_MS ? [...t.away, { from, to: now, kind: t.idleSince !== null ? 'idle' : 'closed', answer: null }] : t.away;
  return { ...t, away, idleSince: null, lastSeenAt: now };
}

export function applyEvent(t: TimerState, event: TimerEvent, now: number): TimerState {
  if (event.type === 'cut') return { ...t, segments: cutSegments(t.segments, event.from, Math.min(event.to, now)) };
  if (t.endedAt !== null) return t;
  switch (event.type) {
    case 'touch': {
      if (event.idleSince === undefined) {
        // This tab cannot tell. Another one may have reported the computer as idle, so leave that.
        return t.idleSince !== null ? { ...t, lastSeenAt: now } : settle(t, now);
      }
      if (event.idleSince === null) return settle(t, now);
      const open = t.segments.find((s) => s.end === null);
      if (!open) return { ...t, lastSeenAt: now };
      const silentFrom = now - t.lastSeenAt > AWAY_AFTER_MS ? t.lastSeenAt : now;
      const since = t.idleSince ?? Math.max(open.start, Math.min(event.idleSince, silentFrom, now));
      return { ...t, idleSince: since, lastSeenAt: now };
    }
    case 'pause': {
      const s = settle(t, now);
      return { ...s, segments: s.segments.map((x) => (x.end === null ? { ...x, end: now } : x)) };
    }
    case 'resume':
      if (isRunning(t)) return settle(t, now);
      return { ...t, segments: [...t.segments, { start: now, end: null }], idleSince: null, lastSeenAt: now };
    case 'answer': {
      const item = t.away.find((a) => a.from === event.from && a.answer === null);
      if (!item) return t;
      return {
        ...t,
        away: t.away.map((a) => (a === item ? { ...a, answer: event.keep ? 'kept' : 'removed' } : a)),
        segments: event.keep ? t.segments : cutSegments(t.segments, item.from, item.to),
      };
    }
    case 'end': {
      const s = settle(t, now);
      // An open question has to be answered first, otherwise the total would be a guess.
      if (unanswered(s).length) return s;
      return { ...s, segments: s.segments.map((x) => (x.end === null ? { ...x, end: now } : x)), endedAt: now };
    }
  }
}

export const nextPictureIn = (random = Math.random()) => Math.round(PICTURE_EVERY_MS[0] + random * (PICTURE_EVERY_MS[1] - PICTURE_EVERY_MS[0]));

/** The stretch of work a picture stands for: since the one before, or since this stretch of work began. */
export function pictureStretch(t: TimerState, takenAt: number, previousAt: number | null): { from: number; to: number } {
  const open = t.segments.find((s) => s.end === null);
  return { from: Math.min(takenAt, Math.max(open?.start ?? takenAt, previousAt ?? 0, takenAt - PICTURE_COVERS_MS)), to: takenAt };
}

// ─── Days ─────────────────────────────────────────────────────────────────────

export function safeTimeZone(tz: unknown): string {
  if (typeof tz !== 'string' || !tz || tz.length > 60) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function parts(ms: number, tz: string): Record<string, number> {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    formatters.set(tz, f);
  }
  return Object.fromEntries(f.formatToParts(ms).map((p) => [p.type, Number(p.value)]));
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Calendar day (YYYY-MM-DD) of a moment, where the person is. */
export function dayKey(ms: number, tz: string): string {
  const p = parts(ms, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** 24-hour clock time, the format Timesheets stores. */
export function clockTime(ms: number, tz: string): string {
  const p = parts(ms, tz);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export const isDayKey = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);

export const addDays = (key: string, n: number) => new Date(Date.parse(`${key}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Monday to Sunday, like the rest of Timesheets. */
export function weekDays(key: string): string[] {
  const dow = new Date(`${key}T00:00:00Z`).getUTCDay();
  const monday = addDays(key, dow === 0 ? -6 : 1 - dow);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

function startOfDay(key: string, tz: string): number {
  const utc = Date.parse(`${key}T00:00:00Z`);
  const offset = (ms: number) => {
    const p = parts(ms, tz);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms;
  };
  return utc - offset(utc - offset(utc));
}

export interface DayPart {
  day: string;
  segments: { start: number; end: number }[];
  seconds: number;
}

/** Splits work at midnight, so work past 12 AM lands on the right day. */
export function splitByDay(segments: { start: number; end: number }[], tz: string): DayPart[] {
  const byDay = new Map<string, { start: number; end: number }[]>();
  for (const s of segments) {
    let start = s.start;
    while (start < s.end) {
      const day = dayKey(start, tz);
      const end = Math.min(s.end, startOfDay(addDays(day, 1), tz));
      byDay.set(day, [...(byDay.get(day) || []), { start, end }]);
      start = end;
    }
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, segs]) => ({ day, segments: segs, seconds: Math.round(sumMs(segs) / 1000) }));
}

/** Milliseconds that the counted segments share with time away that the person chose to keep. */
export function keptAwayMs(segments: { start: number; end: number }[], away: Away[]): number {
  return away
    .filter((a) => a.answer === 'kept')
    .reduce((n, a) => n + segments.reduce((m, s) => m + Math.max(0, Math.min(s.end, a.to) - Math.max(s.start, a.from)), 0), 0);
}

// ─── Text ─────────────────────────────────────────────────────────────────────

export function stopwatch(seconds: number): string {
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
}

export function hoursMinutes(seconds: number): string {
  const mins = Math.round(seconds / 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}
