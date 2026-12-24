import { mayOpen, say, type Ctx } from '../context';
import type { ReadyQuestion } from '../types';
import { findLeads, leadDetails, leadReport } from './leads';
import { invoices, money, personalMoney } from './money';
import { outreach, proposals, requirements, roadmap, seo } from './papers';
import { searchAll, today } from './today';
import type { ReadTool } from './tool';
import { clients, marketplace, myTime, projects, tasks, teamHours } from './work';

const ALL: ReadTool[] = [
  today, tasks, findLeads, leadDetails, leadReport, projects, marketplace, clients, money, invoices, proposals,
  myTime, teamHours, outreach, requirements, seo, roadmap, personalMoney, searchAll,
];

/** What this role may look up: exactly the pages it can open. */
export const readToolsFor = (ctx: Pick<Ctx, 'role'>): ReadTool[] => ALL.filter((t) => mayOpen(ctx, t.page));

interface Ready {
  id: string;
  en: string;
  bn: string;
  use: { tool: string; args?: Record<string, unknown> }[];
  /** Words that point to this when no AI is there to understand the question. */
  words: RegExp;
}

/** Questions that the ERP answers by itself: at once, without an AI, and without anything leaving the ERP. */
const READY: Ready[] = [
  { id: 'today', en: 'What needs me today?', bn: 'আজ কী কী করতে হবে?', use: [{ tool: 'today' }], words: /today|urgent|overview|summary|priorit|আজ|জরুরি|সারসংক্ষেপ|\baj(ke|ker)?\b/i },
  { id: 'follow-up', en: 'Who should I follow up with?', bn: 'কাকে কাকে follow-up করব?', use: [{ tool: 'find_leads', args: { write_today: true } }, { tool: 'find_leads', args: { due: 'due' } }], words: /follow.?up|contact|write to|linkedin|ফলো|যোগাযোগ|লিঙ্কডইন/i },
  { id: 'leads', en: 'How are the leads doing?', bn: 'লিডের অবস্থা কী?', use: [{ tool: 'lead_report' }], words: /leads?\b|prospect|funnel|লিড|প্রসপেক্ট/i },
  { id: 'money', en: 'How is the money this month?', bn: 'এই মাসে আয়-খরচ কত?', use: [{ tool: 'money' }], words: /money|income|revenue|profit|expense|financ|earn|cash|আয়|আয়|লাভ|টাকা|খরচ|ব্যয়|\btaka\b/i },
  { id: 'invoices', en: 'Which invoices are not paid?', bn: 'কোন ইনভয়েসের টাকা বাকি?', use: [{ tool: 'invoices' }], words: /invoice|unpaid|ইনভয়েস|ইনভয়েস|বিল/i },
  { id: 'projects', en: 'Where do the projects stand?', bn: 'প্রজেক্টগুলো কোথায় আছে?', use: [{ tool: 'projects' }], words: /project|deadline|প্রজেক্ট|প্রকল্প|ডেডলাইন/i },
  { id: 'marketplace', en: 'What is waiting on the marketplaces?', bn: 'মার্কেটপ্লেসে কী বাকি?', use: [{ tool: 'marketplace' }], words: /marketplace|milestone|upwork|fiverr|freelancer|মার্কেটপ্লেস|মাইলস্টোন/i },
  { id: 'proposals', en: 'Which proposals wait for an answer?', bn: 'কোন প্রপোজালের উত্তর আসেনি?', use: [{ tool: 'proposals' }], words: /proposal|win rate|প্রপোজাল/i },
  { id: 'time', en: 'How much did I work this week?', bn: 'এই সপ্তাহে কত সময় কাজ করেছি?', use: [{ tool: 'my_time' }], words: /hours?|timesheet|timer|time log|billable|সময়|সময়|ঘণ্টা|টাইমার/i },
  { id: 'team', en: 'Who is working now?', bn: 'টিমে এখন কে কাজ করছে?', use: [{ tool: 'team_time' }], words: /team|who is working|টিম/i },
  { id: 'my-money', en: 'My own expenses this month', bn: 'এই মাসে আমার নিজের খরচ', use: [{ tool: 'personal_money' }], words: /my (own )?(expense|spend|loan|debt)|personal|loan|নিজের খরচ|আমার খরচ|ধার|লোন/i },
  { id: 'tasks', en: 'Show my tasks', bn: 'আমার টাস্ক দেখাও', use: [{ tool: 'my_tasks' }], words: /tasks?\b|to.?do|টাস্ক|কাজ/i },
  { id: 'emails', en: 'How do the email campaigns do?', bn: 'ইমেইল campaign কেমন চলছে?', use: [{ tool: 'email_campaigns' }], words: /campaign|outreach|bounce|ক্যাম্পেইন/i },
  { id: 'requirements', en: 'Requirements documents', bn: 'Requirements ডকুমেন্ট', use: [{ tool: 'requirements' }], words: /requirement|রিকোয়ারমেন্ট/i },
  { id: 'seo', en: 'Where does the SEO work stand?', bn: 'SEO-র কাজ কোথায়?', use: [{ tool: 'seo_projects' }], words: /\bseo\b|keyword|এসইও/i },
  { id: 'roadmap', en: 'Our roadmap', bn: 'আমাদের রোডম্যাপ', use: [{ tool: 'roadmap' }], words: /roadmap|রোডম্যাপ/i },
];

const readyFor = (ctx: Pick<Ctx, 'role'>) => {
  const names = new Set(readToolsFor(ctx).map((t) => t.name));
  return READY.filter((r) => r.use.every((u) => names.has(u.tool)));
};

/** The first ones, for the empty chat. */
export const readyQuestions = (ctx: Ctx): ReadyQuestion[] => readyFor(ctx).slice(0, 8).map((r) => ({ id: r.id, label: say(ctx, r.en, r.bn) }));

export function readyById(ctx: Ctx, id: string) {
  const r = readyFor(ctx).find((x) => x.id === id);
  return r && { text: say(ctx, r.en, r.bn), use: r.use };
}

/** Best guess at what a question is about, for when no AI can read it. */
export function guess(ctx: Ctx, question: string): Ready['use'] {
  const hits = readyFor(ctx).filter((r) => r.words.test(question));
  // "projects due today" is about the projects first.
  const special = hits.filter((r) => r.id !== 'today' && r.id !== 'tasks');
  return (special.length ? special : hits).slice(0, 3).flatMap((r) => r.use);
}
