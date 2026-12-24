'use client';

import toast from 'react-hot-toast';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import { answerAway, discardTimer } from '@/lib/workTimer/client';
import { endWork, resumeWork } from '@/lib/workTimer/screen';
import { hoursMinutes } from '@/lib/workTimer/time';

/** Other parts of the app listen to this to show a new entry without a reload. */
export const TIME_SAVED_EVENT = 'work-time-saved';

export function useTimerActions() {
  const { confirm } = useConfirm();

  const stop = async () => {
    const res = await endWork('stop');
    if (!res.success) return void toast.error(res.error);
    const { result } = res;
    if (!result) return;
    if (result.status === 'saved') {
      const seconds = result.logs.reduce((n: number, l: any) => n + l.durationSeconds, 0);
      const noPicture = result.logs.some((l: any) => l.missingPicture);
      toast.success(`${hoursMinutes(seconds)} saved to Timesheets${noPicture ? ', without a last screenshot' : ''}`);
      window.dispatchEvent(new CustomEvent(TIME_SAVED_EVENT, { detail: result.logs }));
    } else if (result.status === 'too-short') {
      toast('Under a minute, so nothing was saved.');
    } else if (result.status === 'question') {
      toast('One question first, then stop.');
    }
  };

  const toggle = async (paused: boolean) => {
    const res = await (paused ? resumeWork() : endWork('pause'));
    if (!res.success) toast.error(res.error);
  };

  const answer = async (from: number, keep: boolean, thenStop = false) => {
    const res = await answerAway(from, keep);
    if (!res.success) return void toast.error(res.error);
    if (thenStop) await stop();
  };

  const discard = async () => {
    const sure = await confirm({
      title: 'Discard this session?',
      message: 'The time of this session will not be saved. This cannot be undone.',
      confirmText: 'Discard',
      cancelText: 'Keep it',
      variant: 'danger',
    });
    if (!sure) return;
    const res = await discardTimer();
    if (!res.success) toast.error(res.error);
  };

  return { stop, toggle, answer, discard };
}
