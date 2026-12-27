import imaps, { type ImapSimple } from 'imap-simple';
import { simpleParser, type ParsedMail } from 'mailparser';
import { decrypt } from '@/lib/encryption';
import {
  IOutreachSender,
  OutreachCampaign,
  OutreachEvent,
  OutreachRecipient,
  OutreachSender,
} from '@/models/outreach';
import { OutreachConversation, OutreachMessage } from '@/models/outreach/mailbox';
import { syncOutreachToLeadGen } from './leadGenSync';
import { tellAboutMail } from './mailAlert';
import { keepBounce, keepMailSentElsewhere, keepReceivedMail, mailKeyOf, referencesOf } from './mailStore';
import { addSuppression } from './suppression';

const BOUNCE_SENDER_REGEX = /mailer-daemon|postmaster|mail delivery|noreply@.*bounce/i;
const BOUNCE_SUBJECT_REGEX =
  /undeliverable|delivery status notification|returned mail|failure notice|mail delivery failed|address not found/i;

export interface ImapSyncResult {
  senderEmail: string;
  checkedMessages: number;
  repliesDetected: number;
  bouncesDetected: number;
  /** Mails that are new in the mailbox: every answer, not only a person's first. */
  newMails: number;
  error?: string;
}

/** Headers read per run, newest first. The mail itself is only read when it belongs in the ERP. */
const MAX_HEADERS = 500;
const MAX_MAILS = 60;
const CLOCK_DIFFERENCE_MS = 10 * 60_000;
const HEADERS = 'HEADER.FIELDS (FROM TO SUBJECT DATE MESSAGE-ID IN-REPLY-TO REFERENCES)';

interface Fetched {
  uid: number;
  body: Buffer;
}

/** One part of each mail, as the bytes that came in. The accounts are only read, nothing is marked as seen. */
function fetchPart(connection: ImapSimple, uids: number[], part: string): Promise<Fetched[]> {
  if (!uids.length) return Promise.resolve([]);
  return new Promise((resolve, reject) => {
    const found: Fetched[] = [];
    const request = (connection as any).imap.fetch(uids, { bodies: [part], markSeen: false });
    request.on('message', (message: any) => {
      const chunks: Buffer[] = [];
      let uid = 0;
      message.on('body', (stream: NodeJS.ReadableStream) => stream.on('data', (chunk: Buffer) => chunks.push(chunk)));
      message.once('attributes', (a: any) => (uid = a.uid));
      message.once('end', () => found.push({ uid, body: Buffer.concat(chunks) }));
    });
    request.once('error', reject);
    request.once('end', () => resolve(found));
  });
}

const uidsSince = (connection: ImapSimple, since: Date): Promise<number[]> =>
  new Promise((resolve, reject) =>
    (connection as any).imap.search([['SINCE', since.toUTCString()]], (err: Error | null, uids: number[]) => (err ? reject(err) : resolve(uids || [])))
  );

/** The folder where the mail account keeps what it sent, whatever its name is. */
export function sentFolderOf(boxes: Record<string, any> | null | undefined, path = ''): string {
  for (const [name, box] of Object.entries(boxes || {})) {
    if (box?.attribs?.some((a: string) => a.toLowerCase() === '\\sent')) return path + name;
    const inside = sentFolderOf(box?.children, `${path}${name}${box?.delimiter || '/'}`);
    if (inside) return inside;
  }
  return '';
}

const fromOf = (mail: ParsedMail) => mail.from?.value?.[0]?.address?.toLowerCase() || '';
const toOf = (mail: ParsedMail) => (Array.isArray(mail.to) ? mail.to : [mail.to]).flatMap((x) => x?.value || []).map((a) => a.address?.toLowerCase() || '');

/**
 * Reads the open folder. Only mail with people who were mailed from the ERP is taken in full,
 * everything else in the account stays unread by the ERP.
 */
