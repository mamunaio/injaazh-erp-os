'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, Square, Trash2, UserPlus } from 'lucide-react';
import { notify } from '@/lib/notify';
import { localDateStr } from '@/lib/leadGen/dashboardMetrics';
import { RADII, TRADE_LABELS } from '@/lib/leadGen/finder/choices';
import { ACTIVE, type FoundLeadView, type SearchSummary } from '@/lib/leadGen/finder/types';
import type { Verdict as Group } from '@/lib/leadGen/finder/judge';
import CustomSelect from '@/components/ui/CustomSelect';
import { EmptyNote, PageHeader, Tabs } from '@/components/ui/page';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import CityField, { type Town } from './CityField';
import LeadDetail from './LeadDetail';

const GROUPS: { id: Group; label: string; note: string }[] = [
  { id: 'ready', label: 'Ready', note: 'Owner, email and a problem that its own site proves.' },
  { id: 'close', label: 'Almost ready', note: 'A problem and an email are there. One thing is left for you to look up, mostly the owner.' },
  { id: 'look', label: 'More to find', note: 'No website or no email, or the site lets no program in.' },
  { id: 'fine', label: 'No problem found', note: 'The site was read and gives no reason to write.' },
  { id: 'out', label: 'Left out', note: 'Chains, repeats, closed ones and websites that belong to somebody else.' },
];

const api = async <T,>(path: string, init?: RequestInit): Promise<T> => {
  const res = await fetch(`/api/lead-gen/find-leads${path}`, { cache: 'no-store', ...init, headers: init?.body ? { 'Content-Type': 'application/json' } : undefined });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'That did not work. Try again.');
  return body as T;
};

