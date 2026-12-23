import { LeadGenProspectModel, LeadGenDailyLogModel } from '@/models/leadGen';
import { IOutreachRecipient } from '@/models/outreach';

function todayIsoDate(): string {
  return new Date().toISOString().split('T')[0];
}

async function incrementDailyLogField(
  field: 'emailsSent' | 'bounced' | 'replies' | 'positiveReplies',
  amount = 1
) {
  const date = todayIsoDate();
  const existing = await LeadGenDailyLogModel.findOne({ date });
  if (existing) {
    await LeadGenDailyLogModel.updateOne({ _id: existing._id }, { $inc: { [field]: amount } });
  } else {
    await LeadGenDailyLogModel.create({
      id: `log-${date}-${Date.now()}`,
      date,
      emailsSent: field === 'emailsSent' ? amount : 0,
      bounced: field === 'bounced' ? amount : 0,
      replies: field === 'replies' ? amount : 0,
      positiveReplies: field === 'positiveReplies' ? amount : 0,
      auditsSent: 0,
      callsBooked: 0,
      note: 'Auto-synced from Outreach Hub',
    });
  }
}

/**
 * Syncs outreach sending/reply/bounce/unsubscribe events back to LeadGenProspect
 * and LeadGenDailyLog whenever the recipient originates from Lead Gen Engine.
 */
export async function syncOutreachToLeadGen(params: {
  recipient: Pick<IOutreachRecipient, 'sourceType' | 'sourceId' | 'email'>;
  eventType: 'sent' | 'replied' | 'bounced' | 'unsubscribed';
  stepNumber?: number;
  nextFollowUpDate?: string;
  /** One-off email: record the contact but never move the prospect backwards in the pipeline. */
  quickSend?: boolean;
}) {
  const { recipient, eventType, stepNumber = 1, nextFollowUpDate, quickSend } = params;
  if (recipient.sourceType !== 'lead_gen_prospect') return;
  // LinkedIn leads can have an empty email, so an empty address must never be used to look one up.
  if (!recipient.sourceId && !recipient.email) return;

  try {
    const query = recipient.sourceId
      ? { id: recipient.sourceId }
      : { businessEmail: new RegExp(`^${recipient.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };

    // Email events don't move a LinkedIn lead along its own steps. An unsubscribe still applies to everyone.
    const emailOnly = { ...query, channel: { $ne: 'linkedin' as const } };
    const today = todayIsoDate();

    if (eventType === 'sent' && quickSend) {
      await LeadGenProspectModel.updateOne(query, { $set: { lastContact: today } });
      await LeadGenProspectModel.updateOne(
        { ...emailOnly, status: { $in: ['New', 'Verified'] } },
        { $set: { status: 'Email 1 sent' } }
      );
      await incrementDailyLogField('emailsSent', 1);
    } else if (eventType === 'sent') {
      const nextStatus =
        stepNumber <= 1 ? 'Email 1 sent' : stepNumber === 2 ? 'Follow-up 1' : 'Follow-up 2';
      await LeadGenProspectModel.updateOne(emailOnly, {
        $set: {
          status: nextStatus,
          lastContact: today,
          ...(nextFollowUpDate ? { nextFollowUp: nextFollowUpDate } : {}),
        },
      });
      await incrementDailyLogField('emailsSent', 1);
    } else if (eventType === 'replied') {
      const lead = await LeadGenProspectModel.findOne(query).lean();
      // A reply marked by hand in Prospects is already counted from there.
      const countedByHand = Boolean(lead?.steps?.replied) && !lead?.replySynced;
      if (lead && !countedByHand) {
        await LeadGenProspectModel.updateOne(
          { id: lead.id },
          { $set: { 'steps.replied': lead.steps?.replied || today, replySynced: true } }
        );
      }
      await LeadGenProspectModel.updateOne(emailOnly, {
        $set: {
          status: 'Reply received',
          lastContact: today,
          nextFollowUp: '',
        },
      });
      if (!countedByHand) await incrementDailyLogField('replies', 1);
    } else if (eventType === 'bounced') {
      await LeadGenProspectModel.updateOne(emailOnly, {
        $set: {
          emailVerified: 'No',
          status: 'Suppressed',
          nextFollowUp: '',
        },
      });
      await incrementDailyLogField('bounced', 1);
    } else if (eventType === 'unsubscribed') {
      await LeadGenProspectModel.updateOne(query, {
        $set: {
          status: 'Suppressed',
          replyTag: 'Unsubscribe',
          nextFollowUp: '',
        },
      });
    }
  } catch (err) {
    console.error('[Outreach->LeadGen Sync] Error:', err);
  }
}
