/**
 * Phase 05A: Server Action input validation (zod)
 *
 * Verifies:
 * 1. parseInput() refuses MongoDB operator keys ($set, $ne, dotted paths) at any depth,
 *    drops unknown fields and reports readable errors.
 * 2. Actions that write client data to the database validate it first:
 *    daily expenses, invoices, marketplace projects and clients, proposals, requirements.
 *
 * Run via: npx tsx tests/security/phase05a-input-validation.test.ts
 */

import './test-env';
import { mockUserStore } from './test-env';

// Intercept next/headers cookies() before importing actions (same pattern as phase03b)
let currentTestCookie: string | null = null;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nextHeaders = require('next/headers');
nextHeaders.cookies = async () => ({
  get: (name: string) =>
    name === 'user_token' && currentTestCookie ? { name: 'user_token', value: currentTestCookie } : undefined,
});
// revalidatePath needs a Next.js request; there is none in a plain Node test.
// eslint-disable-next-line @typescript-eslint/no-require-imports
require('next/cache').revalidatePath = () => {};

import { z } from 'zod';
import { generateAuthToken } from '../../lib/auth';
import { parseInput, objectId, optionalDateInput, modelFieldsSchema } from '../../lib/validation';
import { DailyExpense } from '../../models/DailyExpense';
import Notification from '../../models/Notification';
import { Invoice } from '../../models/Invoice';
import MarketplaceProject from '../../models/MarketplaceProject';
import MarketplaceClient from '../../models/MarketplaceClient';
import Proposal from '../../models/Proposal';
import { ProjectRequirement } from '../../models/ProjectRequirement';
import { createDailyExpense, updateDailyExpense } from '../../app/actions/dailyExpenseActions';
import { createInvoice, updateInvoice } from '../../app/actions/invoiceActions';
import { createMarketplaceProject, updateMarketplaceProject } from '../../app/actions/marketplaceActions';
import { createMarketplaceClient, updateMarketplaceClient } from '../../actions/marketplaceClientActions';
import { createProposal, updateProposal } from '../../app/actions/proposalActions';
import { createRequirement } from '../../app/actions/requirementActions';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\n===============================================================');
    console.log('🛡️  Phase 05A: Server Action Input Validation');
    console.log('===============================================================\n');
    for (const t of this.tests) {
      try {
        await t.fn();
        console.log(`  ✅ PASS: ${t.name}`);
        this.passed++;
      } catch (error: any) {
        console.error(`  ❌ FAIL: ${t.name}`);
        console.error(`     Error: ${error.message}\n`);
        this.failed++;
      }
    }
    console.log('\n---------------------------------------------------------------');
    console.log(`Results: ${this.passed} passed, ${this.failed} failed out of ${this.tests.length} tests.`);
    console.log('---------------------------------------------------------------\n');
    if (this.failed > 0) process.exit(1);
  }
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}
function throwsWith(fn: () => unknown, pattern: RegExp, label: string) {
  try {
    fn();
  } catch (e: any) {
    assert(pattern.test(e.message), `${label}: unexpected error "${e.message}"`);
    return;
  }
  throw new Error(`${label}: expected an error`);
}

// ---- Model mocks: record what would be written, never touch a database ----
const writes: Array<{ model: string; method: string; args: any[] }> = [];
const VALID_ID = '64b7f0c2a1b2c3d4e5f60718';

function mockWrites(model: any, name: string) {
  model.create = async (doc: any) => {
    writes.push({ model: name, method: 'create', args: [doc] });
    return { _id: VALID_ID, ...doc, toObject: () => doc };
  };
  model.findByIdAndUpdate = (id: any, update: any, opts: any) => {
    writes.push({ model: name, method: 'findByIdAndUpdate', args: [id, update, opts] });
    const doc = { _id: id, platform: 'Upwork', ...update };
    const q: any = Promise.resolve(doc);
    q.lean = () => q;
    q.exec = () => q;
    return q;
  };
  model.findById = (id: any) => {
    const doc = { _id: id, status: 'Planning' };
    const q: any = Promise.resolve(doc);
    q.lean = () => q;
    q.exec = () => q;
    return q;
  };
  model.findOne = () => {
    const q: any = Promise.resolve(null);
    q.lean = () => q;
    q.exec = () => q;
    return q;
  };
  model.countDocuments = async () => 0;
}
mockWrites(DailyExpense, 'DailyExpense');
mockWrites(Notification, 'Notification');
mockWrites(Invoice, 'Invoice');
mockWrites(MarketplaceProject, 'MarketplaceProject');
mockWrites(MarketplaceClient, 'MarketplaceClient');
mockWrites(Proposal, 'Proposal');
mockWrites(ProjectRequirement, 'ProjectRequirement');

