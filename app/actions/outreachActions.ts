'use server';

import crypto from 'crypto';
import { revalidatePath } from 'next/cache';
import connectToDatabase from '@/lib/mongodb';
import { getAuthUser, requireAdminOrOwnerAuth, requireWriteAuth } from '@/lib/auth';
import { hitRateLimit, formatRetryAfter } from '@/lib/rateLimit';
import { encrypt } from '@/lib/encryption';
import { isValidEmail } from '@/lib/emailService';
import {
  OutreachCampaign,
  OutreachEvent,
  OutreachJob,
  OutreachRecipient,
  OutreachSender,
  OutreachTemplate,
  OutreachSuppression,
  SenderProviderType,
  SenderUsageMode,
  TemplateCategory,
  CampaignMode,
  ICampaignStep,
} from '@/models/outreach';
import { LeadGenProspectModel } from '@/models/leadGen';
import { EMAIL_AUDIENCE } from '@/lib/leadGen/channels';
import MarketplaceClient from '@/models/MarketplaceClient';
import { checkDomainDeliverability, verifyEmailsBatch } from '@/lib/outreach/deliverability';
import { extractTemplateVariables } from '@/lib/outreach/templateEngine';
import { dispatchOutreachEmail, verifySmtpConnection } from '@/lib/outreach/transport';
import { checkAudience, historyOf, type AudienceCheck, type Person } from '@/lib/outreach/audience';
import { DEFAULT_SCHEDULE, mayUseSender, scheduleProblem, type Schedule } from '@/lib/outreach/campaignRules';
import { processOutreachQueue } from '@/lib/outreach/queueProcessor';
import { checkMail } from '@/lib/outreach/imapSync';
import { addSuppression, findSuppressed } from '@/lib/outreach/suppression';
import { QUICK_SEND_LIMIT, sendQuickEmail, type QuickSendInput } from '@/lib/outreach/quickSend';

function serializeDoc<T>(doc: T): T {
  return JSON.parse(JSON.stringify(doc));
}

function sanitizeSender(sender: any) {
  const s = serializeDoc(sender);
  return {
    ...s,
    smtpPass: s.smtpPass ? '••••••••' : '',
    imapPass: s.imapPass ? '••••••••' : '',
    apiKey: s.apiKey ? '••••••••' : '',
    hasSmtpPass: Boolean(sender.smtpPass),
    hasImapPass: Boolean(sender.imapPass),
    hasApiKey: Boolean(sender.apiKey),
  };
}

