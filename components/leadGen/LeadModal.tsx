'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { ExternalLink, Trash2, X } from 'lucide-react';
import { Prospect, ProspectChannel, ProspectStatus, ReplyTag } from '@/types/leadGen';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import { addDays, localDateStr } from '@/lib/leadGen/dashboardMetrics';
import { channelOf, linkedInHref, missingDetails, prospectTitle, statusPatch, statusesFor } from '@/lib/leadGen/channels';
import { useScrollLock } from '@/lib/useScrollLock';

interface LeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Saves and closes the dialog. Throws when saving fails, so nothing typed is lost. */
  onSave: (prospect: Partial<Prospect>) => Promise<void>;
  onDelete?: (id: string) => Promise<void> | void;
  initialData?: Prospect | null;
}

const CHANNELS: { value: ProspectChannel; label: string }[] = [
  { value: 'email', label: 'Email' },
  { value: 'linkedin', label: 'LinkedIn' },
];

/** Statuses whose name alone doesn't say enough in a form. */
const STATUS_LABELS: Partial<Record<ProspectStatus, string>> = {
  Verified: 'Contact verified',
  Connected: 'Connected (invite accepted)',
  Suppressed: 'Suppressed (do not contact)',
};

const REPLY_OPTIONS: { value: ReplyTag; label: string }[] = [
  { value: 'None', label: 'No reply yet' },
  { value: 'Positive', label: 'Positive' },
  { value: 'Neutral', label: 'Neutral question' },
  { value: 'Negative', label: 'Not interested' },
  { value: 'Unsubscribe', label: 'Unsubscribe (also suppresses)' },
];

const EMAIL_CHECKS: { value: Prospect['emailVerified']; label: string }[] = [
  { value: 'Pending', label: 'Not checked' },
  { value: 'Yes', label: 'Verified' },
  { value: 'No', label: 'Bounced' },
];

/** Every field as text, so an empty number box stays empty instead of reading 0. */
interface FormState {
  channel: ProspectChannel;
  contactName: string;
  contactTitle: string;
  linkedinUrl: string;
  invitedOn: string;
  connectionNote: string;
  followUpMessage: string;
  company: string;
  city: string;
  state: string;
  website: string;
  businessEmail: string;
  emailVerified: Prospect['emailVerified'];
  mapsRank: string;
  reviewCount: string;
  rating: string;
  gap: string;
  screenshotLink: string;
  status: ProspectStatus;
  replyTag: ReplyTag;
  lastContact: string;
  nextFollowUp: string;
  notes: string;
}

function toForm(p?: Prospect | null): FormState {
  return {
    channel: p ? channelOf(p) : 'email',
    contactName: p?.contactName || '',
    contactTitle: p?.contactTitle || '',
    linkedinUrl: p?.linkedinUrl || '',
    invitedOn: (p?.invitedOn || '').slice(0, 10),
    connectionNote: p?.connectionNote || '',
    followUpMessage: p?.followUpMessage || '',
    company: p?.company || '',
    city: p?.city || '',
    state: p?.state || '',
    website: p?.website || '',
    businessEmail: p?.businessEmail || '',
    emailVerified: p?.emailVerified || 'Pending',
    mapsRank: p?.mapsRank || '',
    reviewCount: p?.reviewCount ? String(p.reviewCount) : '',
    rating: p?.rating ? String(p.rating) : '',
    gap: p?.gap || '',
    screenshotLink: p?.screenshotLink || '',
    status: p?.status || 'New',
    replyTag: p?.replyTag || 'None',
    lastContact: (p?.lastContact || '').slice(0, 10),
    nextFollowUp: p ? (p.nextFollowUp || '').slice(0, 10) : addDays(localDateStr(), 3),
    notes: p?.notes || '',
  };
}

const input =
  'mt-1 h-11 w-full rounded-xl border border-line bg-surface px-3 text-xs font-normal text-primary placeholder:text-muted';
const label = 'block text-xs font-semibold text-primary';
const legend = 'mb-3 text-sm font-bold text-primary';

export default function LeadModal({ isOpen, ...props }: LeadModalProps) {
  useScrollLock(isOpen);
  // Mounted only while open, so each opening starts from the prospect it was opened for.
  return isOpen ? <LeadForm key={props.initialData?.id || 'new'} {...props} /> : null;
}

