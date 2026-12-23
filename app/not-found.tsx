import Link from 'next/link';
import { SearchX, LayoutDashboard } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6">
      <div className="w-full max-w-md text-center rounded-3xl border border-line bg-surface p-8 shadow-sm">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/10 text-brand-ink">
          <SearchX size={26} strokeWidth={2.2} />
        </div>
        <p className="tabular-nums text-xs font-bold text-secondary">404</p>
        <h1 className="mt-1 font-heading text-xl font-bold text-primary">Page not found</h1>
        <p className="mt-2 text-sm text-secondary">
          The page you are looking for does not exist, or you no longer have access to it.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex items-center justify-center gap-2 rounded-2xl bg-brand px-5 py-2.5 text-sm font-bold text-white hover:brightness-110 transition-all"
        >
          <LayoutDashboard size={16} /> Back to dashboard
        </Link>
      </div>
    </div>
  );
}
