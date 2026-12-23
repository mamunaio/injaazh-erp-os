export type ProspectStatus =
  | 'New'
  | 'Verified'
  | 'Email 1 sent'
  | 'Follow-up 1'
  | 'Follow-up 2'
  | 'Invite sent'
  | 'Connected'
  | 'Message sent'
  | 'Reply received'
  | 'Audit sent'
  | 'Call booked'
  | 'Won'
  | 'Lost'
  | 'Suppressed';

export type ReplyTag = 'None' | 'Positive' | 'Neutral' | 'Negative' | 'Unsubscribe';

/** Moments worth counting once per prospect. The invitation has its own field, invitedOn. */
export type LeadStep = 'accepted' | 'messaged' | 'replied' | 'audited' | 'called';

/** How the prospect is being reached. Records from before LinkedIn support have no channel and mean email. */
export type ProspectChannel = 'email' | 'linkedin';

export interface Prospect {
  id: string;
  company: string;
  city: string;
  state: string;
  website: string;
  channel?: ProspectChannel;
  contactName?: string;
  contactTitle?: string;
  linkedinUrl?: string;
  /** Day the LinkedIn invitation went out. */
  invitedOn?: string;
  /** Note sent with the invitation. */
  connectionNote?: string;
  /** Message for after the invitation is accepted. */
  followUpMessage?: string;
  /** Empty for LinkedIn leads whose email isn't known. */
  businessEmail: string;
  emailVerified: 'Yes' | 'No' | 'Pending';
  mapsRank: string;
  reviewCount: number;
  rating: number;
  gap: string;
  screenshotLink?: string;
  status: ProspectStatus;
  replyTag: ReplyTag;
  lastContact?: string;
  nextFollowUp?: string;
  notes?: string;
  /** The day each step was first reached, or 'undated' when it happened before steps were recorded. */
  steps?: Partial<Record<LeadStep, string>>;
  /** The reply came in through the Outreach Hub, which has already added it to the Daily Log. */
  replySynced?: boolean;
  createdAt?: string;
}

export interface DailyLog {
  id: string;
  date: string;
  emailsSent: number;
  bounced: number;
  replies: number;
  positiveReplies: number;
  auditsSent: number;
  callsBooked: number;
  note?: string;
  /** Set on rows counted from Prospects. They are worked out on the spot and never saved. */
  auto?: boolean;
  channel?: ProspectChannel;
  invites?: number;
  accepted?: number;
  messages?: number;
  bounceRate?: number;
  replyRate?: number;
  positiveRate?: number;
}

export interface Client {
  id: string;
  name: string;
  startDate: string;
  monthlyRetainer: number;
  services: string;
  hoursReportMonth?: number;
  effectiveHourlyRate?: number;
  status: 'Active' | 'Paused' | 'Churned' | 'Example';
  notes?: string;
}

export interface TimeLog {
  id: string;
  date: string;
  person: string;
  client: string;
  lane: 'Outreach' | 'Fulfillment' | 'Tech' | 'Strategy' | 'Admin';
  hours: number;
  task: string;
  note?: string;
}

export interface TeamTask {
  id: string;
  task: string;
  lane: 'Outreach' | 'Fulfillment' | 'Tech' | 'Content' | 'Admin';
  owner: string;
  created: string;
  deadline: string;
  status: 'Todo' | 'In Progress' | 'Done' | 'Blocked';
  reviewedByMe: boolean;
  briefLink?: string;
  flag: 'Normal' | 'Urgent' | 'Blocked';
  notes?: string;
}

export interface DeliveryItem {
  id: string;
  client: string;
  task: string;
  frequency: 'Weekly' | 'Bi-weekly' | 'Monthly' | 'Quarterly' | 'Bi-annual';
  lastDone?: string;
  nextDue: string;
  status: 'Due soon' | 'Overdue' | 'Good' | 'Completed';
  notes?: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  client: string;
  amount: number;
  status: 'Draft' | 'Sent' | 'Paid' | 'Overdue';
  dueDate: string;
  paidDate?: string | null;
  note?: string;
}

export interface Expense {
  id: string;
  date: string;
  category: string;
  vendor: string;
  amount: number;
  isRecurring: boolean;
  note?: string;
}

export interface SystemSettings {
  agencyName: string;
  niche: string;
  maxBounceRate: number; // e.g. 0.02 (2%)
  minPositiveReplyRate: number; // e.g. 0.01 (1%)
  targetColdEmails30DaysLow: number; // e.g. 300
  targetColdEmails30DaysHigh: number; // e.g. 500
  targetMrrMonth6: number; // e.g. 3000
  targetMrrMonth12: number; // e.g. 6000
  hourlyFloorRate: number; // e.g. 25
  reportMonth: string; // e.g. "2026-10"
  mongoUri?: string;
  mongoConnected?: boolean;
}

export interface DatabaseState {
  settings: SystemSettings;
  prospects: Prospect[];
  dailyLogs: DailyLog[];
  clients: Client[];
  timeLogs: TimeLog[];
  teamTasks: TeamTask[];
  deliveryCalendar: DeliveryItem[];
  invoices: Invoice[];
  expenses: Expense[];
}
