import { OutreachSuppression, type SuppressionReason } from '@/models/outreach';

/**
 * Global "do not email" list shared by every campaign and Quick Send.
 * Unsubscribes, hard bounces and manual entries all land here.
 */

const normalize = (email: string) => (email || '').trim().toLowerCase();

/** Adds (or keeps) an address on the list. The first reason recorded is kept. */
export async function addSuppression(
  email: string,
  reason: SuppressionReason,
  meta: { source?: string; note?: string; createdBy?: string } = {}
): Promise<void> {
  const value = normalize(email);
  if (!value) return;
  try {
    await OutreachSuppression.updateOne(
      { email: value },
      {
        $setOnInsert: {
          email: value,
          reason,
          source: meta.source || '',
          note: meta.note || '',
          createdBy: meta.createdBy || '',
        },
      },
      { upsert: true }
    );
  } catch (err: any) {
    // Duplicate key from a concurrent upsert means it is already suppressed.
    if (err?.code !== 11000) throw err;
  }
}

/** Returns the subset of `emails` that is suppressed (lower-cased). */
export async function findSuppressed(emails: string[]): Promise<Set<string>> {
  const list = Array.from(new Set(emails.map(normalize).filter(Boolean)));
  if (list.length === 0) return new Set();
  const rows = await OutreachSuppression.find({ email: { $in: list } })
    .select({ email: 1 })
    .lean();
  return new Set(rows.map((r: any) => r.email));
}

export async function getSuppression(email: string) {
  const value = normalize(email);
  if (!value) return null;
  return OutreachSuppression.findOne({ email: value }).lean();
}
