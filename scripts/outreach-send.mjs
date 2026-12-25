#!/usr/bin/env node
/**
 * Reads the Outreach mail accounts and sends the campaign mail that is due, by asking the running ERP.
 * Made for a job every 5 minutes inside the hosted app, where the address and CRON_SECRET are already set:
 *
 *   npm run outreach:send
 *
 * See docs/architecture/OUTREACH_CAMPAIGNS.md.
 */
const base = process.env.APP_URL || process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL;
const secret = process.env.CRON_SECRET;
if (!base || !secret) {
  console.error(`Nothing was sent: ${!base ? 'APP_URL' : 'CRON_SECRET'} is not set for this job.`);
  process.exit(1);
}

try {
  const res = await fetch(new URL('/api/outreach/cron/send', base), {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(280_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.success) throw new Error(`${res.status} ${body.error || ''}`.trim());
  // Numbers only: logs are no place for names or addresses.
  const { sent, bounced, failed, retried, suppressed, accountsRead, accountsNotRead } = body.data;
  console.log(JSON.stringify({ sent, bounced, failed, retried, suppressed, accountsRead, accountsNotRead }));
} catch (err) {
  console.error(`Outreach job failed: ${err.message}`);
  process.exit(1);
}
