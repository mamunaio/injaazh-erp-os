'use client';

import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Area,
  AreaChart,
} from 'recharts';
import type { ActivityPoint, CashflowPoint, MonthPoint, RatePoint } from '@/lib/leadGen/dashboardMetrics';
import { ChartFrame, ChartTooltip, EmptyChart, compactMoney, money, useChartTheme } from './parts';

const axisProps = (color: string) => ({
  tick: { fill: color, fontSize: 11 },
  tickLine: false,
  axisLine: false,
});

// ----------------------------------------------------------------------------
// Emails and LinkedIn invitations per day/week (replies shown in the tooltip and table)
// ----------------------------------------------------------------------------
export function OutreachActivityChart({ data }: { data: ActivityPoint[] }) {
  const t = useChartTheme();
  const hasData = data.some((d) => d.sent > 0 || d.invites > 0);
  return (
    <ChartFrame
      legend={[
        { label: 'Emails', color: t.series1 },
        { label: 'LinkedIn invitations', color: t.series2 },
      ]}
      table={{
        columns: ['Period', 'Emails', 'Invites', 'Replies', 'Positive', 'Bounced'],
        rows: data
          .filter((d) => d.sent || d.invites || d.replies)
          .map((d) => [d.label, d.sent, d.invites, d.replies, d.positive, d.bounced]),
      }}
      height={230}
    >
      {hasData ? (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: -18, bottom: 0 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke={t.grid} />
            <XAxis dataKey="label" {...axisProps(t.axis)} minTickGap={24} />
            <YAxis allowDecimals={false} {...axisProps(t.axis)} width={44} />
            <Tooltip
              cursor={{ fill: t.grid }}
              content={({ active, payload, label }) => {
                const p = payload?.[0]?.payload as ActivityPoint | undefined;
                return (
                  <ChartTooltip
                    active={active}
                    label={String(label)}
                    theme={t}
                    rows={
                      p
                        ? [
                            { label: 'Emails', value: String(p.sent), color: t.series1 },
                            { label: 'Invitations', value: String(p.invites), color: t.series2 },
                            { label: 'Replies', value: String(p.replies) },
                            { label: 'Positive', value: String(p.positive) },
                            { label: 'Bounced', value: String(p.bounced) },
                          ]
                        : []
                    }
                  />
                );
              }}
            />
            <Bar dataKey="sent" name="Emails sent" fill={t.series1} radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Bar dataKey="invites" name="LinkedIn invitations" fill={t.series2} radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <EmptyChart message="No emails or LinkedIn invitations in this period." />
      )}
    </ChartFrame>
  );
}

// ----------------------------------------------------------------------------
// Weekly bounce % and reply % (same unit, one axis) with threshold lines
// ----------------------------------------------------------------------------
export function RatesChart({
  data,
  maxBounce,
  minPositive,
}: {
  data: RatePoint[];
  maxBounce: number;
  minPositive: number;
}) {
  const t = useChartTheme();
  const hasData = data.some((d) => d.sent > 0);
  return (
    <ChartFrame
      legend={[
        { label: 'Reply rate', color: t.series1 },
        { label: 'Bounce rate', color: t.series2 },
        { label: `Bounce ceiling ${maxBounce}%`, color: t.reference, dashed: true },
      ]}
      table={{
        columns: ['Week of', 'Sent', 'Reply %', 'Bounce %'],
        rows: data
          .filter((d) => d.sent > 0)
          .map((d) => [d.label, d.sent, `${d.replyRate ?? 0}%`, `${d.bounceRate ?? 0}%`]),
      }}
      height={200}
    >
      {hasData ? (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={t.grid} />
            <XAxis dataKey="label" {...axisProps(t.axis)} minTickGap={20} />
            <YAxis {...axisProps(t.axis)} width={44} tickFormatter={(v) => `${v}%`} />
            <ReferenceLine y={maxBounce} stroke={t.reference} strokeDasharray="4 4" />
            <Tooltip
              content={({ active, payload, label }) => {
                const p = payload?.[0]?.payload as RatePoint | undefined;
                return (
                  <ChartTooltip
                    active={active}
                    label={`Week of ${label}`}
                    theme={t}
                    rows={
                      p && p.sent > 0
                        ? [
                            { label: 'Reply rate', value: `${p.replyRate}%`, color: t.series1 },
                            { label: 'Bounce rate', value: `${p.bounceRate}%`, color: t.series2 },
                            { label: 'Emails sent', value: String(p.sent) },
                            { label: 'Positive target', value: `≥ ${minPositive}%` },
                          ]
                        : []
                    }
                  />
                );
              }}
            />
            <Line
              type="monotone"
              dataKey="replyRate"
              stroke={t.series1}
              strokeWidth={2}
              dot={{ r: 3, strokeWidth: 0, fill: t.series1 }}
              activeDot={{ r: 5 }}
              connectNulls
            />
            <Line
              type="monotone"
              dataKey="bounceRate"
              stroke={t.series2}
              strokeWidth={2}
              dot={{ r: 3, strokeWidth: 0, fill: t.series2 }}
              activeDot={{ r: 5 }}
              connectNulls
            />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <EmptyChart message="Rates appear once emails are logged in this period." />
      )}
    </ChartFrame>
  );
}