async function mailsForTheErp(connection: ImapSimple, since: Date, who: (mail: ParsedMail) => string[]): Promise<{ checked: number; mails: ParsedMail[]; more: boolean }> {
  const uids = (await uidsSince(connection, since)).sort((a, b) => a - b).slice(-MAX_HEADERS);
  const headers = await Promise.all(
    (await fetchPart(connection, uids, HEADERS)).map(async ({ uid, body }) => ({ uid, mail: await simpleParser(body) }))
  );
  const keyOf = (mail: ParsedMail) => mailKeyOf({ messageId: mail.messageId, from: fromOf(mail), date: mail.date, subject: mail.subject });
  const people = [...new Set(headers.flatMap((h) => who(h.mail)).filter(Boolean))];
  const refs = [...new Set(headers.flatMap((h) => referencesOf(h.mail)))];
  const [kept, conversations, recipients, answered, answeredEarlier] = await Promise.all([
    OutreachMessage.find({ mailKey: { $in: headers.map((h) => keyOf(h.mail)) } }).select({ mailKey: 1 }).lean(),
    OutreachConversation.find({ contactEmail: { $in: people } }).select({ contactEmail: 1, createdAt: 1 }).lean(),
    OutreachRecipient.find({ email: { $in: people }, lastSentAt: { $ne: null } }).select({ email: 1, createdAt: 1 }).lean(),
    OutreachMessage.find({ messageId: { $in: refs } }).select({ messageId: 1 }).lean(),
    OutreachRecipient.find({ messageIds: { $in: refs } }).select({ messageIds: 1 }).lean(),
  ]);
  const had = new Set(kept.map((m) => m.mailKey));
  /** Since when the ERP knows a person. What they wrote before that has nothing to do with it. */
  const knownSince = new Map<string, number>();
  for (const [email, at] of [...conversations.map((c) => [c.contactEmail, c.createdAt] as const), ...recipients.map((r) => [r.email, r.createdAt] as const)]) {
    knownSince.set(email, Math.min(knownSince.get(email) ?? Infinity, new Date(at).getTime() - CLOCK_DIFFERENCE_MS));
  }
  const isKnown = (person: string, mail: ParsedMail) => (mail.date?.getTime() ?? Date.now()) >= (knownSince.get(person) ?? Infinity);
  const ours = new Set([...answered.map((m) => m.messageId), ...answeredEarlier.flatMap((r) => r.messageIds)]);
  const news = headers.filter(({ mail }) => !had.has(keyOf(mail)));
  const forUs = news.filter(({ mail }) => who(mail).some((p) => isKnown(p, mail)) || referencesOf(mail).some((r) => ours.has(r)));
  // Whose mail came back is only written inside it, so these are read last and looked through.
  const cameBack = news.filter((h) => !forUs.includes(h) && isBounceMail(h.mail));
  const wanted = [...forUs, ...cameBack].slice(0, MAX_MAILS).map((h) => h.uid);
  const mails: ParsedMail[] = [];
  // Oldest first, so a conversation is put together in the order it was written.
  for (const { body } of await fetchPart(connection, wanted, '')) {
    // Pictures inside the text would be copied into the database, so they are left out.
    mails.push(await simpleParser(body, { keepCidLinks: true }));
  }
  return { checked: headers.length, mails, more: forUs.length > MAX_MAILS };
}

/** "Still trying to deliver" looks like a failed delivery, but the mail may well arrive. */
export function isDelayNotice(mail: Pick<ParsedMail, 'subject' | 'text' | 'attachments'>): boolean {
  const report = (mail.attachments || []).find((a) => a.contentType === 'message/delivery-status')?.content?.toString('utf8') || '';
  const action = `${report}\n${mail.text || ''}`.match(/^Action:\s*(\w+)/im)?.[1]?.toLowerCase();
  return action ? action === 'delayed' : /\(delay(?:ed)?\)|delivery (?:is )?delayed|delayed mail|still being retried/i.test(mail.subject || '');
}

const isBounceMail = (mail: ParsedMail) => BOUNCE_SENDER_REGEX.test(fromOf(mail)) || BOUNCE_SUBJECT_REGEX.test(mail.subject || '');

/**
 * Connects to a single sender's IMAP account, reads recent messages since last sync
 * (or last 48h), keeps the conversations for the mailbox, detects replies & bounces against
 * OutreachRecipient records, halts follow-up sequences, and syncs Lead Gen Engine.
 */
