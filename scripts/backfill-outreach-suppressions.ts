/**
 * One-time backfill of the Outreach global suppression list.
 *
 * Adds addresses that unsubscribed or bounced before the list existed
 * (Outreach recipients + Lead Gen prospects tagged Unsubscribe / Suppressed),
 * and stops any queued campaign emails to them. Existing entries are never changed.
 *
 *   npx tsx scripts/backfill-outreach-suppressions.ts           # dry run: shows what would change
 *   npx tsx scripts/backfill-outreach-suppressions.ts --apply   # writes the changes
 *
 * Uses MONGODB_URI from the shell, or from .env.local / .env.
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

for (const fileName of ['.env.local', '.env']) {
  const envPath = join(process.cwd(), fileName);
  if (!existsSync(envPath)) continue;
  for (const line of readFileSync(envPath, 'utf-8').split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const [key, ...rest] = line.split('=');
    if (key && rest.length && !process.env[key.trim()]) {
      process.env[key.trim()] = rest.join('=').trim().replace(/^["']|["']$/g, '');
    }
  }
}

async function main() {
  const apply = process.argv.includes('--apply');
  const mongoose = (await import('mongoose')).default;
  const connectToDatabase = (await import('../lib/mongodb')).default;
  const { planSuppressionBackfill, applySuppressionBackfill, maskEmail } = await import('../lib/outreach/suppressionBackfill');

  await connectToDatabase();
  const dbName = mongoose.connection.db?.databaseName;
  console.log(`Database: ${dbName} (${apply ? 'APPLY' : 'dry run'})\n`);

  const plan = await planSuppressionBackfill();
  console.log(`To add to the suppression list: ${plan.toAdd.length}`);
  for (const [reason, n] of Object.entries(plan.byReason)) if (n) console.log(`  ${reason.padEnd(13)} ${n}`);
  console.log('  by source:');
  for (const [src, n] of Object.entries(plan.bySource)) console.log(`    ${src.padEnd(20)} ${n}`);
  console.log(`Already on the list (unchanged): ${plan.alreadySuppressed}`);
  console.log(`Queued campaign emails to these addresses that will be stopped: ${plan.queuedToStop}`);
  if (plan.toAdd.length) {
    console.log(`Examples: ${plan.toAdd.slice(0, 5).map((e) => `${maskEmail(e.email)} (${e.reason})`).join(', ')}`);
  }

  if (!apply) {
    console.log('\nDry run only. Nothing was changed. Re-run with --apply to write.');
  } else {
    const res = await applySuppressionBackfill(plan, 'backfill-script');
    console.log(`\nDone: ${res.added} added, ${res.stopped} queued email(s) stopped.`);
  }
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('Backfill failed:', err?.message || err);
  process.exit(1);
});
