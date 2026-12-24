'use client';

import React from 'react';
import { Loader2, Pause, Play, Square, Trash2 } from 'lucide-react';
import { Panel, fieldClass, primaryButton, quietButton } from '@/components/ui/page';
import { openQuestion, renameTask, useTimerSeconds, useWorkTimer } from '@/lib/workTimer/client';
import { LONG_SESSION_MS, hoursMinutes, isPaused, stopwatch } from '@/lib/workTimer/time';
import AwayQuestion from './AwayQuestion';
import ScreenNotice from './ScreenNotice';
import StartTimerForm from './StartTimerForm';
import { useTimerActions } from './useTimerActions';

/** The timer on the Timesheets page. The same one as in the corner of every other page. */
export default function TimerCard({ action }: { action?: React.ReactNode }) {
  const { timer, ready, busy } = useWorkTimer();
  const { stop, toggle, answer, discard } = useTimerActions();
  const seconds = useTimerSeconds();
  const question = openQuestion(timer);

  if (!ready) {
    return <Panel title="Timer" action={action}><p className="flex min-h-11 items-center gap-2 text-xs text-secondary"><Loader2 className="h-4 w-4 animate-spin" /> Loading the timer</p></Panel>;
  }
  if (!timer) return <Panel title="Timer" action={action}><StartTimerForm wide /></Panel>;

  const paused = isPaused(timer);
  const long = seconds * 1000 > LONG_SESSION_MS;
  return (
    <Panel
      title={<span className="inline-flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${paused ? 'bg-amber-500' : 'bg-emerald-500'}`} />{paused ? 'Timer paused' : 'Timer running'}</span>}
      action={action}
    >
      {question && <div className="mb-4 max-w-xl rounded-xl bg-surface-raised p-4"><AwayQuestion away={question} onAnswer={answer} /></div>}
      <div className="grid gap-4 md:grid-cols-[auto_minmax(0,1fr)_auto] md:items-center">
        <div>
          <p className="text-2xl font-extrabold leading-tight tabular-nums text-primary" aria-label="Time in this session">{stopwatch(seconds)}</p>
          <p className="text-xs text-secondary tabular-nums">
            {timer.billable ? `$${((seconds / 3600) * timer.hourlyRate).toFixed(2)} at $${timer.hourlyRate}/hr` : 'Not billable'}
          </p>
        </div>
        <div className="min-w-0">
          <p className="mb-1 truncate text-xs font-semibold text-secondary">{timer.project}</p>
          <input
            key={`${timer.sessionId}:${timer.task}`}
            defaultValue={timer.task}
            maxLength={300}
            aria-label="Task"
            onBlur={(e) => {
              const next = e.target.value.trim();
              if (next && next !== timer.task) void renameTask(next);
              else e.target.value = timer.task;
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            className={fieldClass}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={busy} onClick={() => void toggle(paused)} className={quietButton}>
            {paused ? <Play className="h-4 w-4 fill-current" /> : <Pause className="h-4 w-4 fill-current" />} {paused ? 'Resume' : 'Pause'}
          </button>
          <button type="button" disabled={busy} onClick={() => void stop()} className={primaryButton}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-3.5 w-3.5 fill-current" />} Stop and save
          </button>
          <button type="button" disabled={busy} onClick={() => void discard()} aria-label="Discard this session" title="Discard this session" className="grid h-11 w-11 place-items-center rounded-xl text-secondary hover:bg-rose-500/10 hover:text-rose-700 disabled:opacity-50 dark:hover:text-rose-300">
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      {timer.pictures && <div className="mt-4 max-w-xl space-y-1"><ScreenNotice /></div>}
      {long && <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">This has been running for {hoursMinutes(seconds)}. If you forgot it, stop now and correct the length in the list below.</p>}
    </Panel>
  );
}
