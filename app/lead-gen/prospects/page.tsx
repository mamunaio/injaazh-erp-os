'use client';

import React from 'react';
import ProspectsView from '@/components/leadGen/ProspectsView';
import { useLeadGen } from '../LeadGenContext';
import { useUser } from '@/components/layout/UserContext';
import { LeadGenSkeleton } from '@/components/skeletons/PageSkeleton';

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
    return <LeadGenSkeleton />;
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
