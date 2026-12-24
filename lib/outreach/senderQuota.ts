import { OutreachSender, type IOutreachSender } from '@/models/outreach';

/**
 * Atomically takes one daily-quota slot; false when the sender is paused or already at its limit.
 * With `apartSeconds` also when another run sent from it a moment ago.
 */
export async function reserveSenderSlot(sender: IOutreachSender, apartSeconds = 0): Promise<boolean> {
  const at = new Date();
  const apart = apartSeconds > 0 ? { $or: [{ lastSentAt: null }, { lastSentAt: { $lte: new Date(at.getTime() - apartSeconds * 1000) } }] } : {};
  const res = await OutreachSender.updateOne(
    { _id: sender._id, status: 'active', $expr: { $lt: ['$sentToday', '$dailyLimit'] }, ...apart },
    { $inc: { sentToday: 1 }, $set: { lastSentAt: at } }
  );
  if (res.modifiedCount !== 1) return false;
  sender.sentToday += 1;
  sender.lastSentAt = at;
  return true;
}

/** Gives a slot back when nothing was actually sent. */
export async function releaseSenderSlot(sender: IOutreachSender): Promise<void> {
  await OutreachSender.updateOne({ _id: sender._id, sentToday: { $gt: 0 } }, { $inc: { sentToday: -1 } });
  sender.sentToday = Math.max(0, sender.sentToday - 1);
}

/** Resets daily counters for senders whose last reset was not today (UTC). */
export async function resetDailyCountersIfNeeded(today = new Date().toISOString().split('T')[0]): Promise<void> {
  await OutreachSender.updateMany({ lastResetDate: { $ne: today } }, { $set: { sentToday: 0, lastResetDate: today } });
}
