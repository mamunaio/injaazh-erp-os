import { cleanContent, dayOnly, firstNumber, lowerIsBetter, type ReportContent, type ReportItem, type ReportNumber } from './report';
import type { Cell, Sheet } from './xlsxCells';

/** What a file gave: a draft for the editor, and what the person has to know about it. */
export interface ReadResult {
  title: string;
  /** 2026-12-25, or empty when the file has no date. */
  date: string;
  content: ReportContent;
  notes: string[];
}

export class NothingFound extends Error {}

const lower = (s: string) => s.toLowerCase().trim();
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Excel keeps a day as a number: 46014 is Dec 23, 2025. */
export function sheetDay(value: string): string {
  if (/^\d{5}(\.\d+)?$/.test(value)) return new Date(Math.round((Math.floor(Number(value)) - 25569) * 86_400_000)).toISOString().slice(0, 10);
  if (dayOnly(value)) return dayOnly(value);
  const parsed = /\d{4}/.test(value) ? Date.parse(`${value} UTC`) : NaN;
  return Number.isNaN(parsed) ? '' : new Date(parsed).toISOString().slice(0, 10);
}

// ---------- The tracker ----------

/** Finds the row with these column names and gives the rows under it, by name. */
function table(sheet: Sheet, wanted: RegExp[]): Record<number, Cell>[] | null {
  const at = sheet.rows.findIndex((row) => wanted.every((w) => row.some((c) => w.test(c.text))));
  if (at < 0) return null;
  const columns = wanted.map((w) => sheet.rows[at].findIndex((c) => w.test(c.text)));
  return sheet.rows.slice(at + 1).map((row) => Object.fromEntries(columns.map((c, i) => [i, row[c] || { text: '', link: '' }])));
}

const optional = (sheet: Sheet, head: RegExp[], extra: RegExp[]) => {
  for (let n = extra.length; n >= 0; n--) {
    const rows = table(sheet, [...head, ...extra.slice(0, n)]);
    if (rows) return rows;
  }
  return null;
};

type Group = 'done' | 'doing' | 'next' | 'questions';
const groupOf = (status: string): Group | null => {
  const s = lower(status);
  if (/^(done|finished|completed|verified|live)$/.test(s)) return 'done';
  if (/^(in progress|working|working on( it| now)?|doing)$/.test(s)) return 'doing';
  if (/^(next|coming next|planned|pending|ready)$/.test(s)) return 'next';
  if (/answer|awaiting client|needs approval|question/.test(s)) return 'questions';
  return null;
};

/** The start values worth showing to a client, in words a client uses. The others stay in the tracker. */
const START_VALUES: { platform: RegExp; metric: RegExp; scope?: RegExp; label: string }[] = [
  { platform: /pagespeed/i, metric: /^performance$/i, scope: /mobile/i, label: 'Phone speed score (out of 100)' },
  { platform: /pagespeed/i, metric: /^lcp$/i, scope: /mobile/i, label: 'Wait for the main content on a phone, in seconds' },
  { platform: /pagespeed/i, metric: /^performance$/i, scope: /desktop/i, label: 'Computer speed score (out of 100)' },
  { platform: /^gsc|search console/i, metric: /^(organic )?clicks$/i, label: 'Clicks from Google search' },
  { platform: /^gsc|search console/i, metric: /^impressions$/i, label: 'Times shown in Google search' },
  { platform: /^gsc|search console/i, metric: /^average position$/i, label: 'Average position in Google (lower is better)' },
  { platform: /^gbp|business profile/i, metric: /^profile views$/i, label: 'Google Business Profile views' },
  { platform: /^gbp|business profile/i, metric: /^calls$/i, label: 'Calls from the Google Business Profile' },
  { platform: /^gbp|business profile/i, metric: /^website clicks$/i, label: 'Website clicks from the Google Business Profile' },
];

const tidyFigure = (v: string) => (/^-?\d+\.\d+$/.test(v) ? String(Math.round(Number(v) * 100) / 100) : v);
/** "28 Oct 2026 13:49 GMT+6 / Mobile" is Oct 28, 2026: clients here read American dates. */
const dayInScope = (scope: string) => {
  const day = sheetDay(scope.match(/\d{1,2} [A-Z][a-z]{2,8} \d{4}|[A-Z][a-z]{2,8} \d{1,2}, \d{4}/)?.[0] || '');
  return day && new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
};

function startValues(sheets: Sheet[]): ReportNumber[] {
  for (const sheet of sheets) {
    const rows = table(sheet, [/^platform$/i, /^period/i, /^metric$/i, /^value$/i]);
    if (!rows) continue;
    let testDay = '';
    const seen = rows.map((r) => {
      const scope = r[1].text;
      // "Same test / Mobile" belongs to the day named in the row above it.
      testDay = dayInScope(scope) || (/^same/i.test(scope) ? testDay : '');
      return { platform: r[0].text, scope, metric: r[2].text, value: r[3].text, when: testDay || scope.split(' / ')[0].trim() };
    });
    return START_VALUES.flatMap(({ platform, metric, scope, label }) => {
      const hit = seen.find((r) => platform.test(r.platform) && metric.test(r.metric) && (!scope || scope.test(r.scope)) && r.value);
      return hit ? [{ label, before: tidyFigure(hit.value), beforeWhen: hit.when, now: '', nowWhen: '', better: lowerIsBetter(label) ? ('down' as const) : ('up' as const) }] : [];
    });
  }
  return [];
}

