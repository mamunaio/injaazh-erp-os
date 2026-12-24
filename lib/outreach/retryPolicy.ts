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

interface MailError {
  code?: string;
  command?: string;
  responseCode?: number;
  message?: string;
}

/** The mail server has nothing against the address, it refuses the mail or the account. */
const REFUSED = /\b5\.7\.\d+|spam|blocked|blacklist|block list|policy|reputation|relay|not authori[sz]ed|limit|quota/i;

/** The address does not exist. Only then may it go on the "Do not contact" list for good. */
export function isBadAddress(err: MailError): boolean {
  const message = err?.message || '';
  if (REFUSED.test(message) || senderProblemOf(err)) return false;
  return [550, 551, 553].includes(err?.responseCode || 0) || /user unknown|mailbox unavailable|does not exist|invalid recipient|no such user/i.test(message);
}

/**
 * Trouble with the mail account itself. The next person would fail in the same way, so nobody in the
 * campaign may be marked as failed for it: 'limit' waits for tomorrow, 'account' waits for a person.
 */
export function senderProblemOf(err: MailError): 'limit' | 'account' | undefined {
  const message = err?.message || '';
  const code = err?.responseCode || 0;
  if (/\b[45]\.4\.5\b|daily (?:user )?(?:sending )?(?:limit|quota)|(?:sending|message|mail) (?:limit|quota)|(?:limit|quota) (?:was |has been )?(?:exceeded|reached)/i.test(message)) {
    // "Quota exceeded" about one address means that person's mailbox is full.
    return err?.command === 'RCPT TO' && !/\b[45]\.4\.5\b|send|daily/i.test(message) ? undefined : 'limit';
  }
  if (err?.code === 'EAUTH' || [530, 534, 535].includes(code)) return 'account';
  if (err?.command === 'MAIL FROM' && code >= 500) return 'account';
  // Our own mail server calls the mail spam or against its rules. Going on would only make that worse.
  if (code >= 500 && /\b5\.7\.\d+/.test(message)) return 'account';
  return undefined;
}
