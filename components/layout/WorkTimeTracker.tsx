'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Loader2, Pause, Play, Square, Timer, Trash2, X } from 'lucide-react';
import AwayQuestion from '@/components/timer/AwayQuestion';
import OldTimerNotice from '@/components/timer/OldTimerNotice';
import ScreenNotice from '@/components/timer/ScreenNotice';
import ScreenshotPopup from '@/components/timer/ScreenshotPopup';
import StartTimerForm from '@/components/timer/StartTimerForm';
import { useTimerActions } from '@/components/timer/useTimerActions';
import { useUser } from '@/components/layout/UserContext';
import { openQuestion, useTimerConnection, useTimerSeconds, useWorkTimer } from '@/lib/workTimer/client';
import { useScreenPictures } from '@/lib/workTimer/screen';
import { LONG_SESSION_MS, hoursMinutes, isPaused, stopwatch } from '@/lib/workTimer/time';

/** Sign-in and client-facing pages, where the timer has no business. */
function isPublicPage(p: string): boolean {
  const own = p.startsWith('/requirements/create') || p.startsWith('/seo/create') || p.includes('/edit') || p.includes('/manage');
  return (
    ['/', '/login', '/register', '/forgot-password', '/proposal'].includes(p) ||
    ['/reset-password', '/proposal/', '/requirement/'].some((x) => p.startsWith(x)) ||
    (['/requirements/', '/seo/'].some((x) => p.startsWith(x)) && !own)
  );
}

export default function WorkTimeTracker() {
  const pathname = usePathname() || '/';
  const { user } = useUser();
  if (!user || user.role === 'viewer' || isPublicPage(pathname)) return null;
  // The Timesheets page shows the same timer in full.
  return <TimerWidget hidden={pathname === '/timesheets'} />;
}

function TimerWidget({ hidden }: { hidden: boolean }) {
  useTimerConnection();
  const { missing } = useScreenPictures();
  const { timer, ready, busy } = useWorkTimer();
  const { stop, toggle, answer, discard } = useTimerActions();
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<string>();
  const question = openQuestion(timer);
  const paused = !!timer && isPaused(timer);

  // "Start timer" on a project card
  useEffect(() => {
    const start = (e: Event) => {
      setPreset((e as CustomEvent).detail?.projectName);
      setOpen(true);
    };
    window.addEventListener('start-project-timer', start);
    return () => window.removeEventListener('start-project-timer', start);
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);

  if (!ready) return null;
  // Shown on every page, also where the timer itself is in full.
  if (hidden) return <ScreenshotPopup />;

  const close = () => {
    setOpen(false);
    setPreset(undefined);
  };

  return (
    <div className="floating-widget print:hidden">
      <OldTimerNotice />
      {missing && !open && !question && (
        <div className="fixed inset-x-3 bottom-40 z-[58] rounded-2xl border border-line bg-surface p-2 shadow-xl sm:left-auto sm:right-20 sm:w-[380px] lg:bottom-24 lg:right-24">
          <ScreenNotice />
        </div>
      )}

      {!open && !question && <ScreenshotPopup />}

      {(open || question) && (
        <div
          className="fixed inset-x-3 bottom-40 z-[60] max-h-[70vh] overflow-y-auto lg:max-h-[80vh] rounded-2xl border border-line bg-surface p-4 shadow-xl sm:left-auto sm:right-20 sm:w-[380px] lg:bottom-24 lg:right-24"
        >
          {question ? (
            <AwayQuestion away={question} onAnswer={answer} />
          ) : (
            <>
              <div className="mb-3 flex items-center gap-2">
                <h2 className="mr-auto text-sm font-bold text-primary">{timer ? 'Working on' : 'What are you starting?'}</h2>
                <button type="button" onClick={close} aria-label="Close" className="-mr-2 grid h-10 w-10 place-items-center rounded-xl text-secondary hover:bg-surface-raised hover:text-primary">
                  <X className="h-4 w-4" />
                </button>
              </div>
              {timer ? (
                <div className="space-y-3">
                  <div>
                    <p className="text-sm font-bold leading-snug text-primary">{timer.task}</p>
                    <p className="text-xs text-secondary">{timer.project}{timer.billable ? '' : ', not billable'}</p>
                  </div>
                  <ScreenNotice />
                  {preset && preset !== timer.project && (
                    <p className="rounded-xl bg-surface-raised p-3 text-xs text-secondary">
                      To start on {preset}, stop this timer first. Its time is saved when you stop.
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => void stop().then(() => !preset && close())} disabled={busy} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50">
                      <Square className="h-3.5 w-3.5 fill-current" /> Stop and save
                    </button>
                    <button type="button" onClick={() => void discard()} disabled={busy} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-rose-700 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-300">
                      <Trash2 className="h-4 w-4" /> Discard
                    </button>
                  </div>
                </div>
              ) : (
                <StartTimerForm key={preset} project={preset} onStarted={close} />
              )}
            </>
          )}
        </div>
      )}

      <div className="fixed bottom-24 right-20 z-40 flex items-center rounded-2xl border border-line bg-surface p-1 shadow-lg lg:bottom-6 lg:right-24">
        {timer ? (
          <>
            <button
              type="button"
              onClick={() => (open ? close() : setOpen(true))}
              aria-expanded={open}
              aria-label="Timer details"
              className="flex min-h-10 min-w-0 items-center gap-2.5 rounded-xl px-2.5 text-left hover:bg-surface-raised"
            >
              <span className={`h-2 w-2 shrink-0 rounded-full ${paused || missing ? 'bg-amber-500' : 'bg-emerald-500'}`} />
              <span className="min-w-0">
                <span className="block max-w-[110px] truncate text-[13px] font-semibold leading-tight text-secondary sm:max-w-[170px]">{timer.task}</span>
                <Clock paused={paused} />
              </span>
            </button>
            <button type="button" onClick={() => void toggle(paused)} disabled={busy} aria-label={paused ? 'Resume timer' : 'Pause timer'} className="grid h-10 w-10 place-items-center rounded-xl text-primary hover:bg-surface-raised disabled:opacity-50">
              {paused ? <Play className="h-4 w-4 fill-current" /> : <Pause className="h-4 w-4 fill-current" />}
            </button>
            <button type="button" onClick={() => void stop()} disabled={busy} aria-label="Stop work timer" className="grid h-10 w-10 place-items-center rounded-xl text-rose-700 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-300">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Square className="h-4 w-4 fill-current" />}
            </button>
          </>
        ) : (
          <button type="button" onClick={() => (open ? close() : setOpen(true))} aria-expanded={open} aria-label="Start work timer" className="flex min-h-10 items-center gap-2 rounded-xl px-3 text-xs font-bold text-primary hover:bg-surface-raised">
            <Timer className="h-4 w-4 text-brand-ink" /> <span className="hidden sm:inline">Start timer</span>
          </button>
        )}
      </div>
    </div>
  );
}

function Clock({ paused }: { paused: boolean }) {
  const seconds = useTimerSeconds();
  const long = seconds * 1000 > LONG_SESSION_MS;
  return (
    <span className={`block text-xs font-bold leading-tight tabular-nums ${long || paused ? 'text-amber-700 dark:text-amber-300' : 'text-primary'}`} title={long ? `Running for ${hoursMinutes(seconds)}. Forgotten?` : undefined}>
      {stopwatch(seconds)}{paused && ' paused'}
    </span>
  );
}
