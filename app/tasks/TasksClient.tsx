'use client';

import { AskCopilot, Figures, PageHeader, primaryButton, quietButton, Tabs } from '@/components/ui/page';
import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, Plus, Trash2, Check, Search, Calendar, Clock, Download, CheckCircle2, X, Tag, ChevronDown, RotateCcw } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-hot-toast';
import { useScrollLock } from '@/lib/useScrollLock';
import { createDailyTask, toggleTaskComplete, deleteDailyTask, updateDailyTask } from '@/app/actions/taskActions';

interface TaskItem {
  _id?: string;
  id?: string;
  title: string;
  description?: string;
  category?: string;
  priority?: 'High' | 'Medium' | 'Low';
  completed: boolean;
  completedAt?: string | Date;
  dueDate?: string | Date;
  createdAt?: string | Date;
  type?: string;
}

interface TasksClientProps {
  initialTodayTasks: TaskItem[];
  initialHistory: TaskItem[];
  initialStats: {
    totalAll: number;
    totalCompleted: number;
    totalPending: number;
    completedToday: number;
    completionRate: number;
  };
}

const CATEGORIES = [
  'All',
  'Development',
  'Design',
  'Marketplace',
  'Client Work',
  'Finance',
  'Admin',
  'General',
];

interface PortalSelectOption {
  value: string;
  label: string;
  color?: string;
  icon?: string;
}

const CATEGORY_OPTIONS: PortalSelectOption[] = [
  { value: 'Development', label: 'Development', color: '#06B6D4' },
  { value: 'Design', label: 'Design', color: '#D2478A' },
  { value: 'Marketplace', label: 'Marketplace', color: '#8E6BD0' },
  { value: 'Client Work', label: 'Client Work', color: '#3B82F6' },
  { value: 'Finance', label: 'Finance', color: '#1A9A6C' },
  { value: 'Admin', label: 'Admin', color: '#64748B' },
  { value: 'General', label: 'General', color: '#BF7A10' },
];

const CATEGORY_FILTER_OPTIONS: PortalSelectOption[] = [
  { value: 'All', label: 'All Categories' },
  ...CATEGORY_OPTIONS,
];

const PRIORITY_OPTIONS: PortalSelectOption[] = [
  { value: 'High', label: 'High Priority', color: '#D94545' },
  { value: 'Medium', label: 'Medium Priority', color: '#BF7A10' },
  { value: 'Low', label: 'Low Priority', color: '#1A9A6C' },
];

const PRIORITY_FILTER_OPTIONS: PortalSelectOption[] = [
  { value: 'All', label: 'All Priorities' },
  { value: 'High', label: 'High Priority 🔴', color: '#D94545' },
  { value: 'Medium', label: 'Medium Priority 🟡', color: '#BF7A10' },
  { value: 'Low', label: 'Low Priority 🟢', color: '#1A9A6C' },
];

const STATUS_FILTER_OPTIONS: PortalSelectOption[] = [
  { value: 'all', label: 'All Statuses' },
  { value: 'completed', label: 'Completed Only', color: '#1A9A6C' },
  { value: 'pending', label: 'Open only', color: '#BF7A10' },
];

// ==========================================
// Universal React Portal Dropdown (Never Clipped)
// ==========================================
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
  minWidth = 180,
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
    const dropdownHeight = 260;
    const viewportHeight = window.innerHeight;
    const viewportWidth = window.innerWidth;

    const spaceBelow = viewportHeight - rect.bottom;
    const spaceAbove = rect.top;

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
    <div
      ref={menuRef}
      style={{
        position: 'fixed',
        top: coords.top !== undefined ? `${coords.top}px` : 'auto',
        bottom: coords.bottom !== undefined ? `${coords.bottom}px` : 'auto',
        left: `${coords.left}px`,
        width: `${coords.width}px`,
        zIndex: 999999,
      }}
      className={`animate-in fade-in-0 zoom-in-95 duration-150 ${className}`}
    >
      {children}
    </div>,
    document.body
  );
}

// Portal Select Component
interface PortalSelectProps {
  value: string;
  onChange: (val: string) => void;
  options: PortalSelectOption[];
  labelPrefix?: string;
  minWidth?: number;
  className?: string;
  size?: 'sm' | 'md';
}

