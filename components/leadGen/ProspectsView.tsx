'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { BadgeSelect, FilterSelect, PageSizeDropdown } from '@/components/ui/CustomSelect';
import { Search, Plus, ExternalLink, Edit2, Trash2, Kanban, PanelLeft, Table as TableIcon, Copy, Check, MapPin, Star, Calendar, ArrowUpDown, ArrowUp, ArrowDown, X, Clock, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, RotateCcw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Prospect, ProspectChannel, ProspectStatus, ReplyTag } from '@/types/leadGen';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import type { UndoPatch } from '@/lib/leadGen/steps';
import ProspectsFocus from '@/components/leadGen/ProspectsFocus';
import { dueLabel } from '@/lib/leadGen/focusQueue';
import { channelOf, isLinkedIn, linkedInHref, prospectTitle, statusesFor } from '@/lib/leadGen/channels';

interface ProspectsViewProps {
  prospects: Prospect[];
  onOpenNewModal: () => void;
  onEditProspect: (prospect: Prospect) => void;
  onDeleteProspect: (id: string) => void;
  onUpdateStatus: (id: string, status: ProspectStatus) => void;
  onUpdateReplyTag: (id: string, tag: ReplyTag) => void;
  onUpdateProspect: (id: string, patch: Partial<Prospect> | UndoPatch) => Promise<boolean>;
  onOpenImportModal: () => void;
  readOnly?: boolean;
}

type ViewMode = 'focus' | 'table' | 'kanban';

const VIEW_MODES: { id: ViewMode; label: string; icon: typeof TableIcon }[] = [
  { id: 'focus', label: 'Focus', icon: PanelLeft },
  { id: 'table', label: 'Table', icon: TableIcon },
  { id: 'kanban', label: 'Board', icon: Kanban },
];

type SortField = 'company' | 'rating' | 'status' | 'nextFollowUp' | null;
type SortOrder = 'asc' | 'desc';

