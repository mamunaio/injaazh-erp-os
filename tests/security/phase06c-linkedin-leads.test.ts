/**
 * Phase 06C: LinkedIn leads in Prospects
 *
 * Verifies:
 * 1. A LinkedIn lead saves without an email; an email prospect, old records included, still needs one.
 * 2. Steps, names, links and dates of a LinkedIn lead.
 * 3. Spreadsheet import: LinkedIn rows, email rows, reasons for rows left out, no duplicates, no blocked addresses.
 * 4. The email engine never picks up a LinkedIn lead and email events never move one along.
 *
 * All people here are invented. Run via: npx tsx tests/security/phase06c-linkedin-leads.test.ts
 */

import './test-env';
import { LeadGenDailyLogModel, LeadGenProspectModel } from '../../models/leadGen';
import { EMAIL_AUDIENCE, linkedInHref, missingDetails, prospectTitle, statusPatch, statusesFor } from '../../lib/leadGen/channels';
import { stageOf } from '../../lib/leadGen/focusQueue';
import { planProspectImport, readProspectRow } from '../../lib/leadGen/prospectImport';
import { syncOutreachToLeadGen } from '../../lib/outreach/leadGenSync';
import type { Prospect, ProspectStatus } from '../../types/leadGen';
import { memModel } from './helpers/mem-model';

class TestRunner {
  private passed = 0;
  private failed = 0;
  private tests: Array<{ name: string; fn: () => Promise<void> | void }> = [];
  test(name: string, fn: () => Promise<void> | void) {
    this.tests.push({ name, fn });
  }
  async run() {
    console.log('\nPhase 06C: LinkedIn Leads\n');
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
    console.log(`\nResults: ${this.passed} passed, ${this.failed} failed out of ${this.tests.length} tests.\n`);
    process.exit(this.failed > 0 ? 1 : 0);
  }
}

