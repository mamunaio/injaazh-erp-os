/**
 * What a client reads in an SEO report, and the rules around it. No database and no React in here,
 * so the page, the editor, the server and the tests all use the same code.
 */
import type { Paper } from './paper';

export interface ReportNumber {
  label: string;
  before: string;
  /** "Oct 28", "Oct 28 to Nov 24" */
  beforeWhen: string;
  now: string;
  nowWhen: string;
  /** Which way is good news for the client. */
  better: 'up' | 'down';
}

export interface ReportItem {
  title: string;
  detail: string;
  /** 2026-12-23, only for finished work. */
  date: string;
  link: string;
}

export interface ReportQuestion {
  id: string;
  title: string;
  detail: string;
  link: string;
  answer: string;
  answeredAt: string;
}

export interface ReportContent {
  summary: string;
  numbers: ReportNumber[];
  /** What the reader must know to read the numbers fairly. */
  numbersNote: string;
  done: ReportItem[];
  doing: ReportItem[];
  next: ReportItem[];
  questions: ReportQuestion[];
  sources: string;
}

export interface Delivery {
  channel: 'email' | 'whatsapp';
  to: string;
  at: string;
  by: string;
}

/** A published report as the client's page gets it. Nothing else of the project leaves the server. */
export interface ClientReport {
  id: string;
  reportId: string;
  title: string;
  date: string;
  content: ReportContent;
}

export interface ClientReportPage {
  slug: string;
  clientName: string;
  clientCompany: string;
  url: string;
  /** The paper size that is usual where the client is. */
  paper: Paper;
  reports: ClientReport[];
}

export const EMPTY_CONTENT: ReportContent = {
  summary: '',
  numbers: [],
  numbersNote: '',
  done: [],
  doing: [],
  next: [],
  questions: [],
  sources: '',
};

export const emptyNumber = (): ReportNumber => ({ label: '', before: '', beforeWhen: '', now: '', nowWhen: '', better: 'up' });
export const emptyItem = (): ReportItem => ({ title: '', detail: '', date: '', link: '' });
export const emptyQuestion = (id: string): ReportQuestion => ({ id, title: '', detail: '', link: '', answer: '', answeredAt: '' });

export const ANSWER_MAX = 2000;
const LIST_MAX = 100;

const text = (value: unknown, max: number) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim().slice(0, max) : '');
const list = (value: unknown): any[] => (Array.isArray(value) ? value.filter((v) => v && typeof v === 'object').slice(0, LIST_MAX) : []);

export const dayOnly = (value: unknown) => {
  const day = text(value, 40).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day)) ? day : '';
};

