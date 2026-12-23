'use client';

import React, { useState } from 'react';
import { CalendarPlus, Loader2 } from 'lucide-react';
import type { Prospect } from '@/types/leadGen';
import { prospectTitle } from '@/lib/leadGen/channels';
import { dueLabel } from '@/lib/leadGen/focusQueue';
import { suggestedFollowUp } from '@/lib/leadGen/steps';
import { Panel, PanelHeader } from './parts';

const SHOWN = 6;

/** Open prospects without a follow-up date, each with a date that one press sets. */
export default function NoDatePanel({
  prospects,
  today,
  readOnly,
  onSchedule,
  onOpen,
}: {
  prospects: Prospect[];
  today: string;
  readOnly: boolean;
  onSchedule: (dates: { id: string; nextFollowUp: string }[]) => Promise<void>;
  onOpen: (id: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const rows = prospects.map((p) => ({ p, date: suggestedFollowUp(p, today) }));

  const set = async (key: string, list: typeof rows) => {
    setBusy(key);
    try {
      await onSchedule(list.map(({ p, date }) => ({ id: p.id, nextFollowUp: date })));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader
        icon={<CalendarPlus size={18} className="text-amber-700 dark:text-amber-300" />}
        title="No follow-up date"
        subtitle={`${rows.length} ${rows.length === 1 ? 'person' : 'people'} the Action Center can’t remind you about`}
      />
      <button
        type="button"
        onClick={() => set('all', rows)}
        disabled={readOnly || busy !== null}
        title={readOnly ? 'Read-only account' : undefined}
        className="mb-3 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-[13px] font-heading font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {busy === 'all' ? <Loader2 size={14} className="animate-spin" /> : <CalendarPlus size={14} />}
        {rows.length === 1 ? 'Set the date' : `Set all ${rows.length} dates`}
      </button>
      <ul className={`divide-y divide-line ${showAll ? 'max-h-96 overflow-y-auto' : ''}`}>
        {(showAll ? rows : rows.slice(0, SHOWN)).map((row) => (
          <li key={row.p.id} className="flex items-center justify-between gap-3 py-2">
            <button type="button" onClick={() => onOpen(row.p.id)} className="min-w-0 text-left">
              <span className="block truncate text-[13px] font-heading font-bold text-primary hover:underline">{prospectTitle(row.p)}</span>
              <span className="block truncate text-[13px] text-secondary">{row.p.status}</span>
            </button>
            <button
              type="button"
              onClick={() => set(row.p.id, [row])}
              disabled={readOnly || busy !== null}
              aria-label={`Set follow-up for ${prospectTitle(row.p)} to ${row.date}`}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl border border-line px-3 text-[13px] font-heading font-bold tabular-nums text-primary transition hover:bg-surface-raised disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy === row.p.id && <Loader2 size={12} className="animate-spin" />}
              {dueLabel(row.date, today)}
            </button>
          </li>
        ))}
      </ul>
      {rows.length > SHOWN && (
        <button type="button" onClick={() => setShowAll((s) => !s)} className="mt-2 self-start text-xs font-heading font-bold text-brand-ink hover:underline">
          {showAll ? 'Show less' : `Show all ${rows.length}`}
        </button>
      )}
      <p className="mt-auto pt-3 text-[13px] text-secondary">Dates are 5 days after the last LinkedIn step, 3 after an email.</p>
    </Panel>
  );
}
