import type { CampaignMode, SenderUsageMode } from '@/models/outreach';
import type { ProspectStatus } from '@/types/leadGen';

/** Rules of a campaign that the page and the server both go by. No server code here. */

/** An account marked for clients never sends cold mail, and one kept for cold mail never writes to clients. */
export const mayUseSender = (mode: CampaignMode, usage?: SenderUsageMode): boolean => usage !== (mode === 'cold_outreach' ? 'client' : 'cold');

/** The accounts a campaign may not use, for a database query. */
export const wrongUsageFor = (mode: CampaignMode): SenderUsageMode => (mode === 'cold_outreach' ? 'client' : 'cold');

/** A lead at one of these is being talked to, or is finished. A cold mail would come out of place. */
export const TALKING: ProspectStatus[] = ['Connected', 'Reply received', 'Audit sent', 'Call booked', 'Won', 'Lost'];

export const TIME_ZONES: [string, string][] = [
  ['America/New_York', 'US Eastern (New York)'],
  ['America/Chicago', 'US Central (Texas, Chicago)'],
  ['America/Denver', 'US Mountain (Denver)'],
  ['America/Phoenix', 'Arizona (Phoenix)'],
  ['America/Los_Angeles', 'US Pacific (Los Angeles)'],
  ['Europe/London', 'London'],
  ['Asia/Dhaka', 'Dhaka'],
  ['UTC', 'UTC'],
];

/** Most leads are in the US, and nobody there reads a mail that came at 4 in the morning. */
export const DEFAULT_SCHEDULE = { daysOfWeek: [1, 2, 3, 4, 5], startHour: 9, endHour: 16, timezone: 'America/New_York' };

/** Sending goes by itself when the job ran this recently. It runs every five minutes. */
export const AUTOMATIC_WITHIN_MS = 16 * 60_000;
export const sendsByItself = (lastRunAt: string | Date | null | undefined, now = Date.now()): boolean =>
  Boolean(lastRunAt) && now - new Date(lastRunAt!).getTime() < AUTOMATIC_WITHIN_MS;

/** 17 becomes "5 PM". The end hour is the last one in which mail goes out, so it closes one hour later. */
export const hourWords = (hour: number): string => `${hour % 12 || 12} ${hour % 24 < 12 ? 'AM' : 'PM'}`;

export interface Schedule {
  daysOfWeek: number[];
  startHour: number;
  endHour: number;
  timezone: string;
}

const isHour = (h: unknown): h is number => Number.isInteger(h) && (h as number) >= 0 && (h as number) <= 23;

/** What is wrong with the sending hours, or ''. A time zone nobody knows would quietly become UTC. */
export function scheduleProblem(s: Schedule): string {
  if (!isHour(s.startHour) || !isHour(s.endHour)) return 'The sending hours have to be between 0 and 23.';
  if (!s.daysOfWeek?.length || s.daysOfWeek.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return 'Choose at least one day to send on.';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: s.timezone });
    return s.timezone ? '' : 'Choose a time zone.';
  } catch {
    return `"${s.timezone}" is not a time zone.`;
  }
}

/** Is mail allowed to go out at this moment? */
export function isSendingTime(s: Partial<Schedule> | null | undefined, now = new Date()): boolean {
  if (!s) return true;
  let day = now.getUTCDay();
  let hour = now.getUTCHours();
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: s.timezone || 'UTC', weekday: 'short', hour: 'numeric', hour12: false }).formatToParts(now);
    const at = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.find((p) => p.type === 'weekday')?.value || '');
    if (at >= 0) day = at;
    hour = Number(parts.find((p) => p.type === 'hour')?.value ?? hour) % 24;
  } catch {
    // An unknown time zone counts as UTC.
  }
  if (s.daysOfWeek?.length && !s.daysOfWeek.includes(day)) return false;
  const start = s.startHour ?? 0;
  const end = s.endHour ?? 23;
  return start <= end ? hour >= start && hour <= end : hour >= start || hour <= end;
}
