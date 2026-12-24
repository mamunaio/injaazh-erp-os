import { z } from 'zod';
import mongoose from 'mongoose';
import DailyTask from '@/models/DailyTask';
import { Project } from '@/models/Project';
import { createDailyExpense, deleteDailyExpense } from '@/app/actions/dailyExpenseActions';
import { updateProjectStatus } from '@/app/actions/projectActions';
import { createDailyTask, deleteDailyTask, toggleTaskComplete, updateDailyTask } from '@/app/actions/taskActions';
import { createTransaction, deleteTransaction } from '@/app/actions/transactionActions';
import { createProspect, deleteProspect, getLeadGenFullState, updateProspect } from '@/lib/leadGenStore';
import { createNotification } from '@/lib/notificationService';
import { channelOf, linkedInHref, missingDetails, prospectTitle, statusPatch, statusesFor } from '@/lib/leadGen/channels';
import { sentPatch, undoPatch } from '@/lib/leadGen/steps';
import type { Prospect } from '@/types/leadGen';
import { say, type Ctx } from '../context';
import type { ActionBlock } from '../types';
import { ALL_STATUSES } from '../read/leads';
import { bdt, cut, dateText, dayOf, isoDay, usd } from '../read/tool';

/** Shown to the person, or given to the AI, as it is. */
export class ActionError extends Error {}

export interface Offer {
  title: string;
  lines: ActionBlock['lines'];
  items?: ActionBlock['items'];
  warning?: string;
  button: string;
  /** Everything the change is based on. */
  before: unknown;
}

export interface Done {
  text: string;
  href?: string;
  /** Saved on the server and carried out from there, never sent to the browser. */
  undo?: { kind: string; args: any };
}

/**
 * One kind of change. `offer` only reads and says what would happen; `run` is reached from a press
 * on the card and nowhere else. Both check again, because time can pass in between.
 */
export interface ActionKind<S extends z.ZodObject = z.ZodObject> {
  kind: string;
  about: string;
  page: string;
  input: S;
  offer(ctx: Ctx, args: z.output<S>): Promise<Offer>;
  run(ctx: Ctx, args: z.output<S>): Promise<Done>;
}

const action = <S extends z.ZodObject>(a: ActionKind<S>): ActionKind => a as unknown as ActionKind;

/** The server actions answer { success, error } instead of throwing. */
function must<T extends { success: boolean; error?: string }>(res: T): T {
  if (!res.success) throw new ActionError(res.error || 'It could not be saved.');
  return res;
}

const oid = z.string().regex(/^[a-f\d]{24}$/i, 'Use an id from the look-up');

// ─── Tasks ────────────────────────────────────────────────────────────────────

const PRIORITY = z.enum(['High', 'Medium', 'Low']);
const CATEGORY = z.enum(['Client Work', 'Development', 'Design', 'Marketplace', 'Finance', 'Admin', 'General']);

async function ownTask(ctx: Ctx, id: string): Promise<any> {
  const t = await DailyTask.findOne({ _id: new mongoose.Types.ObjectId(id), userId: new mongoose.Types.ObjectId(ctx.userId) }).lean();
  if (!t) throw new ActionError(say(ctx, 'This task is not on your list.', 'এই টাস্ক আপনার তালিকায় নেই।'));
  return t;
}

const addTask = action({
  kind: 'add_task',
  about: "Adds a task to the person's own to-do list.",
  page: '/tasks',
  input: z.object({
    title: z.string().trim().min(1).max(200),
    note: z.string().max(1000).optional(),
    priority: PRIORITY.optional(),
    category: CATEGORY.optional(),
    due: isoDay.optional().describe('Leave out for today'),
  }),
  async offer(ctx, a) {
    return {
      title: say(ctx, 'Add a task', 'টাস্ক যোগ'),
      lines: [
        { label: say(ctx, 'Task', 'টাস্ক'), to: a.title },
        { label: say(ctx, 'Due', 'কবে'), to: dateText(ctx, a.due || ctx.today) },
        { label: say(ctx, 'Priority', 'গুরুত্ব'), to: a.priority || 'Medium' },
        ...(a.category ? [{ label: say(ctx, 'Category', 'ধরন'), to: a.category }] : []),
        ...(a.note ? [{ label: say(ctx, 'Note', 'নোট'), to: cut(a.note, 200) }] : []),
      ],
      button: say(ctx, 'Add task', 'যোগ করো'),
      before: null,
    };
  },
  async run(ctx, a) {
    const res = must(await createDailyTask({ title: a.title, description: a.note, priority: a.priority, category: a.category, dueDate: `${a.due || ctx.today}T12:00:00Z` }));
    return { text: say(ctx, 'Task added', 'টাস্ক যোগ হয়েছে'), href: '/tasks', undo: { kind: 'delete_task', args: { id: res.data._id } } };
  },
});

