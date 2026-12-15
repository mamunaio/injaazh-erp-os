import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { OutreachCampaign, OutreachEvent, OutreachRecipient } from '@/models/outreach';
import { syncOutreachToLeadGen } from '@/lib/outreach/leadGenSync';
import { addSuppression } from '@/lib/outreach/suppression';

async function processUnsubscribe(token: string) {
  await connectToDatabase();
  const recipient = await OutreachRecipient.findOne({ trackingToken: token });
  if (!recipient) return null;

  // Global list: this address must never be emailed again by any campaign or Quick Send.
  await addSuppression(recipient.email, 'unsubscribed', { source: recipient.campaignId });

  if (recipient.status !== 'unsubscribed') {
    recipient.status = 'unsubscribed';
    recipient.unsubscribedAt = new Date();
    recipient.nextSendAt = undefined;
    await recipient.save();

    await OutreachCampaign.updateOne(
      { _id: recipient.campaignId },
      { $inc: { 'stats.unsubscribed': 1 } }
    );

    await OutreachEvent.create({
      campaignId: recipient.campaignId,
      recipientId: String(recipient._id),
      recipientEmail: recipient.email,
      senderId: recipient.assignedSenderId || '',
      type: 'unsubscribed',
      stepNumber: recipient.currentStep || 1,
    });

    await syncOutreachToLeadGen({
      recipient,
      eventType: 'unsubscribed',
    });
  }

  return recipient.email;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  let unsubscribedEmail: string | null = null;

  try {
    if (token) {
      unsubscribedEmail = await processUnsubscribe(token);
    }
  } catch (err) {
    console.error('[Unsubscribe] Error:', err);
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Unsubscribed</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0a0a0d; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
    .card { max-width: 440px; width: 100%; background: #14141c; border: 1px solid rgba(255,255,255,0.08); border-radius: 20px; padding: 32px; text-align: center; box-shadow: 0 20px 60px rgba(0,0,0,0.45); }
    h1 { font-size: 20px; margin: 0 0 10px; }
    p { font-size: 14px; color: #94a3b8; line-height: 1.6; margin: 0; }
    .email { color: #00e5ff; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>You have been unsubscribed</h1>
    <p>${
      unsubscribedEmail
        ? `<span class="email">${unsubscribedEmail}</span> has been removed from future follow-ups and outreach sequences.`
        : 'Your email preferences have been updated and you will no longer receive follow-up emails.'
    }</p>
  </div>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

// RFC 8058 One-Click Unsubscribe POST handler
export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    if (token) await processUnsubscribe(token);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
