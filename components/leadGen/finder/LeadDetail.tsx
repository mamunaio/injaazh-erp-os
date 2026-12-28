'use client';

import React, { useState } from 'react';
import { ArrowLeft, Check, CircleAlert, ExternalLink, EyeOff, Undo2, UserPlus } from 'lucide-react';
import type { FoundLeadView } from '@/lib/leadGen/finder/types';

const webAddress = (value: string) => (/^https?:\/\//i.test(value) ? value : `https://${value}`);
/** Only addresses a browser opens as a page: the list is open to anyone, so a link is never trusted as it is. */
const safeLink = (value: string): string => {
  try {
    const url = new URL(webAddress(value));
    return /^https?:$/.test(url.protocol) ? url.toString() : '';
  } catch {
    return '';
  }
};

function Out({ href, children }: { href: string; children: React.ReactNode }) {
  const to = safeLink(href);
  if (!to) return null;
  return (
    <a href={to} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-ink hover:underline">
      {children} <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
    </a>
  );
}

const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

interface Props {
  lead: FoundLeadView;
  readOnly: boolean;
  saving: boolean;
  onBack: () => void;
  onAdd: (fields: { contactName: string; businessEmail: string; gap: string }) => void;
  onSetAside: (value: boolean) => void;
}

/** One found business: what was read, where it was read, and what to settle before it becomes a prospect. */
export default function LeadDetail({ lead, readOnly, saving, onBack, onAdd, onSetAside }: Props) {
  const { place, site, judgement: j } = lead;
  const [contactName, setContactName] = useState(j.owner?.sure ? j.owner.name : '');
  const [businessEmail, setBusinessEmail] = useState(j.email?.email || '');
  // Nothing doubtful goes into a mail by itself: it has to be taken over with a press.
  const [gap, setGap] = useState(j.problem?.sure ? j.problem.detail : '');

  const names = [j.owner, ...(site?.otherNames || [])].filter((o) => o !== null && o !== undefined).filter((o) => o.name !== contactName);
  const problems = (site?.problems.length ? site.problems : j.problem ? [j.problem] : []).filter((p) => p.detail !== gap);
  const emails = [...(site?.emails || []), ...(j.email ? [j.email] : [])].filter((e, i, all) => all.findIndex((x) => x.email === e.email) === i);
  const search = `${place.name} ${place.city} ${place.state}`;
  const open = !lead.prospectId && !lead.known && !readOnly;

  return (
    <article aria-label={place.name} className="rounded-3xl border border-line bg-surface p-5 sm:p-7">
      <button type="button" onClick={onBack} className="btn btn-quiet mb-4 lg:hidden">
        <ArrowLeft /> List
      </button>

      <header>
        <h2 className="break-words text-xl font-extrabold leading-tight text-primary sm:text-2xl">{place.name}</h2>
        <p className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-secondary">
          <span>{[place.address, place.city, place.state].filter(Boolean).join(', ') || 'No address'}</span>
          {place.phone && <a href={`tel:${place.phone.replace(/\D/g, '')}`} className="font-semibold text-brand-ink hover:underline">{place.phone}</a>}
          {(site?.url || place.website) && <Out href={site?.url || place.website}>Website</Out>}
          {place.facebook && <Out href={place.facebook}>Facebook</Out>}
        </p>
      </header>

      {lead.prospectId ? (
        <p className="mt-5 flex items-center gap-2 rounded-2xl bg-emerald-100 px-4 py-3 text-xs font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
          <Check className="h-4 w-4 shrink-0" /> In Prospects.
          <a href={`/lead-gen/prospects?lead=${encodeURIComponent(lead.prospectId)}`} className="underline">Open it</a>
        </p>
      ) : (
        lead.known && <p className="mt-5 rounded-2xl bg-surface-raised px-4 py-3 text-xs font-semibold text-primary">{lead.known}</p>
      )}

      {j.verdict === 'out' || j.verdict === 'fine' ? (
        <p className="mt-5 rounded-2xl bg-surface-raised px-4 py-3 text-sm text-primary">{j.reason}</p>
      ) : (
        <>
          {j.problem && (
            <section className="mt-5 rounded-2xl bg-sun px-4 py-3.5 text-sun-ink">
              <h3 className="text-xs">{j.problem.sure ? 'Proven problem' : 'Perhaps a problem'}</h3>
              <p className="text-sm font-semibold leading-snug">{j.problem.detail}</p>
              {j.problem.url && safeLink(j.problem.url) && (
                <a href={safeLink(j.problem.url)} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold underline">
                  {site?.state === 'read' ? 'See it on the page' : 'Open the address'} <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                </a>
              )}
            </section>
          )}

          {j.checks.length > 0 && (
            <section className="mt-5">
              <h3 className="text-xs font-bold text-primary">Before you write</h3>
              <ul className="mt-1.5 space-y-1 text-xs text-primary">
                {j.checks.map((c) => (
                  <li key={c} className="flex gap-2"><CircleAlert aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-300" /> {c}</li>
                ))}
              </ul>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                <Out href={`https://www.google.com/search?q=${encodeURIComponent(`${search} owner`)}`}>Search the owner</Out>
                <Out href={`https://www.bbb.org/search?find_text=${encodeURIComponent(place.name)}&find_loc=${encodeURIComponent(`${place.city}, ${place.state}`)}`}>Look on BBB</Out>
                <Out href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(search)}`}>Reviews on Google Maps</Out>
              </p>
            </section>
          )}
        </>
      )}

      {j.owner && (
        <section className="mt-5 border-t border-line pt-4 text-xs">
          <h3 className="text-secondary">{j.owner.sure ? `${j.owner.role}, as its site says` : 'Perhaps the owner'}</h3>
          <p className="text-sm font-bold text-primary">{j.owner.name}</p>
          {j.owner.url ? (
            <>
              <blockquote className="mt-0.5 break-words text-primary">“{j.owner.quote}”</blockquote>
              <Out href={j.owner.url}>{shortUrl(j.owner.url)}</Out>
            </>
          ) : (
            <p className="text-secondary">Only the name of the business says so.</p>
          )}
        </section>
      )}

      {open && j.verdict !== 'out' && (
        <form
          className="mt-5 space-y-4 border-t border-line pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            onAdd({ contactName, businessEmail, gap });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="found-owner" className="text-xs text-secondary">Who you write to</label>
              <input id="found-owner" className="control mt-1" value={contactName} maxLength={120} onChange={(e) => setContactName(e.target.value)} placeholder="Not known yet" />
              <Chips items={names.map((n) => n.name)} onPick={setContactName} />
            </div>
            <div className="min-w-0">
              <label htmlFor="found-email" className="text-xs text-secondary">Email, not verified</label>
              <input id="found-email" type="email" required className="control mt-1" value={businessEmail} onChange={(e) => setBusinessEmail(e.target.value)} placeholder="None found" />
              <p className="mt-1 break-words text-xs text-secondary">
                {emails.find((e) => e.email === businessEmail) && (
                  <>From {shortUrl(emails.find((e) => e.email === businessEmail)!.source)}</>
                )}
              </p>
              <Chips items={emails.map((e) => e.email).filter((e) => e !== businessEmail)} onPick={setBusinessEmail} />
            </div>
          </div>
          <div>
            <label htmlFor="found-gap" className="text-xs text-secondary">What you noticed. It can go into the mail as {'{{gap}}'}</label>
            <textarea id="found-gap" className="control mt-1" rows={3} maxLength={600} value={gap} onChange={(e) => setGap(e.target.value)} placeholder="Nothing proven yet" />
            <Chips items={problems.map((p) => p.detail)} onPick={setGap} />
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button type="submit" disabled={saving} className="btn btn-primary w-full sm:w-auto">
              <UserPlus /> {saving ? 'Adding…' : 'Add to Prospects'}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => onSetAside(!lead.setAside)}>
              {lead.setAside ? <><Undo2 /> Put back in the list</> : <><EyeOff /> Not for us</>}
            </button>
          </div>
        </form>
      )}

      <section className="mt-6 border-t border-line pt-4 text-xs text-secondary">
        {site && <p>{site.note} {site.pagesRead.length > 0 && site.pagesRead.map((u) => shortUrl(u)).join(', ')}</p>}
        <p>{place.miles} miles from the middle of town. {place.sourceDate && `Its entry in the business list is from ${place.sourceDate}.`}</p>
      </section>
    </article>
  );
}

function Chips({ items, onPick }: { items: string[]; onPick: (value: string) => void }) {
  if (!items.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {[...new Set(items)].slice(0, 4).map((item) => (
        <button key={item} type="button" className="chip max-w-full" onClick={() => onPick(item)}>
          <span className="min-w-0 [overflow-wrap:anywhere]">Use “{item}”</span>
        </button>
      ))}
    </div>
  );
}
