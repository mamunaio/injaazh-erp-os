import crypto from 'crypto';
import connectToDatabase from '@/lib/mongodb';
import { isValidEmail } from '@/lib/emailService';
import {
  OutreachCampaign,
  OutreachEvent,
  OutreachRecipient,
  OutreachSender,
  type IOutreachCampaign,
} from '@/models/outreach';
import { LeadGenProspectModel } from '@/models/leadGen';
import { prepareTrackedEmail, renderTemplateString } from './templateEngine';
import { dispatchOutreachEmail } from './transport';
import { syncOutreachToLeadGen } from './leadGenSync';
import { keepSentMail } from './mailStore';
import { addSuppression, getSuppression } from './suppression';
import { releaseSenderSlot, reserveSenderSlot, resetDailyCountersIfNeeded } from './senderQuota';

/** Mails one person can send by hand, replies included: protects sender reputation from accidental loops. */
export const QUICK_SEND_LIMIT = { perHour: 60, windowSec: 3600 };

export const QUICK_SEND_LIMITS = { subject: 300, body: 100_000 };

export interface QuickSendInput {
  senderId: string;
  to: string;
  toName?: string;
  subject: string;
  bodyHtml: string;
  /** Lead Gen prospect id: its fields become merge variables and the send is synced back. */
  prospectId?: string;
  /** All three are off unless asked for, so a mail to one person arrives as an ordinary mail. */
  trackOpens?: boolean;
  trackClicks?: boolean;
  includeUnsubscribe?: boolean;
}

export interface QuickSendResult {
  success: boolean;
  message?: string;
  error?: string;
  /** Why it was blocked, for the UI. */
  code?: 'invalid' | 'suppressed' | 'sender' | 'quota' | 'bounced' | 'failed';
}

const QUICK_CAMPAIGN_NAME = 'Quick Sends';

/** The single system campaign that groups one-off emails (stats, tracking, reply sync). */
export async function getQuickSendCampaign(createdBy = ''): Promise<IOutreachCampaign> {
  const existing = await OutreachCampaign.findOne({ isQuickSend: true });
  if (existing) return existing;
  return OutreachCampaign.create({
    name: QUICK_CAMPAIGN_NAME,
    mode: 'client_update',
    status: 'completed', // never picked up by the queue processor
    isQuickSend: true,
    senderIds: [],
    steps: [],
    schedule: { daysOfWeek: [0, 1, 2, 3, 4, 5, 6], startHour: 0, endHour: 23, timezone: 'UTC' },
    createdBy,
  });
}

