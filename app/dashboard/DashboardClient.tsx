'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Bot, Check, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { useUser } from '@/components/layout/UserContext';
import WorkspaceLoader from '@/components/ui/WorkspaceLoader';
import { EmptyNote, fieldClass, Figures, PageHeader, Panel, primaryButton, quietButton } from '@/components/ui/page';
import { getRealtimeAiExecutiveBriefing } from '@/app/actions/aiActions';
import { createDailyTask, toggleTaskComplete, deleteDailyTask } from '@/app/actions/taskActions';
import { createTransaction } from '@/app/actions/transactionActions';
import { useScrollLock } from '@/lib/useScrollLock';
import { dueLabel } from '@/lib/leadGen/focusQueue';
import { localDateStr } from '@/lib/leadGen/dashboardMetrics';

interface DashboardClientProps {
  dashboardData: any;
  islamicQuote: any;
}

const money = (amount: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(amount || 0);

const shortDate = (value: string) =>
  new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const PERIODS = [
  { id: '30days', label: '30 days', data: 'revenueTrend30Days' },
  { id: '6months', label: '6 months', data: 'revenueTrend6Months' },
  { id: 'year', label: 'This year', data: 'revenueTrendYear' },
] as const;

const PLATFORMS = ['Upwork', 'Fiverr', 'Direct', 'Freelancer'];
const PROJECT_STAGES = ['Planning', 'In Progress', 'In Review', 'Completed'];
const COPILOT_PROMPTS = ['How is this month going?', 'What is due soon?', 'Draft a client follow-up'];

const isIncome = (type: string) => type?.toLowerCase() === 'income';

function ChartTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const { Income = 0, Expense = 0 } = payload[0].payload;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lg">
      <p className="font-bold text-primary">{label}</p>
      <p className="text-secondary">In <b className="text-primary">{money(Income)}</b></p>
      <p className="text-secondary">Out <b className="text-primary">{money(Expense)}</b></p>
    </div>
  );
}

