'use client';

import React from 'react';
import { CheckCircle2, Target, TrendingDown, TrendingUp } from 'lucide-react';
import { formatMonth, type MrrForecast } from '@/lib/leadGen/dashboardMetrics';
import { Panel, PanelHeader, money } from './parts';

export default function GoalForecast({ forecast }: { forecast: MrrForecast }) {
  const pacePositive = forecast.monthlyPace > 0;
  return (
    <Panel accent="#10B981">
      <PanelHeader
        icon={<Target size={18} className="text-emerald-500" />}
        title="MRR Goals & Forecast"
        subtitle="Projection from the average net new MRR of the last 3 months"
      />

      <div className="grid grid-cols-2 gap-3 mb-5">
        <div className="rounded-2xl bg-slate-50/80 dark:bg-[#11131a] border border-black/5 dark:border-white/5 p-3">
          <p className="text-[11px] text-secondary">Current MRR</p>
          <p className="text-xl font-mono font-extrabold text-slate-900 dark:text-white">{money(forecast.current)}</p>
        </div>
        <div className="rounded-2xl bg-slate-50/80 dark:bg-[#11131a] border border-black/5 dark:border-white/5 p-3">
          <p className="text-[11px] text-secondary">Pace / month</p>
          <p className="text-xl font-mono font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
            {pacePositive ? (
              <TrendingUp size={16} className="text-emerald-500" />
            ) : (
              <TrendingDown size={16} className="text-rose-500" />
            )}
            {forecast.monthlyPace >= 0 ? '+' : ''}
            {money(forecast.monthlyPace)}
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {forecast.goals.map((g) => (
          <div key={g.label}>
            <div className="flex items-baseline justify-between gap-2 mb-1.5">
              <p className="text-xs font-heading font-bold text-slate-900 dark:text-white">
                {g.label} <span className="font-mono text-secondary font-medium">{money(g.target)}</span>
              </p>
              <p className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300">{g.progress.toFixed(0)}%</p>
            </div>
            <div className="h-2 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#6324FC] to-emerald-500 transition-all duration-700"
                style={{ width: `${g.progress}%` }}
              />
            </div>
            <p className="text-[11px] text-secondary mt-1.5">
              {g.reached ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-bold">
                  <CheckCircle2 size={12} /> Goal reached
                </span>
              ) : (
                <>
                  <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{money(g.remaining)}</span> to go
                  {g.clientsNeeded !== null && (
                    <>
                      {' '}
                      · about <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{g.clientsNeeded}</span>{' '}
                      more client{g.clientsNeeded === 1 ? '' : 's'} at {money(forecast.averageRetainer)}
                    </>
                  )}
                  {' · '}
                  {g.projectedMonth ? (
                    <>
                      on pace for <span className="font-bold text-slate-700 dark:text-slate-300">{formatMonth(g.projectedMonth)}</span>
                    </>
                  ) : (
                    <span className="text-rose-700 dark:text-rose-300 font-bold">no growth in the last 3 months</span>
                  )}
                </>
              )}
            </p>
          </div>
        ))}
      </div>
    </Panel>
  );
}
