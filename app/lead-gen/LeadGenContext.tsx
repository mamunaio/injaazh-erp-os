'use client';

import React, { createContext, Suspense, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { notify } from '@/lib/notify';
import { prospectTitle, statusPatch } from '@/lib/leadGen/channels';
import { undoPatch, type UndoPatch } from '@/lib/leadGen/steps';
import { undoToast } from '@/components/leadGen/undoToast';
import { ERP_CHANGED } from '@/lib/copilot/types';
import { localDateStr } from '@/lib/leadGen/dashboardMetrics';
import {
  DatabaseState,
  Prospect,
  ProspectStatus,
  ReplyTag,
  DailyLog,
  Client,
  TimeLog,
  TeamTask,
  DeliveryItem,
  Invoice,
  Expense,
  SystemSettings,
} from '@/types/leadGen';

interface LeadGenContextType {
  data: DatabaseState | null;
  loading: boolean;
  refreshing: boolean;
  fetchState: (isSilent?: boolean) => Promise<void>;

  // Modals state
  isLeadModalOpen: boolean;
  editingProspect: Prospect | null;
  openNewLead: () => void;
  openEditLead: (prospect: Prospect) => void;
  closeLeadModal: () => void;
  handleSaveLead: (formData: Partial<Prospect>) => Promise<void>;

  isImportModalOpen: boolean;
  openImportModal: () => void;
  closeImportModal: () => void;

  // CRUD Handlers
  handleDeleteProspect: (id: string) => Promise<void>;
  handleUpdateStatus: (id: string, newStatus: ProspectStatus) => Promise<void>;
  handleUpdateReplyTag: (id: string, newTag: ReplyTag) => Promise<void>;
  handleUpdateProspect: (id: string, patch: Partial<Prospect> | UndoPatch) => Promise<boolean>;
  handleScheduleProspects: (dates: { id: string; nextFollowUp: string }[]) => Promise<boolean>;

  handleAddDailyLog: (logData: Omit<DailyLog, 'id'>) => Promise<void>;
  handleUpdateDailyLog: (id: string, patch: Partial<DailyLog>) => Promise<void>;
  handleDeleteDailyLog: (id: string) => Promise<void>;

  handleAddClient: (clientData: Omit<Client, 'id'>) => Promise<void>;
  handleUpdateClient: (id: string, patch: Partial<Client>) => Promise<void>;
  handleDeleteClient: (id: string) => Promise<void>;

  handleAddTimeLog: (logData: Omit<TimeLog, 'id'>) => Promise<void>;
  handleUpdateTimeLog: (id: string, patch: Partial<TimeLog>) => Promise<void>;
  handleDeleteTimeLog: (id: string) => Promise<void>;

  handleAddTask: (taskData: Omit<TeamTask, 'id'>) => Promise<void>;
  handleUpdateTask: (id: string, patch: Partial<TeamTask>) => Promise<void>;
  handleDeleteTask: (id: string) => Promise<void>;

  handleAddDeliveryItem: (itemData: Omit<DeliveryItem, 'id'>) => Promise<void>;
  handleUpdateDeliveryItem: (id: string, patch: Partial<DeliveryItem>) => Promise<void>;
  handleDeleteDeliveryItem: (id: string) => Promise<void>;

  handleAddInvoice: (invData: Omit<Invoice, 'id'>) => Promise<void>;
  handleUpdateInvoice: (id: string, patch: Partial<Invoice>) => Promise<void>;
  handleDeleteInvoice: (id: string) => Promise<void>;

  handleAddExpense: (expData: Omit<Expense, 'id'>) => Promise<void>;
  handleUpdateExpense: (id: string, patch: Partial<Expense>) => Promise<void>;
  handleDeleteExpense: (id: string) => Promise<void>;

  handleUpdateSettings: (newSettings: Partial<SystemSettings>) => Promise<void>;
  handleExportExcel: () => void;
  handleResetDatabase: () => Promise<void>;
}

const LeadGenContext = createContext<LeadGenContextType | null>(null);

export function LeadGenProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<DatabaseState | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modals state
  const [isLeadModalOpen, setIsLeadModalOpen] = useState(false);
  const [editingProspect, setEditingProspect] = useState<Prospect | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const fetchState = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    try {
      const res = await fetch('/api/lead-gen/full-state');
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error('Failed to load lead gen state:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchState();
  }, [fetchState]);

  // The Copilot can change a lead while this page is open.
  useEffect(() => {
    const reload = () => void fetchState(true);
    window.addEventListener(ERP_CHANGED, reload);
    return () => window.removeEventListener(ERP_CHANGED, reload);
  }, [fetchState]);

  // Lead Modal Handlers
  const openNewLead = () => {
    setEditingProspect(null);
    setIsLeadModalOpen(true);
  };

  const openEditLead = (prospect: Prospect) => {
    setEditingProspect(prospect);
    setIsLeadModalOpen(true);
  };

  const closeLeadModal = () => {
    setIsLeadModalOpen(false);
    setEditingProspect(null);
  };

  // Resolves only once the server has saved; on failure it throws, so the dialog stays open with what was typed.
  const handleSaveLead = async (formData: Partial<Prospect>) => {
    const editing = editingProspect;
    const res = await fetch(editing ? `/api/lead-gen/prospects/${editing.id}` : '/api/lead-gen/prospects', {
      method: editing ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editing ? { ...formData, today: localDateStr() } : formData),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error || 'Could not save the prospect');

    const saved: Prospect = await res.json();
    setData((prev) =>
      prev
        ? {
            ...prev,
            prospects: editing
              ? prev.prospects.map((p) => (p.id === saved.id ? saved : p))
              : [saved, ...prev.prospects],
          }
        : null
    );
    closeLeadModal();
    if (editing) {
      notify.edit(`Saved ${prospectTitle(saved)}`);
    } else {
      notify.instant({
        type: 'lead',
        sound: 'edit',
        message: `New prospect added: ${prospectTitle(saved)}`,
        link: '/lead-gen/prospects',
      });
    }
  };

  const handleDeleteProspect = async (id: string) => {
    const previous = data?.prospects;
    setData((prev) => (prev ? { ...prev, prospects: prev.prospects.filter((p) => p.id !== id) } : null));

    const res = await fetch(`/api/lead-gen/prospects/${id}`, { method: 'DELETE' }).catch(() => null);
    if (res?.ok) {
      notify.delete('Prospect deleted');
      return;
    }
    if (previous) setData((prev) => (prev ? { ...prev, prospects: previous } : null));
    notify.error('Could not delete the prospect');
  };

  const handleUpdateStatus = async (id: string, newStatus: ProspectStatus) => {
    const p = data?.prospects.find((x) => x.id === id);
    const saved = await handleUpdateProspect(id, statusPatch(p, newStatus, localDateStr()));
    if (!saved || !p) return;
    if (newStatus === 'Won') {
      notify.instant({
        type: 'payment',
        sound: 'income',
        message: `Deal closed: ${p.company || 'Prospect'} marked as Won`,
        link: '/lead-gen/clients',
      });
    } else {
      // Statuses feed the counts, so a slip has to be easy to take back.
      undoToast(`${prospectTitle(p)}: ${newStatus}`, () => void handleUpdateProspect(id, undoPatch(p)));
    }
  };

  const handleUpdateReplyTag = async (id: string, newTag: ReplyTag) => {
    const saved = await handleUpdateProspect(id, { replyTag: newTag });
    if (saved) notify.edit(`Reply set to ${newTag}`);
  };

  // Partial update behind every inline change. Rolls back on failure.
  const handleUpdateProspect = async (id: string, patch: Partial<Prospect> | UndoPatch): Promise<boolean> => {
    const previous = data?.prospects.find((p) => p.id === id);
    const merge = (fields: Partial<Prospect>) =>
      setData((prev) =>
        prev ? { ...prev, prospects: prev.prospects.map((p) => (p.id === id ? { ...p, ...fields } : p)) } : null
      );
    const { undo: _undo, ...fields } = patch as UndoPatch;
    merge(fields);
    try {
      const res = await fetch(`/api/lead-gen/prospects/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...patch, today: localDateStr() }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error || 'Update failed');
      // The server decides which steps were reached; the counts on screen follow from them.
      const saved: Prospect = await res.json();
      merge({ steps: saved.steps, replySynced: saved.replySynced });
      return true;
    } catch (err) {
      if (previous) {
        setData((prev) =>
          prev ? { ...prev, prospects: prev.prospects.map((p) => (p.id === id ? previous : p)) } : null
        );
      }
      notify.error((err as Error).message || 'Could not update prospect');
      return false;
    }
  };

  // Sets several follow-up dates in one request. Rolls back on failure.
  const handleScheduleProspects = async (dates: { id: string; nextFollowUp: string }[]): Promise<boolean> => {
    const apply = (list: { id: string; nextFollowUp?: string }[]) => {
      const byId = new Map(list.map((d) => [d.id, d.nextFollowUp || '']));
      setData((prev) =>
        prev
          ? { ...prev, prospects: prev.prospects.map((p) => (byId.has(p.id) ? { ...p, nextFollowUp: byId.get(p.id) } : p)) }
          : null
      );
    };
    const before = (data?.prospects || []).filter((p) => dates.some((d) => d.id === p.id));
    apply(dates);
    const res = await fetch('/api/lead-gen/prospects', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ updates: dates }),
    }).catch(() => null);
    if (res?.ok) return true;
    apply(before);
    notify.error('Could not save the follow-up dates');
    return false;
  };

  // Daily Log Handlers
  const handleAddDailyLog = async (logData: Omit<DailyLog, 'id'>) => {
    notify.success('Daily outreach activity logged');
    const res = await fetch('/api/lead-gen/daily-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(logData),
    });
    if (res.ok) {
      const created = await res.json();
      setData((prev) =>
        prev
          ? {
              ...prev,
              dailyLogs: [created, ...prev.dailyLogs],
            }
          : null
      );
    }
  };

  const handleUpdateDailyLog = async (id: string, patch: Partial<DailyLog>) => {
    notify.edit('Daily outreach log updated');
    setData((prev) =>
      prev
        ? {
            ...prev,
            dailyLogs: prev.dailyLogs.map((d) => (d.id === id ? { ...d, ...patch } : d)),
          }
        : null
    );
    await fetch(`/api/lead-gen/daily-log/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  };

  const handleDeleteDailyLog = async (id: string) => {
    notify.delete('Daily outreach log deleted');
    setData((prev) =>
      prev
        ? {
            ...prev,
            dailyLogs: prev.dailyLogs.filter((d) => d.id !== id),
          }
        : null
    );
    await fetch(`/api/lead-gen/daily-log/${id}`, {
      method: 'DELETE',
    });
  };

  // Client Handlers
  const handleAddClient = async (clientData: Omit<Client, 'id'>) => {
    notify.instant({
      type: 'lead',
      sound: 'success',
      message: `New client onboarded: ${clientData.name} ($${clientData.monthlyRetainer || 0}/mo)`,
      link: '/lead-gen/clients'
    });

    const res = await fetch('/api/lead-gen/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(clientData),
    });
    if (res.ok) {
      const created = await res.json();
      setData((prev) =>
        prev
          ? {
              ...prev,
              clients: [created, ...prev.clients],
            }
          : null
      );
    }
  };

  const handleUpdateClient = async (id: string, patch: Partial<Client>) => {
    notify.edit('Client details updated');
    setData((prev) =>
      prev
        ? {
            ...prev,
            clients: prev.clients.map((c) => (c.id === id ? { ...c, ...patch } : c)),
          }
        : null
    );

    await fetch(`/api/lead-gen/clients/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  };

  const handleDeleteClient = async (id: string) => {
    notify.delete('Client removed');
    setData((prev) =>
      prev
        ? {
            ...prev,
            clients: prev.clients.filter((c) => c.id !== id),
          }
        : null
    );
    await fetch(`/api/lead-gen/clients/${id}`, {
      method: 'DELETE',
    });
  };

  // Time Log Handlers
  const handleAddTimeLog = async (logData: Omit<TimeLog, 'id'>) => {
    notify.success('Time log entry recorded');
    const res = await fetch('/api/lead-gen/time-log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(logData),
    });
    if (res.ok) {
      const created = await res.json();
      setData((prev) =>
        prev
          ? {
              ...prev,
              timeLogs: [created, ...prev.timeLogs],
            }
          : null
      );
    }
  };

  const handleUpdateTimeLog = async (id: string, patch: Partial<TimeLog>) => {
    notify.edit('Time log entry updated');
    setData((prev) =>
      prev
        ? {
            ...prev,
            timeLogs: prev.timeLogs.map((t) => (t.id === id ? { ...t, ...patch } : t)),
          }
        : null
    );
    await fetch(`/api/lead-gen/time-log/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  };

  const handleDeleteTimeLog = async (id: string) => {
    notify.delete('Time log entry deleted');
    setData((prev) =>
      prev
        ? {
            ...prev,
            timeLogs: prev.timeLogs.filter((t) => t.id !== id),
          }
        : null
    );
    await fetch(`/api/lead-gen/time-log/${id}`, {
      method: 'DELETE',
    });
  };

  // Team Task Handlers
  const handleAddTask = async (taskData: Omit<TeamTask, 'id'>) => {
    notify.success('New team task created');
    const res = await fetch('/api/lead-gen/team-tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(taskData),
    });
    if (res.ok) {
      const created = await res.json();
      setData((prev) =>
        prev
          ? {
              ...prev,
              teamTasks: [created, ...prev.teamTasks],
            }
          : null
      );
    }
  };

  const handleUpdateTask = async (id: string, patch: Partial<TeamTask>) => {
    notify.edit('Task status updated');
    setData((prev) =>
      prev
        ? {
            ...prev,
            teamTasks: prev.teamTasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
          }
        : null
    );

    await fetch(`/api/lead-gen/team-tasks/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  };

  const handleDeleteTask = async (id: string) => {
    notify.delete('Task removed');
    setData((prev) =>
      prev
        ? {
            ...prev,
            teamTasks: prev.teamTasks.filter((t) => t.id !== id),
          }
        : null
    );
    await fetch(`/api/lead-gen/team-tasks/${id}`, {
      method: 'DELETE',
    });
  };

  // Delivery Calendar Handlers
  const handleAddDeliveryItem = async (itemData: Omit<DeliveryItem, 'id'>) => {
    notify.success('Delivery milestone added');
    const res = await fetch('/api/lead-gen/delivery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(itemData),
    });
    if (res.ok) {
      const created = await res.json();
      setData((prev) =>
        prev
          ? {
              ...prev,
              deliveryCalendar: [created, ...prev.deliveryCalendar],
            }
          : null
      );
    }
  };

  const handleUpdateDeliveryItem = async (id: string, patch: Partial<DeliveryItem>) => {
    notify.edit('Milestone updated');
    setData((prev) =>
      prev
        ? {
            ...prev,
            deliveryCalendar: prev.deliveryCalendar.map((d) => (d.id === id ? { ...d, ...patch } : d)),
          }
        : null
    );

    await fetch(`/api/lead-gen/delivery/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  };

  const handleDeleteDeliveryItem = async (id: string) => {
    notify.delete('Deliverable removed');
    setData((prev) =>
      prev
        ? {
            ...prev,
            deliveryCalendar: prev.deliveryCalendar.filter((d) => d.id !== id),
          }
        : null
    );
    await fetch(`/api/lead-gen/delivery/${id}`, {
      method: 'DELETE',
    });
  };

  // Financials Handlers
  const handleAddInvoice = async (invData: Omit<Invoice, 'id'>) => {
    // 🚀 0ms Instant Feedback
    notify.instant({
      type: 'payment',
      sound: 'income',
      message: `Invoice generated: #${invData.invoiceNumber || 'INV'} for $${invData.amount || 0}`,
      link: '/lead-gen/financials'
    });

    const res = await fetch('/api/lead-gen/invoices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invData),
    });
    if (res.ok) {
      const created = await res.json();
      setData((prev) =>
        prev
          ? {
              ...prev,
              invoices: [created, ...prev.invoices],
            }
          : null
      );
    }
  };

  const handleUpdateInvoice = async (id: string, patch: Partial<Invoice>) => {
    notify.income('Invoice updated');
    setData((prev) =>
      prev
        ? {
            ...prev,
            invoices: prev.invoices.map((i) => (i.id === id ? { ...i, ...patch } : i)),
          }
        : null
    );

    await fetch(`/api/lead-gen/invoices/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  };

  const handleDeleteInvoice = async (id: string) => {
    notify.delete('Invoice removed');
    setData((prev) =>
      prev
        ? {
            ...prev,
            invoices: prev.invoices.filter((i) => i.id !== id),
          }
        : null
    );
    await fetch(`/api/lead-gen/invoices/${id}`, {
      method: 'DELETE',
    });
  };

  const handleAddExpense = async (expData: Omit<Expense, 'id'>) => {
    // 🚀 0ms Instant Feedback
    notify.instant({
      type: 'system',
      sound: 'expense',
      message: `Expense of $${expData.amount} recorded under ${expData.category}`,
      link: '/lead-gen/financials'
    });

    const res = await fetch('/api/lead-gen/expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(expData),
    });
    if (res.ok) {
      const created = await res.json();
      setData((prev) =>
        prev
          ? {
              ...prev,
              expenses: [created, ...prev.expenses],
            }
          : null
      );
    }
  };

  const handleUpdateExpense = async (id: string, patch: Partial<Expense>) => {
    notify.edit('Expense updated');
    setData((prev) =>
      prev
        ? {
            ...prev,
            expenses: prev.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)),
          }
        : null
    );
    await fetch(`/api/lead-gen/expenses/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
  };

  const handleDeleteExpense = async (id: string) => {
    notify.delete('Expense entry deleted');
    setData((prev) =>
      prev
        ? {
            ...prev,
            expenses: prev.expenses.filter((e) => e.id !== id),
          }
        : null
    );
    await fetch(`/api/lead-gen/expenses/${id}`, {
      method: 'DELETE',
    });
  };

  // Settings Handlers
  const handleUpdateSettings = async (newSettings: Partial<SystemSettings>) => {
    const res = await fetch('/api/lead-gen/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newSettings),
    });
    if (res.ok) {
      const updated = await res.json();
      setData((prev) =>
        prev
          ? {
              ...prev,
              settings: updated,
            }
          : null
      );
      notify.success('Settings updated');
    }
  };

  const handleExportExcel = () => {
    // A file download from an API route, not a page navigation.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = '/api/lead-gen/export-excel';
  };

  const handleResetDatabase = async () => {
    const res = await fetch('/api/lead-gen/seed', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        confirmWipe: true,
        confirmationPhrase: 'CONFIRM_SEED_RESET',
      }),
    });
    if (res.ok) {
      fetchState(true);
      notify.delete('Database reset to defaults');
      notify.triggerRefresh();
    } else {
      const errData = await res.json().catch(() => ({}));
      notify.error(errData.error || 'Failed to reset database');
    }
  };

  const openImportModal = () => setIsImportModalOpen(true);
  const closeImportModal = () => setIsImportModalOpen(false);

  return (
    <LeadGenContext.Provider
      value={{
        data,
        loading,
        refreshing,
        fetchState,
        isLeadModalOpen,
        editingProspect,
        openNewLead,
        openEditLead,
        closeLeadModal,
        handleSaveLead,
        isImportModalOpen,
        openImportModal,
        closeImportModal,
        handleDeleteProspect,
        handleUpdateStatus,
        handleUpdateReplyTag,
        handleUpdateProspect,
        handleScheduleProspects,
        handleAddDailyLog,
        handleUpdateDailyLog,
        handleDeleteDailyLog,
        handleAddClient,
        handleUpdateClient,
        handleDeleteClient,
        handleAddTimeLog,
        handleUpdateTimeLog,
        handleDeleteTimeLog,
        handleAddTask,
        handleUpdateTask,
        handleDeleteTask,
        handleAddDeliveryItem,
        handleUpdateDeliveryItem,
        handleDeleteDeliveryItem,
        handleAddInvoice,
        handleUpdateInvoice,
        handleDeleteInvoice,
        handleAddExpense,
        handleUpdateExpense,
        handleDeleteExpense,
        handleUpdateSettings,
        handleExportExcel,
        handleResetDatabase,
      }}
    >
      {children}
      <Suspense fallback={null}>
        <LeadFromLink />
      </Suspense>
    </LeadGenContext.Provider>
  );
}

/** Opens the lead of a link with ?lead=ID, once. */
function LeadFromLink() {
  const { data, openEditLead } = useLeadGen();
  const id = useSearchParams().get('lead');
  const opened = useRef('');
  useEffect(() => {
    if (!id) opened.current = '';
    if (!id || opened.current === id) return;
    const lead = data?.prospects.find((p) => p.id === id);
    if (!lead) return;
    opened.current = id;
    openEditLead(lead);
    // The form can then be closed, and the same link works again.
    window.history.replaceState(null, '', window.location.pathname);
  }, [data, id, openEditLead]);
  return null;
}

export function useLeadGen() {
  const context = useContext(LeadGenContext);
  if (!context) {
    throw new Error('useLeadGen must be used within a LeadGenProvider');
  }
  return context;
}
