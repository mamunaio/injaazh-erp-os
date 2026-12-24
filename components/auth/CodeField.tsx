'use client';

import React, { useState } from 'react';

const LENGTH = 6;

/**
 * The 6-digit code. One real field, drawn as six boxes, so typing, pasting, screen readers and the
 * phone's own code suggestion all work as in any other field.
 */
export default function CodeField({ value, onChange, invalid }: { value: string; onChange: (code: string) => void; invalid?: boolean }) {
  const [focused, setFocused] = useState(false);
  const next = Math.min(value.length, LENGTH - 1);
  return (
    <div className="relative">
      <div aria-hidden="true" className="grid grid-cols-6 gap-2">
        {Array.from({ length: LENGTH }, (_, i) => (
          <span
            key={i}
            className={`grid h-14 place-items-center rounded-xl border bg-surface text-base font-bold tabular-nums text-primary ${
              invalid ? 'border-rose-600 dark:border-rose-400' : focused && i === next ? 'border-brand-ink shadow-[0_0_0_1px_var(--brand-ink)]' : 'border-line'
            }`}
          >
            {value[i] ?? ''}
          </span>
        ))}
      </div>
      <input
        aria-label="6-digit code"
        aria-invalid={invalid || undefined}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="absolute inset-0 h-full w-full cursor-text opacity-0"
      />
    </div>
  );
}
