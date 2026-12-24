import { z } from 'zod';
import { addDays, addMonths, formatMonth } from '@/lib/leadGen/dashboardMetrics';
import { daysUntil } from '@/lib/leadGen/focusQueue';
import { DEFAULT_TIME_ZONE, dayKey } from '@/lib/workTimer/time';
import { say, type Ctx } from '../context';
import type { Block } from '../types';

/**
 * One thing the Copilot can look up. `data` goes to the AI provider, `blocks` only to the person's
 * screen. So a name, a phone number or an amount that the answer can do without stays out of `data`.
 */
export interface ReadTool<S extends z.ZodObject = z.ZodObject> {
  name: string;
  /** For the AI: what it returns and when to use it. */
  about: string;
  /** ERP page with the same information. Only roles that can open it get the tool. */
  page: string;
  input: S;
  /** Shown while it is being looked up. */
  label: { en: string; bn: string };
  run(ctx: Ctx, args: z.output<S>): Promise<Looked>;
}

export interface Looked {
  data: unknown;
  blocks: Block[];
  /** Questions that make sense next. */
  next?: string[];
}

export const readTool = <S extends z.ZodObject>(tool: ReadTool<S>): ReadTool => tool as unknown as ReadTool;

/** As many rows as fit a card. The total is always given next to them. */
export const SHOWN = 8;
/** As many rows as the AI gets. */
export const FOR_AI = 25;

