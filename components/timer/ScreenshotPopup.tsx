'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { closeTaken, useScreen } from '@/lib/workTimer/screen';
import { hoursMinutes } from '@/lib/workTimer/time';
import { useDeletePicture } from './useDeletePicture';

const SHOWN_SECONDS = 12;

/** A small note in the corner each time a screenshot was taken. It only counts down while it can be seen. */
export default function ScreenshotPopup({ small }: { small?: boolean }) {
  const { taken } = useScreen();
  const remove = useDeletePicture();
  const [asking, setAsking] = useState(false);
  const hover = useRef(false);
  const id = taken?.id;

  useEffect(() => {
    if (!id || asking) return;
    hover.current = false;
    let left = SHOWN_SECONDS;
    const tick = setInterval(() => {
      if (document.visibilityState === 'visible' && !hover.current && --left <= 0) closeTaken();
    }, 1000);
    return () => clearInterval(tick);
  }, [id, asking]);

  if (!taken) return null;
  const time = new Date(taken.takenAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return (
    <div
      role="status"
      aria-label="Screenshot taken"
      onMouseEnter={() => (hover.current = true)}
      onMouseLeave={() => (hover.current = false)}
      className={`fixed z-[57] w-[300px] max-w-[calc(100vw-24px)] rounded-2xl border border-line bg-surface p-2.5 shadow-xl animate-in fade-in-0 slide-in-from-bottom-2 print:hidden ${small ? 'bottom-3 right-3' : 'bottom-40 right-3 sm:right-20 lg:bottom-24 lg:right-24'}`}
    >
      <div className="flex gap-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element -- private picture, must not go through the image cache */}
        <img src={`/api/work-timer/pictures/${taken.id}?size=thumb`} alt="" className="h-[54px] w-24 shrink-0 rounded-lg border border-line bg-surface-raised object-cover object-top" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold leading-snug text-primary">{taken.kind === 'start' ? 'Screenshot taken, work begins' : taken.kind === 'stop' ? 'Screenshot taken, work ends' : 'Screenshot taken'}</p>
          <p className="truncate text-[13px] leading-snug text-secondary">{time}, {taken.task}</p>
        </div>
        <button type="button" aria-label="Close the screenshot popup" onClick={closeTaken} className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-xl text-secondary hover:bg-surface-raised hover:text-primary">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <p className="min-w-0 flex-1 text-[13px] leading-snug text-secondary">{taken.kind === 'start' ? 'Delete it and the time until the next one is not saved.' : `Delete it and ${hoursMinutes(taken.seconds)} are not saved.`}</p>
        <button
          type="button"
          disabled={asking}
          onClick={() => {
            setAsking(true);
            void remove(taken).finally(() => setAsking(false));
          }}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-300"
        >
          <Trash2 className="h-4 w-4" /> Delete
        </button>
      </div>
    </div>
  );
}
