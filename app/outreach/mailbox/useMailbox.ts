'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { undoToast } from '@/components/leadGen/undoToast';
import { notify } from '@/lib/notify';
import type { ConversationRow, Folder, InboxTab, MailboxList, MailboxRow, MailConversation } from '@/lib/outreach/mailboxTypes';
import { mailApi, type ConversationChange } from './api';

const LOOK_EVERY_MS = 60_000;
const NO_COUNTS: MailboxList['counts'] = { inbox: 0, starred: 0, sent: 0, scheduled: 0, drafts: 0, done: 0 };
const say = (e: unknown) => toast.error((e as Error).message);

/** The list, the open conversation and the numbers of the mailbox, kept in step with the server. */
export function useMailbox({
  first,
  folder,
  openId,
  onOpen,
  readsMail,
  canWrite,
}: {
  /** What the server sent along with the page: the inbox. */
  first: MailboxList | null;
  /** Null while another part of Outreach is shown. */
  folder: Folder | null;
  openId: string;
  onOpen: (id: string) => void;
  /** An account is connected whose mail can be read. */
  readsMail: boolean;
  canWrite: boolean;
}) {
  const [rows, setRows] = useState<MailboxRow[] | null>(folder === 'inbox' ? first?.rows || null : null);
  const [more, setMore] = useState(first?.more || false);
  const [counts, setCounts] = useState(first?.counts || NO_COUNTS);
  const [tab, setTab] = useState<InboxTab>('all');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [error, setError] = useState('');
  const [mail, setMail] = useState<MailConversation | null>(null);
  const [mailError, setMailError] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkErrors, setCheckErrors] = useState<{ email: string; error: string }[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  // ---------- The list ----------
  const listTurn = useRef(0);
  /** Quietly: the list stays as it is while the new one is on its way. */
  const load = useCallback(
    async (quietly = false) => {
      if (!folder) return;
      const turn = ++listTurn.current;
      if (!quietly) setRows(null);
      try {
        const res = await mailApi.list({ folder, tab, search: term, skip: 0 });
        if (turn !== listTurn.current) return;
        const ids = new Set(res.rows.map((r) => r.id));
        // Older pages that were opened stay under the fresh first one.
        setRows((old) => (quietly && old && old.length > res.rows.length && res.more ? [...res.rows, ...old.slice(res.rows.length).filter((r) => !ids.has(r.id))] : res.rows));
        setMore((had) => (quietly ? had && res.more : res.more));
        setCounts(res.counts);
        setError('');
      } catch (e) {
        if (turn !== listTurn.current) return;
        if (!quietly) setRows([]);
        setError((e as Error).message);
      }
    },
    [folder, tab, term]
  );
  const hadFirst = useRef(Boolean(folder === 'inbox' && first));
  useEffect(() => {
    // The first inbox came with the page.
    if (hadFirst.current) {
      hadFirst.current = false;
      return;
    }
    void load();
  }, [load]);

  const loadMore = async () => {
    if (!folder || !rows) return;
    const turn = listTurn.current;
    const skip = rows.filter((r) => r.kind === 'conversation').length;
    try {
      const res = await mailApi.list({ folder, tab, search: term, skip });
      if (turn !== listTurn.current) return;
      setRows((old) => [...(old || []), ...res.rows.filter((r) => !old?.some((o) => o.id === r.id))]);
      setMore(res.more);
    } catch (e) {
      say(e);
    }
  };

  // ---------- The open conversation ----------
  const conversationId = /^[a-f\d]{24}$/i.test(openId) ? openId : '';
  const openNow = useRef(conversationId);
  useEffect(() => {
    openNow.current = conversationId;
  }, [conversationId]);
  const read = useCallback(
    async (id: string) => {
      const res = await mailApi.read(id);
      // Another conversation was opened while this one was on its way.
      if (openNow.current !== id) return;
      setMail(res);
      if (res.unread && canWrite) {
        await mailApi.change(id, { unread: false });
        setMail((now) => (now?.id === id ? { ...now, unread: false } : now));
        setRows((old) => old?.map((r) => (r.id === id && r.kind === 'conversation' ? { ...r, unread: false } : r)) || old);
        setCounts((c) => ({ ...c, inbox: Math.max(0, c.inbox - 1) }));
      }
    },
    [canWrite]
  );
  useEffect(() => {
    setMail(null);
    setMailError('');
    if (!conversationId) return;
    let here = true;
    read(conversationId).catch((e) => here && setMailError(e.message));
    return () => {
      here = false;
    };
  }, [conversationId, read]);

  // ---------- Looking for new mail ----------
  const latest = useRef({ load, read });
  useEffect(() => {
    latest.current = { load, read };
  });
  const look = useCallback(
    async (now: boolean) => {
      let newMails = 0;
      if (readsMail && canWrite) {
        setChecking(true);
        try {
          const res = await mailApi.check(now);
          newMails = res.newMails;
          // The bell tells who wrote, and rings.
          if (newMails) notify.triggerRefresh();
          if (res.checked) setCheckErrors(res.errors);
        } catch (e) {
          if (now) say(e);
        } finally {
          setChecking(false);
        }
      }
      await latest.current.load(true);
      if (newMails && openNow.current) await latest.current.read(openNow.current).catch(() => {});
      return newMails;
    },
    [readsMail, canWrite]
  );
  useEffect(() => {
    const visit = () => document.visibilityState === 'visible' && void look(false);
    visit();
    const timer = setInterval(visit, LOOK_EVERY_MS);
    document.addEventListener('visibilitychange', visit);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visit);
    };
  }, [look]);

  // The job on the server can find a mail first. The bell knows about it then, and this page shows it.
  useEffect(() => {
    const show = async () => {
      await latest.current.load(true);
      if (openNow.current) await latest.current.read(openNow.current).catch(() => {});
    };
    window.addEventListener('outreach-mail-arrived', show);
    return () => window.removeEventListener('outreach-mail-arrived', show);
  }, []);

  const refresh = async () => {
    const found = await look(true);
    toast.success(found ? `${found} new ${found === 1 ? 'mail' : 'mails'}` : 'No new mail');
  };

  // ---------- Changes ----------
  const show = (id: string, change: Partial<ConversationRow>) => {
    setRows((old) => old?.map((r) => (r.id === id && r.kind === 'conversation' ? { ...r, ...change } : r)) || old);
    setMail((now) => (now?.id === id ? { ...now, ...change } : now));
  };
  const change = async (row: ConversationRow, patch: ConversationChange) => {
    try {
      await mailApi.change(row.id, patch);
      return true;
    } catch (e) {
      say(e);
      return false;
    }
  };

  const star = async (row: ConversationRow) => {
    show(row.id, { starred: !row.starred });
    if (!(await change(row, { starred: !row.starred }))) show(row.id, { starred: row.starred });
    void load(true);
  };

  /** Out of this list, and on to the next conversation where both stand side by side. */
  const leave = (row: ConversationRow, sideBySide: boolean) => {
    const at = rows?.findIndex((r) => r.id === row.id) ?? -1;
    const next = rows?.[at + 1] || rows?.[at - 1];
    if (folder !== 'sent' && folder !== 'starred') setRows((old) => old?.filter((r) => r.id !== row.id) || old);
    onOpen(sideBySide && next?.kind === 'conversation' && at >= 0 ? next.id : '');
  };

  const setDone = async (row: ConversationRow, sideBySide: boolean) => {
    const done = !row.done;
    if (!(await change(row, { done }))) return;
    leave(row, sideBySide);
    void load(true);
    undoToast(done ? 'Marked as done' : 'Back in the inbox', () => void change(row, { done: row.done, ...(row.remindAt ? { remindAt: row.remindAt } : {}) }).then(() => load(true)));
  };

  const remind = async (row: ConversationRow, at: Date | null, words: string, sideBySide: boolean) => {
    if (!(await change(row, { remindAt: at?.toISOString() || null }))) return;
    if (at) leave(row, sideBySide);
    else show(row.id, { remindAt: null, reminded: false });
    void load(true);
    undoToast(at ? `Comes back to the inbox ${words}` : 'Reminder removed', () => void change(row, { remindAt: row.remindAt, ...(row.done ? { done: true } : {}) }).then(() => load(true)));
  };

  const markUnread = async (row: ConversationRow) => {
    if (!(await change(row, { unread: true }))) return;
    onOpen('');
    void load(true);
  };

  /** After something was sent, saved or stopped. */
  const updated = async () => {
    if (conversationId) await read(conversationId).catch(() => {});
    await load(true);
  };

  return {
    rows, more, counts, tab, setTab, search, setSearch, searching: Boolean(term), error, reload: () => load(),
    loadMore, mail, mailError, conversationId, checking, checkErrors, refresh, star, setDone, remind, markUnread, updated, show,
  };
}

export type Mailbox = ReturnType<typeof useMailbox>;
