import connectDB from '@/lib/mongodb';
import { AiKey } from '@/models/AiKey';
import type { FailureKind } from './chat';
import type { AiProvider } from './models';

/** The AI keys saved under Settings: which one to use next, and what is left for today. */

export interface UsableKey {
  /** Empty for the key from the environment. */
  id: string;
  provider: AiProvider;
  apiKey: string;
  modelId?: string;
  /** It failed the last time. */
  troubled?: boolean;
}

/** After a refusal a key is left alone this long, then it gets another chance. */
const PAUSE_MS: Partial<Record<FailureKind, number>> = { credit: 6 * 3_600_000, key: 3_600_000 };
const paused = (k: any) => !!k.pausedUntil && new Date(k.pausedUntil).getTime() > Date.now();

export const usableKey = (k: any): UsableKey => ({ id: k._id.toString(), provider: k.provider, apiKey: k.apiKey, modelId: k.modelId || undefined, troubled: !!k.lastProblem });

async function startNewDay() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  await AiKey.updateMany(
    { $or: [{ lastResetDate: { $lt: today } }, { lastResetDate: { $exists: false } }] },
    { $set: { sentToday: 0, lastResetDate: new Date() } }
  );
}

const withRoom = { isActive: true, $expr: { $lt: ['$sentToday', '$dailyLimit'] } };

/**
 * Takes a key that still has room today and counts one use. Without an order of preference it picks
 * any of them at random. The key in the environment comes last, when the saved ones are used up.
 */
export async function takeKey(exclude: string[] = [], prefer?: AiProvider[]): Promise<UsableKey | null> {
  await connectDB();
  await startNewDay();
  const keys = ((await AiKey.find({ ...withRoom, _id: { $nin: exclude.filter(Boolean) } })) as any[]).filter((k) => !paused(k));
  if (!keys.length) {
    const apiKey = process.env.GEMINI_API_KEY;
    return apiKey && !exclude.includes('') ? { id: '', provider: 'gemini', apiKey } : null;
  }
  const rank = (k: any) => (prefer?.includes(k.provider) ? prefer.indexOf(k.provider) : 99);
  const best = prefer ? Math.min(...keys.map(rank)) : 99;
  const pool = prefer ? keys.filter((k) => rank(k) === best) : keys;
  const key = pool[Math.floor(Math.random() * pool.length)];
  await countUse(key._id.toString());
  return usableKey(key);
}

/** One question can take several requests to the same key. */
export async function countUse(id: string, n = 1): Promise<void> {
  if (id) await AiKey.findByIdAndUpdate(id, { $inc: { sentToday: n } });
}

/**
 * The use is not counted. A key that is refused or has no credit pauses and is tried again later, since
 * credit comes back and providers answer that way for passing reasons too. The reason shows in Settings.
 */
export async function keyFailed(id: string, kind: FailureKind): Promise<void> {
  if (!id) return;
  await AiKey.findByIdAndUpdate(id, {
    $inc: { sentToday: -1 },
    $set: { lastProblem: kind, lastProblemAt: new Date(), ...(PAUSE_MS[kind] ? { pausedUntil: new Date(Date.now() + PAUSE_MS[kind]!) } : {}) },
  });
}

/** ownModelGone: it answered with another model than the one saved with it, which Settings then says. */
export async function keyWorked(key: UsableKey, ownModelGone = false): Promise<void> {
  if (key.id && ownModelGone) await AiKey.findByIdAndUpdate(key.id, { $set: { lastProblem: 'model', lastProblemAt: new Date() }, $unset: { pausedUntil: 1 } });
  else if (key.id && key.troubled) await AiKey.findByIdAndUpdate(key.id, { $unset: { lastProblem: 1, lastProblemAt: 1, pausedUntil: 1 } });
}

export interface KeyStatus {
  /** off: there are keys, all switched off. paused: all that are on were refused a short while ago. */
  state: 'ready' | 'used-up' | 'paused' | 'off' | 'none';
  /** Provider that the next question will most likely go to. */
  provider?: AiProvider;
  left?: number;
}

export async function keyStatus(prefer: AiProvider[]): Promise<KeyStatus> {
  await connectDB();
  await startNewDay();
  const active: any[] = await AiKey.find({ isActive: true }).select('provider sentToday dailyLimit pausedUntil').lean();
  const awake = active.filter((k) => !paused(k));
  const open = awake.filter((k) => k.sentToday < k.dailyLimit);
  if (open.length) {
    const first = [...open].sort((a, b) => prefer.indexOf(a.provider) - prefer.indexOf(b.provider))[0];
    return { state: 'ready', provider: first.provider, left: open.reduce((n, k) => n + k.dailyLimit - k.sentToday, 0) };
  }
  if (process.env.GEMINI_API_KEY) return { state: 'ready', provider: 'gemini' };
  if (awake.length) return { state: 'used-up' };
  if (active.length) return { state: 'paused' };
  return { state: (await AiKey.exists({})) ? 'off' : 'none' };
}
