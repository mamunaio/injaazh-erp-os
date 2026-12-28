import { judge, sortOut } from '../../lib/leadGen/finder/judge';
import type { fetchPage } from '../../lib/leadGen/finder/fetchPage';
import { visitSite } from '../../lib/leadGen/finder/visit';
import { FoundLeadModel, LeadSearchModel } from '../../models/leadGen/leadFinder';
import { openMadeUp, PLACES } from '../helpers/madeUpSites';

/** A finished search over made-up websites, judged by the real rules. */
export async function seedFindLeads(): Promise<void> {
  const { leads, left } = sortOut(PLACES, 'NC');
  const search = await LeadSearchModel.create({
    city: 'Raleigh', state: 'NC', trade: 'painting', miles: 25, status: 'done', startedBy: 'E2E Owner', release: 'made up',
    found: PLACES.length, total: leads.length, checked: leads.length, finishedAt: new Date(),
  });
  const base = { searchId: String(search._id), waiting: false, known: '', prospectId: '', setAside: false };
  let order = 0;
  for (const place of leads) {
    const visit = await visitSite(place.website, {
      company: place.name, phone: place.phone, gapMs: 0, open: openMadeUp as typeof fetchPage, online: async () => true, gone: async () => true,
    });
    const { words: _words, franchise: _franchise, noTransfer: _noTransfer, ...site } = visit;
    await FoundLeadModel.create({ ...base, order: order++, place: { ...place, miles: 2 + order }, site, judgement: judge(place, visit) });
  }
  for (const { place, reason } of left) {
    await FoundLeadModel.create({
      ...base, order: order++, place: { ...place, miles: 4 }, site: null,
      judgement: { verdict: 'out', reason, checks: [], score: 0, owner: null, problem: null, email: null },
    });
  }
}
