'use client';

import { Figures, PageHeader, primaryButton, quietButton, Tabs } from '@/components/ui/page';
import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Plus, FileText, Download, X, Loader2, CreditCard, Trash2, UploadCloud, CheckCircle2, Archive, Clock, ArrowRight } from 'lucide-react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend, BarChart, Bar
} from 'recharts';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';
import { notify } from '@/lib/notify';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import DatePicker from '@/components/ui/DatePicker';

import { createDailyExpense, updateDailyExpense, deleteDailyExpense } from '@/app/actions/dailyExpenseActions';
import BorrowLendTab from '@/components/expenses/BorrowLendTab';
import ArchiveExpensesTab from '@/components/expenses/ArchiveExpensesTab';
import { ReceiptButton, ReceiptField, ReceiptViewer, UploadReceiptDialog, type ReceiptChange } from '@/components/expenses/Receipt';
import { removeReceipt, saveReceipt } from '@/lib/receiptFile';
import type { ExpenseReceipt } from '@/lib/receipts';
import { useScrollLock } from '@/lib/useScrollLock';
import { EXPENSE_RANGES, expenseDay, expenseToday, rangeDays, rangeFilter, type ExpenseRange, type ExpenseView } from '@/lib/dailyExpenses';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Expense {
  _id: string;
  amount: number;
  category: string;
  description: string;
  date: string;
  paymentMethod: string;
  receipt?: ExpenseReceipt;
}

interface ExpensesClientProps {
  initialExpenses: Expense[];
  initialLoans: any[];
  defaultTab?: 'expenses' | 'archive' | 'loans';
}

type TabId = ExpenseView | 'archive' | 'loans';

// ─── Configs ──────────────────────────────────────────────────────────────────
const CATEGORY_COLORS: Record<string, string> = {
  'Food & Dining': '#BF7A10',
  'Transportation': '#3B82F6',
  'Office Supplies': '#1A9A6C',
  'Utilities': '#8E6BD0',
  'Shopping': '#D2478A',
  'Entertainment': '#6366F1',
  'Healthcare': '#D94545',
  'Software & Subscriptions': '#14B8A6',
  'Miscellaneous': '#64748B',
};

const CATEGORIES = Object.keys(CATEGORY_COLORS);
const PAYMENT_METHODS = ['Cash', 'Credit Card', 'Debit Card', 'Mobile Banking', 'Bank Transfer'];

// ─── Formatter Helpers ────────────────────────────────────────────────────────
const formatCurrency = (amount: number) => 
  new Intl.NumberFormat('bn-BD', { style: 'currency', currency: 'BDT', minimumFractionDigits: 0 }).format(amount);

