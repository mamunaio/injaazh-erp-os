'use client';

import React from 'react';
import TeamTasksView from '@/components/leadGen/TeamTasksView';
import { useLeadGen } from '../LeadGenContext';
import { LeadGenSkeleton } from '@/components/skeletons/PageSkeleton';

export default function TeamTasksSubPage() {
  const { data, handleAddTask, handleUpdateTask, handleDeleteTask } = useLeadGen();

  if (!data) {
    return <LeadGenSkeleton />;
  }

  return (
    <TeamTasksView
      tasks={data.teamTasks || []}
      onAddTask={handleAddTask}
      onUpdateTask={handleUpdateTask}
      onDeleteTask={handleDeleteTask}
    />
  );
}