const finishTasks = action({
  kind: 'finish_tasks',
  about: 'Ticks off one or more own tasks, or opens them again with done=false.',
  page: '/tasks',
  input: z.object({ ids: z.array(oid).min(1).max(20), done: z.boolean().optional() }),
  async offer(ctx, a) {
    const done = a.done !== false;
    const tasks = await Promise.all(a.ids.map((id) => ownTask(ctx, id)));
    const change = tasks.filter((t) => !!t.completed !== done);
    if (!change.length) throw new ActionError(done ? say(ctx, 'That is ticked off already.', 'এটা আগেই শেষ করা আছে।') : say(ctx, 'That is open already.', 'এটা খোলাই আছে।'));
    return {
      title: done ? say(ctx, 'Tick off', 'শেষ হিসেবে দাগ দেওয়া') : say(ctx, 'Open again', 'আবার খোলা'),
      lines: change.length === 1 ? [{ label: say(ctx, 'Task', 'টাস্ক'), to: change[0].title }] : [{ label: say(ctx, 'Tasks', 'টাস্ক'), to: String(change.length) }],
      items: change.length > 1 ? change.map((t) => ({ name: t.title })) : undefined,
      button: done ? say(ctx, 'Mark done', 'শেষ করো') : say(ctx, 'Open again', 'আবার খোলো'),
      before: tasks.map((t) => [t._id.toString(), !!t.completed]),
    };
  },
  async run(ctx, a) {
    const done = a.done !== false;
    const tasks = (await Promise.all(a.ids.map((id) => ownTask(ctx, id)))).filter((t) => !!t.completed !== done);
    for (const t of tasks) must(await toggleTaskComplete(t._id.toString(), done));
    return {
      text: done ? say(ctx, `${tasks.length} done`, `${tasks.length}টা শেষ হয়েছে`) : say(ctx, `${tasks.length} open again`, `${tasks.length}টা আবার খোলা হয়েছে`),
      href: '/tasks',
      undo: { kind: 'tick_tasks', args: { ids: tasks.map((t) => t._id.toString()), done: !done } },
    };
  },
});

const editTask = action({
  kind: 'edit_task',
  about: 'Changes the title, priority, category or due date of an own task.',
  page: '/tasks',
  input: z.object({ id: oid, title: z.string().trim().min(1).max(200).optional(), priority: PRIORITY.optional(), category: CATEGORY.optional(), due: isoDay.optional() }),
  async offer(ctx, { id, ...a }) {
    const t = await ownTask(ctx, id);
    const lines: ActionBlock['lines'] = [];
    if (a.title && a.title !== t.title) lines.push({ label: say(ctx, 'Task', 'টাস্ক'), from: t.title, to: a.title });
    if (a.priority && a.priority !== t.priority) lines.push({ label: say(ctx, 'Priority', 'গুরুত্ব'), from: t.priority, to: a.priority });
    if (a.category && a.category !== t.category) lines.push({ label: say(ctx, 'Category', 'ধরন'), from: t.category, to: a.category });
    if (a.due && a.due !== dayOf(t.dueDate)) lines.push({ label: say(ctx, 'Due', 'কবে'), from: dateText(ctx, dayOf(t.dueDate)), to: dateText(ctx, a.due) });
    if (!lines.length) throw new ActionError(say(ctx, 'The task is like that already.', 'টাস্কটা এমনই আছে।'));
    return { title: cut(t.title, 80), lines, button: say(ctx, 'Save', 'সেভ করো'), before: [t.title, t.priority, t.category, dayOf(t.dueDate)] };
  },
  async run(ctx, { id, due, ...a }) {
    const t = await ownTask(ctx, id);
    must(await updateDailyTask(id, { ...a, ...(due ? { dueDate: new Date(`${due}T12:00:00Z`) } : {}) }));
    return { text: say(ctx, 'Task changed', 'টাস্ক বদলানো হয়েছে'), href: '/tasks', undo: { kind: 'restore_task', args: { id, title: t.title, priority: t.priority, category: t.category, dueDate: t.dueDate } } };
  },
});

