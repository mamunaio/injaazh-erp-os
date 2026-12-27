'use client';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Ban, BellOff, Check, CheckCircle2, Clock, ExternalLink, Inbox, Loader2, MailOpen, MailX, Paperclip, Send, Star } from 'lucide-react';
import toast from 'react-hot-toast';
import { undoToast } from '@/components/leadGen/undoToast';
import { usePopup } from '@/components/ui/usePopup';
import { channelOf, statusesFor, statusPatch } from '@/lib/leadGen/channels';
import { localDateStr } from '@/lib/leadGen/dates';
import { undoPatch } from '@/lib/leadGen/steps';
import { notify } from '@/lib/notify';
import type { Interest, MailConversation, MailMessage, QueuedRow } from '@/lib/outreach/mailboxTypes';
import { htmlToPlainText, renderTemplateString } from '@/lib/outreach/text';
import type { ProspectStatus } from '@/types/leadGen';
import { mailApi } from './api';
import { openedWords } from './MailList';
import { Avatar, DesignedMail, INTEREST_WORDS, MailText, Tag, Time, fileSize, longTime, websiteLink } from './parts';
import type { Mailbox } from './useMailbox';

/** Both stand next to each other from this width on (Tailwind's lg). */
const sideBySide = () => window.matchMedia('(min-width: 1024px)').matches;

/** Nine in the morning, so many days from now. */
const morning = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(9, 0, 0, 0);
  return d;
};

const Bar = ({ title, onBack, children }: { title: string; onBack: () => void; children?: React.ReactNode }) => (
  <header className="flex items-center gap-1 border-b border-line py-2 pl-2 pr-3 lg:pl-5">
    <button type="button" onClick={onBack} aria-label="Back to the list" className="icon-btn h-11 w-11 lg:hidden"><ArrowLeft className="h-5 w-5" /></button>
    <h2 className="mr-auto line-clamp-2 min-w-0 text-[18px] font-extrabold leading-snug [overflow-wrap:anywhere]">{title}</h2>
    {children}
  </header>
);

function RemindButton({ mail, box }: { mail: MailConversation; box: Mailbox }) {
  const { open, setOpen, triggerRef, popupRef, style } = usePopup({ width: 220, align: 'right' });
  const pick = (at: Date | null, words = '') => {
    setOpen(false);
    void box.remind(mail, at, words, sideBySide());
  };
  return (
    <>
      <button ref={triggerRef} type="button" aria-haspopup="menu" aria-expanded={open} aria-label="Remind me later" title="Remind me later" onClick={() => setOpen(!open)} className={`icon-btn h-11 w-11 ${mail.remindAt ? 'text-brand-ink!' : ''}`}>
        <Clock className="h-[18px] w-[18px]" />
      </button>
      {open && (
        <div ref={popupRef} role="menu" aria-label="Remind me" style={style} className="menu p-1.5">
          {([['Tomorrow', 1, 'tomorrow'], ['In 3 days', 3, 'in 3 days'], ['In a week', 7, 'in a week']] as const).map(([label, days, words], i) => (
            <button key={label} type="button" role="menuitem" autoFocus={!i} onClick={() => pick(morning(days), words)} className="menu-option hover:bg-surface-raised">
              {label}
            </button>
          ))}
          {mail.remindAt && (
            <button type="button" role="menuitem" onClick={() => pick(null)} className="menu-option hover:bg-surface-raised"><BellOff className="h-4 w-4" /> No reminder</button>
          )}
        </div>
      )}
    </>
  );
}

