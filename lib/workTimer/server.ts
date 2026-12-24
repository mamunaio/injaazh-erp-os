import crypto from 'crypto';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import DailyTask from '@/models/DailyTask';
import { Project } from '@/models/Project';
import { SystemSettings } from '@/models/SystemSettings';
import TimeLog from '@/models/TimeLog';
import User from '@/models/User';
import WorkTimer from '@/models/WorkTimer';
import WorkPicture from '@/models/WorkPicture';
import { pictureStore } from './pictureStore';
import {
  NO_PROJECT, addDays, applyEvent, clockTime, countedSeconds, countedSegments, dayKey, isPaused, keptAwayMs, newTimerState,
  safeTimeZone, splitByDay, weekDays, DEFAULT_TIME_ZONE, AWAY_AFTER_MS, PICTURE_KEEP_DAYS,
  type TimerEvent, type TimerState, type TimerView,
} from './time';

/** Shown to the person as it is. */
export class TimerError extends Error {}

const ms = (d: any): number | null => (d ? new Date(d).getTime() : null);

export function stateOf(doc: any): TimerState {
  return {
    segments: (doc.segments || []).map((s: any) => ({ start: ms(s.start)!, end: ms(s.end) })),
    away: (doc.away || []).map((a: any) => ({ from: ms(a.from)!, to: ms(a.to)!, kind: a.kind, answer: a.answer ?? null })),
    idleSince: ms(doc.idleSince),
    lastSeenAt: ms(doc.lastSeenAt)!,
    endedAt: ms(doc.endedAt),
  };
}

function viewOf(doc: any): TimerView {
  return {
    ...stateOf(doc),
    // Without storage there is nothing to take, also for a timer that began with it.
    pictures: !!doc.pictures && !!pictureStore(),
    lastPictureAt: ms(doc.lastPictureAt),
    sessionId: doc.sessionId,
    project: doc.project,
    task: doc.task,
    hourlyRate: doc.hourlyRate,
    billable: doc.billable,
    timeZone: doc.timeZone,
  };
}

const toDb = (t: TimerState) => ({
  segments: t.segments.map((s) => ({ start: new Date(s.start), end: s.end === null ? null : new Date(s.end) })),
  away: t.away.map((a) => ({ ...a, from: new Date(a.from), to: new Date(a.to) })),
  idleSince: t.idleSince === null ? null : new Date(t.idleSince),
  lastSeenAt: new Date(t.lastSeenAt),
  endedAt: t.endedAt === null ? null : new Date(t.endedAt),
});

export async function getTimer(userId: string): Promise<TimerView | null> {
  await connectToDatabase();
  const doc = await WorkTimer.findById(userId).lean();
  return doc ? viewOf(doc) : null;
}

/** Applies one event. Tried again when another tab changed the timer in between. */
export async function changeTimer(userId: string, sessionId: string, event: TimerEvent, now: number): Promise<any | null> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const doc: any = await WorkTimer.findById(userId).lean();
    if (!doc || doc.sessionId !== sessionId) return null;
    const next = applyEvent(stateOf(doc), event, now);
    const res = await WorkTimer.updateOne({ _id: doc._id, sessionId, rev: doc.rev }, { $set: { ...toDb(next), rev: doc.rev + 1 } });
    if (res.matchedCount) return { ...doc, ...toDb(next), rev: doc.rev + 1 };
  }
  throw new TimerError('The timer changed in another tab. Please try again.');
}

