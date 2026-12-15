import crypto from 'crypto';
import connectToDatabase from '@/lib/mongodb';
import RateLimit from '@/models/RateLimit';

/**
 * Fixed-window rate limiter stored in MongoDB.
 *
 * Works across multiple server instances and restarts without an extra service
 * (no Redis needed on Hostinger). Buckets expire automatically through a TTL index.
 * Keys are hashed so emails and IPs are not stored in clear text.
 */

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

function hashKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex');
}

/**
 * The limiter fails open: if its own database calls fail, the request is allowed and the
 * error is logged. Login itself still needs the database, so this never bypasses
 * authentication; it only avoids locking everyone out because of a limiter problem.
 */
async function failOpen<T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.error(`[rateLimit] ${label} failed, allowing request:`, (err as Error)?.message || err);
    return fallback;
  }
}

const ALLOW: RateLimitResult = { allowed: true, remaining: 0, retryAfterSec: 0 };

/** Counts one attempt for `key` and reports whether it is still within `limit` per `windowSec`. */
export function hitRateLimit(key: string, limit: number, windowSec: number): Promise<RateLimitResult> {
  return failOpen('hit', () => hitRateLimitUnsafe(key, limit, windowSec), ALLOW);
}

async function hitRateLimitUnsafe(key: string, limit: number, windowSec: number): Promise<RateLimitResult> {
  await connectToDatabase();
  const hashed = hashKey(key);
  const now = new Date();
  const newExpiry = new Date(now.getTime() + windowSec * 1000);

  // Start a fresh window if the previous one has ended but the TTL monitor has not removed it yet.
  await RateLimit.updateOne({ key: hashed, expiresAt: { $lte: now } }, { $set: { count: 0, expiresAt: newExpiry } });

  let doc;
  try {
    doc = await RateLimit.findOneAndUpdate(
      { key: hashed },
      { $inc: { count: 1 }, $setOnInsert: { expiresAt: newExpiry } },
      { upsert: true, new: true }
    ).lean<{ count: number; expiresAt: Date }>();
  } catch (err: unknown) {
    // Two concurrent first hits can race on the unique index; the retry then updates the existing bucket.
    if ((err as { code?: number })?.code !== 11000) throw err;
    doc = await RateLimit.findOneAndUpdate({ key: hashed }, { $inc: { count: 1 } }, { new: true }).lean<{
      count: number;
      expiresAt: Date;
    }>();
  }

  const count = doc?.count ?? 1;
  const expiresAt = doc?.expiresAt ? new Date(doc.expiresAt) : newExpiry;
  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    retryAfterSec: Math.max(1, Math.ceil((expiresAt.getTime() - now.getTime()) / 1000)),
  };
}

/** Reports whether `key` has already used up `limit` attempts, without counting a new one. */
export function checkRateLimit(key: string, limit: number): Promise<RateLimitResult> {
  return failOpen('check', () => checkRateLimitUnsafe(key, limit), ALLOW);
}

async function checkRateLimitUnsafe(key: string, limit: number): Promise<RateLimitResult> {
  await connectToDatabase();
  const now = new Date();
  const doc = await RateLimit.findOne({ key: hashKey(key), expiresAt: { $gt: now } }).lean<{
    count: number;
    expiresAt: Date;
  }>();
  if (!doc) return { allowed: true, remaining: limit, retryAfterSec: 0 };
  return {
    allowed: doc.count < limit,
    remaining: Math.max(0, limit - doc.count),
    retryAfterSec: Math.max(1, Math.ceil((new Date(doc.expiresAt).getTime() - now.getTime()) / 1000)),
  };
}

/** Clears the bucket for `key`, e.g. after a successful login. */
export function clearRateLimit(key: string): Promise<void> {
  return failOpen(
    'clear',
    async () => {
      await connectToDatabase();
      await RateLimit.deleteOne({ key: hashKey(key) });
    },
    undefined
  );
}

/** Best-effort client IP from proxy headers (Hostinger, Vercel and most reverse proxies set these). */
export function getClientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim() || 'unknown';
  return headers.get('x-real-ip')?.trim() || headers.get('cf-connecting-ip')?.trim() || 'unknown';
}

export function formatRetryAfter(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  return minutes <= 1 ? 'a minute' : `${minutes} minutes`;
}

/** Limits shared by the web login (server action) and the mobile login API. */
export const LOGIN_LIMITS = {
  /** Failed password attempts per account before it is temporarily locked. */
  failuresPerEmail: 5,
  /** All login attempts per IP address. */
  attemptsPerIp: 20,
  windowSec: 15 * 60,
} as const;

/**
 * Every AI request is a paid provider call. All AI features (chat and AI actions)
 * share one budget per user: 30 requests per 10 minutes.
 */
export async function checkAiRateLimit(userId: string): Promise<{ allowed: boolean; retryAfterSec: number; message: string }> {
  const result = await hitRateLimit(`ai:user:${userId}`, 30, 10 * 60);
  return {
    allowed: result.allowed,
    retryAfterSec: result.retryAfterSec,
    message: result.allowed ? '' : `AI request limit reached. Please try again in ${formatRetryAfter(result.retryAfterSec)}.`,
  };
}
