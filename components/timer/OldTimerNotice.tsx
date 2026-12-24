'use client';

import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { createTimeLog } from '@/app/actions/timesheetActions';
import { primaryButton, quietButton } from '@/components/ui/page';
import { TIME_SAVED_EVENT } from '@/components/timer/useTimerActions';
import { NO_PROJECT, hoursMinutes } from '@/lib/workTimer/time';

/**
 * Before the shared timer there were two, kept only in the browser. Time still sitting there when
 * the new one arrives is offered once, so nobody loses it. Can be removed a few weeks later.
 */
const CORNER = ['timeTracker_isActive', 'timeTracker_isIdlePaused', 'timeTracker_startTime', 'timeTracker_totalSeconds', 'timeTracker_project'];
const SHEET = 'injaazh_timesheet_active_timer';

interface OldTime {
  keys: string[];
  project: string;
  task: string;
  seconds: number;
}

function findOldTime(): OldTime[] {
  const found: OldTime[] = [];
  try {
    found.push({ keys: CORNER, project: localStorage.getItem('timeTracker_project') || NO_PROJECT, task: 'Work before the new timer', seconds: Number(localStorage.getItem('timeTracker_totalSeconds')) || 0 });
    const sheet = JSON.parse(localStorage.getItem(SHEET) || 'null');
    found.push({ keys: [SHEET], project: sheet?.project || NO_PROJECT, task: sheet?.task || 'Work before the new timer', seconds: Number(sheet?.elapsedSeconds) || 0 });
    found.filter((f) => f.seconds < 60).forEach((f) => f.keys.forEach((k) => localStorage.removeItem(k)));
  } catch {
    // Unreadable leftovers are not worth an error.
  }
  return found.filter((f) => f.seconds >= 60);
}

export default function OldTimerNotice() {
  const [items, setItems] = useState<OldTime[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => setItems(findOldTime()), []);
  const item = items[0];
  if (!item) return null;

  const done = () => {
    item.keys.forEach((k) => localStorage.removeItem(k));
    setItems((all) => all.slice(1));
  };
  const save = async () => {
    setBusy(true);
    const now = new Date();
    const res = await createTimeLog({
      project: item.project,
      task: item.task,
      date: format(now, 'yyyy-MM-dd'),
      startTime: format(new Date(now.getTime() - item.seconds * 1000), 'HH:mm'),
      endTime: format(now, 'HH:mm'),
      durationSeconds: item.seconds,
      billable: item.project !== NO_PROJECT,
    });
    setBusy(false);
    if (!res.success) return void toast.error(res.error || 'Could not save the time.');
    toast.success('Saved to Timesheets');
    window.dispatchEvent(new CustomEvent(TIME_SAVED_EVENT, { detail: [res.data] }));
    done();
  };

  return (
    <div role="status" className="fixed inset-x-3 bottom-40 z-[59] rounded-2xl border border-line bg-surface p-4 shadow-xl sm:left-auto sm:right-20 sm:w-[380px] lg:bottom-24 lg:right-24">
      <p className="text-sm font-bold leading-snug text-primary">{hoursMinutes(item.seconds)} from the old timer is not saved yet</p>
      <p className="mt-1 text-xs text-secondary">Project: {item.project}. It is saved on today, you can change it in Timesheets.</p>
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={busy} onClick={() => void save()} className={`${primaryButton} flex-1`}>Save it</button>
        <button type="button" disabled={busy} onClick={done} className={`${quietButton} flex-1`}>Not needed</button>
      </div>
    </div>
  );
}