async function signInAs(role: 'owner' | 'editor') {
  const user = role === 'owner' ? mockUserStore['u_o'] : mockUserStore['u_e'];
  currentTestCookie = await generateAuthToken({
    id: user._id,
    email: user.email,
    role,
    sessionId: role === 'owner' ? 'session_mock_valid_owner' : 'session_mock_valid_123',
    tokenVersion: 0,
  });
}
function lastWrite(model: string) {
  return [...writes].reverse().find((w) => w.model === model);
}

const runner = new TestRunner();

// -------------------------------------------------------------------------
// 1. parseInput helper
// -------------------------------------------------------------------------
const sample = z.object({ name: z.string(), when: optionalDateInput }).partial();

runner.test('1.1: refuses top-level MongoDB operators', () => {
  throwsWith(() => parseInput(sample, { name: 'x', $set: { role: 'owner' } }), /Invalid field name: \$set/, '$set');
  throwsWith(() => parseInput(sample, { $unset: { name: 1 } }), /\$unset/, '$unset');
});

runner.test('1.2: refuses nested operators and dotted keys', () => {
  throwsWith(() => parseInput(sample, { name: { $ne: null } }), /name\.\$ne/, 'nested $ne');
  throwsWith(() => parseInput(sample, { list: [{ 'a.b': 1 }] }), /a\.b/, 'dotted key in array');
});

runner.test('1.3: drops unknown fields and keeps absent ones absent', () => {
  const out = parseInput(sample, { name: 'x', role: 'owner', _id: 'abc' });
  assert(JSON.stringify(out) === '{"name":"x"}', `got ${JSON.stringify(out)}`);
});

runner.test('1.4: an empty date field clears the date', () => {
  const out = parseInput(sample, { when: '' });
  assert(out.when === null, `got ${String(out.when)}`);
  const out2 = parseInput(sample, { when: '2026-03-04' });
  assert(out2.when instanceof Date, 'date string is converted to a Date');
});

runner.test('1.5: wrong types give a readable error with the field name', () => {
  throwsWith(() => parseInput(sample, { name: 42 }), /Invalid input\. name:/, 'type error');
});

runner.test('1.6: objectId accepts only 24-character hex ids', () => {
  assert(parseInput(objectId, VALID_ID) === VALID_ID, 'valid id');
  throwsWith(() => parseInput(objectId, { $ne: null }), /\$ne/, 'operator object as id');
  throwsWith(() => parseInput(objectId, 'not-an-id'), /Invalid id/, 'malformed id');
});

runner.test('1.7: modelFieldsSchema keeps model fields and drops database-owned ones', () => {
  const schema = modelFieldsSchema(Proposal, ['viewCount']);
  const out = parseInput(schema, { title: 'T', viewCount: 99, _id: 'x', createdAt: 'y', hacked: true });
  assert(JSON.stringify(out) === '{"title":"T"}', `got ${JSON.stringify(out)}`);
});

// -------------------------------------------------------------------------
// 2. Actions
// -------------------------------------------------------------------------
const expense = {
  amount: '12.5',
  category: 'Utilities',
  description: 'Internet',
  date: '2026-12-01T00:00:00.000Z',
  paymentMethod: 'Cash',
};

runner.test('2.1: createDailyExpense validates and converts the amount', async () => {
  await signInAs('owner');
  const res = await createDailyExpense({ ...expense, _id: VALID_ID, createdAt: 'x' });
  assert(res.success, `create failed: ${res.error}`);
  const doc = lastWrite('DailyExpense')!.args[0];
  assert(doc.amount === 12.5 && doc.date instanceof Date, 'amount and date are converted');
  assert(!('_id' in doc) && !('createdAt' in doc), 'database-owned fields are dropped');
  // Daily expenses are kept in taka, unlike Finance.
  const note = lastWrite('Notification')!.args[0].message;
  assert(note === 'A new expense of ৳12.5 has been added under Utilities.', `unexpected notification: ${note}`);
});

runner.test('2.2: createDailyExpense refuses a missing amount', async () => {
  await signInAs('owner');
  const before = writes.length;
  const res = await createDailyExpense({ ...expense, amount: 'abc' });
  assert(!res.success && /amount/i.test(res.error || ''), `expected amount error, got ${JSON.stringify(res)}`);
  assert(writes.length === before, 'nothing is written');
});

runner.test('2.3: updateDailyExpense refuses $unset and a malformed id', async () => {
  await signInAs('owner');
  const before = writes.length;
  const r1 = await updateDailyExpense(VALID_ID, { $unset: { amount: 1 } });
  const r2 = await updateDailyExpense({ $ne: null } as any, { amount: 1 });
  assert(!r1.success && !r2.success, 'both are refused');
  assert(writes.length === before, 'nothing is written');
});

