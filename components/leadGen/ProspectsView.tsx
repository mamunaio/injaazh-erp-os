'use client';

import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Search, Plus, ExternalLink, Edit2, Trash2, Kanban, PanelLeft, Table as TableIcon, Copy, Check, MapPin, Star, Calendar, ArrowUpDown, ArrowUp, ArrowDown, X, Clock, ChevronDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, RotateCcw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Prospect, ProspectStatus, ReplyTag } from '@/types/leadGen';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import ProspectsFocus from '@/components/leadGen/ProspectsFocus';
import { dueLabel } from '@/lib/leadGen/focusQueue';

interface ProspectsViewProps {
  prospects: Prospect[];
  onOpenNewModal: () => void;
  onEditProspect: (prospect: Prospect) => void;
  onDeleteProspect: (id: string) => void;
  onUpdateStatus: (id: string, status: ProspectStatus) => void;
  onUpdateReplyTag: (id: string, tag: ReplyTag) => void;
  onUpdateProspect: (id: string, patch: Partial<Prospect>) => Promise<boolean>;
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

const STATUS_OPTIONS: { value: string; label: string; color: string; badge: string }[] = [
  { value: 'ALL', label: 'Status', color: '#94A3B8', badge: 'bg-slate-500/10 text-slate-500 border-slate-500/20' },
  { value: 'New', label: 'New', color: '#64748B', badge: 'border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300' },
  { value: 'Verified', label: 'Verified', color: '#00E5FF', badge: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-400' },
  { value: 'Email 1 sent', label: 'Email 1 sent', color: '#6324FC', badge: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400' },
  { value: 'Follow-up 1', label: 'Follow-up 1', color: '#8B5CF6', badge: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  { value: 'Follow-up 2', label: 'Follow-up 2', color: '#EC4899', badge: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  { value: 'Reply received', label: 'Reply received', color: '#14B8A6', badge: 'border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-400' },
  { value: 'Audit sent', label: 'Audit sent', color: '#F59E0B', badge: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-400' },
  { value: 'Call booked', label: 'Call booked', color: '#FF6A00', badge: 'border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-400' },
  { value: 'Won', label: 'Won', color: '#10B981', badge: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  { value: 'Lost', label: 'Lost', color: '#64748B', badge: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400' },
  { value: 'Suppressed', label: 'Suppressed', color: '#EF4444', badge: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400' },
];

const VERIFIED_OPTIONS = [
  { value: 'ALL', label: 'Email', color: '#94A3B8' },
  { value: 'Yes', label: 'Verified (Yes)', color: '#10B981' },
  { value: 'No', label: 'Bounced (No)', color: '#EF4444' },
  { value: 'Pending', label: 'Not checked', color: '#F59E0B' },
];

const REPLY_OPTIONS = [
  { value: 'ALL', label: 'Reply', color: '#94A3B8' },
  { value: 'Positive', label: 'Positive', color: '#10B981' },
  { value: 'Neutral', label: 'Neutral', color: '#F59E0B' },
  { value: 'Negative', label: 'Negative', color: '#EF4444' },
  { value: 'Unsubscribe', label: 'Unsubscribe', color: '#DC2626' },
];

const ROW_REPLY_OPTIONS: { value: ReplyTag; label: string; color: string }[] = [
  { value: 'None', label: 'None', color: '#94A3B8' },
  { value: 'Positive', label: 'Positive', color: '#10B981' },
  { value: 'Neutral', label: 'Neutral', color: '#F59E0B' },
  { value: 'Negative', label: 'Negative', color: '#EF4444' },
  { value: 'Unsubscribe', label: 'Unsubscribe', color: '#DC2626' },
];

// Universal Dropdown Portal to escape table clipping, overflow-hidden and row boundaries
interface DropdownPortalProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
  children: React.ReactNode;
  minWidth?: number;
  className?: string;
}

function DropdownPortal({
  isOpen,
  onClose,
  triggerRef,
  children,
  minWidth = 190,
  className = '',
}: DropdownPortalProps) {
  const [mounted, setMounted] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    width: number;
    placement: 'top' | 'bottom';
  }>({
    left: 0,
    width: minWidth,
    placement: 'bottom',
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const dropdownHeight = 240;
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;

    // Smart placement: if not enough space below, flip to top
    let placement: 'top' | 'bottom' = 'bottom';
    if (spaceBelow < dropdownHeight && spaceAbove > spaceBelow) {
      placement = 'top';
    }

    const targetWidth = Math.max(minWidth, rect.width);
    let left = rect.left;
    if (left + targetWidth > viewportWidth - 12) {
      left = rect.right - targetWidth;
    }
    left = Math.max(12, Math.min(left, viewportWidth - targetWidth - 12));

    if (placement === 'top') {
      setCoords({
        bottom: viewportHeight - rect.top + 6,
        left,
        width: targetWidth,
        placement: 'top',
      });
    } else {
      setCoords({
        top: rect.bottom + 6,
        left,
        width: targetWidth,
        placement: 'bottom',
      });
    }
  }, [minWidth, triggerRef]);

  useEffect(() => {
    if (!isOpen) return;

    updatePosition();
    const handleScrollOrResize = () => updatePosition();
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current && triggerRef.current.contains(target)) return;
      if (menuRef.current && menuRef.current.contains(target)) return;
      onClose();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, updatePosition, triggerRef]);

  if (!mounted || !isOpen) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={menuRef}
          initial={{
            opacity: 0,
            y: coords.placement === 'top' ? 6 : -6,
            scale: 0.96,
          }}
          animate={{
            opacity: 1,
            y: 0,
            scale: 1,
          }}
          exit={{
            opacity: 0,
            y: coords.placement === 'top' ? 6 : -6,
            scale: 0.96,
          }}
          transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
          style={{
            position: 'fixed',
            top: coords.top !== undefined ? `${coords.top}px` : 'auto',
            bottom: coords.bottom !== undefined ? `${coords.bottom}px` : 'auto',
            left: `${coords.left}px`,
            width: `${coords.width}px`,
            zIndex: 99999,
          }}
          className={className}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

// Reusable Custom Filter Dropdown (Portal Powered)
interface FilterSelectProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  options: { value: string; label: string; color?: string }[];
}

function FilterSelect({ label, value, onChange, options }: FilterSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const currentOption = options.find((o) => o.value === value) || options[0];
  const isFiltered = value !== 'ALL';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-label={`${label}: ${isFiltered ? currentOption.label : 'any'}`}
        className={`flex min-h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
          isFiltered ? 'border-brand-ink bg-brand/10 text-brand-ink' : 'border-line bg-surface text-primary hover:border-brand-ink'
        }`}
      >
        {isFiltered && (
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: currentOption.color }} />
        )}
        <span className="truncate max-w-[130px]">{currentOption.label}</span>
        <ChevronDown
          size={13}
          className={`shrink-0 transition-transform duration-200 opacity-60 ${isOpen ? 'rotate-180 opacity-100' : ''}`}
        />
      </button>

      <DropdownPortal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={triggerRef}
        minWidth={190}
        className="rounded-2xl border border-black/10 dark:border-white/15 bg-white dark:bg-surface p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-2xl max-h-72 overflow-y-auto no-scrollbar"
      >
        <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-black/5 dark:border-white/5 mb-1">
          Filter by {label}
        </div>
        {options.map((opt) => {
          const isSelected = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onChange(opt.value);
                setIsOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-heading font-medium transition-colors ${
                isSelected
                  ? 'bg-brand/10 dark:bg-brand-ink/10 text-brand-ink font-bold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {opt.color && (
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: opt.color,
                      boxShadow: isSelected ? `0 0 8px ${opt.color}` : undefined,
                    }}
                  />
                )}
                <span className="truncate">{opt.label}</span>
              </div>
              {isSelected && <Check size={13} className="shrink-0 text-brand-ink" />}
            </button>
          );
        })}
      </DropdownPortal>
    </>
  );
}

