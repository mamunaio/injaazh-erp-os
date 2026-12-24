import crypto from 'crypto';
import type { ParsedMail } from 'mailparser';
import { LeadGenProspectModel } from '@/models/leadGen';
import type { IOutreachRecipient, IOutreachSender } from '@/models/outreach';
import { OutreachConversation, OutreachMessage, type IOutreachConversation } from '@/models/outreach/mailbox';
import { htmlToPlainText, isPlainHtml, plainSubject, sameSubject, snippetOf } from './text';

/** Puts mail that was sent or received into the mailbox. Reading it back is in mailbox.ts. */

const MAX_TEXT = 100_000;
const MAX_HTML = 300_000;

const sameEmail = (email: string) => new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

/** The lead with this address, for people who were typed in or came from a list. */
export async function findLeadByEmail(email: string) {
  if (!email) return null;
  return LeadGenProspectModel.findOne({ businessEmail: sameEmail(email) }).lean();
}

export interface SentMail {
  sender: Pick<IOutreachSender, '_id' | 'email' | 'fromName'>;
  to: string;
  toName?: string;
  company?: string;
  subject: string;
  /** As the person wrote it, without the tracking that is added on the way out. */
  html: string;
  messageId?: string;
  sentBy?: string;
  prospectId?: string;
  campaignId?: string;
  recipientId?: string;
  /** Set when the mail tells the ERP that it is opened. */
  trackedStep?: number;
  unsubscribe?: boolean;
  /** Answers and follow-ups go under the mail they belong to. Without it a new conversation starts. */
  conversationId?: string;
}

/**
 * Keeps a mail that has just gone out. The mail can't be called back, so a problem here is
 * logged and never reported as a failed send.
 */
export async function keepSentMail(mail: SentMail): Promise<void> {
  try {
    const now = new Date();
    const text = htmlToPlainText(mail.html).slice(0, MAX_TEXT);
    const news = {
      senderId: String(mail.sender._id),
      senderEmail: mail.sender.email,
      snippet: snippetOf(text),
      lastFromMe: true,
      lastAt: now,
      lastOutAt: now,
      lastStep: mail.trackedStep || 0,
      problem: '',
      // Answering by hand settles a reminder, a follow-up that goes out by itself does not.
      ...(mail.sentBy || !mail.conversationId ? { sortAt: now, remindAt: null } : {}),
    };
    let conversationId = mail.conversationId;
    if (conversationId) {
      await OutreachConversation.updateOne({ _id: conversationId }, { $set: news });
    } else {
      const lead = mail.prospectId ? null : await findLeadByEmail(mail.to);
      const created = await OutreachConversation.create({
        ...news,
        sortAt: now,
        contactEmail: mail.to,
        contactName: mail.toName || lead?.contactName || '',
        company: mail.company || lead?.company || '',
        subject: mail.subject,
        campaignId: mail.campaignId || '',
        recipientId: mail.recipientId || '',
        prospectId: mail.prospectId || lead?.id || '',
        unsubscribe: mail.unsubscribe !== false,
      });
      conversationId = String(created._id);
    }
    await OutreachMessage.create({
      conversationId,
      direction: 'out',
      kind: 'mail',
      fromEmail: mail.sender.email,
      fromName: mail.sender.fromName || '',
      toEmail: mail.to,
      subject: mail.subject,
      text,
      html: isPlainHtml(mail.html) ? '' : mail.html.slice(0, MAX_HTML),
      messageId: mail.messageId || '',
      mailKey: mail.messageId || `sent-${crypto.randomUUID()}`,
      at: now,
      sentBy: mail.sentBy || '',
      recipientId: mail.recipientId || '',
      stepNumber: mail.trackedStep || 0,
    });
  } catch (err) {
    console.error('[Outreach mailbox] Could not keep a sent mail:', err);
  }
}

/** Names one mail, also the few that come without a Message-ID. */
export function mailKeyOf(mail: { messageId?: string; from: string; date?: Date | string | null; subject?: string }): string {
  if (mail.messageId) return mail.messageId;
  const date = mail.date ? new Date(mail.date).getTime() || '' : '';
  return `no-id-${crypto.createHash('sha256').update(`${mail.from}|${date}|${mail.subject || ''}`).digest('hex')}`;
}

export const referencesOf = (mail: Pick<ParsedMail, 'inReplyTo' | 'references'>): string[] =>
  [mail.inReplyTo, ...(Array.isArray(mail.references) ? mail.references : [mail.references])].filter((x): x is string => Boolean(x));

