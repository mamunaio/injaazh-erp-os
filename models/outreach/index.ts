import mongoose, { Schema, Model, Document } from 'mongoose';

// ============================================================================
// 1. OUTREACH SENDER (Hybrid SMTP + API)
// ============================================================================
export type SenderProviderType = 'smtp' | 'resend' | 'brevo' | 'sendgrid';
export type SenderUsageMode = 'cold' | 'client' | 'both';
export type SenderStatus = 'active' | 'paused' | 'error';

export interface IOutreachSender extends Document {
  name: string;
  email: string;
  fromName: string;
  replyTo?: string;
  providerType: SenderProviderType;
  usageMode: SenderUsageMode;
  // Encrypted SMTP credentials
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpUser?: string;
  smtpPass?: string;
  // Encrypted IMAP credentials (for reply/bounce sync)
  imapEnabled?: boolean;
  imapHost?: string;
  imapPort?: number;
  imapSecure?: boolean;
  imapUser?: string;
  imapPass?: string;
  lastImapSyncAt?: Date;
  /** When someone last started reading the account, also when that failed. */
  lastImapCheckAt?: Date | null;
  /** Set while the account is being read, so two runs never count the same mail. */
  imapLockedUntil?: Date | null;
  /** Why the account could not be read the last time. */
  imapError?: string;
  // Encrypted API credentials (Resend / Brevo / SendGrid)
  apiKey?: string;
  // Quotas & Rotation
  dailyLimit: number;
  sentToday: number;
  lastResetDate: string; // YYYY-MM-DD
  minDelaySeconds: number;
  lastSentAt?: Date;
  // Status & Health
  status: SenderStatus;
  lastError?: string;
  healthScore?: number;
  lastHealthCheckAt?: Date;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const OutreachSenderSchema = new Schema<IOutreachSender>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    fromName: { type: String, required: true, trim: true },
    replyTo: { type: String, trim: true, default: '' },
    providerType: {
      type: String,
      enum: ['smtp', 'resend', 'brevo', 'sendgrid'],
      default: 'smtp',
    },
    usageMode: {
      type: String,
      enum: ['cold', 'client', 'both'],
      default: 'both',
    },
    smtpHost: { type: String, default: '' },
    smtpPort: { type: Number, default: 587 },
    smtpSecure: { type: Boolean, default: false },
    smtpUser: { type: String, default: '' },
    smtpPass: { type: String, default: '' },
    imapEnabled: { type: Boolean, default: false },
    imapHost: { type: String, default: '' },
    imapPort: { type: Number, default: 993 },
    imapSecure: { type: Boolean, default: true },
    imapUser: { type: String, default: '' },
    imapPass: { type: String, default: '' },
    lastImapSyncAt: { type: Date },
    lastImapCheckAt: { type: Date, default: null },
    imapLockedUntil: { type: Date, default: null },
    imapError: { type: String, default: '' },
    apiKey: { type: String, default: '' },
    dailyLimit: { type: Number, default: 50, min: 1 },
    sentToday: { type: Number, default: 0, min: 0 },
    lastResetDate: { type: String, default: () => new Date().toISOString().split('T')[0] },
    minDelaySeconds: { type: Number, default: 120, min: 5 },
    lastSentAt: { type: Date },
    status: {
      type: String,
      enum: ['active', 'paused', 'error'],
      default: 'active',
    },
    lastError: { type: String, default: '' },
    healthScore: { type: Number, default: 0 },
    lastHealthCheckAt: { type: Date },
    createdBy: { type: String, default: '' },
  },
  { timestamps: true }
);

OutreachSenderSchema.index({ email: 1 });
OutreachSenderSchema.index({ status: 1, usageMode: 1 });

// ============================================================================
// 2. OUTREACH TEMPLATE
// ============================================================================
export type TemplateCategory = 'cold' | 'followup' | 'client_update' | 'proposal' | 'seo_report';

export interface IOutreachTemplate extends Document {
  name: string;
  category: TemplateCategory;
  subject: string;
  bodyHtml: string;
  bodyText?: string;
  variables: string[];
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const OutreachTemplateSchema = new Schema<IOutreachTemplate>(
  {
    name: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['cold', 'followup', 'client_update', 'proposal', 'seo_report'],
      default: 'cold',
    },
    subject: { type: String, required: true },
    bodyHtml: { type: String, required: true },
    bodyText: { type: String, default: '' },
    variables: [{ type: String }],
    createdBy: { type: String, default: '' },
  },
  { timestamps: true }
);

// ============================================================================
// 3. OUTREACH CAMPAIGN
// ============================================================================
export type CampaignMode = 'cold_outreach' | 'client_update';
export type CampaignStatus = 'draft' | 'scheduled' | 'running' | 'paused' | 'completed';

export interface ICampaignStep {
  stepNumber: number;
  delayDays: number; // 0 for initial step
  subject: string;
  bodyHtml: string;
  sendIfNoReply: boolean;
}

