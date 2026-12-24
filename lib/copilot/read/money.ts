import { z } from 'zod';
import { Transaction } from '@/models/Transaction';
import { Invoice } from '@/models/Invoice';
import { DailyExpense } from '@/models/DailyExpense';
import { PersonalLoan } from '@/models/PersonalLoan';
import { addMonths } from '@/lib/leadGen/dashboardMetrics';
import { DEFAULT_TIME_ZONE } from '@/lib/workTimer/time';
import { say } from '../context';
import type { Block } from '../types';
import { SHOWN, bdt, between, cents, changeText, cut, dateText, dayOf, dueText, monthText, periodFields, periodOf, readTool, usd, type Period } from './tool';

const sums = async (range: { from: string | null; to: string }, platform?: string) => {
  const rows: any[] = await Transaction.aggregate([
    { $match: { date: between(range.from, range.to), ...(platform ? { platform } : {}) } },
    { $group: { _id: '$type', total: { $sum: '$amount' }, count: { $sum: 1 } } },
  ]);
  const of = (type: string) => rows.find((r) => r._id === type) || { total: 0, count: 0 };
  const income = cents(of('Income').total);
  const expense = cents(of('Expense').total);
  return { income, expense, profit: cents(income - expense), entries: of('Income').count + of('Expense').count };
};

const monthKey = { $dateToString: { format: '%Y-%m', date: '$date', timezone: DEFAULT_TIME_ZONE } };

