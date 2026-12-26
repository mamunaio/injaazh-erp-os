import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import mongoose from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import { requireApiOwnerAuth } from '@/lib/auth';
import { deleteFile, readFile, saveFile } from '@/lib/fileStorage';
import { RECEIPT_MAX_BYTES, receiptName, receiptType, type ExpenseReceipt } from '@/lib/receipts';
import { DailyExpense } from '@/models/DailyExpense';

/**
 * The receipt of one daily expense. Expenses are the owner's private data, so all of this is for
 * the owner only. The file is found through its expense, never by an id of its own.
 */

type Context = { params: Promise<{ id: string }> };

const fail = (error: string, status: number) => NextResponse.json({ success: false, error }, { status });

const refreshPages = () => {
  try {
    revalidatePath('/daily-expenses');
    revalidatePath('/daily-expenses/archive');
  } catch {}
};

/** A photo is shown by an <img>, which does not mind that it is sent as a download. Only a PDF can be opened by itself (?open=1). */
export async function GET(req: Request, { params }: Context) {
  const auth = await requireApiOwnerAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return fail('Receipt not found', 404);
    await connectToDatabase();
    const expense = await DailyExpense.findById(id).select('receipt').lean();
    const file = expense?.receipt && (await readFile(expense.receipt.fileId, 'receipts'));
    if (!expense?.receipt || !file) return fail('Receipt not found', 404);

    const open = file.contentType === 'application/pdf' && new URL(req.url).searchParams.has('open');
    const name = expense.receipt.name;
    const asciiName = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
    const encodedName = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        'Content-Type': file.contentType,
        'Content-Length': String(file.buffer.length),
        'Content-Disposition': `${open ? 'inline' : 'attachment'}; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
        'X-Content-Type-Options': 'nosniff',
        // The PDF viewer of a browser does not start in a sandbox.
        'Content-Security-Policy': open ? "default-src 'none'; style-src 'unsafe-inline'" : "sandbox; default-src 'none'",
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    console.error('Error reading a receipt:', error);
    return fail('The receipt could not be loaded.', 500);
  }
}

/** Adds the receipt, or replaces the one that is there. */
export async function PUT(req: Request, { params }: Context) {
  const auth = await requireApiOwnerAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return fail('Expense not found', 404);
    // The form around the file needs a little room of its own.
    if (Number(req.headers.get('content-length')) > RECEIPT_MAX_BYTES + 64 * 1024) return fail('The receipt can be up to 5 MB.', 413);

    const form = await req.formData().catch(() => null);
    const file = form?.get('file');
    if (!(file instanceof File) || !file.size) return fail('No file arrived.', 400);
    if (file.size > RECEIPT_MAX_BYTES) return fail('The receipt can be up to 5 MB.', 413);

    const buffer = Buffer.from(await file.arrayBuffer());
    const type = receiptType(buffer);
    if (!type) return fail('This file cannot be used. Choose a JPG, PNG, WebP or PDF.', 400);

    await connectToDatabase();
    if (!(await DailyExpense.exists({ _id: id }))) return fail('Expense not found', 404);

    const name = receiptName(file.name, type);
    const stored = await saveFile(buffer, name, type, { expenseId: id }, 'receipts');
    const receipt: ExpenseReceipt = { fileId: stored.id, name, type, size: stored.size };
    // Gives back the expense as it was, so the old file is only removed once the new one is in place.
    const before = await DailyExpense.findByIdAndUpdate(id, { $set: { receipt } }).catch(async (error) => {
      await deleteFile(stored.id, 'receipts');
      throw error;
    });
    if (!before) {
      await deleteFile(stored.id, 'receipts');
      return fail('Expense not found', 404);
    }
    if (before.receipt?.fileId) await deleteFile(before.receipt.fileId, 'receipts');
    refreshPages();
    return NextResponse.json({ success: true, receipt });
  } catch (error) {
    console.error('Error saving a receipt:', error);
    return fail('The receipt could not be saved.', 500);
  }
}

export async function DELETE(req: Request, { params }: Context) {
  const auth = await requireApiOwnerAuth(req);
  if ('errorResponse' in auth) return auth.errorResponse;

  try {
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return fail('Expense not found', 404);
    await connectToDatabase();
    const before = await DailyExpense.findByIdAndUpdate(id, { $unset: { receipt: 1 } });
    if (!before) return fail('Expense not found', 404);
    if (before.receipt?.fileId) await deleteFile(before.receipt.fileId, 'receipts');
    refreshPages();
    return NextResponse.json({ success: true, receipt: null });
  } catch (error) {
    console.error('Error removing a receipt:', error);
    return fail('The receipt could not be removed.', 500);
  }
}
