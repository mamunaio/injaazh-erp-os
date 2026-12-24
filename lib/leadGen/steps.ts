/**
 * What happened with each prospect, counted from the prospects themselves.
 *
 * A prospect keeps the day it first reached each step. The dashboard and the Daily Log work their
 * LinkedIn numbers out from those days instead of adding to a stored counter, so changing a status
 * back and forth, or correcting it, can never inflate a number.
 */
import type { DailyLog, LeadStep, Prospect, ProspectChannel, ProspectStatus } from '@/types/leadGen';
import { LINKEDIN_GAP_DAYS, channelOf, isLinkedIn, statusPatch } from './channels';
import { addDays, isValidDate } from './dates';

/** A step that is known to have happened, but not on which day. */
const UNDATED = 'undated';

/** Days until the next follow-up after any other contact. */
const FOLLOW_UP_GAP_DAYS = 3;

const CLOSED: ProspectStatus[] = ['Won', 'Lost', 'Suppressed'];
const REAL_REPLIES = ['Positive', 'Neutral', 'Negative'];

/** Steps a status proves. Someone who replies on LinkedIn has accepted, whatever was clicked in between. */
const PROVES: Record<ProspectChannel, Partial<Record<ProspectStatus, LeadStep[]>>> = {
  linkedin: {
    Connected: ['accepted'],
    'Message sent': ['accepted', 'messaged'],
    'Reply received': ['accepted', 'replied'],
    'Audit sent': ['accepted', 'audited'],
    'Call booked': ['accepted', 'replied', 'called'],
    Won: ['accepted', 'replied'],
  },
  email: {
    'Reply received': ['replied'],
    'Audit sent': ['audited'],
    'Call booked': ['replied', 'called'],
    Won: ['replied'],
  },
};

/**
 * Going back to one of these can only be a correction, so the later steps never happened.
 * Later statuses can honestly come round again (a reply, then another message), so they keep everything.
 */
const UNDOES: Record<ProspectChannel, Partial<Record<ProspectStatus, LeadStep[]>>> = {
  linkedin: {
    New: ['accepted', 'messaged', 'replied', 'audited', 'called'],
    'Invite sent': ['accepted', 'messaged', 'replied', 'audited', 'called'],
    Connected: ['messaged', 'replied', 'audited', 'called'],
  },
  email: {
    New: ['replied', 'audited', 'called'],
    Verified: ['replied', 'audited', 'called'],
    'Email 1 sent': ['replied', 'audited', 'called'],
  },
};

type StepSource = Pick<Prospect, 'channel' | 'status' | 'steps'>;
const proves = (p: Pick<Prospect, 'channel' | 'status'>) => PROVES[channelOf(p)][p.status] || [];

/** Every step a prospect has reached: recorded ones with their day, older ones as 'undated'. */
export function stepsReached(p: StepSource): Partial<Record<LeadStep, string>> {
  const steps: Partial<Record<LeadStep, string>> = {};
  proves(p).forEach((s) => (steps[s] = UNDATED));
  Object.entries(p.steps || {}).forEach(([s, day]) => day && (steps[s as LeadStep] = day));
  return steps;
}

/** The steps to save along with a change of status or reply, or null when the change says nothing about them. */
export function recordSteps(
  before: StepSource & Pick<Prospect, 'replyTag' | 'replySynced'>,
  patch: Partial<Prospect>,
  today: string
): Partial<Record<LeadStep, string>> | null {
  const after = { ...before, ...patch };
  const statusChanged = after.status !== before.status;
  const tagChanged = after.replyTag !== before.replyTag;
  if (!statusChanged && !tagChanged) return null;

  const steps = stepsReached(before);
  const drop = (step: LeadStep) => {
    // A reply that arrived in the inbox is a fact, whatever the status says.
    if (step !== 'replied' || !before.replySynced) delete steps[step];
  };
  if (statusChanged) {
    (UNDOES[channelOf(after)][after.status] || []).forEach(drop);
    proves(after).forEach((s) => (steps[s] ??= today));
  }
  if (tagChanged) {
    if (REAL_REPLIES.includes(after.replyTag)) steps.replied ??= today;
    else if (after.replyTag === 'None' && !proves(after).includes('replied')) drop('replied');
  }
  return steps;
}

// ============================================================================
// Daily Log rows
// ============================================================================

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * One row per day and channel, counted from the days on the prospects. Replies that the Outreach Hub
 * has added to the saved Daily Log are left out here, and emails sent are never guessed from a status.
 */
