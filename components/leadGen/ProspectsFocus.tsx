'use client';

import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy, ExternalLink, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { Prospect, ProspectStatus, ReplyTag } from '@/types/leadGen';
import { addDays, localDateStr } from '@/lib/leadGen/dashboardMetrics';
import { FOCUS_GROUPS, STAGES, dueLabel, focusGroup, nextInQueue, sortByFollowUp, stageIndex } from '@/lib/leadGen/focusQueue';

/** Days until the next follow-up after a prospect is marked as contacted (same as the Lead Gen dashboard). */
const FOLLOW_UP_GAP_DAYS = 3;

const STATUSES: ProspectStatus[] = [
  'New', 'Verified', 'Email 1 sent', 'Follow-up 1', 'Follow-up 2', 'Reply received',
  'Audit sent', 'Call booked', 'Won', 'Lost', 'Suppressed',
];
const REPLIES: ReplyTag[] = ['None', 'Positive', 'Neutral', 'Negative', 'Unsubscribe'];

const field = 'h-11 w-full rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-primary';
const button =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-primary transition-colors hover:border-brand-ink disabled:cursor-not-allowed disabled:opacity-50';

interface ProspectsFocusProps {
  /** Prospects that match the current search and filters. */
  prospects: Prospect[];
  /** Every prospect, so an empty list can tell "none yet" from "none match". */
  total: number;
  searchTerm: string;
  onSearch: (value: string) => void;
  filters: React.ReactNode;
  viewSwitch: React.ReactNode;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  readOnly?: boolean;
  onNew: () => void;
  onImport: () => void;
  onEdit: (p: Prospect) => void;
  onDelete: (p: Prospect) => void;
  onUpdateStatus: (id: string, status: ProspectStatus) => void;
  onUpdateReplyTag: (id: string, tag: ReplyTag) => void;
  onUpdateProspect: (id: string, patch: Partial<Prospect>) => Promise<boolean>;
}

