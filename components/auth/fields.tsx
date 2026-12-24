'use client';

import React, { useId, useState } from 'react';
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { fieldClass, primaryButton } from '@/components/ui/page';

const labelClass = 'mb-1.5 block text-xs font-semibold text-primary';

export function EmailField() {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className={labelClass}>Email</label>
      <input id={id} type="email" name="email" required autoComplete="email" placeholder="name@company.com" className={fieldClass} />
    </div>
  );
}

/** Password with a button to read it back. */
export function PasswordField({ label = 'Password', name = 'password', aside, children, ...input }: {
  label?: string;
  name?: string;
  /** Sits opposite the label, for example the link to a forgotten password. */
  aside?: React.ReactNode;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className={labelClass}>{label}</label>
        {aside}
      </div>
      <div className="relative">
        <input {...input} id={id} type={shown ? 'text' : 'password'} name={name} required className={`${fieldClass} pr-12`} />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          aria-label={shown ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-xl text-secondary hover:text-primary"
        >
          <Icon className="h-[18px] w-[18px]" />
        </button>
      </div>
      {children}
    </div>
  );
}

/** What went wrong, next to the form and read out by screen readers. Stays until the next try. */
export function FormError({ children }: { children: string }) {
  return (
    <div role="alert">
      {children && (
        <p className="flex items-start gap-2.5 rounded-xl bg-rose-500/10 px-3.5 py-3 text-xs font-semibold text-rose-800 dark:text-rose-200">
          <AlertCircle aria-hidden="true" className="mt-[3px] h-[18px] w-[18px] shrink-0" />
          {children}
        </p>
      )}
    </div>
  );
}

export function SubmitButton({ busy, busyLabel, children }: { busy: boolean; busyLabel: string; children: React.ReactNode }) {
  return (
    <button type="submit" disabled={busy} className={`${primaryButton} w-full`}>
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {busy ? busyLabel : children}
    </button>
  );
}