function LeadForm({ onClose, onSave, onDelete, initialData }: Omit<LeadModalProps, 'isOpen'>) {
  const titleId = useId();
  const { confirm } = useConfirm();
  const [initial] = useState(() => toForm(initialData));
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // True while a question is showing on top of this dialog, so Escape answers only that question.
  const asking = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));
  const text = (key: keyof FormState) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, e.target.value as never),
  });

  const linkedin = form.channel === 'linkedin';
  const setChannel = (channel: ProspectChannel) =>
    setForm((f) => ({
      ...f,
      channel,
      // Each channel has its own steps; one that doesn't exist on the other starts again at New.
      status: statusesFor(channel).includes(f.status) ? f.status : 'New',
    }));

  const ask = async (options: Parameters<typeof confirm>[0]) => {
    asking.current = true;
    try {
      return await confirm(options);
    } finally {
      // The key press that answered the question must not reach this dialog too.
      setTimeout(() => { asking.current = false; }, 0);
    }
  };

  const requestClose = async () => {
    if (saving || asking.current) return;
    const changed = (Object.keys(form) as (keyof FormState)[]).some((k) => form[k] !== initial[k]);
    if (changed) {
      const discard = await ask({
        title: 'Discard your changes?',
        message: 'What you typed here has not been saved.',
        confirmText: 'Discard',
        cancelText: 'Keep editing',
        variant: 'danger',
      });
      if (!discard) return;
    }
    onClose();
  };

  const closeRef = useRef(requestClose);
  useEffect(() => {
    closeRef.current = requestClose;
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void closeRef.current();
        return;
      }
      if (e.key !== 'Tab' || asking.current || !dialogRef.current) return;
      const items = [...dialogRef.current.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea')]
        .filter((el) => !el.hasAttribute('disabled'));
      const first = items[0];
      const last = items[items.length - 1];
      const inside = dialogRef.current.contains(document.activeElement);
      if (e.shiftKey ? !inside || document.activeElement === first : !inside || document.activeElement === last) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      opener?.focus?.();
    };
  }, []);

  const handleDelete = async () => {
    if (!initialData || !onDelete) return;
    const ok = await ask({
      title: 'Delete prospect',
      message: `Permanently delete "${prospectTitle(initialData)}"? This cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      variant: 'danger',
    });
    if (!ok) return;
    onClose();
    void onDelete(initialData.id);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const company = form.company.trim();
    const businessEmail = form.businessEmail.trim();
    const missing = missingDetails(form);
    if (missing) {
      setError(missing);
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        ...form,
        company,
        businessEmail,
        contactName: form.contactName.trim(),
        contactTitle: form.contactTitle.trim(),
        linkedinUrl: linkedInHref(form.linkedinUrl),
        connectionNote: form.connectionNote.trim(),
        followUpMessage: form.followUpMessage.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        website: form.website.trim(),
        mapsRank: form.mapsRank.trim(),
        reviewCount: Number(form.reviewCount) || 0,
        rating: Number(form.rating) || 0,
        gap: form.gap.trim(),
        screenshotLink: form.screenshotLink.trim(),
        notes: form.notes.trim(),
      });
    } catch (err) {
      setError((err as Error).message || 'Could not save the prospect.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-6">
      <div className="fixed inset-0" aria-hidden="true" onClick={requestClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-2xl sm:rounded-3xl"
      >
        <header className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-7">
          <h2 id={titleId} className="min-w-0 truncate text-lg font-extrabold text-primary">
            {initialData ? `Edit ${prospectTitle(initialData)}` : 'Add prospect'}
          </h2>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-secondary hover:bg-surface-raised hover:text-primary"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <form id="lead-modal-form" onSubmit={handleSubmit} className="custom-scrollbar flex-1 space-y-7 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7">
          <fieldset>
            <legend className={legend}>How you reach them</legend>
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-line p-1">
              {CHANNELS.map((c) => (
                <label
                  key={c.value}
                  className={`flex min-h-10 cursor-pointer items-center justify-center rounded-lg text-xs font-semibold focus-within:outline focus-within:outline-2 focus-within:outline-brand-ink ${
                    form.channel === c.value ? 'bg-brand text-white' : 'text-secondary hover:text-primary'
                  }`}
                >
                  <input
                    type="radio"
                    name="channel"
                    className="sr-only"
                    checked={form.channel === c.value}
                    onChange={() => setChannel(c.value)}
                  />
                  {c.label}
                </label>
              ))}
            </div>
          </fieldset>

          {linkedin && (
            <fieldset>
              <legend className={legend}>Person</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={label}>
                  Name
                  <input type="text" required maxLength={200} placeholder="Alex Morgan" className={input} {...text('contactName')} />
                </label>
                <label className={label}>
                  Title
                  <input type="text" maxLength={200} placeholder="Broker/Owner" className={input} {...text('contactTitle')} />
                </label>
                <label className={`${label} sm:col-span-2`}>
                  LinkedIn profile
                  <input type="text" inputMode="url" placeholder="linkedin.com/in/alex-morgan" className={input} {...text('linkedinUrl')} />
                </label>
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend className={legend}>Company</legend>
            <div className="grid gap-4 sm:grid-cols-6">
              <label className={`${label} sm:col-span-3`}>
                Company name
                <input type="text" required autoFocus maxLength={200} placeholder="Summit Air & Heat" className={input} {...text('company')} />
              </label>
              <label className={`${label} sm:col-span-3`}>
                {linkedin ? 'Business email (if you have it)' : 'Business email'}
                <input type="email" required={!linkedin} placeholder="hello@example.com" className={input} {...text('businessEmail')} />
              </label>
              <label className={`${label} sm:col-span-3`}>
                Website
                <input type="text" inputMode="url" placeholder="example.com" className={input} {...text('website')} />
              </label>
              <label className={`${label} sm:col-span-2`}>
                City
                <input type="text" placeholder="Austin" className={input} {...text('city')} />
              </label>
              <label className={`${label} sm:col-span-1`}>
                State
                <input
                  type="text"
                  maxLength={4}
                  placeholder="TX"
                  className={input}
                  value={form.state}
                  onChange={(e) => set('state', e.target.value.toUpperCase())}
                />
              </label>
              <label className={`${label} sm:col-span-3`}>
                Email check
                <select className={input} value={form.emailVerified} onChange={(e) => set('emailVerified', e.target.value as FormState['emailVerified'])}>
                  {EMAIL_CHECKS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend className={legend}>Follow-up</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={label}>
                Status
                <select
                  className={input}
                  value={form.status}
                  onChange={(e) => {
                    const status = e.target.value as ProspectStatus;
                    setForm((f) => ({ ...f, ...(statusPatch(f, status, localDateStr()) as Partial<FormState>) }));
                  }}
                >
                  {statusesFor(form.channel).map((s) => <option key={s} value={s}>{STATUS_LABELS[s] || s}</option>)}
                </select>
              </label>
              <label className={label}>
                Reply
                <select
                  className={input}
                  value={form.replyTag}
                  onChange={(e) => {
                    const replyTag = e.target.value as ReplyTag;
                    setForm((f) => ({ ...f, replyTag, status: replyTag === 'Unsubscribe' ? 'Suppressed' : f.status }));
                  }}
                >
                  {REPLY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
              <label className={label}>
                Next follow-up
                <input type="date" className={input} {...text('nextFollowUp')} />
              </label>
              <label className={label}>
                Last contacted
                <input type="date" className={input} {...text('lastContact')} />
              </label>
              {linkedin && (
                <label className={label}>
                  Invited on
                  <input type="date" className={input} {...text('invitedOn')} />
                </label>
              )}
            </div>
          </fieldset>

          {linkedin && (
            <fieldset>
              <legend className={legend}>Messages</legend>
              <div className="grid gap-4">
                <label className={label}>
                  Note with the invitation
                  <textarea rows={3} className={`${input} h-auto py-2.5`} {...text('connectionNote')} />
                </label>
                <label className={label}>
                  Message after they accept
                  <textarea rows={4} className={`${input} h-auto py-2.5`} {...text('followUpMessage')} />
                </label>
              </div>
            </fieldset>
          )}

          <fieldset>
            <legend className={legend}>What you noticed</legend>
            <div className="grid gap-4 sm:grid-cols-4">
              <label className={`${label} sm:col-span-4`}>
                Gap in their profile or website
                <input type="text" placeholder="No service list, two bad reviews unanswered" className={input} {...text('gap')} />
              </label>
              <label className={`${label} sm:col-span-2`}>
                Google Maps rank
                <input type="text" placeholder={'#7 "ac repair austin tx"'} className={input} {...text('mapsRank')} />
              </label>
              <label className={label}>
                Rating
                <input type="number" min="0" max="5" step="0.1" placeholder="0 to 5" className={input} {...text('rating')} />
              </label>
              <label className={label}>
                Reviews
                <input type="number" min="0" className={input} {...text('reviewCount')} />
              </label>
              <label className={`${label} sm:col-span-4`}>
                Screenshot link
                <input type="url" placeholder="https://" className={input} {...text('screenshotLink')} />
              </label>
              {/^https?:\/\//i.test(form.screenshotLink) && (
                <a
                  href={form.screenshotLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline sm:col-span-4"
                >
                  Open screenshot <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <label className={`${label} sm:col-span-4`}>
                Notes
                <textarea rows={3} className={`${input} h-auto py-2.5`} {...text('notes')} />
              </label>
            </div>
          </fieldset>
        </form>

        <footer className="border-t border-line px-5 py-4 sm:px-7">
          {error && <p role="alert" className="mb-3 text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>}
          <div className="flex items-center gap-2.5">
            {initialData && onDelete && (
              <button
                type="button"
                onClick={handleDelete}
                disabled={saving}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-rose-700 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-300"
              >
                <Trash2 className="h-4 w-4" /> Delete
              </button>
            )}
            <button
              type="button"
              onClick={requestClose}
              disabled={saving}
              className="ml-auto min-h-11 rounded-xl border border-line px-4 text-xs font-semibold text-primary hover:border-brand-ink disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="lead-modal-form"
              disabled={saving}
              className="min-h-11 rounded-xl bg-brand px-5 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-60"
            >
              {saving ? 'Saving' : initialData ? 'Save changes' : 'Add prospect'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