/** Who this is about. The status is the one of Lead Gen, so both pages always say the same. */
function LeadStrip({ mail, box, canWrite }: { mail: MailConversation; box: Mailbox; canWrite: boolean }) {
  const { lead } = mail;
  const site = websiteLink(lead?.website || '');
  const save = async (patch: object, words: string) => {
    const today = localDateStr();
    const before = undoPatch(lead!);
    try {
      await mailApi.lead(lead!.id, { ...patch, today });
      await box.updated();
      undoToast(words, () => void mailApi.lead(lead!.id, { ...before, today }).then(box.updated, (e) => toast.error(e.message)));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const setStatus = (status: ProspectStatus) =>
    void save(statusPatch(lead!, status, localDateStr()), `${mail.name}: ${status}`);
  const setInterest = async (interest: Interest) => {
    const words = `${mail.name}: ${INTEREST_WORDS[interest].toLowerCase()}`;
    if (lead) return save({ replyTag: interest || 'None' }, words);
    const put = (value: Interest) => mailApi.change(mail.id, { interest: value }).then(box.updated);
    try {
      await put(interest);
      undoToast(words, () => void put(mail.interest).catch((e) => toast.error(e.message)));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const fact = (label: string, value: React.ReactNode) =>
    value ? (
      <div className="min-w-0">
        <dt className="text-[13px] leading-tight text-secondary">{label}</dt>
        <dd className="truncate text-[15px] font-semibold">{value}</dd>
      </div>
    ) : null;
  const wroteBack = mail.messages.some((m) => m.direction === 'in' && m.kind === 'mail');
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-surface-raised px-4 py-2 lg:px-5">
      <dl className="flex min-w-0 grow basis-full flex-wrap gap-x-5 gap-y-1 sm:basis-0">
        {fact(lead ? 'Lead' : 'Company', lead ? <Link href="/lead-gen/prospects" className="hover:underline">{lead.company}</Link> : mail.company || (mail.name === mail.email ? '' : mail.name))}
        {fact('City', lead?.place)}
        {fact('Website', site && <a href={site.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand-ink hover:underline">{site.label} <ExternalLink className="h-3.5 w-3.5" /></a>)}
        {fact('Mail', !lead?.place && mail.email)}
      </dl>
      <div className="flex gap-2">
        {wroteBack && (
          <select value={mail.interest} disabled={!canWrite} onChange={(e) => void setInterest(e.target.value as Interest)} aria-label="Is this person interested?" className="control control-sm w-auto">
            {(Object.keys(INTEREST_WORDS) as Interest[]).map((v) => <option key={v} value={v}>{v ? INTEREST_WORDS[v] : 'Interested?'}</option>)}
          </select>
        )}
        {lead && (
          <select value={lead.status} disabled={!canWrite} onChange={(e) => setStatus(e.target.value as ProspectStatus)} aria-label="Lead status" className="control control-sm w-auto">
            {statusesFor(channelOf(lead)).map((s) => <option key={s}>{s}</option>)}
          </select>
        )}
      </div>
    </div>
  );
}

function Message({ message, name }: { message: MailMessage; name: string }) {
  const [designed, setDesigned] = useState(false);
  if (message.kind === 'bounce') {
    return (
      <article className="rounded-xl bg-rose-500/10 p-4 text-rose-700 dark:text-rose-300">
        <header className="flex items-center gap-2 text-[15px] font-bold"><MailX className="h-4 w-4" /> The mail to {message.to} did not arrive <Time at={message.at} long className="ml-auto font-normal" /></header>
        <details className="mt-1 text-[14px]"><summary className="cursor-pointer">What the mail server said</summary><p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere]">{message.text}</p></details>
      </article>
    );
  }
  const mine = message.direction === 'out';
  return (
    <article className="grid max-w-[780px] grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 border-b border-line pb-4 last:border-b-0">
      <Avatar small name={mine ? message.from : name} seed={mine ? 'me' : message.from} />
      <div className="min-w-0">
        <header className="flex flex-wrap items-baseline gap-x-2.5">
          <h3 className="text-[15px] font-bold" title={message.sentBy ? `Sent by ${message.sentBy}` : undefined}>{mine ? 'You' : message.from}</h3>
          <span className="truncate text-[13px] text-secondary">{mine ? `to ${message.to}` : message.from === message.fromEmail ? '' : message.fromEmail}</span>
          {message.opens !== null && <span className={`text-[13px] font-semibold ${message.opens ? 'text-brand-ink' : 'text-secondary'}`}>{openedWords(message.opens)}</span>}
          <Time at={message.at} long className="ml-auto text-secondary" />
        </header>
        <div className="pt-1.5">{designed ? <DesignedMail messageId={message.id} /> : <MailText text={message.text} />}</div>
        {message.hasLayout && (
          <button type="button" onClick={() => setDesigned((d) => !d)} className="btn btn-plain btn-sm -ml-2 mt-1.5 px-2">{designed ? 'Show only the text' : 'Show as it was designed'}</button>
        )}
        {message.attachments.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-secondary">
            {message.attachments.map((a, i) => (
              <span key={i} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-line px-2.5 py-1"><Paperclip className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{a.name}</span> {fileSize(a.size)}</span>
            ))}
            <span>Files open in your mail account.</span>
          </div>
        )}
      </div>
    </article>
  );
}

function ReplyBox({ mail, templates, box, onSettings }: { mail: MailConversation; templates: any[]; box: Mailbox; onSettings: () => void }) {
  const [text, setText] = useState(mail.draft);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const { id } = mail;

  // Kept while typing. Leaving the conversation saves what the timer has not saved yet.
  const saved = useRef(mail.draft);
  const latest = useRef(text);
  const save = useCallback((leaving = false) => {
    if (latest.current === saved.current) return;
    const body = latest.current;
    saved.current = body;
    mailApi.draft({ conversationId: id, body }, leaving).catch(() => {
      if (saved.current === body) saved.current = '\0';
    });
  }, [id]);
  useEffect(() => {
    latest.current = text;
    const t = setTimeout(() => save(), 1200);
    return () => clearTimeout(t);
  }, [text, save]);
  useEffect(() => {
    const leave = () => save(true);
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      save();
    };
  }, [save]);

  if (mail.blocked) {
    return (
      <p className="flex items-start gap-2 border-t border-line px-4 py-4 text-[14px] text-rose-700 dark:text-rose-300 lg:px-5">
        <Ban className="mt-1 h-4 w-4 shrink-0" /> {mail.replyTo} is on the &ldquo;Do not contact&rdquo; list ({mail.blocked}), so you cannot write to this person.
      </p>
    );
  }
  if (!mail.replyFrom) {
    return (
      <p className="flex flex-wrap items-center gap-3 border-t border-line px-4 py-3 text-[14px] text-secondary lg:px-5">
        No mail account can send right now. <button type="button" onClick={onSettings} className="btn btn-quiet btn-sm">Open Mail settings</button>
      </p>
    );
  }

  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    setError('');
    try {
      await mailApi.reply(id, mail.replyTo, text);
      latest.current = saved.current = '';
      setText('');
      notify.mailSend('Reply sent');
      await box.updated();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };
  return (
    <div className="border-t border-line px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 lg:px-5">
      <p className="mb-1.5 text-[13px] text-secondary [overflow-wrap:anywhere]">
        To <span className="font-semibold text-primary">{mail.replyTo}</span> from {mail.replyFrom}
      </p>
      <textarea
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && void send()}
        aria-label="Reply"
        placeholder={`Reply to ${mail.name}`}
        className="control block max-h-[40vh] resize-y tracking-normal"
      />
      {error && <p role="alert" className="mt-2 flex items-start gap-2 text-[14px] text-rose-700 dark:text-rose-300"><AlertTriangle className="mt-1 h-4 w-4 shrink-0" /> {error}</p>}
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void send()} disabled={sending || !text.trim()} className="btn btn-primary">
          {sending ? <Loader2 className="animate-spin" /> : <Send />} Send reply
        </button>
        {templates.length > 0 && (
          <select
            value=""
            aria-label="Reply template"
            onChange={(e) => {
              const t = templates.find((x) => x._id === e.target.value);
              if (t) setText((now) => [now.trim(), htmlToPlainText(renderTemplateString(t.bodyHtml, mail.vars))].filter(Boolean).join('\n\n'));
            }}
            className="control w-auto max-w-[190px]"
          >
            <option value="" disabled>Use a template</option>
            {templates.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
          </select>
        )}
      </div>
    </div>
  );
}

const pane = 'fixed inset-0 z-[60] flex min-h-0 min-w-0 flex-col bg-surface lg:static lg:z-auto';

/** Phones show the conversation over the whole screen, so the timer and chat buttons step aside. */
function useWholeScreen() {
  useEffect(() => {
    document.documentElement.classList.add('mail-open');
    return () => document.documentElement.classList.remove('mail-open');
  }, []);
}

function Conversation({ mail, box, templates, canWrite, onClose, onSettings }: { mail: MailConversation; box: Mailbox; templates: any[]; canWrite: boolean; onClose: () => void; onSettings: () => void }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const count = mail.messages.length;
  // The newest mail is what someone comes for.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    const last = body?.querySelector<HTMLElement>('article:last-of-type');
    if (body && last) body.scrollTop = last.offsetTop - body.offsetTop - 16;
  }, [mail.id, count]);

  const stop = async () => {
    try {
      await mailApi.stop(mail.next!.recipientId);
      toast.success('The follow-up will not be sent');
    } catch (e) {
      toast.error((e as Error).message);
    }
    await box.updated();
  };
  return (
    <>
      <Bar title={mail.subject || 'No subject'} onBack={onClose}>
        {canWrite && (
          <>
            <button type="button" onClick={() => void box.star(mail)} aria-pressed={mail.starred} aria-label="Star" title="Star" className={`icon-btn h-11 w-11 ${mail.starred ? 'text-amber-600! dark:text-amber-300!' : ''}`}>
              <Star className={`h-[18px] w-[18px] ${mail.starred ? 'fill-current' : ''}`} />
            </button>
            <button type="button" onClick={() => void box.markUnread(mail)} aria-label="Mark as unread" title="Mark as unread" className="icon-btn hidden h-11 w-11 sm:inline-grid"><MailOpen className="h-[18px] w-[18px]" /></button>
            <RemindButton mail={mail} box={box} />
            <button type="button" onClick={() => void box.setDone(mail, sideBySide())} className="btn btn-quiet ml-1 px-3 sm:px-4">
              {mail.done ? <Inbox /> : <CheckCircle2 />} {mail.done ? 'To inbox' : 'Done'}
            </button>
          </>
        )}
      </Bar>
      <LeadStrip mail={mail} box={box} canWrite={canWrite} />
      <div ref={bodyRef} className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 lg:px-5">
        {mail.messages.map((m) => <Message key={m.id} message={m} name={m.from} />)}
        {mail.next && (
          <div className="flex max-w-[780px] flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-dashed border-line py-2 pl-4 pr-2 text-[14px] text-secondary">
            <Clock className="h-4 w-4 shrink-0" />
            <span className="min-w-40 flex-1">
              {mail.next.paused ? 'The campaign is paused. A follow-up waits for it to go on.' : `A follow-up goes out ${longTime(mail.next.at)} if ${mail.name} has not replied.`}
            </span>
            {canWrite && <button type="button" onClick={() => void stop()} className="btn btn-quiet btn-sm">Don&rsquo;t send it</button>}
          </div>
        )}
      </div>
      {canWrite && <ReplyBox key={mail.id} mail={mail} templates={templates} box={box} onSettings={onSettings} />}
    </>
  );
}

