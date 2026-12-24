import mongoose from 'mongoose';
import { z } from 'zod';
import DailyTask from '@/models/DailyTask';
import { Project } from '@/models/Project';
import MarketplaceProject from '@/models/MarketplaceProject';
import MarketplaceClient from '@/models/MarketplaceClient';
import TimeLog from '@/models/TimeLog';
import { hideDirectProject } from '@/lib/marketplaceVisibility';
import { addDays } from '@/lib/leadGen/dashboardMetrics';
import { getTimer, teamTime } from '@/lib/workTimer/server';
import { countedSeconds, isPaused, weekDays } from '@/lib/workTimer/time';
import { mayWrite, say, type Ctx } from '../context';
import type { Block, TasksBlock } from '../types';
import { FOR_AI, SHOWN, cents, cut, dateText, dayOf, dueText, has, hours, isoDay, periodFields, periodOf, readTool, usd } from './tool';

// ─── Tasks ────────────────────────────────────────────────────────────────────

const RANK: Record<string, number> = { High: 0, Medium: 1, Low: 2 };

export async function ownTasks(ctx: Ctx, filter: Record<string, unknown> = {}): Promise<any[]> {
  const rows: any[] = await DailyTask.find({ userId: new mongoose.Types.ObjectId(ctx.userId), ...filter }).lean();
  return rows
    .map((t) => ({ ...t, id: t._id.toString(), due: dayOf(t.dueDate) }))
    .sort((a, b) => Number(a.completed) - Number(b.completed) || (RANK[a.priority] ?? 1) - (RANK[b.priority] ?? 1) || a.due.localeCompare(b.due));
}

export function tasksBlock(ctx: Ctx, title: string, tasks: any[]): TasksBlock {
  return {
    type: 'tasks', title, total: tasks.length, href: '/tasks', canTick: mayWrite(ctx),
    items: tasks.slice(0, 10).map((t) => {
      const due = dueText(ctx, t.due);
      return { id: t.id, title: t.title, note: [t.category !== 'General' && t.category, !t.completed && due.text].filter(Boolean).join(' · '), high: t.priority === 'High', late: !t.completed && due.late, done: !!t.completed };
    }),
  };
}

export const tasks = readTool({
  name: 'my_tasks',
  about: "The person's own to-do list from Tasks & work log: open or finished tasks with priority, category and due date. The ids are needed to change a task.",
  page: '/tasks',
  label: { en: 'Reading your tasks', bn: 'আপনার টাস্ক দেখছি' },
  input: z.object({
    show: z.enum(['open', 'late', 'done_today', 'done_this_week', 'all']).optional(),
    search: z.string().max(100).optional(),
  }),
  async run(ctx, a) {
    const all = await ownTasks(ctx);
    const doneDay = (t: any) => (t.completed ? dayOf(t.completedAt) : '');
    const show = a.show || 'open';
    let list = all.filter((t) =>
      show === 'open' ? !t.completed
      : show === 'late' ? !t.completed && t.due && t.due < ctx.today
      : show === 'done_today' ? doneDay(t) === ctx.today
      : show === 'done_this_week' ? doneDay(t) > addDays(ctx.today, -7)
      : true
    );
    if (a.search) list = list.filter((t) => has(`${t.title} ${t.description || ''}`, a.search!));
    const open = all.filter((t) => !t.completed);
    const title = show === 'done_today' ? say(ctx, 'Done today', 'আজ শেষ') : show === 'done_this_week' ? say(ctx, 'Done this week', 'এই সপ্তাহে শেষ') : show === 'late' ? say(ctx, 'Late tasks', 'দেরি হওয়া টাস্ক') : say(ctx, 'Your tasks', 'আপনার টাস্ক');
    return {
      data: {
        open: open.length, late: open.filter((t) => t.due && t.due < ctx.today).length, done_today: all.filter((t) => doneDay(t) === ctx.today).length, found: list.length,
        tasks: list.slice(0, FOR_AI).map((t) => ({ id: t.id, title: cut(t.title), note: cut(t.description, 120) || undefined, priority: t.priority, category: t.category, due: t.due, done: t.completed })),
      },
      blocks: list.length ? [tasksBlock(ctx, title, list)] : [],
      next: [say(ctx, 'What should I do first?', 'আগে কোনটা করব?'), say(ctx, 'What did I finish this week?', 'এই সপ্তাহে কী কী শেষ করেছি?')],
    };
  },
});

