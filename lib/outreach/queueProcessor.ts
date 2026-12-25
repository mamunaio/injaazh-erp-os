import { POSTAL_LINE } from '@/lib/companyInfo';
import connectToDatabase from '@/lib/mongodb';
import {
  IOutreachRecipient,
  IOutreachSender,
  OutreachCampaign,
  OutreachEvent,
  OutreachRecipient,
  OutreachSender,
  type RecipientStatus,
} from '@/models/outreach';
import { LeadGenProspectModel } from '@/models/leadGen';
import { TALKING, isSendingTime, wrongUsageFor } from './campaignRules';
import { checkMail } from './imapSync';
import { personName, renderStep } from './personalize';
import { prepareTrackedEmail } from './templateEngine';
import { dispatchOutreachEmail } from './transport';
import { syncOutreachToLeadGen } from './leadGenSync';
import { keepSentMail } from './mailStore';
import { OutreachConversation } from '@/models/outreach/mailbox';
import { addSuppression, findSuppressed } from './suppression';
import { retryDelayMs, shouldRetry } from './retryPolicy';
import { releaseSenderSlot, reserveSenderSlot } from './senderQuota';

/** How long a claimed recipient stays locked if a run crashes mid-send. */
const CLAIM_LOCK_MS = 10 * 60_000;

const UNLOCKED = (now: Date) => ({
  $or: [{ lockedUntil: null }, { lockedUntil: { $exists: false } }, { lockedUntil: { $lte: now } }],
});

export interface QueueBatchResult {
  processed: number;
  sent: number;
  failed: number;
  bounced: number;
  /** Temporary failures re-queued for another attempt. */
  retried: number;
  /** Recipients skipped because they are on the suppression list. */
  suppressed: number;
  skippedReasons: string[];
}

function getTodayDateString(): string {
  return new Date().toISOString().split('T')[0];
}

/** Answers that came in later than this may not be known when a follow-up goes out. */
const READ_WITHIN_MS = 15 * 60_000;

const secondsApart = (s: IOutreachSender) => s.minDelaySeconds || 0;

const isLocal = (host: string) => ['localhost', '127.0.0.1', '[::1]'].includes(host);

/**
 * An ERP that runs on a PC works with the same campaigns as the live one, but links to "localhost"
 * lead nowhere for the people who get the mail. A pretend mail server on the same PC is fine.
 */
function linksWork(baseUrl: string, senders: IOutreachSender[]): boolean {
  try {
    return !isLocal(new URL(baseUrl).hostname) || senders.every((s) => s.providerType === 'smtp' && isLocal(s.smtpHost || ''));
  } catch {
    return false;
  }
}

/** Reads the mail accounts, and tells which of them could not be read: their follow-ups have to wait. */
async function accountsNotRead(ids: string[]): Promise<Map<string, string>> {
  await checkMail().catch((err) => console.error('[Outreach queue] Mail not read:', err));
  const accounts = await OutreachSender.find({ _id: { $in: ids }, imapEnabled: true });
  const late = accounts.filter((s) => !s.lastImapSyncAt || Date.now() - new Date(s.lastImapSyncAt).getTime() > READ_WITHIN_MS);
  return new Map(late.map((s) => [String(s._id), s.email]));
}

/** Takes a person out of the queue without sending. Whoever had a mail before stays "sent". */
async function takeOut(recipient: IOutreachRecipient, why: string, status?: RecipientStatus): Promise<void> {
  await OutreachRecipient.updateOne(
    { _id: recipient._id, status: { $in: ['pending', 'scheduled'] } },
    {
      $set: { status: status || (recipient.currentStep > 0 ? 'sent' : 'suppressed'), lastError: why, lockedUntil: null },
      $unset: { nextSendAt: 1 },
    }
  );
}