// ─── Leads ────────────────────────────────────────────────────────────────────

const LEADS = '/lead-gen/dashboard';

const changeLeads = action({
  kind: 'change_leads',
  about:
    'Changes one or several leads at once: status, next follow-up date, reply, or adds a note. contacted=true records that they were written to today and sets the next follow-up by itself. ' +
    'Changing the status of a LinkedIn lead also sets its dates by itself, so give next_follow_up only when the person asked for a certain day.',
  page: LEADS,
  input: z.object({
    ids: z.array(z.string().max(60)).min(1).max(30),
    status: z.enum(ALL_STATUSES).optional(),
    contacted: z.boolean().optional(),
    next_follow_up: z.union([z.literal(''), isoDay]).optional().describe('YYYY-MM-DD, or an empty text to clear it'),
    reply: z.enum(['None', 'Positive', 'Neutral', 'Negative', 'Unsubscribe']).optional(),
    note: z.string().trim().max(1000).optional().describe('Is added below the notes that are there'),
  }),
  async offer(ctx, a) {
    const { leads, patches } = await leadChanges(ctx, a);
    const one = leads.length === 1 ? leads[0] : null;
    const patch = patches[0];
    const day = (d?: string) => (d ? dateText(ctx, d) : say(ctx, 'none', 'নেই'));
    const lines: ActionBlock['lines'] = [];
    if (one) {
      if (patch.status && patch.status !== one.status) lines.push({ label: 'Status', from: one.status, to: patch.status });
      if (patch.nextFollowUp !== undefined && patch.nextFollowUp !== (one.nextFollowUp || '')) lines.push({ label: say(ctx, 'Next follow-up', 'পরের follow-up'), from: day(one.nextFollowUp), to: day(patch.nextFollowUp) });
      if (patch.lastContact && patch.lastContact !== one.lastContact) lines.push({ label: say(ctx, 'Last contact', 'শেষ যোগাযোগ'), from: day(one.lastContact), to: day(patch.lastContact) });
      if (a.reply && a.reply !== one.replyTag) lines.push({ label: say(ctx, 'Reply', 'উত্তর'), from: one.replyTag, to: a.reply });
    } else {
      if (a.contacted) lines.push({ label: say(ctx, 'Written to', 'লেখা হয়েছে'), to: day(ctx.today) });
      if (a.status) lines.push({ label: 'Status', to: a.status });
      if (a.next_follow_up !== undefined) lines.push({ label: say(ctx, 'Next follow-up', 'পরের follow-up'), to: day(a.next_follow_up) });
      if (a.reply) lines.push({ label: say(ctx, 'Reply', 'উত্তর'), to: a.reply });
    }
    if (a.note) lines.push({ label: say(ctx, 'Add note', 'নোট যোগ'), to: cut(a.note, 300) });
    if (!lines.length) throw new ActionError(say(ctx, 'Nothing would change.', 'কিছুই বদলাবে না, এমনই আছে।'));
    return {
      title: one ? prospectTitle(one) : say(ctx, `Change ${leads.length} leads`, `${leads.length}টা লিড বদলানো`),
      lines,
      items: one ? undefined : leads.map((p) => ({ name: prospectTitle(p), detail: [p.status, p.nextFollowUp && day(p.nextFollowUp)].filter(Boolean).join(', ') })),
      button: say(ctx, one ? 'Save' : `Change all ${leads.length}`, one ? 'সেভ করো' : `${leads.length}টাই বদলাও`),
      before: leads.map((p) => [p.id, p.status, p.nextFollowUp || '', p.replyTag, p.lastContact || '', p.notes || '']),
    };
  },
  async run(ctx, a) {
    const { leads, patches } = await leadChanges(ctx, a);
    for (const [i, p] of leads.entries()) {
      if (!(await updateProspect(p.id, patches[i], { today: ctx.today }))) throw new ActionError(say(ctx, `${prospectTitle(p)} is gone.`, `${prospectTitle(p)} আর নেই।`));
      if (patches[i].status === 'Won' && p.status !== 'Won') {
        await createNotification('lead', `🎉 Deal Won! ${p.company} converted to active client`, '/lead-gen/clients').catch(() => {});
      }
    }
    return {
      text: leads.length === 1 ? say(ctx, 'Lead saved', 'লিড সেভ হয়েছে') : say(ctx, `${leads.length} leads saved`, `${leads.length}টা লিড সেভ হয়েছে`),
      href: '/lead-gen/prospects',
      undo: { kind: 'restore_leads', args: { leads: leads.map((p, i) => ({ id: p.id, fields: { ...withoutUndo(undoPatch(p)), notes: p.notes || '' }, left: mark({ ...p, ...patches[i] }) })) } },
    };
  },
});

