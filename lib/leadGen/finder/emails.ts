import type { PageContent } from './html';

/** Email addresses that a business shows on its own pages. */

const FREE_MAIL = new Set(
  'gmail.com yahoo.com outlook.com hotmail.com aol.com icloud.com live.com msn.com att.net sbcglobal.net comcast.net me.com mac.com mail.com zoho.com proton.me protonmail.com ymail.com bellsouth.net verizon.net charter.net cox.net juno.com earthlink.net embarqmail.com centurylink.net frontier.com windstream.net roadrunner.com nc.rr.com'.split(' ')
);
const SAMPLE =
  /@(?:mysite|mywebsite|yoursite|yourwebsite|yourdomain|domain|company|email|website|sample|example|wixpress|sentry|godaddy|squarespace|wix|weebly|wordpress|residence)\b|^(?:your\.?(?:name|email)|youremail|name|user(?:name)?|someone|john\.?(?:doe|smith)|jane\.?(?:doe|smith)|jsmith|example|sample|test|no-?reply|filler)@|\.(?:png|jpe?g|gif|svg|webp|css|js)$/i;
/** Mailboxes that never reach the person who decides. */
const WRONG_INBOX = /^(?:hiring|careers?|jobs?|hr|recruit\w*|billing|invoices?|accounts?payable|accounting|ap|press|media|webmaster|privacy|legal|dmca|abuse|postmaster)\b/i;
const GENERAL_INBOX =
  /^(?:info|contact\w*|support|services?|sales|admin|office|team|hello|help|mail|inquir\w+|enquir\w+|appointments?|customer\w*|frontdesk|reception|general|dispatch|estimat\w+|quotes?|schedul\w+|operations|marketing|orders|email|main)$/i;

export const isFreeMail = (email: string) => FREE_MAIL.has(email.split('@')[1] || '');
export const isGeneralInbox = (email: string) => GENERAL_INBOX.test(email.split('@')[0]);

export function onOwnDomain(email: string, host: string): boolean {
  const domain = email.split('@')[1] || '';
  return Boolean(host) && (domain === host || domain.endsWith(`.${host}`) || host.endsWith(`.${domain}`));
}

export interface EmailFinding {
  email: string;
  /** The page it stands on, or where the listing has it from. */
  source: string;
}

const clean = (raw: string) => raw.trim().toLowerCase().replace(/^(?:mailto:|u003e|%20|20(?=[a-z]))+/, '').replace(/[.,;:)>"']+$/, '');
const usable = (email: string, host: string) =>
  /^[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}$/.test(email) &&
  !SAMPLE.test(email) &&
  !WRONG_INBOX.test(email) &&
  // An address on somebody else's domain is mostly the web designer's.
  (onOwnDomain(email, host) || FREE_MAIL.has(email.split('@')[1]));

/** Best first: a person on the own domain, the main mailbox there, then free mail addresses. */
export function emailsOnPages(pages: PageContent[], host: string): EmailFinding[] {
  const found: EmailFinding[] = [];
  const add = (raw: string, source: string) => {
    const email = clean(raw);
    if (usable(email, host) && !found.some((f) => f.email === email)) found.push({ email, source });
  };
  pages.forEach((page) => {
    for (const link of page.links) {
      if (/^mailto:/i.test(link.href)) add(safeDecode(link.href.slice(7).split('?')[0]), page.url);
    }
    for (const line of page.lines) {
      const text = line.replace(/\s*[[(]\s*at\s*[\])]\s*/gi, '@').replace(/\s*[[(]\s*dot\s*[\])]\s*/gi, '.');
      for (const m of text.matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}/gi)) add(m[0], page.url);
    }
  });
  const rank = (e: string) => (onOwnDomain(e, host) ? 0 : 2) + (isGeneralInbox(e) ? 1 : 0);
  return found.sort((a, b) => rank(a.email) - rank(b.email));
}

/** The address of the listing, when it can be the business's own. */
export function listedEmail(email: string, host: string, source: string): EmailFinding | null {
  const address = clean(email);
  return address && (host ? usable(address, host) : usable(address, address.split('@')[1] || '')) ? { email: address, source } : null;
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}