const formatDate = (date: string | Date) => 
  new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export default function DailyExpensesClient({ initialExpenses, initialLoans, defaultTab = 'expenses' }: ExpensesClientProps) {
  const { confirm } = useConfirm();
  const router = useRouter();
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses);
  const [activeTab, setActiveTab] = useState<'expenses' | 'archive' | 'loans'>(defaultTab);
  
  // UI States
  const [searchQuery, setSearchQuery] = useState('');
  /** 7 or 30 days. The figures, charts and list all follow it. */
  const [view, setView] = useState<ExpenseView>('7');
  /** What the list shows: the whole view, or a few days picked out of it. */
  const [range, setRange] = useState<ExpenseRange>('7');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  
  const [isSlidePanelOpen, setIsSlidePanelOpen] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  useScrollLock(isSlidePanelOpen);
  /** The expense whose receipt is on the screen. */
  const [openReceipt, setOpenReceipt] = useState<Expense | null>(null);
  /** What the open form will do with the receipt when it is saved. */
  const [receiptChange, setReceiptChange] = useState<ReceiptChange>(null);
  const [saveError, setSaveError] = useState('');
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    amount: '',
    category: 'Miscellaneous',
    description: '',
    date: expenseToday(),
    paymentMethod: 'Credit Card'
  });

  useEffect(() => { setExpenses(initialExpenses); }, [initialExpenses]);

  // The layout starts the page anew when the address changes between Archive and the rest,
  // so the address alone says which tab is open.
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      const searchParams = new URLSearchParams(window.location.search);
      if (path.includes('/archive')) {
        setActiveTab('archive');
      } else if (searchParams.get('tab') === 'loans') {
        setActiveTab('loans');
      } else {
        setActiveTab('expenses');
        if (searchParams.get('days') === '30') {
          setView('30');
          setRange('30');
        }
      }
    }
  }, []);

  const handleTabChange = (tab: TabId) => {
    if (tab === '7' || tab === '30') {
      setActiveTab('expenses');
      setView(tab);
      setRange(tab);
    } else {
      setActiveTab(tab);
    }
    if (typeof window !== 'undefined') {
      if (tab === 'archive') {
        window.history.pushState(null, '', '/daily-expenses/archive');
      } else if (tab === 'loans') {
        window.history.pushState(null, '', '/daily-expenses?tab=loans');
      } else if (tab === '30') {
        window.history.pushState(null, '', '/daily-expenses?days=30');
      } else {
        window.history.pushState(null, '', '/daily-expenses');
      }
    }
  };

  // ── The two views and the archive ───────────────────────────────────────────
  const today = expenseToday();
  const lastSevenDays = useMemo(() => expenses.filter(rangeFilter('7', today)), [expenses, today]);
  const lastThirtyDays = useMemo(() => expenses.filter(rangeFilter('30', today)), [expenses, today]);
  const liveExpensesList = view === '30' ? lastThirtyDays : lastSevenDays;

  // The archive starts after 7 days in both views, so the 30-day view repeats its newest part.
  const archivedExpensesList = useMemo(() => {
    const recent = rangeFilter('7', today);
    return expenses.filter(e => !recent(e));
  }, [expenses, today]);

  /** What the current view leaves out. */
  const olderExpenses = useMemo(() => {
    const shown = rangeFilter(view, today);
    const list = expenses.filter(e => !shown(e));
    return { count: list.length, total: list.reduce((sum, e) => sum + e.amount, 0) };
  }, [expenses, view, today]);

  const liveTotal = useMemo(() => 
    lastSevenDays.reduce((sum, e) => sum + e.amount, 0),
    [lastSevenDays]
  );

  // ── Computed for the chosen days ────────────────────────────────────────────
  const filteredExpenses = useMemo(() => {
    let result = liveExpensesList.filter(rangeFilter(range, today));

    // Category Filter
    if (categoryFilter !== 'All') {
      result = result.filter(e => e.category === categoryFilter);
    }

    // Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(e => 
        e.description.toLowerCase().includes(q) || 
        e.category.toLowerCase().includes(q) ||
        e.paymentMethod.toLowerCase().includes(q) ||
        e.amount.toString().includes(q)
      );
    }

    return result.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [liveExpensesList, range, today, categoryFilter, searchQuery]);

  // Metrics for the chosen days
  const totalExpenses = useMemo(() => filteredExpenses.reduce((sum, e) => sum + e.amount, 0), [filteredExpenses]);
  const maxExpense = useMemo(() => filteredExpenses.length ? Math.max(...filteredExpenses.map(e => e.amount)) : 0, [filteredExpenses]);

  // Charts
  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    filteredExpenses.forEach(e => {
      map.set(e.category, (map.get(e.category) || 0) + e.amount);
    });
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [filteredExpenses]);

  const trendData = useMemo(() => {
    const totals = new Map<string, number>();
    filteredExpenses.forEach(e => {
      const key = expenseDay(e.date);
      totals.set(key, (totals.get(key) || 0) + e.amount);
    });
    return rangeDays(range, today).map(key => ({
      key,
      dateStr: new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
      Amount: totals.get(key) || 0,
    }));
  }, [filteredExpenses, range, today]);

  // ── Handlers ────────────────────────────────────────────────────────────────
  const openAddPanel = (receipt: ReceiptChange = null) => {
    setEditingExpense(null);
    setReceiptChange(receipt);
    setSaveError('');
    setFormData({
      amount: '',
      category: 'Miscellaneous',
      description: '',
      date: expenseToday(),
      paymentMethod: 'Credit Card'
    });
    setIsSlidePanelOpen(true);
  };

  const openEditPanel = (e: Expense, receipt: ReceiptChange = null) => {
    setEditingExpense(e);
    setReceiptChange(receipt);
    setSaveError('');
    setFormData({
      amount: e.amount.toString(),
      category: e.category,
      description: e.description,
      date: expenseDay(e.date),
      paymentMethod: e.paymentMethod
    });
    setIsSlidePanelOpen(true);
  };

  const closePanel = () => {
    // While it is being saved the form stays, so that a failure is seen.
    if (!isSubmitting) setIsSlidePanelOpen(false);
  };

  /** The second step of saving, once the expense itself is saved. The form stays open when it fails. */
  const saveReceiptOf = async (expense: Expense, change: NonNullable<ReceiptChange>) => {
    const res = change === 'remove' ? await removeReceipt(expense._id) : await saveReceipt(expense._id, change.file);
    if (!res.success) {
      setEditingExpense(expense);
      setSaveError(`The expense is saved, but ${change === 'remove' ? 'its receipt was not removed' : 'the receipt was not'}. ${res.error} Press Save Expense to try again.`);
      notify.error(change === 'remove' ? 'Receipt not removed' : 'Receipt not saved');
      return false;
    }
    setExpenses(prev => prev.map(x => x._id === expense._id ? { ...x, receipt: res.receipt ?? undefined } : x));
    // Saving the expense already sent the page its new list, but from before the receipt. Without
    // a newer one that list would win, at once or when the Archive opens.
    router.refresh();
    setIsSlidePanelOpen(false);
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSaveError('');

    const payload = {
      amount: parseFloat(formData.amount),
      category: formData.category,
      description: formData.description,
      date: new Date(formData.date).toISOString(),
      paymentMethod: formData.paymentMethod
    };

    try {
      if (editingExpense) {
        if (!receiptChange) {
          notify.edit('Expense updated');
          setIsSlidePanelOpen(false);
        }
        const res = await updateDailyExpense(editingExpense._id, payload);
        if (res.success) {
          setExpenses(prev => prev.map(x => x._id === editingExpense._id ? { ...x, ...payload } : x));
          // A new date can move it to another tab, so say where it went.
          const isRecent = rangeFilter('7');
          if (isRecent(editingExpense) !== isRecent(payload)) {
            toast(isRecent(payload) ? 'Moved out of the Archive, now under 7 days' : 'Moved to the Archive (> 7 days old)', { icon: '📦' });
          }
          if (receiptChange && (await saveReceiptOf({ ...editingExpense, ...payload }, receiptChange))) {
            notify.edit(receiptChange === 'remove' ? 'Expense updated, receipt removed' : 'Expense and receipt saved');
          }
        } else {
          if (receiptChange) setSaveError('Nothing was saved. Try again.');
          notify.error(res.error || 'Failed to update');
        }
      } else {
        const isLive = rangeFilter('7')(payload);
        // 🚀 0ms ZERO-DELAY INSTANT FEEDBACK (Sound + Toast + Topbar Badge)
        const announce = () => notify.instant({
          type: 'system',
          sound: 'expense',
          message: `A new expense of ৳${payload.amount} has been added under ${payload.category}.`,
          link: isLive ? '/daily-expenses' : '/daily-expenses/archive'
        });
        if (!receiptChange) {
          announce();
          setIsSlidePanelOpen(false);
        }

        const res = await createDailyExpense(payload);
        if (res.success && res.data) {
          if (receiptChange) announce();
          setExpenses(prev => [res.data, ...prev]);
          if (!isLive) {
            toast('Expense stored in Archive (> 7 days old)', { icon: '📦' });
          }
          if (receiptChange && (await saveReceiptOf(res.data, receiptChange))) toast.success('Receipt saved');
        } else {
          if (receiptChange) setSaveError('Nothing was saved. Try again.');
          notify.error(res.error || 'Failed to create');
        }
      }
    } catch {
      setSaveError('The server did not answer. Look in the list whether the expense is there, then try again.');
      notify.error('No answer from the server');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    const isConfirmed = await confirm({
      title: 'Delete Expense',
      message: `Are you sure you want to delete this expense record${expenses.find(e => e._id === id)?.receipt ? ' and its receipt' : ''}? This action cannot be undone.`,
      confirmText: 'Delete',
      variant: 'danger',
    });

    if (!isConfirmed) return;

    notify.delete('Expense deleted');
    const res = await deleteDailyExpense(id);
    if (res.success) {
      setExpenses(expenses.filter(e => e._id !== id));
    } else {
      notify.error('Failed to delete expense');
    }
  };

  const handleExport = () => {
    setIsExporting(true);
    try {
      const headers = ['Date', 'Description', 'Category', 'Payment Method', 'Amount'];
      const rows = filteredExpenses.map(e => [
        `"${formatDate(e.date)}"`,
        `"${e.description.replace(/"/g, '""')}"`,
        `"${e.category}"`,
        `"${e.paymentMethod}"`,
        e.amount
      ]);
      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `daily-expenses-${expenseToday()}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success('Expenses exported successfully');
    } catch {
      toast.error('Failed to export');
    } finally {
      setIsExporting(false);
    }
  };

  const containerVariants = { hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } };
  const itemVariants = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 300, damping: 26 } } };

  return (
    <div className="text-primary">
      <div className="mx-auto w-full max-w-[1600px] space-y-5">
        
        {/* ── Page Header ──────────────────────────────────────────────────── */}
        <PageHeader title="Expenses" note="Daily costs, receipts, and money lent or borrowed">
          {activeTab !== 'loans' && (
            <button type="button" onClick={() => setIsUploadOpen(true)} className={quietButton}><UploadCloud className="h-4 w-4" /> Upload receipt</button>
          )}
          {activeTab === 'expenses' && (
            <button type="button" onClick={handleExport} disabled={isExporting} className={quietButton}>
              {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} {isExporting ? 'Exporting' : 'Export'}
            </button>
          )}
          {activeTab !== 'loans' && (
            <button type="button" onClick={() => openAddPanel()} className={primaryButton}><Plus className="h-4 w-4" /> Add expense</button>
          )}
        </PageHeader>
        <Tabs
          label="Expenses"
          value={activeTab === 'expenses' ? view : activeTab}
          onChange={handleTabChange}
          items={[
            { id: '7', label: '7 days', count: lastSevenDays.length },
            { id: '30', label: '30 days', count: lastThirtyDays.length },
            { id: 'archive', label: 'Archive', count: archivedExpensesList.length },
            { id: 'loans', label: 'Loans' },
          ]}
        />

        {activeTab === 'expenses' ? (
          <>
          <Figures
            items={[
              { label: EXPENSE_RANGES[range].label, value: formatCurrency(totalExpenses), note: `${filteredExpenses.length} expenses` },
              { label: 'Per day', value: formatCurrency(Math.round(totalExpenses / EXPENSE_RANGES[range].days)), note: EXPENSE_RANGES[range].days > 1 ? `Average of the last ${EXPENSE_RANGES[range].days} days` : EXPENSE_RANGES[range].label },
              { label: 'Largest', value: formatCurrency(maxExpense), note: 'Single expense' },
              { label: view === '7' ? 'Archive' : 'Older than 30 days', value: formatCurrency(olderExpenses.total), note: view === '7' ? `${olderExpenses.count} older expenses` : `${olderExpenses.count} expenses, in the archive`, onClick: () => handleTabChange('archive') },
            ]}
          />

        {/* ── Charts ───────────────────────────────────────────────────────── */}
        <motion.div variants={containerVariants} initial="hidden" animate="show" className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <motion.div variants={itemVariants} className="lg:col-span-2 bg-surface border border-line rounded-3xl p-5 flex flex-col shadow-sm">
            <h3 className="text-xs font-heading font-extrabold text-primary mb-4">Spending by day</h3>
            <div className="flex-1 min-h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                {trendData.length <= 2 ? (
                  <BarChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-black/5 dark:text-white/5" vertical={false} />
                    <XAxis dataKey="dateStr" stroke="currentColor" className="text-secondary" fontSize={13} tickLine={false} axisLine={false} minTickGap={16} />
                    <YAxis stroke="currentColor" className="text-secondary" fontSize={13} tickLine={false} axisLine={false} tickFormatter={v => `৳${v/1000}k`} />
                    <Tooltip 
                      cursor={{ fill: 'currentColor', opacity: 0.05 }}
                      contentStyle={{ backgroundColor: 'transparent', border: 'none' }}
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-surface border border-line rounded-xl p-2.5 shadow-lg">
                              <p className="text-[13px] font-heading font-bold text-secondary mb-0.5">{label}</p>
                              <p className="text-xs font-heading font-extrabold tabular-nums text-primary">
                                {formatCurrency(payload[0].value as number)}
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="Amount" fill="#0E8A8F" radius={[6, 6, 0, 0]} maxBarSize={45} />
                  </BarChart>
                ) : (
                  <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="colorTrend" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0E8A8F" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="#0E8A8F" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-black/5 dark:text-white/5" vertical={false} />
                    <XAxis dataKey="dateStr" stroke="currentColor" className="text-secondary" fontSize={13} tickLine={false} axisLine={false} minTickGap={16} />
                    <YAxis stroke="currentColor" className="text-secondary" fontSize={13} tickLine={false} axisLine={false} tickFormatter={v => `৳${v/1000}k`} />
                    <Tooltip 
                      contentStyle={{ backgroundColor: 'transparent', border: 'none' }}
                      content={({ active, payload, label }) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="bg-surface border border-line rounded-xl p-2.5 shadow-lg">
                              <p className="text-[13px] font-heading font-bold text-secondary mb-0.5">{label}</p>
                              <p className="text-xs font-heading font-extrabold tabular-nums text-primary">
                                {formatCurrency(payload[0].value as number)}
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Area type="monotone" dataKey="Amount" stroke="#0E8A8F" strokeWidth={2.5} fillOpacity={1} fill="url(#colorTrend)" />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>
          </motion.div>

          <motion.div variants={itemVariants} className="bg-surface border border-line rounded-3xl p-5 flex flex-col shadow-sm">
            <h3 className="text-xs font-heading font-extrabold text-primary mb-4">Categories</h3>
            <div className="flex-1 min-h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                    stroke="none"
                  >
                    {categoryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={CATEGORY_COLORS[entry.name] || '#64748B'} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'var(--surface)', border: '1px solid var(--line)', borderRadius: '12px', fontSize: '14px', fontWeight: 700, boxShadow: 'var(--shadow-menu)' }}
                      itemStyle={{ color: 'var(--text-primary)' }}
                      labelStyle={{ color: 'var(--text-secondary)' }}
                    formatter={(val: any) => formatCurrency(val as number)}
                  />
                  <Legend iconType="circle" formatter={(name) => <span className="text-secondary">{name}</span>} wrapperStyle={{ fontSize: '14px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
        </motion.div>

        {/* ── What this view shows, and where the rest is ────────────────────── */}
        <motion.div variants={itemVariants} className="p-4 sm:p-5 rounded-3xl bg-brand/10 border border-brand/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-brand/20 border border-brand/30 flex items-center justify-center text-brand-ink shrink-0 shadow-sm">
              <Clock size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-xs sm:text-sm font-heading font-extrabold text-primary">
                  {EXPENSE_RANGES[view].label}
                </h4>
                <span className="text-[13px] font-bold px-2 py-0.5 rounded-full bg-brand/15 text-brand-ink border border-brand/30">
                  Updates daily
                </span>
              </div>
              <p className="text-[13px] text-secondary mt-0.5">
                {view === '7'
                  ? <>Showing expenses from the last 7 days. Older ones ({archivedExpensesList.length} records • {formatCurrency(olderExpenses.total)}) are in the Archive.</>
                  : <>Showing expenses from the last 30 days. The Archive keeps everything older than 7 days, so {archivedExpensesList.length - olderExpenses.count} of these are there too.</>}
              </p>
            </div>
          </div>
          <button
            onClick={() => handleTabChange('archive')}
            className="btn btn-quiet shrink-0 self-start sm:self-auto group"
          >
            <Archive size={14} />
            <span>Open archive ({archivedExpensesList.length})</span>
            <ArrowRight size={13} className=" transition-transform" />
          </button>
        </motion.div>

        {/* ── Filters & Table ──────────────────────────────────────────────── */}
        <motion.div variants={containerVariants} initial="hidden" animate="show" className="bg-surface border border-line rounded-3xl overflow-hidden shadow-sm">
          {/* Table Toolbar */}
          <div className="p-4 border-b border-line flex flex-col md:flex-row gap-3 justify-between items-center bg-surface">
            <div className="flex items-center gap-2.5 w-full md:w-auto">
              <div className="relative flex-1 md:w-64 group">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary group-focus-within:text-brand-ink transition-colors" />
                <input type="text" placeholder={`Search the last ${view} days...`} value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  className="control pl-9" />
              </div>
            </div>

            <div className="flex items-center gap-2.5 w-full md:w-auto">
              <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}
                className="control pr-8 md:w-auto">
                <option value="All">All Categories</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              
              <select aria-label="Days" value={range}
                onChange={e => {
                  const days = e.target.value as ExpenseRange;
                  if (days === '7' || days === '30') handleTabChange(days);
                  else setRange(days);
                }}
                className="control pr-8 md:w-auto">
                {(['7', '30', 'today', 'yesterday', '3'] as const).map(id => <option key={id} value={id}>{EXPENSE_RANGES[id].label}</option>)}
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-surface-raised border-b border-line">
                <tr>
                  <th className="pl-5 pr-4 py-3 text-[13px] font-heading font-bold text-secondary whitespace-nowrap">Expense</th>
                  <th className="px-4 py-3 text-[13px] font-heading font-bold text-secondary whitespace-nowrap">Category</th>
                  <th className="px-4 py-3 text-[13px] font-heading font-bold text-secondary whitespace-nowrap">Amount</th>
                  <th className="px-4 py-3 text-[13px] font-heading font-bold text-secondary whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-[13px] font-heading font-bold text-secondary whitespace-nowrap">Date</th>
                  <th className="pr-5 pl-4 py-3 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/5 dark:divide-white/5">
                {filteredExpenses.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-16 text-center">
                      <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-surface-raised border border-line mb-3">
                        <Search size={20} className="text-secondary" />
                      </div>
                      <p className="text-xs font-heading font-bold text-primary">No expenses found</p>
                      <p className="text-[13px] text-secondary mt-0.5">Try adjusting your filters or search.</p>
                    </td>
                  </tr>
                ) : (
                  filteredExpenses.map((e, i) => {
                    const catColor = CATEGORY_COLORS[e.category] || '#64748B';
                    return (
                      <motion.tr key={e._id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 20) * 0.01 }}
                        className="hover:bg-surface-raised transition-colors group cursor-pointer"
                        onClick={() => openEditPanel(e)}>
                        <td className="pl-5 pr-4 py-3.5 w-[40%]">
                          <div className="flex items-center gap-3">
                            <div className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border border-line bg-surface-raised text-secondary">
                              <FileText size={13} />
                            </div>
                            <div className="overflow-hidden pr-3">
                              <span className="block font-heading font-bold text-primary truncate group-hover:text-brand-ink transition-colors">{e.description}</span>
                              <span className="flex items-center gap-2 text-[13px] text-secondary whitespace-nowrap">{e.paymentMethod} <ReceiptButton expense={e} onOpen={() => setOpenReceipt(e)} /></span>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-surface-raised text-[13px] font-heading font-bold border border-line" style={{ color: `color-mix(in srgb, ${catColor} 65%, var(--text-primary))` }}>
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: catColor }} />
                            {e.category}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-heading font-bold tabular-nums tracking-tight text-primary">
                            {formatCurrency(e.amount)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-[13px] font-heading font-bold">
                            <CheckCircle2 size={10} /> Approved
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-secondary text-[13px]">{formatDate(e.date)}</td>
                        <td className="pr-5 pl-4 py-3.5 text-right">
                          <button onClick={(ev) => { ev.stopPropagation(); handleDelete(e._id); }} className="icon-btn icon-btn-danger opacity-0 group-hover:opacity-100">
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </motion.tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </motion.div>

          </>
        ) : activeTab === 'archive' ? (
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
            <ArchiveExpensesTab
              archivedExpenses={archivedExpensesList}
              liveCount={lastSevenDays.length}
              liveTotal={liveTotal}
              onEditExpense={e => openEditPanel(e)}
              onOpenReceipt={setOpenReceipt}
              onDeleteExpense={handleDelete}
              onBackToLive={() => handleTabChange('7')}
              categoryColors={CATEGORY_COLORS}
              formatCurrency={formatCurrency}
            />
          </motion.div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
            <BorrowLendTab initialLoans={initialLoans} />
          </motion.div>
        )}

        {/* ── Add / Edit, for the lists and the Archive ───────────────────────────────── */}
        <AnimatePresence>
          {isSlidePanelOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
                onClick={closePanel} className="absolute inset-0 bg-black/60 " />
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                className="relative w-full max-w-lg bg-surface border border-line rounded-3xl z-50 flex flex-col shadow-2xl overflow-hidden max-h-[90vh]"
              >
                {/* Header */}
                <div className="flex-shrink-0 p-5 border-b border-line bg-surface">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[13px] font-heading font-bold text-secondary">{editingExpense ? 'Edit Expense' : 'New Expense'}</span>
                    <button type="button" onClick={closePanel} disabled={isSubmitting} className="icon-btn icon-btn-boxed" aria-label="Close">
                      <X size={14} />
                    </button>
                  </div>
                  
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-brand/10 border border-brand/20 flex items-center justify-center text-brand-ink flex-shrink-0">
                      <CreditCard size={18} />
                    </div>
                    <h2 className="text-base font-heading font-extrabold text-primary tracking-tight mt-0.5">
                      {editingExpense ? 'Expense Details' : 'Record Expense'}
                    </h2>
                  </div>
                </div>

                {/* Body Form */}
                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">
                  
                  <div>
                    <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Amount (৳)</label>
                    <input required type="number" step="0.01" min="0" value={formData.amount} onChange={e => setFormData({...formData, amount: e.target.value})}
                      className="control tabular-nums" placeholder="0.00" />
                  </div>

                  <div>
                    <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Expense</label>
                    <input required type="text" value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})}
                      className="control" placeholder="e.g. Client Dinner" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Date</label>
                      <DatePicker 
                        value={formData.date}
                        onChange={(val) => setFormData({ ...formData, date: val || format(new Date(), 'yyyy-MM-dd') })}
                        placeholder="Select Date"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Category</label>
                      <select required value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})}
                        className="control">
                        {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Payment Method</label>
                    <select required value={formData.paymentMethod} onChange={e => setFormData({...formData, paymentMethod: e.target.value})}
                      className="control">
                      {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>

                  <ReceiptField
                    receipt={editingExpense?.receipt}
                    change={receiptChange}
                    onChange={(change) => { setReceiptChange(change); setSaveError(''); }}
                    expenseId={editingExpense?._id}
                    onOpen={() => setOpenReceipt(editingExpense)}
                    disabled={isSubmitting}
                  />

                  <div className="pt-4 border-t border-line space-y-3">
                    {saveError && <p role="alert" className="text-[13px] font-medium text-[var(--danger)]">{saveError}</p>}
                    <button type="submit" disabled={isSubmitting || !formData.amount || !formData.description}
                      className="btn btn-primary w-full">
                      {isSubmitting ? <><Loader2 size={14} className="animate-spin" /> Saving...</> : 'Save Expense'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {isUploadOpen && (
          <UploadReceiptDialog
            expenses={expenses}
            formatCurrency={formatCurrency}
            onClose={() => setIsUploadOpen(false)}
            onPick={(file, expense) => {
              setIsUploadOpen(false);
              const saved = expense && expenses.find(e => e._id === expense._id);
              if (saved) openEditPanel(saved, { file });
              else openAddPanel({ file });
            }}
          />
        )}
        {openReceipt?.receipt && (
          <ReceiptViewer
            expense={openReceipt}
            onClose={() => setOpenReceipt(null)}
            onChange={isSlidePanelOpen ? undefined : () => { setOpenReceipt(null); openEditPanel(openReceipt); }}
          />
        )}
        
      </div>
    </div>
  );
}
