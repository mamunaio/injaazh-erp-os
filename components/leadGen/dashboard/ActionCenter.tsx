'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  FileWarning,
  Hourglass,
  ListTodo,
  Loader2,
  PhoneOutgoing,
  UserRound,
} from 'lucide-react';
import type { ActionItem, ActionKind, ActionSeverity } from '@/lib/leadGen/dashboardMetrics';
import { Panel, PanelHeader, money } from './parts';

export interface ActionHandlers {
  onContacted: (prospectId: string) => Promise<void>;
  onSnooze: (prospectId: string, days: number) => Promise<void>;
  onOpenProspect: (prospectId: string) => void;
  onDeliverableDone: (itemId: string) => Promise<void>;
  onInvoicePaid: (invoiceId: string) => Promise<void>;
  onTaskDone: (taskId: string) => Promise<void>;
}

const KIND_META: Record<ActionKind, { label: string; icon: React.ElementType }> = {
  followup: { label: 'Follow-ups', icon: UserRound },
  deliverable: { label: 'Deliverables', icon: CalendarClock },
  invoice: { label: 'Invoices', icon: FileWarning },
  task: { label: 'Team tasks', icon: ListTodo },
};

const SEVERITY_META: Record<ActionSeverity, { label: string; className: string; icon: React.ElementType }> = {
  overdue: {
    label: 'Overdue',
    className: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30',
    icon: AlertTriangle,
  },
  blocked: {
    label: 'Blocked',
    className: 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/30',
    icon: AlertTriangle,
  },
  today: {
    label: 'Due today',
    className: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30',
    icon: Clock,
  },
  soon: {
    label: 'Due soon',
    className: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/30',
    icon: Hourglass,
  },
};

function dueText(item: ActionItem): string {
  if (!item.due) return '';
  if (item.daysLate > 0) return `${item.daysLate}d late`;
  if (item.daysLate === 0) return 'today';
  return `in ${-item.daysLate}d`;
}

const FILTERS: ('all' | ActionKind)[] = ['all', 'followup', 'deliverable', 'invoice', 'task'];

export default function ActionCenter({
  items,
  handlers,
  readOnly,
}: {
  items: ActionItem[];
  handlers: ActionHandlers;
  readOnly: boolean;
}) {
  const [filter, setFilter] = useState<'all' | ActionKind>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: items.length };
    items.forEach((i) => (c[i.kind] = (c[i.kind] || 0) + 1));
    return c;
  }, [items]);

  const visible = items.filter((i) => filter === 'all' || i.kind === filter);
  const shown = showAll ? visible : visible.slice(0, 7);
  const overdueCount = items.filter((i) => i.severity === 'overdue' || i.severity === 'blocked').length;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  const ActionButton = ({
    id,
    label,
    icon: Icon,
    onClick,
    primary,
  }: {
    id: string;
    label: string;
    icon: React.ElementType;
    onClick: () => Promise<void>;
    primary?: boolean;
  }) => (
    <button
      type="button"
      disabled={readOnly || busy !== null}
      onClick={(e) => {
        e.stopPropagation();
        run(id, onClick);
      }}
      title={readOnly ? 'Read-only account' : label}
      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-heading font-bold transition disabled:opacity-40 disabled:cursor-not-allowed ${
        primary
          ? 'bg-[#6324FC] text-white hover:bg-[#5219e0]'
          : 'border border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/10'
      }`}
    >
      {busy === id ? <Loader2 size={12} className="animate-spin" /> : <Icon size={12} />}
      {label}
    </button>
  );

  return (
    <Panel accent="#F59E0B" className="h-full flex flex-col">
      <PanelHeader
        icon={<BellRing className="h-4.5 w-4.5 text-amber-500" size={18} />}
        title="Action Center"
        subtitle={
          items.length === 0
            ? 'Nothing needs your attention right now.'
            : `${items.length} item${items.length === 1 ? '' : 's'} need attention${overdueCount ? ` · ${overdueCount} overdue or blocked` : ''}`
        }
      />

      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {FILTERS.filter((f) => f === 'all' || counts[f]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-heading font-bold border transition ${
                filter === f
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                  : 'border-black/10 dark:border-white/10 text-secondary hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {f === 'all' ? 'All' : KIND_META[f].label} <span className="font-mono opacity-70">{counts[f]}</span>
            </button>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-500/80 mb-2" />
          <p className="text-sm font-heading font-bold text-slate-900 dark:text-white">All clear</p>
          <p className="text-xs text-secondary mt-1">No overdue follow-ups, deliverables, invoices or blocked tasks.</p>
        </div>
      ) : (
        <ul className="space-y-2 flex-1">
          {shown.map((item) => {
            const sev = SEVERITY_META[item.severity];
            const SevIcon = sev.icon;
            const KindIcon = KIND_META[item.kind].icon;
            return (
              <li
                key={item.id}
                onClick={item.kind === 'followup' ? () => handlers.onOpenProspect(item.refId) : undefined}
                className={`flex flex-col sm:flex-row sm:items-center gap-2.5 rounded-2xl border border-black/5 dark:border-white/5 bg-slate-50/80 dark:bg-[#11131a] p-3 transition ${
                  item.kind === 'followup' ? 'cursor-pointer hover:border-[#6324FC]/30' : ''
                }`}
              >
                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-black/5 dark:bg-white/5 flex items-center justify-center shrink-0 text-secondary">
                    <KindIcon size={15} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-heading font-bold text-slate-900 dark:text-white truncate">{item.title}</p>
                    <p className="text-[11px] text-secondary truncate">
                      {item.subtitle}
                      {item.amount !== undefined && <span className="font-mono font-bold"> · {money(item.amount)}</span>}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap sm:justify-end shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-heading font-bold ${sev.className}`}
                  >
                    <SevIcon size={11} />
                    {sev.label}
                    {item.due && item.severity !== 'today' && <span className="font-mono">· {dueText(item)}</span>}
                  </span>

                  {item.kind === 'followup' && (
                    <>
                      <ActionButton
                        id={`${item.id}-contacted`}
                        label="Contacted"
                        icon={PhoneOutgoing}
                        primary
                        onClick={() => handlers.onContacted(item.refId)}
                      />
                      <ActionButton
                        id={`${item.id}-snooze`}
                        label="+2 days"
                        icon={Clock}
                        onClick={() => handlers.onSnooze(item.refId, 2)}
                      />
                    </>
                  )}
                  {item.kind === 'deliverable' && (
                    <ActionButton
                      id={`${item.id}-done`}
                      label="Done"
                      icon={Check}
                      primary
                      onClick={() => handlers.onDeliverableDone(item.refId)}
                    />
                  )}
                  {item.kind === 'invoice' && (
                    <ActionButton
                      id={`${item.id}-paid`}
                      label="Mark paid"
                      icon={Check}
                      primary
                      onClick={() => handlers.onInvoicePaid(item.refId)}
                    />
                  )}
                  {item.kind === 'task' && (
                    <ActionButton
                      id={`${item.id}-done`}
                      label="Done"
                      icon={Check}
                      primary
                      onClick={() => handlers.onTaskDone(item.refId)}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {visible.length > 7 && (
        <button
          type="button"
          onClick={() => setShowAll((s) => !s)}
          className="mt-3 text-xs font-heading font-bold text-[#6324FC] dark:text-[#00E5FF] hover:underline self-start"
        >
          {showAll ? 'Show less' : `Show all ${visible.length}`}
        </button>
      )}
    </Panel>
  );
}