// ─── Projects ─────────────────────────────────────────────────────────────────

const ACTIVE = ['Planning', 'In Progress', 'In Review'];

export const projects = readTool({
  name: 'projects',
  about: 'Client projects from the Projects board: status, progress, deadline, client and budget (US dollars). The ids are needed to change the status of a project.',
  page: '/projects',
  label: { en: 'Looking at the projects', bn: 'প্রজেক্টগুলো দেখছি' },
  input: z.object({
    status: z.array(z.enum(['Planning', 'In Progress', 'In Review', 'Completed', 'On Hold', 'Cancelled'])).optional().describe('Leave out for the active ones'),
    due_within_days: z.number().int().min(0).max(365).optional().describe('Only active ones with a deadline that is late or within so many days'),
    search: z.string().max(100).optional().describe('Part of a title or a client name. Looks in every status.'),
  }),
  async run(ctx, a) {
    const all: any[] = await Project.find({}).select('title status progress deadline priority budget platform clientName').lean();
    const statuses = a.status?.length ? a.status : a.search ? null : ACTIVE;
    let list = all.map((p) => ({ ...p, id: p._id.toString(), due: dayOf(p.deadline) })).filter((p) => !statuses || statuses.includes(p.status));
    if (a.search) list = list.filter((p) => has(`${p.title} ${p.clientName || ''}`, a.search!));
    if (a.due_within_days !== undefined) list = list.filter((p) => ACTIVE.includes(p.status) && p.due && p.due <= addDays(ctx.today, a.due_within_days!));
    list.sort((x, y) => (x.due || '9').localeCompare(y.due || '9'));
    const count = (s: string) => all.filter((p) => p.status === s).length;
    const active = (p: any) => ACTIVE.includes(p.status);
    return {
      data: {
        all: all.length, by_status: Object.fromEntries(['Planning', 'In Progress', 'In Review', 'On Hold', 'Completed', 'Cancelled'].map((s) => [s, count(s)]).filter(([, n]) => n)), found: list.length,
        projects: list.slice(0, FOR_AI).map((p) => ({ id: p.id, title: cut(p.title), client: p.clientName || undefined, status: p.status, progress_percent: p.progress, deadline: p.due || undefined, priority: p.priority, budget_usd: p.budget, platform: p.platform })),
      },
      blocks: list.length
        ? [{
            type: 'table', title: a.due_within_days !== undefined ? say(ctx, 'Deadlines', 'ডেডলাইন') : say(ctx, 'Projects', 'প্রজেক্ট'), total: list.length, href: '/projects',
            columns: [{ label: say(ctx, 'Project', 'প্রজেক্ট') }, { label: 'Status' }, { label: say(ctx, 'Done', 'অগ্রগতি'), right: true }, { label: say(ctx, 'Deadline', 'ডেডলাইন') }],
            rows: list.slice(0, SHOWN).map((p) => {
              const due = active(p) ? dueText(ctx, p.due) : { text: dateText(ctx, p.due), late: false };
              return { cells: [cut(p.title, 70), p.status, `${p.progress || 0}%`, due.text], tone: due.late ? ('bad' as const) : undefined };
            }),
          }]
        : [],
      next: [say(ctx, 'Which deadlines are close?', 'কোন ডেডলাইন কাছে?'), say(ctx, 'Write an update for the client', 'ক্লায়েন্টের জন্য একটা আপডেট লেখো')],
    };
  },
});

const amount = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/[^0-9.-]+/g, ''));
  return Number.isFinite(n) ? n : 0;
};

