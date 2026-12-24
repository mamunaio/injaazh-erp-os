import crypto from 'crypto';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import TimeLog from '@/models/TimeLog';
import WorkPicture from '@/models/WorkPicture';
import WorkTimer from '@/models/WorkTimer';
import { pictureStore, type StoredFile } from './pictureStore';
import { TimerError, changeTimer, discardTimer, getTimer, startTimer, stateOf, isMissingReason, stopTimer, timerEvent, type MissingReason, type StartInput, type StopResult } from './server';
import { PICTURE_COVERS_MS, PICTURE_EVERY_MS, PICTURE_KEEP_DAYS, countedSeconds, cutSegments, dayKey, isPaused, isRunning, pictureStretch, safeTimeZone, sumMs, unanswered, type TimerView } from './time';

export const MAX_PICTURE_BYTES = 2 * 1024 * 1024;
const MAX_THUMB_BYTES = 100 * 1024;
const DAY_MS = 86_400_000;

/** What the browser shows right after taking one. */
export type SavedPicture = Pick<PictureInfo, 'id' | 'takenAt' | 'task' | 'seconds' | 'kind'>;

export interface PictureInfo {
  id: string;
  takenAt: number;
  project: string;
  task: string;
  /** seconds this picture stands for */
  seconds: number;
  deleted: boolean;
  /** Taken because work began or ended. One of a start stands for the time until the next one. */
  kind?: 'start' | 'stop';
}

/** Looks at the file itself, not at what the browser calls it. */
function imageType(b: Buffer): 'image/webp' | 'image/jpeg' | null {
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  return null;
}

const oldest = (now: number) => new Date(now - PICTURE_KEEP_DAYS * DAY_MS);

/** The browser may go on without a last picture then. */
export class UnusablePicture extends TimerError {}

type Files = { full: Buffer; thumb: Buffer };

function usable({ full, thumb }: Files): { type: string; thumbType: string } {
  const [type, thumbType] = [imageType(full), imageType(thumb)];
  if (!type || !thumbType || full.length > MAX_PICTURE_BYTES || thumb.length > MAX_THUMB_BYTES) throw new UnusablePicture('This is not a usable picture.');
  return { type, thumbType };
}

const dropFiles = (saved: StoredFile[]) => Promise.allSettled(saved.map((f) => pictureStore()?.remove(f)));

/** Both files or none. */
async function storeFiles(userId: string, day: string, files: Files): Promise<StoredFile[]> {
  const store = pictureStore();
  if (!store) throw new TimerError('Pictures are not set up.');
  const { type, thumbType } = usable(files);
  const base = `pictures/${userId}/${day}/${crypto.randomUUID()}`;
  const ext = (t: string) => (t === 'image/webp' ? 'webp' : 'jpg');
  // At the same time, because someone may be waiting for it.
  const tries = await Promise.allSettled([
    store.put(`${base}.${ext(type)}`, files.full, type),
    store.put(`${base}-small.${ext(thumbType)}`, files.thumb, thumbType),
  ]);
  const saved = tries.flatMap((t) => (t.status === 'fulfilled' ? [t.value] : []));
  const failed = tries.find((t) => t.status === 'rejected');
  if (!failed) return saved;
  await dropFiles(saved);
  throw failed.reason;
}

async function createPicture(
  timer: { userId: string; sessionId: string; project: string; task: string },
  p: { takenAt: number; day: string; from: number; to: number; kind?: 'start' | 'stop' },
  files: Files,
  [full, thumb]: StoredFile[]
): Promise<SavedPicture> {
  const row = await WorkPicture.create({
    userId: timer.userId, sessionId: timer.sessionId, project: timer.project, task: timer.task,
    ...p, takenAt: new Date(p.takenAt), from: new Date(p.from), to: new Date(p.to),
    bytes: files.full.length + files.thumb.length, full, thumb,
  });
  return { id: row._id.toString(), takenAt: p.takenAt, task: timer.task, seconds: Math.round((p.to - p.from) / 1000), ...(p.kind ? { kind: p.kind } : {}) };
}

