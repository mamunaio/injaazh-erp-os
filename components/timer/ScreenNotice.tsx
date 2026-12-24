'use client';

import React, { useEffect, useState } from 'react';
import { Camera, CameraOff, MonitorUp } from 'lucide-react';
import toast from 'react-hot-toast';
import { primaryButton } from '@/components/ui/page';
import { askIdlePermission, idlePermission, useWorkTimer } from '@/lib/workTimer/client';
import { askPopupPermission, canShareScreen, popupPermission, shareInWindow, useScreen } from '@/lib/workTimer/screen';
import { PICTURE_KEEP_DAYS, isPaused } from '@/lib/workTimer/time';

const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** What a team member reads before starting. Says everything the ERP records. */
export function ScreenshotRules({ possible }: { possible: boolean }) {
  if (!possible) {
    return (
      <p className="flex gap-2 rounded-xl bg-surface-raised p-3 text-xs text-secondary">
        <CameraOff className="mt-0.5 h-4 w-4 shrink-0" />
        <span>The timer cannot start on this device, because it needs screenshots. Use Chrome or Edge on a computer.</span>
      </p>
    );
  }
  return (
    <div className="flex gap-2 rounded-xl bg-surface-raised p-3 text-xs text-secondary">
      <Camera className="mt-0.5 h-4 w-4 shrink-0 text-brand-ink" />
      <div className="min-w-0">
        <p>
          <span className="font-semibold text-primary">When you start, share your &quot;Entire screen&quot;.</span>{' '}
          Screenshots of everything on it are taken when you start, when you stop, and every 4 to 6 minutes in between. Only you and the owner can see them.
          A small window does this, so keep it open. You can minimise it, and reload or close the ERP.
        </p>
        <details>
          <summary className="min-h-7 cursor-pointer pt-1 font-semibold text-brand-ink">What exactly is recorded?</summary>
          <p>
            Pausing counts as stopping and resuming as starting, so both take a screenshot. During a pause none are taken. No video, sound or typing is recorded. They are deleted after {PICTURE_KEEP_DAYS} days.
            You can delete one yourself, its minutes then go off your time and the owner sees that one was deleted.
          </p>
        </details>
      </div>
    </div>
  );
}

/** While the small window waits for the person. */
export function ChoosingHint() {
  return <p role="status" className="mt-2 text-xs font-semibold text-brand-ink">A small window opened. Choose your entire screen there.</p>;
}

/** While the timer runs: are screenshots taken, and when was the last one? */
export default function ScreenNotice() {
  const { timer } = useWorkTimer();
  const { sharing, failing, choosing } = useScreen();
  const [asking, setAsking] = useState(false);
  if (!timer?.pictures) return null;

  if (sharing === 'off' && canShareScreen()) {
    const share = async () => {
      setAsking(true);
      const problem = await shareInWindow();
      setAsking(false);
      if (problem) toast.error(problem);
    };
    return (
      <div role="status" className="rounded-xl bg-amber-500/10 p-3">
        <p className="text-xs font-bold text-primary">Your screen is not shared any more</p>
        <p className="mt-0.5 text-xs text-secondary">This happens when the small screenshot window is closed. The timer goes on without screenshots, and if you stop now, the owner sees that the last one is missing.</p>
        <button type="button" disabled={asking} onClick={() => void share()} className={`${primaryButton} mt-2.5`}>
          <MonitorUp className="h-4 w-4" /> Share entire screen
        </button>
        {choosing && <ChoosingHint />}
      </div>
    );
  }
  const last = timer.lastPictureAt ? `last one at ${clock(timer.lastPictureAt)}` : 'the first one comes soon';
  return (
    <>
    <p className={`flex items-center gap-2 text-xs ${failing ? 'text-amber-700 dark:text-amber-300' : 'text-secondary'}`}>
      <Camera className="h-4 w-4 shrink-0" />
      {isPaused(timer) ? 'Paused, no screenshots are taken' : failing ? `Screenshots cannot be saved right now, ${last}` : `Screenshots are on, ${last}`}
    </p>
    <PopupQuestion />
    <IdleQuestion />
    </>
  );
}

/** Without this the popup is only seen while the ERP is in front. */
function PopupQuestion() {
  const [permission, setPermission] = useState<string>('unsupported');
  const check = () => setPermission(popupPermission());
  useEffect(check, []);
  if (permission === 'denied') return <p className="text-xs text-secondary">Notifications are blocked for this site, so the screenshot popup only shows inside the ERP.</p>;
  if (permission !== 'default') return null;
  return (
    <button type="button" onClick={() => void askPopupPermission().then(check)} className="block min-h-8 text-left text-xs font-semibold text-brand-ink hover:underline">
      Show the screenshot popup over other apps too
    </button>
  );
}

/** The browser allows one question per press, and starting already asked for the screen. */
function IdleQuestion() {
  const [open, setOpen] = useState(false);
  const check = () => void idlePermission().then((p) => setOpen(p === 'prompt'));
  useEffect(check, []);
  if (!open) return null;
  return (
    <button type="button" onClick={() => void askIdlePermission().then(check)} className="min-h-8 text-left text-xs font-semibold text-brand-ink hover:underline">
      Ask me about time away from the computer
    </button>
  );
}
