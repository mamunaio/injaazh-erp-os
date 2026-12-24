import { z } from 'zod';
import { Proposal } from '@/models/Proposal';
import { ProjectRequirement } from '@/models/ProjectRequirement';
import { RoadmapProject } from '@/models/RoadmapProject';
import SeoProject from '@/models/SeoProject';
import { OutreachCampaign } from '@/models/outreach';
import { say } from '../context';
import { FOR_AI, SHOWN, cents, cut, dateText, dayOf, has, readTool } from './tool';

const amountText = (p: any) => `${p.currency || '$'}${Math.round(p.total || 0).toLocaleString('en-US')}`;

export const proposals = readTool({
  name: 'proposals',
  about: 'Client proposals: status (Draft, Sent, Viewed, Accepted, Declined, Expired), amount, client, how often it was opened and until when it is valid.',
  page: '/proposals',
  label: { en: 'Checking the proposals', bn: 'প্রপোজাল দেখছি' },
  input: z.object({ show: z.enum(['open', 'accepted', 'declined', 'all']).optional().describe('open: Sent or Viewed, waiting for an answer'), search: z.string().max(100).optional() }),
  async run(ctx, a) {
    const all: any[] = await Proposal.find({}).sort({ createdAt: -1 }).select('proposalNumber title clientName total currency status validUntil viewCount lastViewedAt').lean();
    const open = (p: any) => p.status === 'Sent' || p.status === 'Viewed';
    const show = a.show || (a.search ? 'all' : 'open');
    let list = all.filter((p) => (show === 'all' ? true : show === 'open' ? open(p) : p.status.toLowerCase() === show));
    if (a.search) list = list.filter((p) => has(`${p.title} ${p.clientName} ${p.proposalNumber}`, a.search!));
    const of = (s: string) => all.filter((p) => p.status === s);
    const accepted = of('Accepted').length;
    const declined = of('Declined').length;
    // Different currencies are never added up.
    const totals = (rows: any[]) => {
      const m = new Map<string, number>();
      rows.forEach((p) => m.set(p.currency || '$', (m.get(p.currency || '$') || 0) + (p.total || 0)));
      return [...m].map(([c, n]) => `${c}${Math.round(n).toLocaleString('en-US')}`).join(' + ') || '$0';
    };
    const waiting = all.filter(open);
    return {
      data: {
        all: all.length, by_status: Object.fromEntries(['Draft', 'Sent', 'Viewed', 'Accepted', 'Declined', 'Expired'].map((s) => [s, of(s).length]).filter(([, n]) => n)),
        waiting_total: totals(waiting), accepted_total: totals(of('Accepted')), win_rate_percent: accepted + declined ? Math.round((accepted / (accepted + declined)) * 100) : 'nothing decided yet', found: list.length,
        proposals: list.slice(0, FOR_AI).map((p) => ({ number: p.proposalNumber, title: cut(p.title), client: p.clientName, amount: amountText(p), status: p.status, opened_times: p.viewCount || 0, valid_until: dayOf(p.validUntil) })),
      },
      blocks: [
        {
          type: 'figures', title: say(ctx, 'Proposals', 'প্রপোজাল'),
          items: [
            { label: say(ctx, 'Waiting for an answer', 'উত্তরের অপেক্ষায়'), value: totals(waiting), note: say(ctx, `${waiting.length} proposals`, `${waiting.length}টা প্রপোজাল`), href: '/proposals' },
            { label: say(ctx, 'Accepted', 'রাজি হয়েছে'), value: String(accepted), note: totals(of('Accepted')), tone: accepted ? 'good' : undefined, href: '/proposals' },
          ],
        },
        ...(list.length
          ? [{
              type: 'table' as const, title: show === 'open' ? say(ctx, 'Waiting', 'অপেক্ষায়') : say(ctx, 'Proposals', 'প্রপোজাল'), total: list.length, href: '/proposals',
              columns: [{ label: say(ctx, 'Proposal', 'প্রপোজাল') }, { label: say(ctx, 'Client', 'ক্লায়েন্ট') }, { label: 'Status' }, { label: say(ctx, 'Valid until', 'মেয়াদ') }, { label: say(ctx, 'Amount', 'পরিমাণ'), right: true }],
              rows: list.slice(0, SHOWN).map((p) => ({ cells: [cut(p.title, 60), p.clientName, p.status, dateText(ctx, dayOf(p.validUntil)), amountText(p)], tone: open(p) && dayOf(p.validUntil) < ctx.today ? ('bad' as const) : undefined })),
            }]
          : []),
      ],
      next: [say(ctx, 'Write a follow-up email for a proposal', 'প্রপোজালের জন্য একটা follow-up ইমেইল লেখো')],
    };
  },
});

