'use client';

import React from 'react';
import { UserPlus } from 'lucide-react';
import type { DailyLog } from '@/types/leadGen';
import type { LinkedInFunnel } from '@/lib/leadGen/steps';
import { Panel, PanelHeader } from './parts';

const share = (part: number, whole: number) => (whole > 0 ? (part / whole) * 100 : 0);
const rate = (part: number, whole: number, of: string) =>
  whole > 0 ? `${share(part, whole).toFixed(share(part, whole) < 10 && part > 0 ? 1 : 0)}% of ${of}` : `Nobody ${of} yet`;

/** The people invited in the period, and how far each has come. */
export default function LinkedInPanel({
  funnel: f,
  today,
  periodLabel,
  onOpenProspects,
}: {
  funnel: LinkedInFunnel;
  /** What was counted today, whatever period is selected. */
  today: DailyLog | undefined;
  periodLabel: string;
  onOpenProspects: () => void;
}) {
  const steps = [
    { label: 'Invited', value: f.invited, note: `${f.waiting} waiting for an answer` },
    { label: 'Accepted', value: f.accepted, note: rate(f.accepted, f.invited, 'invited') },
    { label: 'Messaged', value: f.messaged, note: rate(f.messaged, f.accepted, 'accepted') },
    { label: 'Replied', value: f.replied, note: rate(f.replied, f.accepted, 'accepted') },
    { label: 'Call booked', value: f.called, note: rate(f.called, f.replied, 'replied') },
  ];
  const todayText = today
    ? [
        today.invites && `${today.invites} invited`,
        today.accepted && `${today.accepted} accepted`,
        today.messages && `${today.messages} messaged`,
        today.replies && `${today.replies} replied`,
        today.callsBooked && `${today.callsBooked} call${today.callsBooked === 1 ? '' : 's'} booked`,
      ].filter(Boolean).join(', ')
    : '';

  return (
    <Panel>
      <PanelHeader
        icon={<UserPlus size={18} className="text-brand-ink" />}
        title="LinkedIn outreach"
        subtitle={`People invited in this period (${periodLabel.toLowerCase()}) and how far they have come`}
        action={
          <button type="button" onClick={onOpenProspects} className="text-[13px] font-heading font-bold text-brand-ink hover:underline">
            Prospects →
          </button>
        }
      />

      {f.invited === 0 ? (
        <p className="py-6 text-center text-sm text-secondary">No LinkedIn invitations with a date in this period.</p>
      ) : (
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {steps.map((s, i) => (
            <li key={s.label} className={`rounded-2xl border border-line bg-surface-raised p-3.5 ${i === 0 ? 'col-span-2 sm:col-span-1' : ''}`}>
              <p className="text-[13px] font-heading font-bold text-secondary">{s.label}</p>
              <p className="mt-1 text-2xl font-extrabold leading-none tabular-nums text-primary">{s.value.toLocaleString()}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-elevated" aria-hidden="true">
                <div className="h-full rounded-full bg-brand" style={{ width: `${share(s.value, f.invited)}%` }} />
              </div>
              <p className="mt-2 text-[13px] text-secondary">{s.note}</p>
            </li>
          ))}
        </ol>
      )}

      <p className="mt-4 border-t border-line pt-3 text-[13px] text-secondary">
        Today: <span className="font-bold text-primary">{todayText || 'nothing counted yet'}</span>
        {f.positive > 0 && <> · {f.positive} of the replies positive</>}
        {f.waiting > 0 && <> · The acceptance rate can still rise while invitations are waiting</>}
        {f.undated > 0 && (
          <> · {f.undated} invited without a date {f.undated === 1 ? 'shows' : 'show'} only under All time</>
        )}
      </p>
    </Panel>
  );
}