/** Saves a picture of the running session. The server says when it was taken. */
export async function savePicture(userId: string, sessionId: string, full: Buffer, thumb: Buffer, now = Date.now()): Promise<SavedPicture> {
  if (!pictureStore()) throw new TimerError('Pictures are not set up.');
  usable({ full, thumb });
  await connectToDatabase();
  const doc: any = await WorkTimer.findById(userId).lean();
  if (!doc || doc.sessionId !== sessionId || !isRunning(stateOf(doc))) throw new TimerError('No timer is running.');
  const previous = doc.lastPictureAt ? new Date(doc.lastPictureAt).getTime() : null;
  // Takes the turn before anything is uploaded, so two tabs cannot save the same moment twice.
  const turn = await WorkTimer.updateOne(
    { _id: doc._id, sessionId, $or: [{ lastPictureAt: null }, { lastPictureAt: { $lte: new Date(now - PICTURE_EVERY_MS[0] + 60_000) } }] },
    { $set: { lastPictureAt: new Date(now), pictures: true } }
  );
  if (!turn.matchedCount) throw new TimerError('A picture was just taken.');

  let saved: StoredFile[] = [];
  try {
    const day = dayKey(now, doc.timeZone);
    saved = await storeFiles(userId, day, { full, thumb });
    const picture = await createPicture({ ...doc, userId }, { takenAt: now, day, ...pictureStretch(stateOf(doc), now, previous) }, { full, thumb }, saved);
    void cleanUp(now).catch((err) => console.error('Picture clean-up:', err));
    return picture;
  } catch (err) {
    // Nothing half saved, and the browser may try again at once.
    await WorkTimer.updateOne({ _id: doc._id, sessionId }, { $set: { lastPictureAt: previous === null ? null : new Date(previous) } });
    await dropFiles(saved);
    throw err;
  }
}

// ─── The picture at the beginning and at the end ──────────────────────────────

export type PictureAction = 'start' | 'resume' | 'pause' | 'stop';
export const isPictureAction = (v: unknown): v is PictureAction => typeof v === 'string' && ['start', 'resume', 'pause', 'stop'].includes(v);

export interface ActionResult {
  timer: TimerView | null;
  picture?: SavedPicture;
  result?: StopResult;
}

/**
 * Work begins and ends with a picture. Starting and resuming only happen once it is saved. Pausing
 * and stopping save it first. When the screen is not shared any more, or the storage does not answer,
 * they go on without it (actWithoutPicture), so that nobody loses time or has to wait.
 */
export async function actWithPicture(userId: string, action: PictureAction, input: StartInput & { sessionId?: unknown }, files: Files, now = Date.now()): Promise<ActionResult> {
  usable(files);
  await connectToDatabase();
  const mark = (sessionId: string) => WorkTimer.updateOne({ _id: userId, sessionId }, { $set: { lastPictureAt: new Date(now) } });

  if (action === 'start') {
    if (await WorkTimer.findById(userId).lean()) throw new TimerError('A timer is already running. Stop it first.');
    const day = dayKey(now, safeTimeZone(input.timeZone));
    const saved = await storeFiles(userId, day, files);
    let timer: TimerView | null = null;
    try {
      timer = await startTimer(userId, { ...input, pictures: true }, now);
      const picture = await createPicture({ ...timer, userId }, { takenAt: now, day, from: now, to: now, kind: 'start' }, files, saved);
      await mark(timer.sessionId);
      return { timer: await getTimer(userId), picture };
    } catch (err) {
      if (timer) await discardTimer(userId, timer.sessionId);
      await dropFiles(saved);
      throw err;
    }
  }

  const sessionId = typeof input.sessionId === 'string' ? input.sessionId : '';
  const before = await getTimer(userId);
  if (!before || before.sessionId !== sessionId) throw new TimerError('This timer is not running any more.');
  const day = dayKey(now, before.timeZone);

  if (action === 'resume') {
    if (!isPaused(before)) return { timer: before };
    const saved = await storeFiles(userId, day, files);
    try {
      const picture = await createPicture({ ...before, userId }, { takenAt: now, day, from: now, to: now, kind: 'start' }, files, saved);
      await mark(sessionId);
      return { timer: await timerEvent(userId, sessionId, { type: 'resume' }, now), picture };
    } catch (err) {
      await dropFiles(saved);
      throw err;
    }
  }

  // Someone is there to press the button, so a long silence becomes a question first.
  const timer = isRunning(before) ? await timerEvent(userId, sessionId, { type: 'touch', idleSince: null }, now) : before;
  if (action === 'stop' && timer && unanswered(timer).length) return { timer, result: { status: 'question', timer } };
  // A pause ended with a picture already.
  if (!timer || !isRunning(timer)) return action === 'stop' ? finish(userId, sessionId, now) : { timer };

  const openSince = (t: TimerView) => t.segments.find((s) => s.end === null)?.start;
  const saved = await storeFiles(userId, day, files);
  let picture: SavedPicture;
  try {
    // The browser does not wait long. It may have ended this work without the picture by now.
    const still = await getTimer(userId);
    if (still?.sessionId !== sessionId || openSince(still) !== openSince(timer)) {
      await dropFiles(saved);
      return { timer: still };
    }
    picture = await createPicture({ ...timer, userId }, { takenAt: now, day, ...pictureStretch(timer, now, timer.lastPictureAt), kind: 'stop' }, files, saved);
  } catch (err) {
    await dropFiles(saved);
    throw err;
  }
  await mark(sessionId);
  if (action === 'pause') return { timer: await timerEvent(userId, sessionId, { type: 'pause' }, now), picture };
  const done = await finish(userId, sessionId, now);
  return done.result?.status === 'saved' ? { ...done, picture } : done;
}