function Queued({ row, box, canWrite, onClose }: { row: QueuedRow; box: Mailbox; canWrite: boolean; onClose: () => void }) {
  const stop = async () => {
    try {
      await mailApi.stop(row.id);
      toast.success('This mail will not be sent');
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    }
    await box.updated();
  };
  return (
    <>
      <Bar title={row.subject} onBack={onClose}>
        {canWrite && <button type="button" onClick={() => void stop()} className="btn btn-quiet"><Ban /> Don&rsquo;t send</button>}
      </Bar>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 lg:px-5">
        <p className="flex flex-wrap items-center gap-2 text-[14px] text-secondary"><Tag>Goes out {longTime(row.at)}</Tag> to {row.email}</p>
        <MailText text={row.text} />
      </div>
    </>
  );
}

export default function Reader({ box, openId, queued, ...rest }: { box: Mailbox; openId: string; queued?: QueuedRow; templates: any[]; canWrite: boolean; onClose: () => void; onSettings: () => void }) {
  if (!openId) {
    return (
      <section aria-label="Open conversation" className="hidden place-content-center justify-items-center gap-3 text-[15px] text-secondary lg:grid">
        <Inbox className="h-9 w-9" /> Pick a conversation to read it.
      </section>
    );
  }
  return <OpenPane box={box} queued={queued} {...rest} />;
}

function OpenPane({ box, queued, templates, canWrite, onClose, onSettings }: { box: Mailbox; queued?: QueuedRow; templates: any[]; canWrite: boolean; onClose: () => void; onSettings: () => void }) {
  useWholeScreen();
  const gone = !box.conversationId && !queued && box.rows !== null;
  return (
    <section aria-label="Open conversation" className={pane}>
      {box.mail ? (
        <Conversation mail={box.mail} box={box} templates={templates} canWrite={canWrite} onClose={onClose} onSettings={onSettings} />
      ) : queued ? (
        <Queued row={queued} box={box} canWrite={canWrite} onClose={onClose} />
      ) : (
        <>
          <Bar title="" onBack={onClose} />
          <div className="grid flex-1 place-content-center justify-items-center gap-3 p-8 text-center text-[15px] text-secondary">
            {box.mailError || gone ? (
              <><Check className="h-8 w-8" /> {box.mailError || 'This mail is no longer waiting. It was sent or stopped.'}</>
            ) : (
              <Loader2 aria-label="Loading" className="h-6 w-6 animate-spin" />
            )}
          </div>
        </>
      )}
    </section>
  );
}
