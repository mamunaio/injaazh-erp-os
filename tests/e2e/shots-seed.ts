/** Made-up expenses for the pictures. */
import mongoose from 'mongoose';
import { assertLocalDatabase } from './fixtures';
async function main() {
  assertLocalDatabase(process.env.MONGODB_URI);
  await (await import('../../lib/mongodb')).default();
  const { DailyExpense } = await import('../../models/DailyExpense');
  await DailyExpense.deleteMany({});
  const kinds: [string, string, number, string][] = [
    ['Team lunch', 'Food & Dining', 640, 'Cash'], ['Ride to a client', 'Transportation', 350, 'Mobile Banking'], ['Printer paper', 'Office Supplies', 520, 'Cash'],
    ['Internet bill', 'Utilities', 1500, 'Mobile Banking'], ['Design tool', 'Software & Subscriptions', 2400, 'Credit Card'], ['Tea and snacks', 'Food & Dining', 180, 'Cash'],
    ['Courier', 'Miscellaneous', 230, 'Cash'], ['Desk lamp', 'Shopping', 950, 'Mobile Banking'], ['Electricity bill', 'Utilities', 2100, 'Mobile Banking'],
  ];
  const days = [0, 0, 1, 2, 2, 3, 5, 6, 7, 8, 8, 10, 11, 12, 14, 15, 15, 17, 18, 20, 21, 22, 24, 25, 27, 29, 30, 33, 36, 40, 44, 51, 58, 66, 75, 90];
  for (const [i, d] of days.entries()) {
    const [description, category, amount, paymentMethod] = kinds[i % kinds.length];
    await DailyExpense.create({ description, category, amount: amount + (i % 4) * 60, paymentMethod, date: new Date(Date.now() - d * 86_400_000) });
  }
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
