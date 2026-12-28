import { tenDigits } from './overture';
import type { PageContent, PageLink } from './html';

/**
 * Problems of a website that its owner can see in a minute, strongest first. "No chatbot" and the like
 * are left out on purpose: they are opinions, and nearly every site has them. `sure` means that the page
 * itself proves the claim; the rest is worth a look by a person before anyone writes about it.
 */

export interface SiteProblem {
  code: string;
  points: number;
  sure: boolean;
  /** One sentence that can go into a mail as it stands. */
  detail: string;
  /** What to check first, when the claim is not proven. */
  check?: string;
  url: string;
}

const PLACEHOLDER_MAIL =
  /@(?:mysite|mywebsite|yoursite|yourwebsite|yourdomain|your-domain|yourcompany|domain|company|website|site|sample|test)\.[a-z]+$|@example\.|^(?:your\.?(?:name|email)|youremail|email|name|user(?:name)?|someone|john\.?doe|jane\.?doe)@/i;
const MAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const MAIL_IN_TEXT = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const PHONE_IN_TEXT = /(?:\+?1[\s.-]?)?\(?\b[2-9]\d{2}\)?[\s.–-]{0,3}\d{3}[\s.–-]{0,2}\d{4}\b/g;

const pretty = (digits: string) => `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
const place = (page: PageContent, home: string) => (samePage(page.url, home) ? 'On the home page' : `On the ${pageName(page.url)} page`);
const samePage = (a: string, b: string) => new URL(a).pathname.replace(/\/+$/, '') === new URL(b).pathname.replace(/\/+$/, '');

/** "/contact-us.html" reads as "contact us". */
export function pageName(url: string): string {
  const last = new URL(url).pathname.split('/').filter(Boolean).pop() || 'home';
  return decodeURIComponentSafe(last).replace(/\.\w+$/, '').replace(/[-_+]+/g, ' ').trim().toLowerCase() || 'home';
}
function decodeURIComponentSafe(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const letters = (s: string) => s.replace(/&#0*(\d{2,3});/g, (_, n) => String.fromCharCode(Number(n)));
const target = (href: string) => decodeURIComponentSafe(letters(href).replace(/^\s*(?:mailto|tel|callto|sms)\s*:/i, '').split('?')[0]).trim();

function mailLinks(page: PageContent, home: string): SiteProblem[] {
  const found: SiteProblem[] = [];
  for (const link of page.links) {
    if (!/^\s*mailto\s*:/i.test(link.href)) continue;
    const to = target(link.href).toLowerCase();
    // Share buttons have no address on purpose.
    if (!to && /[?&](?:subject|body)=/i.test(link.href)) continue;
    const seen = (link.text.match(MAIL_IN_TEXT) || []).map((m) => m.toLowerCase().replace(/\.$/, ''));
    const where = place(page, home);
    const add = (points: number, sure: boolean, detail: string, check?: string) => found.push({ code: 'mail_link', points, sure, detail, check, url: page.url });
    const first = to.split(/[,;]/)[0].trim();
    if (!first) {
      if (/[a-z0-9]/i.test(link.text)) add(30, true, `${where}, "${link.text.slice(0, 60)}" opens an email without any address.`);
    } else if (PLACEHOLDER_MAIL.test(first) && !seen.includes(first)) {
      add(40, true, `${where}, ${seen[0] ? `the email shows ${seen[0]} but the link` : `"${link.text.slice(0, 60) || 'the email button'}"`} writes to ${first}, an address left over from the template.`);
    } else if (!MAIL.test(first)) {
      add(40, true, `${where}, the email link says "${first}", which is not a complete address, so a mail from it cannot arrive.`);
    } else if (seen.length && !seen.includes(first)) {
      const typing = nearlySame(seen[0], first);
      add(typing ? 40 : 35, typing, `${where}, the email shows ${seen[0]} but the link writes to ${first}.`, typing ? undefined : `Ask or check whether ${first} is theirs too.`);
    }
  }
  return found;
}

/** Two addresses that differ by one or two letters: one of them is a typing mistake. */
export function nearlySame(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 2) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] > 0 && row[b.length] <= 2;
}

const FAKE_PHONE = /^(?:(\d)\1{9}|1?234567890|123\d{7}|\d{3}555(?:1234|5555)|0\d+)$/;

function phoneLinks(page: PageContent, home: string, listed: string, allSeen: Set<string>): SiteProblem[] {
  const found: SiteProblem[] = [];
  for (const link of page.links) {
    if (!/^\s*(?:tel|callto)\s*:/i.test(link.href)) continue;
    const raw = target(link.href);
    const digits = raw.replace(/(?:ext|x|,|;|p).*$/i, '').replace(/\D/g, '');
    const to = tenDigits(digits);
    const numbers = link.text.match(PHONE_IN_TEXT) || (/\d{3}/.test(link.text) ? (link.text + link.tail).match(PHONE_IN_TEXT) : null) || [];
    const seen = numbers.map(tenDigits).filter(Boolean);
    const words = link.text.slice(0, 60);
    const where = place(page, home);
    const add = (points: number, sure: boolean, detail: string, check?: string) => found.push({ code: 'phone_link', points, sure, detail, check, url: page.url });
    if (!digits && !/[a-z]{3}/i.test(raw)) {
      // Often the button on top works and only the number itself is dead.
      const others = page.links.some((l) => /^tel:/i.test(l.href) && target(l.href).replace(/\D/g, '').length >= 10);
      if (/[a-z0-9]/i.test(words)) add(others ? 30 : 40, true, `${where}, pressing "${words}" calls nobody, because there is no phone number behind it.`);
    } else if (FAKE_PHONE.test(digits) && !seen.includes(to)) {
      add(40, true, `${where}, ${seen[0] ? `the phone shows ${pretty(seen[0])} but the link` : `"${words || 'the call button'}"`} dials ${raw}, a number left over from the template.`);
    } else if (seen.length && to && !seen.includes(to)) {
      // The other number may be theirs too, above all when it stands somewhere on the site.
      add(allSeen.has(to) ? 25 : 35, false, `${where}, the phone shows ${pretty(seen[0])} but the link dials ${pretty(to)}.`, `Check whether ${pretty(to)} is theirs too.`);
    } else if (seen.length && digits && digits.length < 10 && !/[a-z]/i.test(raw)) {
      add(35, true, `${where}, the call link${seen[0] ? ` under ${pretty(seen[0])}` : ''} dials ${raw}, which is not a complete number.`);
    } else if (to && listed && to !== listed && !seen.length && !allSeen.has(to) && allSeen.has(listed)) {
      add(20, false, `${where}, "${words || 'the call button'}" dials ${pretty(to)}, while the number on the site is ${pretty(listed)}.`, `Check whether ${pretty(to)} is theirs too.`);
    }
  }
  return found;
}

/** Words that website builders put there until the owner writes their own. */
const TEMPLATE_WORDS: [RegExp, string][] = [
  [/lorem ipsum|dolor sit amet/i, 'filler text in Latin ("Lorem ipsum")'],
  [/500 Terry Fran[a-z]+ (?:St|Street|Ave)/i, "the template's sample address, 500 Terry Francine Street"],
  [/\b(?:info|email|mail|contact)@(?:mysite|example|yoursite|yourdomain|domain)\.com\b/i, "the template's sample email address"],
  [/\b(?:123|\(123\))[\s.-]?456[\s.-]?7890\b/, "the template's sample phone number, 123-456-7890"],
  [/\binsert (?:a |an |your )?[\w\s]{0,30}\bhere\b/i, 'a note for the person who builds the site'],
  [/this is (?:a |your )?(?:sample|example|default|dummy|placeholder) (?:text|page|paragraph|content|description)|i['’]?m a paragraph\.? click here|click here to (?:add|edit) (?:your own )?text|(?:add|enter|edit|replace|put) (?:your|this) (?:own )?(?:text|content|title|tagline|heading|description) here|your (?:text|content|title|tagline|heading) (?:goes )?here|double[- ]click to edit|add a (?:short )?(?:description|subheading|title) (?:here|to)|use this (?:space|area|text) to (?:tell|describe|add|share)/i, 'text from the template that asks the owner to write something'],
  [/\[(?:your|company|business|insert|city)\b[^\]]{0,30}\]|\{\{\s*[\w.]+\s*\}\}/i, 'a gap in brackets that was never filled in'],
  [/hello world!?\s*welcome to wordpress|just another wordpress site|mr\.? wordpress/i, "WordPress's sample text"],
];

function templateWords(page: PageContent, home: string): SiteProblem[] {
  for (const line of page.lines) {
    for (const [pattern, what] of TEMPLATE_WORDS) {
      const hit = pattern.exec(line);
      if (!hit) continue;
      const at = Math.max(0, hit.index - 20);
      const quote = line.slice(at, at + 90).trim();
      return [{ code: 'template_text', points: 35, sure: true, detail: `${place(page, home)}, visitors can read ${what}: "${quote}${line.length > at + 90 ? '…' : ''}"`, url: page.url }];
    }
  }
  return [];
}

function oldNews(page: PageContent, home: string, year: number): SiteProblem[] {
  const found: SiteProblem[] = [];
  for (const line of page.lines) {
    const offer = /\b(?:special|offer|sale|discount|promo(?:tion)?|coupon|expires?|valid (?:until|through|thru)|book (?:by|before))\b/i.test(line) && line.length < 220;
    const years = [...line.matchAll(/\b(20[0-3]\d)\b/g)].map((m) => Number(m[1]));
    if (offer && years.length && Math.max(...years) < year && !/©|copyright|since|founded|established|award|best of|winner/i.test(line)) {
      found.push({ code: 'old_offer', points: 25, sure: false, detail: `${place(page, home)}, an offer from ${Math.max(...years)} is still up: "${line.slice(0, 90)}"`, check: 'Read the offer: the year may mean something else.', url: page.url });
      break;
    }
  }
  if (samePage(page.url, home)) {
    const footer = page.lines.map((l) => /(?:©|\(c\)|copyright)[^\d]{0,40}((?:19|20)\d{2})(?:\s*[-–—]\s*((?:19|20)\d{2}))?/i.exec(l)).filter(Boolean) as RegExpExecArray[];
    const newest = Math.max(0, ...footer.map((m) => Number(m[2] || m[1])));
    if (newest && newest <= year - 3) {
      found.push({ code: 'old_year', points: 10, sure: true, detail: `The bottom of the home page still says ${newest}.`, url: page.url });
    }
  }
  return found;
}

/** Profiles of the website builder itself: its icons were never changed. */
const BUILDER_PROFILE =
  /^https?:\/\/(?:www\.)?(?:facebook|twitter|x|instagram|linkedin|youtube|pinterest|plus\.google)\.com\/(?:company\/|user\/|channel\/)?(wix(?:com|studio)?|squarespace|weebly|godaddy|wordpress(?:com|dotcom)?|elegantthemes|elementor|duda|yourpage|yourprofile|your-?(?:page|name|username|company)|username|#)?\/?(?:[?#].*)?$/i;

function socialLinks(page: PageContent, home: string): SiteProblem[] {
  for (const link of page.links) {
    const m = BUILDER_PROFILE.exec(link.href);
    if (!m) continue;
    const site = /facebook|twitter|instagram|linkedin|youtube|pinterest|x\.com|google/i.exec(link.href)![0].toLowerCase().replace('x.com', 'X');
    const name = site === 'linkedin' ? 'LinkedIn' : site === 'youtube' ? 'YouTube' : site.replace(/^./, (c) => c.toUpperCase());
    return [{ code: 'social_link', points: 25, sure: true, detail: `${place(page, home)}, the ${name} button opens ${m[1] ? `the page of "${m[1]}"` : `the front page of ${name}`}, not the business's own page.`, url: page.url }];
  }
  return [];
}

