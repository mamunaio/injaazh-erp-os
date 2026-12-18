import imaps from 'imap-simple';
import { simpleParser } from 'mailparser';
import { decrypt } from '@/lib/encryption';
import {
  IOutreachSender,
  OutreachCampaign,
  OutreachEvent,
  OutreachRecipient,
  OutreachSender,
} from '@/models/outreach';
import { syncOutreachToLeadGen } from './leadGenSync';
import { addSuppression } from './suppression';

const BOUNCE_SENDER_REGEX = /mailer-daemon|postmaster|mail delivery|noreply@.*bounce/i;
const BOUNCE_SUBJECT_REGEX =
  /undeliverable|delivery status notification|returned mail|failure notice|mail delivery failed|address not found/i;

export interface ImapSyncResult {
  senderEmail: string;
  checkedMessages: number;
  repliesDetected: number;
  bouncesDetected: number;
  error?: string;
}

/**
 * Connects to a single sender's IMAP inbox, reads recent messages since last sync
 * (or last 48h), detects replies & bounces against OutreachRecipient records,
 * halts follow-up sequences, and syncs Lead Gen Engine.
 */
export async function syncSenderImapReplies(sender: IOutreachSender): Promise<ImapSyncResult> {
  const result: ImapSyncResult = {
    senderEmail: sender.email,
    checkedMessages: 0,
    repliesDetected: 0,
    bouncesDetected: 0,
  };

  if (!sender.imapEnabled || !sender.imapHost) {
    return result;
  }

  const imapUser = sender.imapUser || sender.smtpUser || sender.email;
  const imapPass = decrypt(sender.imapPass || sender.smtpPass || '');
  if (!imapUser || !imapPass) {
    result.error = 'Missing IMAP credentials';
    return result;
  }

  let connection: any = null;

  try {
    connection = await imaps.connect({
      imap: {
        user: imapUser,
        password: imapPass,
        host: sender.imapHost,
        port: Number(sender.imapPort || 993),
        tls: sender.imapSecure !== false,
        authTimeout: 12000,
        // Verify the mail server's certificate (and its hostname) so a man-in-the-middle
        // cannot read the mailbox password or messages.
        tlsOptions: { rejectUnauthorized: true, servername: sender.imapHost },
      },
    });

    await connection.openBox('INBOX');

    const sinceDate = sender.lastImapSyncAt
      ? new Date(sender.lastImapSyncAt.getTime() - 10 * 60 * 1000) // 10 min overlap safety
      : new Date(Date.now() - 48 * 60 * 60 * 1000);

    const searchCriteria = [['SINCE', sinceDate.toUTCString()]];
    const fetchOptions = { bodies: [''], markSeen: false };
    const messages = await connection.search(searchCriteria, fetchOptions);

    // Limit to latest 60 messages per sync run to stay fast on Hostinger Business
    const recentMessages = messages.slice(-60);
    result.checkedMessages = recentMessages.length;

    for (const msg of recentMessages) {
      const fullBodyPart = msg.parts.find((p: any) => p.which === '');
      if (!fullBodyPart?.body) continue;

      const parsed = await simpleParser(fullBodyPart.body);
      const fromAddress = parsed.from?.value?.[0]?.address?.toLowerCase() || '';
      const subject = parsed.subject || '';
      const inReplyTo = parsed.inReplyTo || '';
      const references: string[] = Array.isArray(parsed.references)
        ? parsed.references
        : parsed.references
        ? [parsed.references]
        : [];
      const refIds = [inReplyTo, ...references].filter(Boolean);

      if (!fromAddress || fromAddress === sender.email.toLowerCase()) continue;

      const isBounce =
        BOUNCE_SENDER_REGEX.test(fromAddress) || BOUNCE_SUBJECT_REGEX.test(subject);

      // 1. Try matching by Message-ID thread first
      let recipient =
        refIds.length > 0
          ? await OutreachRecipient.findOne({
              messageIds: { $in: refIds },
              status: { $in: ['sent', 'scheduled'] },
            })
          : null;

      // 2. Fallback: match by sender email (for replies) or extract bounced email from body
      if (!recipient && !isBounce) {
        recipient = await OutreachRecipient.findOne({
          email: fromAddress,
          assignedSenderId: String(sender._id),
          status: { $in: ['sent', 'scheduled'] },
        }).sort({ lastSentAt: -1 });
      } else if (!recipient && isBounce) {
        const bodyText = `${parsed.text || ''} ${subject}`;
        const emailMatches = bodyText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
        const candidateEmails = emailMatches
          .map((e) => e.toLowerCase())
          .filter((e) => e !== sender.email.toLowerCase());
        if (candidateEmails.length > 0) {
          recipient = await OutreachRecipient.findOne({
            email: { $in: candidateEmails },
            assignedSenderId: String(sender._id),
            status: { $in: ['sent', 'scheduled'] },
          }).sort({ lastSentAt: -1 });
        }
      }

      if (!recipient) continue;

      if (isBounce) {
        recipient.status = 'bounced';
        recipient.bouncedAt = new Date();
        await addSuppression(recipient.email, 'bounced', { source: recipient.campaignId });
        recipient.nextSendAt = undefined;
        recipient.lastError = subject.slice(0, 200);
        await recipient.save();

        await OutreachCampaign.updateOne(
          { _id: recipient.campaignId },
          { $inc: { 'stats.bounced': 1 } }
        );

        await OutreachEvent.create({
          campaignId: recipient.campaignId,
          recipientId: String(recipient._id),
          recipientEmail: recipient.email,
          senderId: String(sender._id),
          senderEmail: sender.email,
          type: 'bounced',
          stepNumber: recipient.currentStep || 1,
          metadata: { subject, from: fromAddress },
        });

        await syncOutreachToLeadGen({
          recipient,
          eventType: 'bounced',
        });

        result.bouncesDetected += 1;
      } else {
        const campaign = await OutreachCampaign.findById(recipient.campaignId);
        recipient.status = 'replied';
        recipient.repliedAt = new Date();
        if (!campaign || campaign.stopOnReply) {
          recipient.nextSendAt = undefined;
        }
        await recipient.save();

        await OutreachCampaign.updateOne(
          { _id: recipient.campaignId },
          { $inc: { 'stats.replied': 1 } }
        );

        await OutreachEvent.create({
          campaignId: recipient.campaignId,
          recipientId: String(recipient._id),
          recipientEmail: recipient.email,
          senderId: String(sender._id),
          senderEmail: sender.email,
          type: 'replied',
          stepNumber: recipient.currentStep || 1,
          metadata: {
            subject,
            snippet: (parsed.text || '').trim().slice(0, 280),
          },
        });

        await syncOutreachToLeadGen({
          recipient,
          eventType: 'replied',
        });

        result.repliesDetected += 1;
      }
    }

    await OutreachSender.updateOne(
      { _id: sender._id },
      { $set: { lastImapSyncAt: new Date() } }
    );
  } catch (err: any) {
    result.error = err?.message || 'IMAP sync failed';
  } finally {
    if (connection) {
      try {
        connection.end();
      } catch {
        // ignore close error
      }
    }
  }

  return result;
}
