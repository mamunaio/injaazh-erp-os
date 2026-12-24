import crypto from 'crypto';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import TimeLog from '@/models/TimeLog';
import WorkPicture from '@/models/WorkPicture';
import WorkTimer from '@/models/WorkTimer';
import { pictureStore, type StoredFile } from './pictureStore';
import { TimerError, changeTimer, stateOf } from './server';
import { PICTURE_EVERY_MS, PICTURE_KEEP_DAYS, countedSeconds, cutSegments, dayKey, isRunning, pictureStretch, sumMs } from './time';

export const MAX_PICTURE_BYTES = 2 * 1024 * 1024;
const MAX_THUMB_BYTES = 100 * 1024;
const DAY_MS = 86_400_000;

/** What the browser shows right after taking one. */
export type SavedPicture = Pick<PictureInfo, 'id' | 'takenAt' | 'task' | 'seconds'>;

export interface PictureInfo {
  id: string;
  takenAt: number;
  project: string;
  task: string;
  /** seconds this picture stands for */
  seconds: number;
  deleted: boolean;
}

/** Looks at the file itself, not at what the browser calls it. */
function imageType(b: Buffer): 'image/webp' | 'image/jpeg' | null {
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  return null;
}

const oldest = (now: number) => new Date(now - PICTURE_KEEP_DAYS * DAY_MS);

/** Saves a picture of the running session. The server says when it was taken. */
export async function savePicture(userId: string, sessionId: string, full: Buffer, thumb: Buffer, now = Date.now()): Promise<SavedPicture> {
  const store = pictureStore();
  if (!store) throw new TimerError('Pictures are not set up.');
  const [type, thumbType] = [imageType(full), imageType(thumb)];
  if (!type || !thumbType || full.length > MAX_PICTURE_BYTES || thumb.length > MAX_THUMB_BYTES) throw new TimerError('This is not a usable picture.');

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

  const day = dayKey(now, doc.timeZone);
  const base = `pictures/${userId}/${day}/${crypto.randomUUID()}`;
  const ext = type === 'image/webp' ? 'webp' : 'jpg';
  const saved: StoredFile[] = [];
  const { from, to } = pictureStretch(stateOf(doc), now, previous);
  let id: string;
  try {
    saved.push(await store.put(`${base}.${ext}`, full, type));
    saved.push(await store.put(`${base}-small.${thumbType === 'image/webp' ? 'webp' : 'jpg'}`, thumb, thumbType));
    const row = await WorkPicture.create({
      userId, sessionId, project: doc.project, task: doc.task, takenAt: new Date(now), day, from: new Date(from), to: new Date(to),
      bytes: full.length + thumb.length, full: saved[0], thumb: saved[1],
    });
    id = row._id.toString();
  } catch (err) {
    // Nothing half saved, and the browser may try again at once.
    await WorkTimer.updateOne({ _id: doc._id, sessionId }, { $set: { lastPictureAt: previous === null ? null : new Date(previous) } });
    await Promise.allSettled(saved.map((f) => store.remove(f)));
    throw err;
  }
  void cleanUp(now).catch((err) => console.error('Picture clean-up:', err));
  return { id, takenAt: now, task: doc.task, seconds: Math.round((to - from) / 1000) };
}

export async function listPictures(userId: string, day: string, now = Date.now()): Promise<PictureInfo[]> {
  if (!mongoose.Types.ObjectId.isValid(userId)) return [];
  await connectToDatabase();
  void cleanUp(now).catch((err) => console.error('Picture clean-up:', err));
  const rows: any[] = await WorkPicture.find({ userId, day, takenAt: { $gt: oldest(now) } }).sort({ takenAt: 1 }).lean();
  return rows.map((p) => ({
    id: p._id.toString(),
    takenAt: new Date(p.takenAt).getTime(),
    project: p.project,
    task: p.task,
    seconds: Math.round((new Date(p.to).getTime() - new Date(p.from).getTime()) / 1000),
    deleted: !!p.deletedAt,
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
    removedSeconds = await cutTime(userId, p.sessionId, new Date(p.from).getTime(), new Date(p.to).getTime(), now);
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
