import { isValidObjectId } from 'mongoose';
import connectToDatabase from '@/lib/mongodb';
import { FoundLeadModel, LeadSearchModel } from '@/models/leadGen/leadFinder';
import { importRows, type ImportRow } from '../importRows';
import { RADII } from './choices';
import { cityByName } from './cities';
import type { Verdict } from './judge';
import { formatPhone } from './overture';
import { tradeById } from './trades';
import { ACTIVE, type FoundLeadView, type LeadSearchRecord, type SearchSummary } from './types';

/** What the Find leads page asks of the database. */

const NO_COUNTS: Record<Verdict, number> = { ready: 0, close: 0, look: 0, fine: 0, out: 0 };

async function summaries(filter: Record<string, unknown>, limit = 30): Promise<SearchSummary[]> {
  const searches = await LeadSearchModel.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
  const ids = searches.map((s) => String(s._id));
  const groups = await FoundLeadModel.aggregate<{ _id: { id: string; verdict: Verdict }; n: number; added: number }>([
    { $match: { searchId: { $in: ids }, waiting: false } },
    { $group: { _id: { id: '$searchId', verdict: '$judgement.verdict' }, n: { $sum: 1 }, added: { $sum: { $cond: [{ $gt: ['$prospectId', ''] }, 1, 0] } } } },
  ]);
  return searches.map((s: LeadSearchRecord & { _id: unknown }) => {
    const id = String(s._id);
    const mine = groups.filter((g) => g._id.id === id);
    return {
      id, city: s.city, state: s.state, trade: s.trade, miles: s.miles, status: s.status, error: s.error, startedBy: s.startedBy,
      createdAt: new Date(s.createdAt || 0).toISOString(), release: s.release, found: s.found, beyond: s.beyond, total: s.total, checked: s.checked,
      counts: { ...NO_COUNTS, ...Object.fromEntries(mine.map((g) => [g._id.verdict, g.n])) },
      added: mine.reduce((sum, g) => sum + g.added, 0),
    };
  });
}

export async function listSearches(): Promise<SearchSummary[]> {
  await connectToDatabase();
  return summaries({});
}

export async function openSearch(id: string): Promise<{ search: SearchSummary; leads: FoundLeadView[] } | null> {
  if (!isValidObjectId(id)) return null;
  await connectToDatabase();
  const [search] = await summaries({ _id: id });
  if (!search) return null;
  const leads = await FoundLeadModel.find({ searchId: id, waiting: false }).sort({ 'judgement.score': -1, order: 1 }).lean();
  return {
    search,
    leads: leads.map((l) => ({ id: String(l._id), place: l.place, site: l.site, judgement: l.judgement!, known: l.known, prospectId: l.prospectId, setAside: l.setAside })),
  };
}

export async function startSearch(ask: { city: string; state: string; trade: string; miles: number }, startedBy: string): Promise<string> {
  if (!cityByName(ask.city, ask.state)) throw new Error('Pick a town from the list.');
  if (!tradeById(ask.trade)) throw new Error('Pick a kind of business.');
  if (!RADII.includes(ask.miles)) throw new Error('Pick a distance.');
  await connectToDatabase();
  // Pressing twice, or a colleague asking for the same, gives the search that is under way.
  const same = await LeadSearchModel.findOne({ ...ask, status: { $in: ACTIVE } }).select({ _id: 1 }).lean();
  if (same) return String(same._id);
  if ((await LeadSearchModel.countDocuments({ status: { $in: ACTIVE } })) >= 5) throw new Error('Five searches are waiting already. Start this one when they are done.');
  return String((await LeadSearchModel.create({ ...ask, startedBy }))._id);
}

export async function stopSearch(id: string): Promise<void> {
  await connectToDatabase();
  await LeadSearchModel.updateOne({ _id: id, status: { $in: ACTIVE } }, { $set: { status: 'stopped', finishedAt: new Date(), leaseUntil: null } });
}

export async function deleteSearch(id: string): Promise<void> {
  await connectToDatabase();
  await LeadSearchModel.deleteOne({ _id: id });
  await FoundLeadModel.deleteMany({ searchId: id });
}

export async function setAside(searchId: string, leadId: string, value: boolean): Promise<void> {
  await connectToDatabase();
  await FoundLeadModel.updateOne({ _id: leadId, searchId }, { $set: { setAside: value } });
}

export interface LeadToAdd {
  id: string;
  contactName: string;
  businessEmail: string;
  gap: string;
}

const RESULT_OF_KNOWN = 'Already in Prospects.';

/** Puts found leads into Prospects, by the same rules as a spreadsheet. `today` is the day where the user is. */
export async function addToProspects(searchId: string, wanted: LeadToAdd[], today: string) {
  await connectToDatabase();
  const found = await FoundLeadModel.find({ searchId, _id: { $in: wanted.map((w) => w.id) }, prospectId: '', waiting: false }).lean();
  const byId = new Map(found.map((f) => [String(f._id), f]));
  const list = wanted.filter((w) => byId.has(w.id));
  const rows: ImportRow[] = list.map((w, i) => {
    const { place, judgement, site } = byId.get(w.id)!;
    const owner = judgement?.owner;
    const notes = [
      `Found with Find leads on ${today}, ${place.miles} miles from the middle of town.`,
      place.phone && `Phone ${formatPhone(place.phone) || place.phone}.`,
      owner && w.contactName && owner.name === w.contactName && owner.url ? `Name read on ${owner.url}` : '',
      judgement?.email && judgement.email.email === w.businessEmail ? `Email from ${judgement.email.source}` : '',
      judgement?.problem?.url && w.gap ? `Problem seen on ${judgement.problem.url}` : '',
    ].filter(Boolean);
    return {
      row: i,
      cells: {
        company: place.name, contactname: w.contactName, contacttitle: owner && owner.name === w.contactName && owner.url ? owner.role : '',
        businessemail: w.businessEmail, emailverified: 'Pending', website: site?.state === 'read' && site.url ? site.url : place.website, city: place.city, state: place.state,
        gap: w.gap, status: 'New', channel: 'email', notes: notes.join('\n'),
      },
    };
  });
  const { added, skipped } = await importRows(rows);
  await Promise.all([
    ...added.map(({ row, prospect }) => FoundLeadModel.updateOne({ _id: list[row].id }, { $set: { prospectId: prospect.id } })),
    ...skipped.filter((s) => s.reason === RESULT_OF_KNOWN || /written to|do-not-email/.test(s.reason)).map((s) => FoundLeadModel.updateOne({ _id: list[s.row].id }, { $set: { known: s.reason } })),
  ]);
  return {
    added: added.map(({ row, prospect }) => ({ id: list[row].id, prospectId: prospect.id })),
    skipped: skipped.map((s) => ({ id: list[s.row].id, name: s.name, reason: s.reason })),
  };
}
