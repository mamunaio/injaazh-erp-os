'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, MonitorUp } from 'lucide-react';
import ScreenshotPopup from '@/components/timer/ScreenshotPopup';
import { primaryButton } from '@/components/ui/page';
import { useTimerConnection, useTimerSeconds, useWorkTimer } from '@/lib/workTimer/client';
import { NOT_SHARED, askPopupPermission, canShareScreen, shareScreen, stopSharing, useScreen, useScreenPictures } from '@/lib/workTimer/screen';
import { isPaused, stopwatch } from '@/lib/workTimer/time';

/** How long the screen stays shared here without a timer, for example when the ERP was closed before it started. */
const WITHOUT_TIMER_MS = 10_000;

const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/**
 * Holds the shared screen and takes the screenshots, whatever happens to the ERP tabs. It opens with
 * the start of the timer and closes with its end.
 */
export default function ScreenWindow() {
  useTimerConnection();
  useScreenPictures();
  const { timer, ready, busy, signedOut } = useWorkTimer();
  const { sharing, failing } = useScreen();
  const seconds = useTimerSeconds();
  const [problem, setProblem] = useState('');
  const [asking, setAsking] = useState(false);
  const here = sharing === 'here';

  const share = async (pressed: boolean) => {
    setAsking(true);
    const answer = await shareScreen();
    setAsking(false);
    // Without a press the browser may refuse to ask at all.
    if (answer) return setProblem(pressed || answer !== NOT_SHARED ? answer : '');
    setProblem('');
    void askPopupPermission();
    // Back to the ERP, this window is not needed in front.
    window.opener?.focus();
  };

  // Browsers that want a press here first refuse this, then the button is there.
  const tried = useRef(false);
  useEffect(() => {
    if (tried.current || !canShareScreen()) return;
    tried.current = true;
    void share(false);
  }, []);

  // Only for one session: the next start opens it again.
  const session = useRef<string | null>(null);
  const shared = useRef(false);
  useEffect(() => {
    if (!ready && !signedOut) return;
    const end = () => {
      stopSharing();
      // The answer to the ERP tab goes out first.
      setTimeout(() => window.close(), 300);
    };
    if (signedOut || (session.current && timer?.sessionId !== session.current)) return end();
    if (timer) session.current = timer.sessionId;
    if (here) shared.current = true;
    // The start failed.
    else if (shared.current && !timer && !busy) return end();
    if (!here || timer || busy) return;
    const late = setTimeout(end, WITHOUT_TIMER_MS);
    return () => clearTimeout(late);
  }, [ready, signedOut, timer, here, busy]);

  const guarded = here && !!timer;
  useEffect(() => {
    if (!guarded) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [guarded]);

  const paused = !!timer && isPaused(timer);
  return (
    <div className="flex min-h-screen flex-col justify-center gap-4 p-6">
      {here ? (
        <>
          <div>
            <h1 className="flex items-center gap-2 text-sm font-bold text-primary">
              <span className={`h-2 w-2 shrink-0 rounded-full ${paused || failing ? 'bg-amber-500' : 'bg-emerald-500'}`} />
              {!timer ? 'Starting the timer' : paused ? 'Paused, no screenshots are taken' : failing ? 'Screenshots cannot be saved right now' : 'Screenshots are on'}
            </h1>
            {timer && (
              <>
                <p className="mt-3 text-2xl font-extrabold leading-tight tabular-nums text-primary">{stopwatch(seconds)}</p>
                <p className="truncate text-xs text-secondary">{timer.task}, {timer.project}</p>
                {timer.lastPictureAt && <p className="mt-2 flex items-center gap-2 text-xs text-secondary"><Camera className="h-4 w-4 shrink-0" /> Last one at {clock(timer.lastPictureAt)}</p>}
              </>
            )}
          </div>
          <p className="rounded-xl bg-surface-raised p-3 text-xs text-secondary">
            <span className="font-semibold text-primary">Keep this window open. You can minimise it.</span> It closes by itself when you stop the timer in the ERP.
          </p>
        </>
      ) : (
        <>
          <div>
            <h1 className="text-sm font-bold text-primary">Share your entire screen</h1>
            <p className="mt-1 text-xs text-secondary">
              This small window takes the screenshots while your timer runs, so you can reload or close the ERP. Choose &quot;Entire screen&quot; in the browser&apos;s question.
            </p>
          </div>
          {problem && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">{problem}</p>}
          <button type="button" disabled={asking} onClick={() => void share(true)} className={primaryButton}>
            <MonitorUp className="h-4 w-4" /> Share entire screen
          </button>
        </>
      )}
      <ScreenshotPopup small />
    </div>
  );
}
