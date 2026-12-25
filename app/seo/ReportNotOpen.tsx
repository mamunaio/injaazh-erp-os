import React from 'react';
import { Link2Off } from 'lucide-react';

/** One answer for a wrong, old or incomplete link. It does not say whether such a client exists. */
export default function ReportNotOpen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
      <div className="w-full max-w-md rounded-2xl bg-surface p-8 text-center shadow-[0_1px_3px_rgba(15,23,42,0.12)]">
        <Link2Off size={28} aria-hidden="true" className="mx-auto mb-4 text-secondary" />
        <h1 className="mb-2 text-[20px] font-bold text-primary">This link does not open a report</h1>
        <p className="text-[15px] leading-relaxed text-secondary">
          It may be incomplete or replaced by a newer one. Please open the link from our last message again, or reply to that message and we will send you a new one.
        </p>
      </div>
    </main>
  );
}
