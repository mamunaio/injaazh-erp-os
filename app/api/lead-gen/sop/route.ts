import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { requireApiAuth, requireApiWriteAuth } from '@/lib/auth';
import { LeadGenSopLogModel } from '@/models/leadGen/SopLog';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SOP_STEP_COUNT = 5;
const HISTORY_DAYS = 120;

/** GET /api/lead-gen/sop?from=YYYY-MM-DD → the signed-in user's checklist days since `from`. */
export async function GET(req: Request) {
  try {
    const auth = await requireApiAuth(req);
    if ('errorResponse' in auth) return auth.errorResponse;

    const from = new URL(req.url).searchParams.get('from');
    const fallbackFrom = new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString().slice(0, 10);
    const since = from && DATE_RE.test(from) ? from : fallbackFrom;

    await connectToDatabase();
    const days = await LeadGenSopLogModel.find({ userId: String(auth.user.id), date: { $gte: since } })
      .select({ _id: 0, date: 1, completed: 1 })
      .sort({ date: -1 })
      .limit(HISTORY_DAYS + 1)
      .lean();

    return NextResponse.json({ days });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

/** PUT /api/lead-gen/sop { date, completed } → saves the signed-in user's checklist for that day. */
export async function PUT(req: Request) {
  try {
    const auth = await requireApiWriteAuth(req);
    if ('errorResponse' in auth) return auth.errorResponse;

    const body = await req.json().catch(() => null);
    const date = body?.date;
    const completed = body?.completed;

    if (typeof date !== 'string' || !DATE_RE.test(date)) {
      return NextResponse.json({ error: 'date must be YYYY-MM-DD' }, { status: 400 });
    }
    if (
      !Array.isArray(completed) ||
      !completed.every((s: unknown) => Number.isInteger(s) && (s as number) >= 1 && (s as number) <= SOP_STEP_COUNT)
    ) {
      return NextResponse.json({ error: `completed must be step numbers 1-${SOP_STEP_COUNT}` }, { status: 400 });
    }

    const unique = [...new Set(completed as number[])].sort((a, b) => a - b);
    await connectToDatabase();
    await LeadGenSopLogModel.updateOne(
      { userId: String(auth.user.id), date },
      { $set: { completed: unique } },
      { upsert: true }
    );

    return NextResponse.json({ date, completed: unique });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