export function autoDailyLogs(prospects: Prospect[]): DailyLog[] {
  const rows = new Map<string, DailyLog & Required<Pick<DailyLog, 'invites' | 'accepted' | 'messages'>>>();
  type Count = 'invites' | 'accepted' | 'messages' | 'replies' | 'positiveReplies' | 'auditsSent' | 'callsBooked';
  const add = (channel: ProspectChannel, day: string | undefined, field: Count) => {
    if (!isValidDate(day)) return;
    const date = day.slice(0, 10);
    const id = `auto-${channel}-${date}`;
    const row = rows.get(id) || {
      id, date, channel, auto: true,
      emailsSent: 0, bounced: 0, replies: 0, positiveReplies: 0, auditsSent: 0, callsBooked: 0,
      invites: 0, accepted: 0, messages: 0,
    };
    row[field]++;
    rows.set(id, row);
  };

  for (const p of prospects) {
    const channel = channelOf(p);
    const steps = p.steps || {};
    if (channel === 'linkedin') {
      add(channel, p.invitedOn, 'invites');
      add(channel, steps.accepted, 'accepted');
      add(channel, steps.messaged, 'messages');
    }
    if (!p.replySynced) add(channel, steps.replied, 'replies');
    if (p.replyTag === 'Positive') add(channel, steps.replied, 'positiveReplies');
    add(channel, steps.audited, 'auditsSent');
    add(channel, steps.called, 'callsBooked');
  }

  return [...rows.values()]
    .map((r) => ({
      ...r,
      note:
        [
          r.invites && plural(r.invites, 'invite'),
          r.accepted && `${r.accepted} accepted`,
          r.messages && plural(r.messages, 'message'),
        ].filter(Boolean).join(', ') || 'Counted from Prospects',
    }))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

// ============================================================================
// LinkedIn funnel
// ============================================================================

export interface LinkedInFunnel {
  invited: number;
  accepted: number;
  messaged: number;
  replied: number;
  positive: number;
  called: number;
  /** Invited, no answer to the invitation yet. */
  waiting: number;
  /** Invited people without a date; only the all-time view can include them. */
  undated: number;
}

/**
 * Follows the people invited in a period and counts how far each has come by now. Because the same
 * people are above and below the line, the percentages hold even where the day of a later step is unknown.
 */
export function linkedInFunnel(prospects: Prospect[], range: { start: string | null; end: string }): LinkedInFunnel {
  const f: LinkedInFunnel = { invited: 0, accepted: 0, messaged: 0, replied: 0, positive: 0, called: 0, waiting: 0, undated: 0 };
  for (const p of prospects) {
    if (!isLinkedIn(p)) continue;
    const steps = stepsReached(p);
    const day = isValidDate(p.invitedOn) ? p.invitedOn.slice(0, 10) : null;
    if (day) {
      if (day > range.end || (range.start !== null && day < range.start)) continue;
    } else {
      if (p.status !== 'Invite sent' && !steps.accepted) continue;
      f.undated++;
      if (range.start !== null) continue;
    }
    f.invited++;
    if (steps.accepted) f.accepted++;
    if (steps.messaged) f.messaged++;
    if (steps.replied) f.replied++;
    if (steps.replied && p.replyTag === 'Positive') f.positive++;
    if (steps.called) f.called++;
    if (p.status === 'Invite sent') f.waiting++;
  }
  return f;
}

// ============================================================================
// Today's work
// ============================================================================

/** Most urgent first: people who answered, then new connections, then a nudge. */
const WRITE_ORDER: ProspectStatus[] = ['Reply received', 'Connected', 'Message sent'];

/** A LinkedIn lead who should get a message today. A later follow-up date means "not yet". */
export function needsMessage(p: Prospect, today: string): boolean {
  if (!isLinkedIn(p) || !WRITE_ORDER.includes(p.status)) return false;
  if (!isValidDate(p.nextFollowUp)) return p.status !== 'Message sent';
  return p.nextFollowUp.slice(0, 10) <= today;
}

export function messageQueue(prospects: Prospect[], today: string): Prospect[] {
  return prospects
    .filter((p) => needsMessage(p, today))
    .sort(
      (a, b) =>
        WRITE_ORDER.indexOf(a.status) - WRITE_ORDER.indexOf(b.status) ||
        (a.nextFollowUp || '').localeCompare(b.nextFollowUp || '')
    );
}

/** Days to wait after contacting someone before following up. */
export const contactGapDays = (p: Pick<Prospect, 'channel' | 'status'>): number =>
  isLinkedIn(p) && (p.status === 'Connected' || p.status === 'Message sent') ? LINKEDIN_GAP_DAYS : FOLLOW_UP_GAP_DAYS;

/** What to save once someone has been contacted. A new connection moves on: their first message is out. */
export function sentPatch(p: Prospect, today: string): Partial<Prospect> {
  if (isLinkedIn(p) && p.status === 'Connected') return statusPatch(p, 'Message sent', today);
  return { lastContact: today, nextFollowUp: addDays(today, contactGapDays(p)) };
}

/** Open prospects that no list will ever bring up, because they have no follow-up date. */
export function withoutDate(prospects: Prospect[], today: string): Prospect[] {
  return prospects.filter((p) => !CLOSED.includes(p.status) && !isValidDate(p.nextFollowUp) && !needsMessage(p, today));
}

/** A follow-up date that fits where the prospect stands; never in the past. */
export function suggestedFollowUp(p: Prospect, today: string): string {
  const last = isValidDate(p.lastContact) ? p.lastContact : null;
  const from = p.status === 'Invite sent' && isValidDate(p.invitedOn) ? p.invitedOn : last;
  if (!from) return today;
  const day = addDays(from, isLinkedIn(p) ? LINKEDIN_GAP_DAYS : FOLLOW_UP_GAP_DAYS);
  return day < today ? today : day;
}

/** Puts back everything a status change or a follow-up touched, the recorded steps included. */
export type UndoPatch = Partial<Prospect> & { undo: true };
export const undoPatch = (p: Pick<Prospect, 'status' | 'replyTag' | 'invitedOn' | 'lastContact' | 'nextFollowUp' | 'steps'>): UndoPatch => ({
  status: p.status,
  replyTag: p.replyTag,
  invitedOn: p.invitedOn || '',
  lastContact: p.lastContact || '',
  nextFollowUp: p.nextFollowUp || '',
  steps: p.steps || {},
  undo: true,
});
