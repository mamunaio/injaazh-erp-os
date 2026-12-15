import crypto from 'crypto';

/**
 * Authorizes scheduled (cron) requests to /api/outreach/cron/*.
 *
 * The secret is accepted ONLY from the `Authorization: Bearer <CRON_SECRET>` header.
 * Query-string secrets (?secret=...) were removed because URLs end up in access logs,
 * proxy logs and browser history.
 *
 * Without CRON_SECRET, cron routes are open in development and closed in production.
 */
export function isAuthorizedCronRequest(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return process.env.NODE_ENV !== 'production';
  }

  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) return false;
  const provided = authHeader.slice(7).trim();

  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
