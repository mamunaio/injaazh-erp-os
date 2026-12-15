'use client';

import React, { useCallback } from 'react';
import { useRouter } from 'next/navigation';
import DashboardView from '@/components/leadGen/DashboardView';
import { useLeadGen } from '../LeadGenContext';
import { useUser } from '@/components/layout/UserContext';
import { addDays, localDateStr, nextDueAfter } from '@/lib/leadGen/dashboardMetrics';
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

/** Days until the next follow-up after a prospect is marked as contacted. */
const FOLLOW_UP_GAP_DAYS = 3;

export default function DashboardSubPage() {
  const {
    data,
    refreshing,
    fetchState,
    openEditLead,
    openNewLead,
    handleUpdateProspect,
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
        <Loader2 className="h-8 w-8 animate-spin text-[#6324FC]" />
      </div>
    );
  }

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
        onContacted: async (id) => {
          const today = localDateStr();
          await handleUpdateProspect(id, { lastContact: today, nextFollowUp: addDays(today, FOLLOW_UP_GAP_DAYS) });
        },
        onSnooze: async (id, days) => {
          await handleUpdateProspect(id, { nextFollowUp: addDays(localDateStr(), days) });
        },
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
