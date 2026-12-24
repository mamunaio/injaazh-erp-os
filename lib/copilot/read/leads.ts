import { z } from 'zod';
import { getLeadGenFullState } from '@/lib/leadGenStore';
import { LINKEDIN_STATUSES, EMAIL_STATUSES, isLinkedIn, linkedInHref, prospectTitle } from '@/lib/leadGen/channels';
import { addDays, currentMrr, earliestRecordDate, inRange, outreachTotals } from '@/lib/leadGen/dashboardMetrics';
import { focusGroup, sortByFollowUp } from '@/lib/leadGen/focusQueue';
import { autoDailyLogs, linkedInFunnel, messageQueue, needsMessage } from '@/lib/leadGen/steps';
import type { Prospect, ProspectStatus } from '@/types/leadGen';
import { mayWrite, say, type Ctx } from '../context';
import type { Block, LeadsBlock, QuickAction } from '../types';
import { FOR_AI, SHOWN, cut, dueText, has, periodFields, periodOf, readTool } from './tool';

const PAGE = '/lead-gen/dashboard';
const LIST = '/lead-gen/prospects';
export const ALL_STATUSES = [...new Set([...EMAIL_STATUSES, ...LINKEDIN_STATUSES])] as [ProspectStatus, ...ProspectStatus[]];
const CLOSED: ProspectStatus[] = ['Won', 'Lost', 'Suppressed'];

/** The step that most often comes next for a lead, as one button. */
function nextStep(ctx: Ctx, p: Prospect): QuickAction | undefined {
  if (!mayWrite(ctx) || CLOSED.includes(p.status)) return undefined;
  if (p.status === 'Invite sent') return { label: say(ctx, 'They accepted', 'Accept করেছে'), kind: 'change_leads', args: { ids: [p.id], status: 'Connected' } };
  return { label: say(ctx, 'I wrote to them', 'লিখেছি'), kind: 'change_leads', args: { ids: [p.id], contacted: true } };
}

export function leadsBlock(ctx: Ctx, title: string, leads: Prospect[]): LeadsBlock {
  return {
    type: 'leads',
    title,
    total: leads.length,
    href: LIST,
    items: leads.slice(0, SHOWN).map((p) => {
      const due = dueText(ctx, p.nextFollowUp);
      return {
        id: p.id,
        name: prospectTitle(p),
        sub: [p.contactTitle, isLinkedIn(p) && p.contactName ? p.company : p.contactName, p.city].filter(Boolean).join(' · '),
        status: p.status,
        due: due.text,
        late: due.late,
        profile: linkedInHref(p.linkedinUrl) || undefined,
        next: nextStep(ctx, p),
      };
    }),
  };
}

/** Never the email address, the phone number or the LinkedIn page: the AI has no use for them. */
const forAi = (p: Prospect) => ({
  id: p.id,
  name: prospectTitle(p),
  ...(isLinkedIn(p) ? { company: p.company, title: p.contactTitle } : { contact: p.contactName || undefined }),
  city: p.city,
  channel: isLinkedIn(p) ? 'linkedin' : 'email',
  status: p.status,
  reply: p.replyTag === 'None' ? undefined : p.replyTag,
  nextFollowUp: p.nextFollowUp || undefined,
  lastContact: p.lastContact || undefined,
});

const DUE = ['overdue', 'today', 'due', 'next_7_days', 'no_date'] as const;

