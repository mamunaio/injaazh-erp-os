import { NextRequest, NextResponse } from 'next/server';
import { isAuthorizedCronRequest } from '@/lib/cronAuth';
import { processOutreachQueue } from '@/lib/outreach/queueProcessor';

async function handleCronSend(req: NextRequest) {
  if (!isAuthorizedCronRequest(req)) {
    return NextResponse.json({ success: false, error: 'Unauthorized cron request' }, { status: 401 });
  }

  try {
    const batchParam = Number(req.nextUrl.searchParams.get('batch') || '8');
    const origin = req.nextUrl.origin;
    const summary = await processOutreachQueue({
      maxBatch: Number.isFinite(batchParam) ? batchParam : 8,
      baseUrl: process.env.NEXT_PUBLIC_APP_URL || origin,
    });

    return NextResponse.json({ success: true, data: summary });
  } catch (err: any) {
    console.error('[Cron Send] Error:', err);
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
