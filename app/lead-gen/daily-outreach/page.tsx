'use client';

import React, { useMemo } from 'react';
import DailyLogView from '@/components/leadGen/DailyLogView';
import { autoDailyLogs } from '@/lib/leadGen/steps';
import { useLeadGen } from '../LeadGenContext';
import { Loader2 } from 'lucide-react';

export default function DailyOutreachSubPage() {
  const { data, handleAddDailyLog, handleUpdateDailyLog, handleDeleteDailyLog } = useLeadGen();
  const prospects = data?.prospects;
  const autoLogs = useMemo(() => autoDailyLogs(prospects || []), [prospects]);

  if (!data) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-ink" />
      </div>
    );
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
