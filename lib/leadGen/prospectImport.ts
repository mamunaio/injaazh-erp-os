import type { Prospect, ProspectChannel, ProspectStatus, ReplyTag } from '@/types/leadGen';
import { isLinkedIn, linkedInHref, missingDetails, prospectTitle, statusesFor } from './channels';

export type NewProspect = Omit<Prospect, 'id'>;

export interface SkippedRow {
  /** Row number as the spreadsheet shows it. */
  row: number;
  name: string;
  reason: string;
}

const REPLY_TAGS: ReplyTag[] = ['None', 'Positive', 'Neutral', 'Negative', 'Unsubscribe'];
const EMAIL_CHECKS: Prospect['emailVerified'][] = ['Yes', 'No', 'Pending'];

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const pick = <T extends string>(options: T[], value: string): T | undefined =>
  options.find((o) => plain(o) === plain(value));

/** Spreadsheets hand dates over as day numbers; everything else stays as written. */
function dateText(value: unknown): string {
  if (typeof value === 'number' && value > 20_000 && value < 80_000) {
    return new Date(Date.UTC(1899, 11, 30) + Math.round(value) * 86_400_000).toISOString().slice(0, 10);
  }
  return String(value ?? '').trim();
}

/** Reads one spreadsheet row. Column names match whatever their case, spaces or punctuation. */
export function readProspectRow(row: Record<string, unknown>): { prospect: NewProspect } | { name: string; error: string } {
  const cells = new Map(Object.entries(row).map(([k, v]) => [plain(k), v]));
  const cell = (...names: string[]) => names.map((n) => cells.get(n)).find((v) => v !== undefined && v !== null && v !== '');
  const text = (...names: string[]) => String(cell(...names) ?? '').trim();

  const businessEmail = text('businessemail', 'email');
  const profile = text('linkedinurl', 'linkedinprofile', 'linkedin', 'profileurl');
  const statusText = text('status');
  const channelText = text('channel', 'source');
  const linkedin = channelText
    ? plain(channelText) === 'linkedin'
    : !businessEmail && Boolean(linkedInHref(profile));
  const channel: ProspectChannel = linkedin ? 'linkedin' : 'email';
  const contactName = text('contactname', 'fullname', 'person') || (linkedin ? text('name') : '');
  const company = text('company', 'companyname') || (linkedin ? contactName : text('name'));
  const name = (linkedin && contactName) || company || businessEmail;

  const problem = missingDetails({ channel, company, contactName, businessEmail, linkedinUrl: profile });
  if (problem) return { name, error: problem };
  const status = statusText ? pick<ProspectStatus>(statusesFor(channel), statusText) : 'New';
  if (!status) return { name, error: `"${statusText}" is not a status for ${linkedin ? 'LinkedIn' : 'email'} prospects.` };
  const replyText = text('replytag', 'reply');
  const replyTag = replyText ? pick(REPLY_TAGS, replyText) : 'None';
  if (!replyTag) return { name, error: `"${replyText}" is not a reply type.` };

  return {
    prospect: {
      channel,
      company,
      contactName,
      contactTitle: text('contacttitle', 'title', 'jobtitle'),
      linkedinUrl: linkedInHref(profile),
      invitedOn: dateText(cell('invitedon', 'invitesent')),
      connectionNote: text('connectionnote'),
      followUpMessage: text('messageafteraccept', 'followupmessage'),
      city: text('city'),
      state: text('state'),
      website: text('website'),
      businessEmail,
      emailVerified: pick(EMAIL_CHECKS, text('emailverified')) || 'Pending',
      mapsRank: text('mapsrank'),
      reviewCount: Number(cell('reviewcount')) || 0,
      rating: Number(cell('rating')) || 0,
      gap: text('profilegap', 'gap'),
      screenshotLink: text('screenshotlink'),
      status,
      replyTag,
      lastContact: dateText(cell('lastcontact')),
      nextFollowUp: dateText(cell('nextfollowup')),
      notes: text('notes') || 'Imported from spreadsheet',
    },
  };
}

type LeadIdentity = Pick<Prospect, 'channel' | 'company' | 'contactName' | 'linkedinUrl'>;

/** Every way one LinkedIn lead can be recognised: the profile address, and the name with the company. */
function leadKeys(p: LeadIdentity): string[] {
  const profile = linkedInHref(p.linkedinUrl).replace(/^https:\/\/[^/]+|\/$/g, '').toLowerCase();
  const person = p.contactName ? `${p.contactName}|${p.company}`.toLowerCase().replace(/\s+/g, ' ') : '';
  return [profile, person].filter(Boolean);
}

/**
 * Sorts a sheet into prospects to add and rows to report back. A LinkedIn lead that is already
 * saved, or listed twice, is left out, so importing the same list again is harmless.
 */
export function planProspectImport(
  rows: { row: number; cells: Record<string, unknown> }[],
  existing: LeadIdentity[]
): { toAdd: { row: number; prospect: NewProspect }[]; skipped: SkippedRow[] } {
  const known = new Set(existing.filter(isLinkedIn).flatMap(leadKeys));
  const toAdd: { row: number; prospect: NewProspect }[] = [];
  const skipped: SkippedRow[] = [];

  for (const { row, cells } of rows) {
    const read = readProspectRow(cells);
    if ('error' in read) {
      skipped.push({ row, name: read.name, reason: read.error });
      continue;
    }
    const { prospect } = read;
    if (isLinkedIn(prospect)) {
      const keys = leadKeys(prospect);
      if (keys.some((k) => known.has(k))) {
        skipped.push({ row, name: prospectTitle(prospect), reason: 'Already in Prospects.' });
        continue;
      }
      keys.forEach((k) => known.add(k));
    }
    toAdd.push({ row, prospect });
  }
  return { toAdd, skipped };
}