// ============================================================================
// WORKSPACE OVERVIEW DATA
// ============================================================================
export async function getOutreachWorkspaceData() {
  try {
    const user = await getAuthUser();
    if (!user) return { success: false, error: 'Not authenticated' };

    await connectToDatabase();

    const [senders, templates, allCampaigns, recentEvents, dailyEvents, suppressionCount, unwatched, job] = await Promise.all([
      OutreachSender.find().sort({ createdAt: -1 }).lean(),
      OutreachTemplate.find().sort({ updatedAt: -1 }).lean(),
      OutreachCampaign.find().sort({ createdAt: -1 }).lean(),
      OutreachEvent.find().sort({ timestamp: -1 }).limit(100).lean(),
      OutreachEvent.aggregate([
        {
          $match: {
            timestamp: { $gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) },
          },
        },
        {
          $group: {
            _id: {
              date: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
              type: '$type',
            },
            count: { $sum: 1 },
          },
        },
      ]),
      OutreachSuppression.countDocuments(),
      OutreachEvent.countDocuments({ type: 'sent', 'metadata.quickSend': true, 'metadata.opens': false }),
      OutreachJob.findOne({ key: 'send' }).lean(),
    ]);

    // The Quick Send system campaign counts in totals but is not listed as a campaign.
    const campaigns = allCampaigns.filter((c: any) => !c.isQuickSend);
    const quickCampaign: any = allCampaigns.find((c: any) => c.isQuickSend);

    // Build 14-day chart series
    const chartMap = new Map<
      string,
      { date: string; sent: number; opened: number; clicked: number; replied: number; bounced: number }
    >();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      chartMap.set(d, { date: d, sent: 0, opened: 0, clicked: 0, replied: 0, bounced: 0 });
    }
    for (const row of dailyEvents) {
      const entry = chartMap.get(row._id?.date);
      const t = row._id?.type as 'sent' | 'opened' | 'clicked' | 'replied' | 'bounced';
      if (entry && t && t in entry) {
        entry[t] = row.count;
      }
    }

    const totals = allCampaigns.reduce(
      (acc, c: any) => {
        acc.totalRecipients += c.stats?.total || 0;
        acc.sent += c.stats?.sent || 0;
        if (c.trackOpens !== false) acc.watched += c.stats?.sent || 0;
        acc.opened += c.stats?.opened || 0;
        acc.clicked += c.stats?.clicked || 0;
        acc.replied += c.stats?.replied || 0;
        acc.bounced += c.stats?.bounced || 0;
        acc.unsubscribed += c.stats?.unsubscribed || 0;
        return acc;
      },
      {
        totalRecipients: 0,
        sent: 0,
        /** Mails that tell the ERP when they are opened. */
        watched: -unwatched,
        opened: 0,
        clicked: 0,
        replied: 0,
        bounced: 0,
        unsubscribed: 0,
      }
    );

    return {
      success: true,
      data: {
        senders: senders.map(sanitizeSender),
        templates: serializeDoc(templates),
        campaigns: serializeDoc(campaigns),
        recentEvents: serializeDoc(recentEvents),
        chartData: Array.from(chartMap.values()),
        totals,
        suppressionCount,
        quickSendStats: serializeDoc(quickCampaign?.stats || null),
        sendingJob: job ? { lastRunAt: new Date(job.lastRunAt).toISOString(), error: job.error } : null,
      },
    };
  } catch (err: any) {
    console.error('[getOutreachWorkspaceData] Error:', err);
    return { success: false, error: err?.message || 'Failed to load Outreach Hub data' };
  }
}

