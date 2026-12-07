'use server';

import crypto from 'crypto';
import { revalidatePath } from 'next/cache';
import connectToDatabase from '@/lib/mongodb';
import { getAuthUser, requireWriteAuth } from '@/lib/auth';
import { encrypt } from '@/lib/encryption';
import { isValidEmail } from '@/lib/emailService';
import {
  OutreachCampaign,
  OutreachEvent,
  OutreachRecipient,
  OutreachSender,
  OutreachTemplate,
  SenderProviderType,
  SenderUsageMode,
  TemplateCategory,
  CampaignMode,
  ICampaignStep,
} from '@/models/outreach';
import { LeadGenProspectModel } from '@/models/leadGen';
import MarketplaceClient from '@/models/MarketplaceClient';
import { checkDomainDeliverability, verifyEmailsBatch } from '@/lib/outreach/deliverability';
import { extractTemplateVariables } from '@/lib/outreach/templateEngine';
import { dispatchOutreachEmail, verifySmtpConnection } from '@/lib/outreach/transport';
import { processOutreachQueue } from '@/lib/outreach/queueProcessor';
import { syncSenderImapReplies } from '@/lib/outreach/imapSync';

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

    const [senders, templates, campaigns, recentEvents, dailyEvents] = await Promise.all([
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
    ]);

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

    const totals = campaigns.reduce(
      (acc, c: any) => {
        acc.totalRecipients += c.stats?.total || 0;
        acc.sent += c.stats?.sent || 0;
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
      LeadGenProspectModel.find({ status: { $ne: 'Suppressed' } })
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
        name: p.company || '',
        company: p.company || '',
        status: p.status || 'New',
        emailVerified: p.emailVerified || 'Pending',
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

    return {
      success: true,
      data: {
        prospects: serializeDoc(mappedProspects),
        clients: serializeDoc(mappedClients),
      },
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to load audience sources' };
  }
}

// ============================================================================
// CAMPAIGNS CRUD & QUEUE CONTROL
// ============================================================================
export async function createOutreachCampaign(input: {
  name: string;
  mode: CampaignMode;
  senderIds: string[];
  steps: ICampaignStep[];
  schedule?: {
    daysOfWeek: number[];
    startHour: number;
    endHour: number;
    timezone: string;
  };
  trackOpens?: boolean;
  trackClicks?: boolean;
  stopOnReply?: boolean;
  includeUnsubscribe?: boolean;
  launchImmediately?: boolean;
  recipients: Array<{
    sourceType: 'lead_gen_prospect' | 'erp_client' | 'csv_import';
    sourceId?: string;
    email: string;
    name?: string;
    company?: string;
    variables?: Record<string, string>;
  }>;
}) {
  try {
    const user = await requireWriteAuth();
    await connectToDatabase();

    if (!input.name?.trim()) {
      return { success: false, error: 'Campaign name is required.' };
    }
    if (!input.senderIds || input.senderIds.length === 0) {
      return { success: false, error: 'Select at least one active sender.' };
    }
    if (!input.steps || input.steps.length === 0) {
      return { success: false, error: 'Add at least one email step.' };
    }

    // Deduplicate valid recipient emails
    const uniqueRecipientsMap = new Map<string, (typeof input.recipients)[number]>();
    for (const r of input.recipients || []) {
      const email = (r.email || '').trim().toLowerCase();
      if (isValidEmail(email) && !uniqueRecipientsMap.has(email)) {
        uniqueRecipientsMap.set(email, { ...r, email });
      }
    }
    const validRecipients = Array.from(uniqueRecipientsMap.values());
    if (validRecipients.length === 0) {
      return { success: false, error: 'Add at least one valid recipient email.' };
    }

    const normalizedSteps = input.steps.map((s, idx) => ({
      stepNumber: idx + 1,
      delayDays: idx === 0 ? 0 : Math.max(Number(s.delayDays || 2), 1),
      subject: s.subject.trim(),
      bodyHtml: s.bodyHtml,
      sendIfNoReply: s.sendIfNoReply !== false,
    }));

    const initialStatus = input.launchImmediately ? 'running' : 'draft';

    const campaign = await OutreachCampaign.create({
      name: input.name.trim(),
      mode: input.mode || 'cold_outreach',
      status: initialStatus,
      senderIds: input.senderIds,
      steps: normalizedSteps,
      schedule: input.schedule || {
        daysOfWeek: [1, 2, 3, 4, 5],
        startHour: 9,
        endHour: 18,
        timezone: 'UTC',
      },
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
      startedAt: input.launchImmediately ? new Date() : undefined,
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

    revalidatePath('/outreach');
    return {
      success: true,
      data: serializeDoc(campaign),
      message: `Campaign "${campaign.name}" created with ${validRecipients.length} recipients.`,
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
    if (!campaign) return { success: false, error: 'Campaign not found' };

    campaign.status = status;
    if (status === 'running') {
      if (!campaign.startedAt) campaign.startedAt = new Date();
      await OutreachRecipient.updateMany(
        { campaignId: String(campaign._id), status: 'pending' },
        { $set: { status: 'scheduled', nextSendAt: new Date() } }
      );
    }
    if (status === 'completed') {
      campaign.completedAt = new Date();
    }
    await campaign.save();

    revalidatePath('/outreach');
    return { success: true, data: serializeDoc(campaign), message: `Campaign marked as ${status}.` };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Failed to update campaign status' };
  }
}

export async function deleteOutreachCampaign(campaignId: string) {
  try {
    await requireWriteAuth();
    await connectToDatabase();

    await Promise.all([
      OutreachCampaign.findByIdAndDelete(campaignId),
      OutreachRecipient.deleteMany({ campaignId }),
      OutreachEvent.deleteMany({ campaignId }),
    ]);

    revalidatePath('/outreach');
    return { success: true, message: 'Campaign and its queue records deleted.' };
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
      ignoreScheduleWindow: true,
    });
    revalidatePath('/outreach');
    return {
      success: true,
      data: summary,
      message: `Processed ${summary.processed}: ${summary.sent} sent, ${summary.failed} failed, ${summary.bounced} bounced.`,
    };
  } catch (err: any) {
    return { success: false, error: err?.message || 'Queue processing failed' };
  }
}

export async function triggerManualImapSync() {
  try {
    await requireWriteAuth();
    await connectToDatabase();

    const imapSenders = await OutreachSender.find({
      imapEnabled: true,
      status: { $ne: 'paused' },
    });

    if (imapSenders.length === 0) {
      return { success: true, data: [], message: 'No senders have IMAP reply sync enabled.' };
    }

    const results = [];
    for (const s of imapSenders) {
      results.push(await syncSenderImapReplies(s));
    }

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