async function finish(userId: string, sessionId: string, now: number, missing?: MissingReason): Promise<ActionResult> {
  let result = await stopTimer(userId, sessionId, now, missing);
  if (result.status === 'none') {
    // Stopped a moment ago, and the browser did not hear about it.
    const logs = await TimeLog.find({ userId, sessionId, source: 'timer' }).lean();
    if (logs.length) result = { status: 'saved', logs: JSON.parse(JSON.stringify(logs)) };
  }
  // No time was saved, so there is nothing its pictures belong to.
  if (result.status === 'too-short') await deleteSessionPictures(userId, sessionId);
  return { result, timer: result.status === 'question' ? result.timer : result.status === 'none' ? await getTimer(userId) : null };
}

/** The same actions without a picture. Refused where one is needed, unless there is a reason that the owner then sees. */
export async function actWithoutPicture(userId: string, action: PictureAction, input: StartInput & { sessionId?: unknown; missing?: unknown }, now = Date.now()): Promise<ActionResult> {
  if (action === 'start') {
    if (pictureStore()) throw new TimerError('A screenshot is needed to start. Use Chrome or Edge on a computer.');
    return { timer: await startTimer(userId, input, now) };
  }
  const sessionId = typeof input.sessionId === 'string' ? input.sessionId : '';
  await connectToDatabase();
  const doc: any = await WorkTimer.findById(userId).lean();
  const wanted = !!doc?.pictures && doc.sessionId === sessionId;
  const needed = wanted && !!pictureStore();
  if (action === 'resume') {
    if (needed && isPaused(stateOf(doc))) throw new TimerError('A screenshot is needed to go on. Use Chrome or Edge on a computer.');
    return { timer: await timerEvent(userId, sessionId, { type: 'resume' }, now) };
  }
  let missing: MissingReason | undefined;
  if (wanted && isRunning(stateOf(doc))) {
    missing = isMissingReason(input.missing) ? input.missing : needed ? undefined : 'failed';
    if (!missing) throw new TimerError('A screenshot is needed first.');
  }
  if (action === 'stop') return finish(userId, sessionId, now, missing);
  if (missing) await WorkTimer.updateOne({ _id: userId, sessionId }, { $set: { missingPicture: missing } });
  return { timer: await timerEvent(userId, sessionId, { type: 'pause' }, now) };
}

/** How far the picture of a start reaches. */
const untilNext = (p: any, next: any, now: number) =>
  Math.min(new Date(next?.takenAt ?? now).getTime(), new Date(p.from).getTime() + PICTURE_COVERS_MS);

export async function listPictures(userId: string, day: string, now = Date.now()): Promise<PictureInfo[]> {
  if (!mongoose.Types.ObjectId.isValid(userId)) return [];
  await connectToDatabase();
  void cleanUp(now).catch((err) => console.error('Picture clean-up:', err));
  const rows: any[] = await WorkPicture.find({ userId, day, takenAt: { $gt: oldest(now) } }).sort({ takenAt: 1 }).lean();
  return rows.map((p, i) => ({
    id: p._id.toString(),
    takenAt: new Date(p.takenAt).getTime(),
    project: p.project,
    task: p.task,
    seconds: Math.round(((p.kind === 'start' ? untilNext(p, rows.slice(i + 1).find((n) => n.sessionId === p.sessionId), now) : new Date(p.to).getTime()) - new Date(p.from).getTime()) / 1000),
    deleted: !!p.deletedAt,
    ...(p.kind ? { kind: p.kind } : {}),
  }));
}

/** The picture, for its own person or for the owner. Anyone else gets the same answer as for one that does not exist. */
export async function readPicture(id: string, viewer: { id: string; isOwner: boolean }, size: 'full' | 'thumb', now = Date.now()) {
  const store = pictureStore();
  if (!store || !mongoose.Types.ObjectId.isValid(id)) return null;
  await connectToDatabase();
  const p: any = await WorkPicture.findById(id).lean();
  if (!p || p.deletedAt || !p[size]?.key || new Date(p.takenAt) <= oldest(now)) return null;
  if (!viewer.isOwner && p.userId.toString() !== viewer.id) return null;
  const body = await store.get(p[size]);
  return body ? { body, type: imageType(body) ?? 'application/octet-stream', takenAt: new Date(p.takenAt) } : null;
}