/** A sheet of its own with Before and Now wins over the start values. */
function beforeAndNow(sheets: Sheet[]): ReportNumber[] {
  for (const sheet of sheets) {
    const rows = table(sheet, [/^(measure|metric|number|what)$/i, /^before$/i, /^now$/i]);
    if (!rows) continue;
    const whenRows = optional(sheet, [/^(measure|metric|number|what)$/i], [/^before (date|when|period)$/i, /^now (date|when|period)$/i]);
    return rows
      .map((r, i) => ({
        label: r[0].text,
        before: tidyFigure(r[1].text),
        beforeWhen: whenRows?.[i]?.[1]?.text || '',
        now: tidyFigure(r[2].text),
        nowWhen: whenRows?.[i]?.[2]?.text || '',
        better: lowerIsBetter(r[0].text) ? ('down' as const) : ('up' as const),
      }))
      .filter((n) => n.label);
  }
  return [];
}

/** `finishedAfter` leaves out work the client has already read about in an earlier report. */
export function readTracker(sheets: Sheet[], finishedAfter = ''): ReadResult {
  const head = [/^status$/i, /^(what|task|subtask|item)$/i];
  const extra = [/^(details?|description|action and evidence)$/i, /^(finished|done on|completed( date)?|date)$/i, /^(see it|link|url|page|target url or platform)$/i];
  let best: { rows: Record<number, Cell>[]; hits: number } | null = null;
  // The sheet made for the client has "What" and "Details"; the working lists come second.
  const byFit = [...sheets].sort((a, b) => Number(/status/i.test(b.name)) - Number(/status/i.test(a.name)));
  for (const sheet of byFit) {
    const rows = optional(sheet, head, extra);
    const hits = rows?.filter((r) => groupOf(r[0].text) && r[1].text).length || 0;
    if (rows && hits > 0) {
      best = { rows, hits };
      break;
    }
  }
  const measured = beforeAndNow(sheets);
  const numbers = measured.length > 0 ? measured : startValues(sheets);
  if (!best && numbers.length === 0) {
    throw new NothingFound('No list of work was found. The sheet needs a row with the headings Status and What.');
  }

  const groups: Record<Group, ReportItem[]> = { done: [], doing: [], next: [], questions: [] };
  let earlier = 0;
  let linkWords = 0;
  for (const r of best?.rows || []) {
    const group = groupOf(r[0].text);
    if (!group || !r[1].text) continue;
    const date = group === 'done' ? sheetDay(r[3]?.text || '') : '';
    if (group === 'done' && finishedAfter && date && date <= finishedAfter) {
      earlier++;
      continue;
    }
    const link = r[4]?.link || r[4]?.text || '';
    if (link && !/^https?:/i.test(link)) linkWords++;
    groups[group].push({ title: r[1].text, detail: r[2]?.text || '', date, link });
  }

  const content = cleanContent({ ...groups, numbers });
  const notes = [
    `Read ${count(content.done.length, 'finished item')}, ${content.doing.length} in progress, ${content.next.length} coming next and ${count(content.questions.length, 'question')}.`,
  ];
  if (earlier > 0) notes.push(`${count(earlier, 'item')} finished on or before ${finishedAfter} left out.`);
  const open = content.numbers.filter((n) => !n.now).length;
  if (open > 0) notes.push(`${count(open, 'number')} came with a start value only. Fill in "Now" with the same length of time, or remove the row.`);
  if (linkWords > 0) notes.push(`${count(linkWords, 'link')} did not come with the file. Add the addresses you want the client to open.`);
  return { title: '', date: '', content, notes };
}

// ---------- A finished report, written elsewhere and saved as Markdown ----------

