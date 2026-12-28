import crypto from 'node:crypto';
import connectToDatabase from '@/lib/mongodb';
import { createNotification } from '@/lib/notificationService';
import { FoundLeadModel, LeadSearchModel, PlaceIndexModel } from '@/models/leadGen/leadFinder';
import { blockedAddresses, savedProspects } from '../importRows';
import { boxAround, cityByName, milesBetween } from './cities';
import { takesMail } from './fetchPage';
import { judge, sortOut } from './judge';
import { buildIndex, newestRelease, ownHost, readPlaces, type Place, type PlaceIndex } from './overture';
import { NOT_A_CONTRACTOR, tradeById } from './trades';
import { ACTIVE, type FoundLeadRecord, type LeadSearchRecord } from './types';
import { visitSite, type SiteVisit } from './visit';

/**
 * Works off the searches inside the running ERP, one at a time and a few websites at once, so the rest
 * of the ERP stays quick. Everything is saved lead by lead. When the server restarts in the middle, the
 * next look at the page goes on where it stopped. Several servers can share the database (the live site
 * and a PC): the one that holds the lease works.
 */

const AT_ONCE = 5;
/** One search takes the closest ones up to this number. */
export const MOST_LEADS = 500;
const LEASE_MS = 90_000;
const SITE_LIMIT_MS = 120_000;
const ME = crypto.randomUUID();

const lease = () => new Date(Date.now() + LEASE_MS);
// Survives a hot reload during development.
const busy = globalThis as unknown as { leadFinderBusy?: boolean };

/** Starts work when there is some and nobody does it. Returns at once. */
export function wakeFinder(): void {
  if (busy.leadFinderBusy) return;
  busy.leadFinderBusy = true;
  void work()
    .catch((error) => console.error('[find-leads]', (error as Error).message))
    .finally(() => {
      busy.leadFinderBusy = false;
    });
}

async function work(): Promise<void> {
  await connectToDatabase();
  for (;;) {
    if (await LeadSearchModel.exists({ status: { $in: ACTIVE }, worker: { $ne: ME }, leaseUntil: { $gt: new Date() } })) return;
    const search = await LeadSearchModel.findOneAndUpdate(
      { status: { $in: ACTIVE }, $or: [{ worker: ME }, { leaseUntil: null }, { leaseUntil: { $lte: new Date() } }] },
      { $set: { worker: ME, leaseUntil: lease() } },
      { sort: { createdAt: 1 }, new: true }
    ).lean();
    if (!search) return;
    const id = String(search._id);
    const beat = setInterval(() => void LeadSearchModel.updateOne({ _id: id, worker: ME }, { $set: { leaseUntil: lease() } }).catch(() => {}), LEASE_MS / 4);
    try {
      if (search.status !== 'checking') await listBusinesses(id, search);
      await checkWebsites(id);
      await finish(id, search);
    } catch (error) {
      console.error('[find-leads]', (error as Error).message);
      await LeadSearchModel.updateOne({ _id: id }, { $set: { status: 'failed', error: (error as Error).message.slice(0, 300), finishedAt: new Date(), leaseUntil: null } });
    } finally {
      clearInterval(beat);
    }
  }
}

/** This month's index, read once and kept in the database. */
async function placeIndex(): Promise<PlaceIndex> {
  const release = await newestRelease();
  const saved = await PlaceIndexModel.findOne({ release }).lean();
  if (saved) return { release: saved.release, files: saved.files };
  const index = await buildIndex(release);
  await PlaceIndexModel.updateOne({ release }, { $set: index }, { upsert: true });
  // The files of older months disappear, so their index is of no use.
  await PlaceIndexModel.deleteMany({ release: { $ne: release } });
  return index;
}

const active = async (id: string) => Boolean(await LeadSearchModel.exists({ _id: id, status: { $in: ACTIVE } }));

