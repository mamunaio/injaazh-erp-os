'use client';

import React from 'react';
import { CheckCircle2, Target, TrendingDown, TrendingUp } from 'lucide-react';
import { formatMonth, type MrrForecast } from '@/lib/leadGen/dashboardMetrics';
import { Panel, PanelHeader, money } from './parts';

export default function GoalForecast({ forecast }: { forecast: MrrForecast }) {
  const pacePositive = forecast.monthlyPace > 0;
  return (
    <Panel>
      <PanelHeader
        icon={<Target size={18} className="text-emerald-700 dark:text-emerald-300" />}
        title="MRR Goals & Forecast"
        subtitle="Projection from the average net new MRR of the last 3 months"
      />

      <div className="grid grid-cols-2 gap-3 mb-5">
        <div className="rounded-2xl bg-surface-raised border border-line p-3">
          <p className="text-[13px] text-secondary">Current MRR</p>
          <p className="text-xl tabular-nums font-extrabold text-primary">{money(forecast.current)}</p>
        </div>
        <div className="rounded-2xl bg-surface-raised border border-line p-3">
          <p className="text-[13px] text-secondary">Pace / month</p>
          <p className="text-xl tabular-nums font-extrabold text-primary flex items-center gap-1.5">
            {pacePositive ? (
              <TrendingUp size={16} className="text-emerald-700 dark:text-emerald-300" />
            ) : (
              <TrendingDown size={16} className="text-rose-700 dark:text-rose-300" />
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
              <p className="text-xs font-heading font-bold text-primary">
                {g.label} <span className="tabular-nums text-secondary font-medium">{money(g.target)}</span>
              </p>
              <p className="text-xs tabular-nums font-bold text-primary">{g.progress.toFixed(0)}%</p>
            </div>
            <div className="h-2 rounded-full bg-surface-raised overflow-hidden">
              <div
                className="h-full rounded-full bg-brand transition-all duration-700"
                style={{ width: `${g.progress}%` }}
              />
            </div>
            <p className="text-[13px] text-secondary mt-1.5">
              {g.reached ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-bold">
                  <CheckCircle2 size={12} /> Goal reached
                </span>
              ) : (
                <>
                  <span className="tabular-nums font-bold text-primary">{money(g.remaining)}</span> to go
                  {g.clientsNeeded !== null && (
                    <>
                      {' '}
                      · about <span className="tabular-nums font-bold text-primary">{g.clientsNeeded}</span>{' '}
                      more client{g.clientsNeeded === 1 ? '' : 's'} at {money(forecast.averageRetainer)}
                    </>
                  )}
                  {' · '}
                  {g.projectedMonth ? (
                    <>
                      on pace for <span className="font-bold text-primary">{formatMonth(g.projectedMonth)}</span>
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
