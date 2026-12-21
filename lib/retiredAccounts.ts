/**
 * Accounts that may no longer sign in. Kept free of database and Node imports so the
 * proxy (edge runtime) can use it as well as the server code.
 *
 * demo@injaazh.com was a public "1-click demo" viewer whose password was printed on the
 * login page; anyone could read every record with it. It is refused at sign-in, and
 * sessions issued to it before it was retired are ignored.
 */
const RETIRED_EMAILS = new Set(['demo@injaazh.com']);

export function isRetiredDemoAccount(email: unknown): boolean {
  return typeof email === 'string' && RETIRED_EMAILS.has(email.trim().toLowerCase());
}
