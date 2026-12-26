'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

const STOPS = 'a[href], input:not([type="hidden"]):not([tabindex="-1"]), textarea, button:not([disabled])';

/** The window of the report steps: Escape closes it, Tab stays inside, focus goes back where it was. */
export default function ReportDialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const titleId = useId();
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    boxRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      const box = boxRef.current;
      // A calendar opened from this window is drawn outside it and closes itself first.
      if (!box || !box.contains(document.activeElement)) return;
      if (e.key === 'Escape') closeRef.current();
      if (e.key !== 'Tab') return;
      const stops = Array.from(box.querySelectorAll<HTMLElement>(STOPS)).filter((el) => el.offsetParent);
      const [first, last] = [stops[0], stops[stops.length - 1]];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      before?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
      <div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-surface p-5 text-primary outline-none sm:rounded-2xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <h3 id={titleId} className="text-base font-extrabold text-primary">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="icon-btn -mr-2 -mt-1"><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}