export async function timerEvent(userId: string, sessionId: string, event: TimerEvent, now = Date.now()): Promise<TimerView | null> {
  await connectToDatabase();
  const doc = await changeTimer(userId, sessionId, event, now);
  return doc ? viewOf(doc) : getTimer(userId);
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

/** The person's own rate for a project, then the project's, then their default. Same order as Timesheets. */
async function rateFor(userId: string, project: string, projectRate?: number): Promise<number> {
  const [own, fallback]: any[] = await Promise.all([
    SystemSettings.findOne({ key: `project_hourly_rates_${userId}` }).lean(),
    SystemSettings.findOne({ key: `default_hourly_rate_${userId}` }).lean(),
  ]);
  const saved = own?.value?.[project];
  if (typeof saved === 'number' && saved >= 0) return saved;
  if (typeof projectRate === 'number' && projectRate > 0) return projectRate;
  return typeof fallback?.value === 'number' && fallback.value >= 0 ? fallback.value : 25;
}

export interface StartInput {
  project?: unknown;
  projectId?: unknown;
  task?: unknown;
  billable?: unknown;
  timeZone?: unknown;
  /** false when this device cannot share its screen */
  pictures?: unknown;
}

export async function startTimer(userId: string, input: StartInput, now = Date.now()): Promise<TimerView> {
  await connectToDatabase();
  let project = clean(input.project, 200);
  const task = clean(input.task, 300);
  if (!project) throw new TimerError('Choose a project first.');
  if (!task) throw new TimerError('Write what you are working on.');

  const dbProject: any =
    typeof input.projectId === 'string' && mongoose.Types.ObjectId.isValid(input.projectId)
      ? await Project.findById(input.projectId).select('_id title hourlyRate').lean()
      : null;
  if (dbProject?.title) project = dbProject.title.trim();

  const doc = {
    _id: userId,
    sessionId: crypto.randomUUID(),
    project,
    ...(dbProject ? { projectId: dbProject._id } : {}),
    task,
    hourlyRate: await rateFor(userId, project, dbProject?.hourlyRate),
    billable: typeof input.billable === 'boolean' ? input.billable : project !== NO_PROJECT,
    timeZone: safeTimeZone(input.timeZone),
    pictures: input.pictures === true && !!pictureStore(),
    lastPictureAt: null,
    ...toDb(newTimerState(now)),
    rev: 0,
  };
  try {
    await WorkTimer.create(doc);
  } catch (err: any) {
    if (err?.code === 11000) throw new TimerError('A timer is already running. Stop it first.');
    throw err;
  }
  return viewOf(doc);
}

export async function renameTask(userId: string, sessionId: string, task: unknown): Promise<TimerView | null> {
  await connectToDatabase();
  const name = clean(task, 300);
  if (!name) throw new TimerError('Write what you are working on.');
  await WorkTimer.updateOne({ _id: userId, sessionId }, { $set: { task: name } });
  return getTimer(userId);
}

export async function discardTimer(userId: string, sessionId: string): Promise<void> {
  await connectToDatabase();
  await WorkTimer.deleteOne({ _id: userId, sessionId });
}

/** The same session and day always give the same id, so saving twice cannot count the time twice. */
const entryId = (sessionId: string, day: string) => crypto.createHash('sha256').update(`${sessionId}:${day}`).digest('hex').slice(0, 24);

/** device: it cannot share its screen. not-shared: the sharing had ended. failed: the picture could not be taken or saved. */
const MISSING_REASONS = ['device', 'not-shared', 'failed'] as const;
export type MissingReason = (typeof MISSING_REASONS)[number];
export const isMissingReason = (v: unknown): v is MissingReason => MISSING_REASONS.includes(v as MissingReason);

export type StopResult =
  | { status: 'saved'; logs: any[] }
  | { status: 'too-short' }
  | { status: 'question'; timer: TimerView }
  | { status: 'none' };

/** Stops the timer and saves one time entry per calendar day. Safe to call again after a failure. */
export async function stopTimer(userId: string, sessionId: string, now = Date.now(), missing?: MissingReason): Promise<StopResult> {
  await connectToDatabase();
  const doc = await changeTimer(userId, sessionId, { type: 'end' }, now);
  if (!doc) return { status: 'none' };
  const state = stateOf(doc);
  if (state.endedAt === null) return { status: 'question', timer: viewOf(doc) };

  const days = splitByDay(countedSegments(state, state.endedAt), doc.timeZone);
  const total = days.reduce((n, d) => n + d.seconds, 0);
  if (total < 60) {
    await WorkTimer.deleteOne({ _id: userId, sessionId });
    return { status: 'too-short' };
  }

  const logs: any[] = [];
  for (const d of days.filter((x) => x.seconds > 0)) {
    const _id = entryId(sessionId, d.day);
    const kept = Math.round(keptAwayMs(d.segments, state.away) / 1000);
    try {
      await TimeLog.create({
        _id,
        userId,
        project: doc.project,
        ...(doc.projectId ? { projectId: doc.projectId } : {}),
        task: doc.task,
        date: new Date(`${d.day}T00:00:00.000Z`),
        day: d.day,
        startTime: clockTime(d.segments[0].start, doc.timeZone),
        endTime: clockTime(d.segments[d.segments.length - 1].end, doc.timeZone),
        durationSeconds: d.seconds,
        trackedSeconds: d.seconds,
        ...(kept ? { keptAwaySeconds: kept } : {}),
        ...(missing || doc.missingPicture ? { missingPicture: missing || doc.missingPicture } : {}),
        hourlyRate: doc.hourlyRate,
        billable: doc.billable,
        source: 'timer',
        sessionId,
        segments: d.segments.map((s) => ({ start: new Date(s.start), end: new Date(s.end) })),
      });
    } catch (err: any) {
      if (err?.code !== 11000) throw err; // already saved by an earlier try
    }
    logs.push(await TimeLog.findById(_id).lean());
  }
  await WorkTimer.deleteOne({ _id: userId, sessionId });
  return { status: 'saved', logs: JSON.parse(JSON.stringify(logs)) };
}

// ─── What there is to choose from ─────────────────────────────────────────────

export interface TimerChoices {
  projects: { id?: string; name: string; active: boolean }[];
  tasks: string[];
  recent: { project: string; projectId?: string; task: string }[];
  /** A picture store is set up, so starting means sharing the screen. */
  pictures: boolean;
}

export async function timerChoices(userId: string): Promise<TimerChoices> {
  await connectToDatabase();
  const [dbProjects, logs, todo]: any[][] = await Promise.all([
    Project.find({}).sort({ updatedAt: -1 }).select('_id title status').lean(),
    TimeLog.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(200).select('project projectId task').lean(),
    DailyTask.find({ userId, completed: false }).sort({ createdAt: -1 }).limit(50).select('title').lean(),
  ]);

  const projects: TimerChoices['projects'] = [];
  const seen = new Set([NO_PROJECT.toLowerCase()]);
  const add = (name: string, active: boolean, id?: string) => {
    if (!name || seen.has(name.toLowerCase())) return;
    seen.add(name.toLowerCase());
    projects.push({ id, name, active });
  };
  dbProjects.forEach((p) => add(p.title?.trim(), !['Completed', 'Cancelled'].includes(p.status), p._id.toString()));
  logs.forEach((l) => add(l.project?.trim(), false));

  const recent: TimerChoices['recent'] = [];
  const pairs = new Set<string>();
  const tasks = new Set<string>(todo.map((t) => t.title));
  for (const l of logs) {
    // Entries of the old corner timer have no real task name.
    if (!l.task || /^(Auto-tracked|Live tracked execution)/.test(l.task)) continue;
    tasks.add(l.task);
    const key = `${l.project} ${l.task}`.toLowerCase();
    if (recent.length < 3 && !pairs.has(key)) {
      pairs.add(key);
      recent.push({ project: l.project, projectId: l.projectId?.toString() ?? projects.find((p) => p.name === l.project)?.id, task: l.task });
    }
  }
  return { projects, tasks: [...tasks].slice(0, 80), recent, pictures: !!pictureStore() };
}

// ─── The whole team, for the owner ────────────────────────────────────────────

export type MemberStatus = 'working' | 'idle' | 'unseen' | 'paused' | 'off';

export interface TeamEntry {
  id: string;
  day: string;
  project: string;
  task: string;
  start: string;
  end: string;
  seconds: number;
  /** timer that is still on */
  live?: boolean;
  /** typed in by hand */
  manual?: boolean;
  /** saved by the timer, length changed afterwards */
  edited?: boolean;
  keptAwaySeconds?: number;
  /** no screenshot of a pause or of the stop, and why */
  missingPicture?: MissingReason;
}

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  status: MemberStatus;
  now?: { project: string; task: string; seconds: number; since: number; pictures: boolean; lastPictureAt: number | null };
  days: Record<string, number>;
  /** pictures per day that can still be opened, and how many the person deleted */
  pictures: Record<string, { count: number; deleted: number }>;
  entries: TeamEntry[];
}