export const findLeads = readTool({
  name: 'find_leads',
  about:
    'Lists leads (prospects) from Lead Gen, email and LinkedIn. Use it for questions about who to contact, follow-ups that are due, or leads by status, city or name. ' +
    'due="due" means overdue or today. write_today=true gives the LinkedIn people who need a message now. The ids it returns are needed to change a lead.',
  page: PAGE,
  label: { en: 'Looking through the leads', bn: 'লিডগুলো দেখছি' },
  input: z.object({
    search: z.string().max(100).optional().describe('Part of a name, company, city or title'),
    status: z.array(z.enum(ALL_STATUSES)).max(14).optional(),
    channel: z.enum(['email', 'linkedin']).optional(),
    due: z.enum(DUE).optional(),
    write_today: z.boolean().optional(),
    open_only: z.boolean().optional().describe('Leaves out Won, Lost and Suppressed'),
  }),
  async run(ctx, a) {
    const { prospects } = await getLeadGenFullState();
    let list = a.write_today ? messageQueue(prospects, ctx.today) : prospects;
    if (a.search) list = list.filter((p) => has([p.company, p.contactName, p.contactTitle, p.city, p.state].join(' '), a.search!));
    if (a.status?.length) list = list.filter((p) => a.status!.includes(p.status));
    if (a.channel) list = list.filter((p) => isLinkedIn(p) === (a.channel === 'linkedin'));
    if (a.open_only) list = list.filter((p) => !CLOSED.includes(p.status));
    if (a.due) {
      const week = addDays(ctx.today, 7);
      list = list.filter((p) => {
        const g = focusGroup(p, ctx.today);
        if (a.due === 'overdue') return g === 'late';
        if (a.due === 'today') return g === 'today';
        if (a.due === 'due') return g === 'late' || g === 'today';
        if (a.due === 'no_date') return g === 'unscheduled';
        return ['late', 'today', 'tomorrow', 'later'].includes(g) && p.nextFollowUp!.slice(0, 10) <= week;
      });
    }
    if (!a.write_today) list = sortByFollowUp(list, ctx.today);
    const title =
      a.write_today ? say(ctx, 'Write to them today', 'আজ এদের লিখতে হবে')
      : a.due === 'due' || a.due === 'overdue' || a.due === 'today' ? say(ctx, 'Follow-ups due', 'যাদের follow-up বাকি')
      : a.due === 'no_date' ? say(ctx, 'Leads without a date', 'যেসব লিডের তারিখ নেই')
      : a.search ? say(ctx, `Leads matching “${cut(a.search, 40)}”`, `“${cut(a.search, 40)}” লিড`)
      : say(ctx, 'Leads', 'লিড');
    return {
      data: { found: list.length, all_leads: prospects.length, leads: list.slice(0, FOR_AI).map(forAi), shown_to_you: Math.min(list.length, FOR_AI) },
      blocks: list.length ? [leadsBlock(ctx, title, list)] : [],
      next: list.length
        ? [say(ctx, 'Move the late ones to tomorrow', 'দেরি হওয়াগুলো কালকে নিয়ে যাও'), say(ctx, 'How is Lead Gen doing this month?', 'এই মাসে Lead Gen কেমন চলছে?')]
        : [say(ctx, 'Show all open leads', 'সব খোলা লিড দেখাও')],
    };
  },
});

export const leadDetails = readTool({
  name: 'lead_details',
  about:
    'Everything about one lead that helps to write to them: what they do, what we noticed about their business, notes, and the messages prepared for them. ' +
    'Use it before writing a message or an email to a lead. Needs the id from find_leads.',
  page: PAGE,
  label: { en: 'Reading about the lead', bn: 'লিডের তথ্য পড়ছি' },
  input: z.object({ id: z.string().max(60) }),
  async run(ctx, { id }) {
    const { prospects } = await getLeadGenFullState();
    const p = prospects.find((x) => x.id === id);
    if (!p) return { data: { error: 'No lead has this id. Look it up with find_leads first.' }, blocks: [] };
    return {
      data: {
        ...forAi(p),
        state: p.state,
        website: cut(p.website, 120),
        maps_rank: p.mapsRank || undefined,
        reviews: p.reviewCount || undefined,
        rating: p.rating || undefined,
        noticed: cut(p.gap, 600),
        notes: cut(p.notes, 1200),
        invited_on: p.invitedOn || undefined,
        note_with_invitation: cut(p.connectionNote, 600),
        prepared_message: cut(p.followUpMessage, 1200),
        steps_reached: p.steps,
      },
      blocks: [leadsBlock(ctx, say(ctx, 'Lead', 'লিড'), [p])],
      next: [say(ctx, 'Write a short follow-up message', 'একটা ছোট follow-up মেসেজ লেখো')],
    };
  },
});

