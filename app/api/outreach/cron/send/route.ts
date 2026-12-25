import { NextRequest, NextResponse } from 'next/server';
import { isAuthorizedCronRequest } from '@/lib/cronAuth';
import connectToDatabase from '@/lib/mongodb';
import { checkMail } from '@/lib/outreach/imapSync';
import { processOutreachQueue } from '@/lib/outreach/queueProcessor';
import { OutreachJob } from '@/models/outreach';

/** So the pages can say whether campaigns really go out by themselves. */
const noteRun = (error = '') =>
  OutreachJob.updateOne({ key: 'send' }, { $set: { lastRunAt: new Date(), error: error.slice(0, 300) } }, { upsert: true }).catch((err) =>
    console.error('[Cron Send] Run not noted:', err)
  );

/** The one job Outreach needs: reads the mail accounts, then sends what is due. */
async function handleCronSend(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ success: false, error: 'Unauthorized cron request' }, { status: 401 });
  }

  try {
    await connectToDatabase();
    const batchParam = Number(req.nextUrl.searchParams.get('batch') || '8');
    const read = await checkMail().catch((err) => {
      console.error('[Cron Send] Mail not read:', err);
      return [];
    });
    const summary = await processOutreachQueue({
      maxBatch: Number.isFinite(batchParam) ? batchParam : 8,
      baseUrl: process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || process.env.NEXTAUTH_URL || req.nextUrl.origin,
    });
    await noteRun();

    return NextResponse.json({ success: true, data: { ...summary, accountsRead: read.filter((r) => !r.error).length, accountsNotRead: read.filter((r) => r.error).length } });
  } catch (err: any) {
    console.error('[Cron Send] Error:', err);
    await noteRun(err?.message || 'Queue processing failed');
    return NextResponse.json(
      { success: false, error: err?.message || 'Queue processing failed' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return handleCronSend(req);
}

export async function GET(req: NextRequest) {
  return handleCronSend(req);
}