export interface IOutreachCampaign extends Document {
  name: string;
  mode: CampaignMode;
  status: CampaignStatus;
  senderIds: string[];
  steps: ICampaignStep[];
  schedule: {
    daysOfWeek: number[]; // 0=Sun ... 6=Sat
    startHour: number; // 0-23
    endHour: number; // 0-23
    timezone: string;
  };
  trackOpens: boolean;
  trackClicks: boolean;
  stopOnReply: boolean;
  includeUnsubscribe: boolean;
  /** System campaign that holds one-off Quick Send emails (never processed by the queue). */
  isQuickSend?: boolean;
  stats: {
    total: number;
    sent: number;
    opened: number;
    clicked: number;
    replied: number;
    bounced: number;
    unsubscribed: number;
    failed: number;
  };
  startedAt?: Date;
  completedAt?: Date;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const CampaignStepSchema = new Schema<ICampaignStep>(
  {
    stepNumber: { type: Number, required: true },
    delayDays: { type: Number, default: 0, min: 0 },
    subject: { type: String, required: true },
    bodyHtml: { type: String, required: true },
    sendIfNoReply: { type: Boolean, default: true },
  },
  { _id: false }
);

const OutreachCampaignSchema = new Schema<IOutreachCampaign>(
  {
    name: { type: String, required: true, trim: true },
    mode: {
      type: String,
      enum: ['cold_outreach', 'client_update'],
      default: 'cold_outreach',
    },
    status: {
      type: String,
      enum: ['draft', 'scheduled', 'running', 'paused', 'completed'],
      default: 'draft',
    },
    senderIds: [{ type: String }],
    steps: { type: [CampaignStepSchema], default: [] },
    schedule: {
      daysOfWeek: { type: [Number], default: [1, 2, 3, 4, 5] },
      startHour: { type: Number, default: 9 },
      endHour: { type: Number, default: 18 },
      timezone: { type: String, default: 'UTC' },
    },
    trackOpens: { type: Boolean, default: true },
    trackClicks: { type: Boolean, default: true },
    stopOnReply: { type: Boolean, default: true },
    includeUnsubscribe: { type: Boolean, default: true },
    isQuickSend: { type: Boolean, default: false, index: true },
    stats: {
      total: { type: Number, default: 0 },
      sent: { type: Number, default: 0 },
      opened: { type: Number, default: 0 },
      clicked: { type: Number, default: 0 },
      replied: { type: Number, default: 0 },
      bounced: { type: Number, default: 0 },
      unsubscribed: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
    },
    startedAt: { type: Date },
    completedAt: { type: Date },
    createdBy: { type: String, default: '' },
  },
  { timestamps: true }
);

OutreachCampaignSchema.index({ status: 1, createdAt: -1 });

// ============================================================================
// 4. OUTREACH RECIPIENT (MongoDB-Backed Queue Item)
// ============================================================================
export type RecipientSourceType = 'lead_gen_prospect' | 'erp_client' | 'csv_import';
export type RecipientStatus =
  | 'pending'
  | 'scheduled'
  | 'sent'
  | 'replied'
  | 'bounced'
  | 'unsubscribed'
  | 'suppressed'
  | 'failed';

export interface IOutreachRecipient extends Document {
  campaignId: string;
  sourceType: RecipientSourceType;
  sourceId?: string;
  email: string;
  name?: string;
  company?: string;
  variables: Record<string, string>;
  currentStep: number; // 0 = not started, 1 = step 1 sent, etc.
  status: RecipientStatus;
  nextSendAt?: Date;
  lastSentAt?: Date;
  assignedSenderId?: string;
  messageIds: string[];
  openedAt?: Date;
  clickedAt?: Date;
  repliedAt?: Date;
  bouncedAt?: Date;
  unsubscribedAt?: Date;
  lastError?: string;
  /** Delivery attempts for the current step (reset after a successful send). */
  attempts: number;
  /** Claim lock so two queue runs never send the same step twice. */
  lockedUntil?: Date | null;
  /** The step that is being handed to the mail server right now. Left standing, nobody knows if it went out. */
  sendingStep?: number;
  trackingToken: string;
  createdAt: Date;
  updatedAt: Date;
}

const OutreachRecipientSchema = new Schema<IOutreachRecipient>(
  {
    campaignId: { type: String, required: true, index: true },
    sourceType: {
      type: String,
      enum: ['lead_gen_prospect', 'erp_client', 'csv_import'],
      default: 'csv_import',
    },
    sourceId: { type: String, default: '' },
    email: { type: String, required: true, trim: true, lowercase: true },
    name: { type: String, default: '' },
    company: { type: String, default: '' },
    variables: { type: Schema.Types.Mixed, default: {} },
    currentStep: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['pending', 'scheduled', 'sent', 'replied', 'bounced', 'unsubscribed', 'suppressed', 'failed'],
      default: 'pending',
    },
    nextSendAt: { type: Date },
    lastSentAt: { type: Date },
    assignedSenderId: { type: String, default: '' },
    messageIds: [{ type: String }],
    openedAt: { type: Date },
    clickedAt: { type: Date },
    repliedAt: { type: Date },
    bouncedAt: { type: Date },
    unsubscribedAt: { type: Date },
    lastError: { type: String, default: '' },
    attempts: { type: Number, default: 0, min: 0 },
    lockedUntil: { type: Date, default: null },
    sendingStep: { type: Number, default: 0 },
    trackingToken: { type: String, required: true, unique: true },
  },
  { timestamps: true }
);

