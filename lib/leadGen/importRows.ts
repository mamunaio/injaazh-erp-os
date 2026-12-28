import connectToDatabase from '@/lib/mongodb';
import { createProspect } from '@/lib/leadGenStore';
import { planProspectImport, type SkippedRow } from '@/lib/leadGen/prospectImport';
import { historyOf } from '@/lib/outreach/audience';
import { findSuppressed } from '@/lib/outreach/suppression';
import { LeadGenProspectModel } from '@/models/leadGen';
import type { Prospect } from '@/types/leadGen';

/** Addresses that must not get a first mail, with the reason shown for the row. */
export async function blockedAddresses(emails: string[]): Promise<Map<string, string>> {
  const [suppressed, history] = await Promise.all([findSuppressed(emails), historyOf(emails)]);
  return new Map([
    ...[...history.keys()].map((email) => [email, 'Already written to from the ERP.'] as const),
    ...[...suppressed].map((email) => [email, 'On the do-not-email list.'] as const),
  ]);
}

export async function savedProspects(): Promise<Prospect[]> {
  await connectToDatabase();
  return (await LeadGenProspectModel.find()
    .select({ _id: 0, channel: 1, company: 1, contactName: 1, linkedinUrl: 1, businessEmail: 1, website: 1 })
    .lean()) as unknown as Prospect[];
}

export type ImportRow = { row: number; cells: Record<string, unknown> };

/** Adds rows to Prospects, for a spreadsheet and for found leads alike, and says why a row was left out. */
export async function importRows(rows: ImportRow[]): Promise<{ added: { row: number; prospect: Prospect }[]; skipped: SkippedRow[] }> {
  // The first pass leaves the rows whose address is worth looking up.
  const existing = await savedProspects();
  const emails = planProspectImport(rows, existing).toAdd.map(({ prospect }) => prospect.businessEmail.toLowerCase()).filter(Boolean);
  const { toAdd, skipped } = planProspectImport(rows, existing, await blockedAddresses(emails));

  const added: { row: number; prospect: Prospect }[] = [];
  for (const { row, prospect } of toAdd) {
    try {
      added.push({ row, prospect: await createProspect(prospect) });
    } catch (error) {
      skipped.push({ row, name: prospect.contactName || prospect.company, reason: (error as Error).message });
    }
  }
  skipped.sort((a, b) => a.row - b.row);
  return { added, skipped };
}