/** Only web addresses become links on the client's page. */
export function webLink(value: unknown): string {
  const raw = text(value, 1000);
  if (!/^https?:\/\//i.test(raw)) return '';
  try {
    return new URL(raw).toString();
  } catch {
    return '';
  }
}

const cleanItem = (v: any): ReportItem => ({ title: text(v.title, 300), detail: text(v.detail, 2000), date: dayOnly(v.date), link: webLink(v.link) });

/** Whatever comes from the browser or the database becomes a complete report without empty rows. */
export function cleanContent(input: unknown): ReportContent {
  const v = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const items = (value: unknown) => list(value).map(cleanItem).filter((i) => i.title);
  const used = new Set<string>();
  return {
    summary: text(v.summary, 6000),
    numbers: list(v.numbers)
      .map((n): ReportNumber => ({
        label: text(n.label, 200),
        before: text(n.before, 80),
        beforeWhen: text(n.beforeWhen, 80),
        now: text(n.now, 80),
        nowWhen: text(n.nowWhen, 80),
        better: n.better === 'down' ? 'down' : 'up',
      }))
      .filter((n) => n.label),
    numbersNote: text(v.numbersNote, 6000),
    done: items(v.done),
    doing: items(v.doing),
    next: items(v.next),
    questions: list(v.questions)
      .map((q, i): ReportQuestion => {
        let id = /^[\w-]{1,40}$/.test(String(q.id || '')) ? String(q.id) : `q${i + 1}`;
        while (used.has(id)) id = `${id}x`;
        used.add(id);
        return { id, title: text(q.title, 300), detail: text(q.detail, 2000), link: webLink(q.link), answer: text(q.answer, ANSWER_MAX), answeredAt: text(q.answeredAt, 40) };
      })
      .filter((q) => q.title),
    sources: text(v.sources, 2000),
  };
}

/** The answers belong to the client: whatever the editor sends, those on the server stay. */
export function keepAnswers(next: ReportContent, saved: ReportContent): ReportContent {
  const answers = new Map(saved.questions.map((q) => [q.id, q]));
  return {
    ...next,
    questions: next.questions.map((q) => ({ ...q, answer: answers.get(q.id)?.answer || '', answeredAt: answers.get(q.id)?.answeredAt || '' })),
  };
}

// ---------- Numbers ----------

export function firstNumber(value: string): number | null {
  const found = value.replace(/(\d),(?=\d{3})/g, '$1').match(/-?\d+(?:\.\d+)?/);
  return found ? Number(found[0]) : null;
}

export type Change = 'better' | 'worse' | 'same' | 'unknown';

export function changeOf(n: ReportNumber): Change {
  const a = firstNumber(n.before);
  const b = firstNumber(n.now);
  if (a === null || b === null) return 'unknown';
  // A few percent either way is chance, not a result to claim or to worry about.
  if (Math.abs(b - a) <= Math.abs(a) * 0.1) return 'same';
  return b > a === (n.better === 'up') ? 'better' : 'worse';
}

/** The headings on the client's page follow the figures, so a drop can never stand under "improved". */
export function numberGroups(numbers: ReportNumber[]): { title: string; numbers: ReportNumber[] }[] {
  const of = (...kinds: Change[]) => numbers.filter((n) => kinds.includes(changeOf(n)));
  return [
    { title: 'What has improved', numbers: of('better') },
    { title: 'What has not improved yet', numbers: of('worse', 'same') },
    { title: 'Other numbers', numbers: of('unknown') },
  ].filter((g) => g.numbers.length > 0);
}

/** For a typed or imported name: is a lower figure the good one? */
export const lowerIsBetter = (label: string) => /position|\bwait|seconds|\blcp\b|\bfcp\b|\btbt\b|\bcls\b|load time|error|lower is better/i.test(label);

// ---------- Before it goes out ----------

/** What has to be put right before a client may see it. */
export function publishProblems(title: string, c: ReportContent): string[] {
  const problems: string[] = [];
  if (!title.trim()) problems.push('Give the report a title.');
  if (!c.summary) problems.push('Write the summary. It is the first thing the client reads.');
  const open = c.numbers.filter((n) => !n.now);
  if (open.length > 0) {
    problems.push(`Fill in the figure under "Now", or remove the row: ${open.map((n) => n.label).join(', ')}.`);
  }
  return problems;
}

// ---------- Link and messages ----------

export const SHARE_KEY = /^[a-f0-9]{32}$/;

export const clientPath = (slug: string, key: string, reportId?: string) =>
  `/seo/${encodeURIComponent(slug)}/${key}${reportId ? `?report=${encodeURIComponent(reportId)}` : ''}`;

const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'there';

export function emailDraft(clientName: string, title: string, c: ReportContent, sender: string) {
  const asks = c.questions.filter((q) => !q.answer).length;
  const lines = [
    `Hi ${firstName(clientName)},`,
    'Your new website report is ready. It shows what we finished, what the numbers say and what comes next.',
    ...(asks > 0 ? [`There ${asks === 1 ? 'is one question' : `are ${asks} questions`} for you at the end. You can answer right on the page or reply to this email.`] : []),
    sender,
  ];
  return { subject: title, message: lines.join('\n\n') };
}

export function whatsappDraft(clientName: string, c: ReportContent, link: string) {
  const asks = c.questions.filter((q) => !q.answer).length;
  const ask = asks > 0 ? ` There ${asks === 1 ? 'is one question' : `are ${asks} questions`} for you at the end.` : '';
  return `Hi ${firstName(clientName)}, your new website report is ready. It shows what we finished, what the numbers say and what comes next.${ask}\n\n${link}`;
}

// ---------- A draft from the tasks in the workspace ----------

export function contentFromTasks(tasks: any[], opts: { summary?: string; next?: string } = {}): ReportContent {
  const pick = (status: string) => (Array.isArray(tasks) ? tasks : []).filter((t) => t?.status === status);
  const item = (t: any) => ({ title: t.task, detail: t.doneProposedAction, date: '', link: t.evidence });
  return cleanContent({
    summary: opts.summary,
    done: pick('Verified').map((t) => ({ ...item(t), date: t.completedDate })),
    doing: pick('In Progress').map(item),
    next: [...(opts.next ? [{ title: 'Next steps', detail: opts.next }] : []), ...pick('Pending').map(item)],
    questions: pick('Needs Approval').map((t) => ({ id: String(t.taskId || ''), title: t.task, detail: t.doneProposedAction })),
  });
}