const title = (s: SearchSummary) => `${TRADE_LABELS[s.trade] || s.trade} in ${s.city}, ${s.state}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const running = (s: SearchSummary | undefined) => Boolean(s && ACTIVE.includes(s.status));

export default function FindLeadsView({ readOnly, wanted, onAdded }: { readOnly: boolean; wanted: string; onAdded: () => void }) {
  const { confirm } = useConfirm();
  const [searches, setSearches] = useState<SearchSummary[] | null>(null);
  const [failed, setFailed] = useState('');
  const [openId, setOpenId] = useState(wanted);
  const [leads, setLeads] = useState<FoundLeadView[]>([]);
  const [loadedId, setLoadedId] = useState('');
  const [group, setGroup] = useState<Group | ''>('');
  const [leadId, setLeadId] = useState('');
  const [detailOpen, setDetailOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const current = searches?.find((s) => s.id === openId);

  const loadList = useCallback(async () => {
    try {
      const { searches: list } = await api<{ searches: SearchSummary[] }>('');
      setSearches(list);
      setFailed('');
      setOpenId((id) => (list.some((s) => s.id === id) ? id : list[0]?.id || ''));
    } catch (error) {
      setFailed((error as Error).message);
      setSearches((old) => old || []);
    }
  }, []);

  const loadLeads = useCallback(async (id: string) => {
    try {
      const { search, leads: found } = await api<{ search: SearchSummary; leads: FoundLeadView[] }>(`/${id}`);
      setSearches((list) => (list || []).map((s) => (s.id === id ? search : s)));
      setLeads(found);
      setLoadedId(id);
      setFailed('');
    } catch (error) {
      setFailed((error as Error).message);
    }
  }, []);

  useEffect(() => void loadList(), [loadList]);
  useEffect(() => {
    if (openId) void loadLeads(openId);
  }, [openId, loadLeads]);
  const busy = running(current);
  useEffect(() => {
    if (!openId || !busy) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && void loadLeads(openId), 3000);
    return () => clearInterval(timer);
  }, [openId, busy, loadLeads]);

  const mine = loadedId === openId ? leads : [];
  // What is in Prospects, known or set aside goes to the end of its list.
  const later = (l: FoundLeadView) => Number(Boolean(l.prospectId || l.known || l.setAside));
  const counts = useMemo(() => {
    const c = { ready: 0, close: 0, look: 0, fine: 0, out: 0 };
    for (const l of leads) c[l.judgement.verdict]++;
    return c;
  }, [leads]);
  const shownGroup: Group = group || (counts.ready ? 'ready' : counts.close ? 'close' : counts.look ? 'look' : 'close');
  const shown = useMemo(
    () => mine.filter((l) => l.judgement.verdict === shownGroup).sort((a, b) => later(a) - later(b)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [leads, loadedId, openId, shownGroup]
  );
  const selected = shown.find((l) => l.id === leadId) || shown[0];
  const addable = shown.filter((l) => !later(l) && l.judgement.verdict === 'ready');

  const open = (id: string) => {
    setOpenId(id);
    setGroup('');
    setLeadId('');
    setDetailOpen(false);
    window.history.replaceState(null, '', `/lead-gen/find-leads?search=${id}`);
  };

  const add = async (list: { id: string; contactName: string; businessEmail: string; gap: string }[]) => {
    setSaving(true);
    try {
      const done = await api<{ added: { id: string; prospectId: string }[]; skipped: { id: string; name: string; reason: string }[] }>(`/${openId}/add`, {
        method: 'POST',
        body: JSON.stringify({ leads: list, today: localDateStr() }),
      });
      const at = shown.findIndex((l) => l.id === list[0].id);
      const next = shown.slice(at + 1).find((l) => !later(l) && !list.some((x) => x.id === l.id));
      await loadLeads(openId);
      if (done.added.length) {
        notify.success(done.added.length === 1 ? `Added ${shown.find((l) => l.id === done.added[0].id)?.place.name} to Prospects` : `Added ${done.added.length} to Prospects`);
        onAdded();
        if (list.length === 1 && next) setLeadId(next.id);
      }
      if (done.skipped.length) notify.error(done.skipped.length === 1 ? `${done.skipped[0].name}: ${done.skipped[0].reason}` : `${done.skipped.length} were left out. Open them to see why.`);
    } catch (error) {
      notify.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const putAside = async (lead: FoundLeadView, value: boolean) => {
    const set = (v: boolean) => setLeads((list) => list.map((l) => (l.id === lead.id ? { ...l, setAside: v } : l)));
    const at = shown.findIndex((l) => l.id === lead.id);
    const next = shown.slice(at + 1).find((l) => !later(l));
    set(value);
    if (value && next) setLeadId(next.id);
    await api(`/${openId}`, { method: 'PATCH', body: JSON.stringify({ lead: lead.id, setAside: value }) }).catch((error) => {
      set(!value);
      notify.error((error as Error).message);
    });
  };

  const stop = async () => {
    await api(`/${openId}`, { method: 'PATCH', body: JSON.stringify({ stop: true }) }).catch((error) => notify.error((error as Error).message));
    await loadLeads(openId);
  };
  const remove = async () => {
    if (!current) return;
    const yes = await confirm({
      title: 'Delete this search?',
      message: `${title(current)} and its ${current.total} businesses go away. Leads you added stay in Prospects.`,
      confirmText: 'Delete',
      danger: true,
    });
    if (!yes) return;
    try {
      await api(`/${current.id}`, { method: 'DELETE' });
      setLeads([]);
      setLoadedId('');
      await loadList();
    } catch (error) {
      notify.error((error as Error).message);
    }
  };

  return (
    <div className="space-y-5">
      {/* On a phone an opened lead has the page to itself. */}
      <div className={`space-y-5 ${detailOpen && selected ? 'hidden lg:block' : ''}`}>
      <PageHeader title="Find leads" note="Businesses near a town, with the owner and a problem read on their own website." />

      <SearchForm
        disabled={readOnly}
        onStarted={async (id) => {
          await loadList();
          open(id);
        }}
      />
      </div>

      {failed && <p role="alert" className="rounded-2xl border border-line bg-surface px-4 py-3 text-xs font-semibold text-rose-700 dark:text-rose-300">{failed}</p>}

      {searches && searches.length === 0 && !failed && (
        <div className="rounded-2xl border border-line bg-surface p-6 text-center">
          <h2 className="text-sm font-bold text-primary">No search yet</h2>
          <p className="mx-auto mt-1 max-w-md text-xs text-secondary">
            Pick a town and a kind of business. The ERP reads their websites and sorts them. Nobody is written to, and nothing goes into Prospects until you add it.
          </p>
        </div>
      )}

      {current && (
        <>
          <section aria-label="Search" className={`${detailOpen && selected ? 'hidden lg:flex' : 'flex'} flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-line bg-surface px-4 py-3.5 sm:px-5`}>
            <div className="mr-auto min-w-0">
              {searches!.length > 1 ? (
                <CustomSelect
                  aria-label="Search shown"
                  value={openId}
                  onChange={open}
                  minWidth={300}
                  options={searches!.map((s) => ({ value: s.id, label: `${title(s)}, ${s.miles} miles`, badge: running(s) ? 'Working' : day(s.createdAt) }))}
                  className="max-w-full"
                />
              ) : (
                <h2 className="text-sm font-bold text-primary">{title(current)}, {current.miles} miles</h2>
              )}
            </div>
            <Progress search={current} />
            {!readOnly && (
              <div className="flex gap-2">
                {busy && <button type="button" className="btn btn-quiet btn-sm" onClick={stop}><Square /> Stop</button>}
                <button type="button" className="icon-btn icon-btn-danger" onClick={remove} aria-label="Delete this search" title="Delete this search"><Trash2 className="h-4 w-4" /></button>
              </div>
            )}
          </section>

          <div className={detailOpen && selected ? 'hidden lg:block' : ''}>
            <Tabs
              label="Results"
              value={shownGroup}
              onChange={(id) => {
                setGroup(id);
                setLeadId('');
                setDetailOpen(false);
              }}
              items={GROUPS.map((g) => ({ id: g.id, label: g.label, count: loadedId === openId ? counts[g.id] : current.counts[g.id] }))}
            />
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2 px-1">
              <p className="mr-auto text-xs text-secondary">{GROUPS.find((g) => g.id === shownGroup)!.note}</p>
              {!readOnly && addable.length > 1 && (
                <button
                  type="button"
                  disabled={saving}
                  className="btn btn-soft btn-sm"
                  onClick={() => add(addable.map((l) => ({ id: l.id, contactName: l.judgement.owner!.name, businessEmail: l.judgement.email!.email, gap: l.judgement.problem!.detail })))}
                >
                  <UserPlus /> Add all {addable.length} to Prospects
                </button>
              )}
            </div>
          </div>

          {shown.length ? (
            <div className="grid items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
              <section
                aria-label="Businesses"
                className={`${detailOpen ? 'hidden lg:block' : 'block'} custom-scrollbar overflow-y-auto rounded-2xl border border-line bg-surface p-2.5 lg:sticky lg:top-[88px] lg:max-h-[calc(100dvh-104px)]`}
              >
                {shown.map((l) => (
                  <LeadRow
                    key={l.id}
                    lead={l}
                    active={l.id === selected?.id}
                    onOpen={() => {
                      setLeadId(l.id);
                      setDetailOpen(true);
                      if (window.innerWidth < 1024) window.scrollTo({ top: 0 });
                    }}
                  />
                ))}
              </section>
              {selected && (
                <div className={detailOpen ? 'block' : 'hidden lg:block'}>
                  <LeadDetail
                    key={`${selected.id}-${selected.prospectId}`}
                    lead={selected}
                    readOnly={readOnly}
                    saving={saving}
                    onBack={() => setDetailOpen(false)}
                    onAdd={(fields) => add([{ id: selected.id, ...fields }])}
                    onSetAside={(v) => putAside(selected, v)}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-line bg-surface">
              <EmptyNote>{busy ? 'Nothing here yet. Results come in while the websites are read.' : loadedId === openId ? 'None in this list.' : 'Loading…'}</EmptyNote>
            </div>
          )}
        </>
      )}

      <p className="px-1 text-xs text-secondary">
        Business list: <a href="https://overturemaps.org" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-ink hover:underline">Overture Maps Foundation</a>, a free and open list that changes once a month. Towns:{' '}
        <a href="https://www.geonames.org" target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-ink hover:underline">GeoNames</a>.
      </p>
    </div>
  );
}

function LeadRow({ lead: l, active, onOpen }: { lead: FoundLeadView; active: boolean; onOpen: () => void }) {
  const { judgement: j } = l;
  const state = l.prospectId ? 'In Prospects' : l.known ? 'Known' : l.setAside ? 'Not for us' : '';
  const line = j.verdict === 'out' ? j.reason : j.verdict === 'fine' ? j.reason : j.problem?.detail || j.checks[0] || '';
  return (
    <button
      type="button"
      aria-current={active ? 'true' : undefined}
      onClick={onOpen}
      className={`mb-0.5 block w-full rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-surface-raised ${active ? 'lg:bg-surface-raised lg:shadow-[inset_3px_0_0_var(--brand-ink)]' : ''} ${state ? 'opacity-65' : ''}`}
    >
      <span className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-xs font-bold text-primary">{l.place.name}</span>
        <span className="shrink-0 text-xs text-secondary">{state || l.place.city}</span>
      </span>
      <span className="mt-0.5 line-clamp-2 text-xs text-primary">{line}</span>
      {j.verdict !== 'out' && j.verdict !== 'fine' && (
        <span className="mt-1 flex flex-wrap gap-x-3 text-xs text-secondary">
          <span>{j.owner ? (j.owner.sure ? j.owner.name : `Perhaps ${j.owner.name}`) : 'Owner not found'}</span>
          <span className="min-w-0 truncate">{j.email ? j.email.email : 'No email'}</span>
        </span>
      )}
    </button>
  );
}

function Progress({ search: s }: { search: SearchSummary }) {
  if (s.status === 'failed') return <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">Stopped by an error: {s.error}</p>;
  if (!ACTIVE.includes(s.status)) {
    return (
      <p className="text-xs text-secondary">
        {s.status === 'stopped' ? `Stopped after ${s.checked} of ${s.total}` : `${s.total} businesses checked`}, {day(s.createdAt)}
        {s.beyond > 0 && `. ${s.beyond} further out were not taken: search a smaller distance to reach them`}
      </p>
    );
  }
  const part = s.total ? Math.round((s.checked / s.total) * 100) : 0;
  return (
    <div className="w-full sm:w-72" role="status">
      <p className="text-xs text-secondary">
        {s.status === 'checking' ? `Reading websites: ${s.checked} of ${s.total}` : s.status === 'listing' ? 'Getting the list of businesses' : 'Waiting for its turn'}. You can leave this page.
      </p>
      <div role="progressbar" aria-label="Websites read" aria-valuenow={part} aria-valuemin={0} aria-valuemax={100} className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-elevated">
        <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.max(part, 3)}%` }} />
      </div>
    </div>
  );
}