function PortalSelect({
  value,
  onChange,
  options,
  labelPrefix,
  minWidth = 160,
  className = '',
  size = 'md',
}: PortalSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selectedOpt = options.find((o) => o.value === value) || options[0];

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-raised hover:border-brand/60 dark:hover:border-white/25 transition-all outline-none select-none ${
          size === 'sm' ? 'px-3 py-2 text-xs' : 'px-3.5 py-2 text-xs'
        } ${className}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {selectedOpt?.color && (
            <span
              className="w-2 h-2 rounded-full shrink-0 shadow-sm"
              style={{
                backgroundColor: selectedOpt.color,
              }}
            />
          )}
          {labelPrefix && <span className="text-secondary font-normal shrink-0">{labelPrefix}:</span>}
          <span className="font-heading font-semibold text-primary truncate">
            {selectedOpt?.label || value}
          </span>
        </div>
        <ChevronDown
          size={13}
          className={`text-secondary shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-brand-ink' : ''}`}
        />
      </button>

      <DropdownPortal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={triggerRef}
        minWidth={minWidth}
        className="rounded-2xl border border-line bg-surface p-1.5 shadow-xl "
      >
        {labelPrefix && (
          <div className="px-2.5 py-1 text-[13px] text-secondary border-b border-line mb-1">
            Select {labelPrefix}
          </div>
        )}
        <div className="max-h-60 overflow-y-auto custom-scrollbar space-y-0.5">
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
                className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-heading font-medium transition-colors text-left ${
                  isSelected
                    ? 'bg-brand/10 dark:bg-brand-ink/10 text-brand-ink font-bold'
                    : 'text-primary hover:bg-surface-raised'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {opt.color ? (
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor: opt.color,
                      }}
                    />
                  ) : null}
                  <span className="truncate">{opt.label}</span>
                </div>
                {isSelected && (
                  <Check size={13} className="shrink-0 text-brand-ink" />
                )}
              </button>
            );
          })}
        </div>
      </DropdownPortal>
    </>
  );
}

// Inline Priority Toggle Dropdown for Task Cards
interface InlinePriorityDropdownProps {
  currentPriority?: 'High' | 'Medium' | 'Low';
  onSelect: (priority: 'High' | 'Medium' | 'Low') => void;
  disabled?: boolean;
}