runner.test('2.4: updateDailyExpense runs model validators', async () => {
  await signInAs('owner');
  const res = await updateDailyExpense(VALID_ID, { amount: 5 });
  assert(res.success, `update failed: ${res.error}`);
  const [, update, opts] = lastWrite('DailyExpense')!.args;
  assert(JSON.stringify(update) === '{"amount":5}', `update was ${JSON.stringify(update)}`);
  assert(opts?.runValidators === true, 'runValidators is set');
});

runner.test('2.5: createInvoice keeps line items and drops temp/unknown fields', async () => {
  await signInAs('editor');
  const res = await createInvoice({
    clientName: 'Acme',
    issueDate: '2026-12-01',
    dueDate: '2026-12-15',
    items: [{ description: 'Work', quantity: 2, rate: 50, total: 100, _id: VALID_ID, id: 7 }],
    subtotal: 100,
    taxRate: 0,
    taxAmount: 0,
    discountAmount: 0,
    total: 100,
    companySignature: 'Team',
  });
  assert(res.success, `create failed: ${res.error}`);
  const doc = lastWrite('Invoice')!.args[0];
  assert(doc.items.length === 1 && doc.items[0]._id === VALID_ID, 'item and its database id kept');
  assert(!('id' in doc.items[0]), 'temporary browser id dropped');
  assert(!('companySignature' in doc), 'unknown field dropped');
  assert(/^INV-\d{4}-001$/.test(doc.invoiceNumber), `invoice number generated: ${doc.invoiceNumber}`);
});

runner.test('2.6: updateInvoice refuses a nested operator in line items', async () => {
  await signInAs('editor');
  const res = await updateInvoice(VALID_ID, { items: [{ description: { $gt: '' } }] });
  assert(!res.success, 'refused');
});

runner.test('2.7: createMarketplaceProject accepts task titles as plain text', async () => {
  await signInAs('editor');
  const res = await createMarketplaceProject({
    title: 'Site',
    platform: 'Upwork',
    clientId: '',
    clientDetails: { clientName: 'Bob' },
    tasks: ['Design', 'Build'],
    startDate: '2026-12-01',
    deadline: '',
  });
  assert(res.success, `create failed: ${res.error}`);
  const doc = lastWrite('MarketplaceProject')!.args[0];
  assert(doc.tasks[0].title === 'Design' && doc.tasks[0].completed === false, 'string task becomes an object');
  assert(doc.clientId === undefined, 'empty client id is dropped');
  assert(doc.deadline === null, 'empty deadline is cleared');
});

runner.test('2.8: updateMarketplaceProject drops an invalid client id and keeps the rest', async () => {
  await signInAs('editor');
  const res = await updateMarketplaceProject(VALID_ID, { progress: '40', clientId: 'bad' });
  assert(res.success, `update failed: ${res.error}`);
  const [, update] = lastWrite('MarketplaceProject')!.args;
  assert(JSON.stringify(update) === '{"progress":40}', `update was ${JSON.stringify(update)}`);
});

runner.test('2.9: marketplace client create/update are validated', async () => {
  await signInAs('editor');
  const r1 = await createMarketplaceClient({ name: '', platform: 'Direct' });
  assert(!r1.success, 'empty name refused');
  const r2 = await updateMarketplaceClient(VALID_ID, { totalSpent: '250', $where: '1' });
  assert(!r2.success, '$where refused');
});

runner.test('2.10: proposals cannot set the client signature or view count', async () => {
  await signInAs('editor');
  const res = await createProposal({
    title: 'Website',
    clientName: 'Acme',
    items: [{ title: 'Design', quantity: 1, rate: 10, total: 10 }],
    subtotal: 10,
    total: 10,
    viewCount: 500,
    clientSignature: { name: 'Forged', signedAt: new Date() },
  });
  assert(res.success, `create failed: ${res.error}`);
  const doc = lastWrite('Proposal')!.args[0];
  assert(!('viewCount' in doc) && !('clientSignature' in doc), 'server-owned fields dropped');
  assert(doc.items.length === 1 && doc.proposalNumber, 'items and number kept');

  const res2 = await updateProposal(VALID_ID, { title: 'X', declineReason: 'forged' });
  assert(res2.success, `update failed: ${res2.error}`);
  const [, update] = lastWrite('Proposal')!.args;
  assert(!('declineReason' in update), 'declineReason dropped on update');
});

runner.test('2.11: requirements cannot set the client sign-off', async () => {
  await signInAs('editor');
  const res = await createRequirement({
    title: 'App',
    clientName: 'Acme',
    clientEmail: 'a@acme.test',
    clientSignoff: { signed: true },
  });
  assert(res.success, `create failed: ${res.error}`);
  const doc = lastWrite('ProjectRequirement')!.args[0];
  assert(!('clientSignoff' in doc), 'clientSignoff dropped');
  assert(doc.slug && doc.docNumber, 'slug and number generated');
});

runner.run().finally(() => {
  currentTestCookie = null;
});
