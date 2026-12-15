'use client';

import React, { useEffect, useState } from 'react';
import { useTheme } from 'next-themes';
import { ArrowDownRight, ArrowUpRight, Minus, Table2, BarChart3 } from 'lucide-react';
import type { Delta } from '@/lib/leadGen/dashboardMetrics';

// ----------------------------------------------------------------------------
// Chart theme: validated categorical pair (violet, orange) stepped per mode,
// recessive grid/axis inks. Text never uses series colors.
// ----------------------------------------------------------------------------
export interface ChartTheme {
  series1: string;
  series2: string;
  grid: string;
  axis: string;
  reference: string;
  tooltipBg: string;
  tooltipBorder: string;
  text: string;
  isDark: boolean;
}

const LIGHT: ChartTheme = {
  series1: '#6a4ce2',
  series2: '#f47230',
  grid: 'rgba(15, 23, 42, 0.07)',
  axis: '#64748b',
  reference: '#94a3b8',
  tooltipBg: '#ffffff',
  tooltipBorder: 'rgba(15, 23, 42, 0.12)',
  text: '#0f172a',
  isDark: false,
};

const DARK: ChartTheme = {
  series1: '#9887ef',
  series2: '#e76624',
  grid: 'rgba(255, 255, 255, 0.07)',
  axis: '#94a3b8',
  reference: '#64748b',
  tooltipBg: '#111318',
  tooltipBorder: 'rgba(255, 255, 255, 0.12)',
  text: '#f1f5f9',
  isDark: true,
};

export function useChartTheme(): ChartTheme {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted && resolvedTheme === 'light' ? LIGHT : DARK;
}

// ----------------------------------------------------------------------------
// Formatting
// ----------------------------------------------------------------------------
export const money = (v: number) =>
  `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString()}`;

export const compactMoney = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1000 ? `${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}k` : `${Math.round(a)}`;
  return `${v < 0 ? '-' : ''}$${s}`;
};

export const percent = (v: number, digits = 1) => `${v.toFixed(digits)}%`;

// ----------------------------------------------------------------------------
// Layout primitives
// ----------------------------------------------------------------------------
export function Panel({
  children,
  className = '',
  accent = '#6324FC',
}: {
  children: React.ReactNode;
  className?: string;
  accent?: string;
}) {
  return (
    <section
      className={`rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0a0a0d] p-5 lg:p-6 relative overflow-hidden shadow-sm ${className}`}
    >
      <div
        className="absolute top-0 left-0 right-0 h-[2px] opacity-80"
        style={{ background: `linear-gradient(to right, transparent, ${accent}, transparent)` }}
      />
      {children}
    </section>
  );
}

export function PanelHeader({
  icon,
  title,
  subtitle,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 mb-4">
      <div className="flex items-start gap-2.5 min-w-0">
        {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
        <div className="min-w-0">
          <h3 className="text-sm font-heading font-extrabold text-slate-900 dark:text-white">{title}</h3>
          {subtitle && <p className="text-[11px] text-secondary mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** Change vs previous period. `inverse` for metrics where down is good (bounce rate). */
export function DeltaChip({
  value,
  inverse = false,
  suffix = 'vs prev.',
  format = 'percent',
}: {
  value: Delta;
  inverse?: boolean;
  suffix?: string;
  format?: 'percent' | 'points';
}) {
  if (value.percent === null && format === 'percent') {
    return <span className="text-[11px] font-mono text-secondary">No prior data</span>;
  }
  const raw = format === 'points' ? value.absolute : (value.percent as number);
  const flat = Math.abs(raw) < 0.05;
  const good = flat ? null : inverse ? raw < 0 : raw > 0;
  const Icon = flat ? Minus : raw > 0 ? ArrowUpRight : ArrowDownRight;
  const tone =
    good === null
      ? 'text-secondary bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10'
      : good
        ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
        : 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/25';
  const text = format === 'points' ? `${raw > 0 ? '+' : ''}${raw.toFixed(1)} pts` : `${raw > 0 ? '+' : ''}${raw.toFixed(0)}%`;
  return (
    <span className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-mono font-bold ${tone}`}>
      <Icon size={12} />
      {text}
      <span className="font-sans font-medium opacity-70">{suffix}</span>
    </span>
  );
}

/** Chart wrapper with a legend row and a chart/table toggle (table = accessible fallback). */
export function ChartFrame({
  legend,
  table,
  children,
  height = 220,
}: {
  legend?: { label: string; color: string; dashed?: boolean }[];
  table: { columns: string[]; rows: (string | number)[][] };
  children: React.ReactNode;
  height?: number;
}) {
  const [showTable, setShowTable] = useState(false);
  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-2 min-h-[22px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {(legend || []).map((l) => (
            <span key={l.label} className="inline-flex items-center gap-1.5 text-[11px] text-secondary">
              {l.dashed ? (
                <span className="w-4 border-t-2 border-dashed" style={{ borderColor: l.color }} />
              ) : (
                <span className="w-2.5 h-2.5 rounded-[3px]" style={{ background: l.color }} />
              )}
              {l.label}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setShowTable((s) => !s)}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-secondary hover:text-slate-900 dark:hover:text-white transition-colors"
          aria-label={showTable ? 'Show chart' : 'Show data table'}
        >
          {showTable ? <BarChart3 size={13} /> : <Table2 size={13} />}
          {showTable ? 'Chart' : 'Table'}
        </button>
      </div>
      {showTable ? (
        <div className="overflow-auto rounded-xl border border-black/5 dark:border-white/10" style={{ maxHeight: height }}>
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-slate-50 dark:bg-[#11131a]">
              <tr>
                {table.columns.map((c, i) => (
                  <th key={c} className={`px-3 py-2 font-heading font-bold text-secondary ${i ? 'text-right' : 'text-left'}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, ri) => (
                <tr key={ri} className="border-t border-black/5 dark:border-white/5">
                  {r.map((cell, ci) => (
                    <td
                      key={ci}
                      className={`px-3 py-1.5 font-mono text-slate-700 dark:text-slate-300 ${ci ? 'text-right' : 'text-left'}`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ height }}>{children}</div>
      )}
    </div>
  );
}

/** Tooltip body shared by all charts. */
export function ChartTooltip({
  active,
  label,
  rows,
  theme,
}: {
  active?: boolean;
  label?: string;
  rows: { label: string; value: string; color?: string }[];
  theme: ChartTheme;
}) {
  if (!active || rows.length === 0) return null;
  return (
    <div
      className="rounded-xl px-3 py-2 text-xs shadow-lg"
      style={{ background: theme.tooltipBg, border: `1px solid ${theme.tooltipBorder}`, color: theme.text }}
    >
      {label && <p className="font-heading font-bold mb-1">{label}</p>}
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2 font-mono">
          {r.color && <span className="w-2 h-2 rounded-[2px]" style={{ background: r.color }} />}
          <span className="opacity-70 font-sans">{r.label}</span>
          <span className="ml-auto font-bold">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

export function EmptyChart({ message }: { message: string }) {
  return (
    <div className="h-full flex items-center justify-center text-center text-xs text-secondary px-6">{message}</div>
  );
}
