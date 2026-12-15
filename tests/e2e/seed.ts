/**
 * Seeds the throwaway E2E database: test users and one Lead Gen prospect.
 *
 * Refuses to run against anything but a local MongoDB, so it can never touch
 * the real (Atlas) database.
 *
 * Usage: MONGODB_URI=mongodb://127.0.0.1:27017/injaazh_e2e npm run test:e2e:seed
 */
import mongoose from 'mongoose';
import { E2E_PROSPECT, E2E_USERS, assertLocalDatabase } from './fixtures';

async function main() {
  assertLocalDatabase(process.env.MONGODB_URI);

  const connectToDatabase = (await import('../../lib/mongodb')).default;
  const User = (await import('../../models/User')).default;
  const { LeadGenProspectModel } = await import('../../models/leadGen');
  const { getLeadGenFullState } = await import('../../lib/leadGenStore');

  await connectToDatabase();
  await mongoose.connection.db!.dropDatabase();

  for (const u of Object.values(E2E_USERS)) {
    await User.create({ name: u.name, email: u.email, password: u.password, role: u.role });
  }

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
