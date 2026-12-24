import { z } from 'zod';
import { Project } from '@/models/Project';
import { Invoice } from '@/models/Invoice';
import { Proposal } from '@/models/Proposal';
import { getLeadGenFullState } from '@/lib/leadGenStore';
import { addDays, buildActionItems } from '@/lib/leadGen/dashboardMetrics';
import { messageQueue } from '@/lib/leadGen/steps';
import { getTimer } from '@/lib/workTimer/server';
import { isPaused } from '@/lib/workTimer/time';
import { mayOpen, say } from '../context';
import type { Block, FiguresBlock } from '../types';
import { cents, cut, dayOf, dueText, has, readTool, usd } from './tool';
import { leadsBlock } from './leads';
import { clients, marketplaceRows, ownTasks, tasksBlock } from './work';

export const today = readTool({
  name: 'today',
  about:
    'Everything that waits for the person today, in one go: own tasks, lead follow-ups and LinkedIn messages, deadlines of the next 7 days, overdue invoices, proposals about to run out, and the timer. ' +
    'Use it for "what should I do today", "what is urgent", or a general overview of the work. For an overview of the business, ask for money and lead_report too.',
  page: '/dashboard',
  label: { en: 'Seeing what today needs', bn: 'আজ কী কী আছে দেখছি' },
  input: z.object({}),
  async run(ctx) {
    const sees = (page: string) => mayOpen(ctx, page);
    const week = addDays(ctx.today, 7);
    const [tasks, state, projects, jobs, invoices, proposals, timer] = await Promise.all([
      sees('/tasks') ? ownTasks(ctx, { completed: false }) : [],
      sees('/lead-gen/dashboard') ? getLeadGenFullState() : null,
      sees('/projects') ? (Project.find({ status: { $in: ['Planning', 'In Progress', 'In Review'] } }).select('title deadline status marketplaceProjectId').lean() as Promise<any[]>) : [],
      sees('/marketplace') ? marketplaceRows(ctx) : [],
      sees('/finance') ? (Invoice.find({ status: { $in: ['Sent', 'Overdue'] } }).select('invoiceNumber clientName total dueDate status').lean() as Promise<any[]>) : [],
      sees('/proposals') ? (Proposal.find({ status: { $in: ['Sent', 'Viewed'] } }).select('title clientName validUntil').lean() as Promise<any[]>) : [],
      getTimer(ctx.userId),
    ]);

    const dueTasks = tasks.filter((t) => !t.due || t.due <= ctx.today);
    const write = state ? messageQueue(state.prospects, ctx.today) : [];
    const items = state ? buildActionItems(state, ctx.today) : [];
    const followIds = new Set(items.filter((i) => i.kind === 'followup').flatMap((i) => i.refIds || [i.refId]));
    const follow = state ? state.prospects.filter((p) => followIds.has(p.id)) : [];
    const other = items.filter((i) => i.kind !== 'followup');
    // A job that was copied to the Projects board stands there once already.
    const copied = new Set(projects.map((p) => p.marketplaceProjectId?.toString()).filter(Boolean));
    const deadlines = [
      ...projects.map((p) => ({ title: p.title, due: dayOf(p.deadline), href: '/projects' })),
      ...jobs.filter((j) => j.status !== 'Completed' && !copied.has(j.id)).map((j) => ({ title: j.title, due: j.due, href: '/marketplace' })),
    ].filter((d) => d.due && d.due <= week).sort((a, b) => a.due.localeCompare(b.due));
    const late = invoices.filter((i) => i.status === 'Overdue' || dayOf(i.dueDate) < ctx.today);
    const ending = proposals.map((p) => ({ ...p, until: dayOf(p.validUntil) })).filter((p) => p.until && p.until >= ctx.today && p.until <= week);

    const figures: FiguresBlock['items'] = [];
    if (sees('/tasks')) figures.push({ label: say(ctx, 'Tasks', 'টাস্ক'), value: String(dueTasks.length), note: say(ctx, `${tasks.length} open in all`, `মোট ${tasks.length}টা বাকি`), href: '/tasks' });
    if (state) figures.push({ label: say(ctx, 'Leads to contact', 'যোগাযোগ করতে হবে'), value: String(write.length + follow.length), note: write.length ? say(ctx, `${write.length} to write on LinkedIn`, `${write.length} জনকে LinkedIn-এ`) : undefined, href: '/lead-gen/dashboard' });
    if (sees('/projects') || sees('/marketplace')) figures.push({ label: say(ctx, 'Deadlines in 7 days', '7 দিনের ডেডলাইন'), value: String(deadlines.length), tone: deadlines.some((d) => d.due < ctx.today) ? 'bad' : undefined, href: sees('/projects') ? '/projects' : '/marketplace' });
    if (sees('/finance')) figures.push({ label: say(ctx, 'Overdue invoices', 'বাকি ইনভয়েস'), value: String(late.length), note: late.length ? usd(late.reduce((n, i) => n + i.total, 0)) : undefined, tone: late.length ? 'bad' : undefined, href: '/finance/invoices' });

    const blocks: Block[] = figures.length ? [{ type: 'figures', title: say(ctx, 'Today', 'আজ'), items: figures }] : [];
    if (dueTasks.length) blocks.push(tasksBlock(ctx, say(ctx, 'Your tasks', 'আপনার টাস্ক'), dueTasks));
    if (write.length) blocks.push(leadsBlock(ctx, say(ctx, 'Write to them on LinkedIn', 'LinkedIn-এ এদের লিখুন'), write));
    if (follow.length) blocks.push(leadsBlock(ctx, say(ctx, 'Follow-ups due', 'যাদের follow-up বাকি'), follow));
    const rows = [
      ...deadlines.map((d) => ({ cells: [cut(d.title, 60), say(ctx, 'Deadline', 'ডেডলাইন'), dueText(ctx, d.due).text], href: d.href, tone: d.due < ctx.today ? ('bad' as const) : undefined })),
      ...late.map((i) => ({ cells: [`${i.clientName}, ${usd(i.total)}`, say(ctx, 'Invoice not paid', 'ইনভয়েসের টাকা আসেনি'), dueText(ctx, dayOf(i.dueDate)).text], href: '/finance/invoices', tone: 'bad' as const })),
      ...ending.map((p) => ({ cells: [cut(p.title, 60), say(ctx, 'Proposal runs out', 'প্রপোজালের মেয়াদ শেষ'), dueText(ctx, p.until).text], href: '/proposals', tone: undefined })),
      ...other.map((i) => ({ cells: [cut(i.title, 60), 'Lead Gen', i.due ? dueText(ctx, i.due).text : ''], href: '/lead-gen/dashboard', tone: i.severity === 'overdue' ? ('bad' as const) : undefined })),
    ];
    if (rows.length) blocks.push({ type: 'table', title: say(ctx, 'Coming up', 'সামনে যা আছে'), total: rows.length, columns: [{ label: say(ctx, 'What', 'কী') }, { label: say(ctx, 'Kind', 'ধরন') }, { label: say(ctx, 'When', 'কবে') }], rows: rows.slice(0, 8) });

    return {
      data: {
        date: ctx.today,
        tasks_for_today: dueTasks.slice(0, 15).map((t) => ({ id: t.id, title: cut(t.title), priority: t.priority, due: t.due })),
        tasks_later: tasks.length - dueTasks.length,
        ...(state
          ? {
              linkedin_people_to_write_to: write.slice(0, 15).map((p) => ({ id: p.id, name: p.contactName || p.company, status: p.status })),
              follow_ups_due: { count: follow.length, first: follow.slice(0, 15).map((p) => ({ id: p.id, name: p.contactName || p.company, status: p.status, due: p.nextFollowUp })) },
              other_lead_gen_work: other.slice(0, 10).map((i) => ({ what: cut(i.title, 100), kind: i.kind, due: i.due })),
            }
          : {}),
        deadlines_within_7_days: deadlines.slice(0, 12).map((d) => ({ title: cut(d.title), due: d.due })),
        ...(sees('/finance') ? { overdue_invoices: late.slice(0, 10).map((i) => ({ client: i.clientName, total_usd: cents(i.total), due: dayOf(i.dueDate) })) } : {}),
        ...(sees('/proposals') ? { proposals_running_out: ending.slice(0, 10).map((p) => ({ title: cut(p.title), client: p.clientName, valid_until: p.until })) } : {}),
        timer: timer ? `${isPaused(timer) ? 'paused' : 'running'}: ${cut(timer.task, 100)}` : 'not running',
      },
      blocks,
      next: [
        ...(dueTasks.length ? [say(ctx, 'Which one first?', 'আগে কোনটা?')] : [say(ctx, 'Add a task', 'একটা টাস্ক যোগ করো')]),
        ...(follow.length ? [say(ctx, 'Move the late follow-ups to tomorrow', 'দেরি হওয়া follow-up কালকে নিয়ে যাও')] : []),
        ...(timer ? [] : [say(ctx, 'Start the timer', 'টাইমার চালু করো')]),
      ],
    };
  },
});

