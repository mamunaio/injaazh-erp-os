import mongoose, { Schema, Model } from 'mongoose';

/**
 * What the mailbox in Outreach shows: whole conversations with the people mailed from the ERP.
 * A campaign's recipients and events are for sending and counting; the words are only kept here.
 */

export type Interest = '' | 'Positive' | 'Neutral' | 'Negative';

export interface IOutreachConversation {
  _id: any;
  contactEmail: string;
  contactName: string;
  company: string;
  subject: string;
  /** The mail account of the ERP this conversation runs through. */
  senderId: string;
  senderEmail: string;
  campaignId: string;
  recipientId: string;
  /** Lead Gen id. Status and reply type of a lead are kept there, not here. */
  prospectId: string;
  /** Reply type for people who are not a lead. */
  interest: Interest;
  /** Mails carry an unsubscribe link until the person has written back. */
  unsubscribe: boolean;
  snippet: string;
  lastFromMe: boolean;
  lastAt: Date;
  lastInAt?: Date | null;
  lastOutAt?: Date | null;
  /** Step of the newest mail that tells when it is opened, 0 when that mail does not. */
  lastStep: number;
  /** Order in the lists: the newest mail, or the moment a reminder is due. */
  sortAt: Date;
  unread: boolean;
  starred: boolean;
  done: boolean;
  remindAt?: Date | null;
  /** Why the last mail did not arrive. */
  problem: string;
  createdAt: Date;
  updatedAt: Date;
}

const ConversationSchema = new Schema<IOutreachConversation>(
  {
    contactEmail: { type: String, required: true, trim: true, lowercase: true },
    contactName: { type: String, default: '' },
    company: { type: String, default: '' },
    subject: { type: String, default: '' },
    senderId: { type: String, default: '' },
    senderEmail: { type: String, default: '' },
    campaignId: { type: String, default: '' },
    recipientId: { type: String, default: '' },
    prospectId: { type: String, default: '' },
    interest: { type: String, enum: ['', 'Positive', 'Neutral', 'Negative'], default: '' },
    unsubscribe: { type: Boolean, default: true },
    snippet: { type: String, default: '' },
    lastFromMe: { type: Boolean, default: true },
    lastAt: { type: Date, required: true },
    lastInAt: { type: Date, default: null },
    lastOutAt: { type: Date, default: null },
    lastStep: { type: Number, default: 0 },
    sortAt: { type: Date, required: true },
    unread: { type: Boolean, default: false },
    starred: { type: Boolean, default: false },
    done: { type: Boolean, default: false },
    remindAt: { type: Date, default: null },
    problem: { type: String, default: '' },
  },
  { timestamps: true }
);
ConversationSchema.index({ done: 1, sortAt: -1 });
ConversationSchema.index({ lastOutAt: -1 });
ConversationSchema.index({ contactEmail: 1, lastAt: -1 });
ConversationSchema.index({ recipientId: 1 });
ConversationSchema.index({ prospectId: 1 });

export interface MailAttachment {
  name: string;
  size: number;
}

export interface IOutreachMessage {
  _id: any;
  conversationId: string;
  direction: 'in' | 'out';
  kind: 'mail' | 'bounce';
  fromEmail: string;
  fromName: string;
  toEmail: string;
  subject: string;
  text: string;
  /** Only for mail with a layout of its own. Received HTML is untrusted: show it with MailFrame alone. */
  html: string;
  /** Names only. The files stay in the mail account. */
  attachments: MailAttachment[];
  /** What a reply refers to. APIs such as Resend give an id of their own instead of the real one. */
  messageId: string;
  /** One mail is kept once, however often the account is read. */
  mailKey: string;
  at: Date;
  /** Who pressed Send, or empty for a campaign and for mail written outside the ERP. */
  sentBy: string;
  recipientId: string;
  stepNumber: number;
}

const MessageSchema = new Schema<IOutreachMessage>(
  {
    conversationId: { type: String, required: true },
    direction: { type: String, enum: ['in', 'out'], required: true },
    kind: { type: String, enum: ['mail', 'bounce'], default: 'mail' },
    fromEmail: { type: String, default: '' },
    fromName: { type: String, default: '' },
    toEmail: { type: String, default: '' },
    subject: { type: String, default: '' },
    text: { type: String, default: '' },
    html: { type: String, default: '' },
    attachments: { type: [new Schema<MailAttachment>({ name: String, size: Number }, { _id: false })], default: [] },
    messageId: { type: String, default: '' },
    mailKey: { type: String, required: true, unique: true },
    at: { type: Date, required: true },
    sentBy: { type: String, default: '' },
    recipientId: { type: String, default: '' },
    stepNumber: { type: Number, default: 0 },
  },
  { timestamps: true }
);
MessageSchema.index({ conversationId: 1, at: 1 });
MessageSchema.index({ messageId: 1 });

/** Unfinished mail. Everyone sees only their own. */
export interface IOutreachDraft {
  _id: any;
  userId: string;
  /** Empty for a new mail. */
  conversationId: string;
  to: string;
  toName: string;
  prospectId: string;
  senderId: string;
  subject: string;
  body: string;
  /** The body is HTML code and not plain words. */
  html: boolean;
  trackOpens: boolean;
  trackClicks: boolean;
  includeUnsubscribe: boolean;
  updatedAt: Date;
}

const DraftSchema = new Schema<IOutreachDraft>(
  {
    userId: { type: String, required: true },
    conversationId: { type: String, default: '' },
    to: { type: String, default: '' },
    toName: { type: String, default: '' },
    prospectId: { type: String, default: '' },
    senderId: { type: String, default: '' },
    subject: { type: String, default: '' },
    body: { type: String, default: '' },
    html: { type: Boolean, default: false },
    trackOpens: { type: Boolean, default: false },
    trackClicks: { type: Boolean, default: false },
    includeUnsubscribe: { type: Boolean, default: false },
  },
  { timestamps: true }
);
DraftSchema.index({ userId: 1, updatedAt: -1 });
// One answer per person and conversation, also when two saves arrive together.
DraftSchema.index({ userId: 1, conversationId: 1 }, { unique: true, partialFilterExpression: { conversationId: { $gt: '' } } });

export const OutreachConversation: Model<IOutreachConversation> =
  mongoose.models.OutreachConversation ||
  mongoose.model<IOutreachConversation>('OutreachConversation', ConversationSchema, 'outreach_conversations');

export const OutreachMessage: Model<IOutreachMessage> =
  mongoose.models.OutreachMessage || mongoose.model<IOutreachMessage>('OutreachMessage', MessageSchema, 'outreach_messages');

export const OutreachDraft: Model<IOutreachDraft> =
  mongoose.models.OutreachDraft || mongoose.model<IOutreachDraft>('OutreachDraft', DraftSchema, 'outreach_drafts');
