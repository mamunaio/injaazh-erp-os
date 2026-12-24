'use client';

import React from 'react';
import TimeLogView from '@/components/leadGen/TimeLogView';
import { useLeadGen } from '../LeadGenContext';
import { LeadGenSkeleton } from '@/components/skeletons/PageSkeleton';

export default function TimeTrackingSubPage() {
  const { data, handleAddTimeLog, handleUpdateTimeLog, handleDeleteTimeLog } = useLeadGen();

  if (!data) {
    return <LeadGenSkeleton />;
  }

  return (
    <TimeLogView
      timeLogs={data.timeLogs || []}
      clients={data.clients || []}
      onAddTimeLog={handleAddTimeLog}
      onUpdateTimeLog={handleUpdateTimeLog}
      onDeleteTimeLog={handleDeleteTimeLog}
    />
  );
}
