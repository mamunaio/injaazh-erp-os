'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import * as Sentry from '@sentry/nextjs';
import { AlertTriangle, RotateCcw, LayoutDashboard } from 'lucide-react';

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
    console.error(error);
  }, [error]);

  // Server errors only expose a digest (never the message) so internal details do not leak.
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div className="w-full max-w-md text-center rounded-3xl border border-black/5 dark:border-white/10 bg-white dark:bg-[#0a0a0d] p-8 shadow-sm">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
          <AlertTriangle size={26} strokeWidth={2.2} />
        </div>
        <h1 className="font-heading text-xl font-bold text-slate-900 dark:text-white">Something went wrong</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          This page could not be loaded. Your data is safe. Please try again, and contact an administrator if
          the problem continues.
        </p>
        {digest && (
          <p className="mt-3 font-mono text-[11px] text-slate-400">Reference: {digest}</p>
        )}
        <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => retry()}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#6324FC] to-[#8B5CF6] px-5 py-2.5 text-sm font-bold text-white hover:brightness-110 transition-all"
          >
            <RotateCcw size={16} /> Try again
          </button>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-black/10 dark:border-white/10 px-5 py-2.5 text-sm font-bold text-slate-900 dark:text-white hover:border-[#6324FC]/50 transition-all"
          >
            <LayoutDashboard size={16} /> Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