/**
 * The conversation a mail belongs to: the one it answers, or one with the same person and subject.
 * Senders such as Resend hide the real id of a mail, so an answer to those is known by its subject.
 */
export async function findConversation(refs: string[], contact: string, subject: string): Promise<IOutreachConversation | null> {
  if (refs.length) {
    const answered = await OutreachMessage.findOne({ messageId: { $in: refs } }).sort({ at: -1 }).lean();
    const found = answered && (await OutreachConversation.findOne({ _id: answered.conversationId }).lean());
    if (found) return found;
  }
  const withPerson = await OutreachConversation.find({ contactEmail: contact }).sort({ lastAt: -1 }).limit(50).lean();
  return withPerson.find((c) => sameSubject(c.subject, subject)) || null;
}

const attachmentsOf = (mail: ParsedMail) =>
  (mail.attachments || [])
    .filter((a) => !a.related)
    .slice(0, 30)
    .map((a) => ({ name: (a.filename || 'File without a name').slice(0, 200), size: a.size || 0 }));

const htmlOf = (mail: ParsedMail) => (typeof mail.html === 'string' && !isPlainHtml(mail.html) ? mail.html.slice(0, MAX_HTML) : '');

const isDuplicate = (err: any) => err?.code === 11000;

/** A date in the future would keep a mail on top for ever. */
const mailDate = (mail: ParsedMail) => new Date(Math.min(mail.date?.getTime() || Date.now(), Date.now()));

/** Clocks of two mail servers are rarely further apart than this. */
const CLOCKS_APART_MS = 2 * 60_000;

/** The date of a mail, but never before the mail it answers: not every clock is right. */
async function dateInConversation(mail: ParsedMail, conversation: IOutreachConversation): Promise<Date> {
  const at = mailDate(mail).getTime();
  const refs = referencesOf(mail);
  const answered = refs.length
    ? (await OutreachMessage.findOne({ conversationId: String(conversation._id), messageId: { $in: refs } }).sort({ at: -1 }).lean())?.at
    : null;
  const lastOut = conversation.lastOutAt && conversation.lastOutAt.getTime() - at < CLOCKS_APART_MS ? conversation.lastOutAt : null;
  const earlier = Math.max(answered?.getTime() ?? 0, lastOut?.getTime() ?? 0);
  return new Date(earlier >= at ? earlier + 1 : at);
}

/** Keeps a reply. False when it was kept before. */
export async function keepReceivedMail(
  mail: ParsedMail,
  sender: Pick<IOutreachSender, '_id' | 'email'>,
  recipient: Pick<IOutreachRecipient, '_id' | 'email' | 'name' | 'company' | 'campaignId' | 'sourceId' | 'sourceType'> | null
): Promise<boolean> {
  const from = mail.from?.value?.[0]?.address?.toLowerCase() || '';
  const fromName = mail.from?.value?.[0]?.name || '';
  const subject = mail.subject || '';
  const mailKey = mailKeyOf({ messageId: mail.messageId, from, date: mail.date, subject });
  if (!from || (await OutreachMessage.findOne({ mailKey }).lean())) return false;

  const text = (mail.text || htmlToPlainText(typeof mail.html === 'string' ? mail.html : '')).trim().slice(0, MAX_TEXT);
  let conversation = await findConversation(referencesOf(mail), from, subject);
  if (!conversation) {
    // Someone we mailed writes about something new, or answers a mail from before the mailbox.
    const earlier = await OutreachConversation.findOne({ contactEmail: from }).sort({ lastAt: -1 }).lean();
    if (!earlier && !recipient) return false;
    const lead = earlier ? null : await findLeadByEmail(from);
    const fromLeadGen = recipient?.sourceType === 'lead_gen_prospect' ? recipient.sourceId : '';
    conversation = await OutreachConversation.create({
      contactEmail: from,
      contactName: earlier?.contactName || recipient?.name || lead?.contactName || fromName,
      company: earlier?.company || recipient?.company || lead?.company || '',
      subject: plainSubject(subject) || subject,
      senderId: String(sender._id),
      senderEmail: sender.email,
      campaignId: recipient?.campaignId || '',
      recipientId: recipient ? String(recipient._id) : '',
      prospectId: earlier?.prospectId || fromLeadGen || lead?.id || '',
      lastAt: mailDate(mail),
      sortAt: mailDate(mail),
    });
  }
  const conversationId = String(conversation._id);
  const at = await dateInConversation(mail, conversation);
  try {
    await OutreachMessage.create({
      conversationId,
      direction: 'in',
      kind: 'mail',
      fromEmail: from,
      fromName,
      toEmail: sender.email,
      subject,
      text,
      html: htmlOf(mail),
      attachments: attachmentsOf(mail),
      messageId: mail.messageId || '',
      mailKey,
      at,
    });
  } catch (err) {
    if (isDuplicate(err)) return false;
    throw err;
  }
  // A new mail brings the conversation back to the inbox, whatever was done with it before.
  await OutreachConversation.updateOne(
    { _id: conversationId },
    {
      $set: {
        ...(at >= conversation.lastAt ? { snippet: snippetOf(text), lastFromMe: false, lastAt: at } : {}),
        ...(conversation.contactName ? {} : { contactName: fromName }),
        lastInAt: at,
        sortAt: at > conversation.lastAt ? at : conversation.lastAt,
        senderId: String(sender._id),
        senderEmail: sender.email,
        unread: true,
        done: false,
        remindAt: null,
        problem: '',
      },
    }
  );
  return true;
}