export async function marketplaceRows(ctx: Ctx): Promise<any[]> {
  const rows: any[] = await MarketplaceProject.find({}).select('title platform status budget milestones deadline clientDetails progress tasks').lean();
  return rows.map((p) => ({ ...hideDirectProject(p, ctx.role), id: p._id.toString(), due: dayOf(p.deadline) }));
}

export const marketplace = readTool({
  name: 'marketplace',
  about: 'Jobs on Upwork, Freelancer, Fiverr and Direct from the Marketplace page: status, budget, and milestones that are paid or still waiting, in US dollars.',
  page: '/marketplace',
  label: { en: 'Looking at the marketplace jobs', bn: 'মার্কেটপ্লেসের কাজ দেখছি' },
  input: z.object({ platform: z.enum(['Upwork', 'Freelancer', 'Fiverr', 'Direct']).optional(), show: z.enum(['active', 'waiting_for_payment', 'all']).optional(), search: z.string().max(100).optional() }),
  async run(ctx, a) {
    let all = await marketplaceRows(ctx);
    if (a.platform) all = all.filter((p) => p.platform === a.platform);
    const sum = (p: any, status: string) => (p.milestones || []).filter((m: any) => m.status === status).reduce((n: number, m: any) => n + amount(m.amount), 0);
    const show = a.show || (a.search ? 'all' : 'active');
    let list = all.filter((p) => (show === 'all' ? true : show === 'active' ? p.status !== 'Completed' : sum(p, 'Pending') > 0));
    if (a.search) list = list.filter((p) => has(`${p.title} ${p.clientDetails?.clientName || ''}`, a.search!));
    list.sort((x, y) => (x.due || '9').localeCompare(y.due || '9'));
    const waiting = cents(all.reduce((n, p) => n + sum(p, 'Pending'), 0));
    const paid = cents(all.reduce((n, p) => n + sum(p, 'Paid'), 0));
    return {
      data: {
        currency: 'USD', all: all.length, active: all.filter((p) => p.status !== 'Completed').length, milestones_waiting: waiting, milestones_paid: paid, found: list.length,
        jobs: list.slice(0, FOR_AI).map((p) => ({ title: cut(p.title), client: p.clientDetails?.clientName, platform: p.platform, status: p.status, budget: p.budget, waiting: cents(sum(p, 'Pending')), deadline: p.due || undefined })),
      },
      blocks: [
        {
          type: 'figures', title: `Marketplace${a.platform ? `, ${a.platform}` : ''}`,
          items: [
            { label: say(ctx, 'Active jobs', 'চলছে'), value: String(all.filter((p) => p.status !== 'Completed').length), note: say(ctx, `${all.length} in all`, `মোট ${all.length}`), href: '/marketplace' },
            { label: say(ctx, 'Milestones waiting', 'Milestone বাকি'), value: usd(waiting), href: '/marketplace' },
            { label: say(ctx, 'Milestones paid', 'Milestone পেয়েছেন'), value: usd(paid) },
          ],
        },
        ...(list.length
          ? [{
              type: 'table' as const, title: say(ctx, 'Jobs', 'কাজ'), total: list.length, href: '/marketplace',
              columns: [{ label: say(ctx, 'Job', 'কাজ') }, { label: 'Platform' }, { label: 'Status' }, { label: say(ctx, 'Waiting', 'বাকি'), right: true }],
              rows: list.slice(0, SHOWN).map((p) => ({ cells: [cut(p.title, 70), p.platform, p.status, usd(sum(p, 'Pending'))] })),
            }]
          : []),
      ],
      next: [say(ctx, 'Which jobs still have money waiting?', 'কোন কাজের টাকা এখনো বাকি?')],
    };
  },
});