/** People who were in touch since they were put in the campaign, on another way than by answering its mail. */
async function inTouchSince(recipients: IOutreachRecipient[]): Promise<Map<string, string>> {
  const [wrote, leads] = await Promise.all([
    OutreachConversation.find({ contactEmail: { $in: recipients.map((r) => r.email) }, lastInAt: { $ne: null } }).lean(),
    LeadGenProspectModel.find({
      id: { $in: recipients.filter((r) => r.sourceType === 'lead_gen_prospect').map((r) => r.sourceId || '') },
      status: { $in: [...TALKING, 'Suppressed'] },
    }).lean(),
  ]);
  const found = new Map<string, string>();
  for (const r of recipients) {
    const lead = r.sourceType === 'lead_gen_prospect' && leads.find((l) => l.id === r.sourceId);
    if (lead) found.set(String(r._id), `Stopped: the lead is at "${lead.status}"`);
    else if (wrote.some((c) => c.contactEmail === r.email && new Date(c.lastInAt!) > new Date(r.createdAt))) found.set(String(r._id), 'Stopped: they wrote to you');
  }
  return found;
}

/**
 * Processes due outreach emails across all running campaigns using MongoDB
 * as the durable queue, respecting sender daily limits, minDelaySeconds,
 * Inbox Rotation, and multi-step follow-up schedules.
 */
