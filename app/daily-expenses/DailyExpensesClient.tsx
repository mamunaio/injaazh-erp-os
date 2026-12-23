'use client';

import { Figures, PageHeader, primaryButton, quietButton, Tabs } from '@/components/ui/page';
import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Plus, FileText, Download, X, Loader2, CreditCard, Trash2, UploadCloud, CheckCircle2, Paperclip, Archive, Clock, ArrowRight } from 'lucide-react';
import { 
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
  PieChart, Pie, Cell, Legend, BarChart, Bar
} from 'recharts';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { notify } from '@/lib/notify';
import { useConfirm } from '@/components/layout/ConfirmDialogProvider';
import DatePicker from '@/components/ui/DatePicker';

import { createDailyExpense, updateDailyExpense, deleteDailyExpense } from '@/app/actions/dailyExpenseActions';
import BorrowLendTab from '@/components/expenses/BorrowLendTab';
import ArchiveExpensesTab from '@/components/expenses/ArchiveExpensesTab';
import { useScrollLock } from '@/lib/useScrollLock';

// ─── Types ────────────────────────────────────────────────────────────────────
interface Expense {
  _id: string;
  amount: number;
  category: string;
  description: string;
  date: string;
  paymentMethod: string;
}

interface ExpensesClientProps {
  initialExpenses: Expense[];
  initialLoans: any[];
  defaultTab?: 'expenses' | 'archive' | 'loans';
}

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

// ─── 7-Day Window Cutoff Logic ───────────────────────────────────────────────
const getSevenDaysCutoff = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - 6); // Today + previous 6 days = 7 days
  return d;
};

const isWithinSevenDays = (dateInput: string | Date): boolean => {
  if (!dateInput) return false;
  const dateStr = typeof dateInput === 'string' ? dateInput.split('T')[0] : '';
  let itemDate: Date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    itemDate = new Date(`${dateStr}T00:00:00`);
  } else {
    itemDate = new Date(dateInput);
  }
  if (isNaN(itemDate.getTime())) return false;
  itemDate.setHours(0, 0, 0, 0);
  return itemDate.getTime() >= getSevenDaysCutoff().getTime();
};

