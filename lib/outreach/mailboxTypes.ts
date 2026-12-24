import type { Prospect } from '@/types/leadGen';

/** What the server hands to the mailbox page. Dates are ISO text. */

export type Folder = 'inbox' | 'starred' | 'sent' | 'scheduled' | 'drafts' | 'done';
export type InboxTab = 'all' | 'unread' | 'interested';
export type Interest = '' | 'Positive' | 'Neutral' | 'Negative';

interface RowBase {
  id: string;
  name: string;
  company: string;
  subject: string;
  snippet: string;
  at: string;
}

export interface ConversationRow extends RowBase {
  kind: 'conversation';
  fromMe: boolean;
  unread: boolean;
  starred: boolean;
  done: boolean;
  remindAt: string | null;
  /** The reminder is due. */
  reminded: boolean;
  interest: Interest;
  /** Status of the lead in Lead Gen, empty for others. */
  status: string;
  problem: string;
  /** How often the newest mail was opened, null when that is not known. */
  opens: number | null;
}

/** A mail that a campaign is going to send. */
export interface QueuedRow extends RowBase {
  kind: 'queued';
  conversationId: string;
  email: string;
  text: string;
  step: number;
}

export interface MailDraft {
  id: string;
  /** Empty for a new mail. */
  conversationId: string;
  to: string;
  toName: string;
  prospectId: string;
  senderId: string;
  subject: string;
  body: string;
  html: boolean;
  trackOpens: boolean;
  trackClicks: boolean;
  includeUnsubscribe: boolean;
}

export interface DraftRow extends RowBase {
  kind: 'draft';
  draft: MailDraft;
}

export type MailboxRow = ConversationRow | QueuedRow | DraftRow;

export interface MailboxList {
  rows: MailboxRow[];
  more: boolean;
  /** Numbers beside the folders: unread for the inbox. */
  counts: Record<Folder, number>;
}

export interface MailMessage {
  id: string;
  direction: 'in' | 'out';
  kind: 'mail' | 'bounce';
  from: string;
  fromEmail: string;
  to: string;
  text: string;
  hasLayout: boolean;
  attachments: { name: string; size: number }[];
  at: string;
  sentBy: string;
  opens: number | null;
}

/** What the page shows of a lead, and what it needs to take a change of status back in full. */
export interface MailLead extends Pick<Prospect, 'id' | 'company' | 'website' | 'status' | 'channel' | 'replyTag' | 'invitedOn' | 'lastContact' | 'nextFollowUp' | 'steps'> {
  place: string;
}

export interface MailConversation extends ConversationRow {
  email: string;
  replyTo: string;
  replyFrom: string;
  /** Why this person may not be mailed, empty when they may. */
  blocked: string;
  lead: MailLead | null;
  /** For filling in a template. */
  vars: Record<string, string>;
  /** The follow-up that goes out by itself. */
  next: { recipientId: string; at: string; paused: boolean } | null;
  draft: string;
  messages: MailMessage[];
}
