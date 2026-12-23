'use client';

import React from 'react';
import ProspectsView from '@/components/leadGen/ProspectsView';
import { useLeadGen } from '../LeadGenContext';
import { useUser } from '@/components/layout/UserContext';
import { Loader2 } from 'lucide-react';

export default function ProspectsSubPage() {
  const {
    data,
    openNewLead,
    openEditLead,
    handleDeleteProspect,
    handleUpdateStatus,
    handleUpdateReplyTag,
    handleUpdateProspect,
    openImportModal,
  } = useLeadGen();
  const { user } = useUser();

  if (!data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-ink" />
      </div>
    );
  }

  return (
    <ProspectsView
      prospects={data.prospects || []}
      onOpenNewModal={openNewLead}
      onEditProspect={openEditLead}
      onDeleteProspect={handleDeleteProspect}
      onUpdateStatus={handleUpdateStatus}
      onUpdateReplyTag={handleUpdateReplyTag}
      onUpdateProspect={handleUpdateProspect}
      readOnly={user?.role === 'viewer'}
      onOpenImportModal={openImportModal}
    />
  );
}
