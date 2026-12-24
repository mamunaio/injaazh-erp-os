'use client';

import React from 'react';
import { Coffee } from 'lucide-react';
import { primaryButton, quietButton } from '@/components/ui/page';
import { useWorkTimer } from '@/lib/workTimer/client';
import { hoursMinutes, type Away } from '@/lib/workTimer/time';

const at = (ms: number) => {
  const d = new Date(ms);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`;
};

/** Time without anyone at the computer is never counted or dropped silently. The person decides. */
export default function AwayQuestion({ away, onAnswer }: { away: Away; onAnswer: (from: number, keep: boolean, thenStop?: boolean) => void }) {
  const { busy } = useWorkTimer();
  const length = hoursMinutes((away.to - away.from) / 1000);
  return (
    <div role="alertdialog" aria-label="Time away" className="space-y-3">
      <div className="flex gap-3">
        <Coffee className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
        <div>
          <p className="text-sm font-bold leading-snug text-primary">Were you working from {at(away.from)} to {at(away.to)}?</p>
          <p className="mt-1 text-xs text-secondary">
            {away.kind === 'idle'
              ? `The computer was not touched for ${length}.`
              : `For ${length} the ERP was closed, or the computer was asleep or offline.`}{' '}
            If you count it, the owner sees that it was time away.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} className={`${primaryButton} flex-1 whitespace-nowrap`} onClick={() => onAnswer(away.from, true)}>Yes, count it</button>
        <button type="button" disabled={busy} className={`${quietButton} flex-1 whitespace-nowrap`} onClick={() => onAnswer(away.from, false)}>No, take it out</button>
      </div>
      <button type="button" disabled={busy} className="min-h-8 text-xs font-semibold text-brand-ink hover:underline disabled:opacity-50" onClick={() => onAnswer(away.from, false, true)}>
        Take it out and stop the timer
      </button>
    </div>
  );
}
