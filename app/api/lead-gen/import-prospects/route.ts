import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { createProspect, getProspects } from '@/lib/leadGenStore';
import { planProspectImport } from '@/lib/leadGen/prospectImport';
import { historyOf } from '@/lib/outreach/audience';
import { findSuppressed } from '@/lib/outreach/suppression';
import { requireApiWriteAuth } from '@/lib/auth';

/** Addresses that must not get a first mail, with the reason shown for the row. */
async function blockedAddresses(emails: string[]): Promise<Map<string, string>> {
  const [suppressed, history] = await Promise.all([findSuppressed(emails), historyOf(emails)]);
  return new Map([
    ...[...history.keys()].map((email) => [email, 'Already written to from the ERP.'] as const),
    ...[...suppressed].map((email) => [email, 'On the do-not-email list.'] as const),
  ]);
}

export async function POST(req: Request) {
  try {
    const auth = await requireApiWriteAuth(req);
    if ('errorResponse' in auth) return auth.errorResponse;

    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const wb = XLSX.read(buffer, { type: 'buffer' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    // __rowNum__ is the row's place in the sheet, counted from 0 and unaffected by blank rows.
    const rows = XLSX.utils
      .sheet_to_json<Record<string, unknown> & { __rowNum__: number }>(sheet)
      .map((cells) => ({ row: cells.__rowNum__ + 1, cells }));

    // The first pass leaves the rows whose address is worth looking up.
    const existing = await getProspects();
    const emails = planProspectImport(rows, existing).toAdd.map(({ prospect }) => prospect.businessEmail.toLowerCase()).filter(Boolean);
    const { toAdd, skipped } = planProspectImport(rows, existing, await blockedAddresses(emails));

    let count = 0;
    for (const { row, prospect } of toAdd) {
      try {
        await createProspect(prospect);
        count++;
      } catch (error) {
        skipped.push({ row, name: prospect.contactName || prospect.company, reason: (error as Error).message });
      }
    }
    skipped.sort((a, b) => a.row - b.row);

    return NextResponse.json({ success: true, count, skipped });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