/** Label, amount and a bar whose length is its share of the largest row. */
function ShareRows({ rows }: { rows: { label: string; value: number; text: string }[] }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="text-xs">
          <span className="flex justify-between gap-3">
            <span className="text-secondary">{r.label}</span>
            <span className="font-semibold tabular-nums text-primary">{r.text}</span>
          </span>
          <span className="mt-1 block h-2 rounded-full bg-surface-elevated">
            <span className="block h-2 rounded-full bg-brand" style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function DashboardClient({ dashboardData, islamicQuote }: DashboardClientProps) {
  const { user, loading } = useUser();
  const router = useRouter();
  const readOnly = user?.role === 'viewer';
  const [entryOpen, setEntryOpen] = useState(false);
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(PERIODS[0]);
  const [currentAiInsights, setCurrentAiInsights] = useState<string>(dashboardData?.aiInsights || '');
  const [isRefreshingAi, setIsRefreshingAi] = useState(false);
  const [todayTodoList, setTodayTodoList] = useState<any[]>(dashboardData?.todayTasks || []);
  // Also after the Copilot added or finished a task.
  useEffect(() => setTodayTodoList(dashboardData?.todayTasks || []), [dashboardData?.todayTasks]);
  const [newTodoInput, setNewTodoInput] = useState('');
  const [isSubmittingTodo, setIsSubmittingTodo] = useState(false);

  const handleAddQuickTodo = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newTodoInput.trim() || isSubmittingTodo) return;

    const tempTitle = newTodoInput.trim();
    setNewTodoInput('');
    setIsSubmittingTodo(true);

    const optimisticId = `temp_${Date.now()}`;
    const optimisticItem = {
      id: optimisticId,
      title: tempTitle,
      category: 'General',
      priority: 'Medium',
      completed: false,
      type: 'Todo',
    };
    setTodayTodoList(prev => [optimisticItem, ...prev]);

    try {
      const res = await createDailyTask({ title: tempTitle });
      if (res.success && res.data) {
        setTodayTodoList(prev => prev.map(item => item.id === optimisticId ? {
          id: res.data._id,
          title: res.data.title,
          category: res.data.category,
          priority: res.data.priority,
          completed: res.data.completed,
          type: 'Todo'
        } : item));
        toast.success('Task added');
      } else {
        toast.error(res.error || 'Failed to add task');
        setTodayTodoList(prev => prev.filter(item => item.id !== optimisticId));
      }
    } catch {
      toast.error('Network error while adding task');
      setTodayTodoList(prev => prev.filter(item => item.id !== optimisticId));
    } finally {
      setIsSubmittingTodo(false);
    }
  };

  const setTodoDone = (id: string, completed: boolean) =>
    setTodayTodoList(prev => prev.map(t => t.id === id ? { ...t, completed } : t));

  const handleToggleTodo = async (task: any) => {
    const completed = !task.completed;
    setTodoDone(task.id, completed);
    const res = await toggleTaskComplete(task.id, completed).catch(() => null);
    if (!res?.success) {
      setTodoDone(task.id, !completed);
      toast.error('Could not update the task');
    }
  };

  const handleDeleteTodo = async (taskId: string) => {
    const before = todayTodoList;
    setTodayTodoList(prev => prev.filter(t => t.id !== taskId));
    const res = await deleteDailyTask(taskId).catch(() => null);
    if (!res?.success) {
      setTodayTodoList(before);
      toast.error('Could not remove the task');
    }
  };

  const handleRefreshAiBriefing = async () => {
    if (isRefreshingAi) return;
    setIsRefreshingAi(true);
    const res = await getRealtimeAiExecutiveBriefing().catch(() => null);
    setIsRefreshingAi(false);
    if (res?.success && res.text) setCurrentAiInsights(res.text);
    else toast.error('Could not write a new summary');
  };

  const askCopilot = (initialPrompt?: string) =>
    window.dispatchEvent(new CustomEvent('open-ai-chat', initialPrompt ? { detail: { initialPrompt } } : undefined));

  if (loading) {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background">
        <WorkspaceLoader />
      </div>
    );
  }

  if (!dashboardData) {
    return (
      <Panel className="mx-auto mt-10 max-w-md text-center">
        <h1 className="text-base font-bold text-primary">The dashboard could not load</h1>
        <p className="mb-4 mt-1 text-xs text-secondary">Your data is safe. Check the connection and try again.</p>
        <button type="button" onClick={() => window.location.reload()} className={primaryButton}>Try again</button>
      </Panel>
    );
  }

  const {
    stats, projectStatusDistribution, platformIncome, upcomingDeadlines, recentMarketplaceProjects, recentTransactions,
  } = dashboardData;

  const today = localDateStr();
  const chartData: any[] = dashboardData[period.data] || [];
  const sum = (key: string) => chartData.reduce((acc, item) => acc + (item[key] || 0), 0);
  const cashIn = sum('Income');
  const cashOut = sum('Expense');

  const openTasks = todayTodoList.filter((t) => !t.completed);
  const doneTasks = todayTodoList.filter((t) => t.completed);
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const growth = stats?.monthlyGrowth || 0;

  const platformRows = PLATFORMS.map((name) => ({
    label: name === 'Direct' ? 'Direct clients' : name,
    value: platformIncome?.[name] || 0,
    text: money(platformIncome?.[name] || 0),
  })).sort((a, b) => b.value - a.value);
  const stageRows = PROJECT_STAGES.map((name) => {
    const value = projectStatusDistribution?.[name] || 0;
    return { label: name, value, text: String(value) };
  });

  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-5">
      <PageHeader
        title={`${greeting}, ${user?.name?.split(' ')[0] || 'there'}`}
        note={new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
      >
        <button type="button" onClick={() => setEntryOpen(true)} disabled={readOnly} className={quietButton}>
          <Plus className="h-4 w-4" /> Income or expense
        </button>
        <Link href="/projects" className={primaryButton}>Open projects</Link>
      </PageHeader>

      <div className="grid items-start gap-5 xl:grid-cols-[380px_minmax(0,1fr)]">
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1">
          <Panel title={openTasks.length ? `Today, ${openTasks.length} to do` : 'Today'} href="/tasks" linkLabel="All tasks">
            <form onSubmit={handleAddQuickTodo} className="mb-2 flex gap-2">
              <input
                type="text"
                value={newTodoInput}
                onChange={(e) => setNewTodoInput(e.target.value)}
                disabled={readOnly}
                placeholder="Add a task"
                aria-label="Add a task"
                className={fieldClass}
              />
              <button type="submit" disabled={!newTodoInput.trim() || isSubmittingTodo || readOnly} aria-label="Add task" className={`${primaryButton} px-3`}>
                <Plus className="h-4 w-4" />
              </button>
            </form>
            {todayTodoList.length ? (
              <ul className="custom-scrollbar max-h-[340px] overflow-y-auto">
                {[...openTasks, ...doneTasks].map((task) => {
                  // Project deadlines and marketplace tasks are ticked off on their own pages, not here.
                  const own = task.type === 'Todo';
                  return (
                    <li key={task.id} className="group flex items-center gap-3 rounded-xl px-1 py-1 hover:bg-surface-raised">
                      {own ? (
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={!!task.completed}
                          aria-label={task.title}
                          disabled={readOnly || task.id.startsWith('temp_')}
                          onClick={() => handleToggleTodo(task)}
                          className="grid h-10 w-8 shrink-0 place-items-center"
                        >
                          <span className={`grid h-6 w-6 place-items-center rounded-lg border-2 ${task.completed ? 'border-brand bg-brand text-white' : 'border-secondary'}`}>
                            {task.completed && <Check className="h-4 w-4" strokeWidth={3} />}
                          </span>
                        </button>
                      ) : (
                        <span className="grid h-10 w-8 shrink-0 place-items-center"><span className="h-2.5 w-2.5 rounded-full bg-brand-ink" /></span>
                      )}
                      <span className="min-w-0 flex-1 py-1 text-xs">
                        <span className={`block ${task.completed ? 'text-secondary line-through' : 'font-semibold text-primary'}`}>{task.title}</span>
                        {!task.completed && (
                          <span className="text-secondary">
                            {own ? [task.category, task.priority === 'High' && 'High priority'].filter(Boolean).join(' · ') : 'Due today'}
                          </span>
                        )}
                      </span>
                      {own && !readOnly && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTodo(task.id)}
                          aria-label={`Remove ${task.title}`}
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-secondary hover:text-rose-700 focus-visible:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 dark:hover:text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyNote>Nothing on the list yet. Add what you want done today.</EmptyNote>
            )}
          </Panel>

          <Panel title="Due in the next 7 days" href="/projects" linkLabel="Projects">
            {upcomingDeadlines?.length ? (
              <ul>
                {upcomingDeadlines.map((d: any) => {
                  const date = localDateStr(new Date(d.deadline));
                  return (
                    <li key={d._id} className="flex items-baseline justify-between gap-3 border-b border-line py-2.5 text-xs last:border-0">
                      <span className="min-w-0 truncate font-semibold text-primary">{d.title}</span>
                      <span className={`shrink-0 ${date === today ? 'font-bold text-rose-700 dark:text-rose-300' : 'text-secondary'}`}>
                        {dueLabel(date, today)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyNote>No project is due this week.</EmptyNote>
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-5">
          <Figures
            items={[
              {
                label: 'Money in this month',
                value: money(stats?.thisMonthIncome),
                note: `${growth > 0 ? '+' : ''}${growth}% from last month`,
                href: '/finance',
              },
              { label: 'Money out this month', value: money(stats?.thisMonthExpenses), note: `${money(stats?.totalExpenses)} in total`, href: '/finance' },
              { label: 'Profit so far', value: money(stats?.netProfit), note: 'All income less all expenses', href: '/finance' },
              { label: 'Waiting to be paid', value: money(stats?.pendingMilestoneValue), note: 'Pending milestones', href: '/marketplace' },
              { label: 'Active projects', value: stats?.activeProjects || 0, note: `${stats?.totalProjects || 0} in total`, href: '/projects' },
              { label: 'Clients', value: stats?.activeClients || 0, href: '/marketplace/clients' },
            ]}
          />

          <section className="rounded-2xl bg-sun px-4 py-3.5 text-sun-ink sm:px-5" aria-label="Summary">
            <div className="flex items-start gap-3">
              <p className="min-w-0 flex-1 text-xs font-medium leading-relaxed">
                {currentAiInsights || 'No summary yet. Press refresh to write one from your numbers.'}
              </p>
              <button
                type="button"
                onClick={handleRefreshAiBriefing}
                disabled={isRefreshingAi}
                aria-label="Write a new summary"
                title="Write a new summary"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-xl hover:bg-black/10 disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${isRefreshingAi ? 'animate-spin' : ''}`} />
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs font-bold">
              {COPILOT_PROMPTS.map((prompt) => (
                <button key={prompt} type="button" onClick={() => askCopilot(prompt)} className="inline-flex min-h-9 items-center gap-1.5 underline-offset-4 hover:underline">
                  <Bot className="h-4 w-4" /> {prompt}
                </button>
              ))}
            </div>
          </section>

          <Panel
            title="Cash flow"
            action={
              <div role="group" aria-label="Period" className="flex rounded-xl border border-line p-0.5">
                {PERIODS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={period.id === p.id}
                    onClick={() => setPeriod(p)}
                    className={`min-h-9 rounded-[10px] px-3 text-xs font-semibold ${period.id === p.id ? 'bg-rail text-white dark:bg-brand' : 'text-secondary hover:text-primary'}`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            }
          >
            <p className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-secondary">
              <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-brand-ink" /> In <b className="text-primary">{money(cashIn)}</b></span>
              <span className="inline-flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-rose-600" /> Out <b className="text-primary">{money(cashOut)}</b></span>
              <span>Left over <b className="text-primary">{money(cashIn - cashOut)}</b></span>
            </p>
            <div className="h-[250px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 5, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="dateStr" stroke="var(--text-secondary)" fontSize={13} axisLine={false} tickLine={false} tickMargin={8} minTickGap={24} />
                  <YAxis stroke="var(--text-secondary)" fontSize={13} axisLine={false} tickLine={false} width={64} tickFormatter={(v) => money(v)} />
                  <Tooltip content={<ChartTip />} cursor={{ stroke: 'var(--text-secondary)' }} />
                  <Area type="monotone" dataKey="Income" stroke="var(--brand-ink)" strokeWidth={2.5} fill="var(--brand-ink)" fillOpacity={0.12} />
                  <Area type="monotone" dataKey="Expense" stroke="#e11d48" strokeWidth={2.5} fill="#e11d48" fillOpacity={0.06} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Income by platform" href="/marketplace" linkLabel="Marketplace"><ShareRows rows={platformRows} /></Panel>
            <Panel title="Projects by stage" href="/projects" linkLabel="Projects"><ShareRows rows={stageRows} /></Panel>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Latest marketplace projects" href="/marketplace">
              {recentMarketplaceProjects?.length ? (
                <ul>
                  {recentMarketplaceProjects.map((mp: any) => (
                    <li key={mp._id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-b border-line py-2.5 text-xs last:border-0">
                      <span className="truncate font-semibold text-primary">{mp.title}</span>
                      <span className="font-semibold tabular-nums text-primary">{mp.budget}</span>
                      <span className="truncate text-secondary">{mp.clientName} on {mp.platform}</span>
                      <span className="text-right text-secondary">{mp.status}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyNote>No marketplace project yet.</EmptyNote>
              )}
            </Panel>
            <Panel title="Latest income and expenses" href="/finance">
              {recentTransactions?.length ? (
                <ul>
                  {recentTransactions.slice(0, 5).map((t: any) => (
                    <li key={t._id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 border-b border-line py-2.5 text-xs last:border-0">
                      <span className="truncate font-semibold text-primary">{t.description || t.category || t.platform}</span>
                      <span className={`font-semibold tabular-nums ${isIncome(t.type) ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'}`}>
                        {isIncome(t.type) ? '+' : '-'}{money(t.amount)}
                      </span>
                      <span className="truncate text-secondary">{t.platform}</span>
                      <span className="text-right text-secondary">{t.date && shortDate(t.date)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyNote>Nothing recorded yet.</EmptyNote>
              )}
            </Panel>
          </div>
        </div>
      </div>

      {(islamicQuote?.quote || islamicQuote?.text) && (
        <figure className="px-1 text-xs text-secondary">
          <blockquote className="inline">{islamicQuote.quote || islamicQuote.text}</blockquote>
          {islamicQuote.source && <figcaption className="ml-2 inline font-semibold">{islamicQuote.source}</figcaption>}
        </figure>
      )}

      {entryOpen && <EntryDialog onClose={() => setEntryOpen(false)} onSaved={() => { setEntryOpen(false); router.refresh(); }} />}
    </div>
  );
}

function EntryDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ type: 'Income', amount: '', platform: 'Direct', description: '', date: localDateStr() });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useScrollLock(true);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    const res = await createTransaction(form).catch(() => null);
    setSaving(false);
    if (res?.success) {
      toast.success(`${form.type} of ${money(Number(form.amount))} saved`);
      onSaved();
    } else {
      setError(res?.error || 'Could not save. Try again.');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/50 sm:items-center sm:p-6">
      <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Add income or expense"
        onSubmit={submit}
        className="relative z-10 w-full max-w-md space-y-4 rounded-t-3xl border border-line bg-surface p-5 shadow-2xl sm:rounded-3xl sm:p-6"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-primary">Add income or expense</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-xl text-secondary hover:bg-surface-raised hover:text-primary">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-4 text-xs font-semibold text-primary">
          <label>
            Type
            <select value={form.type} onChange={set('type')} className={`${fieldClass} mt-1`}>
              <option>Income</option>
              <option>Expense</option>
            </select>
          </label>
          <label>
            Amount in USD
            <input type="number" required autoFocus min="0.01" step="0.01" value={form.amount} onChange={set('amount')} className={`${fieldClass} mt-1`} />
          </label>
          <label>
            Platform
            <select value={form.platform} onChange={set('platform')} className={`${fieldClass} mt-1`}>
              {PLATFORMS.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label>
            Date
            <input type="date" required value={form.date} onChange={set('date')} className={`${fieldClass} mt-1`} />
          </label>
          <label className="col-span-2">
            What was it for?
            <input type="text" value={form.description} onChange={set('description')} className={`${fieldClass} mt-1`} />
          </label>
        </div>
        {error && <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">{error}</p>}
        <div className="flex justify-end gap-2.5">
          <button type="button" onClick={onClose} className={quietButton}>Cancel</button>
          <button type="submit" disabled={saving} className={primaryButton}>{saving ? 'Saving' : 'Save'}</button>
        </div>
      </form>
    </div>
  );
}