// Accurate local date string (YYYY-MM-DD) avoiding UTC day-shift
const getTodayStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Formatted display date: "Oct 26, 2026"
const formatDisplayDate = (dateStr?: string | null) => {
  if (!dateStr) return null;
  const clean = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  const parts = clean.split('-');
  if (parts.length !== 3) return clean;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const day = parseInt(parts[2], 10);
  const d = new Date(year, month, day);
  if (isNaN(d.getTime())) return clean;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

// Relative date indicator (overdue, today, tomorrow, upcoming)
const getDateStatus = (dateStr?: string | null) => {
  if (!dateStr) return null;
  const clean = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  const today = getTodayStr();

  const [tY, tM, tD] = today.split('-').map(Number);
  const [dY, dM, dD] = clean.split('-').map(Number);

  const tTime = new Date(tY, tM - 1, tD).getTime();
  const dTime = new Date(dY, dM - 1, dD).getTime();
  const diffDays = Math.round((dTime - tTime) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    return {
      type: 'overdue' as const,
      label: abs === 1 ? '1 day overdue' : `${abs}d overdue`,
      days: diffDays,
    };
  }
  if (diffDays === 0) {
    return {
      type: 'today' as const,
      label: 'Due today',
      days: 0,
    };
  }
  if (diffDays === 1) {
    return {
      type: 'tomorrow' as const,
      label: 'Tomorrow',
      days: 1,
    };
  }
  if (diffDays <= 7) {
    return {
      type: 'upcoming' as const,
      label: `In ${diffDays}d`,
      days: diffDays,
    };
  }
  return {
    type: 'future' as const,
    label: null,
    days: diffDays,
  };
};

const STATUS_OPTIONS: { value: string; label: string; color: string; tone: string }[] = [
  { value: 'ALL', label: 'Status', color: '#74858A', tone: 'bg-slate-500/10 text-secondary border-slate-500/20' },
  { value: 'New', label: 'New', color: '#64748B', tone: 'border-line bg-surface-raised text-primary' },
  { value: 'Verified', label: 'Verified', color: '#3B7DD8', tone: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400' },
  { value: 'Email 1 sent', label: 'Email 1 sent', color: '#0E8A8F', tone: 'border-brand/25 bg-brand/10 text-brand-ink' },
  { value: 'Follow-up 1', label: 'Follow-up 1', color: '#8E6BD0', tone: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  { value: 'Follow-up 2', label: 'Follow-up 2', color: '#D2478A', tone: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  { value: 'Invite sent', label: 'Invite sent', color: '#2F6FB5', tone: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400' },
  { value: 'Connected', label: 'Connected', color: '#0E8A8F', tone: 'border-brand/25 bg-brand/10 text-brand-ink' },
  { value: 'Message sent', label: 'Message sent', color: '#8E6BD0', tone: 'border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-400' },
  { value: 'Reply received', label: 'Reply received', color: '#14B8A6', tone: 'border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-400' },
  { value: 'Audit sent', label: 'Audit sent', color: '#BF7A10', tone: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400' },
  { value: 'Call booked', label: 'Call booked', color: '#FF6A00', tone: 'border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-400' },
  { value: 'Won', label: 'Won', color: '#1A9A6C', tone: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  { value: 'Lost', label: 'Lost', color: '#64748B', tone: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400' },
  { value: 'Suppressed', label: 'Suppressed', color: '#D94545', tone: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400' },
];

const CHANNEL_OPTIONS = [
  { value: 'ALL', label: 'Channel', color: '#74858A' },
  { value: 'email', label: 'Email', color: '#0E8A8F' },
  { value: 'linkedin', label: 'LinkedIn', color: '#2F6FB5' },
];

const VERIFIED_OPTIONS = [
  { value: 'ALL', label: 'Email', color: '#74858A' },
  { value: 'Yes', label: 'Verified (Yes)', color: '#1A9A6C' },
  { value: 'No', label: 'Bounced (No)', color: '#D94545' },
  { value: 'Pending', label: 'Not checked', color: '#BF7A10' },
];

const REPLY_OPTIONS = [
  { value: 'ALL', label: 'Reply', color: '#74858A' },
  { value: 'Positive', label: 'Positive', color: '#1A9A6C' },
  { value: 'Neutral', label: 'Neutral', color: '#BF7A10' },
  { value: 'Negative', label: 'Negative', color: '#D94545' },
  { value: 'Unsubscribe', label: 'Unsubscribe', color: '#DC2626' },
];

const ROW_REPLY_OPTIONS: { value: ReplyTag; label: string; color: string }[] = [
  { value: 'None', label: 'None', color: '#74858A' },
  { value: 'Positive', label: 'Positive', color: '#1A9A6C' },
  { value: 'Neutral', label: 'Neutral', color: '#BF7A10' },
  { value: 'Negative', label: 'Negative', color: '#D94545' },
  { value: 'Unsubscribe', label: 'Unsubscribe', color: '#DC2626' },
];

const REPLY_TONES: Partial<Record<ReplyTag, string>> = {
  Positive: 'border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300',
  Unsubscribe: 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300',
  Negative: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  Neutral: 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300',
};

function StatusCellDropdown({ status, allowed, onSelect }: {
  status: ProspectStatus;
  /** Statuses that make sense for this prospect. */
  allowed: ProspectStatus[];
  onSelect: (newStatus: ProspectStatus) => void;
}) {
  const known = STATUS_OPTIONS.filter((s) => s.value === status || allowed.includes(s.value as ProspectStatus));
  const current = known.find((s) => s.value === status);
  return (
    <BadgeSelect
      label="Status"
      value={status}
      onChange={(v) => onSelect(v as ProspectStatus)}
      options={(current ? known : [{ value: status, label: status, color: '#74858A' }, ...known]).map(({ value, label, color }) => ({ value, label, color }))}
      tone={current?.tone || ''}
      minWidth={210}
      className="w-full"
    />
  );
}

function ReplyTagCellDropdown({ replyTag, onSelect }: { replyTag: ReplyTag; onSelect: (newTag: ReplyTag) => void }) {
  return (
    <BadgeSelect
      label="Reply"
      value={replyTag}
      onChange={(v) => onSelect(v as ReplyTag)}
      options={ROW_REPLY_OPTIONS}
      tone={REPLY_TONES[replyTag] || ''}
      minWidth={190}
      className="w-full"
    />
  );
}

/** Profile link of a LinkedIn lead. Renders nothing for email prospects. */
function LinkedInLink({ prospect }: { prospect: Prospect }) {
  if (!isLinkedIn(prospect)) return null;
  const href = linkedInHref(prospect.linkedinUrl);
  if (!href) return <span className="text-xs text-secondary">LinkedIn, no link yet</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline">
      LinkedIn profile <ExternalLink className="h-3 w-3" />
    </a>
  );
}

export default function ProspectsView({
  prospects,
  onOpenNewModal,
  onEditProspect,
  onDeleteProspect,
  onUpdateStatus,
  onUpdateReplyTag,
  onUpdateProspect,
  onOpenImportModal,
  readOnly = false,
}: ProspectsViewProps) {
  const { confirm } = useConfirm();
  const [viewMode, setViewMode] = useState<ViewMode>('focus');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const [verifiedFilter, setVerifiedFilter] = useState<string>('ALL');
  const [replyTagFilter, setReplyTagFilter] = useState<string>('ALL');
  const [sortField, setSortField] = useState<SortField>(null);
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const handleDeleteWithConfirm = async (p: Prospect) => {
    const confirmed = await confirm({
      title: 'Delete Prospect',
      message: `Are you sure you want to permanently delete "${prospectTitle(p)}"? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      variant: 'danger',
    });
    if (confirmed) {
      onDeleteProspect(p.id);
    }
  };

  const handleCopyEmail = (email: string, id: string) => {
    navigator.clipboard.writeText(email);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      if (sortOrder === 'asc') setSortOrder('desc');
      else {
        setSortField(null);
        setSortOrder('asc');
      }
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const hasActiveFilters = Boolean(
    searchTerm || channelFilter !== 'ALL' || statusFilter !== 'ALL' || verifiedFilter !== 'ALL' || replyTagFilter !== 'ALL'
  );

  const handleResetFilters = () => {
    setSearchTerm('');
    setStatusFilter('ALL');
    setChannelFilter('ALL');
    setVerifiedFilter('ALL');
    setReplyTagFilter('ALL');
    setCurrentPage(1);
  };

  // Reset pagination to page 1 whenever filters or search or page size change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, channelFilter, statusFilter, verifiedFilter, replyTagFilter, pageSize]);

  // Filter & Sort prospects
  const filteredAndSorted = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const result = (prospects || []).filter((p) => {
      const matchesSearch =
        !term ||
        (p.company || '').toLowerCase().includes(term) ||
        (p.contactName || '').toLowerCase().includes(term) ||
        (p.businessEmail || '').toLowerCase().includes(term) ||
        (p.city || '').toLowerCase().includes(term) ||
        (p.state || '').toLowerCase().includes(term) ||
        (p.gap && p.gap.toLowerCase().includes(term));

      const matchesChannel = channelFilter === 'ALL' || channelOf(p) === channelFilter;
      const matchesStatus = statusFilter === 'ALL' || p.status === statusFilter;
      const matchesVerified = verifiedFilter === 'ALL' || p.emailVerified === verifiedFilter;
      const matchesReplyTag = replyTagFilter === 'ALL' || p.replyTag === replyTagFilter;

      return matchesSearch && matchesChannel && matchesStatus && matchesVerified && matchesReplyTag;
    });

    if (sortField) {
      return [...result].sort((a, b) => {
        if (sortField === 'company') {
          return sortOrder === 'asc'
            ? prospectTitle(a).localeCompare(prospectTitle(b))
            : prospectTitle(b).localeCompare(prospectTitle(a));
        }
        if (sortField === 'rating') {
          const rA = a.rating || 0;
          const rB = b.rating || 0;
          return sortOrder === 'asc' ? rA - rB : rB - rA;
        }
        if (sortField === 'status') {
          return sortOrder === 'asc'
            ? a.status.localeCompare(b.status)
            : b.status.localeCompare(a.status);
        }
        if (sortField === 'nextFollowUp') {
          const hasA = Boolean(a.nextFollowUp);
          const hasB = Boolean(b.nextFollowUp);
          if (!hasA && !hasB) return 0;
          if (!hasA) return 1;
          if (!hasB) return -1;
          return sortOrder === 'asc'
            ? a.nextFollowUp!.localeCompare(b.nextFollowUp!)
            : b.nextFollowUp!.localeCompare(a.nextFollowUp!);
        }
        return 0;
      });
    }

    return result;
  }, [prospects, searchTerm, channelFilter, statusFilter, verifiedFilter, replyTagFilter, sortField, sortOrder]);

  // Summary counts
  const total = prospects.length;
  const verifiedCount = prospects.filter((p) => p.emailVerified === 'Yes').length;
  const positiveCount = prospects.filter((p) => p.replyTag === 'Positive').length;
  const callsCount = prospects.filter((p) => p.status === 'Call booked').length;
  const wonCount = prospects.filter((p) => p.status === 'Won').length;

  // Pagination calculations
  const totalFiltered = filteredAndSorted.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = totalFiltered === 0 ? 0 : (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalFiltered);
  const startDisplay = totalFiltered === 0 ? 0 : startIndex + 1;

  const paginatedProspects = useMemo(() => {
    return filteredAndSorted.slice(startIndex, endIndex);
  }, [filteredAndSorted, startIndex, endIndex]);

  const pageNumbers = useMemo(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    if (safePage <= 4) {
      return [1, 2, 3, 4, 5, '...', totalPages];
    }
    if (safePage >= totalPages - 3) {
      return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
    }
    return [1, '...', safePage - 1, safePage, safePage + 1, '...', totalPages];
  }, [totalPages, safePage]);

  // Every status belongs to exactly one column, so no prospect drops off the board.
  // The LinkedIn columns stay away until there is a LinkedIn lead to put in them.
  const linkedInColumns: { title: string; statuses: ProspectStatus[] }[] = prospects.some(isLinkedIn)
    ? [
        { title: 'Invited on LinkedIn', statuses: ['Invite sent'] },
        { title: 'Connected on LinkedIn', statuses: ['Connected', 'Message sent'] },
      ]
    : [];
  const kanbanColumns: { title: string; statuses: ProspectStatus[] }[] = [
    { title: 'New', statuses: ['New'] },
    { title: 'Verified', statuses: ['Verified'] },
    { title: 'Emailed', statuses: ['Email 1 sent', 'Follow-up 1', 'Follow-up 2'] },
    ...linkedInColumns,
    { title: 'Replied', statuses: ['Reply received', 'Audit sent'] },
    { title: 'Call booked', statuses: ['Call booked'] },
    { title: 'Won', statuses: ['Won'] },
    { title: 'Lost or suppressed', statuses: ['Lost', 'Suppressed'] },
  ];

  // Filtered to one channel, the board shows only that channel's steps.
  const boardColumns =
    channelFilter === 'ALL'
      ? kanbanColumns
      : kanbanColumns.filter((c) => c.statuses.some((s) => statusesFor(channelFilter as ProspectChannel).includes(s)));

  const filters = (
    <>
      <FilterSelect
            bare label="Channel" value={channelFilter} onChange={setChannelFilter} options={CHANNEL_OPTIONS} />
      <FilterSelect
            bare label="Status" value={statusFilter} onChange={setStatusFilter} options={STATUS_OPTIONS} />
      <FilterSelect
            bare label="Email check" value={verifiedFilter} onChange={setVerifiedFilter} options={VERIFIED_OPTIONS} />
      <FilterSelect
            bare label="Reply" value={replyTagFilter} onChange={setReplyTagFilter} options={REPLY_OPTIONS} />
    </>
  );

  const viewSwitch = (
    <div role="group" aria-label="View" className="flex rounded-xl border border-line bg-surface p-0.5">
      {VIEW_MODES.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => setViewMode(id)}
          aria-pressed={viewMode === id}
          aria-label={`${label} view`}
          title={`${label} view`}
          className={`grid h-9 w-9 place-items-center rounded-[10px] transition-colors ${
            viewMode === id ? 'bg-rail text-white dark:bg-brand' : 'text-secondary hover:text-primary'
          }`}
        >
          <Icon className="h-4 w-4" />
        </button>
      ))}
    </div>
  );

  if (viewMode === 'focus') {
    return (
      <ProspectsFocus
        prospects={filteredAndSorted}
        total={total}
        searchTerm={searchTerm}
        onSearch={setSearchTerm}
        filters={filters}
        viewSwitch={viewSwitch}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={handleResetFilters}
        readOnly={readOnly}
        onNew={onOpenNewModal}
        onImport={onOpenImportModal}
        onEdit={onEditProspect}
        onDelete={handleDeleteWithConfirm}
        onUpdateStatus={onUpdateStatus}
        onUpdateReplyTag={onUpdateReplyTag}
        onUpdateProspect={onUpdateProspect}
      />
    );
  }

  return (
    <div className="space-y-4 pb-6 font-sans">
      <div className="flex flex-wrap items-center gap-2.5">
        <h1 className="mr-2 text-lg font-extrabold text-primary">Prospects</h1>
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-secondary" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Name, company, city or email"
            aria-label="Search prospects"
            className="control pl-9"
          />
        </div>
        {filters}
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex min-h-10 items-center gap-1 px-1 text-xs font-semibold text-brand-ink hover:underline"
          >
            <X className="h-3.5 w-3.5" /> Clear
          </button>
        )}
        {viewSwitch}
        <button
          type="button"
          onClick={onOpenNewModal}
          disabled={readOnly}
          className="btn btn-primary"
        >
          <Plus className="h-4 w-4" /> Add
        </button>
      </div>

      {/* Main Content Area: Smooth AnimatePresence Switch between Table & Kanban */}
      <AnimatePresence mode="wait">
        {viewMode === 'table' ? (
          <motion.div
            key="prospects-table-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-3xl border border-line bg-surface shadow-sm "
          >
            {/* Table Header Mini-Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-line bg-surface-raised">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-primary">
                  {totalFiltered} {totalFiltered === 1 ? 'Prospect' : 'Prospects'}
                </span>
                {hasActiveFilters && (
                  <span className="rounded-full bg-brand/10 text-brand-ink px-2 py-0.5 text-[13px] font-bold">
                    Filtered
                  </span>
                )}
                {sortField && (
                  <span className="rounded-full bg-slate-200 dark:bg-white/10 text-primary px-2 py-0.5 text-[13px] font-medium">
                    Sorted: {sortField} ({sortOrder})
                  </span>
                )}
                {totalFiltered > 0 && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">&bull;</span>
                    <span className="text-xs text-secondary hidden sm:inline">
                      Page <span className="font-bold text-primary tabular-nums">{safePage}</span> of{' '}
                      <span className="font-bold text-primary tabular-nums">{totalPages}</span>
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center space-x-3 text-xs font-semibold hidden md:flex">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-secondary">{verifiedCount} Verified</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-purple-500" />
                  <span className="text-secondary">{callsCount} Calls</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-teal-400" />
                  <span className="text-secondary">{positiveCount} Positive</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="text-secondary">{wonCount} Won</span>
                </span>
              </div>
            </div>

            {/* Table Container */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-primary">
                <thead className="border-b border-line bg-surface-raised text-xs font-bold text-secondary select-none">
                  <tr>
                    {/* Company Column Header */}
                    <th
                      onClick={() => toggleSort('company')}
                      className="py-2.5 pl-4 pr-3 cursor-pointer hover:text-primary transition group min-w-[190px]"
                    >
                      <div className="flex items-center space-x-1.5">
                        <span>Company</span>
                        {sortField === 'company' ? (
                          sortOrder === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-brand-ink" /> : <ArrowDown className="h-3.5 w-3.5 text-brand-ink" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-0 group-hover:opacity-60 transition" />
                        )}
                      </div>
                    </th>

                    {/* Business Email */}
                    <th className="px-3 py-2.5 min-w-[170px]">
                      <span>Contact</span>
                    </th>

                    {/* Status */}
                    <th
                      onClick={() => toggleSort('status')}
                      className="px-3 py-2.5 cursor-pointer hover:text-primary transition group min-w-[150px]"
                    >
                      <div className="flex items-center space-x-1.5">
                        <span>Pipeline Status</span>
                        {sortField === 'status' ? (
                          sortOrder === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-brand-ink" /> : <ArrowDown className="h-3.5 w-3.5 text-brand-ink" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-0 group-hover:opacity-60 transition" />
                        )}
                      </div>
                    </th>

                    {/* Reply Tag */}
                    <th className="px-3 py-2.5 min-w-[130px]">
                      <span>Reply Tag</span>
                    </th>

                    {/* Next Follow-Up */}
                    <th
                      onClick={() => toggleSort('nextFollowUp')}
                      className="px-3 py-2.5 cursor-pointer hover:text-primary transition group min-w-[150px]"
                    >
                      <div className="flex items-center space-x-1.5">
                        <span>Next Follow-Up</span>
                        {sortField === 'nextFollowUp' ? (
                          sortOrder === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-brand-ink" /> : <ArrowDown className="h-3.5 w-3.5 text-brand-ink" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-0 group-hover:opacity-60 transition" />
                        )}
                      </div>
                    </th>

                    {/* Maps Rank & Reviews */}
                    <th
                      onClick={() => toggleSort('rating')}
                      className="px-3 py-2.5 cursor-pointer hover:text-primary transition group min-w-[120px]"
                    >
                      <div className="flex items-center space-x-1.5">
                        <span>Rank &amp; Rating</span>
                        {sortField === 'rating' ? (
                          sortOrder === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-brand-ink" /> : <ArrowDown className="h-3.5 w-3.5 text-brand-ink" />
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-0 group-hover:opacity-60 transition" />
                        )}
                      </div>
                    </th>

                    {/* Audit Gap */}
                    <th className="px-3 py-2.5 min-w-[160px]">
                      <span>Observation / Gap</span>
                    </th>

                    {/* Actions Header (Sticky Right) */}
                    <th className="sticky right-0 z-20 bg-surface-raised py-2.5 pl-2.5 pr-4 text-right font-bold shadow-[-8px_0_12px_-4px_rgba(0,0,0,0.06)] dark:shadow-[-8px_0_12px_-4px_rgba(0,0,0,0.4)] min-w-[96px]">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {filteredAndSorted.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-16 text-center">
                        <div className="flex flex-col items-center justify-center max-w-sm mx-auto text-center">
                          <div className="h-12 w-12 rounded-2xl bg-brand/10 flex items-center justify-center text-brand-ink mb-3">
                            <Search className="h-6 w-6" />
                          </div>
                          <h4 className="font-bold text-primary text-base">{hasActiveFilters ? 'Nothing matches' : 'No prospects yet'}</h4>
                          <p className="text-xs text-secondary mt-1 mb-4">
                            {hasActiveFilters ? 'Clear the search and filters to see every prospect.' : 'Add your first one, or import a spreadsheet.'}
                          </p>
                          {hasActiveFilters && (
                            <button
                              onClick={handleResetFilters}
                              className="btn btn-primary"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Reset All Filters</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedProspects.map((p) => {
                      const dateStatus = getDateStatus(p.nextFollowUp);
                      const isOverdue =
                        dateStatus?.type === 'overdue' &&
                        p.status !== 'Won' &&
                        p.status !== 'Lost' &&
                        p.status !== 'Suppressed';
                      const isDueToday =
                        dateStatus?.type === 'today' &&
                        p.status !== 'Won' &&
                        p.status !== 'Lost' &&
                        p.status !== 'Suppressed';
                      const isTomorrow = dateStatus?.type === 'tomorrow';

                      return (
                        <tr
                          key={p.id}
                          className={`hover:bg-surface-raised transition-colors ${
                            isOverdue ? 'bg-rose-500/[0.04] dark:bg-rose-950/20' : isDueToday ? 'bg-amber-500/[0.04] dark:bg-amber-950/20' : ''
                          }`}
                        >
                          {/* Company & Location */}
                          <td className="py-2.5 pl-4 pr-3">
                            <div className="flex items-center space-x-2.5">
                              <div className="min-w-0 max-w-[220px]">
                                <div className="flex items-center space-x-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onEditProspect(p)}
                                    className="font-bold text-primary text-xs sm:text-sm hover:text-brand-ink transition-colors text-left truncate flex items-center group/lead"
                                    title="Click to edit prospect"
                                  >
                                    <span className="truncate">{prospectTitle(p)}</span>
                                    <Edit2 className="h-3 w-3 ml-1 opacity-0 group-hover/lead:opacity-100 text-brand-ink transition-opacity shrink-0" />
                                  </button>

                                  {p.website && (
                                    <a
                                      href={p.website.startsWith('http') ? p.website : `https://${p.website}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-secondary hover:text-brand-ink p-0.5 rounded-md hover:bg-surface-raised transition shrink-0"
                                      title={`Visit ${p.website}`}
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                </div>

                                {prospectTitle(p) !== p.company && (
                                  <p className="truncate text-xs text-secondary mt-0.5">{p.company}</p>
                                )}
                                <div className="flex items-center space-x-1.5 text-[13px] text-secondary mt-0.5">
                                  <span className="flex items-center gap-1 truncate">
                                    <MapPin className="h-3 w-3 text-secondary shrink-0" />
                                    <span>{p.city || 'N/A'}{p.state ? `, ${p.state}` : ''}</span>
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Business Email & Verification */}
                          <td className="px-3 py-2.5">
                            <LinkedInLink prospect={p} />
                            {(p.businessEmail || !isLinkedIn(p)) && (<>
                            <div className="flex items-center space-x-1.5">
                              <span className="tabular-nums text-primary text-xs font-semibold truncate max-w-[150px]">
                                {p.businessEmail}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyEmail(p.businessEmail, p.id)}
                                className="icon-btn"
                                title="Copy Email"
                              >
                                {copiedId === p.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                              {copiedId === p.id && (
                                <span className="text-[13px] text-emerald-700 dark:text-emerald-300 font-bold ">Copied!</span>
                              )}
                            </div>

                            <div className="mt-1">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[13px] font-bold border ${
                                  p.emailVerified === 'Yes'
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                    : p.emailVerified === 'No'
                                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                    : 'border-line bg-surface-raised text-secondary'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    p.emailVerified === 'Yes'
                                      ? 'bg-emerald-500'
                                      : p.emailVerified === 'No'
                                      ? 'bg-rose-500'
                                      : 'bg-amber-400'
                                  }`}
                                />
                                <span>{p.emailVerified === 'Yes' ? 'Verified' : p.emailVerified === 'No' ? 'Bounced' : 'Not checked'}</span>
                              </span>
                            </div>
                            </>)}
                          </td>

                          {/* Custom Inline Pipeline Status Dropdown (Portal Powered) */}
                          <td className="px-3 py-2.5">
                            <StatusCellDropdown
                              status={p.status}
                              allowed={statusesFor(channelOf(p))}
                              onSelect={(newStatus) => onUpdateStatus(p.id, newStatus)}
                            />
                          </td>

                          {/* Custom Inline Reply Tag Dropdown (Portal Powered) */}
                          <td className="px-3 py-2.5">
                            <ReplyTagCellDropdown
                              replyTag={p.replyTag}
                              onSelect={(newTag) => onUpdateReplyTag(p.id, newTag)}
                            />
                          </td>

                          {/* Next Follow-Up with Beautiful Date & Cadence Indicators */}
                          <td className="px-3 py-2.5 min-w-[140px]">
                            {p.nextFollowUp ? (
                              <div className="flex flex-col space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold border ${
                                      isOverdue
                                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                                        : isDueToday
                                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 '
                                        : isTomorrow
                                        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
                                        : 'bg-surface-raised text-primary border-line'
                                    }`}
                                  >
                                    <Calendar className="h-3 w-3 shrink-0" />
                                    <span className="text-[13px] font-semibold">{formatDisplayDate(p.nextFollowUp)}</span>
                                  </span>
                                </div>

                                {dateStatus?.label && (
                                  <div className="flex items-center gap-1 pl-1">
                                    <span
                                      className={`text-[13px] font-extrabold flex items-center gap-1 ${
                                        isOverdue
                                          ? 'text-rose-700 dark:text-rose-300'
                                          : isDueToday
                                          ? 'text-amber-700 dark:text-amber-300'
                                          : isTomorrow
                                          ? 'text-sky-700 dark:text-sky-300'
                                          : 'text-brand-ink'
                                      }`}
                                    >
                                      {(isDueToday || isOverdue) && (
                                        <span
                                          className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                            isOverdue ? 'bg-rose-500' : 'bg-amber-500'
                                          }`}
                                        />
                                      )}
                                      {dateStatus.label}
                                    </span>
                                  </div>
                                )}

                                {p.lastContact && (
                                  <span className="text-[13px] text-secondary flex items-center gap-1 pl-1" title={`Last contact date: ${p.lastContact}`}>
                                    <Clock className="h-2.5 w-2.5 shrink-0" />
                                    <span>Last: {formatDisplayDate(p.lastContact)}</span>
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="flex flex-col">
                                <span className="text-secondary text-xs italic font-sans">
                                  No follow-up
                                </span>
                                {p.lastContact && (
                                  <span className="text-[13px] text-secondary flex items-center gap-1 mt-0.5" title={`Last contact date: ${p.lastContact}`}>
                                    <Clock className="h-2.5 w-2.5 shrink-0" />
                                    <span>Last: {formatDisplayDate(p.lastContact)}</span>
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Maps Rank & Reviews */}
                          <td className="px-3 py-2.5">
                            <div className="flex items-center space-x-1.5">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[13px] font-bold bg-surface-raised text-primary border border-line">
                                {p.mapsRank ? `#${p.mapsRank.replace(/^#/, '')}` : 'Rank not checked'}
                              </span>
                            </div>

                            <div className="flex items-center space-x-1.5 text-xs text-secondary mt-1">
                              {p.rating ? (
                                <>
                                  <span className="inline-flex items-center font-bold text-amber-700 dark:text-amber-400">
                                    <Star className="mr-0.5 h-3.5 w-3.5 fill-current" />
                                    <span>{Number(p.rating).toFixed(1)}</span>
                                  </span>
                                  <span>({p.reviewCount || 0})</span>
                                </>
                              ) : (
                                <span>Rating not checked</span>
                              )}
                            </div>
                          </td>

                          {/* Audit Gap Observation */}
                          <td className="px-3 py-2.5 max-w-xs">
                            <p className="text-xs text-secondary truncate font-normal leading-relaxed" title={p.gap || ''}>
                              {p.gap || <span className="text-secondary italic">No observation</span>}
                            </p>
                            {p.screenshotLink && (
                              <a
                                href={p.screenshotLink}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[13px] text-brand-ink hover:underline inline-flex items-center gap-1 mt-0.5 font-semibold"
                              >
                                <span>View Proof</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </td>

                          {/* Actions (Sticky Right Column) */}
                          <td className="sticky right-0 z-10 bg-surface py-2.5 pl-2.5 pr-4 text-right shadow-[-8px_0_12px_-4px_rgba(0,0,0,0.06)] dark:shadow-[-8px_0_12px_-4px_rgba(0,0,0,0.4)]">
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                type="button"
                                onClick={() => onEditProspect(p)}
                                className="btn btn-soft btn-sm"
                                title="Edit Prospect"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                                <span className="sr-only">Edit {p.company}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteWithConfirm(p)}
                                className="btn btn-danger-quiet btn-sm"
                                title="Delete Prospect"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span className="sr-only">Delete {p.company}</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Table Bottom Footer: Pagination & Custom Controls */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-5 py-3.5 border-t border-line bg-surface-raised text-xs text-secondary">
              {/* Left: Range and Per-page select */}
              <div className="flex flex-wrap items-center gap-3.5 w-full sm:w-auto justify-between sm:justify-start">
                <div className="flex items-center space-x-1.5">
                  <span>Showing</span>
                  <span className="font-bold text-primary tabular-nums">
                    {startDisplay}–{endIndex}
                  </span>
                  <span>of</span>
                  <span className="font-bold text-primary tabular-nums">
                    {totalFiltered}
                  </span>
                  <span>records</span>
                  {totalFiltered < total && (
                    <span className="text-[13px] text-secondary hidden lg:inline">
                      (from {total} total)
                    </span>
                  )}
                </div>

                <div className="flex items-center space-x-2 pl-3 border-l border-line">
                  <span className="text-secondary font-medium">Rows:</span>
                  <PageSizeDropdown sizes={[10, 25, 50, 100]}
                    pageSize={pageSize}
                    onSelect={(size) => {
                      setPageSize(size);
                      setCurrentPage(1);
                    }}
                  />
                </div>
              </div>

              {/* Right: Pagination Navigation */}
              <div className="flex items-center space-x-1 sm:space-x-1.5 w-full sm:w-auto justify-center sm:justify-end">
                {/* First Page */}
                <button
                  type="button"
                  onClick={() => setCurrentPage(1)}
                  disabled={safePage <= 1}
                  className="icon-btn icon-btn-boxed"
                  title="First Page"
                >
                  <ChevronsLeft className="h-4 w-4" />
                </button>

                {/* Prev Page */}
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="icon-btn icon-btn-boxed"
                  title="Previous Page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                {/* Page Number Buttons */}
                <div className="hidden sm:flex items-center space-x-1">
                  {pageNumbers.map((num, idx) => {
                    if (typeof num === 'string') {
                      return (
                        <span key={`ellipsis-${idx}`} className="px-2 py-1 text-xs text-secondary tabular-nums select-none">
                          ...
                        </span>
                      );
                    }
                    const isActive = num === safePage;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setCurrentPage(num)}
                        className={`min-w-[28px] h-7 px-2 rounded-lg text-xs tabular-nums font-bold transition ${
                          isActive
                            ? 'bg-brand text-white shadow-sm'
                            : 'border border-transparent hover:border-slate-200 dark:hover:border-white/10 text-primary hover:bg-surface-raised'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>

                {/* Mobile View Page Indicator */}
                <span className="sm:hidden text-xs tabular-nums font-bold px-2 text-primary">
                  {safePage} / {totalPages}
                </span>

                {/* Next Page */}
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="icon-btn icon-btn-boxed"
                  title="Next Page"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                {/* Last Page */}
                <button
                  type="button"
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={safePage >= totalPages}
                  className="icon-btn icon-btn-boxed"
                  title="Last Page"
                >
                  <ChevronsRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.div>
        ) : (
          /* Kanban Pipeline View with Smooth Transition */
          <motion.div
            key="prospects-kanban-view"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="flex space-x-5 overflow-x-auto pb-4 no-scrollbar"
          >
            {boardColumns.map((col) => {
              const colProspects = filteredAndSorted.filter((p) => col.statuses.includes(p.status));

              return (
                <div
                  key={col.title}
                  className="flex w-72 shrink-0 flex-col rounded-2xl border border-line bg-surface p-3.5"
                >
                  <div className="flex items-center justify-between border-b border-line pb-3 mb-3.5">
                    <h4 className="text-sm font-bold text-primary">{col.title}</h4>
                    <span className="rounded-full bg-slate-200 dark:bg-white/10 px-2.5 py-0.5 text-xs font-bold text-primary tabular-nums">
                      {colProspects.length}
                    </span>
                  </div>

                  <div className="space-y-3 flex-1">
                    {colProspects.length === 0 ? (
                      <div className="py-12 text-center text-xs text-secondary border border-dashed border-line rounded-2xl">
                        No prospects in this stage
                      </div>
                    ) : (
                      colProspects.map((p) => {
                        const dateStatus = getDateStatus(p.nextFollowUp);
                        const isOverdue =
                          dateStatus?.type === 'overdue' &&
                          p.status !== 'Won' &&
                          p.status !== 'Lost' &&
                          p.status !== 'Suppressed';
                        const isDueToday =
                          dateStatus?.type === 'today' &&
                          p.status !== 'Won' &&
                          p.status !== 'Lost' &&
                          p.status !== 'Suppressed';
                        const isTomorrow = dateStatus?.type === 'tomorrow';

                        return (
                          <div
                            key={p.id}
                            className={`rounded-2xl border border-line bg-surface p-4 shadow-sm hover:border-brand/40 transition-all ${
                              isOverdue ? 'border-l-4 border-l-rose-500' : isDueToday ? 'border-l-4 border-l-amber-500' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex-1 mr-2">
                                <button
                                  type="button"
                                  onClick={() => onEditProspect(p)}
                                  className="font-bold text-sm text-primary leading-snug hover:text-brand-ink text-left transition"
                                  title="Click to edit prospect"
                                >
                                  {prospectTitle(p)}
                                </button>
                                {prospectTitle(p) !== p.company && (
                                  <p className="text-xs text-secondary mt-1">{p.company}</p>
                                )}
                                <p className="text-xs text-secondary mt-1">
                                  {[p.city, p.state].filter(Boolean).join(', ')}
                                </p>
                              </div>
                              <div className="flex items-center space-x-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onEditProspect(p)}
                                  className="icon-btn"
                                  title="Edit Prospect"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWithConfirm(p)}
                                  className="icon-btn icon-btn-danger"
                                  title="Delete Prospect"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {p.gap && (
                              <p className="text-xs text-secondary mt-2.5 bg-surface-raised p-2.5 rounded-xl border border-line line-clamp-2">
                                {p.gap}
                              </p>
                            )}

                            <div className="mt-3.5 flex items-center justify-between pt-2.5 border-t border-line text-xs">
                              <span className="text-secondary tabular-nums truncate max-w-[140px]">
                                {p.businessEmail || <LinkedInLink prospect={p} />}
                              </span>
                              {p.nextFollowUp && (
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[13px] font-bold ${
                                    isOverdue
                                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
                                      : isDueToday
                                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                                      : isTomorrow
                                      ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
                                      : 'bg-surface-raised text-secondary border-line'
                                  }`}
                                >
                                  <Calendar className="h-2.5 w-2.5 shrink-0" />
                                  <span>{dueLabel(p.nextFollowUp, getTodayStr())}</span>
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
