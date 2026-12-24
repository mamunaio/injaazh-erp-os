'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Ban, Code2, Eye, Loader2, PencilLine, Send, SlidersHorizontal, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { getAvailableAudienceSources, sendOutreachQuickEmail } from '@/app/actions/outreachActions';
import type { MailDraft } from '@/lib/outreach/mailboxTypes';
import { htmlToPlainText, isPlainHtml, renderTemplateString, textToHtml } from '@/lib/outreach/text';
import { undoToast } from '@/components/leadGen/undoToast';
import { mailApi } from './api';
import { MailFrame } from './parts';

interface Contact {
  sourceType: 'lead_gen_prospect' | 'erp_client';
  sourceId: string;
  email: string;
  name: string;
  company: string;
  status: string;
  suppressed?: boolean;
  variables: Record<string, string>;
}

const WORDS: [string, string][] = [
  ['{{firstName|there}}', 'First name'],
  ['{{company}}', 'Company'],
  ['{{city}}', 'City'],
  ['{{website}}', 'Website'],
];

/** A lead with one of these has been in touch, so the hint about the unsubscribe link is not needed. */
const IN_TOUCH = ['Connected', 'Reply received', 'Audit sent', 'Call booked', 'Won'];

/** The window for a new mail, at the bottom of the screen like in any mail program. */
export default function Composer({
  draft,
  senders,
  templates,
  onClose,
  onSent,
  onSaved,
  onSettings,
}: {
  /** An unfinished mail to go on with. */
  draft?: MailDraft;
  senders: any[];
  templates: any[];
  onClose: () => void;
  onSent: () => void;
  /** A draft came back after the window was closed. */
  onSaved: () => void;
  onSettings: () => void;
}) {
  const active = useMemo(() => senders.filter((s) => s.status === 'active'), [senders]);
  const [senderId, setSenderId] = useState(() => (active.some((s) => s._id === draft?.senderId) ? draft!.senderId : active[0]?._id || ''));
  const [to, setTo] = useState(draft?.to || '');
  const [toName, setToName] = useState(draft?.toName || '');
  const [prospectId, setProspectId] = useState(draft?.prospectId || '');
  const [subject, setSubject] = useState(draft?.subject || '');
  const [body, setBody] = useState(draft?.body || '');
  const [html, setHtml] = useState(draft?.html || false);
  // All off: tracking and an unsubscribe link make a mail to one person look like advertising.
  const [options, setOptions] = useState({
    trackOpens: draft?.trackOpens || false,
    trackClicks: draft?.trackClicks || false,
    includeUnsubscribe: draft?.includeUnsubscribe || false,
  });
  const [showOptions, setShowOptions] = useState(false);
  const [preview, setPreview] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [suggesting, setSuggesting] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const draftId = useRef(draft?.id || '');

  useEffect(() => {
    void getAvailableAudienceSources().then((res: any) => {
      if (res.success && res.data) setContacts([...(res.data.prospects || []), ...(res.data.clients || [])]);
    });
  }, []);

  const email = to.trim().toLowerCase();
  const contact = contacts.find((c) => c.email === email && (!prospectId || c.sourceId === prospectId)) || contacts.find((c) => c.email === email);
  const suggestions = useMemo(() => {
    if (email.length < 2 || contact) return [];
    return contacts.filter((c) => [c.email, c.company, c.name].some((v) => (v || '').toLowerCase().includes(email))).slice(0, 8);
  }, [email, contact, contacts]);

  const sender = active.find((s) => s._id === senderId);
  const left = sender ? Math.max(0, (sender.dailyLimit || 0) - (sender.sentToday || 0)) : 0;
  const name = toName.trim() || contact?.name || contact?.company || '';
  const vars: Record<string, string> = { email, name, firstName: name.split(' ')[0] || '', company: contact?.company || '', ...(contact?.variables || {}) };
  const missing = [
    ...new Set(
      [...`${subject} ${body}`.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*(\|[^}]*)?\}\}/g)].filter((m) => !m[2] && !String(vars[m[1]] || '').trim()).map((m) => m[1])
    ),
  ];

  // ---------- Saved while typing, so nothing is lost when the window closes ----------
  const latest = useRef<Partial<MailDraft>>({});
  useEffect(() => {
    latest.current = { to, toName, prospectId, senderId, subject, body, html, ...options };
  });
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const finished = useRef(false);
  const changed = useRef(false);
  /** One save after the other: the first one gives the draft its id. */
  const save = (leaving = false) => {
    if (!changed.current || finished.current) return saving.current;
    changed.current = false;
    saving.current = saving.current.then(async () => {
      if (finished.current) return;
      const res = await mailApi.draft({ ...latest.current, id: draftId.current }, leaving).catch(() => null);
      if (res) draftId.current = res.id;
      else changed.current = true;
    });
    return saving.current;
  };
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    changed.current = true;
    const t = setTimeout(() => void saveRef.current(), 1200);
    return () => clearTimeout(t);
  }, [to, toName, subject, body, html, options]);
  useEffect(() => {
    const leave = () => void saveRef.current(true);
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, []);

  const close = async () => {
    const something = to.trim() || subject.trim() || body.trim();
    await save();
    if (something) toast.success(changed.current ? 'Closed, but the draft could not be saved.' : 'Kept in Drafts');
    onClose();
  };
  const forget = async () => {
    finished.current = true;
    await saving.current;
    if (draftId.current) await mailApi.deleteDraft(draftId.current).catch(() => {});
  };
  const throwAway = async () => {
    const thrown = latest.current;
    const something = to.trim() || subject.trim() || body.trim();
    await forget();
    onClose();
    if (something) undoToast('Mail thrown away', () => void mailApi.draft(thrown).then(onSaved, () => toast.error('Could not bring it back.')));
  };

  // ---------- Writing ----------
  const pick = (c: Contact) => {
    setTo(c.email);
    setToName(c.name && c.name !== c.company ? c.name : '');
    setProspectId(c.sourceType === 'lead_gen_prospect' ? c.sourceId : '');
    setSuggesting(false);
  };
  const applyTemplate = (id: string) => {
    const t = templates.find((x) => x._id === id);
    if (!t) return;
    const plain = isPlainHtml(t.bodyHtml);
    setSubject(t.subject || '');
    setHtml(!plain);
    setBody(plain ? htmlToPlainText(t.bodyHtml) : t.bodyHtml);
    setPreview(false);
  };
  const insert = (word: string) => {
    const el = bodyRef.current;
    const at = el?.selectionStart ?? body.length;
    setBody(body.slice(0, at) + word + body.slice(el?.selectionEnd ?? at));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + word.length, at + word.length);
    });
  };
  const switchHtml = () => {
    setBody(html ? htmlToPlainText(body) : body.trim() ? textToHtml(body) : '');
    setHtml(!html);
    setPreview(false);
  };

  const blocked = Boolean(contact?.suppressed);
  const stranger = /^\S+@\S+\.\S+$/.test(email) && !blocked && contact?.sourceType !== 'erp_client' && !IN_TOUCH.includes(contact?.status || '');
  const canSend = Boolean(sender && left > 0 && email && subject.trim() && body.trim() && !blocked && !sending);
  const send = async () => {
    if (!canSend) return;
    setSending(true);
    setError('');
    await save();
    const res: any = await sendOutreachQuickEmail({
      senderId,
      to: email,
      toName: toName.trim() || undefined,
      subject,
      bodyHtml: html ? body : textToHtml(body),
      prospectId: contact?.sourceType === 'lead_gen_prospect' ? contact.sourceId : undefined,
      ...options,
    }).catch(() => ({ success: false, error: 'No answer from the server. Look in Sent before you send again.' }));
    setSending(false);
    if (!res.success) return setError(res.error || 'Not sent. Try again.');
    toast.success(`Sent to ${email}`);
    await forget();
    onSent();
  };

  const note = 'flex items-start gap-2 text-[13px] text-amber-800 dark:text-amber-300';
  return (
    <section
      role="dialog"
      aria-label="New mail"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) void close();
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void send();
      }}
      className="fixed inset-0 z-[70] flex flex-col bg-surface text-primary sm:inset-auto sm:bottom-0 sm:right-6 sm:max-h-[min(720px,calc(100dvh-88px))] sm:w-[560px] sm:rounded-t-2xl sm:border sm:border-line sm:shadow-(--shadow-menu)"
    >
      <header className="flex items-center gap-1 bg-rail py-1 pl-5 pr-2 text-white sm:rounded-t-2xl">
        <h2 className="mr-auto text-[16px] font-bold">New mail</h2>
        <button type="button" onClick={() => void throwAway()} aria-label="Throw this mail away" title="Throw this mail away" className="icon-btn h-10 w-10 text-white! hover:bg-white/15!">
          <Trash2 className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => void close()} aria-label="Close and keep as draft" title="Close and keep as draft" className="icon-btn h-10 w-10 text-white! hover:bg-white/15!">
          <X className="h-5 w-5" />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-4">
        {!active.length && (
          <p className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-500/10 p-3 text-[14px] text-amber-800 dark:text-amber-300">
            No mail account can send yet. What you write is kept in Drafts.
            <button type="button" onClick={() => void close().then(onSettings)} className="btn btn-quiet btn-sm">Connect one</button>
          </p>
        )}
        {active.length > 1 && (
          <label className="flex items-center gap-3 text-[14px] text-secondary">
            From
            <select value={senderId} onChange={(e) => setSenderId(e.target.value)} className="control control-sm">
              {active.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.email}, {Math.max(0, s.dailyLimit - (s.sentToday || 0))} left today
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              autoFocus={!draft}
              type="email"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setProspectId('');
                setSuggesting(true);
              }}
              onFocus={() => setSuggesting(true)}
              onBlur={() => setSuggesting(false)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && suggestions[0]) {
                  e.preventDefault();
                  pick(suggestions[0]);
                }
              }}
              placeholder="To: an address, or search leads and clients"
              aria-label="To"
              aria-invalid={blocked}
              autoComplete="off"
              className="control"
            />
            {suggesting && suggestions.length > 0 && (
              <ul className="menu absolute z-10 mt-1 max-h-64 w-full overflow-auto p-1.5">
                {suggestions.map((c) => (
                  <li key={`${c.sourceType}-${c.sourceId}`}>
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(c)} className="menu-option hover:bg-surface-raised">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{c.company || c.name || c.email}</span>
                        <span className="block truncate text-[13px] font-normal text-secondary">{c.email}</span>
                      </span>
                      <span className="shrink-0 text-[13px] text-secondary">{c.suppressed ? 'Do not contact' : c.sourceType === 'erp_client' ? 'Client' : c.status}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <input value={toName} onChange={(e) => setToName(e.target.value)} placeholder="Name" aria-label="Name of the person" className="control w-32 shrink-0 sm:w-40" />
        </div>
        {blocked && (
          <p className="flex items-start gap-2 text-[14px] text-rose-700 dark:text-rose-300">
            <Ban className="mt-1 h-4 w-4 shrink-0" /> This address is on the &ldquo;Do not contact&rdquo; list, so it cannot be mailed.
          </p>
        )}
        <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} placeholder="Subject" aria-label="Subject" className="control" />
        {preview ? (
          <div className="min-h-[220px] flex-1">
            <p className="mb-2 text-[14px] font-bold">{renderTemplateString(subject, vars) || 'No subject'}</p>
            <MailFrame html={renderTemplateString(html ? body : textToHtml(body), vars)} pictures className="h-[260px]" />
          </div>
        ) : (
          <textarea
            ref={bodyRef}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={html ? '<p>Hi {{firstName|there}},</p>' : 'Write your mail'}
            aria-label="Message"
            className={`control min-h-[220px] flex-1 resize-none tracking-normal ${html ? 'font-mono text-[14px]!' : ''}`}
          />
        )}
        {(options.includeUnsubscribe || stranger) && (
          <p className="flex flex-wrap items-center gap-x-2 text-[14px] text-secondary">
            {options.includeUnsubscribe ? 'This mail has an unsubscribe link.' : 'Does this person not know you yet?'}
            <button type="button" onClick={() => setOptions({ ...options, includeUnsubscribe: !options.includeUnsubscribe })} className="btn btn-plain btn-sm -mx-2">
              {options.includeUnsubscribe ? 'Take it out' : 'Add an unsubscribe link'}
            </button>
          </p>
        )}
        {missing.length > 0 && email && (
          <p className={note}>
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Nothing is known for {missing.map((v) => `{{${v}}}`).join(', ')}, so that place stays empty. Write it yourself, or give it a second choice like {'{{company|your team}}'}.
            </span>
          </p>
        )}
        {showOptions && (
          <div className="space-y-2.5 rounded-xl bg-surface-raised p-3 text-[14px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-secondary">Put in:</span>
              {WORDS.map(([word, label]) => (
                <button key={word} type="button" onClick={() => insert(word)} disabled={preview} className="chip">{label}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-1.5">
              {([['trackOpens', 'See when it is opened'], ['trackClicks', 'Count link clicks'], ['includeUnsubscribe', 'Unsubscribe link']] as const).map(([key, label]) => (
                <label key={key} className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={options[key]} onChange={(e) => setOptions({ ...options, [key]: e.target.checked })} />
                  {label}
                </label>
              ))}
            </div>
            <p className="text-[13px] text-secondary">Each of these three can move a mail to Promotions in Gmail.</p>
            <button type="button" onClick={switchHtml} className="btn btn-plain btn-sm -ml-2">
              <Code2 /> {html ? 'Write in plain words' : 'Write in HTML code'}
            </button>
          </div>
        )}
        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-rose-500/10 p-3 text-[14px] text-rose-700 dark:text-rose-300">
            <AlertTriangle className="mt-1 h-4 w-4 shrink-0" /> {error}
          </p>
        )}
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t border-line px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3">
        <button type="button" onClick={() => void send()} disabled={!canSend} className="btn btn-primary">
          {sending ? <Loader2 className="animate-spin" /> : <Send />} Send
        </button>
        {templates.length > 0 && (
          <select value="" onChange={(e) => applyTemplate(e.target.value)} aria-label="Template" className="control w-auto max-w-[190px]">
            <option value="" disabled>Use a template</option>
            {templates.map((t) => (
              <option key={t._id} value={t._id}>{t.name}</option>
            ))}
          </select>
        )}
        <span className="mr-auto" />
        <button type="button" onClick={() => setPreview((p) => !p)} disabled={!body.trim()} className="btn btn-plain px-3" aria-pressed={preview}>
          {preview ? <PencilLine /> : <Eye />} <span className="sr-only sm:not-sr-only">{preview ? 'Edit' : 'Preview'}</span>
        </button>
        <button type="button" onClick={() => setShowOptions((o) => !o)} aria-expanded={showOptions} aria-label="More choices" title="More choices" className="icon-btn icon-btn-boxed h-11 w-11">
          <SlidersHorizontal className="h-4 w-4" />
        </button>
        {sender && left <= 10 && (
          <p className="w-full text-[13px] text-secondary">{left ? `${left} mails left today from ${sender.email}.` : `${sender.email} reached its limit for today.`}</p>
        )}
      </footer>
    </section>
  );
}
