/**
 * Seeds the throwaway E2E database: test users, one project, one Lead Gen prospect, a few LinkedIn leads,
 * a few daily expenses and a mail account that only exists in mail-mock.mjs.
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
import { CREDENTIALS_FILE, E2E_EXPENSES, E2E_LEADS, E2E_MAIL, E2E_PROJECT, E2E_PROSPECT, E2E_SEO, E2E_USERS, assertLocalDatabase, type E2ERole } from './fixtures';

async function main() {
  assertLocalDatabase(process.env.MONGODB_URI);

  const connectToDatabase = (await import('../../lib/mongodb')).default;
  const User = (await import('../../models/User')).default;
  const { LeadGenProspectModel } = await import('../../models/leadGen');
  const { Project } = await import('../../models/Project');
  const SeoProject = (await import('../../models/SeoProject')).default;
  const { SystemSettings } = await import('../../models/SystemSettings');
  const { DailyExpense } = await import('../../models/DailyExpense');
  const { OutreachSender, OutreachTemplate } = await import('../../models/outreach');
  const { encrypt } = await import('../../lib/encryption');
  const { getLeadGenFullState } = await import('../../lib/leadGenStore');
  const { seedFindLeads } = await import('./findLeadsSeed');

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

  await Project.create({ title: E2E_PROJECT, status: 'In Progress', hourlyRate: 40 });

  for (const { daysAgo, ...expense } of E2E_EXPENSES) {
    await DailyExpense.create({ ...expense, date: new Date(Date.now() - daysAgo * 86_400_000) });
  }

  await seedFindLeads();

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

  const invitedOn = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
  for (const lead of E2E_LEADS) {
    await LeadGenProspectModel.create({ ...lead, channel: 'linkedin', status: 'Invite sent', invitedOn, lastContact: invitedOn });
  }

  await OutreachSender.create({
    name: 'E2E mail account',
    email: E2E_MAIL.address,
    fromName: 'E2E Studio',
    providerType: 'smtp',
    smtpHost: '127.0.0.1',
    smtpPort: E2E_MAIL.smtpPort,
    smtpSecure: false,
    smtpUser: E2E_MAIL.address,
    smtpPass: encrypt('e2e-password'),
    imapEnabled: true,
    imapHost: '127.0.0.1',
    imapPort: E2E_MAIL.imapPort,
    imapSecure: false,
    minDelaySeconds: 5,
  });
  await OutreachTemplate.create({
    name: 'E2E price question',
    category: 'followup',
    subject: 'Prices',
    bodyHtml: '<p>Hi {{firstName|there}},</p><p>I will send the prices for {{company|you}} today.</p>',
  });

  // One client for SEO, with a report from before Dec 2026: it says Published, but a client must not see it.
  await SeoProject.create({
    ...E2E_SEO,
    docNumber: 'SEO-E2E-001',
    tasks: [{ taskId: 'SEO-001', task: 'Internal task words', status: 'Verified', doneProposedAction: 'Internal details' }],
    reports: [{ reportId: 'REP-OLD', sprintTitle: 'Sprint 01', executiveSummary: 'Old internal summary', status: 'Published' }],
  });
  // The ERP's own mail account, for letters to clients.
  await SystemSettings.create({ key: 'smtp', value: { host: '127.0.0.1', port: E2E_MAIL.smtpPort, user: 'erp', pass: encrypt('e2e-password'), fromName: 'E2E Studio', fromEmail: 'reports@e2e-studio.test' } });

  console.log(`Seeded ${Object.keys(E2E_USERS).length} users, 1 project, 1 prospect and ${E2E_LEADS.length} LinkedIn leads.`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err.message || err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
