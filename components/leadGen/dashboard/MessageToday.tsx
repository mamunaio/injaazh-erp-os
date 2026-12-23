'use client';

import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Loader2, MessageCircle, Pencil } from 'lucide-react';
import type { Prospect } from '@/types/leadGen';
import { linkedInHref } from '@/lib/leadGen/channels';
import { dueLabel } from '@/lib/leadGen/focusQueue';
import { notify } from '@/lib/notify';
import { Panel, PanelHeader } from './parts';

const SHOWN = 4;

const BADGE: Partial<Record<Prospect['status'], { text: string; className: string }>> = {
  'Reply received': { text: 'Replied', className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  Connected: { text: 'Accepted', className: 'border-brand/30 bg-brand/10 text-brand-ink' },
  'Message sent': { text: 'No answer yet', className: 'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300' },
};

const button =
  'inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-heading font-bold transition disabled:cursor-not-allowed disabled:opacity-40';
const plain = `${button} border-line text-primary hover:bg-surface-raised`;
const primary = `${button} border-brand bg-brand text-white hover:brightness-110`;

/** LinkedIn leads to write to today, with the prepared message ready to copy. */
export default function MessageToday({
  queue,
  waiting,
  today,
  readOnly,
  onSent,
  onAccepted,
  onOpen,
}: {
  queue: Prospect[];
  /** People whose invitation hasn't been answered, for noting an acceptance seen on LinkedIn. */
  waiting: Prospect[];
  today: string;
  readOnly: boolean;
  onSent: (id: string) => Promise<void>;
  onAccepted: (id: string) => Promise<void>;
  onOpen: (id: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const run = async (id: string, fn: (id: string) => Promise<void>) => {
    setBusy(id);
    try {
      await fn(id);
    } finally {
      setBusy(null);
    }
  };

  const copy = async (p: Prospect) => {
    try {
      await navigator.clipboard.writeText(p.followUpMessage || '');
      setCopied(p.id);
      notify.success('Message copied');
    } catch {
      notify.error('Could not copy the message');
    }
  };

  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader
        icon={<MessageCircle size={18} className="text-brand-ink" />}
        title="Write to today"
        subtitle={queue.length ? `${queue.length} LinkedIn ${queue.length === 1 ? 'person' : 'people'}, most urgent first` : 'LinkedIn messages that are due'}
      />

      {queue.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <p className="text-sm font-heading font-bold text-primary">Nobody to write to right now</p>
          <p className="mt-1 max-w-sm text-[13px] text-secondary">
            When an invitation is accepted, the person shows here with their message ready to copy.
          </p>
        </div>
      ) : (
        <ul className="flex-1 space-y-3">
          {(showAll ? queue : queue.slice(0, SHOWN)).map((p) => {
            const badge = BADGE[p.status];
            const profile = linkedInHref(p.linkedinUrl);
            // The saved message is the first one after they accept; later ones depend on the conversation.
            const first = p.status === 'Connected';
            const ready = first && Boolean(p.followUpMessage);
            return (
              <li key={p.id} className="rounded-2xl border border-line bg-surface-raised p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <button type="button" onClick={() => onOpen(p.id)} className="block max-w-full truncate text-left text-sm font-heading font-bold text-primary hover:underline">
                      {p.contactName || p.company}
                    </button>
                    <p className="truncate text-[13px] text-secondary">
                      {[p.contactTitle, p.company, p.city].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                  {badge && (
                    <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[13px] font-heading font-bold ${badge.className}`}>{badge.text}</span>
                  )}
                </div>

                {ready ? (
                  <p className="mt-3 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-xl border border-line bg-surface px-3.5 py-3 text-[13px] leading-relaxed text-primary">
                    {p.followUpMessage}
                  </p>
                ) : (
                  <p className="mt-2 text-[13px] text-secondary">
                    {first
                      ? 'No message written yet.'
                      : p.status === 'Reply received'
                        ? 'They wrote back. Answer them on LinkedIn.'
                        : `Last message ${p.lastContact ? dueLabel(p.lastContact, today, true) : 'date not known'}. Time for a short follow-up.`}
                  </p>
                )}
                {first && p.gap && <p className="mt-2 text-[13px] text-secondary">Check that this is still true: {p.gap}</p>}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {ready && (
                    <button type="button" onClick={() => copy(p)} className={copied === p.id ? plain : primary}>
                      <Copy size={13} /> {copied === p.id ? 'Copied' : 'Copy message'}
                    </button>
                  )}
                  {first && !ready && (
                    <button type="button" onClick={() => onOpen(p.id)} disabled={readOnly} className={primary}>
                      <Pencil size={13} /> Write it
                    </button>
                  )}
                  {profile && (
                    <a href={profile} target="_blank" rel="noreferrer" className={plain}>
                      <ExternalLink size={13} /> LinkedIn
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => run(p.id, onSent)}
                    disabled={readOnly || busy !== null}
                    title={readOnly ? 'Read-only account' : 'Marks the message as sent and sets the next follow-up'}
                    className={first && copied !== p.id ? plain : primary}
                  >
                    {busy === p.id ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} I sent it
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {queue.length > SHOWN && (
        <button type="button" onClick={() => setShowAll((s) => !s)} className="mt-3 self-start text-xs font-heading font-bold text-brand-ink hover:underline">
          {showAll ? 'Show less' : `Show all ${queue.length}`}
        </button>
      )}

      {waiting.length > 0 && !readOnly && (
        <label className="mt-4 flex flex-col gap-2 border-t border-line pt-4 text-[13px] text-secondary sm:flex-row sm:items-center sm:justify-between">
          Someone accepted on LinkedIn?
          <select
            value=""
            disabled={busy !== null}
            onChange={(e) => e.target.value && run(e.target.value, onAccepted)}
            className="h-10 w-full rounded-xl border border-line bg-surface px-3 text-[13px] font-semibold text-primary sm:w-72"
          >
            <option value="">Choose who, {waiting.length} waiting</option>
            {waiting.map((p) => (
              <option key={p.id} value={p.id}>
                {[p.contactName, p.company].filter(Boolean).join(', ')}
              </option>
            ))}
          </select>
        </label>
      )}
    </Panel>
  );
}