export const searchAll = readTool({
  name: 'search',
  about: 'Finds a person, company, project, proposal or task by name everywhere the person may look. Use it when a name comes up and it is not clear what it belongs to.',
  page: '/dashboard',
  label: { en: 'Searching the ERP', bn: 'ERP-তে খুঁজছি' },
  input: z.object({ words: z.string().min(2).max(100) }),
  async run(ctx, { words }) {
    const sees = (page: string) => mayOpen(ctx, page);
    const [state, projects, jobs, people, proposals, tasks] = await Promise.all([
      sees('/lead-gen/dashboard') ? getLeadGenFullState() : null,
      sees('/projects') ? (Project.find({}).select('title status clientName').lean() as Promise<any[]>) : [],
      sees('/marketplace') ? marketplaceRows(ctx) : [],
      sees('/marketplace/clients') ? clients.run(ctx, { search: words }).then((r) => (r.data as any).clients as any[]) : [],
      sees('/proposals') ? (Proposal.find({}).select('title status clientName').lean() as Promise<any[]>) : [],
      sees('/tasks') ? ownTasks(ctx) : [],
    ]);
    const found: { kind: string; label: string; name: string; note: string; id?: string; href: string }[] = [
      ...(state?.prospects.filter((p) => has(`${p.company} ${p.contactName || ''}`, words)).map((p) => ({ kind: 'lead', label: say(ctx, 'Lead', 'লিড'), name: p.contactName ? `${p.contactName}, ${p.company}` : p.company, note: p.status, id: p.id, href: `/lead-gen/prospects?lead=${encodeURIComponent(p.id)}` })) || []),
      ...projects.filter((p) => has(`${p.title} ${p.clientName || ''}`, words)).map((p) => ({ kind: 'project', label: say(ctx, 'Project', 'প্রজেক্ট'), name: p.title, note: p.status, id: p._id.toString(), href: '/projects' })),
      ...jobs.filter((p) => has(`${p.title} ${p.clientDetails?.clientName || ''}`, words)).map((p) => ({ kind: 'marketplace job', label: 'Marketplace', name: p.title, note: p.status, href: '/marketplace' })),
      ...people.map((c) => ({ kind: 'client', label: say(ctx, 'Client', 'ক্লায়েন্ট'), name: c.name, note: c.platform, href: '/marketplace/clients' })),
      ...proposals.filter((p) => has(`${p.title} ${p.clientName}`, words)).map((p) => ({ kind: 'proposal', label: say(ctx, 'Proposal', 'প্রপোজাল'), name: p.title, note: p.status, href: '/proposals' })),
      ...tasks.filter((t) => has(t.title, words)).map((t) => ({ kind: 'task', label: say(ctx, 'Task', 'টাস্ক'), name: t.title, note: t.completed ? say(ctx, 'done', 'শেষ') : t.priority, id: t.id, href: '/tasks' })),
    ];
    return {
      data: { found: found.length, results: found.slice(0, 25).map(({ kind, name, note, id }) => ({ kind, name: cut(name), status: note, id })) },
      blocks: found.length
        ? [{
            type: 'table', title: `“${cut(words, 40)}”`, total: found.length,
            columns: [{ label: say(ctx, 'Name', 'নাম') }, { label: say(ctx, 'Kind', 'ধরন') }, { label: 'Status' }],
            rows: found.slice(0, 10).map((f) => ({ cells: [cut(f.name, 70), f.label, f.note], href: f.href })),
          }]
        : [],
    };
  },
});