/** How a lead was left, to see whether someone went on with it before an undo. */
const mark = (p: Partial<Prospect>) => [p.status, p.nextFollowUp || '', p.replyTag, p.notes || ''].join('|');
const withoutUndo = ({ undo: _undo, ...fields }: any) => fields;

async function leadChanges(ctx: Ctx, a: { ids: string[]; status?: any; contacted?: boolean; next_follow_up?: string; reply?: any; note?: string }) {
  const { prospects } = await getLeadGenFullState();
  const leads = [...new Set(a.ids)].map((id) => {
    const p = prospects.find((x) => x.id === id);
    if (!p) throw new ActionError(say(ctx, 'One of these leads was not found. Look them up again.', 'এর একটা লিড পাওয়া যায়নি। আবার খুঁজে দেখুন।'));
    return p;
  });
  const patches = leads.map((p): Partial<Prospect> => {
    if (a.status && !statusesFor(channelOf(p)).includes(a.status)) {
      throw new ActionError(say(ctx, `${prospectTitle(p)} is a ${channelOf(p) === 'linkedin' ? 'LinkedIn' : 'email'} lead and cannot have the status ${a.status}.`, `${prospectTitle(p)} ${channelOf(p) === 'linkedin' ? 'LinkedIn' : 'ইমেইল'} লিড, তাই ${a.status} দেওয়া যায় না।`));
    }
    return {
      ...(a.contacted ? sentPatch(p, ctx.today) : {}),
      ...(a.status ? statusPatch(p, a.status, ctx.today) : {}),
      ...(a.next_follow_up !== undefined ? { nextFollowUp: a.next_follow_up } : {}),
      ...(a.reply ? { replyTag: a.reply } : {}),
      ...(a.note ? { notes: [p.notes, `${ctx.today}: ${a.note}`].filter(Boolean).join('\n') } : {}),
    };
  });
  return { leads, patches };
}

const addLead = action({
  kind: 'add_lead',
  about: 'Adds a new lead to Lead Gen. A LinkedIn lead needs the name of the person and the company, an email lead needs the company and a business email.',
  page: LEADS,
  input: z.object({
    channel: z.enum(['email', 'linkedin']),
    company: z.string().trim().min(1).max(200),
    contact_name: z.string().trim().max(120).optional(),
    contact_title: z.string().trim().max(120).optional(),
    email: z.email().max(200).optional(),
    linkedin_url: z.string().max(300).optional(),
    website: z.string().max(300).optional(),
    city: z.string().max(100).optional(),
    state: z.string().max(60).optional(),
    note: z.string().max(1000).optional(),
  }),
  async offer(ctx, a) {
    const missing = missingDetails(leadOf(a));
    if (missing) throw new ActionError(missing);
    const { prospects } = await getLeadGenFullState();
    const same = prospects.filter((p) => (a.email && p.businessEmail?.toLowerCase() === a.email.toLowerCase()) || (a.linkedin_url && linkedInHref(p.linkedinUrl) === linkedInHref(a.linkedin_url)) || p.company.toLowerCase() === a.company.toLowerCase());
    const line = (label: string, to?: string) => (to ? [{ label, to: cut(to, 200) }] : []);
    return {
      title: say(ctx, 'Add a lead', 'লিড যোগ'),
      lines: [
        ...line(say(ctx, 'Company', 'কোম্পানি'), a.company), ...line(say(ctx, 'Person', 'মানুষ'), [a.contact_name, a.contact_title].filter(Boolean).join(', ')),
        ...line(say(ctx, 'By', 'কীভাবে'), a.channel === 'linkedin' ? 'LinkedIn' : 'Email'), ...line('Email', a.email), ...line('LinkedIn', a.linkedin_url), ...line('Website', a.website),
        ...line(say(ctx, 'Place', 'জায়গা'), [a.city, a.state].filter(Boolean).join(', ')), ...line(say(ctx, 'Note', 'নোট'), a.note),
      ],
      warning: same.length ? say(ctx, `There is already a lead like this: ${prospectTitle(same[0])} (${same[0].status}).`, `এমন একটা লিড আগেই আছে: ${prospectTitle(same[0])} (${same[0].status})।`) : undefined,
      button: say(ctx, 'Add lead', 'লিড যোগ করো'),
      before: null,
    };
  },
  async run(ctx, a) {
    const p = await createProspect(leadOf(a) as any);
    await createNotification('lead', `New prospect added: ${p.company}${p.city ? ` (${p.city})` : ''}`, '/lead-gen/prospects').catch(() => {});
    return { text: say(ctx, 'Lead added', 'লিড যোগ হয়েছে'), href: `/lead-gen/prospects?lead=${encodeURIComponent(p.id)}`, undo: { kind: 'delete_lead', args: { id: p.id } } };
  },
});

