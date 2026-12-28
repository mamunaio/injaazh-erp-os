import { isFreeMail, listedEmail, type EmailFinding } from './emails';
import { firstNameInEmail, type OwnerFinding } from './owner';
import { ownHost, tenDigits, type Place } from './overture';
import { isStrong, WORTH_A_MAIL, type SiteProblem } from './problems';
import { STATE_NAMES } from './states';
import { nationalBrand } from './trades';
import type { SiteVisit } from './visit';

/** Decides which businesses are worth a mail. Not knowing something never counts against a business: a person looks. */

/**
 * ready: owner, address and a proven problem, all read by the tool
 * close: a problem and an address, but a person has to settle what `checks` says, mostly the owner's name
 * look:  something is missing or could not be read: no website, no address, a site that lets no program in
 * fine:  the site was read and has no problem worth a mail
 * out:   not a lead, `reason` says why
 */
export type Verdict = 'ready' | 'close' | 'look' | 'fine' | 'out';

export interface Judgement {
  verdict: Verdict;
  reason: string;
  /** What a person has to look at before the first mail. */
  checks: string[];
  score: number;
  owner: OwnerFinding | null;
  problem: SiteProblem | null;
  email: EmailFinding | null;
}

const squash = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

export interface Sorted {
  /** Businesses whose website gets a visit, or that have none. */
  leads: Place[];
  left: { place: Place; reason: string }[];
}

/** Leaves out what is no lead before any website is opened: chains, closed ones and repeats. */
export function sortOut(places: Place[], state: string): Sorted {
  const phones = new Map<string, Set<string>>();
  for (const p of places) {
    const host = ownHost(p.website);
    if (host && p.phone) phones.set(host, (phones.get(host) || new Set()).add(p.phone));
  }
  // The fullest entry of a business is the one to keep.
  const full = (p: Place) => (p.website ? 4 : 0) + (p.email ? 2 : 0) + (p.phone ? 1 : 0);
  const kept = new Map<string, Place>();
  const leads: Place[] = [];
  const left: Sorted['left'] = [];
  // "paint@oakline.example" shows where the website is when the list has none.
  const withSite = places.map((p) => (!p.website && /^[^@]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(p.email) && !isFreeMail(p.email) ? { ...p, website: `https://${p.email.split('@')[1]}`, guessed: true } : p));
  for (const place of withSite.sort((a, b) => full(b) - full(a) || b.sourceDate.localeCompare(a.sourceDate))) {
    const host = ownHost(place.website);
    const reason = place.closed
      ? 'The list says it is closed.'
      : nationalBrand(place.name, host)
        ? 'A national brand or franchise.'
        : (phones.get(host)?.size || 0) >= 4
          ? 'A chain: several branches share the website.'
          : place.state && place.state !== state
            ? `It is in ${STATE_NAMES[place.state] || place.state}.`
            : '';
    if (reason) {
      left.push({ place, reason });
      continue;
    }
    const keys = [host && `site:${host}`, place.phone && `phone:${tenDigits(place.phone)}`, `name:${squash(place.name)}`].filter(Boolean) as string[];
    const twin = keys.map((k) => kept.get(k)).find(Boolean);
    if (twin) {
      // The repeat may know something the kept entry does not.
      twin.email ||= place.email;
      twin.phone ||= place.phone;
      twin.facebook ||= place.facebook;
      left.push({ place, reason: `The same business as ${twin.name}.` });
      continue;
    }
    const copy = { ...place };
    keys.forEach((k) => kept.set(k, copy));
    leads.push(copy);
  }
  return { leads, left };
}

const COMMON =
  /^(?:the|and|of|llc|inc|co|company|corp|ltd|painting|painters?|paint|services?|solutions|contractors?|contracting|construction|home|homes|improvements?|interior|exterior|residential|commercial|custom|quality|professional|pro|pros|best|nc|raleigh|durham|heating|cooling|air|conditioning|hvac|plumbing|plumbers?|roofing|roofers?|restoration|flooring|floors?|electric(?:al)?|electricians?|landscap\w*|lawn|care|remodeling|cleaning|drywall|pressure|power|washing|repair)$/i;

/**
 * Whether the website belongs to the business of the listing. Old listings point to addresses that
 * somebody else owns by now, and a name or a problem from there would be about the wrong people.
 */