export const requirements = readTool({
  name: 'requirements',
  about: 'Requirements documents for client projects: status (Draft, Sent, In Review, Approved, Changes Requested), version and client.',
  page: '/requirements',
  label: { en: 'Checking the requirements documents', bn: 'Requirements ডকুমেন্ট দেখছি' },
  input: z.object({ search: z.string().max(100).optional() }),
  async run(ctx, a) {
    const all: any[] = await ProjectRequirement.find({}).sort({ updatedAt: -1 }).select('docNumber title version status clientName modules updatedAt clientSignoff.feedbackNotes').lean();
    const list = a.search ? all.filter((r) => has(`${r.title} ${r.clientName} ${r.docNumber}`, a.search!)) : all;
    const n = (s: string) => all.filter((r) => r.status === s).length;
    return {
      data: {
        all: all.length, by_status: Object.fromEntries(['Draft', 'Sent', 'In Review', 'Approved', 'Changes Requested'].map((s) => [s, n(s)]).filter(([, c]) => c)),
        documents: list.slice(0, FOR_AI).map((r) => ({ number: r.docNumber, title: cut(r.title), client: r.clientName, version: r.version, status: r.status, modules: (r.modules || []).length, client_feedback: cut(r.clientSignoff?.feedbackNotes, 200) || undefined, last_change: dayOf(r.updatedAt) })),
      },
      blocks: list.length
        ? [{
            type: 'table', title: say(ctx, 'Requirements documents', 'Requirements ডকুমেন্ট'), total: list.length, href: '/requirements',
            columns: [{ label: say(ctx, 'Document', 'ডকুমেন্ট') }, { label: say(ctx, 'Client', 'ক্লায়েন্ট') }, { label: 'Status' }, { label: say(ctx, 'Changed', 'বদলেছে') }],
            rows: list.slice(0, SHOWN).map((r) => ({ cells: [cut(r.title, 60), r.clientName, r.status, dateText(ctx, dayOf(r.updatedAt))], tone: r.status === 'Changes Requested' ? ('warn' as const) : r.status === 'Approved' ? ('good' as const) : undefined })),
          }]
        : [],
    };
  },
});

export const roadmap = readTool({
  name: 'roadmap',
  about: "Injaazh's own product roadmap: products per category with status and how many of their steps are done.",
  page: '/roadmap',
  label: { en: 'Reading the roadmap', bn: 'রোডম্যাপ দেখছি' },
  input: z.object({ search: z.string().max(100).optional() }),
  async run(ctx, a) {
    const all: any[] = await RoadmapProject.find({}).sort({ orderIndex: 1 }).lean();
    const list = a.search ? all.filter((r) => has(`${r.title} ${r.category}`, a.search!)) : all;
    const done = (r: any) => (r.logs || []).filter((l: any) => l.completed).length;
    return {
      data: {
        all: all.length, by_status: Object.fromEntries(['Planning', 'In Progress', 'On Hold', 'Completed'].map((s) => [s, all.filter((r) => r.status === s).length]).filter(([, n]) => n)),
        products: list.slice(0, 40).map((r) => ({ title: cut(r.title), category: r.category, status: r.status, steps_done: done(r), steps: (r.logs || []).length, next_step: cut((r.logs || []).find((l: any) => !l.completed)?.text, 120) || undefined })),
      },
      blocks: list.length
        ? [{
            type: 'table', title: say(ctx, 'Roadmap', 'রোডম্যাপ'), total: list.length, href: '/roadmap',
            columns: [{ label: say(ctx, 'Product', 'প্রোডাক্ট') }, { label: say(ctx, 'Category', 'ধরন') }, { label: 'Status' }, { label: say(ctx, 'Steps done', 'ধাপ শেষ'), right: true }],
            rows: [...list].sort((x, y) => Number(y.status === 'In Progress') - Number(x.status === 'In Progress')).slice(0, SHOWN).map((r) => ({ cells: [cut(r.title, 60), r.category, r.status, `${done(r)}/${(r.logs || []).length}`] })),
          }]
        : [],
    };
  },
});

