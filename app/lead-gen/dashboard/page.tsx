'use client';

import React, { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import DashboardView from '@/components/leadGen/DashboardView';
import { useLeadGen } from '../LeadGenContext';
import { useUser } from '@/components/layout/UserContext';
import { addDays, localDateStr, nextDueAfter } from '@/lib/leadGen/dashboardMetrics';
import { prospectTitle, statusPatch } from '@/lib/leadGen/channels';
import { dueLabel } from '@/lib/leadGen/focusQueue';
import { sentPatch, undoPatch } from '@/lib/leadGen/steps';
import { undoToast } from '@/components/leadGen/undoToast';
import type { Prospect } from '@/types/leadGen';
import { Loader2 } from 'lucide-react';

const ROUTES: Record<string, string> = {
  dashboard: '/lead-gen/dashboard',
  prospects: '/lead-gen/prospects',
  'daily-log': '/lead-gen/daily-outreach',
  clients: '/lead-gen/clients',
  'time-log': '/lead-gen/time-tracking',
  tasks: '/lead-gen/team-tasks',
  calendar: '/lead-gen/delivery-sops',
  financials: '/lead-gen/financials',
  settings: '/lead-gen/settings',
};

export default function DashboardSubPage() {
  const {
    data,
    refreshing,
    fetchState,
    openEditLead,
    openNewLead,
    handleUpdateProspect,
    handleScheduleProspects,
    handleUpdateDeliveryItem,
    handleUpdateInvoice,
    handleUpdateTask,
  } = useLeadGen();
  const { user } = useUser();
  const router = useRouter();

  const handleNavigateTab = useCallback(
    (tab: string) => router.push(ROUTES[tab] || `/lead-gen/${tab}`),
    [router]
  );

  if (!data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-ink" />
      </div>
    );
  }

  /** Saves a change to one prospect, says what comes next, and offers to take it back. */
  const save = async (id: string, change: (p: Prospect, today: string) => Partial<Prospect>, done: string) => {
    const p = data.prospects.find((x) => x.id === id);
    if (!p) return;
    const today = localDateStr();
    const patch = change(p, today);
    if (!(await handleUpdateProspect(id, patch))) return;
    const next = patch.nextFollowUp && patch.nextFollowUp !== today ? `, next follow-up ${dueLabel(patch.nextFollowUp, today)}` : '';
    undoToast(`${prospectTitle(p)}: ${done}${next}`, () => void handleUpdateProspect(id, undoPatch(p)));
  };

  const schedule = async (dates: { id: string; nextFollowUp: string }[]) => {
    const before = dates.map(({ id }) => ({ id, nextFollowUp: data.prospects.find((p) => p.id === id)?.nextFollowUp || '' }));
    if (!(await handleScheduleProspects(dates))) return;
    undoToast(dates.length === 1 ? 'Follow-up date set' : `${dates.length} follow-up dates set`, () => void handleScheduleProspects(before));
  };

  return (
    <DashboardView
      data={data}
      onNavigateTab={handleNavigateTab}
      onSelectProspect={openEditLead}
      onNewProspect={openNewLead}
      onRefresh={() => fetchState(true)}
      refreshing={refreshing}
      readOnly={user?.role === 'viewer'}
      actions={{
        onContacted: (id) => save(id, sentPatch, 'contacted'),
        onSent: (id) => save(id, sentPatch, 'message sent'),
        onAccepted: (id) => save(id, (p, today) => statusPatch(p, 'Connected', today), 'accepted'),
        onSnooze: (id, days) => save(id, (_, today) => ({ nextFollowUp: addDays(today, days) }), 'moved'),
        onSnoozeAll: (ids, days) =>
          schedule(ids.map((id) => ({ id, nextFollowUp: addDays(localDateStr(), days) }))),
        onSchedule: schedule,
        onDeliverableDone: async (id) => {
          const item = data.deliveryCalendar.find((d) => d.id === id);
          if (!item) return;
          const today = localDateStr();
          await handleUpdateDeliveryItem(id, {
            lastDone: today,
            nextDue: nextDueAfter(today, item.frequency),
            status: 'Good',
          });
        },
        onInvoicePaid: async (id) => {
          await handleUpdateInvoice(id, { status: 'Paid', paidDate: localDateStr() });
        },
        onTaskDone: async (id) => {
          await handleUpdateTask(id, { status: 'Done' });
        },
      }}
    />
  );
}