export function siteBelongs(place: Pick<Place, 'name' | 'phone' | 'city' | 'state' | 'website'>, visit: Pick<SiteVisit, 'words' | 'title' | 'url'> & { phones?: string[] }): 'yes' | 'unsure' | 'elsewhere' {
  const text = `${visit.title}\n${visit.words}`;
  const digits = text.replace(/\D/g, '');
  const phone = tenDigits(place.phone);
  if (phone && (digits.includes(phone) || visit.phones?.includes(phone))) return 'yes';
  const host = squash(ownHost(visit.url || place.website));
  const own = place.name.split(/[\s&,.-]+/).filter((w) => w.length > 2 && !COMMON.test(w)).map(squash);
  const named = own.length ? own.some((w) => host.includes(w) || squash(text).includes(w)) : squash(text).includes(squash(place.name));
  const state = STATE_NAMES[place.state] || '';
  const near = (place.city && new RegExp(`\\b${escape(place.city)}\\b`, 'i').test(text)) || (state && new RegExp(`\\b${state}\\b|,\\s*${place.state}\\b`).test(text));
  if (named && near) return 'yes';
  if (near) return 'unsure';
  const others = Object.entries(STATE_NAMES).filter(([code, name]) => code !== place.state && code !== 'DC' && new RegExp(`\\b${name}\\b|,\\s*${code}\\s+\\d{5}\\b`).test(text));
  return others.length ? 'elsewhere' : 'unsure';
}
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function judge(place: Place, visit: SiteVisit): Judgement {
  const host = ownHost(visit.url || place.website);
  const none: Judgement = { verdict: 'out', reason: '', checks: [], score: 0, owner: null, problem: null, email: null };
  if (visit.franchise) return { ...none, reason: 'Its website says it is part of a franchise.' };
  if (visit.noTransfer) return { ...none, reason: 'Its website asks not to use the addresses on it.' };

  const belongs = visit.state === 'read' ? siteBelongs(place, visit) : 'yes';
  if (belongs === 'elsewhere') return { ...none, reason: 'The website on its listing belongs to a business in another state.' };

  const problem =
    visit.state === 'none'
      ? { code: 'no_website', points: 30, sure: false, detail: 'The listing shows no website of its own.', check: 'Search the name once: the list may only be missing the address.', url: '' }
      : visit.problems[0] || null;
  let owner = visit.owner;
  if (owner && belongs !== 'yes') owner = { ...owner, sure: false };
  const listed = listedEmail(place.email, host, `the open business list (${place.source || 'Overture'})`);
  const email = visit.emails[0] || listed;

  const checks: string[] = [];
  if (belongs !== 'yes') checks.push(`See whether the website really belongs to ${place.name}.`);
  if (visit.state === 'unread') checks.push(visit.note);
  if (problem && !isStrong(problem)) checks.push(problem.check || 'The problem is small: look for a stronger one.');
  const first = email ? firstNameInEmail(email.email) : '';
  if (!owner) checks.push(first ? `Find the owner's full name. The email starts with ${first}.` : "Find the owner's name.");
  else if (!owner.sure) checks.push(`Make sure that ${owner.name} is the owner.`);
  if (!email) checks.push('Find an email address the business shows.');
  else if (!visit.emails.length) checks.push('The email comes from the business list, not from its own pages.');

  const score = Math.min(100, (problem ? problem.points * (isStrong(problem) ? 1 : 0.5) : 0) + (owner ? (owner.sure ? 30 : 12) : 0) + (email ? (visit.emails.length ? 30 : 18) : 0));
  const base = { reason: '', checks, score: Math.round(score), owner, problem, email };
  if (visit.state === 'read' && (!problem || problem.points < WORTH_A_MAIL)) return { ...base, checks: [], verdict: 'fine', reason: problem ? `Nothing worth a mail. Only a small thing: ${problem.detail}` : 'The site was read and has no problem worth writing about.' };
  // A site nobody reaches can't show the owner, so such a lead always needs a person.
  const ready = Boolean(problem && isStrong(problem) && owner?.sure && email && belongs === 'yes');
  const close = Boolean(problem && email && (visit.state !== 'none') && belongs === 'yes');
  return { ...base, verdict: ready ? 'ready' : close ? 'close' : 'look' };
}