OutreachRecipientSchema.index({ campaignId: 1, email: 1 }, { unique: true });
OutreachRecipientSchema.index({ status: 1, nextSendAt: 1 });
OutreachRecipientSchema.index({ messageIds: 1 });
OutreachRecipientSchema.index({ email: 1 });

// ============================================================================
// 5. OUTREACH EVENT (Activity & Analytics Log)
// ============================================================================
export type OutreachEventType =
  | 'sent'
  | 'opened'
  | 'clicked'
  | 'replied'
  | 'bounced'
  | 'unsubscribed'
  | 'failed';

export interface IOutreachEvent extends Document {
  campaignId: string;
  recipientId: string;
  recipientEmail: string;
  senderId?: string;
  senderEmail?: string;
  type: OutreachEventType;
  stepNumber: number;
  metadata?: Record<string, any>;
  timestamp: Date;
}

const OutreachEventSchema = new Schema<IOutreachEvent>(
  {
    campaignId: { type: String, required: true, index: true },
    recipientId: { type: String, required: true, index: true },
    recipientEmail: { type: String, required: true },
    senderId: { type: String, default: '' },
    senderEmail: { type: String, default: '' },
    type: {
      type: String,
      enum: ['sent', 'opened', 'clicked', 'replied', 'bounced', 'unsubscribed', 'failed'],
      required: true,
    },
    stepNumber: { type: Number, default: 1 },
    metadata: { type: Schema.Types.Mixed, default: {} },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

OutreachEventSchema.index({ type: 1, timestamp: -1 });

// ============================================================================
// 6. GLOBAL SUPPRESSION LIST (never email these addresses again)
// ============================================================================
export type SuppressionReason = 'unsubscribed' | 'bounced' | 'complaint' | 'manual';
export interface IOutreachSuppression extends Document {
  email: string;
  reason: SuppressionReason;
  source?: string; // e.g. campaign id, "quick_send", "manual"
  note?: string;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}
const OutreachSuppressionSchema = new Schema<IOutreachSuppression>(
  {
    email: { type: String, required: true, trim: true, lowercase: true, unique: true },
    reason: {
      type: String,
      enum: ['unsubscribed', 'bounced', 'complaint', 'manual'],
      required: true,
    },
    source: { type: String, default: '' },
    note: { type: String, default: '' },
    createdBy: { type: String, default: '' },
  },
  { timestamps: true }
);
OutreachSuppressionSchema.index({ createdAt: -1 });

// ============================================================================
// 7. SENDING JOB (when mail last went out by itself)
// ============================================================================
export interface IOutreachJob {
  key: 'send';
  lastRunAt: Date;
  /** What stopped the last run, or ''. */
  error: string;
}
const OutreachJobSchema = new Schema<IOutreachJob>({
  key: { type: String, required: true, unique: true },
  lastRunAt: { type: Date, required: true },
  error: { type: String, default: '' },
});

export const OutreachJob: Model<IOutreachJob> =
  mongoose.models.OutreachJob || mongoose.model<IOutreachJob>('OutreachJob', OutreachJobSchema, 'outreach_jobs');

export const OutreachSender: Model<IOutreachSender> =
  mongoose.models.OutreachSender ||
  mongoose.model<IOutreachSender>('OutreachSender', OutreachSenderSchema, 'outreach_senders');

export const OutreachTemplate: Model<IOutreachTemplate> =
  mongoose.models.OutreachTemplate ||
  mongoose.model<IOutreachTemplate>('OutreachTemplate', OutreachTemplateSchema, 'outreach_templates');

export const OutreachCampaign: Model<IOutreachCampaign> =
  mongoose.models.OutreachCampaign ||
  mongoose.model<IOutreachCampaign>('OutreachCampaign', OutreachCampaignSchema, 'outreach_campaigns');

export const OutreachRecipient: Model<IOutreachRecipient> =
  mongoose.models.OutreachRecipient ||
  mongoose.model<IOutreachRecipient>('OutreachRecipient', OutreachRecipientSchema, 'outreach_recipients');

export const OutreachEvent: Model<IOutreachEvent> =
  mongoose.models.OutreachEvent ||
  mongoose.model<IOutreachEvent>('OutreachEvent', OutreachEventSchema, 'outreach_events');
export const OutreachSuppression: Model<IOutreachSuppression> =
  mongoose.models.OutreachSuppression ||
  mongoose.model<IOutreachSuppression>('OutreachSuppression', OutreachSuppressionSchema, 'outreach_suppressions');
