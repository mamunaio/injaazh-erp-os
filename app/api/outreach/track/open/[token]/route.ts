import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { OutreachCampaign, OutreachEvent, OutreachRecipient } from '@/models/outreach';

// 1x1 transparent GIF
const PIXEL_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const stepNumber = Number(req.nextUrl.searchParams.get('step') || '1');

    if (token) {
      await connectToDatabase();
      const recipient = await OutreachRecipient.findOne({ trackingToken: token });
      if (recipient) {
        const isFirstOpen = !recipient.openedAt;
        if (isFirstOpen) {
          recipient.openedAt = new Date();
          await recipient.save();
          await OutreachCampaign.updateOne(
            { _id: recipient.campaignId },
            { $inc: { 'stats.opened': 1 } }
          );
        }

        await OutreachEvent.create({
          campaignId: recipient.campaignId,
          recipientId: String(recipient._id),
          recipientEmail: recipient.email,
          senderId: recipient.assignedSenderId || '',
          type: 'opened',
          stepNumber: Number.isFinite(stepNumber) ? stepNumber : 1,
          metadata: {
            userAgent: req.headers.get('user-agent')?.slice(0, 200) || '',
            unique: isFirstOpen,
          },
        });
      }
    }
  } catch {
    // Always return the tracking pixel cleanly
  }

  return new NextResponse(PIXEL_GIF, {
    status: 200,
    headers: {
      'Content-Type': 'image/gif',
      'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      Pragma: 'no-cache',
      Expires: '0',
    },
  });
}
