'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Download, ImageOff, Loader2, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import { EmptyNote, Panel, quietButton } from '@/components/ui/page';
import { useScrollLock } from '@/lib/useScrollLock';
import { loadTimer, useWorkTimer } from '@/lib/workTimer/client';
import type { PictureInfo } from '@/lib/workTimer/pictures';
import { PICTURE_KEEP_DAYS, addDays, dayKey, hoursMinutes } from '@/lib/workTimer/time';

const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const src = (id: string, size?: 'thumb') => `/api/work-timer/pictures/${id}${size ? '?size=thumb' : ''}`;

/** The screenshots of one person on one day. `person` empty: your own, which you can also delete. */
export function DayScreenshots({ day, person, version, onDeleted }: { day: string; person?: string; version?: unknown; onDeleted?: () => void }) {
  const { confirm } = useConfirm();
  const [items, setItems] = useState<PictureInfo[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const q = new URLSearchParams({ day, ...(person ? { user: person } : {}) });
      const res = await (await fetch(`/api/work-timer/pictures?${q}`, { cache: 'no-store', signal })).json();
      if (!res.success) return setError(res.error);
      setItems(res.pictures);
      setError('');
    } catch {
      if (!signal?.aborted) setError('No connection, please try again.');
    }
  }, [day, person]);

  useEffect(() => {
    const stop = new AbortController();
    void load(stop.signal);
    return () => stop.abort();
  }, [load, version]);

  const remove = async (p: PictureInfo) => {
    const sure = await confirm({
      title: 'Delete this screenshot?',
      message: `The ${hoursMinutes(p.seconds)} before it go off your time too. This cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Keep it',
      variant: 'danger',
    });
    if (!sure) return;
    try {
      const res = await (await fetch(src(p.id), { method: 'DELETE' })).json();
      if (!res.success) return void toast.error(res.error);
      toast.success(`Screenshot deleted, ${hoursMinutes(res.removedSeconds)} taken off`);
    } catch {
      return void toast.error('No connection, please try again.');
    }
    setOpen(null);
    void load();
    void loadTimer();
    onDeleted?.();
  };

  if (error) return <EmptyNote>{error}</EmptyNote>;
  if (!items) return <p className="flex items-center gap-2 py-3 text-xs text-secondary"><Loader2 className="h-4 w-4 animate-spin" /> Loading the screenshots</p>;
  if (!items.length) return <EmptyNote>No screenshots on this day.</EmptyNote>;

  const visible = items.filter((p) => !p.deleted);
  const at = visible.findIndex((p) => p.id === open);
  return (
    <>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
        {items.map((p) => (
          <li key={p.id} className="min-w-0">
            {p.deleted ? (
              <div className="grid aspect-video place-items-center rounded-xl border border-dashed border-line text-secondary"><span className="flex items-center gap-1.5 text-[13px]"><ImageOff className="h-4 w-4" /> Deleted</span></div>
            ) : (
              <button type="button" onClick={() => setOpen(p.id)} aria-label={`Screenshot at ${clock(p.takenAt)}`} className="block aspect-video w-full overflow-hidden rounded-xl border border-line bg-surface-raised transition-colors hover:border-brand-ink">
                {/* eslint-disable-next-line @next/next/no-img-element -- private picture, must not go through the image cache */}
                <img src={src(p.id, 'thumb')} alt="" loading="lazy" className="h-full w-full object-cover object-top" />
              </button>
            )}
            <p className="mt-1 truncate text-[13px] leading-snug text-secondary"><span className="font-semibold tabular-nums text-primary">{clock(p.takenAt)}</span> {p.task}</p>
          </li>
        ))}
      </ul>
      {at >= 0 && (
        <Viewer
          item={visible[at]}
          position={`${at + 1} of ${visible.length}`}
          onClose={() => setOpen(null)}
          onBefore={at > 0 ? () => setOpen(visible[at - 1].id) : undefined}
          onNext={at < visible.length - 1 ? () => setOpen(visible[at + 1].id) : undefined}
          onDelete={person ? undefined : () => void remove(visible[at])}
        />
      )}
    </>
  );
}

function Viewer({ item: p, position, onClose, onBefore, onNext, onDelete }: { item: PictureInfo; position: string; onClose: () => void; onBefore?: () => void; onNext?: () => void; onDelete?: () => void }) {
  useScrollLock(true);
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('[role="alertdialog"]')) return;
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onBefore?.();
      if (e.key === 'ArrowRight') onNext?.();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose, onBefore, onNext]);

  const round = 'grid h-11 w-11 shrink-0 place-items-center rounded-xl text-primary hover:bg-surface-raised disabled:opacity-30';
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Screenshot at ${clock(p.takenAt)}`} className="fixed inset-0 z-[90] flex flex-col bg-black/70 p-2 sm:p-6" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mx-auto flex max-h-full w-full max-w-[1400px] flex-col overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
          <div className="min-w-0 flex-1 basis-[180px]">
            <p className="text-sm font-bold tabular-nums text-primary">{clock(p.takenAt)} <span className="text-xs font-normal text-secondary">{position}</span></p>
            <p className="truncate text-xs text-secondary">{p.task}, {p.project}</p>
          </div>
          <button type="button" aria-label="Screenshot before" disabled={!onBefore} onClick={onBefore} className={round}><ChevronLeft className="h-5 w-5" /></button>
          <button type="button" aria-label="Next screenshot" disabled={!onNext} onClick={onNext} className={round}><ChevronRight className="h-5 w-5" /></button>
          <a href={`${src(p.id)}?download=1`} download className={quietButton}><Download className="h-4 w-4" /> Download</a>
          {onDelete && <button type="button" onClick={onDelete} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-rose-700 hover:bg-rose-500/10 dark:text-rose-300"><Trash2 className="h-4 w-4" /> Delete</button>}
          <button type="button" aria-label="Close" onClick={onClose} className={round}><X className="h-5 w-5" /></button>
        </div>
        <div className="relative grid min-h-[200px] flex-1 place-items-center overflow-auto bg-surface-raised">
          {loaded !== p.id && <Loader2 className="absolute h-6 w-6 animate-spin text-secondary" />}
          {/* eslint-disable-next-line @next/next/no-img-element -- private picture, must not go through the image cache */}
          <img key={p.id} src={src(p.id)} alt={`Screen at ${clock(p.takenAt)}`} onLoad={() => setLoaded(p.id)} onError={() => { setLoaded(p.id); toast.error('This screenshot could not be loaded.'); }} className="max-h-[80vh] max-w-full object-contain" />
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Your own screenshots, on the Timesheets page. */
export default function MyScreenshots({ onDeleted }: { onDeleted?: () => void }) {
  const { timer } = useWorkTimer();
  const today = dayKey(Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [day, setDay] = useState(today);
  const label = day === today ? 'Today' : new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return (
    <Panel
      title="Your screenshots"
      action={
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Day before" disabled={day <= addDays(today, -PICTURE_KEEP_DAYS)} onClick={() => setDay(addDays(day, -1))} className="grid h-10 w-10 place-items-center rounded-xl text-secondary hover:bg-surface-raised disabled:opacity-30"><ChevronLeft className="h-4 w-4" /></button>
          <span className="min-w-[90px] text-center text-xs font-bold tabular-nums text-primary">{label}</span>
          <button type="button" aria-label="Day after" disabled={day >= today} onClick={() => setDay(addDays(day, 1))} className="grid h-10 w-10 place-items-center rounded-xl text-secondary hover:bg-surface-raised disabled:opacity-30"><ChevronRight className="h-4 w-4" /></button>
        </div>
      }
    >
      <DayScreenshots key={day} day={day} version={timer?.lastPictureAt} onDeleted={onDeleted} />
      <p className="mt-3 text-xs text-secondary">Only you and the owner can see these. They are deleted after {PICTURE_KEEP_DAYS} days.</p>
    </Panel>
  );
}
