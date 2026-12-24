'use client';

import React from 'react';
import { CalendarClock, CheckCheck, FileText, Inbox, Loader2, RefreshCw, Search, Send, Star } from 'lucide-react';
import type { Folder, InboxTab, MailboxRow } from '@/lib/outreach/mailboxTypes';
import type { Mailbox } from './useMailbox';
import { Avatar, INTEREST_WORDS, Tag, Time, longTime } from './parts';

const WARM = ['Audit sent', 'Call booked', 'Won'];
const TABS: [InboxTab, string][] = [['all', 'All'], ['unread', 'Unread'], ['interested', 'Interested']];

const TITLES: Record<Folder, string> = { inbox: 'Inbox', starred: 'Starred', sent: 'Sent', scheduled: 'Scheduled', drafts: 'Drafts', done: 'Done' };

const EMPTY: Record<Folder, [React.ComponentType<{ className?: string }>, string]> = {
  inbox: [Inbox, 'No replies here. A reply to a mail you sent from the ERP shows up in this list.'],
  starred: [Star, 'Star a conversation to find it back here.'],
  sent: [Send, 'Nothing sent yet.'],
  scheduled: [CalendarClock, 'No mail is waiting to go out, and no reminders are set.'],
  drafts: [FileText, 'No unfinished mail.'],
  done: [CheckCheck, 'Conversations you finish go here.'],
};

const times = (n: number) => (n === 1 ? 'once' : `${n} times`);
export const openedWords = (opens: number) => (opens ? `Opened ${times(opens)}` : 'Not opened yet');

function Tags({ row, folder }: { row: MailboxRow; folder: Folder }) {
  if (row.kind === 'draft') return null;
  if (row.kind === 'queued') return <Tag>{row.step > 1 ? `Follow-up ${row.step - 1}` : 'First mail'} goes out {longTime(row.at)}</Tag>;
  const tags = [
    row.problem && <Tag key="p" tone="bad">{row.problem}</Tag>,
    row.reminded && <Tag key="r" tone="hot">Reminder</Tag>,
    row.remindAt && !row.reminded && <Tag key="w">Comes back {longTime(row.remindAt)}</Tag>,
    WARM.includes(row.status) ? <Tag key="s" tone="hot">{row.status}</Tag> : row.interest === 'Positive' && <Tag key="i" tone="hot">{INTEREST_WORDS.Positive}</Tag>,
    folder === 'sent' && !row.fromMe && <Tag key="b">Replied</Tag>,
    folder === 'sent' && !row.problem && row.opens !== null && <Tag key="o">{openedWords(row.opens)}</Tag>,
  ].filter(Boolean);
  return tags.length ? <>{tags}</> : null;
}

export default function MailList({
  box,
  folder,
  openId,
  onPick,
  notice,
}: {
  box: Mailbox;
  folder: Folder;
  openId: string;
  onPick: (row: MailboxRow) => void;
  /** Shown above the list, for example when no account is connected. */
  notice?: React.ReactNode;
}) {
  const { rows, searching } = box;
  const [EmptyIcon, emptyWords] = searching ? [Search, 'No mail matches your search.'] : EMPTY[folder];
  return (
    <section aria-label="Conversations" className="flex min-h-0 min-w-0 flex-col lg:border-r lg:border-line">
      <div className="flex items-center gap-2 border-b border-line py-2 pl-2.5 pr-2">
        {folder === 'inbox' && !searching ? (
          <div role="group" aria-label="Show" className="mr-auto flex gap-1 overflow-x-auto [scrollbar-width:none]">
            {TABS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={box.tab === id}
                onClick={() => box.setTab(id)}
                className={`min-h-9 shrink-0 rounded-full px-3.5 text-[14px] font-semibold ${box.tab === id ? 'bg-brand/15 text-primary' : 'text-secondary hover:text-primary'}`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : (
          <h2 className="mr-auto px-1.5 text-[15px] font-bold">{searching ? 'Found' : TITLES[folder]}</h2>
        )}
        <button type="button" onClick={() => void box.refresh()} disabled={box.checking} aria-label="Look for new mail" title="Look for new mail" className="icon-btn">
          <RefreshCw className={`h-4 w-4 ${box.checking ? 'animate-spin' : ''}`} />
        </button>
      </div>
      {notice}
      <div className="min-h-0 flex-1 lg:overflow-y-auto lg:overscroll-contain">
        {box.error && (
          <p role="alert" className="flex flex-wrap items-center gap-2 border-b border-line p-3.5 text-[14px] text-rose-700 dark:text-rose-300">
            {box.error}
            <button type="button" onClick={() => void box.reload()} className="btn btn-quiet btn-sm">Try again</button>
          </p>
        )}
        {rows === null ? (
          <div role="status" className="grid place-items-center p-10 text-secondary">
            <Loader2 aria-hidden="true" className="h-6 w-6 animate-spin" />
            <span className="sr-only">Loading</span>
          </div>
        ) : rows.length === 0 && !box.error ? (
          <div className="mx-auto grid max-w-[300px] justify-items-center gap-3 px-6 py-14 text-center text-[14px] text-secondary">
            <EmptyIcon className="h-8 w-8" />
            {box.tab !== 'all' && folder === 'inbox' && !searching ? 'Nothing under this filter.' : emptyWords}
          </div>
        ) : (
          <ul className="tracking-normal [&_button]:tracking-normal">
            {rows.map((row) => {
              const unread = row.kind === 'conversation' && row.unread;
              const open = openId === (row.kind === 'queued' ? `q-${row.id}` : row.kind === 'draft' ? row.draft.conversationId || '-' : row.id);
              return (
                <li key={`${row.kind}-${row.id}`} className="border-b border-line">
                  <button
                    type="button"
                    aria-current={open || undefined}
                    onClick={() => onPick(row)}
                    className={`grid w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] gap-x-3 px-3.5 py-3 text-left focus-visible:-outline-offset-2 ${open ? 'bg-brand/12' : 'hover:bg-surface-raised'}`}
                  >
                    <span className="row-span-4"><Avatar name={row.name} seed={row.name} /></span>
                    <span className={`truncate text-[15px] ${unread ? 'font-extrabold text-primary' : 'font-medium text-secondary'}`}>
                      {unread && <span className="sr-only">Unread: </span>}
                      {row.name}
                      {row.company && row.company !== row.name && `, ${row.company}`}
                    </span>
                    {row.kind === 'queued' ? <span /> : <Time at={row.at} className={`pt-0.5 ${unread ? 'font-bold text-brand-ink' : 'text-secondary'}`} />}
                    <span className={`col-span-2 truncate text-[15px] ${unread ? 'font-extrabold text-primary' : 'text-primary'}`}>
                      {row.kind === 'draft' && <span className="font-semibold text-rose-700 dark:text-rose-300">Draft: </span>}
                      {row.subject || 'No subject'}
                    </span>
                    <span className="col-span-2 truncate text-[14px] text-secondary">
                      {row.kind === 'conversation' && row.fromMe && 'You: '}
                      {row.snippet}
                    </span>
                    <span className="col-span-2 flex flex-wrap gap-1.5 pt-1 empty:hidden"><Tags row={row} folder={folder} /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {box.more && (
          <div className="p-3 text-center">
            <button type="button" onClick={() => void box.loadMore()} className="btn btn-quiet btn-sm">Show older mail</button>
          </div>
        )}
      </div>
    </section>
  );
}
