/**
 * One-time backfill of the global suppression list from data that existed
 * before the list was introduced:
 *   - Outreach recipients marked unsubscribed or bounced
 *   - Lead Gen prospects tagged "Unsubscribe" or set to "Suppressed"
 *
 * planSuppressionBackfill() only reads. applySuppressionBackfill() writes:
 * it adds missing entries (existing ones are never changed) and stops any
 * queued emails to those addresses.
 */
import { OutreachRecipient, OutreachSuppression, type SuppressionReason } from '@/models/outreach';
import { LeadGenProspectModel } from '@/models/leadGen';
import { addSuppression } from './suppression';

export interface BackfillEntry {
  email: string;
  reason: SuppressionReason;
  source: string;
  note: string;
}

export interface BackfillPlan {
  /** Addresses not yet on the list that will be added. */
  toAdd: BackfillEntry[];
  /** Addresses found that are already on the list (left unchanged). */
  alreadySuppressed: number;
  /** Queued campaign emails (pending/scheduled) to these addresses that will be stopped. */
  queuedToStop: number;
  byReason: Record<SuppressionReason, number>;
  bySource: Record<string, number>;
}

/** Stronger reasons win when one address appears in several sources. */
const PRIORITY: Record<SuppressionReason, number> = { unsubscribed: 4, complaint: 3, bounced: 2, manual: 1 };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const norm = (e: unknown) => String(e || '').trim().toLowerCase();

export async function planSuppressionBackfill(): Promise<BackfillPlan> {
  const found = new Map<string, BackfillEntry & { kind: string }>();
  const consider = (email: unknown, reason: SuppressionReason, kind: string, source: string, note: string) => {
    const value = norm(email);
    if (!EMAIL_RE.test(value)) return;
    const prev = found.get(value);
    if (!prev || PRIORITY[reason] > PRIORITY[prev.reason]) {
      found.set(value, { email: value, reason, source, note, kind });
    }
  };

  const recipients = await OutreachRecipient.find({ status: { $in: ['unsubscribed', 'bounced'] } })
    .select({ email: 1, status: 1, campaignId: 1 })
    .lean();
  for (const r of recipients as any[]) {
    consider(
      r.email,
      r.status === 'unsubscribed' ? 'unsubscribed' : 'bounced',
      `outreach_${r.status}`,
      String(r.campaignId || ''),
      `Backfill: outreach recipient ${r.status}`
    );
  }

  const prospects = await LeadGenProspectModel.find({
    $or: [{ replyTag: 'Unsubscribe' }, { status: 'Suppressed' }],
  })
    .select({ id: 1, businessEmail: 1, replyTag: 1, status: 1, emailVerified: 1 })
    .lean();
  for (const p of prospects as any[]) {
    if (p.replyTag === 'Unsubscribe') {
      consider(p.businessEmail, 'unsubscribed', 'leadgen_unsubscribe', `lead_gen:${p.id}`, 'Backfill: Lead Gen reply tagged Unsubscribe');
    } else if (p.emailVerified === 'No') {
      consider(p.businessEmail, 'bounced', 'leadgen_bounced', `lead_gen:${p.id}`, 'Backfill: Lead Gen prospect Suppressed, email not verified');
    } else {
      consider(p.businessEmail, 'manual', 'leadgen_suppressed', `lead_gen:${p.id}`, 'Backfill: Lead Gen prospect marked Suppressed');
    }
  }

  const emails = Array.from(found.keys());
  const existing = emails.length
    ? new Set(
        ((await OutreachSuppression.find({ email: { $in: emails } }).select({ email: 1 }).lean()) as any[]).map((r) => r.email)
      )
    : new Set<string>();

  const toAdd: BackfillEntry[] = [];
  const byReason: Record<SuppressionReason, number> = { unsubscribed: 0, complaint: 0, bounced: 0, manual: 0 };
  const bySource: Record<string, number> = {};
  for (const entry of found.values()) {
    if (existing.has(entry.email)) continue;
    toAdd.push({ email: entry.email, reason: entry.reason, source: entry.source, note: entry.note });
    byReason[entry.reason]++;
    bySource[entry.kind] = (bySource[entry.kind] || 0) + 1;
  }

  const queuedToStop = emails.length
    ? await OutreachRecipient.countDocuments({ email: { $in: emails }, status: { $in: ['pending', 'scheduled'] } })
    : 0;

  return { toAdd, alreadySuppressed: existing.size, queuedToStop, byReason, bySource };
}

export async function applySuppressionBackfill(
  plan: BackfillPlan,
  createdBy = 'backfill'
): Promise<{ added: number; stopped: number }> {
  let added = 0;
  for (const e of plan.toAdd) {
    await addSuppression(e.email, e.reason, { source: e.source, note: e.note, createdBy });
    added++;
  }

  // Stop queued emails to every address on the list (new and previously suppressed alike).
  const all = ((await OutreachSuppression.find({}).select({ email: 1 }).lean()) as any[]).map((r) => r.email);
  let stopped = 0;
  for (let i = 0; i < all.length; i += 1000) {
    const res = await OutreachRecipient.updateMany(
      { email: { $in: all.slice(i, i + 1000) }, status: { $in: ['pending', 'scheduled'] } },
      { $set: { status: 'suppressed', lastError: 'On the suppression list (backfill)' }, $unset: { nextSendAt: 1 } }
    );
    stopped += res.modifiedCount || 0;
  }
  return { added, stopped };
}

/** "john.smith@acme.com" → "j***@acme.com" for logs. */
export function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  return `${(user || '').slice(0, 1)}***@${domain || ''}`;
}
