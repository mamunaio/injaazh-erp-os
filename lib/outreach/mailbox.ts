import { LeadGenProspectModel } from '@/models/leadGen';
import { OutreachCampaign, OutreachEvent, OutreachRecipient, OutreachSender, type IOutreachSender } from '@/models/outreach';
import {
  OutreachConversation,
  OutreachDraft,
  OutreachMessage,
  type Interest,
  type IOutreachConversation,
  type IOutreachDraft,
} from '@/models/outreach/mailbox';
import type { Prospect } from '@/types/leadGen';
import { findLeadByEmail, keepSentMail } from './mailStore';
import type { ConversationRow, Folder, InboxTab, MailboxList, MailboxRow, MailConversation, MailDraft } from './mailboxTypes';
import type { QuickSendResult } from './quickSend';
import { releaseSenderSlot, reserveSenderSlot, resetDailyCountersIfNeeded } from './senderQuota';
import { getSuppression } from './suppression';
import { prepareTrackedEmail } from './templateEngine';
import { htmlToPlainText, plainSubject, renderTemplateString, snippetOf, textToHtml } from './text';
import { dispatchOutreachEmail } from './transport';

/** What the mailbox in Outreach shows and does. Mail comes in through mailStore.ts. */

const PAGE = 50;
const MAX_REPLY = 50_000;

type Filter = Record<string, any>;
type Lead = Prospect;

const iso = (d?: Date | string | null) => (d ? new Date(d).toISOString() : null);
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Statuses after a lead has shown interest. */
const WARM = ['Audit sent', 'Call booked', 'Won'] as const;

/** Which conversations lie in a folder at this moment. */
function folderFilter(folder: Exclude<Folder, 'drafts'>, now: Date): Filter {
  const waiting = { remindAt: { $gt: now } };
  const notWaiting = { $or: [{ remindAt: null }, { remindAt: { $lte: now } }] };
  switch (folder) {
    case 'inbox':
      return { done: false, $and: [notWaiting, { $or: [{ lastInAt: { $ne: null } }, { remindAt: { $ne: null } }] }] };
    case 'starred':
      return { starred: true };
    case 'sent':
      return { lastOutAt: { $ne: null } };
    case 'scheduled':
      return { done: false, ...waiting };
    case 'done':
      return { done: true };
  }
}

/** Mail that campaigns still have to send. Only running campaigns send. */
async function queuedFilter(): Promise<Filter> {
  const running = await OutreachCampaign.find({ status: 'running' }).select({ _id: 1 }).lean();
  return { campaignId: { $in: running.map((c) => String(c._id)) }, status: { $in: ['pending', 'scheduled'] } };
}

const leadFields = { id: 1, company: 1, city: 1, state: 1, website: 1, status: 1, replyTag: 1, channel: 1, contactName: 1 };
async function leadsById(ids: string[]): Promise<Map<string, Lead>> {
  const wanted = [...new Set(ids.filter(Boolean))];
  const rows = wanted.length ? await LeadGenProspectModel.find({ id: { $in: wanted } }).select(leadFields).lean() : [];
  return new Map((rows as Lead[]).map((l) => [l.id, l]));
}