// Custom Inline Table Status Dropdown (Portal Powered - Never Clipped)
interface StatusCellDropdownProps {
  status: ProspectStatus;
  onSelect: (newStatus: ProspectStatus) => void;
}

function StatusCellDropdown({ status, onSelect }: StatusCellDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const currentOption = STATUS_OPTIONS.find((o) => o.value === status) || {
    value: status,
    label: status,
    color: '#94A3B8',
    badge: 'border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300'
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all ${currentOption.badge} hover:opacity-90 active:scale-95 ${
          isOpen ? 'ring-2 ring-brand/30 shadow-md' : ''
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{
              backgroundColor: currentOption.color,
              boxShadow: `0 0 6px ${currentOption.color}80`,
            }}
          />
          <span className="truncate">{currentOption.label}</span>
        </div>
        <ChevronDown
          size={12}
          className={`shrink-0 transition-transform duration-200 opacity-60 ${isOpen ? 'rotate-180 opacity-100' : ''}`}
        />
      </button>

      <DropdownPortal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={triggerRef}
        minWidth={195}
        className="rounded-2xl border border-black/10 dark:border-white/15 bg-white dark:bg-surface p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-2xl max-h-64 overflow-y-auto no-scrollbar"
      >
        <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-black/5 dark:border-white/5 mb-1">
          Select Status
        </div>
        {STATUS_OPTIONS.filter((s) => s.value !== 'ALL').map((opt) => {
          const isSelected = opt.value === status;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onSelect(opt.value as ProspectStatus);
                setIsOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-heading font-medium transition-colors ${
                isSelected
                  ? 'bg-brand/10 dark:bg-brand-ink/10 text-brand-ink font-bold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: opt.color,
                    boxShadow: isSelected ? `0 0 8px ${opt.color}` : undefined,
                  }}
                />
                <span className="truncate">{opt.label}</span>
              </div>
              {isSelected && <Check size={13} className="shrink-0 text-brand-ink" />}
            </button>
          );
        })}
      </DropdownPortal>
    </>
  );
}

