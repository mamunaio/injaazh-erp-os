'use client';

import React, { useMemo } from 'react';
import DailyLogView from '@/components/leadGen/DailyLogView';
import { autoDailyLogs } from '@/lib/leadGen/steps';
import { useLeadGen } from '../LeadGenContext';
import { LeadGenSkeleton } from '@/components/skeletons/PageSkeleton';

export default function DailyOutreachSubPage() {
  const { data, handleAddDailyLog, handleUpdateDailyLog, handleDeleteDailyLog } = useLeadGen();
  const prospects = data?.prospects;
  const autoLogs = useMemo(() => autoDailyLogs(prospects || []), [prospects]);

  if (!data) {
    return <LeadGenSkeleton />;
  }

  return (
    <DailyLogView
      dailyLogs={data.dailyLogs || []}
      autoLogs={autoLogs}
      settings={data.settings}
      onAddDailyLog={handleAddDailyLog}
      onUpdateDailyLog={handleUpdateDailyLog}
      onDeleteDailyLog={handleDeleteDailyLog}
    />
  );
}
