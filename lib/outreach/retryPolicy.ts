/**
 * Retry rules for outreach delivery.
 *
 * Temporary problems (timeouts, rate limits, 4xx SMTP replies, 5xx API errors)
 * are retried with growing delays; permanent ones fail right away.
 */

export const MAX_SEND_ATTEMPTS = 4; // first try + 3 retries
const BACKOFF_MINUTES = [5, 30, 120];

/** Delay before retry number `attempt` (1-based count of failed attempts so far). */
export function retryDelayMs(attempt: number): number {
  const idx = Math.min(Math.max(attempt, 1), BACKOFF_MINUTES.length) - 1;
  return BACKOFF_MINUTES[idx] * 60_000;
}

export function shouldRetry(attemptsSoFar: number, isTransient: boolean | undefined): boolean {
  return Boolean(isTransient) && attemptsSoFar < MAX_SEND_ATTEMPTS;
}

const TRANSIENT_CODES = new Set([
  'ETIMEDOUT',
  'ECONNRESET',
  'ECONNREFUSED',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EAI_AGAIN',
  'ESOCKET',
  'ECONNECTION',
  'EDNS',
]);

/** Classifies a thrown SMTP/network error. */
export function isTransientSmtpError(err: { code?: string; responseCode?: number; message?: string }): boolean {
  if (typeof err?.responseCode === 'number') {
    return err.responseCode >= 400 && err.responseCode < 500;
  }
  if (err?.code && TRANSIENT_CODES.has(err.code)) return true;
  const causeCode = (err as any)?.cause?.code;
  if (causeCode && TRANSIENT_CODES.has(causeCode)) return true;
  return /timed? ?out|temporar|try again|rate limit|too many|fetch failed|network|socket hang up/i.test(err?.message || '');
}

/** Classifies an HTTP API provider response status. */
export function isTransientHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}
