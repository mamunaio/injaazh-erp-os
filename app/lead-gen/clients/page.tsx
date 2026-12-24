'use client';

import React from 'react';
import ClientsView from '@/components/leadGen/ClientsView';
import { useLeadGen } from '../LeadGenContext';
import { LeadGenSkeleton } from '@/components/skeletons/PageSkeleton';

export default function ClientsSubPage() {
  const { data, handleAddClient, handleUpdateClient, handleDeleteClient } = useLeadGen();

  if (!data) {
    return <LeadGenSkeleton />;
  }

  return (
    <ClientsView
      clients={data.clients || []}
      timeLogs={data.timeLogs || []}
      settings={data.settings}
      onAddClient={handleAddClient}
      onUpdateClient={handleUpdateClient}
      onDeleteClient={handleDeleteClient}
    />
  );
}
