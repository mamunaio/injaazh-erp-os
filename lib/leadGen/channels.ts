import type { Prospect, ProspectChannel, ProspectStatus } from '@/types/leadGen';

/** Statuses a prospect moves through, in order, for each way of reaching them. */
export const EMAIL_STATUSES: ProspectStatus[] = [
  'New', 'Verified', 'Email 1 sent', 'Follow-up 1', 'Follow-up 2',
  'Reply received', 'Audit sent', 'Call booked', 'Won', 'Lost', 'Suppressed',
];
export const LINKEDIN_STATUSES: ProspectStatus[] = [
  'New', 'Invite sent', 'Connected', 'Message sent',
  'Reply received', 'Audit sent', 'Call booked', 'Won', 'Lost', 'Suppressed',
];

/** Records saved before LinkedIn support have no channel; they are email prospects. */
export const channelOf = (p: Pick<Prospect, 'channel'>): ProspectChannel =>
  p.channel === 'linkedin' ? 'linkedin' : 'email';

export const isLinkedIn = (p: Pick<Prospect, 'channel'>): boolean => channelOf(p) === 'linkedin';

/** Prospects an email campaign may pick from. LinkedIn leads stay out, even when an email is known. */
export const EMAIL_AUDIENCE = { status: { $ne: 'Suppressed' as const }, channel: { $ne: 'linkedin' as const } };

export const statusesFor = (channel: ProspectChannel): ProspectStatus[] =>
  channel === 'linkedin' ? LINKEDIN_STATUSES : EMAIL_STATUSES;

/** A LinkedIn lead goes by the person's name, everyone else by the company. */
export const prospectTitle = (p: Pick<Prospect, 'channel' | 'company' | 'contactName'>): string =>
  (isLinkedIn(p) && p.contactName) || p.company;

/** Full https link to a LinkedIn page, or '' when the text is not a linkedin.com address. */
export function linkedInHref(value: string | undefined): string {
  const text = (value || '').trim();
  if (!text) return '';
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    const onLinkedIn = url.hostname === 'linkedin.com' || url.hostname.endsWith('.linkedin.com');
    if (!onLinkedIn || !/^https?:$/.test(url.protocol) || url.pathname === '/') return '';
    return `https://${url.hostname}${url.pathname}`;
  } catch {
    return '';
  }
}

/** What stops this prospect from being saved, or '' when nothing does. */
export function missingDetails(
  p: Pick<Prospect, 'channel' | 'company' | 'contactName' | 'businessEmail' | 'linkedinUrl'>
): string {
  if (isLinkedIn(p)) {
    if (!p.company?.trim() || !p.contactName?.trim()) return "Company and the person's name are both needed.";
    if (p.linkedinUrl?.trim() && !linkedInHref(p.linkedinUrl)) return 'The profile link has to be a linkedin.com address.';
    return '';
  }
  return p.company?.trim() && p.businessEmail?.trim() ? '' : 'Company and business email are both needed.';
}

/** What to save when the status changes. LinkedIn steps also record the day they happened. */
export function statusPatch(
  p: Pick<Prospect, 'channel' | 'invitedOn'> | undefined,
  status: ProspectStatus,
  today: string
): Partial<Prospect> {
  if (!p || !isLinkedIn(p)) return { status };
  if (status === 'Invite sent') return { status, invitedOn: p.invitedOn || today, lastContact: today };
  if (status === 'Message sent') return { status, lastContact: today };
  return { status };
}
