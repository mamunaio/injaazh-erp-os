import { Parser } from 'htmlparser2';

/** What the lead finder needs from a page: its words line by line, its links and its structured data. */

export interface PageLink {
  href: string;
  /** The words people see on it, or its label for screen readers. */
  text: string;
  /** The few letters right behind it on the same line: editors sometimes cut a number in two. */
  tail: string;
  /** Something other than the address may react to a press. */
  scripted: boolean;
}

export interface PageContent {
  url: string;
  title: string;
  /** Visible words; every block of the page is a line of its own. */
  lines: string[];
  links: PageLink[];
  /** Parsed schema.org data. */
  data: unknown[];
  hasPhoneLayout: boolean;
  hasForm: boolean;
}

const BLOCKS = new Set(
  ('address article aside blockquote body br button dd div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr legend li main nav ol option p pre ' +
    'section table tbody td tfoot th thead title tr ul').split(' ')
);
const UNSEEN = new Set(['script', 'style', 'noscript', 'template', 'svg', 'textarea', 'select', 'title']);
const SCRIPTED = /^(on|jsaction|role|aria-controls|aria-haspopup|x-|@|v-|data-(toggle|target|bs-|elementor|action|popup|modal|lightbox))/;

export const tidy = (s: string) => s.replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ').replace(/[\u200b-\u200f\u2060\ufeff\ue000-\uf8ff]/g, '').replace(/\s+/g, ' ').trim();

/** Cloudflare shows people an address and robots only "[email protected]": the letters are mixed with a number. */
export function unhideMail(code: string): string {
  const key = parseInt(code.slice(0, 2), 16);
  let text = '';
  for (let i = 2; i + 1 < code.length; i += 2) text += String.fromCharCode(parseInt(code.slice(i, i + 2), 16) ^ key);
  return text.split('?')[0];
}

export function readHtml(html: string, url: string): PageContent {
  const page: PageContent = { url, title: '', lines: [], links: [], data: [], hasPhoneLayout: false, hasForm: false };
  const open: { name: string; unseen: boolean }[] = [];
  let line = '';
  let script = '';
  let inData = false;
  let unseen = 0;
  let link: PageLink | null = null;
  let label = '';
  let before: PageLink | null = null;

  const endLine = () => {
    const text = tidy(line);
    if (text) page.lines.push(text);
    line = '';
    before = null;
  };
  const endLink = () => {
    if (!link) return;
    link.text = tidy(link.text) || tidy(label);
    before = link;
    link = null;
  };

  const parser = new Parser(
    {
      onopentag(name, a) {
        const hides = UNSEEN.has(name) || 'hidden' in a || /display\s*:\s*none/i.test(a.style || '');
        const hiddenMail = a['data-cfemail'] ? unhideMail(a['data-cfemail']) : '';
        if (hiddenMail && !unseen) {
          line += hiddenMail;
          if (link) link.text += hiddenMail;
        }
        // The words inside stand for the address and would be read as text of the page.
        if (hides || hiddenMail) unseen++;
        open.push({ name, unseen: hides || Boolean(hiddenMail) });
        if (BLOCKS.has(name)) endLine();
        if (name === 'meta' && /^viewport$/i.test(a.name || '')) page.hasPhoneLayout = /width\s*=\s*device-width|initial-scale/i.test(a.content || '');
        else if (name === 'form') page.hasForm = true;
        else if (name === 'script') {
          inData = /ld\+json/i.test(a.type || '');
          script = '';
        } else if (name === 'img' && link && a.alt) label ||= a.alt;
        else if (name === 'a') {
          endLink();
          const coded = /\/cdn-cgi\/l\/email-protection#([a-f0-9]+)/i.exec(a.href || '');
          link = { href: coded ? `mailto:${unhideMail(coded[1])}` : hiddenMail ? `mailto:${hiddenMail}` : (a.href ?? '').trim(), text: '', tail: '', scripted: !('href' in a) || Object.keys(a).some((k) => SCRIPTED.test(k)) };
          label = a['aria-label'] || '';
          // A link nobody sees is neither wrong nor right.
          if (!unseen || (hiddenMail && unseen === 1)) page.links.push(link);
          if (hiddenMail) link.text = hiddenMail;
        }
      },
      ontext(text) {
        const at = open[open.length - 1]?.name;
        if (at === 'title') page.title += text;
        else if (at === 'script' && inData) script += text;
        if (unseen) return;
        line += text;
        if (link) link.text += text;
        else if (before && before.tail.length < 12) before.tail = (before.tail + text).slice(0, 12);
      },
      onclosetag(name) {
        if (name === 'script' && inData) {
          try {
            page.data.push(JSON.parse(script.trim()));
          } catch {
            // Broken data on the page tells us nothing.
          }
          inData = false;
        }
        const at = open.map((o) => o.name).lastIndexOf(name);
        if (at >= 0) for (const gone of open.splice(at)) if (gone.unseen) unseen--;
        if (BLOCKS.has(name)) endLine();
        if (name === 'a') endLink();
      },
    },
    { decodeEntities: true }
  );
  parser.write(html);
  parser.end();
  endLine();
  page.title = tidy(page.title);
  return page;
}
