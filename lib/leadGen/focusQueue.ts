import type { Prospect, ProspectStatus } from '@/types/leadGen';
import { isLinkedIn, prospectTitle } from './channels';

/** Groups of the Focus list, in the order a day's follow-up work runs. */
export type FocusGroup = 'late' | 'today' | 'tomorrow' | 'later' | 'unscheduled' | 'closed';

export const FOCUS_GROUPS: { key: FocusGroup; title: string }[] = [
  { key: 'late', title: 'Overdue' },
  { key: 'today', title: 'Today' },
  { key: 'tomorrow', title: 'Tomorrow' },
  { key: 'later', title: 'Later' },
  { key: 'unscheduled', title: 'No date set' },
  { key: 'closed', title: 'Closed' },
];

export const STAGES = ['New', 'Emailed', 'Replied', 'Call', 'Won'] as const;
export const LINKEDIN_STAGES = ['New', 'Invited', 'Connected', 'Replied', 'Call', 'Won'] as const;

const CLOSED: ProspectStatus[] = ['Won', 'Lost', 'Suppressed'];

/** Position on the five-step bar. Lost and Suppressed have left the pipeline, so they light no step. */
export function stageIndex(status: ProspectStatus): number {
  switch (status) {
    case 'New':
    case 'Verified':
      return 0;
    case 'Email 1 sent':
    case 'Follow-up 1':
    case 'Follow-up 2':
      return 1;
    case 'Reply received':
    case 'Audit sent':
      return 2;
    case 'Call booked':
      return 3;
    case 'Won':
      return 4;
    default:
      return -1;
  }
}

/** The step bar for one prospect: its step names and how far along it is (-1 once it has left the pipeline). */
export function stageOf(p: Pick<Prospect, 'channel' | 'status'>): { stages: readonly string[]; current: number } {
  if (!isLinkedIn(p)) return { stages: STAGES, current: stageIndex(p.status) };
  if (p.status === 'Invite sent') return { stages: LINKEDIN_STAGES, current: 1 };
  if (p.status === 'Connected' || p.status === 'Message sent') return { stages: LINKEDIN_STAGES, current: 2 };
  // Replied, Call and Won sit one step further along than on the email bar.
  const shared = stageIndex(p.status);
  return { stages: LINKEDIN_STAGES, current: shared > 1 ? shared + 1 : shared };
}

/** Whole days from `today` to `date` (both YYYY-MM-DD), or null when the date can't be read. */
export function daysUntil(date: string | undefined, today: string): number | null {
  const parse = (s: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
  };
  const diff = date ? (parse(date) - parse(today)) / 86_400_000 : NaN;
  return Number.isFinite(diff) ? diff : null;
}

export function focusGroup(p: Pick<Prospect, 'status' | 'nextFollowUp'>, today: string): FocusGroup {
  if (CLOSED.includes(p.status)) return 'closed';
  const days = daysUntil(p.nextFollowUp, today);
  if (days === null) return 'unscheduled';
  if (days < 0) return 'late';
  if (days === 0) return 'today';
  return days === 1 ? 'tomorrow' : 'later';
}

/** "2 days late", "Today", "Dec 26". With `past`, an earlier date reads "2 days ago". */
export function dueLabel(date: string | undefined, today: string, past = false): string {
  const days = daysUntil(date, today);
  if (days === null || !date) return '';
  if (days === 0) return past ? 'today' : 'Today';
  if (days === 1) return past ? 'tomorrow' : 'Tomorrow';
  if (days < 0 && days > -31) {
    const n = -days;
    return `${n} day${n === 1 ? '' : 's'} ${past ? 'ago' : 'late'}`;
  }
  const [y, m, d] = date.slice(0, 10).split('-').map(Number);
  const sameYear = y === Number(today.slice(0, 4));
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/** Oldest follow-up first inside each group, groups in work order. */
export function sortByFollowUp(prospects: Prospect[], today: string): Prospect[] {
  const rank = new Map(FOCUS_GROUPS.map((g, i) => [g.key, i]));
  return [...prospects].sort((a, b) => {
    const byGroup = rank.get(focusGroup(a, today))! - rank.get(focusGroup(b, today))!;
    return byGroup || (a.nextFollowUp || '').localeCompare(b.nextFollowUp || '') || prospectTitle(a).localeCompare(prospectTitle(b));
  });
}

/** The open prospect to show once `id` is done: the next one down, else the first one left. */
export function nextInQueue(queue: Prospect[], id: string, today: string): Prospect | null {
  const open = queue.filter((p) => focusGroup(p, today) !== 'closed');
  const at = open.findIndex((p) => p.id === id);
  return open[at + 1] || open.find((p) => p.id !== id) || null;
}