export const clients = readTool({
  name: 'clients',
  about: 'Clients from the Client hub with platform, country and time zone. You do not get their email address.',
  page: '/marketplace/clients',
  label: { en: 'Looking up the clients', bn: 'ক্লায়েন্ট খুঁজছি' },
  input: z.object({ search: z.string().max(100).optional() }),
  async run(ctx, a) {
    const all: any[] = await MarketplaceClient.find({}).select('name company platform country timezone').sort({ updatedAt: -1 }).lean();
    const list = a.search ? all.filter((c) => has(`${c.name} ${c.company || ''} ${c.country || ''}`, a.search!)) : all;
    return {
      data: { all: all.length, found: list.length, clients: list.slice(0, FOR_AI).map((c) => ({ name: c.name, company: c.company || undefined, platform: c.platform, country: c.country || undefined, time_zone: c.timezone || undefined })) },
      blocks: list.length
        ? [{
            type: 'table', title: say(ctx, 'Clients', 'ক্লায়েন্ট'), total: list.length, href: '/marketplace/clients',
            columns: [{ label: say(ctx, 'Name', 'নাম') }, { label: say(ctx, 'Company', 'কোম্পানি') }, { label: 'Platform' }, { label: say(ctx, 'Country', 'দেশ') }],
            rows: list.slice(0, SHOWN).map((c) => ({ cells: [c.name, c.company || '', c.platform, c.country || ''] })),
          }]
        : [],
    };
  },
});

// ─── Time ─────────────────────────────────────────────────────────────────────

export const myTime = readTool({
  name: 'my_time',
  about: "The person's own tracked hours from Timesheets, per day and per project, how much of it is billable, and the timer that runs now.",
  page: '/timesheets',
  label: { en: 'Adding up your hours', bn: 'আপনার সময় যোগ করছি' },
  input: z.object(periodFields),
  async run(ctx, a) {
    const period = periodOf(ctx, a, 'this_week');
    const [rows, timer] = await Promise.all([
      TimeLog.find({ userId: ctx.userId, date: { $gte: period.from ? new Date(`${addDays(period.from, -1)}T00:00:00Z`) : new Date(0), $lt: new Date(`${addDays(period.to, 2)}T00:00:00Z`) } })
        .select('project durationSeconds billable hourlyRate date day').lean() as Promise<any[]>,
      getTimer(ctx.userId),
    ]);
    const logs = rows.map((l) => ({ ...l, day: l.day || dayOf(l.date) })).filter((l) => (!period.from || l.day >= period.from) && l.day <= period.to);
    const add = (key: 'day' | 'project') => {
      const m = new Map<string, number>();
      logs.forEach((l) => m.set(l[key], (m.get(l[key]) || 0) + (l.durationSeconds || 0)));
      return m;
    };
    const total = logs.reduce((n, l) => n + (l.durationSeconds || 0), 0);
    const billable = logs.filter((l) => l.billable !== false);
    const billableSeconds = billable.reduce((n, l) => n + (l.durationSeconds || 0), 0);
    const value = cents(billable.reduce((n, l) => n + ((l.durationSeconds || 0) / 3600) * (typeof l.hourlyRate === 'number' ? l.hourlyRate : 25), 0));
    const byProject = [...add('project')].sort((x, y) => y[1] - x[1]);
    const byDay = add('day');
    const blocks: Block[] = [{
      type: 'figures', title: `${say(ctx, 'Your time', 'আপনার সময়')}, ${period.label}`,
      items: [
        { label: say(ctx, 'Tracked', 'মোট সময়'), value: `${hours(total)} ${say(ctx, 'h', 'ঘণ্টা')}`, href: '/timesheets' },
        { label: say(ctx, 'Billable', 'বিলযোগ্য'), value: `${hours(billableSeconds)} ${say(ctx, 'h', 'ঘণ্টা')}`, note: usd(value) },
        ...(timer ? [{ label: isPaused(timer) ? say(ctx, 'Timer paused', 'টাইমার থামানো') : say(ctx, 'Timer running', 'টাইমার চলছে'), value: `${hours(countedSeconds(timer, ctx.now))} ${say(ctx, 'h', 'ঘণ্টা')}`, note: cut(timer.task, 50) }] : []),
      ],
    }];
    const from = period.from || '';
    if (from && total) {
      const days: string[] = [];
      for (let d = from; d <= period.to; d = addDays(d, 1)) days.push(d);
      if (days.length > 1 && days.length <= 31) {
        blocks.push({ type: 'chart', kind: 'bars', unit: 'hours', title: say(ctx, 'Day by day', 'দিন ধরে'), series: [say(ctx, 'Hours', 'ঘণ্টা')], points: days.map((d) => ({ label: dateText(ctx, d), values: [hours(byDay.get(d) || 0)] })), href: '/timesheets' });
      }
    }
    if (byProject.length) {
      blocks.push({ type: 'chart', kind: 'ranks', unit: 'hours', title: say(ctx, 'By project', 'কোন প্রজেক্টে'), series: [say(ctx, 'Hours', 'ঘণ্টা')], points: byProject.slice(0, 8).map(([label, s]) => ({ label, values: [hours(s)] })), href: '/timesheets' });
    }
    return {
      data: {
        period: { from: period.from, to: period.to }, hours: hours(total), billable_hours: hours(billableSeconds), billable_value_usd: value,
        by_project: byProject.slice(0, 12).map(([project, s]) => ({ project, hours: hours(s) })),
        timer: timer ? { project: timer.project, task: timer.task, state: isPaused(timer) ? 'paused' : 'running', hours_so_far: hours(countedSeconds(timer, ctx.now)) } : 'not running',
      },
      blocks,
      next: [say(ctx, 'How was last week?', 'গত সপ্তাহ কেমন ছিল?'), timer ? say(ctx, 'Stop the timer', 'টাইমার বন্ধ করো') : say(ctx, 'Start the timer', 'টাইমার চালু করো')],
    };
  },
});

