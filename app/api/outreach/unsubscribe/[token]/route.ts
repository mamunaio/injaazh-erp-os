import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { OutreachCampaign, OutreachEvent, OutreachRecipient } from '@/models/outreach';
import { syncOutreachToLeadGen } from '@/lib/outreach/leadGenSync';
import { addSuppression } from '@/lib/outreach/suppression';
import { escapeHtml } from '@/lib/outreach/text';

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

type Context = { params: Promise<{ token: string }> };

const page = (title: string, body: string, status = 200) =>
  new NextResponse(
    `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${title}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f4f6f7; color: #16232b; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; box-sizing: border-box; }
    .card { max-width: 440px; width: 100%; box-sizing: border-box; background: #fff; border: 1px solid #dde3e6; border-radius: 16px; padding: 32px; text-align: center; }
    h1 { font-size: 21px; margin: 0 0 10px; }
    p { font-size: 16px; color: #4a5a63; line-height: 1.6; margin: 0; }
    b { color: #16232b; overflow-wrap: anywhere; }
    button { margin-top: 22px; min-height: 48px; width: 100%; border: 0; border-radius: 12px; background: #0b7277; color: #fff; font: inherit; font-size: 16px; font-weight: 700; cursor: pointer; }
    button:focus-visible { outline: 3px solid #7cc4c7; outline-offset: 2px; }
    @media (prefers-color-scheme: dark) {
      body { background: #0f1619; color: #eef3f5; }
      .card { background: #182126; border-color: #2a363c; }
      p { color: #aab8bf; }
      b { color: #eef3f5; }
    }
  </style>
</head>
<body><main class="card"><h1>${title}</h1>${body}</main></body>
</html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
  );

const donePage = (email: string) => page('You are unsubscribed', `<p><b>${escapeHtml(email)}</b> will not get any more emails from us.</p>`);
const unknownPage = () => page('This link does not work', '<p>Please answer the email with the word “unsubscribe”, and we will take you off our list.</p>', 404);
const brokenPage = () => page('That did not work', '<p>Something went wrong on our side. Please open the link again in a few minutes.</p>', 500);

/**
 * Only asks. Mail filters and virus scanners open every link in a mail, so a visit alone
 * must not unsubscribe anyone.
 */
export async function GET(_req: NextRequest, context: Context) {
  try {
    const { token } = await context.params;
    await connectToDatabase();
    const recipient = await OutreachRecipient.findOne({ trackingToken: token }).lean();
    if (!recipient) return unknownPage();
    if (recipient.status === 'unsubscribed') return donePage(recipient.email);
    return page(
      'Stop these emails?',
      `<p>Press the button and <b>${escapeHtml(recipient.email)}</b> will not get any more emails from us.</p>
<form method="post"><input type="hidden" name="from" value="page" /><button type="submit">Unsubscribe</button></form>`
    );
  } catch (err) {
    console.error('[Unsubscribe] Error:', err);
    return brokenPage();
  }
}

/** The button on the page above, and the one that mail programs show themselves (RFC 8058). */
export async function POST(req: NextRequest, context: Context) {
  const form = await req.text().catch(() => '');
  const fromPage = new URLSearchParams(form).get('from') === 'page';
  try {
    const { token } = await context.params;
    const email = await processUnsubscribe(token);
    if (fromPage) return email ? donePage(email) : unknownPage();
    return NextResponse.json({ success: Boolean(email) }, { status: email ? 200 : 404 });
  } catch (err) {
    console.error('[Unsubscribe] Error:', err);
    return fromPage ? brokenPage() : NextResponse.json({ success: false }, { status: 500 });
  }
}