export const leadReport = readTool({
  name: 'lead_report',
  about:
    'Numbers of Lead Gen: leads per status, the LinkedIn funnel (invited, accepted, messaged, replied, call), emails sent with reply and bounce rate, clients and monthly retainers. ' +
    'Use it for "how are the leads or the outreach doing". The LinkedIn funnel follows the people invited in the period.',
  page: PAGE,
  label: { en: 'Counting the leads', bn: 'লিডের হিসাব করছি' },
  input: z.object(periodFields),
  async run(ctx, a) {
    const state = await getLeadGenFullState();
    const { prospects, clients } = state;
    const period = periodOf(ctx, a, 'last_30_days');
    const logs = [...state.dailyLogs, ...autoDailyLogs(prospects)];
    const start = period.from ?? earliestRecordDate({ ...state, dailyLogs: logs });
    const range = { start: period.from === null ? null : start, end: period.to, days: 0, label: period.label };
    const funnel = linkedInFunnel(prospects, range);
    const email = outreachTotals(logs, { ...range, start });
    const open = prospects.filter((p) => !CLOSED.includes(p.status));
    const due = prospects.filter((p) => ['late', 'today'].includes(focusGroup(p, ctx.today)));
    const toWrite = prospects.filter((p) => needsMessage(p, ctx.today));
    const won = clients.filter((c) => c.status !== 'Example' && inRange(c.startDate, range));
    const byStatus = ALL_STATUSES.map((s) => ({ status: s, leads: prospects.filter((p) => p.status === s).length })).filter((x) => x.leads);
    const mrr = currentMrr(clients);

    const blocks: Block[] = [
      {
        type: 'figures',
        title: `Lead Gen, ${period.label}`,
        items: [
          { label: say(ctx, 'Open leads', 'খোলা লিড'), value: String(open.length), note: say(ctx, `${prospects.length} in all`, `মোট ${prospects.length}`), href: LIST },
          { label: say(ctx, 'Follow-up due', 'Follow-up বাকি'), value: String(due.length), tone: due.length ? 'warn' : undefined, href: LIST },
          { label: say(ctx, 'Emails sent', 'ইমেইল গেছে'), value: String(email.sent), note: email.sent ? say(ctx, `${email.replyRate.toFixed(1)}% replied`, `${email.replyRate.toFixed(1)}% উত্তর`) : undefined },
          { label: say(ctx, 'Monthly retainers', 'মাসিক রিটেইনার'), value: `$${mrr.toLocaleString('en-US')}`, note: say(ctx, `${won.length} new clients`, `${won.length} নতুন ক্লায়েন্ট`), href: '/lead-gen/clients' },
        ],
      },
    ];
    if (funnel.invited) {
      const steps: [string, string, number][] = [
        ['Invited', 'Invite গেছে', funnel.invited], ['Accepted', 'Accept করেছে', funnel.accepted], ['Messaged', 'মেসেজ গেছে', funnel.messaged],
        ['Replied', 'উত্তর দিয়েছে', funnel.replied], ['Call', 'কল', funnel.called],
      ];
      blocks.push({
        type: 'chart', kind: 'ranks', unit: 'count', title: say(ctx, 'LinkedIn, step by step', 'LinkedIn, ধাপে ধাপে'), series: [say(ctx, 'People', 'মানুষ')],
        points: steps.map(([en, bn, n]) => ({ label: say(ctx, en, bn), values: [n] })), href: PAGE,
      });
    }
    if (byStatus.length) {
      blocks.push({
        type: 'chart', kind: 'ranks', unit: 'count', title: say(ctx, 'Leads by status', 'কোন ধাপে কত লিড'), series: [say(ctx, 'Leads', 'লিড')],
        points: byStatus.map((x) => ({ label: x.status, values: [x.leads] })), href: LIST,
      });
    }
    return {
      data: {
        period: { from: period.from, to: period.to },
        leads: { all: prospects.length, open: open.length, by_status: Object.fromEntries(byStatus.map((x) => [x.status, x.leads])) },
        follow_ups_due: due.length,
        linkedin_people_to_write_to_today: toWrite.length,
        linkedin_people_invited_in_period: funnel,
        email: { sent: email.sent, replies: email.replies, positive_replies: email.positive, bounced: email.bounced, reply_rate_percent: +email.replyRate.toFixed(1), bounce_rate_percent: +email.bounceRate.toFixed(1), calls_booked: email.calls },
        clients_won_in_period: won.length,
        monthly_retainers_usd: mrr,
      },
      blocks,
      next: [say(ctx, 'Who should I follow up with today?', 'আজ কাকে কাকে follow-up করব?'), say(ctx, 'Which leads have no date?', 'কোন লিডের তারিখ নেই?')],
    };
  },
});
