'use client';

import { Figures } from '@/components/ui/page';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function TelemetryCards({ ws }: { ws: SeoWorkspace }) {
  const { statusFilter, setStatusFilter, workspaceTelemetry } = ws;

  return (
    <Figures
      items={workspaceTelemetry.map((k) => ({
        label: k.label,
        value: k.value,
        note: k.subtitle,
        onClick: () => setStatusFilter(statusFilter === k.filterValue ? 'All' : k.filterValue),
        active: statusFilter === k.filterValue,
      }))}
    />
  );
}