const LINK = /\[([^\]]*)\]\((\S+?)\)/;
const plain = (s: string) => s.replace(new RegExp(LINK, 'g'), '$1').replace(/\*\*|__|`/g, '').replace(/\\([\\*_[\]()#.])/g, '$1').trim();
const isRow = (line: string) => /^\s*\|.*\|\s*$/.test(line);
const cells = (line: string) => line.trim().slice(1, -1).split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, '|').trim());

/** "48 on Oct 28" is 48, measured on Oct 28. */
function figure(cell: string, heading: string): [string, string] {
  const value = plain(cell);
  const m = value.match(/^(.*?\d\S*(?: \w+)?)\s+(?:on|in)\s+(.+)$/);
  if (m) return [m[1], m[2]];
  return [value, /^(before|now|after|then|today)$/i.test(heading) ? '' : plain(heading)];
}

/** "1. **Photo rights:** which is right?" is a title and its text. */
function listItem(line: string): ReportItem {
  const body = line.replace(/^\s*(?:[-*]|\d+[.)])\s+/, '');
  const m = body.match(/^\*\*(.+?)\*\*\s*(.*)$/);
  const link = body.match(LINK)?.[2] || '';
  // The text gets a line of its own, so it starts with a capital there.
  const detail = m ? plain(m[2]).replace(/^\p{Ll}/u, (c) => c.toUpperCase()) : '';
  return { title: plain(m ? m[1] : body).replace(/[.:]$/, ''), detail, date: '', link };
}

export function readMarkdown(source: string): ReadResult {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const title = plain(lines.find((l) => /^#\s/.test(l))?.replace(/^#\s+/, '') || '');
  const parts: { heading: string; lines: string[] }[] = [{ heading: '', lines: [] }];
  for (const line of lines) {
    if (/^#\s/.test(line)) continue;
    const heading = line.match(/^#{2,3}\s+(.+)/);
    if (heading) parts.push({ heading: plain(heading[1]), lines: [] });
    else parts[parts.length - 1].lines.push(line);
  }

  const draft = { summary: '', numbers: [] as ReportNumber[], numbersNote: '', done: [] as ReportItem[], doing: [] as ReportItem[], next: [] as ReportItem[], questions: [] as ReportItem[], sources: '' };
  const note: string[] = [];
  let date = '';

  for (const part of parts) {
    const table = part.lines.filter(isRow).map(cells);
    const headings = table[0] || [];
    const body = table.slice(1).filter((r) => !r.every((c) => /^:?-+:?$/.test(c)));
    const items = part.lines.filter((l) => /^\s*(?:[-*]|\d+[.)])\s+/.test(l));
    let prose = part.lines.filter((l) => !isRow(l) && !items.includes(l)).join('\n').split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
    const source = prose.find((p) => /^\**sources?:/i.test(p));
    if (source) {
      draft.sources = plain(source).replace(/^sources?:\s*/i, '');
      prose = prose.filter((p) => p !== source);
    }

    if (!part.heading) {
      // The line under the title: "Dec 25, 2026 · @Someone"
      const dated = prose.findIndex((p, i) => i < 2 && p.length < 90 && /^([A-Z][a-z]{2,8}\.? \d{1,2}, \d{4}|\d{4}-\d{2}-\d{2})/.test(p));
      if (dated >= 0) date = sheetDay(prose.splice(dated, 1)[0].match(/^([A-Z][a-z]{2,8}\.? \d{1,2}, \d{4}|\d{4}-\d{2}-\d{2})/)![0].replace('.', ''));
      draft.summary = [...prose, ...items].join('\n\n');
    } else if (/question/i.test(part.heading)) {
      draft.questions.push(...items.map(listItem));
    } else if (/\bnext\b|coming/i.test(part.heading) && items.length > 0) {
      draft.next.push(...items.map(listItem));
    } else if (headings.length >= 3 && body.some((r) => r.slice(1).some((c) => firstNumber(c) !== null))) {
      for (const r of body) {
        const [before, beforeWhen] = figure(r[1] || '', headings[1]);
        const [now, nowWhen] = figure(r[2] || '', headings[2]);
        draft.numbers.push({ label: plain(r[0]), before, beforeWhen, now, nowWhen, better: lowerIsBetter(r[0]) ? 'down' : 'up' });
      }
      note.push(...prose, ...(items.length > 0 ? [items.join('\n')] : []));
    } else if (/finished|\bdone\b|completed|\bwork\b/i.test(part.heading) && !/progress|working/i.test(part.heading)) {
      draft.done.push(...body.map((r) => ({ title: plain(r[0]), detail: '', date: sheetDay(plain(r.find((c) => sheetDay(plain(c))) || '')), link: r.join(' ').match(LINK)?.[2] || '' })), ...items.map(listItem));
    } else if (/progress|working/i.test(part.heading)) {
      draft.doing.push(...items.map(listItem));
    } else {
      note.push(...prose, ...(items.length > 0 ? [items.join('\n')] : []));
    }
  }
  draft.numbersNote = note.join('\n\n');

  const content = cleanContent({ ...draft, questions: draft.questions.map((q, i) => ({ ...q, id: `q${i + 1}` })) });
  if (!content.summary && content.numbers.length === 0 && content.done.length === 0) {
    throw new NothingFound('No report was found in this file. It needs a title, a summary and headings such as "Finished work" and "What comes next".');
  }
  return {
    title,
    date,
    content,
    notes: [
      `Read the summary, ${count(content.numbers.length, 'number')}, ${count(content.done.length, 'finished item')}, ${count(content.next.length, 'next step')} and ${count(content.questions.length, 'question')}. Read it once against the original.`,
    ],
  };
}
