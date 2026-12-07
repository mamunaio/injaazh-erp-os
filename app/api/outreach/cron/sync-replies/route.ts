import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { OutreachSender } from '@/models/outreach';
import { syncSenderImapReplies } from '@/lib/outreach/imapSync';

function isAuthorizedCron(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return process.env.NODE_ENV !== 'production';
  }
  const authHeader = req.headers.get('authorization') || '';
  const bearer = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const querySecret = req.nextUrl.searchParams.get('secret') || '';
  return bearer === secret || querySecret === secret;
}

async function handleCronImapSync(req: NextRequest) {
  if (!isAuthorizedCron(req)) {
    return NextResponse.json({ success: false, error: 'Unauthorized cron request' }, { status: 401 });
  }

  try {
    await connectToDatabase();
    const senders = await OutreachSender.find({
      imapEnabled: true,
      status: { $ne: 'paused' },
    });

    const results = [];
    for (const sender of senders) {
      results.push(await syncSenderImapReplies(sender));
    }

    return NextResponse.json({ success: true, data: results });
  } catch (err: any) {
    console.error('[Cron IMAP Sync] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'IMAP sync failed' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  return handleCronImapSync(req);
}

export async function GET(req: NextRequest) {
  return handleCronImapSync(req);
}
