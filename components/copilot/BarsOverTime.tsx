'use client';

import React from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartTooltip, useChartTheme } from '@/components/leadGen/dashboard/parts';
import type { ChartBlock } from '@/lib/copilot/types';

/** Loaded only when an answer has a chart over time. */
export default function BarsOverTime({ block, format, short }: { block: ChartBlock; format: (n: number) => string; short: (n: number) => string }) {
  const theme = useChartTheme();
  const colors = [theme.series1, theme.series2];
  const rows = block.points.map((p) => ({ label: p.label, ...Object.fromEntries(p.values.map((v, i) => [`v${i}`, v])) }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} margin={{ top: 6, right: 4, bottom: 0, left: 0 }} barGap={2} barCategoryGap="24%">
        <CartesianGrid vertical={false} stroke={theme.grid} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: theme.axis, fontSize: 12 }} interval="preserveStartEnd" minTickGap={8} />
        <YAxis tickLine={false} axisLine={false} width={48} tick={{ fill: theme.axis, fontSize: 12 }} tickFormatter={short} />
        <Tooltip
          cursor={{ fill: theme.grid }}
          content={({ active, payload, label }) => (
            <ChartTooltip active={active} label={String(label ?? '')} theme={theme} rows={(payload || []).map((p, i) => ({ label: block.series[i], value: format(Number(p.value)), color: colors[i] }))} />
          )}
        />
        {block.series.map((s, i) => (
          <Bar key={s} dataKey={`v${i}`} name={s} fill={colors[i % 2]} radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