/** People delete their own pictures only, and the time goes with it. */
export async function deletePicture(id: string, userId: string, now = Date.now()): Promise<{ removedSeconds: number } | null> {
  if (!mongoose.Types.ObjectId.isValid(id)) return null;
  await connectToDatabase();
  const p: any = await WorkPicture.findOneAndUpdate({ _id: id, userId, deletedAt: null }, { $set: { deletedAt: new Date(now) } }).lean();
  if (!p) return null;
  let removedSeconds: number;
  try {
    const next = p.kind === 'start' ? await WorkPicture.findOne({ sessionId: p.sessionId, takenAt: { $gt: p.takenAt } }).sort({ takenAt: 1 }).lean() : null;
    const to = p.kind === 'start' ? untilNext(p, next, now) : new Date(p.to).getTime();
    removedSeconds = await cutTime(userId, p.sessionId, new Date(p.from).getTime(), to, now);
  } catch (err) {
    await WorkPicture.updateOne({ _id: id }, { $set: { deletedAt: null } });
    throw err;
  }
  // If the storage does not answer now, the clean-up tries again.
  await removeFiles(p).catch((err) => console.error('Picture delete:', err));
  return { removedSeconds };
}

/** Takes a stretch out of the running timer, or out of the entries it became. */
async function cutTime(userId: string, sessionId: string, from: number, to: number, now: number): Promise<number> {
  const before: any = await WorkTimer.findOne({ _id: userId, sessionId }).lean();
  const after = await changeTimer(userId, sessionId, { type: 'cut', from, to }, now);
  if (after && before && !after.endedAt) return Math.max(0, countedSeconds(stateOf(before), now) - countedSeconds(stateOf(after), now));

  let removed = 0;
  const logs: any[] = await TimeLog.find({ userId, sessionId }).lean();
  for (const l of logs) {
    const segments = (l.segments || []).map((s: any) => ({ start: new Date(s.start).getTime(), end: new Date(s.end).getTime() }));
    const left = cutSegments(segments, from, to) as { start: number; end: number }[];
    const seconds = Math.round((sumMs(segments) - sumMs(left)) / 1000);
    if (seconds <= 0) continue;
    removed += seconds;
    const durationSeconds = Math.max(0, (l.durationSeconds || 0) - seconds);
    if (durationSeconds === 0) await TimeLog.deleteOne({ _id: l._id, userId });
    else {
      await TimeLog.updateOne(
        { _id: l._id, userId },
        { $set: { durationSeconds, trackedSeconds: Math.max(0, (l.trackedSeconds || 0) - seconds), segments: left.map((s) => ({ start: new Date(s.start), end: new Date(s.end) })) } }
      );
    }
  }
  return removed;
}

async function removeFiles(p: any): Promise<void> {
  const store = pictureStore();
  if (!store) return;
  for (const size of ['full', 'thumb'] as const) if (p[size]?.key) await store.remove(p[size]);
  await WorkPicture.updateOne({ _id: p._id }, { $unset: { full: 1, thumb: 1 } });
}

/** A discarded session leaves nothing behind: its pictures count as expired from now on. */
export async function deleteSessionPictures(userId: string, sessionId: string): Promise<void> {
  const res = await WorkPicture.updateMany({ userId, sessionId }, { $set: { deletedAt: new Date(), takenAt: new Date(0) } });
  if (res.matchedCount) await cleanUp(Date.now(), true).catch((err) => console.error('Picture clean-up:', err));
}

let lastCleanUp = 0;

/**
 * Deletes what is older than 30 days, and files whose deletion did not go through. Runs with
 * normal use, at most once an hour, so it needs no scheduled job. Older pictures cannot be opened
 * even before it ran.
 */
export async function cleanUp(now = Date.now(), force = false): Promise<number> {
  if (!force && now - lastCleanUp < 3_600_000) return 0;
  lastCleanUp = now;
  if (!pictureStore()) return 0;
  await connectToDatabase();
  const expired: any[] = await WorkPicture.find({ takenAt: { $lte: oldest(now) } }).sort({ takenAt: 1 }).limit(300).lean();
  for (const p of expired) {
    await removeFiles(p);
    await WorkPicture.deleteOne({ _id: p._id });
  }
  const leftovers: any[] = await WorkPicture.find({ deletedAt: { $gt: new Date(0) }, 'full.key': { $exists: true } }).limit(100).lean();
  for (const p of leftovers) await removeFiles(p);
  return expired.length;
}
