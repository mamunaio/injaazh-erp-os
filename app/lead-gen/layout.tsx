'use client';

import React, { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Download, Loader2, RefreshCw, Upload } from 'lucide-react';
import { motion } from 'framer-motion';
import { LeadGenProvider, useLeadGen } from './LeadGenContext';
import LeadModal from '@/components/leadGen/LeadModal';
import ImportModal from '@/components/leadGen/ImportModal';

const toolButton =
  'inline-flex min-h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 xl:px-3.5 text-xs font-semibold text-primary transition-colors hover:border-brand-ink disabled:opacity-60';

const tabRoutes = [
  { id: 'dashboard', label: 'Dashboard', href: '/lead-gen/dashboard' },
  { id: 'prospects', label: 'Prospects', href: '/lead-gen/prospects' },
  { id: 'daily-outreach', label: 'Daily outreach', href: '/lead-gen/daily-outreach' },
  { id: 'clients', label: 'Clients', href: '/lead-gen/clients' },
  { id: 'time-tracking', label: 'Time', href: '/lead-gen/time-tracking' },
  { id: 'team-tasks', label: 'Tasks', href: '/lead-gen/team-tasks' },
  { id: 'delivery-sops', label: 'Delivery', href: '/lead-gen/delivery-sops' },
  { id: 'financials', label: 'Financials', href: '/lead-gen/financials' },
  { id: 'settings', label: 'Settings', href: '/lead-gen/settings' },
];

function LeadGenShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const activeTabRef = useRef<HTMLAnchorElement>(null);
  const {
    data,
    loading,
    refreshing,
    fetchState,
    isLeadModalOpen,
    editingProspect,
    closeLeadModal,
    handleSaveLead,
    handleDeleteProspect,
    isImportModalOpen,
    openImportModal,
    closeImportModal,
    handleExportExcel,
  } = useLeadGen();

  // Keep the open tab in view when the row scrolls sideways on small screens.
  useEffect(() => {
    const tab = activeTabRef.current;
    const row = tab?.parentElement;
    if (tab && row) row.scrollLeft = tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2;
  }, [pathname]);

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-4">
      <div className="flex items-center gap-2 sm:gap-4">
        <nav aria-label="Lead Gen" className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]">
          {tabRoutes.map((tab) => {
            const isActive =
              tab.id === 'dashboard'
                ? pathname === '/lead-gen' || pathname === '/lead-gen/dashboard'
                : pathname.startsWith(tab.href);
            return (
              <Link
                key={tab.id}
                href={tab.href}
                prefetch={true}
                aria-current={isActive ? 'page' : undefined}
                ref={isActive ? activeTabRef : undefined}
                className={`flex min-h-10 shrink-0 items-center rounded-full px-3.5 text-xs font-semibold ${
                  isActive ? 'bg-rail text-white dark:bg-brand' : 'text-secondary hover:bg-surface hover:text-primary'
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button type="button" onClick={openImportModal} title="Import" className={toolButton}>
            <Upload className="h-4 w-4" /> <span className="sr-only xl:not-sr-only">Import</span>
          </button>
          <button type="button" onClick={handleExportExcel} title="Export" className={toolButton}>
            <Download className="h-4 w-4" /> <span className="sr-only xl:not-sr-only">Export</span>
          </button>
          <button
            type="button"
            onClick={() => fetchState(true)}
            disabled={refreshing}
            aria-label="Refresh"
            title="Refresh"
            className={`${toolButton} px-3`}
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Page */}
      <div className="min-w-0">
        {loading && !data ? (
          <div className="flex h-64 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-brand-ink" />
          </div>
        ) : (
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full"
          >
            {children}
          </motion.div>
        )}
      </div>

      {/* Shared dialogs */}
      <LeadModal
        isOpen={isLeadModalOpen}
        onClose={closeLeadModal}
        onSave={handleSaveLead}
        onDelete={handleDeleteProspect}
        initialData={editingProspect}
      />

      <ImportModal
        isOpen={isImportModalOpen}
        onClose={closeImportModal}
        onSuccess={() => fetchState(true)}
      />
    </div>
  );
}

export default function LeadGenLayout({ children }: { children: React.ReactNode }) {
  return (
    <LeadGenProvider>
      <LeadGenShell>{children}</LeadGenShell>
    </LeadGenProvider>
  );
}
