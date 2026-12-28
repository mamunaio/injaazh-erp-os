import { NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { importRows } from '@/lib/leadGen/importRows';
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

    const { added, skipped } = await importRows(rows);
    return NextResponse.json({ success: true, count: added.length, skipped });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
