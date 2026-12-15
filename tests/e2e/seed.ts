/**
 * Seeds the throwaway E2E database: test users and one Lead Gen prospect.
 *
 * Refuses to run against anything but a local MongoDB, so it can never touch
 * the real (Atlas) database.
 *
 * Usage: MONGODB_URI=mongodb://127.0.0.1:27017/injaazh_e2e npm run test:e2e:seed
 */
import crypto from 'crypto';
import { mkdirSync, writeFileSync } from 'fs';
import { dirname } from 'path';
import mongoose from 'mongoose';
import { CREDENTIALS_FILE, E2E_PROSPECT, E2E_USERS, assertLocalDatabase, type E2ERole } from './fixtures';

async function main() {
  assertLocalDatabase(process.env.MONGODB_URI);

  const connectToDatabase = (await import('../../lib/mongodb')).default;
  const User = (await import('../../models/User')).default;
  const { LeadGenProspectModel } = await import('../../models/leadGen');
  const { getLeadGenFullState } = await import('../../lib/leadGenStore');

  await connectToDatabase();
  await mongoose.connection.db!.dropDatabase();

  // Fresh random passwords on every run, shared with the browser tests via a gitignored file.
  const passwords = {} as Record<E2ERole, string>;
  for (const [role, u] of Object.entries(E2E_USERS) as [E2ERole, (typeof E2E_USERS)[E2ERole]][]) {
    passwords[role] = crypto.randomBytes(18).toString('base64url');
    await User.create({ name: u.name, email: u.email, password: passwords[role], role: u.role });
  }
  mkdirSync(dirname(CREDENTIALS_FILE), { recursive: true });
  writeFileSync(CREDENTIALS_FILE, JSON.stringify(passwords), { mode: 0o600 });

  // Initialise Lead Gen defaults, then add a known prospect.
  await getLeadGenFullState();
  await LeadGenProspectModel.create({
    id: E2E_PROSPECT.id,
    company: E2E_PROSPECT.company,
    city: 'Austin',
    state: 'TX',
    website: 'https://e2e-arctic.test',
    businessEmail: E2E_PROSPECT.businessEmail,
    emailVerified: 'Yes',
    mapsRank: '4',
    reviewCount: 80,
    rating: 4.6,
    gap: 'No GBP posts',
    status: 'Verified',
    replyTag: 'None',
  });

  console.log(`Seeded ${Object.keys(E2E_USERS).length} users and 1 prospect.`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err.message || err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