const leadOf = (a: any) => ({
  channel: a.channel, company: a.company, contactName: a.contact_name || '', contactTitle: a.contact_title || '', businessEmail: a.email || '', linkedinUrl: a.linkedin_url || '',
  website: a.website || '', city: a.city || '', state: a.state || '', notes: a.note || '', emailVerified: 'Pending', mapsRank: '', reviewCount: 0, rating: 0, gap: '', status: 'New', replyTag: 'None',
});

// ─── Projects ─────────────────────────────────────────────────────────────────

const projectStatus = action({
  kind: 'project_status',
  about: 'Moves a project to another status on the Projects board.',
  page: '/projects',
  input: z.object({ id: oid, status: z.enum(['Planning', 'In Progress', 'In Review', 'Completed', 'On Hold', 'Cancelled']) }),
  async offer(ctx, a) {
    const p: any = await Project.findById(a.id).select('title status budget platformFee').lean();
    if (!p) throw new ActionError(say(ctx, 'This project was not found.', 'এই প্রজেক্ট পাওয়া যায়নি।'));
    if (p.status === a.status) throw new ActionError(say(ctx, `It is ${a.status} already.`, `এটা আগেই ${a.status}।`));
    const net = (p.budget || 0) - (p.platformFee || 0);
    return {
      title: cut(p.title, 80),
      lines: [{ label: 'Status', from: p.status, to: a.status }],
      // The Projects board does the same.
      warning: a.status === 'Completed' && p.budget > 0 && net > 0 ? say(ctx, `Finance then counts ${usd(net)} of income for it. This cannot be undone here.`, `তখন Finance-এ এর জন্য ${usd(net)} আয় যোগ হবে। এখান থেকে ফেরানো যাবে না।`) : undefined,
      button: say(ctx, 'Change status', 'Status বদলাও'),
      before: [p.status, p.budget || 0, p.platformFee || 0],
    };
  },
  async run(ctx, a) {
    const p: any = await Project.findById(a.id).select('status').lean();
    must(await updateProjectStatus(a.id, a.status));
    return { text: `${a.status}`, href: '/projects', undo: a.status === 'Completed' || p?.status === 'Completed' ? undefined : { kind: 'restore_project', args: { id: a.id, status: p.status } } };
  },
});

// ─── Money ────────────────────────────────────────────────────────────────────

const amountOf = z.number().positive().max(100_000_000);

const recordMoney = action({
  kind: 'record_money',
  about: "Writes an income or an expense of the company into Finance, in US dollars. It moves no money. For the owner's private spending in taka use record_expense.",
  page: '/finance',
  input: z.object({
    type: z.enum(['Income', 'Expense']),
    amount_usd: amountOf,
    platform: z.enum(['Freelancer', 'Direct', 'Upwork', 'Fiverr']).optional().describe('Direct when none was named'),
    category: z.string().trim().max(80).optional(),
    description: z.string().trim().max(300).optional(),
    date: isoDay.optional(),
  }),
  async offer(ctx, a) {
    return {
      title: a.type === 'Income' ? say(ctx, 'Record income', 'আয় লেখা') : say(ctx, 'Record an expense', 'খরচ লেখা'),
      lines: [
        { label: say(ctx, 'Amount', 'পরিমাণ'), to: usd(a.amount_usd) }, { label: 'Platform', to: a.platform || 'Direct' }, { label: say(ctx, 'Date', 'তারিখ'), to: dateText(ctx, a.date || ctx.today) },
        { label: say(ctx, 'Category', 'খাত'), to: a.category || 'Other' }, ...(a.description ? [{ label: say(ctx, 'For', 'কীসের'), to: a.description }] : []),
      ],
      button: say(ctx, 'Write to Finance', 'Finance-এ লেখো'),
      before: null,
    };
  },
  async run(ctx, a) {
    const res = must(await createTransaction({ platform: a.platform || 'Direct', type: a.type, amount: a.amount_usd, date: `${a.date || ctx.today}T12:00:00Z`, category: a.category, description: a.description }));
    return { text: say(ctx, `${usd(a.amount_usd)} written to Finance`, `${usd(a.amount_usd)} Finance-এ লেখা হয়েছে`), href: '/finance', undo: { kind: 'delete_transaction', args: { id: res.data._id } } };
  },
});

