'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Ban, Building2, Eye, Flame, Loader2, PencilLine, Send, X, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import { getAvailableAudienceSources, sendOutreachQuickEmail } from '@/app/actions/outreachActions';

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

interface QuickSendModalProps {
  isOpen: boolean;
  onClose: () => void;
  senders: any[];
  templates: any[];
  onSent: () => void;
}

const VARS = ['{{firstName}}', '{{name}}', '{{company}}', '{{city}}', '{{website}}', '{{gap}}'];

/** Client-side preview only; the server renders the real email from its own data. */
function previewRender(text: string, vars: Record<string, string>) {
  return text.replace(/\{\{\s*([a-zA-Z0-9_]+)(?:\|([^}]*))?\s*\}\}/g, (_m, key: string, fallback?: string) => {
    const v = vars[key];
    return v && String(v).trim() ? String(v) : (fallback || '').trim();
  });
}

const inputCls =
  'w-full h-9 px-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-black/10 dark:border-white/10 text-xs focus:outline-none focus:border-[#6324FC]';

export default function QuickSendModal({ isOpen, onClose, senders, templates, onSent }: QuickSendModalProps) {
  const activeSenders = useMemo(() => senders.filter((s) => s.status === 'active'), [senders]);

  const [senderId, setSenderId] = useState('');
  const [to, setTo] = useState('');
  const [toName, setToName] = useState('');
  const [contact, setContact] = useState<Contact | null>(null);
  const [subject, setSubject] = useState('');
  const [bodyHtml, setBodyHtml] = useState('');
  const [trackOpens, setTrackOpens] = useState(true);
  const [trackClicks, setTrackClicks] = useState(true);
  const [includeUnsubscribe, setIncludeUnsubscribe] = useState(true);
  const [showPreview, setShowPreview] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (!senderId && activeSenders[0]) setSenderId(activeSenders[0]._id);
    setLoadingContacts(true);
    getAvailableAudienceSources()
      .then((res: any) => {
        if (res.success && res.data) setContacts([...(res.data.prospects || []), ...(res.data.clients || [])]);
      })
      .finally(() => setLoadingContacts(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const reset = () => {
    setTo('');
    setToName('');
    setContact(null);
    setSubject('');
    setBodyHtml('');
    setShowPreview(false);
    setError(null);
  };

  const suggestions = useMemo(() => {
    const q = to.trim().toLowerCase();
    if (q.length < 2 || contact) return [];
    return contacts
      .filter((c) => c.email.includes(q) || (c.company || '').toLowerCase().includes(q) || (c.name || '').toLowerCase().includes(q))
      .slice(0, 8);
  }, [to, contacts, contact]);

  const typedEmail = to.trim().toLowerCase();
  const knownContact = contact || contacts.find((c) => c.email === typedEmail) || null;
  const isSuppressed = Boolean(knownContact?.suppressed);
  const sender = activeSenders.find((s) => s._id === senderId);
  const quotaLeft = sender ? Math.max(0, (sender.dailyLimit || 0) - (sender.sentToday || 0)) : 0;

  const previewVars = useMemo(() => {
    const name = toName.trim() || knownContact?.name || knownContact?.company || '';
    return {
      email: typedEmail,
      name,
      firstName: name.split(' ')[0] || '',
      company: knownContact?.company || '',
      ...(knownContact?.variables || {}),
    } as Record<string, string>;
  }, [toName, knownContact, typedEmail]);

  /** Variables used without a fallback that would come out empty for this recipient. */
  const emptyVars = useMemo(() => {
    const out = new Set<string>();
    for (const m of `${subject} ${bodyHtml}`.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*(\|[^}]*)?\}\}/g)) {
      if (!m[2] && !String(previewVars[m[1]] || '').trim()) out.add(m[1]);
    }
    return Array.from(out);
  }, [subject, bodyHtml, previewVars]);

  const pickContact = (c: Contact) => {
    setContact(c);
    setTo(c.email);
    setToName(c.name || c.company || '');
    setShowSuggestions(false);
  };

  const applyTemplate = (id: string) => {
    const t = templates.find((x) => x._id === id);
    if (!t) return;
    setSubject(t.subject || '');
    setBodyHtml(t.bodyHtml || '');
  };

  const insertVar = (v: string) => {
    const el = bodyRef.current;
    if (!el) {
      setBodyHtml((b) => b + v);
      return;
    }
    const start = el.selectionStart ?? bodyHtml.length;
    const end = el.selectionEnd ?? bodyHtml.length;
    const next = bodyHtml.slice(0, start) + v + bodyHtml.slice(end);
    setBodyHtml(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + v.length, start + v.length);
    });
  };

  const canSend = Boolean(sender && typedEmail && subject.trim() && bodyHtml.trim() && !isSuppressed && quotaLeft > 0);

  const handleSend = async () => {
    if (!canSend || sending) return;
    setSending(true);
    setError(null);
    try {
      const res: any = await sendOutreachQuickEmail({
        senderId,
        to: typedEmail,
        toName: toName.trim() || undefined,
        subject,
        bodyHtml,
        prospectId: knownContact?.sourceType === 'lead_gen_prospect' ? knownContact.sourceId : undefined,
        trackOpens,
        trackClicks,
        includeUnsubscribe,
      });
      if (res.success) {
        toast.success(res.message || 'Email sent');
        reset();
        onSent();
        onClose();
      } else {
        setError(res.error || 'Sending failed');
      }
    } catch (e: any) {
      setError(e?.message || 'Sending failed');
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-[#0e0f15] border border-black/10 dark:border-white/10 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-black/5 dark:border-white/10">
          <div>
            <span className="text-[11px] font-mono uppercase tracking-widest text-[#6324FC] dark:text-[#00E5FF] flex items-center gap-1.5">
              <Zap size={12} /> Quick Send
            </span>
            <h2 className="text-lg font-heading font-bold text-slate-900 dark:text-white">Send one email now</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {activeSenders.length === 0 && (
            <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300">
              No active sender. Add or test a sender in the Senders tab first.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">From</label>
              <select value={senderId} onChange={(e) => setSenderId(e.target.value)} className={`${inputCls} dark:bg-[#14151f]`}>
                {activeSenders.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.fromName || s.name} &lt;{s.email}&gt; · {Math.max(0, s.dailyLimit - (s.sentToday || 0))} left today
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Template (optional)</label>
              <select
                defaultValue=""
                onChange={(e) => applyTemplate(e.target.value)}
                className={`${inputCls} dark:bg-[#14151f]`}
              >
                <option value="">Write from scratch</option>
                {templates.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name} ({t.category})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_200px] gap-3">
            <div className="relative">
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                To {loadingContacts && <Loader2 size={11} className="inline animate-spin ml-1" />}
              </label>
              <input
                type="email"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setContact(null);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                placeholder="email@company.com or search prospects/clients"
                className={`${inputCls} font-mono ${isSuppressed ? 'border-rose-500/60' : ''}`}
                autoComplete="off"
              />
              {showSuggestions && suggestions.length > 0 && (
                <ul className="absolute z-10 mt-1 w-full max-h-64 overflow-auto rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#14151f] shadow-xl">
                  {suggestions.map((c) => (
                    <li key={`${c.sourceType}-${c.sourceId}-${c.email}`}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pickContact(c)}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        <span className="min-w-0 flex items-center gap-2">
                          {c.sourceType === 'lead_gen_prospect' ? (
                            <Flame size={13} className="text-[#FF6A00] shrink-0" />
                          ) : (
                            <Building2 size={13} className="text-[#00B4D8] shrink-0" />
                          )}
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {c.company || c.name || c.email}
                            </span>
                            <span className="block text-[11px] font-mono text-slate-500 truncate">{c.email}</span>
                          </span>
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                            c.suppressed
                              ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                              : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {c.suppressed ? 'Suppressed' : c.status}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Name (optional)</label>
              <input value={toName} onChange={(e) => setToName(e.target.value)} placeholder="John Smith" className={inputCls} />
            </div>
          </div>

          {knownContact && !isSuppressed && (
            <p className="text-[11px] text-slate-500 -mt-2">
              {knownContact.sourceType === 'lead_gen_prospect'
                ? 'Lead Gen prospect: its fields fill the variables, and the send is logged on the prospect.'
                : 'ERP client contact.'}
            </p>
          )}
          {isSuppressed && (
            <div className="flex items-start gap-2 p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300 -mt-1">
              <Ban size={14} className="shrink-0 mt-0.5" />
              This address unsubscribed or bounced earlier, so it is on the suppression list and cannot be emailed.
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Subject</label>
            <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={300} className={inputCls} />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-500">Message (HTML allowed)</label>
              <button
                type="button"
                onClick={() => setShowPreview((p) => !p)}
                className="text-[11px] font-semibold text-[#6324FC] dark:text-[#00E5FF] flex items-center gap-1"
              >
                {showPreview ? <PencilLine size={12} /> : <Eye size={12} />}
                {showPreview ? 'Edit' : 'Preview'}
              </button>
            </div>
            {showPreview ? (
              <div className="rounded-xl border border-black/10 dark:border-white/10 overflow-hidden">
                <div className="px-3 py-2 text-xs bg-slate-50 dark:bg-white/5 border-b border-black/5 dark:border-white/10">
                  <span className="text-slate-500">Subject: </span>
                  <span className="font-semibold">{previewRender(subject, previewVars) || '—'}</span>
                </div>
                <iframe
                  title="Email preview"
                  sandbox=""
                  srcDoc={`<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#111;padding:12px">${previewRender(
                    bodyHtml,
                    previewVars
                  )}</div>`}
                  className="w-full h-64 bg-white"
                />
              </div>
            ) : (
              <>
                <textarea
                  ref={bodyRef}
                  value={bodyHtml}
                  onChange={(e) => setBodyHtml(e.target.value)}
                  rows={10}
                  placeholder={'Hi {{firstName|there}},\n\n...'}
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-black/30 border border-black/10 dark:border-white/10 text-xs font-mono focus:outline-none focus:border-[#6324FC]"
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {VARS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => insertVar(v)}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-mono bg-[#6324FC]/10 text-[#6324FC] dark:text-[#a594ff] hover:bg-[#6324FC]/20"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {emptyVars.length > 0 && typedEmail && (
            <p className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300 -mt-1">
              <AlertTriangle size={12} className="shrink-0 mt-0.5" />
              <span>
                These variables will be empty for this recipient:{' '}
                <span className="font-mono">{emptyVars.map((v) => `{{${v}}}`).join(', ')}</span>. Pick a saved contact,
                fill the name, or add a fallback like <span className="font-mono">{'{{company|your team}}'}</span>.
              </span>
            </p>
          )}

          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
            {[
              { label: 'Track opens', value: trackOpens, set: setTrackOpens },
              { label: 'Track clicks', value: trackClicks, set: setTrackClicks },
              { label: 'Unsubscribe link', value: includeUnsubscribe, set: setIncludeUnsubscribe },
            ].map((o) => (
              <label key={o.label} className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={o.value}
                  onChange={(e) => o.set(e.target.checked)}
                  className="rounded accent-[#6324FC]"
                />
                {o.label}
              </label>
            ))}
          </div>
          {!includeUnsubscribe && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300 -mt-2">
              Keep the unsubscribe link for cold emails. Turn it off only for existing clients.
            </p>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle size={14} className="shrink-0 mt-0.5" />
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-black/5 dark:border-white/10">
          <p className="text-[11px] text-slate-500">
            {sender ? (
              quotaLeft > 0 ? (
                <>Sends immediately · {quotaLeft} left today on this sender</>
              ) : (
                <span className="text-rose-600 dark:text-rose-400 font-semibold">This sender reached today’s limit.</span>
              )
            ) : (
              'Choose a sender'
            )}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-xl border border-black/10 dark:border-white/10 text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSend}
              disabled={!canSend || sending}
              className="h-9 px-5 rounded-xl bg-gradient-to-r from-[#6324FC] to-[#00B4D8] text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-[#6324FC]/25 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              Send now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
