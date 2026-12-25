/**
 * Injaazh's own details as clients see them on documents.
 * Change them here once. Saved invoices and proposals keep the address they were made with.
 */
export const COMPANY = {
  name: 'Injaazh Global',
  email: 'hello@injaazh.com',
  website: 'www.injaazh.com',
  address: 'Hazi Akbar Ali Super Market, 3rd Floor, Pabna Sadar, Pabna 6600, Bangladesh',
} as const;

/** Who writes and from where, in one line. It stands under every cold mail, as US law asks. */
export const POSTAL_LINE = `${COMPANY.name}, ${COMPANY.address}`;