export async function sendQuickEmail(
  input: QuickSendInput,
  ctx: { userEmail: string; baseUrl: string }
): Promise<QuickSendResult> {
  const to = (input.to || '').trim().toLowerCase();
  const subjectTemplate = (input.subject || '').trim();
  const bodyTemplate = input.bodyHtml || '';

  if (!isValidEmail(to)) return { success: false, code: 'invalid', error: 'Enter a valid recipient email.' };
  if (!subjectTemplate) return { success: false, code: 'invalid', error: 'Subject is required.' };
  if (!bodyTemplate.replace(/<[^>]*>/g, '').trim()) {
    return { success: false, code: 'invalid', error: 'Email body is empty.' };
  }
  if (subjectTemplate.length > QUICK_SEND_LIMITS.subject || bodyTemplate.length > QUICK_SEND_LIMITS.body) {
    return { success: false, code: 'invalid', error: 'Subject or body is too long.' };
  }

  await connectToDatabase();

  const blocked = await getSuppression(to);
  if (blocked) {
    return {
      success: false,
      code: 'suppressed',
      error: `${to} is on the suppression list (${blocked.reason}). It will not be emailed.`,
    };
  }

  const sender = await OutreachSender.findById(input.senderId);
  if (!sender) return { success: false, code: 'sender', error: 'Sender not found.' };
  if (sender.status !== 'active') {
    return { success: false, code: 'sender', error: `Sender "${sender.name}" is ${sender.status}. Test or reactivate it first.` };
  }

  // Merge variables: Lead Gen prospect fields are loaded on the server, never trusted from the client.
  let prospect: any = null;
  if (input.prospectId) {
    prospect = await LeadGenProspectModel.findOne({ id: input.prospectId }).lean();
  }
  const name = (input.toName || '').trim() || prospect?.company || '';
  const vars: Record<string, string> = {
    email: to,
    name,
    firstName: name.split(' ')[0] || '',
    company: prospect?.company || '',
    ...(prospect
      ? {
          city: prospect.city || '',
          state: prospect.state || '',
          website: prospect.website || '',
          mapsRank: String(prospect.mapsRank ?? ''),
          reviewCount: String(prospect.reviewCount ?? ''),
          rating: String(prospect.rating ?? ''),
          gap: prospect.gap || '',
          screenshotLink: prospect.screenshotLink || '',
        }
      : {}),
  };

  const campaign = await getQuickSendCampaign(ctx.userEmail);
  const campaignId = String(campaign._id);
  const sourceType = prospect ? 'lead_gen_prospect' : 'csv_import';

  // One recipient row per address keeps tracking and reply matching working across repeat sends.
  let recipient = await OutreachRecipient.findOne({ campaignId, email: to });
  const isNewRecipient = !recipient;
  if (!recipient) {
    recipient = await OutreachRecipient.create({
      campaignId,
      sourceType,
      sourceId: prospect?.id || '',
      email: to,
      name,
      company: vars.company,
      variables: vars,
      currentStep: 0,
      status: 'pending',
      messageIds: [],
      trackingToken: crypto.randomBytes(16).toString('hex'),
    });
  }

  await resetDailyCountersIfNeeded();
  if (!(await reserveSenderSlot(sender))) {
    return {
      success: false,
      code: 'quota',
      error: `Sender "${sender.name}" reached its daily limit (${sender.dailyLimit}). Try another sender or tomorrow.`,
    };
  }

  const subject = renderTemplateString(subjectTemplate, vars);
  const html = renderTemplateString(bodyTemplate, vars);
  const tracked = prepareTrackedEmail({
    html,
    baseUrl: ctx.baseUrl,
    trackingToken: recipient.trackingToken,
    stepNumber: (recipient.messageIds?.length || 0) + 1,
    trackOpens: input.trackOpens === true,
    trackClicks: input.trackClicks === true,
    includeUnsubscribe: input.includeUnsubscribe === true,
  });

  const res = await dispatchOutreachEmail(sender, {
    to,
    toName: name || undefined,
    subject,
    html: tracked.html,
    text: tracked.text,
    unsubscribeUrl: input.includeUnsubscribe === true ? tracked.unsubscribeUrl : undefined,
  });

  const stepNumber = (recipient.messageIds?.length || 0) + 1;
  const eventBase = {
    campaignId,
    recipientId: String(recipient._id),
    recipientEmail: to,
    senderId: String(sender._id),
    senderEmail: sender.email,
    stepNumber,
  };

  if (res.success) {
    recipient.status = 'sent';
    recipient.currentStep = stepNumber;
    recipient.lastSentAt = new Date();
    recipient.assignedSenderId = String(sender._id);
    recipient.lastError = '';
    recipient.name = name;
    recipient.variables = vars;
    if (res.messageId) recipient.messageIds = [...(recipient.messageIds || []), res.messageId];
    await recipient.save();

    await OutreachSender.updateOne({ _id: sender._id }, { $set: { lastError: '' } });
    await OutreachCampaign.updateOne(
      { _id: campaign._id },
      { $inc: { 'stats.sent': 1, ...(isNewRecipient ? { 'stats.total': 1 } : {}) } }
    );
    await OutreachEvent.create({
      ...eventBase,
      type: 'sent',
      metadata: { subject, messageId: res.messageId, quickSend: true, sentBy: ctx.userEmail, opens: input.trackOpens === true },
    });
    await syncOutreachToLeadGen({ recipient, eventType: 'sent', quickSend: true });
    await keepSentMail({
      sender,
      to,
      toName: name === vars.company ? '' : name,
      company: vars.company,
      subject,
      html,
      messageId: res.messageId,
      sentBy: ctx.userEmail,
      prospectId: prospect?.id,
      campaignId,
      recipientId: String(recipient._id),
      trackedStep: input.trackOpens === true ? stepNumber : 0,
      unsubscribe: input.includeUnsubscribe === true,
    });

    return { success: true, message: `Email sent to ${to} from ${sender.email}.` };
  }

  if (res.isBounce) {
    recipient.status = 'bounced';
    recipient.bouncedAt = new Date();
    recipient.lastError = res.error || 'Hard bounce';
    await recipient.save();
    await addSuppression(to, 'bounced', { source: 'quick_send', createdBy: ctx.userEmail });
    await OutreachCampaign.updateOne({ _id: campaign._id }, { $inc: { 'stats.bounced': 1 } });
    await OutreachEvent.create({ ...eventBase, type: 'bounced', metadata: { error: res.error, quickSend: true } });
    await syncOutreachToLeadGen({ recipient, eventType: 'bounced' });
    return {
      success: false,
      code: 'bounced',
      error: `The address bounced (${res.error || 'mailbox unavailable'}). It was added to the suppression list.`,
    };
  }

  await releaseSenderSlot(sender);
  recipient.lastError = res.error || 'Dispatch error';
  if (recipient.status === 'pending') recipient.status = 'failed';
  await recipient.save();
  await OutreachEvent.create({ ...eventBase, type: 'failed', metadata: { error: res.error, quickSend: true } });
  return {
    success: false,
    code: 'failed',
    error: `${res.error || 'Sending failed'}${res.isTransient ? ' (temporary problem, try again in a few minutes)' : ''}`,
  };
}
