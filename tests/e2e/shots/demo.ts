// Made-up data for the pictures. Run after seed.ts, on the local test database only.
import mongoose from 'mongoose';
import { E2E_USERS, assertLocalDatabase } from '../fixtures';
const day = (n: number) => new Date(Date.now() - n * 86_400_000);
const iso = (n: number) => day(n).toISOString().slice(0, 10);
const NAMES = ['Green Leaf Store', 'Harbor Dental', 'Northwind Travel', 'Oak Street Bakery', 'Blue Kite Studio', 'Maple Fitness', 'Riverbend Realty', 'Sunny Side Cafe'];
const PLAT = ['Upwork', 'Freelancer', 'Fiverr', 'Direct'];
async function put(name: string, make: () => Promise<unknown>) { try { await make(); } catch (e: any) { console.error(name, e.message); } }
async function main() {
  assertLocalDatabase(process.env.MONGODB_URI);
  const connect = (await import('../../../lib/mongodb')).default; await connect();
  const User = (await import('../../../models/User')).default;
  const owner = await User.findOne({ email: E2E_USERS.owner.email });
  const M = async (f: string, n?: string) => { const m: any = await import(`../../../models/${f}`); return m[n || f] ?? m.default; };
  const Expense = await M('DailyExpense'); const Tx = await M('Transaction'); const Inv = await M('Invoice', 'Invoice');
  const MC = await M('MarketplaceClient'); const MP = await M('MarketplaceProject'); const P = await M('Project', 'Project');
  const Prop = await M('Proposal'); const Req = await M('ProjectRequirement'); const Seo = await M('SeoProject');
  const Road = await M('RoadmapProject', 'RoadmapProject'); const Task = await M('DailyTask'); const Log = await M('TimeLog');
  const cats = Expense.schema.path('category').enumValues;
  for (let i = 0; i < 24; i++) await put('expense', () => Expense.create({ userId: owner._id, amount: 300 + i * 110, category: cats[i % cats.length], description: ['Internet bill', 'Office snacks', 'Domain renewal', 'Print paper'][i % 4], date: i < 9 ? day(i % 7) : day(i * 4), paymentMethod: 'Mobile Banking', status: 'Paid' }));
  for (let i = 0; i < 26; i++) await put('tx', () => Tx.create({ userId: owner._id, platform: PLAT[i % 4], type: i % 3 ? 'Income' : 'Expense', amount: 120 + i * 35, category: i % 3 ? 'Project' : 'Software', description: NAMES[i % 8], date: day(i * 2) }));
  for (let i = 0; i < 8; i++) {
    await put('invoice', () => Inv.create({ invoiceNumber: `INV-${100 + i}`, clientName: NAMES[i], clientEmail: `hello${i}@example.com`, dueDate: day(-10 + i), items: [{ description: 'Website', quantity: 1, rate: 900, total: 900 }], subtotal: 900, total: 900 + i * 50, status: ['Draft', 'Sent', 'Paid', 'Overdue'][i % 4] }));
    await put('client', () => MC.create({ name: NAMES[i], company: `${NAMES[i]} Ltd`, email: `c${i}@example.com`, country: 'USA', timezone: 'America/New_York', platform: PLAT[i % 4] }));
    await put('mp', () => MP.create({ title: `${NAMES[i]} website`, platform: PLAT[i % 4], status: ['In Progress', 'Completed', 'Planning', 'In Review'][i >> 1 & 3], budget: `$${900 + i * 100}`, scope: 'A new website with a booking form, a blog and a page for every service.', progress: 40 + i * 5, deadline: iso(-i - 2), clientDetails: { clientName: NAMES[i] }, clientName: NAMES[i], tasks: [{ id: '1', title: 'Homepage', completed: true }], milestones: [{ id: '1', description: 'Start', amount: 300, status: 'Paid', date: iso(3) }] }));
    await put('mpf', () => MP.create({ title: `${NAMES[i]} shop`, platform: 'Freelancer', status: 'In Progress', budget: '$700', scope: 'Shop with payment and stock.', progress: 30, clientDetails: { clientName: NAMES[i] }, clientName: NAMES[i] }));
    await put('project', () => P.create({ title: `${NAMES[i]} site`, status: 'In Progress', priority: ['High', 'Medium', 'Low'][i % 3], clientName: NAMES[i], budget: 1200, progress: 20 + i * 8, deadline: day(-i - 1), techStack: ['Next.js', 'MongoDB'], assignees: ['Alex Sample'] }));
    await put('proposal', () => Prop.create({ proposalNumber: `PROP-${i}`, title: `Website for ${NAMES[i]}`, clientName: NAMES[i], clientCompany: `${NAMES[i]} Ltd`, clientEmail: `p${i}@example.com`, validUntil: day(-20), items: [{ description: 'Website', quantity: 1, rate: 1500, total: 1500 }], subtotal: 1500, total: 1500, status: ['Draft', 'Sent', 'Viewed', 'Accepted'][i % 4], createdBy: owner._id }));
    await put('req', () => Req.create({ docNumber: `REQ-${i}`, slug: `sample-${i}`, title: `${NAMES[i]} online shop`, clientName: NAMES[i], clientCompany: `${NAMES[i]} Ltd`, clientEmail: `r${i}@example.com`, status: ['Draft', 'Sent', 'Approved', 'In Review'][i % 4], modules: [{ name: 'Shop', features: [{ title: 'Cart' }] }], createdBy: owner._id }));
    await put('road', () => Road.create({ title: ['Online payments', 'Client area', 'Mobile app', 'Reports'][i % 4], category: ['Core platform', 'Client tools', 'Mobile'][i % 3], status: ['In Progress', 'Planning', 'Completed'][i % 3], quarter: 'Q1 2027', tag: 'Product', logs: [{ id: `${i}`, text: 'Plan', completed: true }, { id: `${i}b`, text: 'Build', completed: false }] }));
    await put('task', () => Task.create({ userId: owner._id, title: ['Send the draft', 'Fix the header', 'Call the bakery', 'Write the report'][i % 4], completed: i > 4, completedAt: i > 4 ? new Date() : undefined, category: 'Client Work' }));
  }
  for (let i = 0; i < 3; i++) await put('seo', () => Seo.create({ slug: `seo-${i}`, clientName: NAMES[i], clientCompany: `${NAMES[i]} Ltd`, url: `https://sample-${i}.example.com`, tasks: Array.from({ length: 7 }, (_, t) => ({ taskId: `T-${t}`, task: 'Write clear titles for the service pages', category: 'Implementation', status: 'Verified' })) }));
  for (let i = 0; i < 12; i++) await put('log', () => Log.create({ userId: owner._id, userName: owner.name, userEmail: owner.email, project: `${NAMES[i % 8]} site`, task: 'Homepage', date: iso(i % 8), startTime: '10:00', endTime: '11:30', startedAt: day(i % 8), endedAt: day(i % 8), durationSeconds: 5400, hourlyRate: 25, billable: true, source: 'timer' }));
  const { LeadGenProspectModel: LP } = await import('../../../models/leadGen');
  for (let i = 0; i < 8; i++) await put('lead', () => LP.create({ id: `D-${i}`, company: NAMES[i], city: 'Austin', state: 'TX', website: `https://sample-${i}.example.com`, businessEmail: `l${i}@example.com`, emailVerified: 'Yes', reviewCount: 40, rating: 4.5, gap: 'No opening hours on Google', status: 'Email 1 sent', replyTag: 'None', nextFollowUp: iso(2 - i) }));
  await mongoose.disconnect();
}
void main();