export default function ProspectsFocus({
  prospects,
  total,
  searchTerm,
  onSearch,
  filters,
  viewSwitch,
  hasActiveFilters,
  onResetFilters,
  readOnly = false,
  onNew,
  onImport,
  onEdit,
  onDelete,
  onUpdateStatus,
  onUpdateReplyTag,
  onUpdateProspect,
}: ProspectsFocusProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // On a phone the list and the detail take turns; this says the detail is showing.
  const [detailOpen, setDetailOpen] = useState(false);

  const today = localDateStr();
  const queue = useMemo(() => sortByFollowUp(prospects, today), [prospects, today]);
  const selected = queue.find((p) => p.id === selectedId) || queue[0] || null;

  const reschedule = async (p: Prospect, days: number, contacted: boolean) => {
    const before = { lastContact: p.lastContact || '', nextFollowUp: p.nextFollowUp || '' };
    const following = nextInQueue(queue, p.id, today);
    if (contacted) setSelectedId(following?.id ?? p.id);
    const patch: Partial<Prospect> = { nextFollowUp: addDays(today, days) };
    if (contacted) patch.lastContact = today;
    const saved = await onUpdateProspect(p.id, patch);
    if (!saved) {
      setSelectedId(p.id);
      return;
    }
    toast((t) => (
      <span className="flex items-center gap-3 text-xs">
        {p.company}: next follow-up {days === 1 ? 'tomorrow' : `in ${days} days`}
        <button
          type="button"
          className="shrink-0 whitespace-nowrap font-bold underline"
          onClick={() => {
            toast.dismiss(t.id);
            setSelectedId(p.id);
            void onUpdateProspect(p.id, before);
          }}
        >
          Undo
        </button>
      </span>
    ), { duration: 6000 });
  };

  const copyEmail = async (email: string) => {
    try {
      await navigator.clipboard.writeText(email);
      toast.success('Email copied');
    } catch {
      toast.error('Could not copy the email');
    }
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)]">
      <section
        aria-label="Prospect list"
        className={`${detailOpen ? 'hidden lg:flex' : 'flex'} flex-col overflow-hidden rounded-2xl border border-line bg-surface lg:sticky lg:top-[88px] lg:max-h-[calc(100dvh-104px)]`}
      >
        <div className="space-y-2.5 border-b border-line p-4">
          <div className="flex items-center gap-2">
            <h1 className="mr-auto text-lg font-extrabold text-primary">Prospects</h1>
            {viewSwitch}
            <button
              type="button"
              onClick={onNew}
              disabled={readOnly}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" /> Add
            </button>
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => onSearch(e.target.value)}
              placeholder="Company, city or email"
              aria-label="Search prospects"
              className={`${field} pl-9 font-normal placeholder:text-secondary`}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {filters}
            {hasActiveFilters && (
              <button type="button" onClick={onResetFilters} className="inline-flex min-h-9 items-center gap-1 px-1 text-xs font-semibold text-brand-ink hover:underline">
                <X className="h-3.5 w-3.5" /> Clear
              </button>
            )}
          </div>
        </div>

        <div className="custom-scrollbar flex-1 overflow-y-auto overscroll-contain px-2.5 pb-4">
          {FOCUS_GROUPS.map(({ key, title }) => {
            const group = queue.filter((p) => focusGroup(p, today) === key);
            if (!group.length) return null;
            const late = key === 'late';
            return (
              <div key={key}>
                <h2 className={`flex justify-between px-2.5 pb-1 pt-4 text-xs font-bold ${late ? 'text-rose-700 dark:text-rose-300' : 'text-secondary'}`}>
                  {title}
                  <span>{group.length}</span>
                </h2>
                {group.map((p) => {
                  const active = p.id === selected?.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-current={active ? 'true' : undefined}
                      onClick={() => {
                        setSelectedId(p.id);
                        setDetailOpen(true);
                        window.scrollTo({ top: 0 });
                      }}
                      className={`mb-0.5 grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                        active ? 'lg:bg-brand lg:text-white lg:hover:bg-brand' : ''
                      } hover:bg-surface-raised`}
                    >
                      <span className={`truncate text-xs font-bold ${active ? 'text-primary lg:text-white' : 'text-primary'}`}>{p.company}</span>
                      <span
                        className={`whitespace-nowrap text-xs ${
                          active ? 'lg:text-white lg:dark:text-white' : ''
                        } ${late ? 'font-bold text-rose-700 dark:text-rose-300' : 'text-secondary'}`}
                      >
                        {late || key === 'later' ? dueLabel(p.nextFollowUp, today) : ''}
                      </span>
                      <span className={`col-span-2 truncate text-xs ${active ? 'text-secondary lg:text-white/90' : 'text-secondary'}`}>
                        {[p.status, [p.city, p.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}

          {!queue.length && (
            <div className="px-4 py-10 text-center">
              <h2 className="text-sm font-bold text-primary">{total ? 'Nothing matches' : 'No prospects yet'}</h2>
              <p className="mt-1 text-xs text-secondary">
                {total ? 'Clear the search and filters to see every prospect.' : readOnly ? 'Nothing has been added yet.' : 'Add your first one, or import a spreadsheet.'}
              </p>
              <div className="mt-4 flex justify-center gap-2">
                {total ? (
                  <button type="button" className={button} onClick={onResetFilters}>Clear filters</button>
                ) : (
                  !readOnly && <button type="button" className={button} onClick={onImport}>Import spreadsheet</button>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {selected && (
        <article
          aria-label={selected.company}
          className={`${detailOpen ? 'block' : 'hidden lg:block'} rounded-3xl border border-line bg-surface p-5 sm:p-7`}
        >
          <button type="button" onClick={() => setDetailOpen(false)} className={`${button} mb-4 lg:hidden`}>
            <ArrowLeft className="h-4 w-4" /> List
          </button>

          <ProspectDetail
            prospect={selected}
            today={today}
            readOnly={readOnly}
            onContacted={() => reschedule(selected, FOLLOW_UP_GAP_DAYS, true)}
            onMove={(days) => reschedule(selected, days, false)}
            onCopy={() => copyEmail(selected.businessEmail)}
            onEdit={() => onEdit(selected)}
            onDelete={() => onDelete(selected)}
            onStatus={(s) => onUpdateStatus(selected.id, s)}
            onReply={(r) => onUpdateReplyTag(selected.id, r)}
          />
        </article>
      )}
    </div>
  );
}

interface ProspectDetailProps {
  prospect: Prospect;
  today: string;
  readOnly: boolean;
  onContacted: () => void;
  onMove: (days: number) => void;
  onCopy: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onStatus: (s: ProspectStatus) => void;
  onReply: (r: ReplyTag) => void;
}

function ProspectDetail({ prospect: p, today, readOnly, onContacted, onMove, onCopy, onEdit, onDelete, onStatus, onReply }: ProspectDetailProps) {
  const group = focusGroup(p, today);
  const closed = group === 'closed';
  const stage = stageIndex(p.status);
  const site = p.website ? (p.website.startsWith('http') ? p.website : `https://${p.website}`) : '';
  const verified = {
    Yes: <span className="text-emerald-700 dark:text-emerald-300">Verified</span>,
    No: <span className="text-rose-700 dark:text-rose-300">Bounced</span>,
    Pending: <span className="text-secondary">Not checked</span>,
  }[p.emailVerified];

  return (
    <>
      <header className="flex flex-wrap items-start gap-3">
        <div className="mr-auto min-w-0">
          <h2 className="break-words text-xl font-extrabold leading-tight text-primary sm:text-2xl">{p.company}</h2>
          <p className="mt-1 flex flex-wrap gap-x-4 text-xs text-secondary">
            {[p.city, p.state].filter(Boolean).join(', ') || 'No location'}
            {site && (
              <a href={site} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand-ink hover:underline">
                Website <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </p>
        </div>
        {!closed && p.nextFollowUp && (
          <span
            className={`rounded-full px-4 py-1 text-xs font-bold ${
              group === 'late' ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200' : 'bg-sun text-sun-ink'
            }`}
          >
            {dueLabel(p.nextFollowUp, today)}
          </span>
        )}
      </header>

      <ol className="my-6 grid grid-cols-5 gap-1.5" aria-label="Pipeline stage">
        {STAGES.map((name, i) => (
          <li key={name} aria-current={i === stage ? 'step' : undefined} className={`text-xs font-semibold ${i <= stage ? 'text-primary' : 'text-secondary'}`}>
            <span className={`mb-1.5 block h-2 rounded-full ${i <= stage ? 'bg-brand' : 'bg-surface-elevated'}`} />
            {name}
          </li>
        ))}
      </ol>

      {p.gap && (
        <div className="rounded-2xl bg-sun px-4 py-3.5 text-sun-ink">
          <p className="text-xs">What you noticed</p>
          <p className="text-sm font-semibold leading-snug">{p.gap}</p>
          {p.screenshotLink && (
            <a href={p.screenshotLink} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold underline">
              See screenshot <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      )}

      <dl className="my-6 grid grid-cols-1 gap-x-6 gap-y-4 text-xs sm:grid-cols-2 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <dt className="text-secondary">Email</dt>
          <dd className="break-words font-semibold text-primary">{p.businessEmail}</dd>
          <dd className="flex items-center gap-3">
            {verified}
            <button type="button" onClick={onCopy} className="inline-flex items-center gap-1 py-1 font-semibold text-brand-ink hover:underline">
              <Copy className="h-3.5 w-3.5" /> Copy
            </button>
          </dd>
        </div>
        <div>
          <dt className="text-secondary">Google</dt>
          <dd className="font-semibold text-primary">
            {p.rating ? `${p.rating} from ${p.reviewCount || 0} reviews` : 'Rating not checked'}
          </dd>
          {p.mapsRank && <dd className="text-secondary">{p.mapsRank}</dd>}
        </div>
        <label className="block">
          <span className="text-secondary">Status</span>
          <select value={p.status} disabled={readOnly} onChange={(e) => onStatus(e.target.value as ProspectStatus)} className={`${field} mt-1`}>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-secondary">Reply</span>
          <select value={p.replyTag} disabled={readOnly} onChange={(e) => onReply(e.target.value as ReplyTag)} className={`${field} mt-1`}>
            {REPLIES.map((r) => <option key={r} value={r}>{r === 'None' ? 'No reply yet' : r}</option>)}
          </select>
        </label>
      </dl>

      <div className="flex flex-wrap items-center gap-2.5 border-t border-line pt-5">
        {!closed && (
          <button
            type="button"
            onClick={onContacted}
            disabled={readOnly}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand px-6 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-50 sm:w-auto"
          >
            <Check className="h-5 w-5" /> Contacted, show next
          </button>
        )}
        <button type="button" className={button} onClick={onEdit} disabled={readOnly}><Pencil className="h-4 w-4" /> Edit</button>
        <button
          type="button"
          onClick={onDelete}
          disabled={readOnly}
          aria-label={`Delete ${p.company}`}
          title="Delete"
          className={`${button} px-3 text-secondary hover:border-rose-500 hover:text-rose-700 dark:hover:text-rose-300`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
        {!closed && (
          <span className="flex flex-wrap items-center gap-2 xl:ml-3">
            <span className="text-xs text-secondary">Move to</span>
            <button type="button" className={button} onClick={() => onMove(1)} disabled={readOnly}>Tomorrow</button>
            <button type="button" className={button} onClick={() => onMove(7)} disabled={readOnly}>Next week</button>
          </span>
        )}
      </div>
      {p.notes && <p className="mt-6 whitespace-pre-wrap text-xs text-primary">{p.notes}</p>}
      {p.lastContact && <p className="mt-4 text-xs text-secondary">Last contacted {dueLabel(p.lastContact, today, true)}</p>}
    </>
  );
}
