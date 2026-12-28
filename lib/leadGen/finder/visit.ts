import { emailsOnPages, type EmailFinding } from './emails';
import { fetchPage, nameIsGone, ownNetworkWorks, PageError, visitsAllowed, type PageAnswer } from './fetchPage';
import { readHtml, type PageContent } from './html';
import { findOwner, type OwnerFinding } from './owner';
import { ownHost } from './overture';
import { isStrong, pageName, problemsOnPages, strongestFirst, type SiteProblem } from './problems';

/** Visits one website like a careful person would: the home page and a few pages it links to. */

export type SiteState = 'read' | 'down' | 'empty' | 'unread' | 'none';

export interface SiteVisit {
  state: SiteState;
  /** One sentence on what happened, for the lead's details. */
  note: string;
  /** The address the site really has. */
  url: string;
  pagesRead: string[];
  title: string;
  /** Words of the home page, to tell what the business does and where. */
  words: string;
  owner: OwnerFinding | null;
  otherNames: OwnerFinding[];
  problems: SiteProblem[];
  emails: EmailFinding[];
  franchise: boolean;
  /** The site says its addresses may not be passed on (the words US mail law names). */
  noTransfer: boolean;
}

const FRANCHISE =
  /each\s+(?:\w+\s+){0,3}(?:location|office|franchise)\s+(?:is\s+)?independently\s+owned|independently\s+owned\s+and\s+operated\s+franchise|franchis(?:e|ing)\s+opportunit(?:y|ies)|own\s+a\s+franchise|become\s+a\s+franchisee/i;
const NO_TRANSFER =
  /(?:will|do|does|shall)\s+not\s+(?:\w+[\s,]+){0,3}(?:give|sell|share|transfer|rent)[^.]{0,80}?(?:e-?mail\s+)?addresses?\s+(?:\w+\s+){0,4}(?:maintained|posted|listed|published|found|displayed)\s+(?:\w+\s+){0,3}(?:web\s?site|site|page)/i;