export const cut = (text: unknown, max = 160): string => {
  const s = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

export const usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 2 })}`;
export const bdt = (n: number) => `৳${Math.round(n).toLocaleString('en-US')}`;
export const cents = (n: number) => Math.round(n * 100) / 100;
export const hours = (seconds: number) => Math.round(seconds / 360) / 10;

/** Dates are saved as moments; the business counts its days in its own time zone. */
export const dayOf = (d: unknown): string => {
  const ms = d ? new Date(d as any).getTime() : NaN;
  return Number.isFinite(ms) ? dayKey(ms, DEFAULT_TIME_ZONE) : '';
};
/** The first moment of a day in the time zone of the business (UTC+6, no summer time). */
export const startOf = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 6 * 3_600_000);

const noon = (day: string) => new Date(`${day.slice(0, 10)}T12:00:00Z`);
export const dateText = (ctx: Ctx, day: string): string =>
  day
    ? new Intl.DateTimeFormat(ctx.lang === 'bn' ? 'bn-BD-u-nu-latn' : 'en-US', {
        month: 'short', day: 'numeric', timeZone: 'UTC', ...(day.slice(0, 4) === ctx.today.slice(0, 4) ? {} : { year: 'numeric' }),
      }).format(noon(day))
    : '';

export const monthText = (ctx: Ctx, month: string): string =>
  ctx.lang === 'bn' ? new Intl.DateTimeFormat('bn-BD-u-nu-latn', { month: 'short', timeZone: 'UTC' }).format(noon(`${month}-15`)) : formatMonth(month);

/** "2 days late", "Today", "Dec 26" */
export function dueText(ctx: Ctx, day: string | undefined): { text: string; late: boolean } {
  const days = daysUntil(day, ctx.today);
  if (days === null || !day) return { text: '', late: false };
  if (days === 0) return { text: say(ctx, 'Today', 'আজ'), late: false };
  if (days === 1) return { text: say(ctx, 'Tomorrow', 'কাল'), late: false };
  if (days < 0) return { text: say(ctx, `${-days} day${days === -1 ? '' : 's'} late`, `${-days} দিন দেরি`), late: true };
  return { text: dateText(ctx, day), late: false };
}

export const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').refine((d) => !Number.isNaN(Date.parse(d)), 'No such day');

export const PERIODS = ['today', 'this_week', 'last_week', 'this_month', 'last_month', 'last_30_days', 'last_90_days', 'this_year', 'last_year', 'all'] as const;
export const periodFields = {
  period: z.enum(PERIODS).optional().describe('Leave out when from and to are given'),
  from: isoDay.optional().describe('First day, YYYY-MM-DD'),
  to: isoDay.optional().describe('Last day, YYYY-MM-DD'),
};

export interface Period {
  /** null: since the beginning */
  from: string | null;
  to: string;
  label: string;
  /** The stretch to compare with. */
  before?: { from: string; to: string; label: string };
}

export function periodOf(ctx: Ctx, args: { period?: (typeof PERIODS)[number]; from?: string; to?: string }, fallback: (typeof PERIODS)[number]): Period {
  const t = ctx.today;
  const month = `${t.slice(0, 7)}-01`;
  const monday = addDays(t, -((new Date(`${t}T00:00:00Z`).getUTCDay() + 6) % 7));
  if (args.from || args.to) {
    const to = args.to || t;
    const from = args.from || null;
    if (from && from > to) return periodOf(ctx, { from: to, to: from }, fallback);
    return { from, to, label: from ? `${dateText(ctx, from)} – ${dateText(ctx, to)}` : say(ctx, `Until ${dateText(ctx, to)}`, `${dateText(ctx, to)} পর্যন্ত`) };
  }
  const span = (days: number, label: string): Period => ({
    from: addDays(t, 1 - days), to: t, label,
    before: { from: addDays(t, 1 - 2 * days), to: addDays(t, -days), label: say(ctx, `the ${days} days before`, `আগের ${days} দিন`) },
  });
  switch (args.period || fallback) {
    case 'today':
      return { from: t, to: t, label: say(ctx, 'Today', 'আজ'), before: { from: addDays(t, -1), to: addDays(t, -1), label: say(ctx, 'yesterday', 'গতকাল') } };
    case 'this_week':
      return { from: monday, to: t, label: say(ctx, 'This week', 'এই সপ্তাহ'), before: { from: addDays(monday, -7), to: addDays(t, -7), label: say(ctx, 'same days last week', 'গত সপ্তাহের একই দিন') } };
    case 'last_week':
      return { from: addDays(monday, -7), to: addDays(monday, -1), label: say(ctx, 'Last week', 'গত সপ্তাহ'), before: { from: addDays(monday, -14), to: addDays(monday, -8), label: say(ctx, 'the week before', 'তার আগের সপ্তাহ') } };
    case 'this_month': {
      const start = addMonths(month, -1);
      const same = addDays(start, Number(t.slice(8, 10)) - 1);
      const end = addDays(month, -1);
      return { from: month, to: t, label: say(ctx, 'This month', 'এই মাস'), before: { from: start, to: same < end ? same : end, label: say(ctx, 'same days last month', 'গত মাসের একই দিন') } };
    }
    case 'last_month':
      return { from: addMonths(month, -1), to: addDays(month, -1), label: say(ctx, 'Last month', 'গত মাস'), before: { from: addMonths(month, -2), to: addDays(addMonths(month, -1), -1), label: say(ctx, 'the month before', 'তার আগের মাস') } };
    case 'last_30_days':
      return span(30, say(ctx, 'Last 30 days', 'গত 30 দিন'));
    case 'last_90_days':
      return span(90, say(ctx, 'Last 90 days', 'গত 90 দিন'));
    case 'this_year':
      return { from: `${t.slice(0, 4)}-01-01`, to: t, label: t.slice(0, 4), before: { from: `${Number(t.slice(0, 4)) - 1}-01-01`, to: addMonths(t, -12), label: say(ctx, 'same days last year', 'গত বছরের একই দিন') } };
    case 'last_year': {
      const y = Number(t.slice(0, 4)) - 1;
      return { from: `${y}-01-01`, to: `${y}-12-31`, label: String(y), before: { from: `${y - 1}-01-01`, to: `${y - 1}-12-31`, label: String(y - 1) } };
    }
    default:
      return { from: null, to: t, label: say(ctx, 'All time', 'শুরু থেকে') };
  }
}

/** Mongo condition for moments inside whole days. */
export const between = (from: string | null, to: string) => ({ ...(from ? { $gte: startOf(from) } : {}), $lt: startOf(addDays(to, 1)) });

/** "+20% from last month" or '' when there is nothing to compare with. */
export function changeText(ctx: Ctx, now: number, before: number | undefined, than: string | undefined): string {
  if (before === undefined || !than) return '';
  if (!before) return now ? say(ctx, `nothing in ${than}`, `${than}: কিছু ছিল না`) : '';
  const pct = Math.round(((now - before) / Math.abs(before)) * 100);
  return say(ctx, `${pct > 0 ? '+' : ''}${pct}% vs ${than}`, `${than} থেকে ${pct > 0 ? '+' : ''}${pct}%`);
}

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Every word has to appear somewhere in the text. */
export const has = (text: string, search: string) => search.toLowerCase().split(/\s+/).filter(Boolean).every((w) => text.toLowerCase().includes(w));