export const teamHours = readTool({
  name: 'team_time',
  about: "Everyone's hours of one week (Monday to Sunday) from the Team time page, and who is working right now on what. For the owner.",
  page: '/timesheets/team',
  label: { en: "Adding up the team's hours", bn: 'টিমের সময় যোগ করছি' },
  input: z.object({ any_day_in_week: isoDay.optional().describe('Leave out for this week') }),
  async run(ctx, a) {
    const t = await teamTime({ timeZone: ctx.timeZone, week: a.any_day_in_week }, ctx.now);
    const rows = t.members.map((m) => ({ name: m.name, status: m.status, now: m.now, seconds: Object.values(m.days).reduce((n, s) => n + s, 0) }));
    const words: Record<string, [string, string]> = { working: ['Working', 'কাজ করছে'], idle: ['Away', 'দূরে আছে'], unseen: ['Not seen', 'দেখা যাচ্ছে না'], paused: ['Paused', 'থামানো'], off: ['Off', 'বন্ধ'] };
    const [monday] = weekDays(a.any_day_in_week || t.today);
    return {
      data: {
        week: { from: t.days[0], to: t.days[6] },
        team: rows.map((r) => ({ name: r.name, hours: hours(r.seconds), status_now: r.status, ...(r.now ? { project: r.now.project, task: cut(r.now.task, 100) } : {}) })),
      },
      blocks: [{
        type: 'table', title: say(ctx, `Team, week of ${dateText(ctx, monday)}`, `টিম, ${dateText(ctx, monday)} থেকে`), total: rows.length, href: '/timesheets/team',
        columns: [{ label: say(ctx, 'Name', 'নাম') }, { label: say(ctx, 'Now', 'এখন') }, { label: say(ctx, 'On', 'কী নিয়ে') }, { label: say(ctx, 'Hours', 'ঘণ্টা'), right: true }],
        rows: rows.slice(0, 12).map((r) => ({ cells: [r.name, say(ctx, ...words[r.status]), r.now ? cut(r.now.task, 50) : '', String(hours(r.seconds))], tone: r.status === 'working' ? ('good' as const) : undefined })),
      }],
      next: [say(ctx, 'And last week?', 'আর গত সপ্তাহে?')],
    };
  },
});
