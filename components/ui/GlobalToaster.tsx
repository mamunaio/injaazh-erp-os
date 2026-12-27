'use client';

import React, { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import toast, { Toaster, ToastBar, useToasterStore, type DefaultToastOptions, type Toast } from 'react-hot-toast';
import { AlertTriangle, Bell, Check, Info, Loader2, Mail, Receipt, Undo2, UserPlus, Wallet, X, type LucideIcon } from 'lucide-react';
import { isSignInPage } from '@/components/auth/signInPages';
import { isPublicPage } from '@/components/layout/publicPages';

export const MAX_VISIBLE_TOASTS = 3;

/** Of more than three messages only the newest three stay. New ones come first in the list. */
function ToastLimitController({ max = MAX_VISIBLE_TOASTS }: { max?: number }) {
  const { toasts } = useToasterStore();

  useEffect(() => {
    toasts
      .filter((t) => t.visible)
      .slice(max)
      .forEach((t) => {
        toast.dismiss(t.id);
      });
  }, [toasts, max]);

  return null;
}

const TONES = {
  good: 'bg-brand/10 text-brand-ink',
  bad: 'bg-rose-500/10 text-rose-700 dark:text-rose-300',
  careful: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  plain: 'bg-surface-raised text-secondary',
};

/** Names that `toast(…, { icon })` understands. */
const ICONS: Record<string, [LucideIcon, keyof typeof TONES]> = {
  done: [Check, 'good'],
  info: [Info, 'plain'],
  bell: [Bell, 'good'],
  money: [Wallet, 'good'],
  expense: [Receipt, 'plain'],
  lead: [UserPlus, 'good'],
  mail: [Mail, 'good'],
  undo: [Undo2, 'plain'],
  warning: [AlertTriangle, 'careful'],
};

function ToastIcon({ t }: { t: Toast }) {
  const [Icon, tone] =
    t.type === 'loading' ? [Loader2, 'plain' as const]
    : t.type === 'error' ? [AlertTriangle, 'bad' as const]
    : (typeof t.icon === 'string' && ICONS[t.icon]) || ICONS[t.type === 'success' ? 'done' : 'info'];
  return (
    <span aria-hidden="true" className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${TONES[tone]}`}>
      <Icon className={`h-4 w-4 ${t.type === 'loading' ? 'animate-spin' : ''}`} strokeWidth={2.4} />
    </span>
  );
}

const erpLook: DefaultToastOptions = {
  style: {
    pointerEvents: 'auto',
    background: 'var(--surface)',
    color: 'var(--text-primary)',
    border: '1px solid var(--line)',
    borderRadius: '14px',
    padding: '10px',
    boxShadow: 'var(--shadow-menu)',
    maxWidth: 'min(420px, calc(100vw - 32px))',
    wordBreak: 'break-word',
  },
};

/** Pages for clients keep the dark message they had. */
const clientLook: DefaultToastOptions = {
  style: {
    pointerEvents: 'auto',
    background: '#0d0f17',
    color: '#f1f5f9',
    border: '1px solid rgba(99, 36, 252, 0.3)',
    borderRadius: '12px',
    padding: '12px 16px',
    fontSize: '13px',
    fontWeight: 600,
    boxShadow: '0 20px 45px -10px rgba(0,0,0,0.7), 0 0 20px rgba(99,36,252,0.15)',
    maxWidth: '420px',
    wordBreak: 'break-word',
  },
  success: { duration: 3500, iconTheme: { primary: '#1A9A6C', secondary: '#07080b' } },
  error: { duration: 5000, iconTheme: { primary: '#F43F5E', secondary: '#07080b' } },
};

/**
 * The one place that shows messages (`toast`, `notify`), mounted in the root layout: top right under
 * the header, at most three, each with a button to close it.
 */
export default function GlobalToaster() {
  const pathname = usePathname();
  const forClients = isPublicPage(pathname) && !isSignInPage(pathname);
  return (
    <>
      <ToastLimitController max={MAX_VISIBLE_TOASTS} />
      <Toaster
        position="top-right"
        containerStyle={{ top: forClients ? 68 : 84, right: 16, bottom: 16, left: 16, pointerEvents: 'none' }}
        toastOptions={{
          duration: 4000,
          success: { duration: 3500 },
          error: { duration: 5000 },
          loading: { duration: Infinity },
          ...(forClients ? clientLook : erpLook),
        }}
      >
        {(t) => (
          <ToastBar toast={t}>
            {({ icon, message }) => (
              <div className="flex w-full items-center gap-2.5">
                {forClients ? icon && <div className="shrink-0">{icon}</div> : <ToastIcon t={t} />}
                <div className="flex-1 break-words text-xs font-semibold leading-snug [&>div]:mx-0">{message}</div>
                {t.type !== 'loading' && (
                  <button
                    type="button"
                    onClick={() => toast.dismiss(t.id)}
                    className={forClients ? '-mr-1 shrink-0 rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white' : 'icon-btn'}
                    aria-label="Dismiss notification"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            )}
          </ToastBar>
        )}
      </Toaster>
    </>
  );
}
