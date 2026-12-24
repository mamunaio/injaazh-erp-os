import connectDB from '@/lib/mongodb';
import { AiKey } from '@/models/AiKey';
import type { AiProvider } from './models';

/** The AI keys saved under Settings: which one to use next, and what is left for today. */

export interface UsableKey {
  /** Empty for the key from the environment. */
  id: string;
  provider: AiProvider;
  apiKey: string;
  modelId?: string;
}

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
  const keys: any[] = await AiKey.find({ ...withRoom, _id: { $nin: exclude.filter(Boolean) } });
  if (!keys.length) {
    const apiKey = process.env.GEMINI_API_KEY;
    return apiKey && !exclude.includes('') ? { id: '', provider: 'gemini', apiKey } : null;
  }
  const rank = (k: any) => (prefer?.includes(k.provider) ? prefer.indexOf(k.provider) : 99);
  const best = prefer ? Math.min(...keys.map(rank)) : 99;
  const pool = prefer ? keys.filter((k) => rank(k) === best) : keys;
  const key = pool[Math.floor(Math.random() * pool.length)];
  await countUse(key._id.toString());
  return { id: key._id.toString(), provider: key.provider, apiKey: key.apiKey, modelId: key.modelId || undefined };
}

/** One question can take several requests to the same key. */
export async function countUse(id: string, n = 1): Promise<void> {
  if (id) await AiKey.findByIdAndUpdate(id, { $inc: { sentToday: n } });
}

/** A key without credit is switched off; for any other failure the use is not counted. */
export async function keyFailed(id: string, message: string, status?: number): Promise<void> {
  if (!id) return;
  if (status === 402 || /Insufficient Balance|requires more credits/.test(message) || (status === undefined && message.includes('402'))) await AiKey.findByIdAndUpdate(id, { $set: { isActive: false } });
  else await countUse(id, -1);
}

export interface KeyStatus {
  state: 'ready' | 'used-up' | 'none';
  /** Provider that the next question will most likely go to. */
  provider?: AiProvider;
  left?: number;
}

export async function keyStatus(prefer: AiProvider[]): Promise<KeyStatus> {
  await connectDB();
  await startNewDay();
  const active: any[] = await AiKey.find({ isActive: true }).select('provider sentToday dailyLimit').lean();
  const open = active.filter((k) => k.sentToday < k.dailyLimit);
  if (open.length) {
    const first = [...open].sort((a, b) => prefer.indexOf(a.provider) - prefer.indexOf(b.provider))[0];
    return { state: 'ready', provider: first.provider, left: open.reduce((n, k) => n + k.dailyLimit - k.sentToday, 0) };
  }
  if (process.env.GEMINI_API_KEY) return { state: 'ready', provider: 'gemini' };
  return { state: active.length ? 'used-up' : 'none' };
}