export async function syncSenderImapReplies(sender: IOutreachSender): Promise<ImapSyncResult> {
  const result: ImapSyncResult = {
    senderEmail: sender.email,
    checkedMessages: 0,
    repliesDetected: 0,
    bouncesDetected: 0,
    newMails: 0,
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

  let connection: ImapSimple | null = null;

  try {
    const startedAt = new Date();
    connection = await imaps.connect({
      imap: {
        user: imapUser,
        password: imapPass,
        host: sender.imapHost,
        port: Number(sender.imapPort || 993),
        tls: sender.imapSecure !== false,
        authTimeout: 12000,
        socketTimeout: 60000,
        // Verify the mail server's certificate (and its hostname) so a man-in-the-middle
        // cannot read the mailbox password or messages.
        tlsOptions: { rejectUnauthorized: true, servername: sender.imapHost },
      } as any,
    });
    // A connection that drops later is reported by the command that was waiting for it.
    connection.on('error', () => {});

    const ownAddress = sender.email.toLowerCase();
    const sinceDate = sender.lastImapSyncAt
      ? new Date(sender.lastImapSyncAt.getTime() - 10 * 60 * 1000) // 10 min overlap safety
      : new Date(Date.now() - 48 * 60 * 60 * 1000);

    // What was answered from Gmail or a phone comes first, so the inbox finds it in place.
    // Not every account shows its Sent folder; the inbox is read all the same.
    try {
      const sentFolder = sentFolderOf(await (connection as any).getBoxes());
      if (sentFolder) {
        await connection.openBox(sentFolder);
        const sent = await mailsForTheErp(connection, sinceDate, toOf);
        for (const mail of sent.mails) {
          if (fromOf(mail) === ownAddress && (await keepMailSentElsewhere(mail, sender))) result.newMails += 1;
        }
      }
    } catch (err: any) {
      console.warn('[Outreach mailbox] Sent folder not read:', err?.message);
    }

    await connection.openBox('INBOX');
    const inbox = await mailsForTheErp(connection, sinceDate, (mail) => [fromOf(mail)]);
    result.checkedMessages = inbox.checked;

    for (const parsed of inbox.mails) {
      const fromAddress = fromOf(parsed);
      const subject = parsed.subject || '';
      const refIds = referencesOf(parsed);

      if (!fromAddress || fromAddress === ownAddress) continue;

      const isBounce = isBounceMail(parsed);
      if (isBounce && isDelayNotice(parsed)) continue;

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
          .filter((e) => e !== ownAddress);
        if (candidateEmails.length > 0) {
          recipient = await OutreachRecipient.findOne({
            email: { $in: candidateEmails },
            assignedSenderId: String(sender._id),
            status: { $in: ['sent', 'scheduled'] },
          }).sort({ lastSentAt: -1 });
        }
      }

      // Every answer goes in the mailbox. The numbers below count a person's first one.
      if (!isBounce) {
        const mailed =
          recipient ||
          (await OutreachRecipient.findOne({ email: fromAddress, lastSentAt: { $ne: null } }).sort({ lastSentAt: -1 }));
        if (!(await keepReceivedMail(parsed, sender, mailed))) continue;
        result.newMails += 1;
        await tellAboutMail(parsed, sender);
      }

      if (!recipient) continue;

      if (isBounce) {
        await keepBounce(parsed, recipient);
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
        // Counted once, also when the campaign goes on after an answer and more of them come in.
        const isFirst = !recipient.repliedAt;
        recipient.repliedAt = new Date();
        if (!campaign || campaign.stopOnReply || !recipient.nextSendAt) {
          recipient.status = 'replied';
          recipient.nextSendAt = undefined;
        }
        await recipient.save();
        if (!isFirst) continue;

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

    // With more mail waiting than one run takes, the next run starts from the same day again.
    if (!inbox.more) await OutreachSender.updateOne({ _id: sender._id }, { $set: { lastImapSyncAt: startedAt } });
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

/** How often a mail account is read while someone has the mailbox open. */
const CHECK_EVERY_MS = 45_000;
/** A run that never came back does not keep others away for longer than this. */
const RUN_LOCK_MS = 3 * 60_000;

/**
 * Reads every connected account. Several people can have the mailbox open at the same time, so an
 * account that is being read or was read a moment ago is left out. `now` skips only that last wait.
 */
export async function checkMail({ now = false } = {}): Promise<ImapSyncResult[]> {
  const senders = await OutreachSender.find({ imapEnabled: true, status: { $ne: 'paused' } });
  const results: ImapSyncResult[] = [];
  for (const sender of senders) {
    const at = Date.now();
    const free = { $or: [{ imapLockedUntil: null }, { imapLockedUntil: { $lte: new Date(at) } }] };
    const due = { $or: [{ lastImapCheckAt: null }, { lastImapCheckAt: { $lte: new Date(at - CHECK_EVERY_MS) } }] };
    const mine = await OutreachSender.updateOne(
      { _id: sender._id, $and: now ? [free] : [free, due] },
      { $set: { lastImapCheckAt: new Date(at), imapLockedUntil: new Date(at + RUN_LOCK_MS) } }
    );
    if (mine.modifiedCount !== 1) continue;
    const result = await syncSenderImapReplies(sender);
    await OutreachSender.updateOne(
      { _id: sender._id },
      { $set: { imapLockedUntil: null, imapError: (result.error || '').slice(0, 300) } }
    );
    results.push(result);
  }
  return results;
}