/** Keeps an answer that was written in Gmail or another mail program, so the conversation has no holes. */
export async function keepMailSentElsewhere(mail: ParsedMail, sender: Pick<IOutreachSender, '_id' | 'email' | 'fromName'>): Promise<boolean> {
  const to = (Array.isArray(mail.to) ? mail.to : [mail.to]).flatMap((x) => x?.value || [])[0]?.address?.toLowerCase() || '';
  const subject = mail.subject || '';
  const mailKey = mailKeyOf({ messageId: mail.messageId, from: sender.email, date: mail.date, subject });
  if (!to || (await OutreachMessage.findOne({ mailKey }).lean())) return false;
  const conversation = await findConversation(referencesOf(mail), to, subject);
  if (!conversation) return false;

  const conversationId = String(conversation._id);
  const text = (mail.text || '').trim().slice(0, MAX_TEXT);
  const at = await dateInConversation(mail, conversation);
  // Some mail servers give the ERP's own mail a new id when they store it.
  const near = await OutreachMessage.find({
    conversationId,
    direction: 'out',
    at: { $gte: new Date(at.getTime() - 5 * 60_000), $lte: new Date(at.getTime() + 5 * 60_000) },
  }).lean();
  if (near.some((m) => snippetOf(m.text) === snippetOf(text))) return false;
  try {
    await OutreachMessage.create({
      conversationId,
      direction: 'out',
      kind: 'mail',
      fromEmail: sender.email,
      fromName: sender.fromName || '',
      toEmail: to,
      subject,
      text,
      html: htmlOf(mail),
      attachments: attachmentsOf(mail),
      messageId: mail.messageId || '',
      mailKey,
      at,
    });
  } catch (err) {
    if (isDuplicate(err)) return false;
    throw err;
  }
  if (at >= conversation.lastAt) {
    await OutreachConversation.updateOne(
      { _id: conversationId },
      { $set: { snippet: snippetOf(text), lastFromMe: true, lastAt: at, lastOutAt: at, sortAt: at, lastStep: 0, unread: false } }
    );
  }
  return true;
}

/** Puts "did not arrive" under the mail that came back. */
export async function keepBounce(mail: ParsedMail, recipient: Pick<IOutreachRecipient, '_id' | 'email'>): Promise<void> {
  const from = mail.from?.value?.[0]?.address?.toLowerCase() || '';
  const refs = referencesOf(mail);
  const conversation =
    (await findConversation(refs, recipient.email, mail.subject || '')) ||
    (await OutreachConversation.findOne({ recipientId: String(recipient._id) }).sort({ lastAt: -1 }).lean());
  if (!conversation) return;
  const conversationId = String(conversation._id);
  try {
    await OutreachMessage.create({
      conversationId,
      direction: 'in',
      kind: 'bounce',
      fromEmail: from,
      fromName: mail.from?.value?.[0]?.name || '',
      toEmail: recipient.email,
      subject: mail.subject || '',
      text: (mail.text || '').trim().slice(0, 4000),
      messageId: mail.messageId || '',
      mailKey: mailKeyOf({ messageId: mail.messageId, from, date: mail.date, subject: mail.subject }),
      at: mailDate(mail),
    });
  } catch (err) {
    if (!isDuplicate(err)) throw err;
  }
  await OutreachConversation.updateOne({ _id: conversationId }, { $set: { problem: 'Not delivered' } });
}
