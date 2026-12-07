import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { isSafeUrl } from '@/lib/emailService';
import { OutreachCampaign, OutreachEvent, OutreachRecipient } from '@/models/outreach';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const targetUrl = req.nextUrl.searchParams.get('url') || '';
  const stepNumber = Number(req.nextUrl.searchParams.get('step') || '1');

  if (!targetUrl || !isSafeUrl(targetUrl) || !/^https?:\/\//i.test(targetUrl)) {
    return NextResponse.json({ error: 'Invalid redirect URL' }, { status: 400 });
  }

  try {
    const { token } = await context.params;
    if (token) {
      await connectToDatabase();
      const recipient = await OutreachRecipient.findOne({ trackingToken: token });
      if (recipient) {
        const isFirstClick = !recipient.clickedAt;
        if (isFirstClick) {
          recipient.clickedAt = new Date();
          await recipient.save();
          await OutreachCampaign.updateOne(
            { _id: recipient.campaignId },
            { $inc: { 'stats.clicked': 1 } }
          );
        }

        await OutreachEvent.create({
          campaignId: recipient.campaignId,
          recipientId: String(recipient._id),
          recipientEmail: recipient.email,
          senderId: recipient.assignedSenderId || '',
          type: 'clicked',
          stepNumber: Number.isFinite(stepNumber) ? stepNumber : 1,
          metadata: { url: targetUrl, unique: isFirstClick },
        });
      }
    }
  } catch {
    // Continue redirect even if logging fails
  }

  return NextResponse.redirect(targetUrl, { status: 302 });
}