export const money = readTool({
  name: 'money',
  about:
    'Income, expenses and profit from the Finance page in US dollars, added up over every entry of a period, with the period before for comparison. ' +
    'group_by splits it by month, category, platform. entries=true also lists single payments and expenses, for example to see who paid. ' +
    'For a trend over months use period this_year or last_90_days with group_by month.',
  page: '/finance',
  label: { en: 'Adding up the money', bn: 'টাকার হিসাব করছি' },
  input: z.object({
    ...periodFields,
    type: z.enum(['Income', 'Expense']).optional(),
    platform: z.enum(['Freelancer', 'Direct', 'Upwork', 'Fiverr']).optional(),
    group_by: z.enum(['month', 'category', 'platform']).optional(),
    entries: z.boolean().optional(),
    search: z.string().max(80).optional().describe('Words in the description of an entry. Implies entries.'),
  }),
  async run(ctx, a) {
    const period = periodOf(ctx, a, 'this_month');
    const [now, before] = await Promise.all([sums(period, a.platform), period.before ? sums(period.before, a.platform) : null]);
    const match: any = { date: between(period.from, period.to), ...(a.type ? { type: a.type } : {}), ...(a.platform ? { platform: a.platform } : {}) };

    const blocks: Block[] = [
      {
        type: 'figures',
        title: `${say(ctx, 'Money', 'টাকা')}, ${period.label}${a.platform ? `, ${a.platform}` : ''}`,
        items: [
          { label: say(ctx, 'Income', 'আয়'), value: usd(now.income), note: changeText(ctx, now.income, before?.income, period.before?.label), href: '/finance' },
          { label: say(ctx, 'Expenses', 'খরচ'), value: usd(now.expense), note: changeText(ctx, now.expense, before?.expense, period.before?.label), href: '/finance' },
          { label: say(ctx, 'Profit', 'লাভ'), value: usd(now.profit), tone: now.profit < 0 ? 'bad' : now.profit > 0 ? 'good' : undefined, href: '/finance' },
        ],
      },
    ];
    const data: any = { currency: 'USD', period: { from: period.from, to: period.to }, ...now, ...(before ? { before: { ...period.before, ...before } } : {}) };

    // Without a wish the last six months give the figures their context.
    const by = a.group_by || (a.entries || a.search ? null : 'month');
    if (by === 'month') {
      const from = a.group_by && period.from ? period.from : addMonths(`${ctx.today.slice(0, 7)}-01`, -5);
      const rows: any[] = await Transaction.aggregate([
        { $match: { ...match, date: between(a.group_by ? period.from : from, a.group_by ? period.to : ctx.today) } },
        { $group: { _id: { month: monthKey, type: '$type' }, total: { $sum: '$amount' } } },
      ]);
      const first = rows.length ? rows.map((r) => r._id.month).sort()[0] : from.slice(0, 7);
      const months: string[] = [];
      for (let m = a.group_by && !period.from ? first : from.slice(0, 7); m <= (a.group_by ? period.to : ctx.today).slice(0, 7); m = addMonths(`${m}-01`, 1).slice(0, 7)) months.push(m);
      const get = (m: string, type: string) => cents(rows.find((r) => r._id.month === m && r._id.type === type)?.total || 0);
      const kinds = a.type ? [a.type] : ['Income', 'Expense'];
      const points = months.slice(-24).map((m) => ({ month: m, values: kinds.map((k) => get(m, k)) }));
      if (points.length > 1 && rows.length) {
        blocks.push({
          type: 'chart', kind: 'bars', unit: 'usd', title: say(ctx, 'Month by month', 'মাস ধরে'),
          series: kinds.map((k) => (k === 'Income' ? say(ctx, 'Income', 'আয়') : say(ctx, 'Expenses', 'খরচ'))),
          points: points.map((p) => ({ label: monthText(ctx, p.month), values: p.values })), href: '/finance',
        });
      }
      data.by_month = points.map((p) => ({ month: p.month, ...Object.fromEntries(kinds.map((k, i) => [k.toLowerCase(), p.values[i]])) }));
    } else if (by) {
      const type = a.type || 'Income';
      const rows: any[] = await Transaction.aggregate([
        { $match: { ...match, type } },
        { $group: { _id: `$${by}`, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]);
      data[`${type.toLowerCase()}_by_${by}`] = rows.slice(0, 20).map((r) => ({ name: r._id, total: cents(r.total), entries: r.count }));
      if (rows.length) {
        blocks.push({
          type: 'chart', kind: 'ranks', unit: 'usd',
          title: `${type === 'Income' ? say(ctx, 'Income', 'আয়') : say(ctx, 'Expenses', 'খরচ')} ${by === 'category' ? say(ctx, 'by category', 'কোন খাতে') : say(ctx, 'by platform', 'কোন platform থেকে')}`,
          series: ['$'], points: rows.slice(0, 10).map((r) => ({ label: r._id || say(ctx, 'Other', 'অন্য'), values: [cents(r.total)] })), href: '/finance',
        });
      }
    }
    if (a.entries || a.search) {
      const all: any[] = await Transaction.find(match).sort({ date: -1 }).select('date type amount platform category description').lean();
      const list = a.search ? all.filter((t) => a.search!.toLowerCase().split(/\s+/).every((w) => `${t.description} ${t.category}`.toLowerCase().includes(w))) : all;
      data.entries_found = list.length;
      data.entries_total_income = cents(list.filter((t) => t.type === 'Income').reduce((n, t) => n + t.amount, 0));
      data.entries_total_expense = cents(list.filter((t) => t.type === 'Expense').reduce((n, t) => n + t.amount, 0));
      data.entries = list.slice(0, 20).map((t) => ({ date: dayOf(t.date), type: t.type, amount: t.amount, platform: t.platform, category: t.category, description: cut(t.description, 100) }));
      if (list.length) {
        blocks.push({
          type: 'table', title: say(ctx, 'Entries', 'এন্ট্রি'), total: list.length, href: '/finance',
          columns: [{ label: say(ctx, 'What', 'কী') }, { label: say(ctx, 'Date', 'তারিখ') }, { label: 'Platform' }, { label: say(ctx, 'Amount', 'পরিমাণ'), right: true }],
          rows: list.slice(0, SHOWN).map((t) => ({
            cells: [cut(t.description, 70) || t.category, dateText(ctx, dayOf(t.date)), t.platform, `${t.type === 'Expense' ? '-' : '+'}${usd(t.amount)}`],
            tone: t.type === 'Expense' ? undefined : 'good',
          })),
        });
      }
    }
    return {
      data,
      blocks,
      next: [say(ctx, 'Where does the income come from?', 'আয় কোথা থেকে আসছে?'), say(ctx, 'What do we spend the most on?', 'সবচেয়ে বেশি খরচ কোথায়?')],
    };
  },
});

export const invoices = readTool({
  name: 'invoices',
  about: 'Invoices from Finance: how much is paid, waiting or overdue, and the list with client, amount and due date, in US dollars.',
  page: '/finance',
  label: { en: 'Checking the invoices', bn: 'ইনভয়েস দেখছি' },
  input: z.object({ show: z.enum(['unpaid', 'overdue', 'paid', 'draft', 'all']).optional(), client: z.string().max(100).optional() }),
  async run(ctx, a) {
    const all: any[] = await Invoice.find({ status: { $ne: 'Cancelled' } }).sort({ dueDate: 1 }).select('invoiceNumber clientName total status issueDate dueDate').lean();
    const late = (i: any) => i.status === 'Overdue' || (i.status === 'Sent' && dayOf(i.dueDate) < ctx.today);
    const unpaid = (i: any) => i.status === 'Sent' || i.status === 'Overdue';
    const show = a.show || 'unpaid';
    let list = all.filter((i) => (show === 'all' ? true : show === 'overdue' ? late(i) : show === 'unpaid' ? unpaid(i) : i.status.toLowerCase() === show));
    if (a.client) list = list.filter((i) => i.clientName.toLowerCase().includes(a.client!.toLowerCase()));
    const total = (rows: any[]) => cents(rows.reduce((n, i) => n + (i.total || 0), 0));
    const waiting = all.filter(unpaid);
    const overdue = all.filter(late);
    return {
      data: {
        currency: 'USD', unpaid: { count: waiting.length, total: total(waiting) }, overdue: { count: overdue.length, total: total(overdue) },
        paid: { count: all.filter((i) => i.status === 'Paid').length, total: total(all.filter((i) => i.status === 'Paid')) }, drafts: all.filter((i) => i.status === 'Draft').length,
        listed: show, found: list.length,
        invoices: list.slice(0, 20).map((i) => ({ number: i.invoiceNumber, client: i.clientName, total: i.total, status: late(i) ? 'Overdue' : i.status, due: dayOf(i.dueDate) })),
      },
      blocks: [
        {
          type: 'figures', title: say(ctx, 'Invoices', 'ইনভয়েস'),
          items: [
            { label: say(ctx, 'Waiting to be paid', 'টাকা বাকি'), value: usd(total(waiting)), note: say(ctx, `${waiting.length} invoices`, `${waiting.length}টা ইনভয়েস`), href: '/finance/invoices' },
            { label: say(ctx, 'Overdue', 'সময় পেরিয়ে গেছে'), value: usd(total(overdue)), note: say(ctx, `${overdue.length} invoices`, `${overdue.length}টা ইনভয়েস`), tone: overdue.length ? 'bad' : undefined, href: '/finance/invoices' },
          ],
        },
        ...(list.length
          ? [{
              type: 'table' as const, title: show === 'unpaid' ? say(ctx, 'Not paid yet', 'এখনো টাকা আসেনি') : say(ctx, 'Invoices', 'ইনভয়েস'), total: list.length, href: '/finance/invoices',
              columns: [{ label: say(ctx, 'Client', 'ক্লায়েন্ট') }, { label: 'No.' }, { label: say(ctx, 'Due', 'শেষ তারিখ') }, { label: say(ctx, 'Amount', 'পরিমাণ'), right: true }],
              rows: list.slice(0, SHOWN).map((i) => ({
                cells: [i.clientName, i.invoiceNumber, unpaid(i) ? dueText(ctx, dayOf(i.dueDate)).text : i.status, usd(i.total)], tone: late(i) ? ('bad' as const) : undefined,
              })),
            }]
          : []),
      ],
      next: [say(ctx, 'Write a friendly payment reminder', 'টাকা চেয়ে একটা ভদ্র ইমেইল লেখো')],
    };
  },
});

const spent = async (p: Pick<Period, 'from' | 'to'>) => {
  const rows: any[] = await DailyExpense.aggregate([
    { $match: { date: between(p.from, p.to) } },
    { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } },
    { $sort: { total: -1 } },
  ]);
  return { rows, total: rows.reduce((n, r) => n + r.total, 0) };
};

export const personalMoney = readTool({
  name: 'personal_money',
  about:
    "The owner's own daily expenses and personal loans from the Expenses page, in Bangladeshi taka. This is private and separate from the company's finance. " +
    'You only get totals. Names of people and single expenses are on the card that the person sees, so do not ask for them.',
  page: '/daily-expenses',
  label: { en: 'Adding up your own expenses', bn: 'আপনার নিজের খরচ যোগ করছি' },
  input: z.object({ ...periodFields, about: z.enum(['expenses', 'loans', 'both']).optional() }),
  async run(ctx, a) {
    const period = periodOf(ctx, a, 'this_month');
    const about = a.about || 'both';
    const blocks: Block[] = [];
    const data: any = { currency: 'BDT', period: { from: period.from, to: period.to } };
    if (about !== 'loans') {
      const [now, before] = await Promise.all([spent(period), period.before ? spent(period.before) : null]);
      data.spent = Math.round(now.total);
      data.spent_before = before ? { ...period.before, total: Math.round(before.total) } : undefined;
      data.by_category = now.rows.map((r) => ({ category: r._id, total: Math.round(r.total) }));
      blocks.push({
        type: 'figures', title: `${say(ctx, 'Your expenses', 'আপনার খরচ')}, ${period.label}`,
        items: [{ label: say(ctx, 'Spent', 'খরচ'), value: bdt(now.total), note: changeText(ctx, now.total, before?.total, period.before?.label), href: '/daily-expenses' }],
      });
      if (now.rows.length) {
        blocks.push({
          type: 'chart', kind: 'ranks', unit: 'bdt', title: say(ctx, 'What it went to', 'কোথায় গেছে'), series: ['৳'],
          points: now.rows.slice(0, 9).map((r) => ({ label: r._id, values: [Math.round(r.total)] })), href: '/daily-expenses',
        });
      }
    }
    if (about !== 'expenses') {
      const loans: any[] = await PersonalLoan.find({ userId: ctx.userId }).sort({ date: -1 }).select('type personName amount paidAmount payments status expectedReturnDate').lean();
      const open = loans
        .map((l) => {
          const paid = typeof l.paidAmount === 'number' && l.paidAmount > 0 ? l.paidAmount : (l.payments || []).reduce((n: number, p: any) => n + (p.amount || 0), 0);
          return { ...l, left: l.status === 'Settled' ? 0 : Math.max(0, l.amount - paid) };
        })
        .filter((l) => l.left > 0);
      const of = (type: string) => open.filter((l) => l.type === type);
      const total = (rows: any[]) => rows.reduce((n, l) => n + l.left, 0);
      data.you_still_owe = Math.round(total(of('Borrowed')));
      data.others_still_owe_you = Math.round(total(of('Lent')));
      blocks.push({
        type: 'figures', title: say(ctx, 'Loans', 'ধার'),
        items: [
          { label: say(ctx, 'They owe you', 'আপনি পাবেন'), value: bdt(total(of('Lent'))), note: say(ctx, `${of('Lent').length} people`, `${of('Lent').length} জনের কাছে`), href: '/daily-expenses' },
          { label: say(ctx, 'You owe', 'আপনার দিতে হবে'), value: bdt(total(of('Borrowed'))), note: say(ctx, `${of('Borrowed').length} people`, `${of('Borrowed').length} জনকে`), href: '/daily-expenses' },
        ],
      });
      if (open.length) {
        blocks.push({
          type: 'table', title: say(ctx, 'Still open', 'এখনো বাকি'), total: open.length, href: '/daily-expenses',
          columns: [{ label: say(ctx, 'Person', 'মানুষ') }, { label: say(ctx, 'Kind', 'ধরন') }, { label: say(ctx, 'Back by', 'ফেরতের তারিখ') }, { label: say(ctx, 'Left', 'বাকি'), right: true }],
          rows: open.slice(0, SHOWN).map((l) => ({
            cells: [l.personName, l.type === 'Lent' ? say(ctx, 'You lent', 'আপনি দিয়েছেন') : say(ctx, 'You borrowed', 'আপনি নিয়েছেন'), l.expectedReturnDate ? dueText(ctx, dayOf(l.expectedReturnDate)).text : '', bdt(l.left)],
          })),
        });
      }
    }
    return { data, blocks, next: [say(ctx, 'Add an expense', 'একটা খরচ যোগ করো')] };
  },
});