/** Pages that stand where a website should be. */
const NOT_THERE: [RegExp, string][] = [
  [/(?:\b(?:slot (?:gacor|online)|situs|judi|togel|sbobet|bandar|casino|betting|poker|maxwin|jackpot)\b[\s\S]*){4}/i, 'The address on its listing now shows a gambling page instead of the business.'],
  [/domain (?:name )?(?:is |may be )?(?:for sale|available for purchase)|buy this domain|this domain is parked|parked (?:free|domain)|domain has expired|hugedomains|sedoparking|parkingcrew|afternic|dan\.com\/buy/i, 'The web address is for sale or has expired; there is no website on it.'],
  [/looks like this domain isn['’]?t connected|this (?:site|page) (?:is not|isn['’]t) (?:available|published|connected)|site not found|website is no longer available|account (?:has been )?suspended|this site can['’]t be reached|no such app|there['’]s nothing here, yet|website (?:has )?expired/i, 'The address shows an error page of the hosting company instead of a website.'],
  [/^(?:.{0,80})(?:coming soon|under construction|launching soon|future home of|we['’]re (?:launching|building)|website is being (?:built|updated)|default web site page|apache2? (?:ubuntu |debian )?default page|welcome to nginx|index of \/)/i, 'The site only shows a "coming soon" or empty starting page.'],
];

const OWNER_PAGE = /about|team|our-?story|who-?we-?are|meet|staff|owner|company|history|founder/i;
const CONTACT_PAGE = /contact|estimate|quote|get-?in-?touch|schedule|appointment|book/i;
const MAX_PAGES = 6;

const isHere = (url: URL, host: string) => {
  const h = url.hostname.toLowerCase().replace(/^www\./, '');
  return h === host || h.endsWith(`.${host}`) || host.endsWith(`.${h}`);
};

/** Pages of the same site worth reading: who they are first, then how to reach them. */
export function pagesToRead(home: PageContent, host: string): { url: string; key: boolean }[] {
  const seen = new Map<string, { url: string; rank: number; key: boolean }>();
  for (const link of home.links) {
    if (!link.href || /^(?:#|tel:|mailto:|sms:|javascript:|data:)/i.test(link.href)) continue;
    let url: URL;
    try {
      url = new URL(link.href, home.url);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(url.protocol) || !isHere(url, host) || /\.(?:pdf|jpe?g|png|gif|webp|zip|docx?)$/i.test(url.pathname)) continue;
    url.hash = '';
    const path = url.pathname.replace(/\/+$/, '');
    if (!path || path === new URL(home.url).pathname.replace(/\/+$/, '')) continue;
    const about = OWNER_PAGE.test(path) || /^(?:about|our (?:team|story|company|history)|meet|who we are)/i.test(link.text);
    const contact = CONTACT_PAGE.test(path) || /^(?:contact|get (?:a|your)|free estimate|request)/i.test(link.text);
    if (!about && !contact) continue;
    // Deep pages ("/services/contact-paper") are seldom about the people.
    const rank = (about ? 0 : 3) + (path.split('/').length > 2 ? 2 : 0) + (/blog|news|tag|category|product/i.test(path) ? 6 : 0);
    const id = path.toLowerCase();
    if (!seen.has(id)) seen.set(id, { url: url.toString(), rank, key: contact && /contact|estimate|quote/i.test(path) });
  }
  const list = [...seen.values()].sort((a, b) => a.rank - b.rank);
  // At least one page for reaching them, or a broken contact form goes unseen.
  const about = list.filter((p) => p.rank < 3).slice(0, MAX_PAGES - 3);
  const rest = list.filter((p) => !about.includes(p)).slice(0, MAX_PAGES - 1 - about.length);
  return [...about, ...rest].map(({ url, key }) => ({ url, key }));
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
type Try = { page?: PageAnswer; error?: PageError };
async function tryWith(open: typeof fetchPage, url: string, ignoreCertificate: boolean, asPhone = false): Promise<Try> {
  try {
    return { page: await open(url, { ignoreCertificate, asPhone }) };
  } catch (error) {
    return { error: error instanceof PageError ? error : new PageError('unclear', 'The website did not answer.', (error as Error).message) };
  }
}
const isDown = ({ page, error }: Try) => error?.kind === 'dead' || (page && !page.refused && (page.status === 404 || page.status === 410 || [500, 502, 504, 521, 522, 523, 530].includes(page.status)));
const works = (t: Try) => Boolean(t.page && t.page.status < 400 && !t.page.refused);

const nothing = (state: SiteState, note: string, url = ''): SiteVisit => ({
  state, note, url, pagesRead: [], title: '', words: '', owner: null, otherNames: [], problems: [], emails: [], franchise: false, noTransfer: false,
});

export interface VisitOptions {
  company: string;
  phone: string;
  /** The address is a guess: when nothing opens there, that says nothing. */
  guessed?: boolean;
  /** Milliseconds between two pages of the same site. */
  gapMs?: number;
  /** Tests hand in pages of their own. */
  open?: typeof fetchPage;
  online?: () => Promise<boolean>;
  gone?: (host: string) => Promise<boolean>;
}

export async function visitSite(website: string, options: VisitOptions): Promise<SiteVisit> {
  const visit = await openSite(website, options);
  return options.guessed && visit.state !== 'read' ? nothing('none', 'The listing names no website of its own.') : visit;
}

async function openSite(website: string, { company, phone, gapMs = 400, open = fetchPage, online = ownNetworkWorks, gone = nameIsGone }: VisitOptions): Promise<SiteVisit> {
  const tryPage = (url: string, ignoreCertificate = false) => tryWith(open, url, ignoreCertificate);
  const host = ownHost(website);
  if (!host) return nothing('none', 'The listing names no website of its own.');
  const listed = new URL(/^https?:\/\//i.test(website) ? website : `https://${website}`);
  const secure = new URL(listed);
  secure.protocol = 'https:';
  const plain = new URL(listed);
  plain.protocol = 'http:';
  const problems: SiteProblem[] = [];
  const add = (code: string, points: number, sure: boolean, detail: string, check?: string) => problems.push({ code, points, sure, detail, check, url: listed.toString() });

  let first = await tryPage(secure.toString());
  // Some servers turn visitors away on one of the two doors only.
  const noSecureDoor = Boolean(first.error);
  if (!works(first) && first.error?.kind !== 'certificate' && !first.page?.refused) {
    const second = await tryPage(plain.toString());
    if (works(second) || (first.error && second.page)) first = second;
  }

  // The listed page may be gone while the site itself is fine.
  if (first.page && !works(first) && !first.page.refused && listed.pathname.replace(/\/+$/, '')) {
    const root = await tryPage(new URL('/', first.page.url).toString());
    if (works(root)) {
      add('listed_page', 20, false, `The page on its listing, ${listed.hostname}${listed.pathname}, answers "not found". The site itself works.`, 'Open the address from the listing once.');
      first = root;
    }
  }

  if (first.error?.kind === 'certificate') {
    const other = await tryPage(otherWww(secure).toString());
    // Many sites have a certificate for one spelling only, and people get to the right one from a search.
    const onlyThis = works(other);
    add('certificate', onlyThis ? 20 : 40, !onlyThis, `Browsers warn visitors before they open https://${listed.hostname}: ${lowerFirst(first.error.message)}`, onlyThis ? `Only this spelling is affected: ${otherWww(secure).hostname} opens fine.` : undefined);
    first = onlyThis ? other : await tryPage(secure.toString(), true);
    if (!works(first)) first = await tryPage(plain.toString(), true);
  }

  if (isDown(first) && !works(first)) {
    const other = await tryPage(otherWww(secure).toString());
    const otherPlain = works(other) ? other : await tryPage(otherWww(plain).toString());
    if (works(otherPlain)) {
      add('www', 30, true, `The address on its listing, ${listed.hostname}, does not open. The same site works only as ${new URL(otherPlain.page!.url).hostname}.`);
      first = otherPlain;
    } else if (!(await online())) {
      return nothing('unread', 'Our own connection had trouble, so the site was not checked.');
    } else {
      await pause(Math.min(4000, gapMs * 10));
      const again = await tryPage(secure.toString());
      if (!isDown(again) || !(isDown(otherPlain) || otherPlain.error?.kind === 'dead')) return nothing('unread', 'The site does not seem to open, but that is not certain. Open it by hand.');
      if (first.error?.code === 'ENOTFOUND' && !((await gone(listed.hostname)) && (await gone(otherWww(secure).hostname)))) {
        return nothing('unread', 'The name of the site could not be looked up for certain. Open it by hand.');
      }
      const why = first.error ? lowerFirst(first.error.message) : `the home page answers with error ${first.page!.status}.`;
      const closed = nothing('down', `The site does not open: ${why}`, listed.toString());
      closed.problems = [{ code: 'site_down', points: 40, sure: true, detail: `The website on its listing, ${listed.hostname}, does not open, with or without www: ${why}`, url: listed.toString() }];
      return closed;
    }
  }

  // A tiny page that only sends people on, without a proper redirect.
  const onward = first.page && first.page.html.length < 5000 && /<meta[^>]+http-equiv=["']?refresh["']?[^>]+url=\s*['"]?([^"'>\s]+)/i.exec(first.page.html);
  if (onward && works(first)) {
    const next = await tryPage(new URL(onward[1], first.page!.url).toString(), true);
    if (works(next)) first = next;
  }

  const { page, error } = first;
  if (page?.refused) return nothing('unread', 'The site turns automatic visitors away. Open it by hand.', page.url);
  if (error || !page || page.status >= 400) return nothing('unread', `${error?.message || 'The website did not answer.'} Open it by hand.`);

  const home = readHtml(page.html, page.url);
  const all = home.lines.join(' ');
  if (!isHere(new URL(page.url), host) && ownHost(page.url)) add('moved', 0, false, `The address leads to ${new URL(page.url).hostname}.`);
  const landed = ownHost(page.url) || host;

  const top = `${home.title} ${all.slice(0, 6000)}`;
  // A gambling page is long; the other notices only count when the page says little else.
  const letters = top.replace(/[^\p{L}]/gu, '');
  const foreign = letters.length > 30 && (letters.match(/[\p{Script=Han}\p{Script=Thai}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Hangul}\p{Script=Hiragana}]/gu) || []).length > letters.length * 0.3;
  const missing: [RegExp, string] | undefined = foreign ? [/./, 'The address on its listing now shows a foreign page that has nothing to do with the business.'] : NOT_THERE.find(([pattern], i) => (i === 0 || all.length < 900) && pattern.test(top));
  if (missing || /^https?:\/\/[^/]*(?:hugedomains|sedo|godaddy|afternic|dan)\.com/i.test(page.url)) {
    const what = missing ? missing[1] : NOT_THERE[1][1];
    return { ...nothing('empty', what, page.url), title: home.title, problems: [{ code: 'no_site', points: 40, sure: true, detail: what.startsWith('The address on its listing') ? what.replace('listing', `listing, ${listed.hostname},`) : `${listed.hostname}: ${lowerFirst(what)}`, url: page.url }] };
  }
  if (all.length < 150 && home.links.length < 3) return { ...nothing('unread', 'The page is drawn by a program in the browser, so its words could not be read here. Open it by hand.', page.url), title: home.title };
  if (!(await visitsAllowed(new URL(page.url).origin, open))) return nothing('unread', 'The site asks automatic visitors to stay away. Open it by hand.', page.url);

  if (page.url.startsWith('http:')) add('no_https', 30, noSecureDoor, 'The website opens without a secure connection, so browsers mark it "Not secure".', noSecureDoor ? undefined : 'Open it once in a browser and look for "Not secure" next to the address.');

  const pages = [home];
  for (const next of pagesToRead(home, landed)) {
    await pause(gapMs);
    let got = await tryPage(next.url, true);
    if (got.page && !got.page.refused && [404, 410, 500, 502, 504].includes(got.page.status) && next.key) {
      await pause(gapMs * 3);
      got = await tryPage(next.url, true);
      if (got.page && !got.page.refused && [404, 410, 500, 502, 504].includes(got.page.status)) {
        problems.push({ code: 'broken_page', points: 40, sure: true, detail: `The "${pageName(next.url)}" page that the home page links to opens with an error (${got.page.status}).`, url: next.url });
      }
    }
    if (works(got) && got.page!.html && isHere(new URL(got.page!.url), landed)) {
      pages.push(readHtml(got.page!.html, got.page!.url));
    }
  }

  // Some builders send phones a page of its own, so the question is asked as a phone.
  let forPhones = home.hasPhoneLayout;
  if (!forPhones) {
    await pause(gapMs);
    const asPhone = await tryWith(open, page.url, true, true);
    forPhones = !works(asPhone) || readHtml(asPhone.page!.html, asPhone.page!.url).hasPhoneLayout || new URL(asPhone.page!.url).hostname !== new URL(page.url).hostname;
  }

  const { owner, others } = findOwner(pages, company);
  const text = pages.map((p) => p.lines.join('\n')).join('\n');
  return {
    state: 'read',
    note: `${pages.length} ${pages.length === 1 ? 'page' : 'pages'} read.`,
    url: page.url,
    pagesRead: pages.map((p) => p.url),
    title: home.title,
    words: all.slice(0, 4000),
    owner,
    otherNames: others,
    problems: strongestFirst([...problems.filter((p) => p.points), ...problemsOnPages(pages, phone, forPhones)]),
    emails: emailsOnPages(pages, landed),
    franchise: FRANCHISE.test(text),
    noTransfer: NO_TRANSFER.test(text),
  };
}

function otherWww(url: URL): URL {
  const other = new URL(url);
  other.hostname = url.hostname.startsWith('www.') ? url.hostname.slice(4) : `www.${url.hostname}`;
  return other;
}
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export const hasStrongProblem = (visit: Pick<SiteVisit, 'problems'>) => visit.problems.some(isStrong);
