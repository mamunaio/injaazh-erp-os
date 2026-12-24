import { LeadGenProspectModel } from '@/models/leadGen';
import { OutreachCampaign, OutreachRecipient, type CampaignMode, type ICampaignStep } from '@/models/outreach';
import { OutreachConversation } from '@/models/outreach/mailbox';
import { TALKING } from './campaignRules';
import { brokenPlaceholders, holesFor, wordsFor, type Addressee } from './personalize';
import { findSuppressed } from './suppression';

/** Who a campaign may write to, and what the ERP already did with these people. */

export type HistoryKind = 'waiting' | 'replied' | 'talking' | 'mailed';
export interface History {
  kind: HistoryKind;
  /** The campaign the person waits in, or the status of the lead. */
  detail: string;
  /** When the last mail went out. */
  at?: string;
}

export interface Person extends Addressee {
  sourceType: 'lead_gen_prospect' | 'erp_client' | 'csv_import';
  sourceId?: string;
}

/**
 * What was done before with these addresses. Someone who waits in another campaign, wrote back or is
 * being talked to must not get a cold mail; someone who was only mailed may get one on purpose.
 */
export async function historyOf(emails: string[], exceptCampaignId = ''): Promise<Map<string, History>> {
  const list = [...new Set(emails)];
  const found = new Map<string, History>();
  if (!list.length) return found;
  const [rows, conversations, leads] = await Promise.all([
    OutreachRecipient.find({ email: { $in: list }, campaignId: { $ne: exceptCampaignId } }).select({ email: 1, campaignId: 1, status: 1, lastSentAt: 1, repliedAt: 1 }).lean(),
    OutreachConversation.find({ contactEmail: { $in: list }, lastInAt: { $ne: null } }).select({ contactEmail: 1 }).lean(),
    LeadGenProspectModel.find({ businessEmail: { $in: list }, status: { $in: TALKING } }).select({ businessEmail: 1, status: 1 }).lean(),
  ]);
  const queued = rows.filter((r) => r.status === 'pending' || r.status === 'scheduled');
  // A finished campaign sends nothing any more, whatever its people still say.
  const open = queued.length
    ? await OutreachCampaign.find({ _id: { $in: [...new Set(queued.map((r) => r.campaignId))] }, status: { $ne: 'completed' } }).select({ name: 1 }).lean()
    : [];
  const nameOf = new Map(open.map((c) => [String(c._id), c.name]));

  // The strongest reason is written last.
  for (const r of rows) {
    if (!r.lastSentAt) continue;
    const at = new Date(r.lastSentAt).toISOString();
    if (at > (found.get(r.email)?.at || '')) found.set(r.email, { kind: 'mailed', detail: '', at });
  }
  for (const r of queued) if (nameOf.has(r.campaignId)) found.set(r.email, { kind: 'waiting', detail: nameOf.get(r.campaignId)! });
  for (const l of leads) found.set(l.businessEmail.toLowerCase(), { kind: 'talking', detail: l.status });
  for (const email of [...rows.filter((r) => r.repliedAt || r.status === 'replied').map((r) => r.email), ...conversations.map((c) => c.contactEmail)]) {
    found.set(email, { kind: 'replied', detail: '' });
  }
  return found;
}

export interface AudienceCheck<T extends Person = Person> {
  /** The people who will get the campaign. */
  people: T[];
  left: { suppressed: number; waiting: number; replied: number; talking: number; mailed: number };
  /** What would look wrong in the mail, or ''. A campaign with this does not start. */
  wordProblem: string;
}

const slipsInWords = (slips: string[]): string =>
  slips.length ? `${slips.join(' and ')} would go out as it stands. Write it like {{company}} or {{gap|your website}}.` : '';

/** Words that are empty for some of the people and have no other text. */
function holesInWords(holes: [string, number][]): string {
  if (!holes.length) return '';
  const example = holes[0][0];
  return (
    holes.map(([word, count]) => `{{${word}}} is empty for ${count} ${count === 1 ? 'person' : 'people'}`).join(', ') +
    `. Add words for them after a line, like {{${example}|${/name/i.test(example) ? 'there' : 'your business'}}}.`
  );
}

interface AudienceOptions {
  mode: CampaignMode;
  steps: Pick<ICampaignStep, 'subject' | 'bodyHtml'>[];
  /** Also people who had a mail before and did not answer. */
  includeMailed?: boolean;
  /** For a draft: only mails after this moment count, the earlier ones were known when it was made. */
  mailedSince?: Date;
  exceptCampaignId?: string;
}

/** Sorts out who gets the campaign. The page shows the result before the launch, and the launch goes by it. */
export async function checkAudience<T extends Person>(
  people: T[],
  { mode, steps, includeMailed = false, mailedSince, exceptCampaignId }: AudienceOptions
): Promise<AudienceCheck<T>> {
  const left = { suppressed: 0, waiting: 0, replied: 0, talking: 0, mailed: 0 };
  const emails = people.map((p) => p.email);
  const [suppressed, history] = await Promise.all([
    findSuppressed(emails),
    // Clients are written to again and again, that is what an update is for.
    mode === 'cold_outreach' ? historyOf(emails, exceptCampaignId) : new Map<string, History>(),
  ]);
  const stay = people.filter((p) => {
    const before = history.get(p.email);
    const kind = suppressed.has(p.email) ? 'suppressed' : before?.kind;
    if (!kind) return true;
    if (kind === 'mailed' && mailedSince && before!.at! <= new Date(mailedSince).toISOString()) return true;
    left[kind] += 1;
    return kind === 'mailed' && includeMailed;
  });
  const counts = new Map<string, number>();
  for (const p of stay) for (const word of holesFor(steps, wordsFor(p))) counts.set(word, (counts.get(word) || 0) + 1);
  return { people: stay, left, wordProblem: [slipsInWords(brokenPlaceholders(steps)), holesInWords([...counts])].filter(Boolean).join(' ') };
}
