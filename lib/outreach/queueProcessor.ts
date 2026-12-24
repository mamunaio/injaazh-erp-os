import connectToDatabase from '@/lib/mongodb';
import {
  IOutreachSender,
  OutreachCampaign,
  OutreachEvent,
  OutreachRecipient,
  OutreachSender,
} from '@/models/outreach';
import { prepareTrackedEmail, renderTemplateString } from './templateEngine';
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

function isWithinCampaignSchedule(
  schedule?: { daysOfWeek?: number[]; startHour?: number; endHour?: number; timezone?: string },
  mode?: string
): boolean {
  // Client updates can send immediately without cold-outreach window restriction
  if (mode === 'client_update') return true;
  if (!schedule) return true;

  const now = new Date();
  const tz = schedule.timezone || 'UTC';
  let day = now.getUTCDay();
  let hour = now.getUTCHours();

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      hour: 'numeric',
      hour12: false,
    }).formatToParts(now);
    const weekdayMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const w = parts.find((p) => p.type === 'weekday')?.value;
    const h = parts.find((p) => p.type === 'hour')?.value;
    if (w && weekdayMap[w] !== undefined) day = weekdayMap[w];
    if (h !== undefined) hour = Number(h) % 24;
  } catch {
    // fallback to UTC
  }

  const allowedDays = Array.isArray(schedule.daysOfWeek) && schedule.daysOfWeek.length > 0
    ? schedule.daysOfWeek
    : [0, 1, 2, 3, 4, 5, 6];

  if (!allowedDays.includes(day)) return false;

  const start = typeof schedule.startHour === 'number' ? schedule.startHour : 0;
  const end = typeof schedule.endHour === 'number' ? schedule.endHour : 23;
  if (start <= end) {
    return hour >= start && hour <= end;
  }
  return hour >= start || hour <= end;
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
      !isWithinCampaignSchedule(campaign.schedule, campaign.mode)
    ) {
      summary.skippedReasons.push(`Campaign "${campaign.name}" is outside its sending window.`);
      continue;
    }

    if (!campaign.steps || campaign.steps.length === 0) {
      summary.skippedReasons.push(`Campaign "${campaign.name}" has no steps.`);
      continue;
    }

    // Load active senders assigned to this campaign
    const senders = await OutreachSender.find({
      _id: { $in: campaign.senderIds || [] },
      status: 'active',
    }).sort({ sentToday: 1, lastSentAt: 1 });

    if (senders.length === 0) {
      summary.skippedReasons.push(`Campaign "${campaign.name}" has no active senders.`);
      continue;
    }

    // Due recipients that no other run currently holds
    const remainingBudget = maxBatch - summary.processed;
    const dueRecipients = await OutreachRecipient.find({
      campaignId: String(campaign._id),
      status: { $in: ['pending', 'scheduled'] },
      $and: [
        { $or: [{ nextSendAt: { $lte: now } }, { nextSendAt: { $exists: false } }, { nextSendAt: null }] },
        UNLOCKED(now),
      ],
    })
      .sort({ nextSendAt: 1, createdAt: 1 })
      .limit(remainingBudget);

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

    const suppressed = await findSuppressed(dueRecipients.map((r) => r.email));

    for (const candidate of dueRecipients) {
      if (summary.processed >= maxBatch) break;

      // Global suppression list wins over every campaign.
      if (suppressed.has(candidate.email)) {
        await OutreachRecipient.updateOne(
          { _id: candidate._id, status: { $in: ['pending', 'scheduled'] } },
          { $set: { status: 'suppressed', lastError: 'On the suppression list', lockedUntil: null }, $unset: { nextSendAt: 1 } }
        );
        summary.suppressed += 1;
        continue;
      }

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
        const step = campaign.steps[nextStepIndex];
        if (!step) {
          // Recipient finished all steps
          recipient.status = 'sent';
          recipient.nextSendAt = undefined;
          await recipient.save();
          continue;
        }

        // Select sender: keep sticky assigned sender for follow-ups if eligible, else Inbox Rotation
        const isSenderEligible = (s: IOutreachSender) => {
          if (s.sentToday >= s.dailyLimit) return false;
          if (s.lastSentAt && s.minDelaySeconds > 0 && campaign.mode === 'cold_outreach') {
            const elapsedSec = (Date.now() - new Date(s.lastSentAt).getTime()) / 1000;
            if (elapsedSec < s.minDelaySeconds) return false;
          }
          return true;
        };
        const ordered: IOutreachSender[] = [];
        if (recipient.assignedSenderId) {
          const sticky = senders.find((s) => String(s._id) === recipient.assignedSenderId);
          if (sticky && isSenderEligible(sticky)) ordered.push(sticky);
        }
        ordered.push(
          ...senders
            .filter((s) => isSenderEligible(s) && !ordered.includes(s))
            .sort((a, b) => a.sentToday - b.sentToday)
        );

        // Reserve a daily-quota slot atomically (safe across parallel runs)
        let chosenSender: IOutreachSender | undefined;
        for (const s of ordered) {
          if (await reserveSenderSlot(s)) {
            chosenSender = s;
            break;
          }
          s.sentToday = s.dailyLimit; // someone else used the last slot
        }

        if (!chosenSender) {
          summary.skippedReasons.push(
            `Senders for "${campaign.name}" reached daily limit or throttle delay.`
          );
          break;
        }

        // Build merge variables
        const mergeVars: Record<string, string> = {
          email: recipient.email,
          name: recipient.name || '',
          firstName: (recipient.name || '').split(' ')[0] || '',
          company: recipient.company || '',
          ...(recipient.variables || {}),
        };

        const renderedSubject = renderTemplateString(step.subject, mergeVars);
        const renderedHtml = renderTemplateString(step.bodyHtml, mergeVars);

        const tracked = prepareTrackedEmail({
          html: renderedHtml,
          baseUrl,
          trackingToken: recipient.trackingToken,
          stepNumber: step.stepNumber || nextStepIndex + 1,
          trackOpens: campaign.trackOpens,
          trackClicks: campaign.trackClicks,
          includeUnsubscribe: campaign.includeUnsubscribe,
        });

        const lastMsgId =
          recipient.messageIds && recipient.messageIds.length > 0
            ? recipient.messageIds[recipient.messageIds.length - 1]
            : undefined;

        const dispatchRes = await dispatchOutreachEmail(chosenSender, {
          to: recipient.email,
          toName: recipient.name || undefined,
          subject: renderedSubject,
          html: tracked.html,
          text: tracked.text,
          inReplyTo: nextStepIndex > 0 ? lastMsgId : undefined,
          references: nextStepIndex > 0 ? recipient.messageIds : undefined,
          unsubscribeUrl: campaign.includeUnsubscribe ? tracked.unsubscribeUrl : undefined,
        });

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
            toName: recipient.name === recipient.company ? '' : recipient.name,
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