export async function processOutreachQueue(options?: {
  maxBatch?: number;
  baseUrl?: string;
  campaignId?: string;
  ignoreScheduleWindow?: boolean;
}): Promise<QueueBatchResult> {
  await connectToDatabase();

  const maxBatch = Math.min(Math.max(options?.maxBatch ?? 8, 1), 25);
  const baseUrl =
    options?.baseUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    process.env.NEXTAUTH_URL ||
    'http://localhost:3000';
  const today = getTodayDateString();
  const now = new Date();

  const summary: QueueBatchResult = {
    processed: 0,
    sent: 0,
    failed: 0,
    bounced: 0,
    retried: 0,
    suppressed: 0,
    skippedReasons: [],
  };

  // 1. Reset daily counters for senders whose lastResetDate !== today
  await OutreachSender.updateMany(
    { lastResetDate: { $ne: today } },
    { $set: { sentToday: 0, lastResetDate: today } }
  );

  // 2. Load running campaigns
  const campaignQuery: Record<string, any> = { status: 'running' };
  if (options?.campaignId) campaignQuery._id = options.campaignId;

  const campaigns = await OutreachCampaign.find(campaignQuery).sort({ createdAt: 1 });
  if (campaigns.length === 0) {
    summary.skippedReasons.push('No running campaigns.');
    return summary;
  }

  for (const campaign of campaigns) {
    if (summary.processed >= maxBatch) break;

    if (
      !options?.ignoreScheduleWindow &&
      // Client updates go out at once, the hours are for cold mail.
      campaign.mode !== 'client_update' &&
      !isSendingTime(campaign.schedule)
    ) {
      summary.skippedReasons.push(`"${campaign.name}" waits for its sending hours.`);
      continue;
    }

    if (!campaign.steps || campaign.steps.length === 0) {
      summary.skippedReasons.push(`Campaign "${campaign.name}" has no steps.`);
      continue;
    }

    // The accounts of this campaign, without any that is kept for another kind of mail:
    // what an account is for can change after the campaign was made.
    const senders = await OutreachSender.find({
      _id: { $in: campaign.senderIds || [] },
      status: 'active',
      usageMode: { $ne: wrongUsageFor(campaign.mode) },
    }).sort({ sentToday: 1, lastSentAt: 1 });

    if (senders.length === 0) {
      summary.skippedReasons.push(`"${campaign.name}" has no account that can send it. Look at Mail settings.`);
      continue;
    }
    if ((campaign.includeUnsubscribe || campaign.trackClicks || campaign.trackOpens) && !linksWork(baseUrl, senders)) {
      summary.skippedReasons.push(`"${campaign.name}" was not sent: this ERP runs on a PC, so the links in its mails would not work. Send it from the live address.`);
      continue;
    }

    // Due recipients that no other run currently holds
    const remainingBudget = maxBatch - summary.processed;
    const due = {
      campaignId: String(campaign._id),
      status: { $in: ['pending', 'scheduled'] as RecipientStatus[] },
      $and: [
        { $or: [{ nextSendAt: { $lte: now } }, { nextSendAt: { $exists: false } }, { nextSendAt: null }] },
        UNLOCKED(now),
      ],
    };
    // Follow-ups go first, or a long list of new people would push them back for days. New people are
    // fetched as well, for when the follow-ups have to wait.
    const [followUps, firstMails] = await Promise.all(
      [{ $gt: 0 }, 0].map((currentStep) => OutreachRecipient.find({ ...due, currentStep }).sort({ nextSendAt: 1, createdAt: 1 }).limit(remainingBudget))
    );
    const dueRecipients = [...followUps, ...firstMails];

    if (dueRecipients.length === 0) {
      // Check if campaign has any remaining pending/scheduled recipients at all
      const stillPending = await OutreachRecipient.countDocuments({
        campaignId: String(campaign._id),
        status: { $in: ['pending', 'scheduled'] },
      });
      if (stillPending === 0) {
        campaign.status = 'completed';
        campaign.completedAt = new Date();
        await campaign.save();
      }
      continue;
    }

    // Answers first: nobody gets a "just checking in" an hour after they replied.
    const notRead =
      campaign.stopOnReply && followUps.length ? await accountsNotRead(followUps.map((r) => r.assignedSenderId || '')) : new Map<string, string>();
    for (const email of notRead.values()) {
      summary.skippedReasons.push(`Follow-ups of "${campaign.name}" wait: ${email} could not be read, so a reply could be missed.`);
    }
    const [suppressed, inTouch] = await Promise.all([
      findSuppressed(dueRecipients.map((r) => r.email)),
      campaign.stopOnReply && campaign.mode === 'cold_outreach' ? inTouchSince(dueRecipients) : new Map<string, string>(),
    ]);

    for (const candidate of dueRecipients) {
      if (summary.processed >= maxBatch) break;

      // Global suppression list wins over every campaign.
      if (suppressed.has(candidate.email)) {
        await takeOut(candidate, 'On the suppression list', 'suppressed');
        summary.suppressed += 1;
        continue;
      }
      const touched = inTouch.get(String(candidate._id));
      if (touched) {
        await takeOut(candidate, touched);
        continue;
      }
      if (candidate.currentStep > 0 && notRead.has(candidate.assignedSenderId || '')) continue;

      // Atomically claim this recipient's current step. Another run that got here
      // first holds the lock, so this one skips it instead of sending twice.
      const recipient = await OutreachRecipient.findOneAndUpdate(
        {
          _id: candidate._id,
          currentStep: candidate.currentStep,
          status: { $in: ['pending', 'scheduled'] },
          ...UNLOCKED(new Date()),
        },
        { $set: { lockedUntil: new Date(Date.now() + CLAIM_LOCK_MS) } },
        { new: true }
      );
      if (!recipient) continue;

      try {
        const nextStepIndex = recipient.currentStep; // 0-based index into campaign.steps

        // The last run stopped between handing over this mail and writing that down. It may have
        // arrived, and the same cold mail twice is worse than one that is missing.
        if (recipient.sendingStep) {
          recipient.sendingStep = 0;
          recipient.status = 'failed';
          recipient.nextSendAt = undefined;
          recipient.lastError = `The ERP stopped while mail ${nextStepIndex + 1} was going out. It may have arrived, so it is not sent again.`;
          await recipient.save();
          summary.failed += 1;
          await OutreachCampaign.updateOne({ _id: campaign._id }, { $inc: { 'stats.failed': 1 } });
          continue;
        }

        const step = campaign.steps[nextStepIndex];
        if (!step) {
          // Recipient finished all steps
          recipient.status = 'sent';
          recipient.nextSendAt = undefined;
          await recipient.save();
          continue;
        }

        const spacing = campaign.mode === 'cold_outreach' ? secondsApart : () => 0;
        const isSenderEligible = (s: IOutreachSender) => {
          if (s.status !== 'active' || s.sentToday >= s.dailyLimit) return false;
          return !s.lastSentAt || (Date.now() - new Date(s.lastSentAt).getTime()) / 1000 >= spacing(s);
        };
        if (!senders.some(isSenderEligible)) {
          summary.skippedReasons.push(`"${campaign.name}" waits: its accounts reached the limit for today or have just sent a mail.`);
          break;
        }

        // A follow-up comes from the address that wrote first, also when that means waiting for it.
        const own = senders.find((s) => String(s._id) === recipient.assignedSenderId);
        const ordered = own ? [own].filter(isSenderEligible) : senders.filter(isSenderEligible).sort((a, b) => a.sentToday - b.sentToday);

        // Reserve a daily-quota slot atomically (safe across parallel runs)
        let chosenSender: IOutreachSender | undefined;
        for (const s of ordered) {
          if (await reserveSenderSlot(s, spacing(s))) {
            chosenSender = s;
            break;
          }
          s.sentToday = s.dailyLimit; // another run took the last slot
        }
        if (!chosenSender) continue;

        const { subject: renderedSubject, html: renderedHtml } = renderStep(step, recipient);

        const tracked = prepareTrackedEmail({
          html: renderedHtml,
          baseUrl,
          trackingToken: recipient.trackingToken,
          stepNumber: step.stepNumber || nextStepIndex + 1,
          trackOpens: campaign.trackOpens,
          trackClicks: campaign.trackClicks,
          includeUnsubscribe: campaign.includeUnsubscribe,
          postalLine: campaign.mode === 'cold_outreach' ? POSTAL_LINE : undefined,
        });

        // Some providers answer with a number of their own, which means nothing to a mail program.
        const earlierIds = (recipient.messageIds || []).filter((x) => /^<[^<>\s]+>$/.test(x));

        recipient.sendingStep = nextStepIndex + 1;
        await recipient.save();
        const dispatchRes = await dispatchOutreachEmail(chosenSender, {
          to: recipient.email,
          toName: personName(recipient.name, recipient.company) || undefined,
          subject: renderedSubject,
          html: tracked.html,
          text: tracked.text,
          inReplyTo: earlierIds.at(-1),
          references: earlierIds.length ? earlierIds : undefined,
          unsubscribeUrl: campaign.includeUnsubscribe ? tracked.unsubscribeUrl : undefined,
        });
        recipient.sendingStep = 0;

        // The account can't send, whoever the mail is for. This person keeps the place in the queue.
        if (dispatchRes.senderProblem) {
          await recipient.save();
          await releaseSenderSlot(chosenSender);
          const problem = (dispatchRes.error || 'The mail account cannot send').slice(0, 300);
          if (dispatchRes.senderProblem === 'limit') {
            chosenSender.sentToday = chosenSender.dailyLimit;
            await OutreachSender.updateOne({ _id: chosenSender._id }, { $set: { sentToday: chosenSender.dailyLimit, lastError: problem } });
            summary.skippedReasons.push(`${chosenSender.email} reached the limit of its mail provider and goes on tomorrow.`);
          } else {
            chosenSender.status = 'error';
            await OutreachSender.updateOne({ _id: chosenSender._id }, { $set: { status: 'error', lastError: problem } });
            summary.skippedReasons.push(`${chosenSender.email} cannot send: ${problem}`);
          }
          continue;
        }

        summary.processed += 1;

        if (dispatchRes.success) {
          summary.sent += 1;
          const completedStepNumber = nextStepIndex + 1;
          const followingStep = campaign.steps[completedStepNumber];

          recipient.currentStep = completedStepNumber;
          recipient.lastSentAt = new Date();
          recipient.assignedSenderId = String(chosenSender._id);
          recipient.lastError = '';
          recipient.attempts = 0;
          if (dispatchRes.messageId) {
            recipient.messageIds = [...(recipient.messageIds || []), dispatchRes.messageId];
          }

          let nextFollowUpIso = '';
          if (followingStep) {
            const delayMs = Math.max(followingStep.delayDays || 1, 1) * 24 * 60 * 60 * 1000;
            const nextDate = new Date(Date.now() + delayMs);
            recipient.status = 'scheduled';
            recipient.nextSendAt = nextDate;
            nextFollowUpIso = nextDate.toISOString().split('T')[0];
          } else {
            recipient.status = 'sent';
            recipient.nextSendAt = undefined;
          }
          await recipient.save();

          await OutreachSender.updateOne({ _id: chosenSender._id }, { $set: { lastError: '' } });

          await OutreachCampaign.updateOne(
            { _id: campaign._id },
            { $inc: { 'stats.sent': 1 } }
          );

          await OutreachEvent.create({
            campaignId: String(campaign._id),
            recipientId: String(recipient._id),
            recipientEmail: recipient.email,
            senderId: String(chosenSender._id),
            senderEmail: chosenSender.email,
            type: 'sent',
            stepNumber: completedStepNumber,
            metadata: { subject: renderedSubject, messageId: dispatchRes.messageId },
          });

          await syncOutreachToLeadGen({
            recipient,
            eventType: 'sent',
            stepNumber: completedStepNumber,
            nextFollowUpDate: nextFollowUpIso || undefined,
          });

          // A follow-up goes under the first mail to this person.
          const earlier =
            nextStepIndex > 0
              ? await OutreachConversation.findOne({ recipientId: String(recipient._id) }).sort({ lastAt: -1 }).lean()
              : null;
          await keepSentMail({
            sender: chosenSender,
            to: recipient.email,
            toName: personName(recipient.name, recipient.company),
            company: recipient.company,
            subject: renderedSubject,
            html: renderedHtml,
            messageId: dispatchRes.messageId,
            prospectId: recipient.sourceType === 'lead_gen_prospect' ? recipient.sourceId : '',
            campaignId: String(campaign._id),
            recipientId: String(recipient._id),
            trackedStep: campaign.trackOpens ? step.stepNumber || nextStepIndex + 1 : 0,
            unsubscribe: campaign.includeUnsubscribe,
            conversationId: earlier ? String(earlier._id) : undefined,
          });
        } else if (dispatchRes.isBounce) {
          summary.bounced += 1;
          recipient.status = 'bounced';
          recipient.bouncedAt = new Date();
          recipient.nextSendAt = undefined;
          recipient.lastError = dispatchRes.error || 'Hard bounce';
          await recipient.save();

          await addSuppression(recipient.email, 'bounced', { source: String(campaign._id) });

          await OutreachCampaign.updateOne(
            { _id: campaign._id },
            { $inc: { 'stats.bounced': 1 } }
          );

          await OutreachEvent.create({
            campaignId: String(campaign._id),
            recipientId: String(recipient._id),
            recipientEmail: recipient.email,
            senderId: String(chosenSender._id),
            senderEmail: chosenSender.email,
            type: 'bounced',
            stepNumber: nextStepIndex + 1,
            metadata: { error: dispatchRes.error },
          });

          await syncOutreachToLeadGen({
            recipient,
            eventType: 'bounced',
          });
        } else {
          // Nothing went out: give the quota slot back.
          await releaseSenderSlot(chosenSender);

          const attempts = (recipient.attempts || 0) + 1;
          recipient.attempts = attempts;
          recipient.lastError = dispatchRes.error || 'Dispatch error';

          if (shouldRetry(attempts, dispatchRes.isTransient)) {
            summary.retried += 1;
            recipient.status = 'scheduled';
            recipient.nextSendAt = new Date(Date.now() + retryDelayMs(attempts));
            await recipient.save();
            continue;
          }

          summary.failed += 1;
          recipient.status = 'failed';
          recipient.nextSendAt = undefined;
          await recipient.save();

          await OutreachCampaign.updateOne(
            { _id: campaign._id },
            { $inc: { 'stats.failed': 1 } }
          );

          await OutreachEvent.create({
            campaignId: String(campaign._id),
            recipientId: String(recipient._id),
            recipientEmail: recipient.email,
            senderId: String(chosenSender._id),
            senderEmail: chosenSender.email,
            type: 'failed',
            stepNumber: nextStepIndex + 1,
            metadata: { error: dispatchRes.error, attempts },
          });
        }
      } finally {
        await OutreachRecipient.updateOne({ _id: recipient._id }, { $set: { lockedUntil: null } });
      }
    }
  }

  return summary;
}