export const seo = readTool({
  name: 'seo_projects',
  about: 'SEO work for clients: open tasks, tasks that wait for the client to approve, keywords and reports per project.',
  page: '/seo',
  label: { en: 'Looking at the SEO work', bn: 'SEO-র কাজ দেখছি' },
  input: z.object({ client: z.string().max(100).optional() }),
  async run(ctx, a) {
    const all: any[] = await SeoProject.find({}).select('clientName slug tasks.status tasks.task tasks.priority tasks.nextStep keywords._id reports._id baseline.gsc').lean();
    const list = a.client ? all.filter((p) => has(p.clientName, a.client!)) : all;
    const count = (p: any, s: string) => (p.tasks || []).filter((t: any) => t.status === s).length;
    return {
      data: {
        projects: list.slice(0, 15).map((p) => ({
          client: p.clientName, tasks: (p.tasks || []).length, verified: count(p, 'Verified'), in_progress: count(p, 'In Progress'), pending: count(p, 'Pending'), waiting_for_client_approval: count(p, 'Needs Approval'),
          keywords: (p.keywords || []).length, reports: (p.reports || []).length, search_clicks: p.baseline?.gsc?.organicClicks || undefined, search_period: p.baseline?.gsc?.organicClicks ? p.baseline.gsc.period : undefined,
          open_tasks: (p.tasks || []).filter((t: any) => t.status !== 'Verified').sort((x: any, y: any) => Number(y.priority === 'High') - Number(x.priority === 'High')).slice(0, 6).map((t: any) => ({ task: cut(t.task, 120), status: t.status, priority: t.priority, next: cut(t.nextStep, 100) || undefined })),
        })),
      },
      blocks: list.length
        ? [{
            type: 'table', title: 'SEO', total: list.length, href: '/seo',
            columns: [{ label: say(ctx, 'Client', 'ক্লায়েন্ট') }, { label: say(ctx, 'Done', 'শেষ'), right: true }, { label: say(ctx, 'Open', 'বাকি'), right: true }, { label: say(ctx, 'Client to approve', 'ক্লায়েন্টের অনুমতি'), right: true }],
            rows: list.slice(0, SHOWN).map((p) => ({ cells: [p.clientName, String(count(p, 'Verified')), String((p.tasks || []).length - count(p, 'Verified')), String(count(p, 'Needs Approval'))], tone: count(p, 'Needs Approval') ? ('warn' as const) : undefined })),
          }]
        : [],
    };
  },
});

export const outreach = readTool({
  name: 'email_campaigns',
  about: 'Email campaigns of the Outreach hub: how many emails were sent, opened, clicked, answered and bounced, in all and per campaign.',
  page: '/outreach',
  label: { en: 'Checking the email campaigns', bn: 'ইমেইল campaign দেখছি' },
  input: z.object({}),
  async run(ctx) {
    const all: any[] = await OutreachCampaign.find({}).sort({ createdAt: -1 }).select('name status stats isQuickSend').lean();
    const sum = (k: string) => all.reduce((n, c) => n + (c.stats?.[k] || 0), 0);
    const sent = sum('sent');
    const rate = (n: number, of: number) => (of ? cents((n / of) * 100) : 0);
    const list = all.filter((c) => !c.isQuickSend);
    return {
      data: {
        sent, opened: sum('opened'), clicked: sum('clicked'), replied: sum('replied'), bounced: sum('bounced'), unsubscribed: sum('unsubscribed'), reply_rate_percent: rate(sum('replied'), sent), bounce_rate_percent: rate(sum('bounced'), sent),
        campaigns: list.slice(0, 15).map((c) => ({ name: cut(c.name), status: c.status, people: c.stats?.total || 0, sent: c.stats?.sent || 0, opened: c.stats?.opened || 0, replied: c.stats?.replied || 0, bounced: c.stats?.bounced || 0 })),
      },
      blocks: [
        {
          type: 'figures', title: 'Outreach',
          items: [
            { label: say(ctx, 'Emails sent', 'ইমেইল গেছে'), value: String(sent), href: '/outreach' },
            { label: say(ctx, 'Answered', 'উত্তর এসেছে'), value: String(sum('replied')), note: `${rate(sum('replied'), sent)}%`, tone: sum('replied') ? 'good' : undefined },
            { label: say(ctx, 'Bounced', 'পৌঁছায়নি'), value: String(sum('bounced')), note: `${rate(sum('bounced'), sent)}%`, tone: rate(sum('bounced'), sent) > 2 ? 'bad' : undefined },
          ],
        },
        ...(list.length
          ? [{
              type: 'table' as const, title: 'Campaigns', total: list.length, href: '/outreach',
              columns: [{ label: 'Campaign' }, { label: 'Status' }, { label: say(ctx, 'Sent', 'গেছে'), right: true }, { label: say(ctx, 'Answered', 'উত্তর'), right: true }],
              rows: list.slice(0, SHOWN).map((c) => ({ cells: [cut(c.name, 60), c.status, String(c.stats?.sent || 0), String(c.stats?.replied || 0)] })),
            }]
          : []),
      ],
      next: [say(ctx, 'Write a better first email', 'প্রথম ইমেইলটা আরো ভালো করে লেখো')],
    };
  },
});