function eq(actual: unknown, expected: unknown, label: string) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}\n       expected: ${e}\n       actual:   ${a}`);
}

const TODAY = '2026-12-23';
const runner = new TestRunner();
const problems = (doc: Record<string, unknown>) =>
  Object.keys(new LeadGenProspectModel(doc as any).validateSync()?.errors || {});

runner.test('1.1: a LinkedIn lead needs no email, everyone else does', () => {
  eq(problems({ id: 'L', company: 'Oak Realty', channel: 'linkedin', contactName: 'Alex Moran' }), [], 'LinkedIn without email');
  eq(problems({ id: 'E', company: 'Arctic Air', channel: 'email' }), ['businessEmail'], 'email prospect without email');
  eq(problems({ id: 'O', company: 'Arctic Air' }), ['businessEmail'], 'no channel means email');
  eq(problems({ id: 'O', company: 'Arctic Air', businessEmail: 'a@arctic.test', status: 'Email 1 sent' }), [], 'old-style record');
});

runner.test('1.2: every step of both channels can be saved', () => {
  for (const channel of ['email', 'linkedin'] as const) {
    for (const status of statusesFor(channel)) {
      eq(problems({ id: 'x', company: 'c', businessEmail: 'a@b.test', channel, status }), [], `${channel} ${status}`);
    }
  }
  eq(problems({ id: 'x', company: 'c', businessEmail: 'a@b.test', status: 'Winked' }), ['status'], 'unknown status');
});

runner.test('1.3: the form says what is missing for each channel', () => {
  const lead = { company: 'Oak Realty', contactName: 'Alex Moran', businessEmail: '', linkedinUrl: '' };
  eq(missingDetails({ ...lead, channel: 'linkedin' }), '', 'complete lead');
  eq(Boolean(missingDetails({ ...lead, channel: 'linkedin', contactName: ' ' })), true, 'lead without a name');
  eq(Boolean(missingDetails({ ...lead, channel: 'linkedin', linkedinUrl: 'https://example.com/in/alex' })), true, 'link to another site');
  eq(Boolean(missingDetails({ ...lead, channel: 'email' })), true, 'email prospect without email');
});

runner.test('2.1: the step bar follows a LinkedIn lead and leaves email prospects as they were', () => {
  const at = (channel: Prospect['channel'], status: ProspectStatus) => {
    const { stages, current } = stageOf({ channel, status });
    return stages[current] ?? null;
  };
  eq(statusesFor('linkedin').map((s) => at('linkedin', s)),
    ['New', 'Invited', 'Connected', 'Connected', 'Replied', 'Replied', 'Call', 'Won', null, null], 'LinkedIn');
  eq(statusesFor('email').map((s) => at(undefined, s)),
    ['New', 'New', 'Emailed', 'Emailed', 'Emailed', 'Replied', 'Replied', 'Call', 'Won', null, null], 'email');
});

runner.test('2.2: only LinkedIn addresses become links, without tracking', () => {
  eq(linkedInHref('linkedin.com/in/alex-moran'), 'https://linkedin.com/in/alex-moran', 'bare address');
  eq(linkedInHref('https://www.linkedin.com/in/alex-moran/?trk=abc#x'), 'https://www.linkedin.com/in/alex-moran/', 'query removed');
  for (const bad of ['javascript:alert(1)//linkedin.com/in/a', 'https://linkedin.com.evil.test/in/a', 'https://evil.test/linkedin.com/in/a', 'https://www.linkedin.com/', '', undefined]) {
    eq(linkedInHref(bad), '', String(bad));
  }
});

runner.test('2.3: LinkedIn steps record their day, email statuses change nothing else', () => {
  eq(statusPatch({ channel: 'linkedin' }, 'Invite sent', TODAY), { status: 'Invite sent', invitedOn: TODAY, lastContact: TODAY, nextFollowUp: '2026-12-28' }, 'invite');
  eq(statusPatch({ channel: 'linkedin', invitedOn: '2026-12-01' }, 'Invite sent', TODAY).invitedOn, '2026-12-01', 'first day kept');
  eq(statusPatch({ channel: 'linkedin' }, 'Connected', TODAY), { status: 'Connected', nextFollowUp: TODAY }, 'accepting is not our contact, but they are owed a message');
  eq(statusPatch({ channel: 'linkedin' }, 'Message sent', TODAY), { status: 'Message sent', lastContact: TODAY, nextFollowUp: '2026-12-28' }, 'message');
  eq(statusPatch({}, 'Email 1 sent', TODAY), { status: 'Email 1 sent' }, 'email');
  eq(prospectTitle({ channel: 'linkedin', company: 'Oak Realty', contactName: 'Alex Moran' }), 'Alex Moran', 'lead title');
  eq(prospectTitle({ company: 'Arctic Air', contactName: 'Sam' }), 'Arctic Air', 'email title');
});

const linkedInRow = {
  Channel: 'LinkedIn', 'Contact Name': 'Alex Moran', 'Contact Title': 'Broker/Owner', Company: 'Oak Realty',
  'LinkedIn URL': 'https://www.linkedin.com/in/alex-moran/', City: 'Austin', State: 'TX', Status: 'Invite sent',
  'Invited On': '2026-12-22', 'Connection Note': 'Hi Alex', 'Message After Accept': 'Thanks, Alex',
};

runner.test('3.1: a LinkedIn row is read in full, without an email', () => {
  const read = readProspectRow(linkedInRow);
  if ('error' in read) throw new Error(read.error);
  const p = read.prospect;
  eq([p.channel, p.contactName, p.contactTitle, p.company, p.status, p.invitedOn, p.connectionNote, p.followUpMessage, p.businessEmail],
    ['linkedin', 'Alex Moran', 'Broker/Owner', 'Oak Realty', 'Invite sent', '2026-12-22', 'Hi Alex', 'Thanks, Alex', ''], 'fields');
  eq(problems({ id: 'x', ...p }), [], 'saves');
  const bare = readProspectRow({ Name: 'Alex Moran', Company: 'Oak Realty', LinkedIn: 'linkedin.com/in/alex-moran' });
  eq('prospect' in bare && [bare.prospect.channel, bare.prospect.contactName], ['linkedin', 'Alex Moran'], 'no channel column');
});

runner.test('3.2: email rows import as before, and spreadsheet dates stay dates', () => {
  const read = readProspectRow({ company: 'Arctic Air', Email: 'hi@arctic.test', 'Review Count': '80', Rating: 4.6, Status: 'Follow-up 1', 'Last Contact': 46378 });
  if ('error' in read) throw new Error(read.error);
  const p = read.prospect;
  eq([p.channel, p.company, p.businessEmail, p.reviewCount, p.rating, p.status, p.replyTag, p.lastContact, p.notes],
    ['email', 'Arctic Air', 'hi@arctic.test', 80, 4.6, 'Follow-up 1', 'None', '2026-12-22', 'Imported from spreadsheet'], 'fields');
});

runner.test('3.3: rows left out come back with their row number and reason', () => {
  const { toAdd, skipped } = planProspectImport(
    [
      { row: 2, cells: linkedInRow },
      { row: 3, cells: { Company: 'No Contact LLC' } },
      { row: 4, cells: { ...linkedInRow, 'Contact Name': 'Bo Lee', 'LinkedIn URL': '', Status: 'Email 1 sent' } },
      { row: 6, cells: { ...linkedInRow, 'LinkedIn URL': 'linkedin.com/in/Alex-Moran' } },
    ],
    []
  );
  eq(toAdd.map((a) => a.row), [2], 'added');
  eq(skipped.map((s) => [s.row, s.name]), [[3, 'No Contact LLC'], [4, 'Bo Lee'], [6, 'Alex Moran']], 'left out');
  eq(skipped.every((s) => s.reason.length > 5), true, 'reasons');
});

runner.test('3.4: importing the same LinkedIn list twice adds nobody twice', () => {
  const rows = [{ row: 2, cells: linkedInRow }];
  const saved = planProspectImport(rows, []).toAdd.map((a) => a.prospect);
  eq(planProspectImport(rows, saved).toAdd.length, 0, 'same profile');
  eq(planProspectImport(rows, [{ ...saved[0], linkedinUrl: '' }]).toAdd.length, 0, 'same name and company');
  eq(planProspectImport(rows, [{ company: 'Oak Realty', contactName: 'Alex Moran', linkedinUrl: '' }]).toAdd.length, 1, 'an email prospect is not the same record');
});

const emailRow = { Company: 'Oak Lane Painting', 'Business Email': 'Dana@oaklane.test', Website: 'https://www.oaklane.test/', Status: 'New' };

runner.test('3.5: a business that is already in Prospects is not added again', () => {
  const rows = [{ row: 2, cells: emailRow }];
  const saved = planProspectImport(rows, []).toAdd.map((a) => a.prospect);
  eq(planProspectImport(rows, saved).skipped.map((s) => s.reason), ['Already in Prospects.'], 'same row');
  const add = (cells: object) => planProspectImport([{ row: 2, cells: { ...emailRow, ...cells } }], saved).toAdd.length;
  eq(add({ 'Business Email': 'info@oaklane.test' }), 0, 'other address, same website');
  eq(add({ Website: '' }), 0, 'same address, no website');
  eq(add({ 'Business Email': 'ann@fernhill.test', Website: 'http://fernhill.test' }), 1, 'another business');
  eq(planProspectImport([...rows, { row: 3, cells: emailRow }], []).toAdd.length, 1, 'twice in one sheet');
  const onLinkedIn = [{ company: 'Oak Lane', contactName: 'Dana Whitlock', linkedinUrl: '', channel: 'linkedin' as const, businessEmail: 'dana@oaklane.test' }];
  eq(planProspectImport(rows, onLinkedIn).toAdd.length, 0, 'already followed on LinkedIn');
});

runner.test('3.6: a shared Facebook address does not make two businesses one', () => {
  const page = { Website: 'https://www.facebook.com/somepage' };
  const rows = [
    { row: 2, cells: { ...emailRow, ...page } },
    { row: 3, cells: { ...emailRow, ...page, Company: 'Fern Hill Painting', 'Business Email': 'ann@fernhill.test' } },
  ];
  eq(planProspectImport(rows, []).toAdd.length, 2, 'both added');
});

runner.test('3.7: nobody on the do-not-email list or already written to gets in as new', () => {
  const blocked = new Map([['dana@oaklane.test', 'On the do-not-email list.']]);
  const plan = (status: string) => planProspectImport([{ row: 2, cells: { ...emailRow, Status: status } }], [], blocked);
  eq(plan('New').skipped.map((s) => s.reason), ['On the do-not-email list.'], 'new');
  eq(plan('Verified').toAdd.length, 0, 'verified');
  eq(plan('Follow-up 1').toAdd.length, 1, 'a record of what already happened');
});

const prospects = memModel(LeadGenProspectModel, 'prospect');
memModel(LeadGenDailyLogModel, 'dailylog');
const P = LeadGenProspectModel as any;
const reset = async () => {
  prospects.length = 0;
  await P.create({ id: 'old', company: 'Arctic Air', businessEmail: 'hi@arctic.test', status: 'New' });
  await P.create({ id: 'lead', company: 'Oak Realty', channel: 'linkedin', contactName: 'Alex Moran', businessEmail: '', status: 'Invite sent' });
  await P.create({ id: 'mail', company: 'Elm Realty', channel: 'linkedin', contactName: 'Bo Lee', businessEmail: 'bo@elm.test', status: 'Connected' });
};
const status = (id: string) => prospects.find((p) => p.id === id)!.status;

runner.test('4.1: campaigns can pick old email prospects but no LinkedIn lead, with or without an email', async () => {
  await reset();
  eq((await P.find(EMAIL_AUDIENCE).lean()).map((p: any) => p.id), ['old'], 'audience');
});

runner.test('4.2: an event with an empty address touches nobody', async () => {
  await reset();
  for (const eventType of ['sent', 'replied', 'bounced', 'unsubscribed'] as const) {
    await syncOutreachToLeadGen({ recipient: { sourceType: 'lead_gen_prospect', sourceId: '', email: '' } as any, eventType });
  }
  eq(['old', 'lead', 'mail'].map(status), ['New', 'Invite sent', 'Connected'], 'statuses');
});

runner.test('4.3: email events move email prospects only; an unsubscribe counts for everyone', async () => {
  await reset();
  const event = (sourceId: string, eventType: 'sent' | 'replied' | 'bounced' | 'unsubscribed', quickSend = false) =>
    syncOutreachToLeadGen({ recipient: { sourceType: 'lead_gen_prospect', sourceId, email: 'x@y.test' } as any, eventType, quickSend });
  await event('old', 'sent');
  eq(status('old'), 'Email 1 sent', 'email prospect moves');
  for (const e of ['sent', 'replied', 'bounced'] as const) await event('mail', e);
  await event('mail', 'sent', true);
  eq(status('mail'), 'Connected', 'LinkedIn lead stays');
  await event('mail', 'unsubscribed');
  eq(status('mail'), 'Suppressed', 'unsubscribe');
});

runner.run();
