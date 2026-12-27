import type { ParsedMail } from 'mailparser';
import { canSee } from '@/lib/access';
import { createNotification, USER_ROLES } from '@/lib/notificationService';
import Notification from '@/models/Notification';
import { OutreachSender, type IOutreachSender } from '@/models/outreach';
import { OutreachConversation, OutreachMessage } from '@/models/outreach/mailbox';
import { mailKeyOf } from './mailStore';

/**
 * Tells everyone with Outreach in their menu that a mail arrived. The bell in Topbar.tsx rings for it
 * on any page, whether the mail was read by an open mailbox or by the job on the server.
 */

/** Mail that waited longer than this, for example while an account was paused, is not news any more. */
const NEWS_FOR_MS = 24 * 60 * 60_000;

const linkTo = (conversationId: string) => `/outreach?mail=${conversationId}`;

/** A name from outside, short enough for one line and without line breaks. */
const tidy = (name: string) => name.replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, 80);

/** Call this once per mail, right after it was kept. It never throws: a missing bell may not stop the reading. */
export async function tellAboutMail(mail: ParsedMail, sender: Pick<IOutreachSender, 'lastImapSyncAt'>): Promise<void> {
  try {
    // The first look at an account brings in the mail of the last two days at once.
    if (!sender.lastImapSyncAt) return;
    if (Date.now() - (mail.date?.getTime() ?? Date.now()) > NEWS_FOR_MS) return;

    const from = mail.from?.value?.[0]?.address?.toLowerCase() || '';
    // A mail from one of our own accounts to another.
    if (!from || (await OutreachSender.findOne({ email: from }).lean())) return;

    const mailKey = mailKeyOf({ messageId: mail.messageId, from, date: mail.date, subject: mail.subject || '' });
    const kept = await OutreachMessage.findOne({ mailKey }).select({ conversationId: 1 }).lean();
    const conversation = kept && (await OutreachConversation.findOne({ _id: kept.conversationId }).lean());
    if (!conversation) return;

    // A colleague of the person who was mailed can be the one who answers.
    const known = conversation.contactEmail === from ? conversation.contactName || conversation.company : '';
    const name = tidy(known) || tidy(mail.from?.value?.[0]?.name || '') || from;
    await createNotification('mail', `New mail from ${name}`, linkTo(String(conversation._id)), {
      targetRoles: USER_ROLES.filter((role) => canSee(role, '/outreach')),
    });
  } catch (err) {
    console.error('[Outreach mailbox] Could not tell about a new mail:', err);
  }
}

/** Whoever opened the conversation does not have to clear the bell as well. */
export async function mailWasSeen(conversationId: string, userId: string): Promise<void> {
  await Notification.updateMany({ type: 'mail', link: linkTo(conversationId) }, { $addToSet: { readBy: userId } });
}