function InlinePriorityDropdown({
  currentPriority = 'Medium',
  onSelect,
  disabled = false,
}: InlinePriorityDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const getPriorityStyle = (p: string) => {
    switch (p) {
      case 'High':
        return 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30 hover:border-rose-500/60 ';
      case 'Medium':
        return 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30 hover:border-amber-500/60 ';
      case 'Low':
      default:
        return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:border-emerald-500/60 ';
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        className={`text-[13px] font-bold px-2 py-0.5 rounded-lg border shrink-0 transition-all flex items-center gap-1 cursor-pointer select-none ${getPriorityStyle(
          currentPriority
        )}`}
        title="Click to toggle priority"
      >
        <span>{currentPriority}</span>
        <ChevronDown size={10} className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      <DropdownPortal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        triggerRef={triggerRef}
        minWidth={135}
        className="rounded-xl border border-line bg-surface p-1 shadow-xl "
      >
        <div className="px-2 py-1 text-[13px] text-secondary border-b border-line mb-1">
          Set Priority
        </div>
        {PRIORITY_OPTIONS.map((opt) => {
          const isSelected = opt.value === currentPriority;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(opt.value as any);
                setIsOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-xs tabular-nums font-semibold transition-colors text-left ${
                isSelected
                  ? 'bg-brand/10 dark:bg-brand-ink/10 text-brand-ink'
                  : 'text-primary hover:bg-surface-raised'
              }`}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: opt.color }}
                />
                <span>{opt.label}</span>
              </div>
              {isSelected && <Check size={11} className="text-brand-ink" />}
            </button>
          );
        })}
      </DropdownPortal>
    </>
  );
}


export default function TasksClient({
  initialTodayTasks,
  initialHistory,
  initialStats,
}: TasksClientProps) {
  const [activeTab, setActiveTab] = useState<'today' | 'history'>('today');
  const [todayTasks, setTodayTasks] = useState<TaskItem[]>(initialTodayTasks || []);
  const [historyTasks, setHistoryTasks] = useState<TaskItem[]>(initialHistory || []);
  const [stats, setStats] = useState(initialStats);

  // Also after the Copilot added or finished a task.
  useEffect(() => {
    setTodayTasks(initialTodayTasks || []);
    setHistoryTasks(initialHistory || []);
    setStats(initialStats);
  }, [initialTodayTasks, initialHistory, initialStats]);
  
  // Search and filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'pending'>('all');

  // Real-time Priority Change
  const handleUpdatePriority = async (task: TaskItem, newPriority: 'High' | 'Medium' | 'Low') => {
    const taskId = (task.id || task._id)?.toString() || '';
    if (!taskId) return;

    const updateItem = (item: TaskItem): TaskItem => {
      const id = (item.id || item._id)?.toString();
      if (id === taskId) {
        return { ...item, priority: newPriority };
      }
      return item;
    };

    setTodayTasks((prev) => prev.map(updateItem));
    setHistoryTasks((prev) => prev.map(updateItem));
    toast.success(`Priority updated to ${newPriority}`);

    try {
      if (!taskId.startsWith('temp_') && !taskId.startsWith('proj_') && !taskId.startsWith('mptask_')) {
        await updateDailyTask(taskId, { priority: newPriority });
      }
    } catch {
      toast.error('Failed to sync priority change');
    }
  };

  // Quick inline add
  const [quickTitle, setQuickTitle] = useState('');
  const [quickCategory, setQuickCategory] = useState('General');
  const [quickPriority, setQuickPriority] = useState<'High' | 'Medium' | 'Low'>('Medium');
  const [isSubmittingQuick, setIsSubmittingQuick] = useState(false);

  // Modal full task creator
  const [isModalOpen, setIsModalOpen] = useState(false);
  useScrollLock(isModalOpen);
  const [modalForm, setModalForm] = useState({
    title: '',
    description: '',
    category: 'General',
    priority: 'Medium' as 'High' | 'Medium' | 'Low',
    dueDate: new Date().toISOString().split('T')[0],
  });
  const [isSubmittingModal, setIsSubmittingModal] = useState(false);

  // Quick Inline Add Task
  const handleQuickAdd = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!quickTitle.trim() || isSubmittingQuick) return;

    const titleToAdd = quickTitle.trim();
    setQuickTitle('');
    setIsSubmittingQuick(true);

    const tempId = `temp_${Date.now()}`;
    const optimisticTask: TaskItem = {
      id: tempId,
      _id: tempId,
      title: titleToAdd,
      category: quickCategory,
      priority: quickPriority,
      completed: false,
      createdAt: new Date().toISOString(),
      dueDate: new Date().toISOString(),
      type: 'Todo',
    };

    setTodayTasks((prev) => [optimisticTask, ...prev]);
    setHistoryTasks((prev) => [optimisticTask, ...prev]);
    setStats((prev) => ({
      ...prev,
      totalAll: prev.totalAll + 1,
      totalPending: prev.totalPending + 1,
      completionRate: Math.round((prev.totalCompleted / (prev.totalAll + 1)) * 100),
    }));

    try {
      const res = await createDailyTask({
        title: titleToAdd,
        category: quickCategory,
        priority: quickPriority,
      });

      if (res.success && res.data) {
        const serverTask = res.data;
        const replaceId = (list: TaskItem[]) =>
          list.map((t) => (t.id === tempId || t._id === tempId ? { ...serverTask, id: serverTask._id } : t));

        setTodayTasks(replaceId);
        setHistoryTasks(replaceId);
        toast.success('Task added to Today\'s Focus!');
      } else {
        toast.error(res.error || 'Failed to create task');
        // Rollback
        setTodayTasks((prev) => prev.filter((t) => t.id !== tempId && t._id !== tempId));
        setHistoryTasks((prev) => prev.filter((t) => t.id !== tempId && t._id !== tempId));
      }
    } catch {
      toast.error('Network error creating task');
    } finally {
      setIsSubmittingQuick(false);
    }
  };

  // Full Modal Add Task
  const handleModalAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalForm.title.trim() || isSubmittingModal) return;

    setIsSubmittingModal(true);
    try {
      const res = await createDailyTask({
        title: modalForm.title.trim(),
        description: modalForm.description.trim(),
        category: modalForm.category,
        priority: modalForm.priority,
        dueDate: modalForm.dueDate,
      });

      if (res.success && res.data) {
        const newTask = { ...res.data, id: res.data._id };
        setTodayTasks((prev) => [newTask, ...prev]);
        setHistoryTasks((prev) => [newTask, ...prev]);
        setStats((prev) => ({
          ...prev,
          totalAll: prev.totalAll + 1,
          totalPending: prev.totalPending + 1,
          completionRate: Math.round((prev.totalCompleted / (prev.totalAll + 1)) * 100),
        }));

        toast.success('Task created successfully!');
        setIsModalOpen(false);
        setModalForm({
          title: '',
          description: '',
          category: 'General',
          priority: 'Medium',
          dueDate: new Date().toISOString().split('T')[0],
        });
      } else {
        toast.error(res.error || 'Failed to create task');
      }
    } catch {
      toast.error('Network error creating task');
    } finally {
      setIsSubmittingModal(false);
    }
  };

  // Toggle Completion
  const handleToggle = async (task: TaskItem) => {
    const taskId = (task.id || task._id)?.toString() || '';
    const nextCompleted = !task.completed;
    const nowIso = new Date().toISOString();

    const updateItem = (item: TaskItem): TaskItem => {
      const id = (item.id || item._id)?.toString();
      if (id === taskId) {
        return {
          ...item,
          completed: nextCompleted,
          completedAt: nextCompleted ? nowIso : undefined,
        };
      }
      return item;
    };

    setTodayTasks((prev) => prev.map(updateItem));
    setHistoryTasks((prev) => prev.map(updateItem));

    // Update stats
    setStats((prev) => {
      const completedDiff = nextCompleted ? 1 : -1;
      const newCompleted = Math.max(0, prev.totalCompleted + completedDiff);
      const newPending = Math.max(0, prev.totalPending - completedDiff);
      const newCompletedToday = Math.max(0, prev.completedToday + completedDiff);
      return {
        ...prev,
        totalCompleted: newCompleted,
        totalPending: newPending,
        completedToday: newCompletedToday,
        completionRate: prev.totalAll > 0 ? Math.round((newCompleted / prev.totalAll) * 100) : 0,
      };
    });

    if (nextCompleted) {
      toast.success('Task completed! Logged in work history.', { icon: '✨' });
    } else {
      toast('Task opened again', { icon: '↩️' });
    }

    try {
      if (!taskId.startsWith('temp_') && !taskId.startsWith('proj_') && !taskId.startsWith('mptask_')) {
        await toggleTaskComplete(taskId, nextCompleted);
      }
    } catch {
      toast.error('Failed to sync completion status');
    }
  };

  // Delete Task
  const handleDelete = async (taskId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    
    setTodayTasks((prev) => prev.filter((t) => (t.id || t._id)?.toString() !== taskId));
    setHistoryTasks((prev) => prev.filter((t) => (t.id || t._id)?.toString() !== taskId));
    toast.success('Task removed');

    try {
      if (!taskId.startsWith('temp_') && !taskId.startsWith('proj_') && !taskId.startsWith('mptask_')) {
        await deleteDailyTask(taskId);
      }
    } catch {
      toast.error('Failed to delete task from server');
    }
  };

  // Export Work Log to CSV
  const handleExportCSV = () => {
    if (historyTasks.length === 0) {
      toast.error('No tasks to export');
      return;
    }

    const headers = ['Title', 'Description', 'Category', 'Priority', 'Status', 'Completed Date', 'Created Date'];
    const rows = historyTasks.map((t) => [
      `"${(t.title || '').replace(/"/g, '""')}"`,
      `"${(t.description || '').replace(/"/g, '""')}"`,
      `"${t.category || 'General'}"`,
      `"${t.priority || 'Medium'}"`,
      t.completed ? 'Completed' : 'In-Flight',
      t.completedAt ? `"${new Date(t.completedAt).toLocaleString()}"` : '""',
      t.createdAt ? `"${new Date(t.createdAt).toLocaleString()}"` : '""',
    ]);

    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `injaazh-work-log-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Work log CSV exported successfully!');
  };

  // Filtered History for Lifetime Log
  const filteredHistory = useMemo(() => {
    return historyTasks.filter((task) => {
      // Category filter
      if (selectedCategory !== 'All' && task.category !== selectedCategory) {
        return false;
      }
      // Priority filter
      if (priorityFilter !== 'All' && task.priority !== priorityFilter) {
        return false;
      }
      // Status filter
      if (statusFilter === 'completed' && !task.completed) return false;
      if (statusFilter === 'pending' && task.completed) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const titleMatch = (task.title || '').toLowerCase().includes(q);
        const descMatch = (task.description || '').toLowerCase().includes(q);
        const catMatch = (task.category || '').toLowerCase().includes(q);
        if (!titleMatch && !descMatch && !catMatch) return false;
      }

      return true;
    });
  }, [historyTasks, selectedCategory, priorityFilter, statusFilter, searchQuery]);

  // Group History by Date
  const groupedHistory = useMemo(() => {
    const groups: { [dateLabel: string]: TaskItem[] } = {};

    filteredHistory.forEach((task) => {
      const dateToUse = task.completedAt || task.createdAt || new Date();
      const d = new Date(dateToUse);
      const today = new Date();
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      let label = d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      if (d.toDateString() === today.toDateString()) {
        label = `Today (${label})`;
      } else if (d.toDateString() === yesterday.toDateString()) {
        label = `Yesterday (${label})`;
      }

      if (!groups[label]) groups[label] = [];
      groups[label].push(task);
    });

    return groups;
  }, [filteredHistory]);

  // Today's Focus active vs completed
  const activeTodayTasks = todayTasks.filter((t) => !t.completed);
  const completedTodayTasks = todayTasks.filter((t) => t.completed);
  const highPriorityToday = todayTasks.filter((t) => !t.completed && t.priority === 'High');
  const todayProgress = todayTasks.length > 0 
    ? Math.round((completedTodayTasks.length / todayTasks.length) * 100) 
    : 0;

  return (
    <div className="text-primary">

      <div className="mx-auto w-full max-w-[1600px] space-y-5">
        
        {/* ========================================================================= */}
        {/* EXECUTIVE HEADER & LIVE TELEMETRY BAR (MATCHING DASHBOARD & PROJECTS) */}
        {/* ========================================================================= */}
        <PageHeader title="Tasks" note="Today's list and everything done before">
          <button type="button" onClick={handleExportCSV} className={quietButton}><Download className="h-4 w-4" /> Export</button>
          <AskCopilot prompt="Review my today tasks and suggest priority focus order" />
          <button type="button" onClick={() => setIsModalOpen(true)} className={primaryButton}><Plus className="h-4 w-4" /> New task</button>
        </PageHeader>

        {/* ========================================================================= */}
        {/* EXECUTIVE WORK TELEMETRY KPI CARDS (DASHBOARD MATCHING 6-GRID) */}
        {/* ========================================================================= */}
        <Figures
          items={[
            { label: 'To do today', value: activeTodayTasks.length, note: highPriorityToday.length ? `${highPriorityToday.length} high priority` : 'None high priority', onClick: () => setActiveTab('today') },
            { label: 'Done today', value: stats.completedToday, onClick: () => setActiveTab('today') },
            { label: 'Open in total', value: stats.totalPending, onClick: () => { setActiveTab('history'); setStatusFilter('pending'); }, active: activeTab === 'history' && statusFilter === 'pending' },
            { label: 'Done in total', value: stats.totalCompleted, note: `${stats.completionRate}% of ${stats.totalAll}`, onClick: () => { setActiveTab('history'); setStatusFilter('completed'); }, active: activeTab === 'history' && statusFilter === 'completed' },
          ]}
        />

        {/* ========================================================================= */}
        {/* VIEW SELECTOR & MAIN CONTROLS */}
        {/* ========================================================================= */}
        <Tabs
          label="Tasks"
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { id: 'today', label: 'Today', count: todayTasks.length },
            { id: 'history', label: 'All work', count: historyTasks.length },
          ]}
        />

        {/* ========================================================================= */}
        {/* TAB 1: TODAY'S SPRINT FOCUS (REALTIME TO-DO LIST) */}
        {/* ========================================================================= */}
        {activeTab === 'today' && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Quick Add Form Banner */}
            <div className="p-4 md:p-5 rounded-2xl bg-surface border border-line shadow-md dark:shadow-xl relative overflow-hidden">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-brand dark:bg-brand-ink " />
                  <h3 className="text-xs font-heading font-bold text-primary">
                    Add a task
                  </h3>
                </div>
                {todayTasks.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs tabular-nums text-secondary">
                      {completedTodayTasks.length}/{todayTasks.length} Done ({todayProgress}%)
                    </span>
                    <div className="w-24 h-1.5 bg-black/10 dark:bg-white/10 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-brand transition-all duration-500"
                        style={{ width: `${todayProgress}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <form onSubmit={handleQuickAdd} className="flex flex-col sm:flex-row items-center gap-2">
                <input
                  type="text"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="What do you need to do today?"
                  className="flex-1 w-full bg-surface-raised border border-line focus:border-brand rounded-xl px-4 py-2.5 text-xs text-primary placeholder:text-secondary outline-none transition-colors"
                />

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <PortalSelect
                    value={quickCategory}
                    onChange={(val) => setQuickCategory(val)}
                    options={CATEGORY_OPTIONS}
                    labelPrefix="Cat"
                    minWidth={165}
                    size="sm"
                  />

                  <PortalSelect
                    value={quickPriority}
                    onChange={(val) => setQuickPriority(val as any)}
                    options={PRIORITY_OPTIONS}
                    labelPrefix="Pri"
                    minWidth={145}
                    size="sm"
                  />

                  <button
                    type="submit"
                    disabled={!quickTitle.trim() || isSubmittingQuick}
                    className="px-4 py-2 rounded-xl bg-brand hover:brightness-110 disabled:opacity-40 text-white text-xs font-heading font-bold transition-all shrink-0 flex items-center gap-1.5"
                  >
                    <Plus size={14} />
                    <span>Add Task</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Today's Two-Column Layout: Active vs Completed */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Active Tasks Column */}
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-sm font-heading font-bold text-primary flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-brand dark:bg-brand-ink" />
                    To do ({activeTodayTasks.length})
                  </h3>
                </div>

                <div className="space-y-2.5">
                  {activeTodayTasks.length > 0 ? (
                    activeTodayTasks.map((task) => {
                      const taskId = (task.id || task._id)?.toString() || '';
                      return (
                        <motion.div
                          key={taskId}
                          layout
                          initial={{ opacity: 0, scale: 0.98 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.95 }}
                          className="p-3.5 rounded-2xl bg-surface border border-line hover:border-brand/50 transition-all flex items-start gap-3 group shadow-sm"
                        >
                          {/* Complete Checkbox Button */}
                          <button
                            type="button"
                            onClick={() => handleToggle(task)}
                            className="w-5 h-5 mt-0.5 rounded-md border border-line hover:border-brand dark:hover:border-brand-ink hover:bg-brand/10 dark:hover:bg-brand-ink/10 flex items-center justify-center shrink-0 transition-all text-transparent hover:text-primary/60"
                            title="Mark as Completed"
                          >
                            <Check size={12} strokeWidth={3} />
                          </button>

                          {/* Content */}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs md:text-sm font-heading font-semibold text-primary group-hover:text-brand-ink transition-colors leading-snug">
                                {task.title}
                              </p>
                              <InlinePriorityDropdown
                                currentPriority={task.priority || 'Medium'}
                                onSelect={(p) => handleUpdatePriority(task, p)}
                              />
                            </div>

                            {task.description && (
                              <p className="text-xs text-secondary font-sans mt-1 line-clamp-2">
                                {task.description}
                              </p>
                            )}

                            <div className="flex items-center gap-3 mt-2 text-[13px] text-secondary">
                              <span className="flex items-center gap-1 text-secondary">
                                <Tag size={10} /> {task.category || 'General'}
                              </span>
                              {task.createdAt && (
                                <span className="flex items-center gap-1 text-secondary">
                                  <Clock size={10} /> {new Date(task.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={(e) => handleDelete(taskId, e)}
                            className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg hover:bg-rose-500/10 text-secondary hover:text-rose-500 dark:hover:text-rose-400 transition-all shrink-0"
                            title="Delete Task"
                          >
                            <Trash2 size={13} />
                          </button>
                        </motion.div>
                      );
                    })
                  ) : (
                    <div className="text-center py-10 bg-surface rounded-2xl border border-line flex flex-col items-center justify-center p-6 shadow-sm">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-700 dark:text-emerald-300 mb-2">
                        <CheckCircle2 size={20} />
                      </div>
                      <p className="text-sm font-heading font-bold text-primary mb-1">Nothing left to do</p>
                      <p className="text-xs font-sans text-secondary max-w-[240px] leading-relaxed">
                        All planned focus tasks for today are completed. Add a new task above to keep building momentum.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Completed Today Column */}
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-sm font-heading font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 size={14} />
                    Done today ({completedTodayTasks.length})
                  </h3>
                </div>

                <div className="space-y-2.5">
                  {completedTodayTasks.length > 0 ? (
                    completedTodayTasks.map((task) => {
                      const taskId = (task.id || task._id)?.toString() || '';
                      return (
                        <motion.div
                          key={taskId}
                          layout
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="p-3.5 rounded-2xl bg-surface-raised border border-line opacity-90 hover:opacity-100 transition-all flex items-start gap-3 group"
                        >
                          {/* Completed Green Badge Button */}
                          <button
                            type="button"
                            onClick={() => handleToggle(task)}
                            className="w-5 h-5 mt-0.5 rounded-md bg-emerald-500 text-white dark:text-black flex items-center justify-center shrink-0 transition-all"
                            title="Click to re-open task"
                          >
                            <Check size={12} strokeWidth={3} />
                          </button>

                          {/* Content */}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs md:text-sm font-heading font-semibold text-secondary line-through">
                              {task.title}
                            </p>

                            <div className="flex items-center gap-3 mt-1.5 text-[13px] text-emerald-600 dark:text-emerald-400/80">
                              <span className="flex items-center gap-1">
                                <CheckCircle2 size={10} /> Finished at{' '}
                                {task.completedAt
                                  ? new Date(task.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                  : 'Today'}
                              </span>
                              <span className="text-secondary">• {task.category || 'General'}</span>
                            </div>
                          </div>

                          {/* Re-open / Delete */}
                          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
                            <button
                              type="button"
                              onClick={() => handleToggle(task)}
                              className="p-1.5 rounded-lg hover:bg-surface-raised text-secondary hover:text-primary transition-colors"
                              title="Re-open task"
                            >
                              <RotateCcw size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDelete(taskId, e)}
                              className="p-1.5 rounded-lg hover:bg-rose-500/10 text-secondary hover:text-rose-500 dark:hover:text-rose-400 transition-colors"
                              title="Delete task"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </motion.div>
                      );
                    })
                  ) : (
                    <div className="text-center py-10 bg-surface-raised rounded-2xl border border-line flex flex-col items-center justify-center p-6">
                      <div className="w-10 h-10 rounded-xl bg-surface-raised border border-line flex items-center justify-center text-secondary mb-2">
                        <Clock size={20} />
                      </div>
                      <p className="text-sm font-heading font-bold text-primary mb-1">No Completed Tasks Yet</p>
                      <p className="text-xs font-sans text-secondary max-w-[240px] leading-relaxed">
                        Tick a task to move it here.
                      </p>
                    </div>
                  )}
                </div>
              </div>

            </div>
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* TAB 2: LIFETIME WORK HISTORY & LOG (আজ পর্যন্ত করা সব কাজের হিস্ট্রি) */}
        {/* ========================================================================= */}
        {activeTab === 'history' && (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* Search & Filter Controls */}
            <div className="p-4 rounded-2xl bg-surface border border-line flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3 shadow-sm">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-[220px]">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search work history by title, description or tag..."
                  className="w-full bg-surface-raised border border-line focus:border-brand rounded-xl pl-9 pr-4 py-2 text-xs text-primary placeholder:text-secondary outline-none transition-colors"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-primary"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Portal Dropdown Filters */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Category Portal Filter */}
                <PortalSelect
                  value={selectedCategory}
                  onChange={(val) => setSelectedCategory(val)}
                  options={CATEGORY_FILTER_OPTIONS}
                  labelPrefix="Category"
                  minWidth={175}
                  size="sm"
                />

                {/* Priority Portal Filter */}
                <PortalSelect
                  value={priorityFilter}
                  onChange={(val) => setPriorityFilter(val)}
                  options={PRIORITY_FILTER_OPTIONS}
                  labelPrefix="Priority"
                  minWidth={160}
                  size="sm"
                />

                {/* Status Portal Filter */}
                <PortalSelect
                  value={statusFilter}
                  onChange={(val) => setStatusFilter(val as any)}
                  options={STATUS_FILTER_OPTIONS}
                  labelPrefix="Status"
                  minWidth={160}
                  size="sm"
                />

                {/* Reset Filters Button */}
                {(searchQuery || selectedCategory !== 'All' || priorityFilter !== 'All' || statusFilter !== 'all') && (
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setPriorityFilter('All');
                      setStatusFilter('all');
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-heading font-semibold transition-colors flex items-center gap-1.5"
                    title="Reset all filters"
                  >
                    <RotateCcw size={12} />
                    <span>Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-heading font-bold whitespace-nowrap transition-all ${
                    selectedCategory === cat
                      ? 'bg-brand text-white shadow-md'
                      : 'bg-surface text-secondary hover:text-primary border border-line hover:border-black/20 dark:hover:border-white/20'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Grouped Chronological Work Log Timeline */}
            <div className="space-y-6">
              {Object.keys(groupedHistory).length > 0 ? (
                Object.entries(groupedHistory).map(([dateLabel, items]) => (
                  <div key={dateLabel} className="space-y-3">
                    {/* Date Header Stamp */}
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-brand/10 border border-brand/30 text-brand-ink text-xs tabular-nums font-bold">
                        <Calendar size={12} />
                        <span>{dateLabel}</span>
                      </div>
                      <div className="flex-1 h-[1px] bg-black/10 dark:bg-white/10" />
                      <span className="text-[13px] text-secondary">
                        {items.length} task{items.length > 1 ? 's' : ''}
                      </span>
                    </div>

                    {/* Tasks in Date Group */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {items.map((task) => {
                        const taskId = (task.id || task._id)?.toString() || '';
                        const isDone = !!task.completed;

                        return (
                          <div
                            key={taskId}
                            className={`p-4 rounded-2xl border transition-all relative overflow-hidden group shadow-sm ${
                              isDone
                                ? 'bg-surface border-line hover:border-emerald-500/40'
                                : 'bg-surface border-black/10 dark:border-brand-ink/20 hover:border-brand dark:hover:border-brand-ink/50'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-3 mb-2">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleToggle(task)}
                                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-all ${
                                    isDone
                                      ? 'bg-emerald-500 text-white dark:text-black '
                                      : 'border border-line hover:border-brand dark:hover:border-brand-ink text-transparent hover:text-primary/60'
                                  }`}
                                >
                                  <Check size={12} strokeWidth={3} />
                                </button>
                                <span className={`text-[13px] font-bold px-2 py-0.5 rounded ${
                                  task.category === 'Development'
                                    ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20'
                                    : task.category === 'Marketplace'
                                    ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20'
                                    : task.category === 'Client Work'
                                    ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20'
                                    : task.category === 'Finance'
                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                                    : 'bg-surface-raised text-secondary border border-line'
                                }`}>
                                  {task.category || 'General'}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <InlinePriorityDropdown
                                  currentPriority={task.priority || 'Medium'}
                                  onSelect={(p) => handleUpdatePriority(task, p)}
                                />
                                <button
                                  type="button"
                                  onClick={(e) => handleDelete(taskId, e)}
                                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-rose-500/10 text-secondary hover:text-rose-500 dark:hover:text-rose-400 transition-all"
                                  title="Delete Record"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>

                            <p className={`text-xs md:text-sm font-heading font-semibold leading-snug ${
                              isDone ? 'text-secondary line-through' : 'text-primary'
                            }`}>
                              {task.title}
                            </p>

                            {task.description && (
                              <p className="text-xs text-secondary font-sans mt-1.5 line-clamp-2">
                                {task.description}
                              </p>
                            )}

                            {/* Timestamp Footer */}
                            <div className="mt-3 pt-2 border-t border-line flex items-center justify-between text-[13px] text-secondary">
                              <span className="flex items-center gap-1 text-secondary">
                                <Clock size={10} /> Created: {task.createdAt ? new Date(task.createdAt).toLocaleDateString() : 'N/A'}
                              </span>

                              {task.completed && task.completedAt && (
                                <span className="text-emerald-700 dark:text-emerald-300 flex items-center gap-1 font-semibold">
                                  <CheckCircle2 size={10} /> Completed: {new Date(task.completedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-16 bg-surface rounded-2xl border border-line flex flex-col items-center justify-center p-6 shadow-sm">
                  <div className="w-12 h-12 rounded-2xl bg-surface-raised border border-line flex items-center justify-center text-secondary mb-3">
                    <Search size={22} />
                  </div>
                  <h3 className="text-base font-heading font-bold text-primary mb-1">No Matching Work Records</h3>
                  <p className="text-xs font-sans text-secondary max-w-sm leading-relaxed">
                    No task records match your current search query or filter criteria. Try resetting filters or log a new work item.
                  </p>
                  {(searchQuery || selectedCategory !== 'All' || statusFilter !== 'all') && (
                    <button
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategory('All');
                        setStatusFilter('all');
                      }}
                      className="mt-4 px-4 py-2 rounded-xl bg-surface-raised hover:bg-surface-raised text-xs font-heading font-bold text-primary transition-all"
                    >
                      Clear All Filters
                    </button>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* LOG NEW WORK MODAL */}
        {/* ========================================================================= */}
        <AnimatePresence>
          {isModalOpen && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-black/80 "
                onClick={() => setIsModalOpen(false)}
              />

              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="relative w-full max-w-lg bg-surface border border-line rounded-2xl shadow-2xl overflow-hidden z-10"
              >
                {/* Modal Header */}
                <div className="flex justify-between items-center p-5 border-b border-line bg-surface-raised">
                  <div>
                    <h2 className="text-base font-heading font-bold text-primary flex items-center gap-2">
                      <Sparkles size={16} className="text-brand-ink" />
                      New task
                    </h2>
                    <p className="text-xs font-sans text-secondary mt-0.5">
                      Add to today's focus and permanent audit history.
                    </p>
                  </div>
                  <button
                    onClick={() => setIsModalOpen(false)}
                    className="p-1.5 rounded-lg bg-surface-raised hover:bg-rose-500/20 text-secondary hover:text-rose-500 dark:hover:text-rose-400 transition-colors"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Modal Form */}
                <form onSubmit={handleModalAdd} className="p-5 space-y-4">
                  <div>
                    <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                      Task Title / Focus Item *
                    </label>
                    <input
                      type="text"
                      required
                      value={modalForm.title}
                      onChange={(e) => setModalForm({ ...modalForm, title: e.target.value })}
                      placeholder="e.g. Deliver Upwork Milestone 2 API backend or UI audit..."
                      className="w-full bg-surface-raised border border-line focus:border-brand rounded-xl px-3.5 py-2.5 text-xs text-primary outline-none transition-colors"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                        Category
                      </label>
                      <PortalSelect
                        value={modalForm.category}
                        onChange={(val) => setModalForm({ ...modalForm, category: val })}
                        options={CATEGORY_OPTIONS}
                        minWidth={190}
                        className="w-full"
                      />
                    </div>

                    <div>
                      <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                        Priority Level
                      </label>
                      <PortalSelect
                        value={modalForm.priority}
                        onChange={(val) => setModalForm({ ...modalForm, priority: val as any })}
                        options={PRIORITY_OPTIONS}
                        minWidth={190}
                        className="w-full"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">
                      Detailed Notes / Checklist Context
                    </label>
                    <textarea
                      rows={3}
                      value={modalForm.description}
                      onChange={(e) => setModalForm({ ...modalForm, description: e.target.value })}
                      placeholder="Optional notes, requirements or references..."
                      className="w-full bg-surface-raised border border-line focus:border-brand rounded-xl px-3.5 py-2.5 text-xs text-primary outline-none resize-none"
                    />
                  </div>

                  {/* Modal Footer */}
                  <div className="pt-3 border-t border-line flex justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setIsModalOpen(false)}
                      className="px-4 py-2 rounded-xl text-xs font-heading font-bold text-secondary hover:text-primary transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!modalForm.title.trim() || isSubmittingModal}
                      className="px-5 py-2 rounded-xl bg-brand hover:brightness-110 disabled:opacity-50 text-xs font-heading font-bold text-white transition-all flex items-center gap-1.5"
                    >
                      <Plus size={14} />
                      <span>{isSubmittingModal ? 'Saving...' : 'Create Task'}</span>
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

      </div>
    </div>
  );
}