/** How often each mail was opened, by recipient and step. */
async function opensOf(recipientIds: string[]): Promise<Map<string, number>> {
  const ids = [...new Set(recipientIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const rows = await OutreachEvent.aggregate([
    { $match: { recipientId: { $in: ids }, type: 'opened' } },
    { $group: { _id: { r: '$recipientId', s: '$stepNumber' }, n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((x: any) => [`${x._id.r}:${x._id.s}`, x.n]));
}

const interestOf = (c: IOutreachConversation, lead?: Lead): Interest =>
  lead ? (lead.replyTag === 'Positive' || lead.replyTag === 'Neutral' || lead.replyTag === 'Negative' ? lead.replyTag : '') : c.interest;

function rowOf(c: IOutreachConversation, lead: Lead | undefined, opens: Map<string, number>, now: Date): ConversationRow {
  return {
    kind: 'conversation',
    id: String(c._id),
    name: c.contactName || c.company || c.contactEmail,
    company: lead?.company || c.company,
    subject: c.subject,
    snippet: c.snippet,
    fromMe: c.lastFromMe,
    at: iso(c.lastAt)!,
    unread: c.unread,
    starred: c.starred,
    done: c.done,
    remindAt: iso(c.remindAt),
    reminded: Boolean(c.remindAt && new Date(c.remindAt) <= now),
    interest: interestOf(c, lead),
    status: lead?.status || '',
    problem: c.problem,
    opens: c.lastFromMe && c.lastStep ? opens.get(`${c.recipientId}:${c.lastStep}`) || 0 : null,
  };
}

async function rowsOf(conversations: IOutreachConversation[], now: Date): Promise<ConversationRow[]> {
  const [leads, opens] = await Promise.all([
    leadsById(conversations.map((c) => c.prospectId)),
    opensOf(conversations.filter((c) => c.lastFromMe && c.lastStep).map((c) => c.recipientId)),
  ]);
  return conversations.map((c) => rowOf(c, leads.get(c.prospectId), opens, now));
}

/** Words a queued mail will have, with the person's details filled in. */
function queuedMail(recipient: any, campaign: any) {
  const step = campaign?.steps?.[recipient.currentStep];
  if (!step) return null;
  const vars = {
    email: recipient.email,
    name: recipient.name || '',
    firstName: (recipient.name || '').split(' ')[0] || '',
    company: recipient.company || '',
    ...(recipient.variables || {}),
  };
  return { subject: renderTemplateString(step.subject, vars), text: htmlToPlainText(renderTemplateString(step.bodyHtml, vars)) };
}

async function queuedRows(): Promise<MailboxRow[]> {
  const recipients = await OutreachRecipient.find(await queuedFilter()).sort({ nextSendAt: 1, _id: 1 }).limit(PAGE).lean();
  const [campaigns, conversations] = await Promise.all([
    OutreachCampaign.find({ _id: { $in: [...new Set(recipients.map((r) => r.campaignId))] } }).lean(),
    OutreachConversation.find({ recipientId: { $in: recipients.filter((r) => r.currentStep > 0).map((r) => String(r._id)) } }).lean(),
  ]);
  return recipients.flatMap((r) => {
    const mail = queuedMail(r, campaigns.find((c) => String(c._id) === r.campaignId));
    if (!mail) return [];
    return [
      {
        kind: 'queued' as const,
        id: String(r._id),
        conversationId: String(conversations.find((c) => c.recipientId === String(r._id))?._id || ''),
        email: r.email,
        name: r.name || r.company || r.email,
        company: r.company || '',
        subject: mail.subject,
        snippet: snippetOf(mail.text),
        text: mail.text,
        step: r.currentStep + 1,
        at: iso(r.nextSendAt) || new Date().toISOString(),
      },
    ];
  });
}

export const draftOf = (d: IOutreachDraft): MailDraft => ({
  id: String(d._id),
  conversationId: d.conversationId,
  to: d.to,
  toName: d.toName,
  prospectId: d.prospectId,
  senderId: d.senderId,
  subject: d.subject,
  body: d.body,
  html: d.html,
  trackOpens: Boolean(d.trackOpens),
  trackClicks: Boolean(d.trackClicks),
  includeUnsubscribe: Boolean(d.includeUnsubscribe),
});

async function draftRows(userId: string): Promise<MailboxRow[]> {
  const drafts = await OutreachDraft.find({ userId }).sort({ updatedAt: -1 }).limit(100).lean();
  const conversations = await OutreachConversation.find({ _id: { $in: drafts.map((d) => d.conversationId).filter(Boolean) } }).lean();
  return drafts.map((d) => {
    const c = conversations.find((x) => String(x._id) === d.conversationId);
    return {
      kind: 'draft' as const,
      id: String(d._id),
      name: c?.contactName || c?.contactEmail || d.toName || d.to || 'No address yet',
      company: c?.company || '',
      subject: c?.subject || d.subject || 'No subject',
      snippet: (d.html ? htmlToPlainText(d.body) : d.body).replace(/\s+/g, ' ').slice(0, 200),
      at: iso(d.updatedAt)!,
      draft: draftOf(d),
    };
  });
}

/** Ids of conversations with the words in the names, the subject or any mail. */
async function searchFilter(term: string): Promise<Filter> {
  const words = { $regex: escapeRegex(term), $options: 'i' };
  const inside = await OutreachMessage.find({ kind: 'mail', $or: [{ text: words }, { subject: words }] })
    .sort({ at: -1 })
    .limit(500)
    .select({ conversationId: 1 })
    .lean();
  return {
    $or: [
      { contactName: words },
      { contactEmail: words },
      { company: words },
      { subject: words },
      { _id: { $in: [...new Set(inside.map((m) => m.conversationId))] } },
    ],
  };
}

async function interestedFilter(): Promise<Filter> {
  const warm = await LeadGenProspectModel.find({ $or: [{ replyTag: 'Positive' }, { status: { $in: WARM } }] }).select({ id: 1 }).lean();
  return { $or: [{ prospectId: '', interest: 'Positive' }, { prospectId: { $in: warm.map((p: any) => p.id) } }] };
}

export async function countFolders(userId: string, now = new Date()): Promise<MailboxList['counts']> {
  const [unread, starred, waiting, queued, drafts] = await Promise.all([
    OutreachConversation.countDocuments({ ...folderFilter('inbox', now), unread: true }),
    OutreachConversation.countDocuments(folderFilter('starred', now)),
    OutreachConversation.countDocuments(folderFilter('scheduled', now)),
    queuedFilter().then((f) => OutreachRecipient.countDocuments(f)),
    OutreachDraft.countDocuments({ userId }),
  ]);
  return { inbox: unread, starred, sent: 0, scheduled: waiting + queued, drafts, done: 0 };
}

export async function listMailbox(
  userId: string,
  { folder = 'inbox', tab = 'all', search = '', skip = 0 }: { folder?: Folder; tab?: InboxTab; search?: string; skip?: number } = {}
): Promise<MailboxList> {
  const now = new Date();
  const term = search.trim().slice(0, 100);
  const counts = await countFolders(userId, now);
  if (!term && folder === 'drafts') return { rows: await draftRows(userId), more: false, counts };

  const where = folder === 'drafts' ? 'inbox' : folder;
  const filters: Filter[] = [term ? await searchFilter(term) : folderFilter(where, now)];
  if (!term && folder === 'inbox' && tab === 'unread') filters.push({ unread: true });
  if (!term && folder === 'inbox' && tab === 'interested') filters.push(await interestedFilter());
  const order: Record<string, 1 | -1> =
    term ? { lastAt: -1, _id: 1 } : folder === 'sent' ? { lastOutAt: -1, _id: 1 } : folder === 'scheduled' ? { remindAt: 1, _id: 1 } : { sortAt: -1, _id: 1 };
  const found = await OutreachConversation.find({ $and: filters }).sort(order).skip(skip).limit(PAGE + 1).lean();
  const page = found.slice(0, PAGE) as IOutreachConversation[];
  const rows: MailboxRow[] = await rowsOf(page, now);
  // Sent is a list of what went out, so each row has the time of that and not of the reply.
  if (!term && folder === 'sent') page.forEach((c, i) => (rows[i].at = iso(c.lastOutAt)!));
  const queued = !term && folder === 'scheduled' && !skip ? await queuedRows() : [];
  return { rows: [...rows, ...queued], more: found.length > PAGE, counts };
}

// ============================================================================
// ONE CONVERSATION
// ============================================================================

/** The account an answer goes out from: the one the conversation runs through, while that can still send. */
async function answeringSender(c: IOutreachConversation): Promise<IOutreachSender | null> {
  const own = c.senderId ? await OutreachSender.findOne({ _id: c.senderId, status: 'active' }) : null;
  return own || OutreachSender.findOne({ status: 'active' }).sort({ createdAt: 1 });
}

/** An answer goes to whoever wrote last, which can be a colleague of the person who was mailed. */
async function answerTo(c: IOutreachConversation): Promise<string> {
  const last = await OutreachMessage.findOne({ conversationId: String(c._id), direction: 'in', kind: 'mail' }).sort({ at: -1 }).lean();
  return last?.fromEmail || c.contactEmail;
}

export async function readConversation(id: string, userId: string): Promise<MailConversation | null> {
  const c = (await OutreachConversation.findOne({ _id: id }).lean()) as IOutreachConversation | null;
  if (!c) return null;
  const [messages, lead, draft, to, sender, recipient] = await Promise.all([
    // Without the HTML: it is only fetched when someone asks to see a mail as it was designed.
    OutreachMessage.aggregate([
      { $match: { conversationId: id } },
      { $sort: { at: 1 } },
      { $addFields: { hasLayout: { $ne: ['$html', ''] } } },
      { $project: { html: 0 } },
    ]),
    c.prospectId ? (LeadGenProspectModel.findOne({ id: c.prospectId }).lean() as Promise<Lead | null>) : findLeadByEmail(c.contactEmail),
    OutreachDraft.findOne({ userId, conversationId: id }).lean(),
    answerTo(c),
    answeringSender(c),
    c.recipientId ? OutreachRecipient.findOne({ _id: c.recipientId }).lean() : null,
  ]);
  const [blocked, opens, campaign] = await Promise.all([
    getSuppression(to),
    opensOf(messages.map((m) => m.recipientId)),
    recipient && ['pending', 'scheduled'].includes(recipient.status) ? OutreachCampaign.findOne({ _id: recipient.campaignId }).lean() : null,
  ]);
  const next = recipient && campaign && recipient.nextSendAt ? queuedMail(recipient, campaign) : null;
  const name = c.contactName || lead?.contactName || c.company || '';
  return {
    ...rowOf(c, (lead as Lead) || undefined, opens, new Date()),
    email: c.contactEmail,
    replyTo: to,
    replyFrom: sender?.email || '',
    blocked: blocked ? blocked.reason : '',
    lead: lead
      ? {
          id: lead.id,
          company: lead.company,
          place: [lead.city, lead.state].filter(Boolean).join(', '),
          website: lead.website || '',
          status: lead.status,
          channel: lead.channel === 'linkedin' ? 'linkedin' : 'email',
          replyTag: lead.replyTag,
          invitedOn: lead.invitedOn || '',
          lastContact: lead.lastContact || '',
          nextFollowUp: lead.nextFollowUp || '',
          steps: lead.steps,
        }
      : null,
    vars: {
      email: c.contactEmail,
      name,
      firstName: name.split(' ')[0] || '',
      company: lead?.company || c.company || '',
      city: lead?.city || '',
      state: lead?.state || '',
      website: lead?.website || '',
      gap: lead?.gap || '',
      mapsRank: String(lead?.mapsRank ?? ''),
      reviewCount: String(lead?.reviewCount ?? ''),
      rating: String(lead?.rating ?? ''),
      screenshotLink: lead?.screenshotLink || '',
    },
    next: next && recipient ? { recipientId: String(recipient._id), at: iso(recipient.nextSendAt)!, paused: campaign?.status !== 'running' } : null,
    draft: draft?.body || '',
    messages: messages.map((m: any) => ({
      id: String(m._id),
      direction: m.direction,
      kind: m.kind,
      from: m.fromName || m.fromEmail,
      fromEmail: m.fromEmail,
      to: m.toEmail,
      text: m.text,
      hasLayout: m.hasLayout,
      attachments: m.attachments || [],
      at: iso(m.at)!,
      sentBy: m.sentBy,
      opens: m.direction === 'out' && m.stepNumber ? opens.get(`${m.recipientId}:${m.stepNumber}`) || 0 : null,
    })),
  };
}

export async function readLayout(messageId: string): Promise<string | null> {
  const message = await OutreachMessage.findOne({ _id: messageId }).select({ html: 1 }).lean();
  return message ? message.html : null;
}

export interface ConversationChange {
  unread?: boolean;
  starred?: boolean;
  done?: boolean;
  remindAt?: Date | null;
  interest?: Interest;
}

export async function changeConversation(id: string, change: ConversationChange): Promise<boolean> {
  const c = await OutreachConversation.findOne({ _id: id }).lean();
  if (!c) return false;
  const set: Filter = { ...change };
  if (change.done !== undefined) {
    set.remindAt = null;
    set.sortAt = c.lastAt;
    if (change.done) set.unread = false;
  } else if (change.remindAt !== undefined) {
    // On its day the conversation comes back on top of the inbox.
    set.sortAt = change.remindAt || c.lastAt;
    if (change.remindAt) set.done = false;
  }
  await OutreachConversation.updateOne({ _id: id }, { $set: set });
  return true;
}

/** Answers in the same conversation, from the same account. */
export async function sendReply(
  { conversationId, to, text }: { conversationId: string; to: string; text: string },
  ctx: { userId: string; userEmail: string; baseUrl: string }
): Promise<QuickSendResult> {
  const words = text.trim();
  if (!words) return { success: false, code: 'invalid', error: 'Write something first.' };
  if (words.length > MAX_REPLY) return { success: false, code: 'invalid', error: 'This reply is too long.' };
  const c = (await OutreachConversation.findOne({ _id: conversationId }).lean()) as IOutreachConversation | null;
  if (!c) return { success: false, code: 'invalid', error: 'This conversation no longer exists.' };

  // The address the person saw above the reply. A mail that came in meanwhile must not change it.
  const known = to === c.contactEmail || (await OutreachMessage.findOne({ conversationId, direction: 'in', kind: 'mail', fromEmail: to }).lean());
  if (!known) return { success: false, code: 'invalid', error: `${to} is not part of this conversation.` };
  const blocked = await getSuppression(to);
  if (blocked) return { success: false, code: 'suppressed', error: `${to} is on the "Do not contact" list (${blocked.reason}), so nothing was sent.` };

  const sender = await answeringSender(c);
  if (!sender) return { success: false, code: 'sender', error: 'No mail account can send right now. Look at Mail settings.' };
  await resetDailyCountersIfNeeded();
  if (!(await reserveSenderSlot(sender))) {
    return { success: false, code: 'quota', error: `${sender.email} reached its limit of ${sender.dailyLimit} mails for today.` };
  }

  const earlier = await OutreachMessage.find({ conversationId, kind: 'mail' }).sort({ at: 1 }).select({ messageId: 1 }).lean();
  // Only a real Message-ID puts the answer under the right mail at the other side.
  const ids = earlier.map((m) => m.messageId).filter((x) => /^<[^<>\s]+>$/.test(x));
  const subject = `Re: ${plainSubject(c.subject) || 'your mail'}`;
  const html = textToHtml(words);
  // Someone who never wrote back still gets a way out in every mail, as in the first one.
  const recipient = !c.lastInAt && c.unsubscribe && c.recipientId ? await OutreachRecipient.findOne({ _id: c.recipientId }).lean() : null;
  const mail = prepareTrackedEmail({
    html,
    baseUrl: ctx.baseUrl,
    trackingToken: recipient?.trackingToken || '',
    stepNumber: 0,
    trackOpens: false,
    trackClicks: false,
    includeUnsubscribe: Boolean(recipient),
  });
  const res = await dispatchOutreachEmail(sender, {
    to,
    toName: to === c.contactEmail ? c.contactName || undefined : undefined,
    subject,
    html: mail.html,
    text: mail.text,
    inReplyTo: ids.at(-1),
    references: ids.length ? ids.slice(-20) : undefined,
    unsubscribeUrl: recipient ? mail.unsubscribeUrl : undefined,
  });
  if (!res.success) {
    await releaseSenderSlot(sender);
    return { success: false, code: 'failed', error: `Not sent: ${res.error || 'the mail server refused it'}${res.isTransient ? '. Try again in a few minutes.' : ''}` };
  }

  await keepSentMail({ sender, to, subject, html, messageId: res.messageId, sentBy: ctx.userEmail, conversationId });
  await Promise.all([
    OutreachConversation.updateOne({ _id: conversationId }, { $set: { unread: false } }),
    OutreachDraft.deleteOne({ userId: ctx.userId, conversationId }),
    c.prospectId
      ? LeadGenProspectModel.updateOne({ id: c.prospectId }, { $set: { lastContact: new Date().toISOString().slice(0, 10) } })
      : null,
  ]);
  return { success: true, message: `Reply sent to ${to}.` };
}

/** Takes a mail out of the queue. False when it is going out at this moment or already went. */
export async function stopQueuedMail(recipientId: string): Promise<boolean> {
  const now = new Date();
  const free = { $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }] };
  const open: Filter = { _id: recipientId, status: { $in: ['pending', 'scheduled'] }, ...free };
  const stopped = { $unset: { nextSendAt: 1 } };
  const followUp = await OutreachRecipient.updateOne({ ...open, currentStep: { $gt: 0 } }, { $set: { status: 'sent', lastError: '' }, ...stopped });
  if (followUp.modifiedCount === 1) return true;
  const first = await OutreachRecipient.updateOne(open, { $set: { status: 'suppressed', lastError: 'Stopped by hand' }, ...stopped });
  return first.modifiedCount === 1;
}

// ============================================================================
// DRAFTS
// ============================================================================

export type DraftInput = Partial<Omit<MailDraft, 'id'>> & { id?: string };

/** Saves unfinished words. An answer without words, or a new mail without anything in it, is removed. */
export async function saveDraft(userId: string, { id, conversationId = '', ...draft }: DraftInput): Promise<string> {
  const empty = !draft.body?.trim() && (conversationId || (!draft.to?.trim() && !draft.subject?.trim()));
  const mine: Filter | null = conversationId ? { userId, conversationId } : id ? { userId, _id: id } : null;
  if (empty) {
    if (mine) await OutreachDraft.deleteOne(mine);
    return '';
  }
  if (mine) {
    const saved = await OutreachDraft.findOneAndUpdate(mine, { $set: draft }, { upsert: Boolean(conversationId), new: true }).lean();
    if (saved) return String(saved._id);
  }
  const created = await OutreachDraft.create({ userId, conversationId, ...draft });
  return String(created._id);
}

export const deleteDraft = (userId: string, id: string) => OutreachDraft.deleteOne({ userId, _id: id });
