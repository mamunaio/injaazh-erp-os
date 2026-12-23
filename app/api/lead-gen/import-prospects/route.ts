import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { createProspect, getProspects } from '@/lib/leadGenStore';
import { planProspectImport } from '@/lib/leadGen/prospectImport';
import { requireApiWriteAuth } from '@/lib/auth';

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

    const { toAdd, skipped } = planProspectImport(rows, await getProspects());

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
