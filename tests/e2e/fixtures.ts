import { readFileSync } from 'fs';

/**
 * Shared E2E test data. These accounts exist only in the throwaway E2E database.
 * Passwords are generated fresh by seed.ts on every run (never stored in git)
 * and handed to the browser tests through a gitignored file.
 */
export const E2E_USERS = {
  editor: { name: 'E2E Editor', email: 'e2e-editor@injaazh.test', role: 'editor' },
  owner: { name: 'E2E Owner', email: 'e2e-owner@injaazh.test', role: 'owner' },
  viewer: { name: 'E2E Viewer', email: 'e2e-viewer@injaazh.test', role: 'viewer' },
} as const;

export const E2E_PROJECT = 'E2E Sample Website';

export type E2ERole = keyof typeof E2E_USERS;

export const CREDENTIALS_FILE = 'tests/e2e/.auth/credentials.json';

export function readSeededPasswords(): Record<E2ERole, string> {
  try {
    return JSON.parse(readFileSync(CREDENTIALS_FILE, 'utf8'));
  } catch {
    throw new Error(`${CREDENTIALS_FILE} not found. Run "npm run test:e2e:seed" first.`);
  }
}

export const E2E_PROSPECT = {
  id: 'E2E-PROSPECT-1',
  company: 'E2E Arctic Air HVAC',
  businessEmail: 'owner@e2e-arctic.test',
};

/** The invented mail account of the ERP. mail-mock.mjs answers for it. */
const MAIL_PORT = Number(process.env.E2E_PORT || 3100) + 97;
export const E2E_MAIL = {
  address: 'hello@e2e-studio.test',
  web: `http://127.0.0.1:${MAIL_PORT}`,
  smtpPort: MAIL_PORT + 1000,
  imapPort: MAIL_PORT + 2000,
};

/** Invented daily expenses: one in the 7-day view, one only in the 30-day view, one older than both. */
export const E2E_EXPENSES = [
  { description: 'E2E tea for the team', amount: 120, category: 'Food & Dining', paymentMethod: 'Cash', daysAgo: 0 },
  { description: 'E2E office chair', amount: 6000, category: 'Office Supplies', paymentMethod: 'Cash', daysAgo: 15 },
  { description: 'E2E old internet bill', amount: 900, category: 'Utilities', paymentMethod: 'Mobile Banking', daysAgo: 45 },
];

/** Invented LinkedIn leads: invited, but without a follow-up date. */
export const E2E_LEADS = ['Alex Sample', 'Bo Sample', 'Casey Sample'].map((contactName, i) => ({
  id: `E2E-LEAD-${i + 1}`,
  contactName,
  company: `E2E Realty ${i + 1}`,
  followUpMessage: `Hi ${contactName.split(' ')[0]}, thanks for connecting.`,
}));

/** An invented client for the SEO reports. */
export const E2E_SEO = { slug: 'sample-bakery', clientName: 'Ana Sample', clientCompany: 'Sample Bakery', clientEmail: 'ana@e2e-bakery.test', url: 'https://bakery.example.test' };

/**
 * E2E must never run against the real database: only a local MongoDB whose
 * database name contains "e2e" or "test" is accepted.
 */
export function assertLocalDatabase(uri: string | undefined) {
  if (!uri) throw new Error('MONGODB_URI is not set. E2E needs a local throwaway MongoDB (see tests/e2e/README.md).');
  if (uri.startsWith('mongodb+srv://')) throw new Error('Refusing to use an Atlas (mongodb+srv) database for E2E.');
  const authority = uri.replace(/^mongodb:\/\//, '').split('/')[0];
  const hosts = authority.split('@').pop()!.split(',').map((h) => h.split(':')[0]);
  if (!hosts.every((h) => ['localhost', '127.0.0.1', 'mongo', 'mongodb'].includes(h))) {
    throw new Error(`Refusing to use a non-local database (${hosts.join(', ')}) for E2E.`);
  }
  const dbName = (uri.split('/')[3] || '').split('?')[0];
  if (!/e2e|test/i.test(dbName)) throw new Error('The E2E database name must contain "e2e" or "test".');
}

export const STORAGE = {
  editor: 'tests/e2e/.auth/editor.json',
  owner: 'tests/e2e/.auth/owner.json',
  viewer: 'tests/e2e/.auth/viewer.json',
};