// Custom Inline Table Reply Tag Dropdown (Portal Powered - Never Clipped)
interface ReplyTagCellDropdownProps {
  replyTag: ReplyTag;
  onSelect: (newTag: ReplyTag) => void;
}

function ReplyTagCellDropdown({ replyTag, onSelect }: ReplyTagCellDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const getReplyTagBadge = (tag: ReplyTag) => {
    switch (tag) {
      case 'Positive':
        return 'border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300';
      case 'Unsubscribe':
        return 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300';
      case 'Negative':
        return 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300';
      case 'Neutral':
        return 'border-purple-500/40 bg-purple-500/10 text-purple-700 dark:text-purple-300';
      default:
        return 'border-slate-200 dark:border-white/10 bg-white dark:bg-black/50 text-slate-600 dark:text-slate-400';
    }
  };

  const currentOption = ROW_REPLY_OPTIONS.find((o) => o.value === replyTag) || ROW_REPLY_OPTIONS[0];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-all ${getReplyTagBadge(
          replyTag
        )} hover:opacity-90 active:scale-95 ${isOpen ? 'ring-2 ring-brand/30 shadow-md' : ''}`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{
              backgroundColor: currentOption.color,
              boxShadow: `0 0 5px ${currentOption.color}80`,
            }}
          />
          <span className="truncate">{currentOption.label}</span>
        </div>
        <ChevronDown
          size={12}
          className={`shrink-0 transition-transform duration-200 opacity-60 ${isOpen ? 'rotate-180 opacity-100' : ''}`}
        />
      </button>

      <DropdownPortal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={triggerRef}
        minWidth={180}
        className="rounded-2xl border border-black/10 dark:border-white/15 bg-white dark:bg-surface p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-2xl"
      >
        <div className="px-2 py-1 text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-black/5 dark:border-white/5 mb-1">
          Select Reply Tag
        </div>
        {ROW_REPLY_OPTIONS.map((opt) => {
          const isSelected = opt.value === replyTag;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                onSelect(opt.value);
                setIsOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs font-heading font-medium transition-colors ${
                isSelected
                  ? 'bg-brand/10 dark:bg-brand-ink/10 text-brand-ink font-bold'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: opt.color,
                    boxShadow: isSelected ? `0 0 8px ${opt.color}` : undefined,
                  }}
                />
                <span className="truncate">{opt.label}</span>
              </div>
              {isSelected && <Check size={13} className="shrink-0 text-brand-ink" />}
            </button>
          );
        })}
      </DropdownPortal>
    </>
  );
}

// Custom Page Size Dropdown (Portal Powered - Never Clipped)
interface PageSizeDropdownProps {
  pageSize: number;
  onSelect: (size: number) => void;
}

function PageSizeDropdown({ pageSize, onSelect }: PageSizeDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const sizes = [10, 25, 50, 100];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-surface-raised px-2.5 py-1 text-xs font-bold text-slate-800 dark:text-slate-200 hover:border-brand/40 transition shadow-sm"
      >
        <span>{pageSize}</span>
        <ChevronDown size={11} className={`opacity-60 transition-transform ${isOpen ? 'rotate-180 opacity-100' : ''}`} />
      </button>

      <DropdownPortal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={triggerRef}
        minWidth={85}
        className="rounded-xl border border-black/10 dark:border-white/15 bg-white dark:bg-surface-raised p-1 shadow-2xl"
      >
        {sizes.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              onSelect(s);
              setIsOpen(false);
            }}
            className={`w-full flex items-center justify-between px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-colors ${
              pageSize === s
                ? 'bg-brand/10 dark:bg-brand-ink/10 text-brand-ink'
                : 'text-slate-700 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <span>{s}</span>
            {pageSize === s && <Check size={11} />}
          </button>
        ))}
      </DropdownPortal>
    </>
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
      message: `Are you sure you want to permanently delete "${p.company}"? This action cannot be undone.`,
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
    searchTerm || statusFilter !== 'ALL' || verifiedFilter !== 'ALL' || replyTagFilter !== 'ALL'
  );

  const handleResetFilters = () => {
    setSearchTerm('');
    setStatusFilter('ALL');
    setVerifiedFilter('ALL');
    setReplyTagFilter('ALL');
    setCurrentPage(1);
  };

  // Reset pagination to page 1 whenever filters or search or page size change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, verifiedFilter, replyTagFilter, pageSize]);

  // Filter & Sort prospects
  const filteredAndSorted = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const result = (prospects || []).filter((p) => {
      const matchesSearch =
        !term ||
        (p.company || '').toLowerCase().includes(term) ||
        (p.businessEmail || '').toLowerCase().includes(term) ||
        (p.city || '').toLowerCase().includes(term) ||
        (p.state || '').toLowerCase().includes(term) ||
        (p.gap && p.gap.toLowerCase().includes(term));

      const matchesStatus = statusFilter === 'ALL' || p.status === statusFilter;
      const matchesVerified = verifiedFilter === 'ALL' || p.emailVerified === verifiedFilter;
      const matchesReplyTag = replyTagFilter === 'ALL' || p.replyTag === replyTagFilter;

      return matchesSearch && matchesStatus && matchesVerified && matchesReplyTag;
    });

    if (sortField) {
      return [...result].sort((a, b) => {
        if (sortField === 'company') {
          return sortOrder === 'asc'
            ? a.company.localeCompare(b.company)
            : b.company.localeCompare(a.company);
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
  }, [prospects, searchTerm, statusFilter, verifiedFilter, replyTagFilter, sortField, sortOrder]);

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
  const kanbanColumns: { title: string; statuses: ProspectStatus[] }[] = [
    { title: 'New', statuses: ['New'] },
    { title: 'Verified', statuses: ['Verified'] },
    { title: 'Emailed', statuses: ['Email 1 sent', 'Follow-up 1', 'Follow-up 2'] },
    { title: 'Replied', statuses: ['Reply received', 'Audit sent'] },
    { title: 'Call booked', statuses: ['Call booked'] },
    { title: 'Won', statuses: ['Won'] },
    { title: 'Lost or suppressed', statuses: ['Lost', 'Suppressed'] },
  ];

  const filters = (
    <>
      <FilterSelect label="Status" value={statusFilter} onChange={setStatusFilter} options={STATUS_OPTIONS} />
      <FilterSelect label="Email check" value={verifiedFilter} onChange={setVerifiedFilter} options={VERIFIED_OPTIONS} />
      <FilterSelect label="Reply" value={replyTagFilter} onChange={setReplyTagFilter} options={REPLY_OPTIONS} />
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
            placeholder="Company, city or email"
            aria-label="Search prospects"
            className="h-11 w-full rounded-xl border border-line bg-surface pl-9 pr-3 text-xs text-primary placeholder:text-secondary"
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
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-brand px-4 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50"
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
            className="rounded-3xl border border-black/10 dark:border-white/10 bg-white/95 dark:bg-surface/90 shadow-sm backdrop-blur-xl"
          >
            {/* Table Header Mini-Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-black/5 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {totalFiltered} {totalFiltered === 1 ? 'Prospect' : 'Prospects'}
                </span>
                {hasActiveFilters && (
                  <span className="rounded-full bg-brand/10 text-brand-ink px-2 py-0.5 text-[11px] font-bold">
                    Filtered
                  </span>
                )}
                {sortField && (
                  <span className="rounded-full bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300 px-2 py-0.5 text-[11px] font-mono font-medium">
                    Sorted: {sortField} ({sortOrder})
                  </span>
                )}
                {totalFiltered > 0 && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">&bull;</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
                      Page <span className="font-bold text-slate-900 dark:text-white font-mono">{safePage}</span> of{' '}
                      <span className="font-bold text-slate-900 dark:text-white font-mono">{totalPages}</span>
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center space-x-3 text-xs font-semibold hidden md:flex">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-slate-600 dark:text-slate-400">{verifiedCount} Verified</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-purple-500" />
                  <span className="text-slate-600 dark:text-slate-400">{callsCount} Calls</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-teal-400" />
                  <span className="text-slate-600 dark:text-slate-400">{positiveCount} Positive</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="text-slate-600 dark:text-slate-400">{wonCount} Won</span>
                </span>
              </div>
            </div>

            {/* Table Container */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm text-slate-700 dark:text-slate-300">
                <thead className="border-b border-slate-200 dark:border-white/10 bg-slate-50/90 dark:bg-white/[0.03] text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 select-none">
                  <tr>
                    {/* Company Column Header */}
                    <th
                      onClick={() => toggleSort('company')}
                      className="py-2.5 pl-4 pr-3 cursor-pointer hover:text-slate-900 dark:hover:text-white transition group min-w-[190px]"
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
                      <span>Business Email</span>
                    </th>

                    {/* Status */}
                    <th
                      onClick={() => toggleSort('status')}
                      className="px-3 py-2.5 cursor-pointer hover:text-slate-900 dark:hover:text-white transition group min-w-[150px]"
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
                      className="px-3 py-2.5 cursor-pointer hover:text-slate-900 dark:hover:text-white transition group min-w-[150px]"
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
                      className="px-3 py-2.5 cursor-pointer hover:text-slate-900 dark:hover:text-white transition group min-w-[120px]"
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
                    <th className="sticky right-0 z-20 bg-slate-50/95 dark:bg-surface/95 backdrop-blur-md py-2.5 pl-2.5 pr-4 text-right font-bold shadow-[-8px_0_12px_-4px_rgba(0,0,0,0.06)] dark:shadow-[-8px_0_12px_-4px_rgba(0,0,0,0.4)] min-w-[96px]">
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
                          <h4 className="font-bold text-slate-900 dark:text-white text-base">{hasActiveFilters ? 'Nothing matches' : 'No prospects yet'}</h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
                            {hasActiveFilters ? 'Clear the search and filters to see every prospect.' : 'Add your first one, or import a spreadsheet.'}
                          </p>
                          {hasActiveFilters && (
                            <button
                              onClick={handleResetFilters}
                              className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-brand to-brand shadow-md hover:opacity-95 transition"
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
                          className={`hover:bg-slate-50/90 dark:hover:bg-white/[0.025] transition-colors ${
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
                                    className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm hover:text-brand-ink transition-colors text-left truncate flex items-center group/lead"
                                    title="Click to edit prospect"
                                  >
                                    <span className="truncate">{p.company}</span>
                                    <Edit2 className="h-3 w-3 ml-1 opacity-0 group-hover/lead:opacity-100 text-brand-ink transition-opacity shrink-0" />
                                  </button>

                                  {p.website && (
                                    <a
                                      href={p.website.startsWith('http') ? p.website : `https://${p.website}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-slate-400 hover:text-brand-ink p-0.5 rounded-md hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0"
                                      title={`Visit ${p.website}`}
                                    >
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  )}
                                </div>

                                <div className="flex items-center space-x-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  <span className="flex items-center gap-1 truncate">
                                    <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                                    <span>{p.city || 'N/A'}{p.state ? `, ${p.state}` : ''}</span>
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Business Email & Verification */}
                          <td className="px-3 py-2.5">
                            <div className="flex items-center space-x-1.5">
                              <span className="font-mono text-slate-800 dark:text-slate-200 text-xs font-semibold truncate max-w-[150px]">
                                {p.businessEmail}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopyEmail(p.businessEmail, p.id)}
                                className="text-slate-400 hover:text-brand-ink p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/5 transition"
                                title="Copy Email"
                              >
                                {copiedId === p.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>
                              {copiedId === p.id && (
                                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold animate-pulse">Copied!</span>
                              )}
                            </div>

                            <div className="mt-1">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                                  p.emailVerified === 'Yes'
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                    : p.emailVerified === 'No'
                                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                    : 'border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400'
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
                          </td>

                          {/* Custom Inline Pipeline Status Dropdown (Portal Powered) */}
                          <td className="px-3 py-2.5">
                            <StatusCellDropdown
                              status={p.status}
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
                                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                                        : isDueToday
                                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 shadow-[0_0_10px_rgba(245,158,11,0.2)]'
                                        : isTomorrow
                                        ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30'
                                        : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-white/10'
                                    }`}
                                  >
                                    <Calendar className="h-3 w-3 shrink-0" />
                                    <span className="font-mono text-[11px] font-semibold">{formatDisplayDate(p.nextFollowUp)}</span>
                                  </span>
                                </div>

                                {dateStatus?.label && (
                                  <div className="flex items-center gap-1 pl-1">
                                    <span
                                      className={`text-[10px] font-mono font-extrabold uppercase tracking-wide flex items-center gap-1 ${
                                        isOverdue
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : isDueToday
                                          ? 'text-amber-600 dark:text-amber-400'
                                          : isTomorrow
                                          ? 'text-sky-600 dark:text-sky-400'
                                          : 'text-indigo-600 dark:text-indigo-400'
                                      }`}
                                    >
                                      {(isDueToday || isOverdue) && (
                                        <span
                                          className={`h-1.5 w-1.5 rounded-full shrink-0 animate-pulse ${
                                            isOverdue ? 'bg-rose-500' : 'bg-amber-500'
                                          }`}
                                        />
                                      )}
                                      {dateStatus.label}
                                    </span>
                                  </div>
                                )}

                                {p.lastContact && (
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono flex items-center gap-1 pl-1" title={`Last contact date: ${p.lastContact}`}>
                                    <Clock className="h-2.5 w-2.5 shrink-0" />
                                    <span>Last: {formatDisplayDate(p.lastContact)}</span>
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="flex flex-col">
                                <span className="text-slate-400 dark:text-slate-500 text-xs italic font-sans">
                                  No follow-up
                                </span>
                                {p.lastContact && (
                                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono flex items-center gap-1 mt-0.5" title={`Last contact date: ${p.lastContact}`}>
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
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-black/5 dark:bg-white/5 text-slate-800 dark:text-slate-200 border border-black/5 dark:border-white/10">
                                {p.mapsRank ? `#${p.mapsRank.replace(/^#/, '')}` : 'Rank not checked'}
                              </span>
                            </div>

                            <div className="flex items-center space-x-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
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
                            <p className="text-xs text-slate-600 dark:text-slate-300 truncate font-normal leading-relaxed" title={p.gap || ''}>
                              {p.gap || <span className="text-slate-400 italic">No observation</span>}
                            </p>
                            {p.screenshotLink && (
                              <a
                                href={p.screenshotLink}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[11px] text-brand-ink hover:underline inline-flex items-center gap-1 mt-0.5 font-semibold"
                              >
                                <span>View Proof</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            )}
                          </td>

                          {/* Actions (Sticky Right Column) */}
                          <td className="sticky right-0 z-10 bg-white/95 dark:bg-surface/95 backdrop-blur-md py-2.5 pl-2.5 pr-4 text-right shadow-[-8px_0_12px_-4px_rgba(0,0,0,0.06)] dark:shadow-[-8px_0_12px_-4px_rgba(0,0,0,0.4)]">
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                type="button"
                                onClick={() => onEditProspect(p)}
                                className="inline-flex items-center space-x-1 rounded-xl px-2.5 py-1 text-xs font-bold text-brand-ink bg-brand/10 dark:bg-brand-ink/10 hover:bg-brand/20 dark:hover:bg-brand-ink/20 border border-brand/20 dark:border-brand-ink/20 transition active:scale-95"
                                title="Edit Prospect"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                                <span className="sr-only">Edit {p.company}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteWithConfirm(p)}
                                className="inline-flex items-center space-x-1 rounded-xl px-2.5 py-1 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 transition active:scale-95"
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
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-5 py-3.5 border-t border-black/5 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] text-xs text-slate-500 dark:text-slate-400">
              {/* Left: Range and Per-page select */}
              <div className="flex flex-wrap items-center gap-3.5 w-full sm:w-auto justify-between sm:justify-start">
                <div className="flex items-center space-x-1.5">
                  <span>Showing</span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">
                    {startDisplay}–{endIndex}
                  </span>
                  <span>of</span>
                  <span className="font-bold text-slate-900 dark:text-white font-mono">
                    {totalFiltered}
                  </span>
                  <span>records</span>
                  {totalFiltered < total && (
                    <span className="text-[11px] text-slate-400 hidden lg:inline">
                      (from {total} total)
                    </span>
                  )}
                </div>

                <div className="flex items-center space-x-2 pl-3 border-l border-slate-200 dark:border-white/10">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">Rows:</span>
                  <PageSizeDropdown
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
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-surface-raised hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition text-slate-700 dark:text-slate-300"
                  title="First Page"
                >
                  <ChevronsLeft className="h-4 w-4" />
                </button>

                {/* Prev Page */}
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-surface-raised hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition text-slate-700 dark:text-slate-300"
                  title="Previous Page"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                {/* Page Number Buttons */}
                <div className="hidden sm:flex items-center space-x-1">
                  {pageNumbers.map((num, idx) => {
                    if (typeof num === 'string') {
                      return (
                        <span key={`ellipsis-${idx}`} className="px-2 py-1 text-xs text-slate-400 font-mono select-none">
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
                        className={`min-w-[28px] h-7 px-2 rounded-lg text-xs font-mono font-bold transition ${
                          isActive
                            ? 'bg-gradient-to-r from-brand to-brand text-white shadow-sm'
                            : 'border border-transparent hover:border-slate-200 dark:hover:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>

                {/* Mobile View Page Indicator */}
                <span className="sm:hidden text-xs font-mono font-bold px-2 text-slate-700 dark:text-slate-300">
                  {safePage} / {totalPages}
                </span>

                {/* Next Page */}
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-surface-raised hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition text-slate-700 dark:text-slate-300"
                  title="Next Page"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                {/* Last Page */}
                <button
                  type="button"
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={safePage >= totalPages}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-surface-raised hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed transition text-slate-700 dark:text-slate-300"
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
            {kanbanColumns.map((col) => {
              const colProspects = filteredAndSorted.filter((p) => col.statuses.includes(p.status));

              return (
                <div
                  key={col.title}
                  className="flex w-72 shrink-0 flex-col rounded-2xl border border-line bg-surface p-3.5"
                >
                  <div className="flex items-center justify-between border-b border-black/5 dark:border-white/10 pb-3 mb-3.5">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">{col.title}</h4>
                    <span className="rounded-full bg-slate-200 dark:bg-white/10 px-2.5 py-0.5 text-xs font-bold text-slate-700 dark:text-slate-300 font-mono">
                      {colProspects.length}
                    </span>
                  </div>

                  <div className="space-y-3 flex-1">
                    {colProspects.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-white/10 rounded-2xl">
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
                            className={`rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-black/50 p-4 shadow-sm hover:shadow-md hover:border-brand/40 transition-all ${
                              isOverdue ? 'border-l-4 border-l-rose-500' : isDueToday ? 'border-l-4 border-l-amber-500' : ''
                            }`}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex-1 mr-2">
                                <button
                                  type="button"
                                  onClick={() => onEditProspect(p)}
                                  className="font-bold text-sm text-slate-900 dark:text-white leading-snug hover:text-brand-ink text-left transition"
                                  title="Click to edit prospect"
                                >
                                  {p.company}
                                </button>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                  {p.city}, {p.state}
                                </p>
                              </div>
                              <div className="flex items-center space-x-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onEditProspect(p)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-brand-ink hover:bg-slate-100 dark:hover:bg-white/10 transition"
                                  title="Edit Prospect"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteWithConfirm(p)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition"
                                  title="Delete Prospect"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {p.gap && (
                              <p className="text-xs text-slate-600 dark:text-slate-300 mt-2.5 bg-slate-50 dark:bg-white/[0.03] p-2.5 rounded-xl border border-slate-100 dark:border-white/5 line-clamp-2">
                                {p.gap}
                              </p>
                            )}

                            <div className="mt-3.5 flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-white/5 text-xs">
                              <span className="text-slate-500 dark:text-slate-400 font-mono truncate max-w-[140px]">
                                {p.businessEmail}
                              </span>
                              {p.nextFollowUp && (
                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[13px] font-bold ${
                                    isOverdue
                                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30'
                                      : isDueToday
                                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30'
                                      : isTomorrow
                                      ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30'
                                      : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10'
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