const KEY_BUTTON = /^(?:contact(?: us)?|get (?:a |my |your )?(?:free )?(?:quote|estimate)|(?:free |request (?:a |an )?(?:free )?)(?:quote|estimate|consultation)|call (?:us )?(?:now|today)?|book (?:now|online|an appointment)|schedule (?:now|service|an? \w+)|email us)$/i;

function deadButtons(page: PageContent, home: string): SiteProblem[] {
  const dead = page.links.filter((l) => /^(?:#|javascript:\s*(?:void\(0\))?;?)?$/i.test(l.href) && KEY_BUTTON.test(l.text));
  if (!dead.length) return [];
  // When the same button works elsewhere on the page, this one is probably part of a menu.
  const works = (d: PageLink) => page.links.some((l) => l !== d && l.text.toLowerCase() === d.text.toLowerCase() && l.href.length > 1 && !/^javascript/i.test(l.href));
  const [first] = dead.filter((d) => !works(d));
  if (!first) return [];
  return [{ code: 'dead_button', points: 25, sure: false, detail: `${place(page, home)}, the "${first.text}" button leads nowhere.`, check: 'Press the button once: some open a form without having an address.', url: page.url }];
}

/** Problems that can be read from the pages themselves. The first page is the home page. */
export function problemsOnPages(pages: PageContent[], listedPhone: string, forPhones: boolean, year = new Date().getFullYear()): SiteProblem[] {
  if (!pages.length) return [];
  const home = pages[0].url;
  const allSeen = new Set(pages.flatMap((p) => p.lines.flatMap((l) => (l.match(PHONE_IN_TEXT) || []).map(tenDigits))));
  const found = pages.flatMap((p) => [
    ...mailLinks(p, home), ...phoneLinks(p, home, tenDigits(listedPhone), allSeen), ...templateWords(p, home), ...oldNews(p, home, year), ...socialLinks(p, home), ...deadButtons(p, home),
  ]);
  if (!forPhones && pages[0].lines.join(' ').length > 200) {
    found.push({ code: 'not_for_phones', points: 30, sure: true, detail: 'The website is not made for phones: on a phone it shows the small computer version, and people have to zoom in to read.', url: home });
  }
  return strongestFirst(found);
}

/** One of each kind: the footer repeats a broken link on every page. */
export function strongestFirst(problems: SiteProblem[]): SiteProblem[] {
  const sorted = [...problems].sort((a, b) => Number(b.sure) - Number(a.sure) || b.points - a.points);
  return sorted.filter((p, i) => sorted.findIndex((q) => q.code === p.code) === i);
}

/** Below this a problem is only worth mentioning next to a bigger one. */
export const WORTH_A_MAIL = 20;

/** A problem worth writing about, and proven. */
export const isStrong = (p: SiteProblem) => p.sure && p.points >= 25;
