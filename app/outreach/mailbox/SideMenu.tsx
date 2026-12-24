'use client';

import React from 'react';
import { BarChart3, CheckCheck, Clock, FileText, Inbox, Send, SlidersHorizontal, SquarePen, Star, Users } from 'lucide-react';
import type { Folder, MailboxList } from '@/lib/outreach/mailboxTypes';

export type View = Folder | 'campaigns' | 'templates' | 'results' | 'settings';
type Item = [View, string, React.ComponentType<{ className?: string }>];

const FOLDERS: Item[] = [
  ['inbox', 'Inbox', Inbox],
  ['starred', 'Starred', Star],
  ['sent', 'Sent', Send],
  ['scheduled', 'Scheduled', Clock],
  ['drafts', 'Drafts', SquarePen],
  ['done', 'Done', CheckCheck],
];
const SENDING: Item[] = [
  ['campaigns', 'Campaigns', Users],
  ['templates', 'Templates', FileText],
  ['results', 'Results', BarChart3],
  ['settings', 'Mail settings', SlidersHorizontal],
];

export const isFolder = (view: View): view is Folder => FOLDERS.some(([id]) => id === view);
export const viewOf = (value: string | null): View => [...FOLDERS, ...SENDING].find(([id]) => id === value)?.[0] || 'inbox';

const countOf = (counts: MailboxList['counts'], view: View) => (isFolder(view) ? counts[view] : 0);

export default function SideMenu({ view, counts, senders, onPick }: { view: View; counts: MailboxList['counts']; senders: any[]; onPick: (view: View) => void }) {
  const entry = ([id, label, Icon]: Item) => {
    const open = view === id;
    const count = countOf(counts, id);
    return (
      <button
        key={id}
        type="button"
        aria-current={open ? 'page' : undefined}
        onClick={() => onPick(id)}
        className={`flex min-h-[42px] w-full items-center gap-3 rounded-xl px-3 text-left text-[15px] font-semibold ${open ? 'bg-rail text-white dark:bg-brand' : 'text-secondary hover:bg-surface hover:text-primary'}`}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" />
        <span className="truncate">{label}</span>
        {count > 0 && <span className="ml-auto text-[14px] font-bold tabular-nums">{count}</span>}
      </button>
    );
  };
  return (
    <nav aria-label="Mailbox" className="hidden min-h-0 flex-col gap-0.5 overflow-y-auto border-r border-line bg-surface-raised p-2.5 xl:flex">
      {FOLDERS.map(entry)}
      <p className="px-3 pb-1 pt-3.5 text-[13px] text-secondary">Sending</p>
      {SENDING.map(entry)}
      <div className="mt-auto space-y-2 px-3 pt-4 text-[13px] leading-snug text-secondary">
        {senders.slice(0, 3).map((s) => (
          <p key={s._id}>
            <span className="block truncate font-semibold" title={s.email}>{s.email}</span>
            {s.sentToday || 0} of {s.dailyLimit} sent today
          </p>
        ))}
      </div>
    </nav>
  );
}

/** The same menu where there is no room for a column. */
export function ViewPicker({ view, counts, onPick }: { view: View; counts: MailboxList['counts']; onPick: (view: View) => void }) {
  const option = ([id, label]: Item) => (
    <option key={id} value={id}>
      {label}{countOf(counts, id) ? ` (${countOf(counts, id)})` : ''}
    </option>
  );
  return (
    <select value={view} onChange={(e) => onPick(e.target.value as View)} aria-label="Folder" className="control order-last w-auto min-w-36 flex-1 sm:order-none sm:flex-none xl:hidden">
      <optgroup label="Mail">{FOLDERS.map(option)}</optgroup>
      <optgroup label="Sending">{SENDING.map(option)}</optgroup>
    </select>
  );
}
