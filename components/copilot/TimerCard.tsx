'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Pause, Play, Square } from 'lucide-react';
import toast from 'react-hot-toast';
import { ChoosingHint } from '@/components/timer/ScreenNotice';
import { useTimerActions } from '@/components/timer/useTimerActions';
import type { TimerBlock } from '@/lib/copilot/types';
import { loadChoices, useTimerSeconds, useWorkTimer } from '@/lib/workTimer/client';
import { canShareScreen, startWork, useScreen } from '@/lib/workTimer/screen';
import { NO_PROJECT, isPaused } from '@/lib/workTimer/time';
import type { Words } from './words';

const clock = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map((n) => String(n).padStart(2, '0')).join(':');

/** Drives the ERP's own timer with its own rules, screenshots included. It always shows how the timer stands now. */
export default function TimerCard({ block, t }: { block: TimerBlock; t: Words }) {
  const { timer, busy } = useWorkTimer();
  const seconds = useTimerSeconds();
  const { choosing } = useScreen();
  const { stop, toggle } = useTimerActions();
  /** null: not known yet. The server refuses a start without the screenshot it wants. */
  const [pictures, setPictures] = useState<boolean | null>(null);
  const start = block.op === 'start';

  useEffect(() => {
    if (start) void loadChoices().then((c) => setPictures(!!c?.pictures));
  }, [start]);

  const begin = async () => {
    const res = await startWork({ project: block.project || NO_PROJECT, projectId: block.projectId, task: block.task || '', billable: !!block.billable }, !!pictures);
    if (!res.success) toast.error(res.error);
  };

  const mine = !!timer && (!start || (timer.task === block.task && timer.project === block.project));
  const paused = !!timer && isPaused(timer);
  const button = 'inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition disabled:opacity-50';
  const main = `${button} bg-brand text-white hover:brightness-110`;
  const quiet = `${button} border border-line text-primary hover:border-brand-ink`;

  return (
    <section className="rounded-2xl border border-line bg-surface p-3.5">
      <div className="flex items-start gap-3">
        <div className="mr-auto min-w-0 leading-snug">
          <h3 className="text-[13px] font-semibold text-secondary">{t('timer')}{mine && ` · ${t(paused ? 'paused' : 'running')}`}</h3>
          <p className="break-words text-xs font-bold text-primary">{mine ? timer!.task : block.task}</p>
          <p className="text-[13px] text-secondary">{mine ? timer!.project : block.project}</p>
        </div>
        {mine && <span className="text-base font-extrabold tabular-nums text-primary">{clock(seconds)}</span>}
      </div>
      {mine ? (
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={busy} onClick={() => void toggle(paused)} className={block.op === 'stop' ? quiet : main}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : paused ? <Play className="h-4 w-4 fill-current" /> : <Pause className="h-4 w-4 fill-current" />} {t(paused ? 'resume' : 'pause')}
          </button>
          <button type="button" disabled={busy} onClick={() => void stop()} className={block.op === 'stop' ? main : quiet}><Square className="h-3.5 w-3.5 fill-current" /> {t('stopTimer')}</button>
        </div>
      ) : start ? (
        <div className="mt-3">
          <button type="button" disabled={busy || !!timer || pictures === null || (pictures && !canShareScreen())} onClick={() => void begin()} className={`${main} w-full`}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />} {t('start')}
          </button>
          {(timer || pictures) && <p className="mt-2 text-[13px] leading-snug text-secondary">{t(timer ? 'otherTimer' : canShareScreen() ? 'needsScreen' : 'noScreen')}</p>}
        </div>
      ) : (
        <p className="mt-2 text-[13px] text-secondary">{t('noTimer')}</p>
      )}
      {choosing && <div className="mt-2"><ChoosingHint /></div>}
    </section>
  );
}