export interface TeamTime {
  today: string;
  days: string[];
  members: TeamMember[];
  now: number;
  /** A picture store is set up. */
  pictures: boolean;
}

/** The role is read from the database, so a changed role counts at once. */
export async function isOwner(userId: string): Promise<boolean> {
  await connectToDatabase();
  const user: any = await User.findById(userId).select('role');
  return user?.role === 'owner';
}

/** Entries from before the shared timer have no day of their own. */
const dayOfLog = (l: any): string => l.day || dayKey(new Date(l.date).getTime(), DEFAULT_TIME_ZONE);

export async function teamTime(opts: { timeZone?: unknown; week?: string }, now = Date.now()): Promise<TeamTime> {
  await connectToDatabase();
  const today = dayKey(now, safeTimeZone(opts.timeZone));
  const days = weekDays(opts.week || today);
  const inWeek = new Set(days);

  const [users, logs, timers, pictures]: any[][] = await Promise.all([
    User.find({}).select('name role').lean(),
    TimeLog.find({ date: { $gte: new Date(`${addDays(days[0], -1)}T00:00:00Z`), $lte: new Date(`${addDays(days[6], 1)}T00:00:00Z`) } })
      .select('userId project task date day startTime endTime durationSeconds trackedSeconds keptAwaySeconds missingPicture source')
      .sort({ date: -1, startTime: -1 })
      .lean(),
    WorkTimer.find({}).lean(),
    WorkPicture.find({ day: { $in: days }, takenAt: { $gt: new Date(now - PICTURE_KEEP_DAYS * 86_400_000) } }).select('userId day deletedAt').lean(),
  ]);

  const members = new Map<string, TeamMember>(
    users.map((u) => [u._id.toString(), { id: u._id.toString(), name: u.name, role: u.role, status: 'off', days: {}, pictures: {}, entries: [] }])
  );
  const add = (m: TeamMember, e: TeamEntry) => {
    if (!inWeek.has(e.day)) return;
    m.entries.push(e);
    m.days[e.day] = (m.days[e.day] || 0) + e.seconds;
  };

  for (const p of pictures) {
    const m = members.get(p.userId.toString());
    if (!m) continue;
    const d = (m.pictures[p.day] ??= { count: 0, deleted: 0 });
    if (p.deletedAt) d.deleted++;
    else d.count++;
  }

  const savedIds = new Set(logs.map((l) => l._id.toString()));
  for (const t of timers) {
    const m = members.get(t._id.toString());
    if (!m) continue;
    const state = stateOf(t);
    const seconds = countedSeconds(state, now);
    m.status = isPaused(state) || state.endedAt !== null ? 'paused'
      : state.idleSince !== null ? 'idle'
      : now - state.lastSeenAt > AWAY_AFTER_MS ? 'unseen'
      : 'working';
    const lastEnd = state.segments[state.segments.length - 1]?.end;
    m.now = {
      project: t.project,
      task: t.task,
      seconds,
      since: m.status === 'idle' ? state.idleSince! : m.status === 'unseen' ? state.lastSeenAt : m.status === 'paused' ? lastEnd ?? state.lastSeenAt : state.segments[0]?.start ?? now,
      pictures: !!t.pictures,
      lastPictureAt: ms(t.lastPictureAt),
    };
    for (const d of splitByDay(countedSegments(state, now), t.timeZone)) {
      // A stop that failed halfway may have saved this day already.
      if (savedIds.has(entryId(t.sessionId, d.day))) continue;
      add(m, {
        id: `${t.sessionId}:${d.day}`,
        day: d.day,
        project: t.project,
        task: t.task,
        start: clockTime(d.segments[0].start, t.timeZone),
        end: clockTime(d.segments[d.segments.length - 1].end, t.timeZone),
        seconds: d.seconds,
        live: true,
        ...(t.missingPicture ? { missingPicture: t.missingPicture } : {}),
      });
    }
  }
  for (const l of logs) {
    const m = members.get(l.userId?.toString());
    if (!m) continue;
    add(m, {
      id: l._id.toString(),
      day: dayOfLog(l),
      project: l.project,
      task: l.task,
      start: l.startTime,
      end: l.endTime,
      seconds: l.durationSeconds || 0,
      ...(l.source === 'manual' ? { manual: true } : {}),
      ...(typeof l.trackedSeconds === 'number' && Math.abs(l.trackedSeconds - l.durationSeconds) > 60 ? { edited: true } : {}),
      ...(l.keptAwaySeconds ? { keptAwaySeconds: l.keptAwaySeconds } : {}),
      ...(l.missingPicture ? { missingPicture: l.missingPicture } : {}),
    });
  }

  const order: MemberStatus[] = ['working', 'idle', 'unseen', 'paused', 'off'];
  return {
    today,
    days,
    now,
    pictures: !!pictureStore(),
    members: [...members.values()]
      // Read-only accounts cannot track time.
      .filter((m) => m.role !== 'viewer' || m.entries.length > 0)
      .map((m) => ({ ...m, entries: m.entries.sort((a, b) => b.day.localeCompare(a.day) || Number(!!b.live) - Number(!!a.live) || b.start.localeCompare(a.start)) }))
      .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.name.localeCompare(b.name)),
  };
}

