import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { canSee } from '@/lib/access';
import { apiForbiddenResponse, requireApiAuth, requireApiWriteAuth } from '@/lib/auth';
import connectToDatabase from '@/lib/mongodb';
import { checkMail } from '@/lib/outreach/imapSync';
import { mailWasSeen } from '@/lib/outreach/mailAlert';
import { changeConversation, deleteDraft, listMailbox, readConversation, readLayout, saveDraft, sendReply, stopQueuedMail } from '@/lib/outreach/mailbox';
import { formatRetryAfter, hitRateLimit } from '@/lib/rateLimit';
import { QUICK_SEND_LIMIT } from '@/lib/outreach/quickSend';

/**
 * The mailbox of Outreach. Route handlers and not server actions, because the browser runs actions
 * one after the other, and reading a mail account may not hold up opening a mail.
 */

const Id = z.string().regex(/^[a-f\d]{24}$/i);
const Text = (max: number) => z.string().max(max);

const Query = z.object({
  folder: z.enum(['inbox', 'starred', 'sent', 'scheduled', 'drafts', 'done']).default('inbox'),
  tab: z.enum(['all', 'unread', 'interested']).default('all'),
  search: Text(200).default(''),
  skip: z.coerce.number().int().min(0).max(100_000).default(0),
});

const Change = z.discriminatedUnion('do', [
  z.object({ do: z.literal('check'), now: z.boolean().default(false) }),
  z.object({
    do: z.literal('change'),
    id: Id,
    unread: z.boolean().optional(),
    starred: z.boolean().optional(),
    done: z.boolean().optional(),
    remindAt: z.iso.datetime().nullable().optional(),
    interest: z.enum(['', 'Positive', 'Neutral', 'Negative']).optional(),
  }),
  z.object({ do: z.literal('reply'), id: Id, to: Text(320), text: Text(60_000) }),
  z.object({
    do: z.literal('draft'),
    id: Id.optional(),
    conversationId: Id.optional(),
    to: Text(320).optional(),
    toName: Text(200).optional(),
    prospectId: Text(100).optional(),
    senderId: Text(100).optional(),
    subject: Text(1000).optional(),
    body: Text(200_000).optional(),
    html: z.boolean().optional(),
    trackOpens: z.boolean().optional(),
    trackClicks: z.boolean().optional(),
    includeUnsubscribe: z.boolean().optional(),
  }),
  z.object({ do: z.literal('delete-draft'), id: Id }),
  z.object({ do: z.literal('stop'), recipientId: Id }),
]);

const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const NOT_YOURS = 'Your account cannot open the mailbox.';

export async function GET(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (auth.errorResponse) return auth.errorResponse;
  // Letters from clients are only for those who have Outreach in their menu.
  if (!canSee(auth.user.role, '/outreach')) return apiForbiddenResponse(NOT_YOURS);
  try {
    await connectToDatabase();
    const params = Object.fromEntries(req.nextUrl.searchParams);
    if (params.layout) {
      const html = Id.safeParse(params.layout).success ? await readLayout(params.layout) : null;
      return html === null ? answer({ error: 'This mail no longer exists.' }, 404) : answer({ html });
    }
    if (params.id) {
      const conversation = Id.safeParse(params.id).success ? await readConversation(params.id, auth.user.id) : null;
      return conversation ? answer(conversation) : answer({ error: 'This conversation no longer exists.' }, 404);
    }
    const query = Query.safeParse(params);
    if (!query.success) return answer({ error: 'This list cannot be shown.' }, 400);
    return answer(await listMailbox(auth.user.id, query.data));
  } catch (err) {
    console.error('[Outreach mailbox] Reading failed:', err);
    return answer({ error: 'The mailbox could not be loaded. Try again.' }, 500);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireApiWriteAuth(req);
  if (auth.errorResponse) return auth.errorResponse;
  const { user } = auth;
  if (!canSee(user.role, '/outreach')) return apiForbiddenResponse(NOT_YOURS);
  const parsed = Change.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return answer({ error: 'This cannot be saved.' }, 400);
  const data = parsed.data;
  try {
    await connectToDatabase();
    switch (data.do) {
      case 'check': {
        const results = await checkMail({ now: data.now });
        return answer({
          checked: results.length,
          newMails: results.reduce((n, r) => n + r.newMails, 0),
          errors: results.filter((r) => r.error).map((r) => ({ email: r.senderEmail, error: r.error })),
        });
      }
      case 'change': {
        const { do: _do, id, remindAt, ...rest } = data;
        const change = { ...rest, ...(remindAt === undefined ? {} : { remindAt: remindAt ? new Date(remindAt) : null }) };
        if (!(await changeConversation(id, change))) return answer({ error: 'This conversation no longer exists.' }, 404);
        if (change.unread === false || change.done) await mailWasSeen(id, user.id);
        return answer({ success: true });
      }
      case 'reply': {
        const limit = await hitRateLimit(`outreach:quick:${user.id}`, QUICK_SEND_LIMIT.perHour, QUICK_SEND_LIMIT.windowSec);
        if (!limit.allowed) {
          return answer({ error: `You sent ${QUICK_SEND_LIMIT.perHour} mails this hour. Try again in ${formatRetryAfter(limit.retryAfterSec)}.` }, 429);
        }
        const sent = await sendReply(
          { conversationId: data.id, to: data.to.trim().toLowerCase(), text: data.text },
          {
            userId: user.id,
            userEmail: user.email,
            baseUrl: process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000',
          }
        );
        return sent.success ? answer({ success: true, message: sent.message }) : answer({ error: sent.error }, 422);
      }
      case 'draft': {
        const { do: _do, ...draft } = data;
        return answer({ id: await saveDraft(user.id, draft) });
      }
      case 'delete-draft':
        await deleteDraft(user.id, data.id);
        return answer({ success: true });
      case 'stop':
        return (await stopQueuedMail(data.recipientId))
          ? answer({ success: true })
          : answer({ error: 'This mail is already going out or was sent.' }, 409);
    }
  } catch (err) {
    console.error(`[Outreach mailbox] "${data.do}" failed:`, err);
    return answer({ error: 'That did not work. Try again.' }, 500);
  }
}
