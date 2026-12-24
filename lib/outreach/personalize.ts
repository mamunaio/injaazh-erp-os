import { escapeHtml, htmlToPlainText, renderTemplateString, textToHtml } from './text';

/**
 * What a mail says to one person. The queue, the mailbox and the previews all use this, so what is
 * shown before sending is what goes out. No server code here: the page uses it too.
 */

export type Words = Record<string, string>;

export interface Addressee {
  email: string;
  name?: string;
  company?: string;
  variables?: Record<string, unknown> | null;
}

const plain = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** The person's name, or '' when only the name of the business is known: nobody is called "Avery Roofing". */
export function personName(name: unknown, company?: unknown): string {
  const value = plain(name);
  return value && value.toLowerCase() !== plain(company).toLowerCase() ? value : '';
}

/** Everything that can stand between {{ and }} for this person. */
export function wordsFor(person: Addressee): Words {
  const extra: Words = {};
  for (const [key, value] of Object.entries(person.variables || {})) extra[key] = plain(value);
  const company = plain(person.company) || extra.company || '';
  const name = personName(person.name, company) || personName(extra.name, company);
  return {
    ...extra,
    email: person.email,
    name,
    firstName: extra.firstName || name.split(' ')[0] || '',
    company,
  };
}

const hasMarkup = (body: string) => /<\/?[a-z][^>]*>/i.test(body);

/** The body as HTML. Typed words keep their line breaks, and details of a person are never read as HTML. */
export function renderBody(body: string, words: Words): string {
  if (!hasMarkup(body || '')) return textToHtml(renderTemplateString(body, words));
  return renderTemplateString(body, Object.fromEntries(Object.entries(words).map(([k, v]) => [k, escapeHtml(v)])));
}

export function renderStep(step: { subject: string; bodyHtml: string }, person: Addressee): { subject: string; html: string; text: string } {
  const words = wordsFor(person);
  const html = renderBody(step.bodyHtml, words);
  return { subject: renderTemplateString(step.subject, words).replace(/\s+/g, ' ').trim(), html, text: htmlToPlainText(html) };
}

const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_]+)\s*(?:\|([^}]*))?\}\}/g;

/** Placeholders with a slip in them, like {{gap your visibility}} or {name}. They would go out as they stand. */
export function brokenPlaceholders(steps: { subject: string; bodyHtml: string }[]): string[] {
  const rest = steps.map((s) => `${s.subject}\n${s.bodyHtml}`.replace(PLACEHOLDER, '')).join('\n');
  return [...new Set([...rest.matchAll(/\{\{[^{}\n]{0,60}\}{0,2}|\{\s*\w+\s*\}{1,2}|\}\}/g)].map((m) => m[0].trim()))];
}

/** Words that would leave a hole ("Hi ,") because they are empty and have no other text after a |. */
export function holesFor(steps: { subject: string; bodyHtml: string }[], words: Words): string[] {
  const text = steps.map((s) => `${s.subject} ${s.bodyHtml}`).join(' ');
  const holes = [...text.matchAll(PLACEHOLDER)].filter((m) => !m[2]?.trim() && !plain(words[m[1]])).map((m) => m[1]);
  return [...new Set(holes)];
}
