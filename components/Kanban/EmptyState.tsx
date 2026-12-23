'use client';

import React from 'react';
import { Plus } from 'lucide-react';
import { ProjectStatus } from '@/types/kanban';
import { useBoardContext } from './BoardContext';

interface EmptyStateProps {
  status: ProjectStatus;
}

export default function EmptyState({ status }: EmptyStateProps) {
  const { addProject } = useBoardContext();

  return (
    <div
      onClick={() => addProject(status)}
      className="min-h-[140px] w-full rounded-2xl border-2 border-dashed border-line hover:border-brand/50 flex flex-col items-center justify-center cursor-pointer transition-all duration-200 group bg-surface-raised hover:bg-surface-raised"
    >
      <div className="w-9 h-9 rounded-xl bg-brand/10 dark:bg-brand/20 text-brand-ink flex items-center justify-center mb-2 transition-transform">
        <Plus size={16} />
      </div>
      <p className="text-xs font-heading font-bold text-primary">No projects</p>
      <p className="text-[13px] text-secondary mt-0.5">Click or drag here</p>
    </div>
  );
}