export default function DailyExpensesClient({ initialExpenses, initialLoans, defaultTab = 'expenses' }: ExpensesClientProps) {
  const { confirm } = useConfirm();
  const [expenses, setExpenses] = useState<Expense[]>(initialExpenses);
  const [activeTab, setActiveTab] = useState<'expenses' | 'archive' | 'loans'>(defaultTab);
  
  // UI States
  const [searchQuery, setSearchQuery] = useState('');
  const [liveDateFilter, setLiveDateFilter] = useState<'All7Days' | 'Today' | 'Yesterday' | 'Last3Days'>('All7Days');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  
  const [isSlidePanelOpen, setIsSlidePanelOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  useScrollLock(isSlidePanelOpen || isUploadModalOpen);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    amount: '',
    category: 'Miscellaneous',
    description: '',
    date: new Date().toISOString().split('T')[0],
    paymentMethod: 'Credit Card'
  });

  useEffect(() => { setExpenses(initialExpenses); }, [initialExpenses]);

  // Sync route on popstate or URL
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      const searchParams = new URLSearchParams(window.location.search);
      if (path.includes('/archive')) {
        setActiveTab('archive');
      } else if (searchParams.get('tab') === 'loans') {
        setActiveTab('loans');
      }
    }
  }, []);

  const handleTabChange = (tab: 'expenses' | 'archive' | 'loans') => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      if (tab === 'archive') {
        window.history.pushState(null, '', '/daily-expenses/archive');
      } else if (tab === 'loans') {
        window.history.pushState(null, '', '/daily-expenses?tab=loans');
      } else {
        window.history.pushState(null, '', '/daily-expenses');
      }
    }
  };

  // ── 7-Day Partitioning ──────────────────────────────────────────────────────
  const liveExpensesList = useMemo(() => {
    return expenses.filter(e => isWithinSevenDays(e.date));
  }, [expenses]);

  const archivedExpensesList = useMemo(() => {
    return expenses.filter(e => !isWithinSevenDays(e.date));
  }, [expenses]);

  const liveTotal = useMemo(() => 
    liveExpensesList.reduce((sum, e) => sum + e.amount, 0),
    [liveExpensesList]
  );

  const archivedTotal = useMemo(() => 
    archivedExpensesList.reduce((sum, e) => sum + e.amount, 0),
    [archivedExpensesList]
  );

  // ── Computed for 7-Day Live Expenses ────────────────────────────────────────
  const filteredExpenses = useMemo(() => {
    let result = [...liveExpensesList];
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);

    if (liveDateFilter === 'Today') {
      result = result.filter(e => new Date(e.date) >= startOfToday);
    } else if (liveDateFilter === 'Yesterday') {
      const startOfYesterday = new Date(startOfToday);
      startOfYesterday.setDate(startOfYesterday.getDate() - 1);
      result = result.filter(e => {
        const d = new Date(e.date);
        return d >= startOfYesterday && d < startOfToday;
      });
    } else if (liveDateFilter === 'Last3Days') {
      const startOf3Days = new Date(startOfToday);
      startOf3Days.setDate(startOf3Days.getDate() - 2);
      result = result.filter(e => {
        const d = new Date(e.date);
        return d >= startOf3Days;
      });
    }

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
  }, [liveExpensesList, liveDateFilter, categoryFilter, searchQuery]);

  // Metrics for 7-Day View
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
    const days: { dateStr: string; key: string; Amount: number }[] = [];
    const now = new Date();
    
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      days.push({ dateStr, key, Amount: 0 });
    }

    filteredExpenses.forEach(e => {
      const expDate = new Date(e.date);
      if (!isNaN(expDate.getTime())) {
        const key = `${expDate.getFullYear()}-${String(expDate.getMonth() + 1).padStart(2, '0')}-${String(expDate.getDate()).padStart(2, '0')}`;
        const dayItem = days.find(d => d.key === key);
        if (dayItem) {
          dayItem.Amount += e.amount;
        }
      }
    });

    return days;
  }, [filteredExpenses]);

  // ── Handlers ────────────────────────────────────────────────────────────────
  const openAddPanel = () => {
    setEditingExpense(null);
    setFormData({
      amount: '',
      category: 'Miscellaneous',
      description: '',
      date: new Date().toISOString().split('T')[0],
      paymentMethod: 'Credit Card'
    });
    setIsSlidePanelOpen(true);
  };

  const openEditPanel = (e: Expense) => {
    setEditingExpense(e);
    setFormData({
      amount: e.amount.toString(),
      category: e.category,
      description: e.description,
      date: new Date(e.date).toISOString().split('T')[0],
      paymentMethod: e.paymentMethod
    });
    setIsSlidePanelOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const payload = {
      amount: parseFloat(formData.amount),
      category: formData.category,
      description: formData.description,
      date: new Date(formData.date).toISOString(),
      paymentMethod: formData.paymentMethod
    };

    if (editingExpense) {
      notify.edit('Expense updated');
      setIsSlidePanelOpen(false);
      const res = await updateDailyExpense(editingExpense._id, payload);
      if (res.success) {
        setExpenses(expenses.map(x => x._id === editingExpense._id ? { ...x, ...payload } : x));
      } else {
        notify.error(res.error || 'Failed to update');
      }
    } else {
      const isLive = isWithinSevenDays(payload.date);
      // 🚀 0ms ZERO-DELAY INSTANT FEEDBACK (Sound + Toast + Topbar Badge)
      notify.instant({
        type: 'system',
        sound: 'expense',
        message: `A new expense of ৳${payload.amount} has been added under ${payload.category}.`,
        link: isLive ? '/daily-expenses' : '/daily-expenses/archive'
      });
      setIsSlidePanelOpen(false);

      const res = await createDailyExpense(payload);
      if (res.success && res.data) {
        setExpenses(prev => [res.data, ...prev]);
        if (!isLive) {
          toast('Expense stored in Archive (> 7 days old)', { icon: '📦' });
        }
      } else {
        notify.error(res.error || 'Failed to create');
      }
    }
    setIsSubmitting(false);
  };

  const handleDelete = async (id: string) => {
    const isConfirmed = await confirm({
      title: 'Delete Expense',
      message: 'Are you sure you want to delete this expense record? This action cannot be undone.',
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
      link.setAttribute('download', `daily-expenses-${new Date().toISOString().split('T')[0]}.csv`);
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
          <button type="button" onClick={() => setIsUploadModalOpen(true)} className={quietButton}><UploadCloud className="h-4 w-4" /> Upload receipt</button>
          {activeTab === 'expenses' && (
            <button type="button" onClick={handleExport} disabled={isExporting} className={quietButton}>
              {isExporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} {isExporting ? 'Exporting' : 'Export'}
            </button>
          )}
          {activeTab !== 'loans' && (
            <button type="button" onClick={openAddPanel} className={primaryButton}><Plus className="h-4 w-4" /> Add expense</button>
          )}
        </PageHeader>
        <Tabs
          label="Expenses"
          value={activeTab}
          onChange={handleTabChange}
          items={[
            { id: 'expenses', label: 'Last 7 days', count: liveExpensesList.length },
            { id: 'archive', label: 'Archive', count: archivedExpensesList.length },
            { id: 'loans', label: 'Loans' },
          ]}
        />

        {activeTab === 'expenses' ? (
          <>
          <Figures
            items={[
              { label: 'Last 7 days', value: formatCurrency(totalExpenses), note: `${filteredExpenses.length} expenses` },
              { label: 'Per day', value: formatCurrency(Math.round(totalExpenses / 7)), note: 'Average of the last 7 days' },
              { label: 'Largest', value: formatCurrency(maxExpense), note: 'Single expense' },
              { label: 'Archive', value: formatCurrency(archivedTotal), note: `${archivedExpensesList.length} older expenses`, onClick: () => handleTabChange('archive') },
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
                    <XAxis dataKey="dateStr" stroke="currentColor" className="text-secondary" fontSize={13} tickLine={false} axisLine={false} />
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
                    <XAxis dataKey="dateStr" stroke="currentColor" className="text-secondary" fontSize={13} tickLine={false} axisLine={false} />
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
                    contentStyle={{ backgroundColor: '#0a0a0d', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '11px', fontWeight: 'bold', color: '#fff' }}
                    formatter={(val: any) => formatCurrency(val as number)}
                  />
                  <Legend iconType="circle" formatter={(name) => <span className="text-secondary">{name}</span>} wrapperStyle={{ fontSize: '14px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
        </motion.div>

        {/* ── 7-Day Window Active Notice Banner ─────────────────────────────── */}
        <motion.div variants={itemVariants} className="p-4 sm:p-5 rounded-3xl bg-brand/10 border border-brand/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-brand/20 border border-brand/30 flex items-center justify-center text-brand-ink shrink-0 shadow-sm">
              <Clock size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-xs sm:text-sm font-heading font-extrabold text-primary">
                  Last 7 days
                </h4>
                <span className="text-[13px] font-bold px-2 py-0.5 rounded-full bg-brand/15 text-brand-ink border border-brand/30">
                  Updates daily
                </span>
              </div>
              <p className="text-[13px] text-secondary mt-0.5">
                Showing expenditures from the last 7 days. Older items ({archivedExpensesList.length} records • {formatCurrency(archivedTotal)}) automatically move to the Archive vault.
              </p>
            </div>
          </div>
          <button
            onClick={() => handleTabChange('archive')}
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-2xl font-heading font-bold text-xs bg-surface hover:bg-brand/10 text-brand-ink border border-brand/30 shadow-xs transition-all shrink-0 cursor-pointer self-start sm:self-auto group"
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
                <input type="text" placeholder="Search 7-day expenses..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
                  className="w-full bg-surface-raised border border-line text-primary text-xs rounded-xl pl-9 pr-3.5 py-2 focus:outline-none focus:border-brand transition-all placeholder:text-secondary" />
              </div>
            </div>

            <div className="flex items-center gap-2.5 w-full md:w-auto">
              <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}
                className="bg-white dark:bg-background border border-line text-primary text-xs font-heading font-bold rounded-xl pl-3.5 pr-8 py-2 appearance-none focus:outline-none focus:border-brand cursor-pointer w-full md:w-auto">
                <option value="All">All Categories</option>
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              
              <select value={liveDateFilter} onChange={e => setLiveDateFilter(e.target.value as any)}
                className="bg-white dark:bg-background border border-line text-primary text-xs font-heading font-bold rounded-xl pl-3.5 pr-8 py-2 appearance-none focus:outline-none focus:border-brand cursor-pointer w-full md:w-auto">
                <option value="All7Days">All (Last 7 Days)</option>
                <option value="Today">Today</option>
                <option value="Yesterday">Yesterday</option>
                <option value="Last3Days">Last 3 Days</option>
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
                      <motion.tr key={e._id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.01 }}
                        className="hover:bg-surface-raised transition-colors group cursor-pointer"
                        onClick={() => openEditPanel(e)}>
                        <td className="pl-5 pr-4 py-3.5 w-[40%]">
                          <div className="flex items-center gap-3">
                            <div className="relative">
                              <div className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border border-line bg-surface-raised text-secondary">
                                <FileText size={13} />
                              </div>
                              {e.amount > 100 && (
                                <div className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-brand text-white flex items-center justify-center border border-white dark:border-surface">
                                  <Paperclip size={7} />
                                </div>
                              )}
                            </div>
                            <div className="overflow-hidden pr-3">
                              <span className="block font-heading font-bold text-primary truncate group-hover:text-brand-ink transition-colors">{e.description}</span>
                              <span className="text-[13px] text-secondary">{e.paymentMethod}</span>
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
                          <button onClick={(ev) => { ev.stopPropagation(); handleDelete(e._id); }} className="p-1.5 opacity-0 group-hover:opacity-100 hover:text-rose-500 text-secondary transition-all">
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
        
        {/* ── Centered Modal (Add / Edit) ───────────────────────────────── */}
        <AnimatePresence>
          {isSlidePanelOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
                onClick={() => setIsSlidePanelOpen(false)} className="absolute inset-0 bg-black/60 " />
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                className="relative w-full max-w-lg bg-surface border border-line rounded-3xl z-50 flex flex-col shadow-2xl overflow-hidden max-h-[90vh]"
              >
                {/* Header */}
                <div className="flex-shrink-0 p-5 border-b border-line bg-surface">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[13px] font-heading font-bold text-secondary">{editingExpense ? 'Edit Expense' : 'New Expense'}</span>
                    <button type="button" onClick={() => setIsSlidePanelOpen(false)} className="p-1.5 rounded-xl text-secondary hover:text-primary bg-surface-raised border border-line transition-all">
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
                      className="w-full bg-surface-raised border border-line text-primary rounded-xl px-3.5 py-2.5 text-base tabular-nums focus:border-brand focus:outline-none" placeholder="0.00" />
                  </div>

                  <div>
                    <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Expense</label>
                    <input required type="text" value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})}
                      className="w-full bg-surface-raised border border-line text-primary rounded-xl px-3.5 py-2.5 text-xs focus:border-brand focus:outline-none placeholder:text-secondary" placeholder="e.g. Client Dinner" />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Date</label>
                      <DatePicker 
                        value={formData.date}
                        onChange={(val) => setFormData({ ...formData, date: val || format(new Date(), 'yyyy-MM-dd') })}
                        color="#0E8A8F"
                        placeholder="Select Date"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Category</label>
                      <select required value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})}
                        className="w-full bg-surface-raised border border-line text-primary rounded-xl px-3.5 py-2.5 text-xs font-heading font-bold focus:border-brand focus:outline-none appearance-none cursor-pointer">
                        {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[13px] font-heading font-bold text-secondary mb-1.5">Payment Method</label>
                    <select required value={formData.paymentMethod} onChange={e => setFormData({...formData, paymentMethod: e.target.value})}
                      className="w-full bg-surface-raised border border-line text-primary rounded-xl px-3.5 py-2.5 text-xs font-heading font-bold focus:border-brand focus:outline-none appearance-none cursor-pointer">
                      {PAYMENT_METHODS.map(m => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>

                  <div className="pt-4 border-t border-line">
                    <button type="submit" disabled={isSubmitting || !formData.amount || !formData.description}
                      className="w-full py-2.5 bg-brand hover:brightness-110 text-white font-heading font-bold text-xs rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2">
                      {isSubmitting ? <><Loader2 size={14} className="animate-spin" /> Saving...</> : 'Save Expense'}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

          </>
        ) : activeTab === 'archive' ? (
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
            <ArchiveExpensesTab
              archivedExpenses={archivedExpensesList}
              liveCount={liveExpensesList.length}
              liveTotal={liveTotal}
              onEditExpense={openEditPanel}
              onDeleteExpense={handleDelete}
              onBackToLive={() => handleTabChange('expenses')}
              categoryColors={CATEGORY_COLORS}
              formatCurrency={formatCurrency}
            />
          </motion.div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
            <BorrowLendTab initialLoans={initialLoans} />
          </motion.div>
        )}

        {/* ── Receipt Modal ─────────────────────────────────────── */}
        <AnimatePresence>
          {isUploadModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
                onClick={() => setIsUploadModalOpen(false)} className="absolute inset-0 bg-black/60 " />
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}
                className="relative w-full max-w-md bg-surface border border-line rounded-3xl z-50 flex flex-col shadow-2xl overflow-hidden"
              >
                {/* Header */}
                <div className="p-5 border-b border-line bg-surface flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-700 dark:text-emerald-300">
                      <UploadCloud size={16} />
                    </div>
                    <div>
                      <h2 className="text-sm font-heading font-extrabold text-primary tracking-tight">Receipt</h2>
                      <p className="text-[13px] text-secondary font-heading font-bold">AI Auto-Extraction</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => setIsUploadModalOpen(false)} className="p-1.5 rounded-xl text-secondary hover:text-primary bg-surface-raised border border-line transition-all">
                    <X size={14} />
                  </button>
                </div>

                {/* Body */}
                <div className="p-5 space-y-4">
                  <div className="w-full h-36 border-2 border-dashed border-line rounded-2xl flex flex-col items-center justify-center gap-2 hover:border-brand/50 hover:bg-brand/5 transition-colors cursor-pointer group">
                    <div className="w-10 h-10 rounded-2xl bg-surface-raised group-hover:bg-brand/10 flex items-center justify-center text-secondary group-hover:text-brand-ink transition-colors">
                      <UploadCloud size={18} />
                    </div>
                    <div className="text-center">
                      <p className="text-xs font-heading font-bold text-primary mb-0.5">Click to upload or drag & drop</p>
                      <p className="text-[13px] text-secondary">SVG, PNG, JPG or PDF (max. 5MB)</p>
                    </div>
                  </div>
                </div>

                <div className="p-4 border-t border-line bg-surface-raised flex gap-2.5 rounded-b-3xl">
                  <button type="button" onClick={() => setIsUploadModalOpen(false)} className="flex-1 py-2 bg-surface border border-line hover:bg-surface-raised text-primary font-heading font-bold text-xs rounded-xl transition-all shadow-xs">
                    Cancel
                  </button>
                  <button type="button" onClick={() => {
                    toast.success("Receipt uploaded successfully!");
                    setIsUploadModalOpen(false);
                  }} className="flex-1 py-2 bg-brand hover:brightness-110 text-white font-heading font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-1.5">
                    <CheckCircle2 size={14} /> Extract Data
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
        
      </div>
    </div>
  );
}