async function listBusinesses(id: string, search: LeadSearchRecord): Promise<void> {
  const trade = tradeById(search.trade);
  const city = cityByName(search.city, search.state);
  if (!trade || !city) throw new Error('This town or kind of business is not known.');
  await LeadSearchModel.updateOne({ _id: id }, { $set: { status: 'listing' } });
  // A search that stopped half way through this step starts it again.
  await FoundLeadModel.deleteMany({ searchId: id });

  const index = await placeIndex();
  const fits = (p: Place) =>
    !NOT_A_CONTRACTOR.test(`${p.category} ${p.basicCategory}`) &&
    (trade.words.test(p.category.replace(/_/g, ' ')) || trade.words.test(p.name)) &&
    milesBetween(city, p) <= search.miles;
  const places = (await readPlaces(index, boxAround(city, search.miles), fits)).sort((a, b) => milesBetween(city, a) - milesBetween(city, b));
  const { leads, left } = sortOut(places, search.state);
  const near = leads.sort((a, b) => milesBetween(city, a) - milesBetween(city, b)).slice(0, MOST_LEADS);
  const withMiles = (p: Place) => ({ ...p, miles: Math.round(milesBetween(city, p) * 10) / 10 });
  const base = { searchId: id, site: null, known: '', prospectId: '', setAside: false };
  const rows: FoundLeadRecord[] = [
    ...near.map((place, order) => ({ ...base, order, waiting: true, place: withMiles(place), judgement: null })),
    ...left.slice(0, 1000).map(({ place, reason }, i) => ({
      ...base, order: near.length + i, waiting: false, place: withMiles(place),
      judgement: { verdict: 'out' as const, reason, checks: [], score: 0, owner: null, problem: null, email: null },
    })),
  ];
  if (rows.length) await FoundLeadModel.insertMany(rows);
  if (!(await active(id))) return;
  await LeadSearchModel.updateOne(
    { _id: id },
    { $set: { status: 'checking', release: index.release, found: places.length, beyond: leads.length - near.length, total: near.length, checked: 0 } }
  );
}

const within = <T,>(ms: number, job: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout;
  return Promise.race([job, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('The website took too long.')), ms); })]).finally(() => clearTimeout(timer));
};

const unread = (note: string): SiteVisit => ({
  state: 'unread', note, url: '', pagesRead: [], title: '', words: '', owner: null, otherNames: [], problems: [], emails: [], franchise: false, noTransfer: false,
});

async function checkWebsites(id: string): Promise<void> {
  // Whom the ERP knows already, as it stands when the check begins. Adding looks again.
  const prospects = await savedProspects();
  const knownMails = new Set(prospects.map((p) => (p.businessEmail || '').toLowerCase()).filter(Boolean));
  const knownSites = new Set(prospects.map((p) => ownHost(p.website)).filter(Boolean));
  const domains = new Map<string, Promise<boolean | null>>();
  const mailArrives = (email: string) => {
    const domain = email.split('@')[1] || '';
    if (!domains.has(domain)) domains.set(domain, takesMail(domain));
    return domains.get(domain)!;
  };

  const queue = await FoundLeadModel.find({ searchId: id, waiting: true }).sort({ order: 1 }).select({ place: 1 }).lean();
  let going = true;
  const one = async () => {
    for (let lead = queue.shift(); lead && going; lead = queue.shift()) {
      const { place } = lead;
      let visit: SiteVisit;
      try {
        visit = await within(SITE_LIMIT_MS, visitSite(place.website, { company: place.name, phone: place.phone, guessed: place.guessed }));
      } catch (error) {
        visit = unread(`${(error as Error).message} Open it by hand.`);
      }
      const reachable = await Promise.all(visit.emails.map(async (e) => (await mailArrives(e.email)) !== false));
      visit = { ...visit, emails: visit.emails.filter((_, i) => reachable[i]).slice(0, 4) };
      const listed = place.email && (await mailArrives(place.email)) === false ? '' : place.email;
      const judgement = judge({ ...place, email: listed }, visit);
      const email = judgement.email?.email || '';
      const site = ownHost(visit.url || place.website);
      const known =
        (email && knownMails.has(email)) || (site && knownSites.has(site)) ? 'Already in Prospects.' : email ? (await blockedAddresses([email])).get(email) || '' : '';
      const { words: _words, franchise: _franchise, noTransfer: _noTransfer, ...saved } = visit;
      await FoundLeadModel.updateOne({ _id: lead._id }, { $set: { waiting: false, site: saved, judgement, known } });
      const now = await LeadSearchModel.findOneAndUpdate({ _id: id }, { $inc: { checked: 1 } }, { new: true }).select({ status: 1 }).lean();
      // Stopped or deleted on the page.
      going = Boolean(now && ACTIVE.includes(now.status));
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, one));
}

async function finish(id: string, search: LeadSearchRecord): Promise<void> {
  const done = await LeadSearchModel.findOneAndUpdate(
    { _id: id, status: 'checking' },
    { $set: { status: 'done', finishedAt: new Date(), leaseUntil: null } }
  );
  if (!done) return;
  const [ready, close] = await Promise.all((['ready', 'close'] as const).map((verdict) => FoundLeadModel.countDocuments({ searchId: id, 'judgement.verdict': verdict, known: '' })));
  await createNotification(
    'lead',
    `${tradeById(search.trade)?.label} in ${search.city}, ${search.state}: ${ready} ready, ${close} almost ready`,
    `/lead-gen/find-leads?search=${id}`
  ).catch((error) => console.error('[find-leads] notification', (error as Error).message));
}