// ----------------------------------------------------------------------------
// MRR by month with the goal as a reference line
// ----------------------------------------------------------------------------
export function MrrChart({ data, goal, goalLabel }: { data: MonthPoint[]; goal: number; goalLabel: string }) {
  const t = useChartTheme();
  const hasData = data.some((d) => d.mrr > 0);
  return (
    <ChartFrame
      legend={[
        { label: 'MRR (month end)', color: t.series1 },
        { label: `${goalLabel} ${compactMoney(goal)}`, color: t.reference, dashed: true },
      ]}
      table={{ columns: ['Month', 'MRR'], rows: data.map((d) => [d.label, money(d.mrr)]) }}
      height={200}
    >
      {hasData ? (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
            <defs>
              <linearGradient id="mrrFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={t.series1} stopOpacity={0.28} />
                <stop offset="100%" stopColor={t.series1} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={t.grid} />
            <XAxis dataKey="label" {...axisProps(t.axis)} minTickGap={16} />
            <YAxis
              {...axisProps(t.axis)}
              width={52}
              tickFormatter={compactMoney}
              domain={[0, (max: number) => Math.max(max, goal) * 1.08]}
            />
            {goal > 0 && <ReferenceLine y={goal} stroke={t.reference} strokeDasharray="4 4" />}
            <Tooltip
              content={({ active, payload, label }) => (
                <ChartTooltip
                  active={active}
                  label={String(label)}
                  theme={t}
                  rows={
                    payload?.[0]
                      ? [{ label: 'MRR', value: money(Number(payload[0].value)), color: t.series1 }]
                      : []
                  }
                />
              )}
            />
            <Area
              type="monotone"
              dataKey="mrr"
              stroke={t.series1}
              strokeWidth={2}
              fill="url(#mrrFill)"
              dot={{ r: 3, strokeWidth: 0, fill: t.series1 }}
              activeDot={{ r: 5 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <EmptyChart message="Add active clients with a start date to see MRR growth." />
      )}
    </ChartFrame>
  );
}

// ----------------------------------------------------------------------------
// Collected revenue vs expenses per month (two series, one $ axis)
// ----------------------------------------------------------------------------
export function CashflowChart({ data }: { data: CashflowPoint[] }) {
  const t = useChartTheme();
  const hasData = data.some((d) => d.revenue > 0 || d.expenses > 0);
  return (
    <ChartFrame
      legend={[
        { label: 'Collected', color: t.series1 },
        { label: 'Expenses', color: t.series2 },
      ]}
      table={{
        columns: ['Month', 'Collected', 'Expenses', 'Net'],
        rows: data.map((d) => [d.label, money(d.revenue), money(d.expenses), money(d.net)]),
      }}
      height={200}
    >
      {hasData ? (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: -10, bottom: 0 }} barGap={2} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={t.grid} />
            <XAxis dataKey="label" {...axisProps(t.axis)} />
            <YAxis {...axisProps(t.axis)} width={52} tickFormatter={compactMoney} />
            <Tooltip
              cursor={{ fill: t.grid }}
              content={({ active, payload, label }) => {
                const p = payload?.[0]?.payload as CashflowPoint | undefined;
                return (
                  <ChartTooltip
                    active={active}
                    label={String(label)}
                    theme={t}
                    rows={
                      p
                        ? [
                            { label: 'Collected', value: money(p.revenue), color: t.series1 },
                            { label: 'Expenses', value: money(p.expenses), color: t.series2 },
                            { label: 'Net', value: money(p.net) },
                          ]
                        : []
                    }
                  />
                );
              }}
            />
            <Bar dataKey="revenue" fill={t.series1} radius={[4, 4, 0, 0]} maxBarSize={22} />
            <Bar dataKey="expenses" fill={t.series2} radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <EmptyChart message="No paid invoices or expenses in the last 6 months." />
      )}
    </ChartFrame>
  );
}
