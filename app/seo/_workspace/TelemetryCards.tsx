'use client';

import { Activity } from 'lucide-react';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function TelemetryCards({ ws }: { ws: SeoWorkspace }) {
  const {
    statusFilter,
    setStatusFilter,
    workspaceTelemetry,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* 5 TELEMETRY KPI CARDS (Dashboard Glassmorphic Standardization) */}
      {/* ========================================================================= */}
      <div className="space-y-3">
        <div className="flex items-center justify-between mb-1">
          <h2 className="text-xs font-heading font-bold text-secondary uppercase tracking-widest flex items-center gap-2">
            <Activity size={15} className="text-[#6324FC]" /> Sprint Execution Telemetry
          </h2>
          <div className="flex items-center gap-2 text-xs font-mono text-secondary">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_10px_#10B981]" />
            <span>Sprint Synchronized</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 lg:gap-5">
          {workspaceTelemetry.map((k) => {
            const isSelected = statusFilter === k.filterValue;
            const KIcon = k.icon;
            return (
              <div
                key={k.id}
                onClick={() => setStatusFilter(statusFilter === k.filterValue ? 'All' : k.filterValue)}
                className={`group glass-card rounded-2xl p-5 lg:p-6 min-h-[175px] flex flex-col justify-between cursor-pointer relative overflow-hidden transition-all duration-300 hover:-translate-y-2 bg-white dark:bg-[#0a0a0d] border ${
                  isSelected
                    ? 'ring-2 ring-purple-500/50'
                    : 'border-black/10 dark:border-white/10 hover:border-black/20 dark:hover:border-white/25'
                }`}
                style={{
                  borderColor: isSelected ? k.color : undefined,
                  boxShadow: isSelected
                    ? `0 0 25px ${k.color}35`
                    : undefined,
                }}
              >
                {/* Radial Hover Spotlight */}
                <div
                  className="absolute -top-10 -right-10 w-36 h-36 blur-[35px] rounded-full opacity-30 dark:opacity-40 group-hover:opacity-100 group-hover:scale-150 transition-all duration-500 pointer-events-none"
                  style={{ backgroundColor: `${k.color}40` }}
                />

                {/* Top Accent Neon Line - Expands on hover */}
                <div
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-14 group-hover:w-full h-[2.5px] transition-all duration-500 opacity-90 group-hover:opacity-100"
                  style={{
                    backgroundImage: `linear-gradient(to right, transparent, ${k.color}, transparent)`,
                    boxShadow: `0 0 10px ${k.color}`,
                  }}
                />

                {/* Subtle Card Glass Sheen Overlay */}
                <div className="absolute inset-0 bg-gradient-to-b from-black/[0.02] dark:from-white/[0.04] via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

                {/* Top Row: Icon Badge & Status Pill */}
                <div className="flex justify-between items-start mb-4 relative z-10">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-all duration-300 shadow-sm border"
                    style={{
                      backgroundColor: `${k.color}15`,
                      borderColor: `${k.color}30`,
                      color: k.color,
                    }}
                  >
                    <KIcon size={21} />
                  </div>

                  <span
                    className="text-xs font-heading font-bold flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-colors shadow-xs"
                    style={{
                      backgroundColor: isSelected ? `${k.color}25` : `${k.color}15`,
                      borderColor: `${k.color}35`,
                      color: k.color,
                    }}
                  >
                    {isSelected ? '● Selected' : k.badge}
                  </span>
                </div>

                {/* Bottom Metric Block */}
                <div className="relative z-10">
                  <p className="text-xs font-heading font-bold text-secondary uppercase tracking-wider mb-1">
                    {k.label}
                  </p>
                  <p
                    className="text-2xl lg:text-3xl font-heading font-extrabold font-mono tracking-tight group-hover:scale-105 transition-transform duration-300 origin-left"
                    style={{ color: k.color }}
                  >
                    {k.value}
                  </p>
                  <p className="text-xs font-sans text-secondary/80 mt-1.5 truncate">
                    {k.subtitle}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