// ============================================================================
// SENDERS (HYBRID SMTP + API)
// ============================================================================
export async function saveOutreachSender(input: {
  _id?: string;
  name: string;
  email: string;
  fromName: string;
  replyTo?: string;
  providerType: SenderProviderType;
  usageMode: SenderUsageMode;
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPass?: string;
  imapEnabled?: boolean;
  imapHost?: string;
  imapPort?: number;
  imapSecure?: boolean;
  imapUser?: string;
  imapPass?: string;
  apiKey?: string;
  dailyLimit?: number;
  minDelaySeconds?: number;
  status?: 'active' | 'paused';
}) {
  try {
    const user = await requireWriteAuth();
    await connectToDatabase();

    if (!input.name?.trim() || !isValidEmail(input.email)) {
      return { success: false, error: 'Valid sender name and email address are required.' };
    }

    const updatePayload: Record<string, any> = {
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      fromName: (input.fromName || input.name).trim(),
      replyTo: input.replyTo?.trim() || '',
      providerType: input.providerType || 'smtp',
      usageMode: input.usageMode || 'both',
      smtpHost: input.smtpHost?.trim() || '',
      smtpPort: Number(input.smtpPort || 587),
      smtpSecure: Boolean(input.smtpSecure),
      smtpUser: input.smtpUser?.trim() || '',
      imapEnabled: Boolean(input.imapEnabled),
      imapHost: input.imapHost?.trim() || '',
      imapPort: Number(input.imapPort || 993),
      imapSecure: input.imapSecure !== false,
      imapUser: input.imapUser?.trim() || '',
      dailyLimit: Math.max(Number(input.dailyLimit || 50), 1),
      minDelaySeconds: Math.max(Number(input.minDelaySeconds || 120), 5),
      status: input.status || 'active',
    };

    // Only overwrite encrypted secrets if a new non-masked value was provided
    if (input.smtpPass && !input.smtpPass.includes('••••')) {
      updatePayload.smtpPass = encrypt(input.smtpPass.trim());
    }
    if (input.imapPass && !input.imapPass.includes('••••')) {
      updatePayload.imapPass = encrypt(input.imapPass.trim());
    }
    if (input.apiKey && !input.apiKey.includes('••••')) {
      updatePayload.apiKey = encrypt(input.apiKey.trim());
    }

    let doc;
    if (input._id) {
      doc = await OutreachSender.findByIdAndUpdate(
        input._id,
        { $set: updatePayload },
        { new: true }
      );
      if (!doc) return { success: false, error: 'Sender not found' };
    } else {
      doc = await OutreachSender.create({
        ...updatePayload,
        createdBy: user.email,
      });
    }

    revalidatePath('/outreach');
    return { success: true, data: sanitizeSender(doc), message: 'Sender saved successfully.' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save sender' };
  }
}

export async function deleteOutreachSender(senderId: string) {
  try {
    await requireWriteAuth();
    await connectToDatabase();
    await OutreachSender.findByIdAndDelete(senderId);
    revalidatePath('/outreach');
    return { success: true, message: 'Sender deleted.' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to delete sender' };
  }
}

export async function testOutreachSender(senderId: string, testToEmail?: string) {
  try {
    const user = await requireWriteAuth();
    await connectToDatabase();

    const sender = await OutreachSender.findById(senderId);
    if (!sender) return { success: false, error: 'Sender not found.' };

    const handshake = await verifySmtpConnection(sender);
    if (!handshake.success) {
      await OutreachSender.updateOne(
        { _id: sender._id },
        { $set: { status: 'error', lastError: handshake.error || 'Connection failed' } }
      );
      return { success: false, error: handshake.error || 'Connection verification failed.' };
    }

    const targetEmail = (testToEmail || user.email || '').trim();
    if (isValidEmail(targetEmail)) {
      const sent = await dispatchOutreachEmail(sender, {
        to: targetEmail,
        subject: `INJAAZH Outreach Hub — Test Email (${sender.name})`,
        html: `<div style="font-family:Arial,sans-serif;padding:16px;"><h3>Sender Verified</h3><p>Your <strong>${sender.providerType.toUpperCase()}</strong> sender (<strong>${sender.email}</strong>) is connected and ready for campaigns.</p></div>`,
        text: `Sender Verified: ${sender.email} (${sender.providerType.toUpperCase()}) is connected and ready.`,
      });

      if (!sent.success) {
        await OutreachSender.updateOne(
          { _id: sender._id },
          { $set: { status: 'error', lastError: sent.error || 'Test email failed' } }
        );
        return { success: false, error: sent.error || 'Test email dispatch failed.' };
      }

      await OutreachSender.updateOne(
        { _id: sender._id },
        { $set: { status: 'active', lastError: '' } }
      );
      revalidatePath('/outreach');
      return { success: true, message: `Connection verified & test email sent to ${targetEmail}.` };
    }

    await OutreachSender.updateOne(
      { _id: sender._id },
      { $set: { status: 'active', lastError: '' } }
    );
    revalidatePath('/outreach');
    return { success: true, message: 'Sender connection verified successfully.' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Test failed' };
  }
}

// ============================================================================
// TEMPLATES
// ============================================================================
export async function saveOutreachTemplate(input: {
  _id?: string;
  name: string;
  category: TemplateCategory;
  subject: string;
  bodyHtml: string;
}) {
  try {
    const user = await requireWriteAuth();
    await connectToDatabase();

    if (!input.name?.trim() || !input.subject?.trim() || !input.bodyHtml?.trim()) {
      return { success: false, error: 'Template name, subject, and body are required.' };
    }

    const variables = extractTemplateVariables(`${input.subject} ${input.bodyHtml}`);
    const payload = {
      name: input.name.trim(),
      category: input.category || 'cold',
      subject: input.subject.trim(),
      bodyHtml: input.bodyHtml,
      variables,
    };

    let doc;
    if (input._id) {
      doc = await OutreachTemplate.findByIdAndUpdate(input._id, { $set: payload }, { new: true });
    } else {
      doc = await OutreachTemplate.create({ ...payload, createdBy: user.email });
    }

    revalidatePath('/outreach');
    return { success: true, data: serializeDoc(doc), message: 'Template saved.' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to save template' };
  }
}

export async function deleteOutreachTemplate(templateId: string) {
  try {
    await requireWriteAuth();
    await connectToDatabase();
    await OutreachTemplate.findByIdAndDelete(templateId);
    revalidatePath('/outreach');
    return { success: true, message: 'Template deleted.' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to delete template' };
  }
}

// ============================================================================
// AUDIENCE SOURCES (LEAD GEN PROSPECTS + ERP CLIENTS)
// ============================================================================
export async function getAvailableAudienceSources() {
  try {
    const user = await getAuthUser();
    if (!user) return { success: false, error: 'Not authenticated' };

    await connectToDatabase();

    const [prospects, marketplaceClients] = await Promise.all([
      LeadGenProspectModel.find(EMAIL_AUDIENCE)
        .sort({ createdAt: -1 })
        .limit(500)
        .lean(),
      MarketplaceClient.find().sort({ createdAt: -1 }).limit(300).lean(),
    ]);

    const mappedProspects = prospects
      .filter((p: any) => isValidEmail(p.businessEmail))
      .map((p: any) => ({
        sourceType: 'lead_gen_prospect' as const,
        sourceId: p.id || String(p._id),
        email: p.businessEmail.trim().toLowerCase(),
        // Only a person's name. With the company in its place mails began with "Hi Avery Roofing,".
        name: p.contactName || '',
        company: p.company || '',
        status: p.status || 'New',
        emailVerified: (p.emailVerified || 'Pending') as 'Yes' | 'No' | 'Pending',
        variables: {
          company: p.company || '',
          city: p.city || '',
          state: p.state || '',
          website: p.website || '',
          mapsRank: p.mapsRank || '',
          reviewCount: String(p.reviewCount ?? ''),
          rating: String(p.rating ?? ''),
          gap: p.gap || '',
          screenshotLink: p.screenshotLink || '',
        },
      }));

    const mappedClients = marketplaceClients
      .filter((c: any) => isValidEmail(c.email))
      .map((c: any) => ({
        sourceType: 'erp_client' as const,
        sourceId: String(c._id),
        email: c.email.trim().toLowerCase(),
        name: c.name || c.clientName || '',
        company: c.company || c.platform || '',
        status: c.status || 'Active',
        variables: {
          name: c.name || c.clientName || '',
          company: c.company || '',
          platform: c.platform || '',
        },
      }));

    const [suppressed, history] = await Promise.all([
      findSuppressed([...mappedProspects.map((p) => p.email), ...mappedClients.map((c) => c.email)]),
      historyOf(mappedProspects.map((p) => p.email)),
    ]);
    const flag = <T extends { email: string }>(rows: T[]) =>
      rows.map((r) => ({ ...r, suppressed: suppressed.has(r.email), history: history.get(r.email) || null }));

    return {
      success: true,
      data: {
        prospects: serializeDoc(flag(mappedProspects)),
        clients: serializeDoc(flag(mappedClients)),
      },
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to load audience sources' };
  }
}

// ============================================================================
// CAMPAIGNS CRUD & QUEUE CONTROL
// ============================================================================
interface CampaignInput {
  name: string;
  mode: CampaignMode;
  senderIds: string[];
  steps: ICampaignStep[];
  schedule?: Schedule;
  trackOpens?: boolean;
  trackClicks?: boolean;
  stopOnReply?: boolean;
  includeUnsubscribe?: boolean;
  launchImmediately?: boolean;
  /** Also write to people who had a mail from the ERP before and did not answer. */
  includeMailed?: boolean;
  recipients: Person[];
}

/** Each valid address once. */
function eachOnce(recipients: Person[]): Person[] {
  const people = new Map<string, Person>();
  for (const r of recipients || []) {
    const email = (r.email || '').trim().toLowerCase();
    if (isValidEmail(email) && !people.has(email)) people.set(email, { ...r, email });
  }
  return [...people.values()];
}

/** The accounts of a campaign that may send it, or what is wrong with them. */
async function sendersFor(mode: CampaignMode, senderIds: string[]): Promise<{ ids: string[]; error?: string }> {
  const found = await OutreachSender.find({ _id: { $in: senderIds || [] } }).lean();
  if (!found.length) return { ids: [], error: 'Select at least one mail account.' };
  const wrong = found.filter((s) => !mayUseSender(mode, s.usageMode));
  if (wrong.length) {
    const kind = mode === 'cold_outreach' ? ['clients', 'cold mail'] : ['cold mail', 'client updates'];
    return { ids: [], error: `${wrong.map((s) => s.email).join(', ')} is kept for ${kind[0]}, so it cannot send ${kind[1]}. Choose another account, or change its use under Mail settings.` };
  }
  if (!found.some((s) => s.status === 'active')) return { ids: [], error: `${found.map((s) => s.email).join(', ')} is not active. Test it under Mail settings first.` };
  return { ids: found.map((s) => String(s._id)) };
}

const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/** Who is left out of a campaign and why, in words. */
function leftOutInWords(left: AudienceCheck['left'], includeMailed?: boolean): string {
  const reasons = [
    left.suppressed && `${left.suppressed} suppressed (unsubscribed or bounced)`,
    left.waiting && `${left.waiting} in another campaign`,
    left.replied && `${left.replied} replied before`,
    left.talking && `${left.talking} already being talked to`,
    !includeMailed && left.mailed && `${left.mailed} mailed before`,
  ].filter(Boolean);
  return reasons.length ? ` Left out: ${reasons.join(', ')}.` : '';
}

/** What the last step of the wizard shows before anything is saved. */
export async function previewCampaignAudience(input: Pick<CampaignInput, 'mode' | 'steps' | 'recipients' | 'includeMailed'>) {
  try {
    await requireWriteAuth();
    await connectToDatabase();
    const { people: stay, left, wordProblem } = await checkAudience(eachOnce(input.recipients), input);
    return { success: true, data: { count: stay.length, left, wordProblem } };
  } catch (err: any) {
    return { success: false, error: err?.message || 'The people could not be checked' };
  }
}

export async function createOutreachCampaign(input: CampaignInput) {
  try {
    const user = await requireWriteAuth();
    await connectToDatabase();

    if (!input.name?.trim()) {
      return { success: false, error: 'Campaign name is required.' };
    }
    if (!input.steps || input.steps.length === 0) {
      return { success: false, error: 'Add at least one email step.' };
    }
    const emptyStep = input.steps.findIndex((s) => !s.subject?.trim() || !(s.bodyHtml || '').replace(/<[^>]*>|&nbsp;/g, '').trim());
    if (emptyStep >= 0) return { success: false, error: `Mail ${emptyStep + 1} needs a subject and a text.` };

    const mode: CampaignMode = input.mode === 'client_update' ? 'client_update' : 'cold_outreach';
    const schedule = input.schedule || DEFAULT_SCHEDULE;
    const wrongHours = mode === 'cold_outreach' ? scheduleProblem(schedule) : '';
    if (wrongHours) return { success: false, error: wrongHours };

    const senders = await sendersFor(mode, input.senderIds);
    if (senders.error) return { success: false, error: senders.error };

    const wanted = eachOnce(input.recipients);
    const { people: validRecipients, left, wordProblem } = await checkAudience(wanted, { mode, steps: input.steps, includeMailed: input.includeMailed });
    const leftOut = leftOutInWords(left, input.includeMailed);
    if (validRecipients.length === 0) {
      return { success: false, error: wanted.length ? `Nobody is left to write to.${leftOut}` : 'Add at least one valid recipient email.' };
    }
    if (input.launchImmediately && wordProblem) return { success: false, error: `Not launched: ${wordProblem}` };

    const normalizedSteps = input.steps.map((s, idx) => ({
      stepNumber: idx + 1,
      delayDays: idx === 0 ? 0 : Math.max(Number(s.delayDays || 2), 1),
      subject: s.subject.trim(),
      bodyHtml: s.bodyHtml,
      sendIfNoReply: s.sendIfNoReply !== false,
    }));

    // A draft until all people are in: the sending job would close a running campaign without anyone in it.
    const campaign = await OutreachCampaign.create({
      name: input.name.trim(),
      mode,
      status: 'draft',
      senderIds: senders.ids,
      steps: normalizedSteps,
      schedule,
      trackOpens: input.trackOpens !== false,
      trackClicks: input.trackClicks !== false,
      stopOnReply: input.stopOnReply !== false,
      includeUnsubscribe: input.includeUnsubscribe !== false,
      stats: {
        total: validRecipients.length,
        sent: 0,
        opened: 0,
        clicked: 0,
        replied: 0,
        bounced: 0,
        unsubscribed: 0,
        failed: 0,
      },
      createdBy: user.email,
    });

    const recipientDocs = validRecipients.map((r) => ({
      campaignId: String(campaign._id),
      sourceType: r.sourceType || 'csv_import',
      sourceId: r.sourceId || '',
      email: r.email,
      name: r.name || '',
      company: r.company || '',
      variables: r.variables || {},
      currentStep: 0,
      status: input.launchImmediately ? 'scheduled' : 'pending',
      nextSendAt: input.launchImmediately ? new Date() : undefined,
      messageIds: [],
      trackingToken: crypto.randomBytes(16).toString('hex'),
    }));

    await OutreachRecipient.insertMany(recipientDocs, { ordered: false });
    if (input.launchImmediately) {
      campaign.status = 'running';
      campaign.startedAt = new Date();
      await campaign.save();
    }

    revalidatePath('/outreach');
    return {
      success: true,
      data: serializeDoc(campaign),
      message: `"${campaign.name}" ${input.launchImmediately ? 'started' : 'saved as a draft'} with ${people(validRecipients.length)}.${leftOut}`,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to create campaign' };
  }
}

export async function updateCampaignStatus(
  campaignId: string,
  status: 'running' | 'paused' | 'completed'
) {
  try {
    await requireWriteAuth();
    await connectToDatabase();

    const campaign = await OutreachCampaign.findById(campaignId);
    if (!campaign || campaign.isQuickSend) return { success: false, error: 'Campaign not found' };

    let leftOut = '';
    if (status === 'running') {
      const senders = await sendersFor(campaign.mode, campaign.senderIds);
      if (senders.error) return { success: false, error: senders.error };

      // A draft can be weeks old. Whoever was mailed or wrote back since then is taken out now.
      const waiting = await OutreachRecipient.find({ campaignId: String(campaign._id), status: 'pending' }).lean();
      if (waiting.length) {
        const { people: stay, left, wordProblem } = await checkAudience(waiting as unknown as Person[], {
          mode: campaign.mode,
          steps: campaign.steps,
          mailedSince: campaign.createdAt,
          exceptCampaignId: String(campaign._id),
        });
        if (!stay.length) return { success: false, error: `Nobody is left to write to.${leftOutInWords(left)}` };
        if (wordProblem) return { success: false, error: `Not started: ${wordProblem} Make the campaign again with these words.` };
        leftOut = leftOutInWords(left);
        const goes = new Set(stay.map((p) => p.email));
        const out = waiting.filter((r) => !goes.has(r.email)).map((r) => r.email);
        if (out.length) {
          await OutreachRecipient.updateMany(
            { campaignId: String(campaign._id), email: { $in: out }, status: 'pending' },
            { $set: { status: 'suppressed', lastError: 'Left out at the start: mailed, replied or unsubscribed since the draft was made' } }
          );
        }
      }
      await OutreachRecipient.updateMany(
        { campaignId: String(campaign._id), status: 'pending' },
        { $set: { status: 'scheduled', nextSendAt: new Date() } }
      );
      if (!campaign.startedAt) campaign.startedAt = new Date();
    }
    if (status === 'completed') {
      campaign.completedAt = new Date();
    }
    campaign.status = status;
    await campaign.save();

    revalidatePath('/outreach');
    return { success: true, data: serializeDoc(campaign), message: status === 'running' ? `Campaign started.${leftOut}` : `Campaign marked as ${status}.` };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update campaign status' };
  }
}

export async function deleteOutreachCampaign(campaignId: string) {
  try {
    await requireWriteAuth();
    await connectToDatabase();

    const campaign = await OutreachCampaign.findById(campaignId);
    if (!campaign || campaign.isQuickSend) return { success: false, error: 'Campaign not found' };
    // Whoever had a mail keeps a row: the unsubscribe link in that mail has to work for ever, their
    // answers have to be recognised, and the next campaign has to know that they were mailed.
    const mailed = { campaignId, lastSentAt: { $ne: null } };
    await OutreachCampaign.deleteOne({ _id: campaignId });
    await Promise.all([
      OutreachRecipient.updateMany({ ...mailed, status: { $in: ['pending', 'scheduled'] } }, { $set: { status: 'sent' }, $unset: { nextSendAt: 1 } }),
      OutreachRecipient.deleteMany({ campaignId, lastSentAt: null }),
      OutreachEvent.deleteMany({ campaignId }),
    ]);

    revalidatePath('/outreach');
    return { success: true, message: 'Campaign deleted.' };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to delete campaign' };
  }
}

export async function getCampaignRecipients(campaignId: string) {
  try {
    const user = await getAuthUser();
    if (!user) return { success: false, error: 'Not authenticated' };

    await connectToDatabase();
    const recipients = await OutreachRecipient.find({ campaignId })
      .sort({ updatedAt: -1 })
      .limit(300)
      .lean();
    return { success: true, data: serializeDoc(recipients) };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to fetch recipients' };
  }
}

export async function triggerManualQueueRun(campaignId?: string) {
  try {
    await requireWriteAuth();
    const summary = await processOutreachQueue({
      maxBatch: 10,
      campaignId,
      // One campaign by hand goes out now, whatever the hour. All of them together keep their hours.
      ignoreScheduleWindow: Boolean(campaignId),
    });
    revalidatePath('/outreach');
    const counts = [
      `${summary.sent} sent`,
      summary.bounced && `${summary.bounced} bounced`,
      summary.failed && `${summary.failed} failed`,
      summary.retried && `${summary.retried} will be tried again`,
      summary.suppressed && `${summary.suppressed} skipped (suppressed)`,
    ].filter(Boolean);
    return {
      success: true,
      data: summary,
      message: [`${counts.join(', ')}.`, ...new Set(summary.skippedReasons)].join(' '),
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Queue processing failed' };
  }
}

export async function triggerManualImapSync() {
  try {
    await requireWriteAuth();
    await connectToDatabase();

    if (!(await OutreachSender.countDocuments({ imapEnabled: true, status: { $ne: 'paused' } }))) {
      return { success: true, data: [], message: 'No senders have IMAP reply sync enabled.' };
    }
    const results = await checkMail({ now: true });

    const totalReplies = results.reduce((sum, r) => sum + r.repliesDetected, 0);
    const totalBounces = results.reduce((sum, r) => sum + r.bouncesDetected, 0);

    revalidatePath('/outreach');
    return {
      success: true,
      data: results,
      message: `Synced ${results.length} inbox(es): ${totalReplies} replies, ${totalBounces} bounces detected.`,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'IMAP sync failed' };
  }
}

// ============================================================================
// DELIVERABILITY & EMAIL VERIFICATION
// ============================================================================
export async function runDomainDeliverabilityCheck(domainOrEmail: string, senderId?: string) {
  try {
    const user = await getAuthUser();
    if (!user) return { success: false, error: 'Not authenticated' };

    if (!domainOrEmail?.trim()) {
      return { success: false, error: 'Enter a domain or email address.' };
    }

    const report = await checkDomainDeliverability(domainOrEmail);

    if (senderId) {
      await connectToDatabase();
      await OutreachSender.updateOne(
        { _id: senderId },
        { $set: { healthScore: report.score, lastHealthCheckAt: new Date() } }
      );
      revalidatePath('/outreach');
    }

    return { success: true, data: report };
  } catch (err: any) {
    return { success: false, error: err?.message || 'DNS deliverability check failed' };
  }
}

export async function runBulkEmailVerification(rawEmailsText: string) {
  try {
    const user = await getAuthUser();
    if (!user) return { success: false, error: 'Not authenticated' };

    const emails = rawEmailsText
      .split(/[\n,;]+/)
      .map((e) => e.trim())
      .filter(Boolean)
      .slice(0, 100);

    if (emails.length === 0) {
      return { success: false, error: 'Paste at least one email address to verify.' };
    }

    const results = await verifyEmailsBatch(emails);
    return { success: true, data: results };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Email verification failed' };
  }
}

// ============================================================================
// QUICK SEND (one-off email to one person)
// ============================================================================
export async function sendOutreachQuickEmail(input: QuickSendInput) {
  try {
    const user = await requireWriteAuth();

    const limit = await hitRateLimit(`outreach:quick:${user.id}`, QUICK_SEND_LIMIT.perHour, QUICK_SEND_LIMIT.windowSec);
    if (!limit.allowed) {
      return {
        success: false,
        error: `Mail limit reached (${QUICK_SEND_LIMIT.perHour} per hour). Try again in ${formatRetryAfter(limit.retryAfterSec)}.`,
      };
    }

    const result = await sendQuickEmail(input, {
      userEmail: user.email,
      baseUrl: process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || 'http://localhost:3000',
    });
    revalidatePath('/outreach');
    return result;
  } catch (err: any) {
    return { success: false, error: err?.message || 'Quick Send failed' };
  }
}

// ============================================================================
// GLOBAL SUPPRESSION LIST
// ============================================================================
export async function getSuppressionList(search?: string) {
  try {
    const user = await getAuthUser();
    if (!user) return { success: false, error: 'Not authenticated' };
    await connectToDatabase();

    const term = (search || '').trim().toLowerCase().slice(0, 100);
    const query = term ? { email: { $regex: term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') } } : {};
    const [rows, total] = await Promise.all([
      OutreachSuppression.find(query).sort({ createdAt: -1 }).limit(500).lean(),
      OutreachSuppression.countDocuments(),
    ]);
    return { success: true, data: { rows: serializeDoc(rows), total } };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to load suppression list' };
  }
}

export async function addSuppressionEntries(rawText: string, note?: string) {
  try {
    const user = await requireWriteAuth();
    await connectToDatabase();

    const emails = Array.from(
      new Set(
        (rawText || '')
          .split(/[\s,;]+/)
          .map((e) => e.trim().toLowerCase())
          .filter((e) => isValidEmail(e))
      )
    ).slice(0, 5000);
    if (emails.length === 0) return { success: false, error: 'No valid email addresses found.' };

    for (const email of emails) {
      await addSuppression(email, 'manual', { source: 'manual', note: (note || '').slice(0, 300), createdBy: user.email });
    }
    // Stop anything already queued for these addresses.
    const stopped = await OutreachRecipient.updateMany(
      { email: { $in: emails }, status: { $in: ['pending', 'scheduled'] } },
      { $set: { status: 'suppressed', lastError: 'Added to the suppression list' }, $unset: { nextSendAt: 1 } }
    );

    revalidatePath('/outreach');
    return {
      success: true,
      message: `${emails.length} address(es) suppressed${stopped.modifiedCount ? `, ${stopped.modifiedCount} queued email(s) stopped` : ''}.`,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update suppression list' };
  }
}

/** Only manual entries and bounces can be removed; unsubscribes and complaints are permanent. */
export async function removeSuppressionEntry(email: string) {
  try {
    await requireAdminOrOwnerAuth();
    await connectToDatabase();

    const value = (email || '').trim().toLowerCase();
    const row: any = await OutreachSuppression.findOne({ email: value }).lean();
    if (!row) return { success: false, error: 'Address is not on the list.' };
    if (row.reason === 'unsubscribed' || row.reason === 'complaint') {
      return { success: false, error: 'This person unsubscribed or complained. The entry cannot be removed.' };
    }
    await OutreachSuppression.deleteOne({ email: value });
    revalidatePath('/outreach');
    return { success: true, message: `${value} removed from the suppression list.` };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to remove entry' };
  }
}