const recordExpense = action({
  kind: 'record_expense',
  about: "Writes a private daily expense of the owner into Expenses, in Bangladeshi taka. It moves no money. For the company's expenses in dollars use record_money.",
  page: '/daily-expenses',
  input: z.object({
    amount_bdt: amountOf,
    category: z.enum(['Food & Dining', 'Transportation', 'Office Supplies', 'Utilities', 'Shopping', 'Entertainment', 'Healthcare', 'Software & Subscriptions', 'Miscellaneous']),
    description: z.string().trim().max(300).optional(),
    paid_with: z.enum(['Cash', 'Credit Card', 'Debit Card', 'Mobile Banking', 'Bank Transfer']).optional().describe('bKash and Nagad are Mobile Banking'),
    date: isoDay.optional(),
  }),
  async offer(ctx, a) {
    return {
      title: say(ctx, 'Record your expense', 'আপনার খরচ লেখা'),
      lines: [
        { label: say(ctx, 'Amount', 'পরিমাণ'), to: bdt(a.amount_bdt) }, { label: say(ctx, 'Category', 'খাত'), to: a.category }, { label: say(ctx, 'Date', 'তারিখ'), to: dateText(ctx, a.date || ctx.today) },
        { label: say(ctx, 'Paid with', 'কীভাবে'), to: a.paid_with || 'Cash' }, ...(a.description ? [{ label: say(ctx, 'For', 'কীসের'), to: a.description }] : []),
      ],
      button: say(ctx, 'Write it down', 'লিখে রাখো'),
      before: null,
    };
  },
  async run(ctx, a) {
    const res = must(await createDailyExpense({ amount: a.amount_bdt, category: a.category, description: a.description || '', paymentMethod: a.paid_with || 'Cash', date: `${a.date || ctx.today}T12:00:00Z` }));
    return { text: say(ctx, `${bdt(a.amount_bdt)} written down`, `${bdt(a.amount_bdt)} লেখা হয়েছে`), href: '/daily-expenses', undo: { kind: 'delete_expense', args: { id: res.data._id } } };
  },
});

export const ACTIONS: ActionKind[] = [addTask, finishTasks, editTask, changeLeads, addLead, projectStatus, recordMoney, recordExpense];

/** Puts back what an action did. Reached from its Undo button, with what the server itself saved. */
export const UNDO: Record<string, (ctx: Ctx, args: any) => Promise<unknown>> = {
  delete_task: async (_, { id }) => must(await deleteDailyTask(id)),
  tick_tasks: async (_, { ids, done }) => {
    for (const id of ids) must(await toggleTaskComplete(id, done));
  },
  restore_task: async (_, { id, ...fields }) => must(await updateDailyTask(id, fields)),
  restore_leads: async (ctx, { leads }) => {
    const { prospects } = await getLeadGenFullState();
    const moved = leads.some((l: any) => {
      const p = prospects.find((x) => x.id === l.id);
      return !p || mark(p) !== l.left;
    });
    if (moved) throw new ActionError(say(ctx, 'Someone has changed it since, so it was left as it is.', 'এর পরে আবার বদলানো হয়েছে, তাই যেমন আছে তেমনই রাখলাম।'));
    for (const { id, fields } of leads) await updateProspect(id, fields, { undo: true });
  },
  delete_lead: (_, { id }) => deleteProspect(id),
  restore_project: async (_, { id, status }) => must(await updateProjectStatus(id, status)),
  delete_transaction: async (_, { id }) => must(await deleteTransaction(id)),
  delete_expense: async (_, { id }) => must(await deleteDailyExpense(id)),
};
