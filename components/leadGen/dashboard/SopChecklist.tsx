'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, ClipboardCheck, Flame, Loader2 } from 'lucide-react';
import { notify } from '@/lib/notify';
import { addDays, sopStreak, type SopDay } from '@/lib/leadGen/dashboardMetrics';
import { Panel, PanelHeader, compactMoney } from './parts';

interface Step {
  id: number;
  title: string;
  desc: string;
  tab: string;
}

export default function SopChecklist({
  today,
  goals,
  readOnly,
  onNavigateTab,
}: {
  today: string;
  goals: { m6: number; m12: number };
  readOnly: boolean;
  onNavigateTab: (tab: string) => void;
}) {
  const steps: Step[] = useMemo(
    () => [
      { id: 1, title: 'Log today’s outreach stats', desc: 'Sent, bounced, replies and calls in the Daily Log.', tab: 'daily-log' },
      { id: 2, title: 'Tag new replies', desc: 'Update reply tags. Unsubscribe requests → Suppressed.', tab: 'prospects' },
      { id: 3, title: 'Log team hours', desc: 'Protect each client’s effective hourly rate.', tab: 'time-log' },
      { id: 4, title: 'Clear the Action Center', desc: 'Overdue follow-ups, deliverables and blocked tasks.', tab: 'tasks' },
      {
        id: 5,
        title: 'Friday review',
        desc: `Check progress to ${compactMoney(goals.m6)} (month 6) and ${compactMoney(goals.m12)} (month 12) MRR.`,
        tab: 'financials',
      },
    ],
    [goals.m6, goals.m12]
  );

  const [history, setHistory] = useState<SopDay[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/lead-gen/sop?from=${addDays(today, -120)}`)
      .then((r) => (r.ok ? r.json() : { days: [] }))
      .then((json) => {
        if (!cancelled) setHistory(Array.isArray(json.days) ? json.days : []);
      })
      .catch(() => {})
      .finally(() => !cancelled && setLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [today]);

  const completed = useMemo(() => history.find((h) => h.date === today)?.completed || [], [history, today]);
  const streak = sopStreak(history, today, steps.length);
  const doneCount = steps.filter((s) => completed.includes(s.id)).length;

  const toggle = useCallback(
    async (id: number) => {
      if (readOnly || saving) return;
      const next = completed.includes(id) ? completed.filter((c) => c !== id) : [...completed, id].sort();
      const previous = history;
      setHistory((h) => [{ date: today, completed: next }, ...h.filter((d) => d.date !== today)]);
      setSaving(true);
      try {
        const res = await fetch('/api/lead-gen/sop', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date: today, completed: next }),
        });
        if (!res.ok) throw new Error();
        if (next.length === steps.length && completed.length < steps.length) {
          notify.success('Daily SOP complete 🔥');
        }
      } catch {
        setHistory(previous);
        notify.error('Could not save the checklist');
      } finally {
        setSaving(false);
      }
    },
    [completed, history, readOnly, saving, steps.length, today]
  );

  return (
    <Panel accent="#00E5FF" className="h-full">
      <PanelHeader
        icon={<ClipboardCheck size={18} className="text-[#0891b2] dark:text-[#00E5FF]" />}
        title="Daily 10-Min SOP"
        subtitle={`${doneCount}/${steps.length} done today · saved automatically`}
        action={
          <span
            className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-heading font-bold text-amber-700 dark:text-amber-300"
            title="Consecutive days with every step done"
          >
            <Flame size={12} />
            {streak} day{streak === 1 ? '' : 's'} streak
          </span>
        }
      />

      <div className="h-1.5 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden mb-4">
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#6324FC] to-[#00E5FF] transition-all duration-500"
          style={{ width: `${(doneCount / steps.length) * 100}%` }}
        />
      </div>

      {!loaded ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin text-secondary" />
        </div>
      ) : (
        <ul className="space-y-2">
          {steps.map((step) => {
            const done = completed.includes(step.id);
            return (
              <li key={step.id} className="flex items-stretch gap-2">
                <button
                  type="button"
                  onClick={() => toggle(step.id)}
                  disabled={readOnly}
                  aria-pressed={done}
                  className={`flex-1 flex items-start gap-3 rounded-2xl border p-3 text-left transition disabled:cursor-not-allowed ${
                    done
                      ? 'border-emerald-500/25 bg-emerald-500/[0.06]'
                      : 'border-black/5 dark:border-white/5 bg-slate-50/80 dark:bg-[#11131a] hover:border-[#6324FC]/30'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 size={18} className="text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <Circle size={18} className="text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <span className="min-w-0">
                    <span
                      className={`block text-sm font-heading font-bold ${
                        done ? 'text-secondary line-through' : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {step.title}
                    </span>
                    <span className="block text-[11px] text-secondary mt-0.5">{step.desc}</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab(step.tab)}
                  className="px-2.5 rounded-2xl border border-black/5 dark:border-white/5 text-[11px] font-heading font-bold text-secondary hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition"
                  aria-label={`Open ${step.title}`}
                >
                  Open
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
