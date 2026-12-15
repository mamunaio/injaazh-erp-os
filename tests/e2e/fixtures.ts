/** Shared E2E test data. These accounts exist only in the throwaway E2E database. */
export const E2E_USERS = {
  editor: { name: 'E2E Editor', email: 'e2e-editor@injaazh.test', password: 'E2e-Editor-Pass-2026!', role: 'editor' },
  viewer: { name: 'E2E Viewer', email: 'e2e-viewer@injaazh.test', password: 'E2e-Viewer-Pass-2026!', role: 'viewer' },
} as const;

export const E2E_PROSPECT = {
  id: 'E2E-PROSPECT-1',
  company: 'E2E Arctic Air HVAC',
  businessEmail: 'owner@e2e-arctic.test',
};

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
  viewer: 'tests/e2e/.auth/viewer.json',
};
