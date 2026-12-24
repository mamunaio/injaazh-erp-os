'use client';

import toast from 'react-hot-toast';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import type { SavedPicture } from '@/lib/workTimer/pictures';
import { deletePicture } from '@/lib/workTimer/screen';
import { hoursMinutes } from '@/lib/workTimer/time';

/** Asks first, then deletes. True when it is gone. */
export function useDeletePicture() {
  const { confirm } = useConfirm();
  return async (p: Pick<SavedPicture, 'id' | 'seconds' | 'kind'>): Promise<boolean> => {
    const sure = await confirm({
      title: 'Delete this screenshot?',
      message: `${p.kind === 'start' ? 'The time from here until the next screenshot' : `The ${hoursMinutes(p.seconds)} before it`} will not be saved either. This cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Keep it',
      variant: 'danger',
    });
    if (!sure) return false;
    const res = await deletePicture(p.id);
    if ('error' in res) {
      toast.error(res.error);
      return false;
    }
    toast.success(`Screenshot deleted, ${hoursMinutes(res.removedSeconds)} taken off`);
    return true;
  };
}