function SearchForm({ disabled, onStarted }: { disabled: boolean; onStarted: (id: string) => Promise<void> }) {
  const [town, setTown] = useState<Town | null>(null);
  const [trade, setTrade] = useState('painting');
  const [miles, setMiles] = useState('10');
  const [starting, setStarting] = useState(false);
  const box = useRef<HTMLFormElement>(null);

  const start = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!town) {
      box.current?.querySelector<HTMLInputElement>('#find-leads-city')?.focus();
      return notify.error('Pick a town from the list.');
    }
    setStarting(true);
    try {
      const { id } = await api<{ id: string }>('', { method: 'POST', body: JSON.stringify({ city: town.name, state: town.state, trade, miles: Number(miles) }) });
      await onStarted(id);
    } catch (error) {
      notify.error((error as Error).message);
    } finally {
      setStarting(false);
    }
  };

  return (
    <form ref={box} onSubmit={start} className="grid items-end gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.4fr)_minmax(0,0.8fr)_auto]">
      <div className="min-w-0">
        <label htmlFor="find-leads-city" className="mb-1 block text-xs text-secondary">Town in the United States</label>
        <CityField value={town} onChange={setTown} disabled={disabled} />
      </div>
      <div className="min-w-0">
        <span className="mb-1 block text-xs text-secondary">Kind of business</span>
        <CustomSelect aria-label="Kind of business" value={trade} onChange={setTrade} disabled={disabled} className="w-full" options={Object.entries(TRADE_LABELS).map(([value, label]) => ({ value, label }))} />
      </div>
      <div className="min-w-0">
        <span className="mb-1 block text-xs text-secondary">Within</span>
        <CustomSelect aria-label="Distance" value={miles} onChange={setMiles} disabled={disabled} className="w-full" minWidth={120} options={RADII.map((r) => ({ value: String(r), label: `${r} miles` }))} />
      </div>
      <button type="submit" disabled={disabled || starting} className="btn btn-primary">
        <Search /> {starting ? 'Starting…' : 'Find leads'}
      </button>
    </form>
  );
}
