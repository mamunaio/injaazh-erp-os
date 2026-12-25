/** Turning mail into words and back. No server code here: the page uses it too. */

/** Interpolates {{variable}} and {{variable|fallback}} placeholders safely. */
export function renderTemplateString(template: string, variables: Record<string, string | number | undefined | null>): string {
  if (!template) return '';
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*(?:\|([^}]*))?\}\}/g, (_match, key: string, fallback?: string) => {
    const val = variables[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') return String(val).trim();
    return fallback !== undefined ? fallback.trim() : '';
  });
}

/** Converts HTML into a clean plain-text fallback for better deliverability. */
export function htmlToPlainText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/li>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_m, url: string, label: string) => (label === url ? url : `${label} (${url})`))
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The small print under a mail: who writes and from where, and the way out. '' when there is nothing to say. */
export function mailFooter({ postalLine, unsubscribeUrl }: { postalLine?: string; unsubscribeUrl?: string }): string {
  const lines = [
    postalLine && escapeHtml(postalLine),
    unsubscribeUrl && `If you'd prefer not to receive further emails, you can <a href="${unsubscribeUrl}" style="color:#6b7280;text-decoration:underline;">unsubscribe here</a>.`,
  ].filter(Boolean);
  return lines.length
    ? `<div style="margin-top:28px;padding-top:12px;border-top:1px solid #e5e7eb;font-size:11px;color:#6b7280;font-family:Arial,sans-serif;">${lines.join('<br>')}</div>`
    : '';
}

const URL_IN_TEXT = /https?:\/\/[^\s<>"'`]+/gi;

/** Text cut into words and web addresses. A full stop or bracket after an address is not part of it. */
export function splitLinks(text: string): { text: string; href?: string }[] {
  const parts: { text: string; href?: string }[] = [];
  let at = 0;
  for (const m of text.matchAll(URL_IN_TEXT)) {
    let url = m[0].replace(/[.,;:!?*\]}]+$/, '');
    if (url.endsWith(')') && !url.includes('(')) url = url.replace(/\)+$/, '');
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    parts.push({ text: url, href: url });
    at = m.index + url.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

/** Typed words as the HTML of a mail: paragraphs, line breaks and links, nothing else. */
export function textToHtml(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((p) => {
      const inner = splitLinks(p)
        .map((x) => (x.href ? `<a href="${escapeHtml(x.href)}">${escapeHtml(x.text)}</a>` : escapeHtml(x.text)))
        .join('')
        .replace(/\n/g, '<br>');
      return `<p>${inner}</p>`;
    })
    .join('');
}

/** True when nothing is lost by showing or editing this HTML as plain words. */
export function isPlainHtml(html: string): boolean {
  const withoutLinks = (html || '').replace(/<a href="([^"]*)">\1<\/a>/gi, '');
  for (const [, tag, rest] of withoutLinks.matchAll(/<\/?([a-z][a-z0-9]*)\b([^>]*)>/gi)) {
    if (!['p', 'br', 'div'].includes(tag.toLowerCase()) || rest.replace('/', '').trim()) return false;
  }
  return true;
}

/** Where a mail program starts repeating the earlier mail. */
const QUOTE_STARTS = [
  /^[ \t]*(?:On|Am|Le|El|Il|Op)[ \t][^\n]{4,200}(?:\n[^\n]{0,120})?(?:wrote|schrieb|écrit|escribió|scritto|schreef)[ \t]*:[ \t]*$/m,
  /^[^\n<]{0,200}<[^\s<>]+@[^\s<>]+>[^\n]{0,60}(?:wrote|লিখেছেন|লিখেছে)[ \t]*:[ \t]*$/m,
  /^[ \t]*-{2,}[ \t]*(?:Original Message|Forwarded message)[ \t]*-{2,}/im,
  /^[ \t]*_{10,}[ \t]*\n+[ \t]*From:/m,
  /^[ \t]*From:[ \t][^\n]+\n[ \t]*(?:Sent|Date):[ \t][^\n]+\n[ \t]*To:[ \t]/m,
  /^>/m,
];

/** Splits a mail into what the person wrote and the earlier mail repeated under it. */
export function splitQuoted(text: string): { own: string; quoted: string } {
  const clean = (text || '').replace(/\r\n?/g, '\n').trim();
  const starts = QUOTE_STARTS.map((rule) => clean.search(rule)).filter((at) => at >= 0);
  if (!starts.length) return { own: clean, quoted: '' };
  const cut = Math.min(...starts);
  const own = clean.slice(0, cut).trim();
  const quoted = clean.slice(cut).trim();
  // Answers written between the quoted lines, or nothing but a quote: show all of it.
  const lines = quoted.split('\n');
  const first = lines.findIndex((l) => l.startsWith('>'));
  const answersInside = first >= 0 && lines.slice(first).some((l) => l.trim() && !l.startsWith('>'));
  return !own || answersInside ? { own: clean, quoted: '' } : { own, quoted };
}

export const snippetOf = (text: string) => splitQuoted(text).own.replace(/\s+/g, ' ').slice(0, 200);

/** The subject without Re: and Fwd:, which mail programs add in their own language. */
export const plainSubject = (subject: string) => (subject || '').replace(/^(?:\s*(?:re|fwd?|aw|wg|sv|antw)\s*(?:\[\d+\])?\s*:\s*)+/i, '').replace(/\s+/g, ' ').trim();
export const sameSubject = (a: string, b: string) => plainSubject(a).toLowerCase() === plainSubject(b).toLowerCase();
