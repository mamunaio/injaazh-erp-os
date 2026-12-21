'use client';

import Link from 'next/link';
import { ArrowLeft, Check, Copy, ExternalLink, Eye, Gauge, Globe, MapPin, UploadCloud } from 'lucide-react';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function WorkspaceHeader({ ws }: { ws: SeoWorkspace }) {
  const {
    project,
    activeMainTab,
    isAuditing,
    copiedLink,
    handleOpenImportModal,
    handleAudit,
    handleCopyLink,
    contextualPrimaryAction,
    ContextualActionIcon,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* HEADER BAR (Standardized Breadcrumb + Telemetry Profile + Actions) */}
      {/* ========================================================================= */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-5 pb-4 border-b border-black/5 dark:border-white/5">

        <div className="flex items-start sm:items-center gap-3.5">
          <Link
            href="/seo"
            className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/5 border border-black/10 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-black dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10 transition-colors shrink-0 shadow-xs"
            title="Return to SEO Projects Hub"
          >
            <ArrowLeft size={18} />
          </Link>

          <div>
            {/* Breadcrumb & Project Doc Number */}
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <Link
                href="/seo"
                className="text-xs font-heading font-semibold text-slate-400 hover:text-[#6324FC] dark:hover:text-[#00E5FF] transition-colors"
              >
                SEO &amp; Reporting
              </Link>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="font-heading font-bold text-xs text-slate-700 dark:text-slate-300">
                {project.clientCompany || project.clientName}
              </span>
              <span className="text-slate-300 dark:text-slate-700">•</span>
              <span className="font-mono font-bold text-xs text-[#6324FC] dark:text-[#00E5FF]">
                {project.docNumber || 'SEO-2026-001'}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                {project.status} Retainer
              </span>
            </div>

            {/* Client Title and Domain */}
            <h1 className="text-2xl sm:text-3xl font-heading font-extrabold tracking-tight text-slate-900 dark:text-white flex flex-wrap items-baseline gap-2">
              <span>{project.clientName}</span>
              {project.clientCompany && (
                <span className="text-slate-400 text-base sm:text-lg font-medium">
                  ({project.clientCompany})
                </span>
              )}
            </h1>

            <div className="flex flex-wrap items-center gap-3 mt-1 text-xs">
              <a
                href={project.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-slate-400 hover:text-[#6324FC] dark:hover:text-[#00E5FF] flex items-center gap-1.5 transition-colors"
              >
                <Globe size={13} />
                <span>{project.url}</span>
                <ExternalLink size={11} />
              </a>

              {project.targetLocation && (
                <span className="text-slate-400 flex items-center gap-1 font-medium">
                  <MapPin size={12} className="text-[#6324FC]" />
                  <span>{project.targetLocation}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Quick Action Buttons (Dashboard Standardized) */}
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">

          {/* Copy Shareable Client Link */}
          <button
            type="button"
            onClick={handleCopyLink}
            className="h-9 px-3.5 rounded-xl bg-surface border border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:border-[#6324FC]/40 text-xs font-heading font-semibold transition-all flex items-center gap-2 shadow-xs cursor-pointer"
            title="Copy public client report portal link"
          >
            {copiedLink ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} className="text-secondary" />}
            <span>{copiedLink ? 'Link Copied' : 'Share Portal'}</span>
          </button>

          {/* View Client Report Portal */}
          <Link
            href={`/seo/${project.slug || project._id}`}
            target="_blank"
            className="h-9 px-3.5 rounded-xl bg-surface border border-black/10 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:border-[#00E5FF]/50 text-xs font-heading font-semibold transition-all flex items-center gap-2 shadow-xs"
          >
            <Eye size={14} className="text-[#6324FC] dark:text-[#00E5FF]" />
            <span>Client Weekly Report</span>
            <ExternalLink size={12} className="opacity-50" />
          </Link>

          {/* Run Live PageSpeed Audit */}
          <button
            type="button"
            onClick={handleAudit}
            disabled={isAuditing}
            className="h-9 px-3.5 rounded-xl bg-[#6324FC]/10 border border-[#6324FC]/30 hover:border-[#6324FC] text-slate-800 dark:text-[#edeae2] text-xs font-heading font-semibold transition-all hover:shadow-[0_0_15px_rgba(99,36,252,0.3)] shadow-xs flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Gauge size={14} className={isAuditing ? 'animate-spin text-[#6324FC]' : 'text-[#6324FC] dark:text-[#00E5FF]'} />
            <span>{isAuditing ? 'Auditing...' : 'Live Audit'}</span>
          </button>

          {/* Secondary Action: Bulk Import (when on Keywords tab) */}
          {activeMainTab === 'keywords' && (
            <button
              type="button"
              onClick={handleOpenImportModal}
              className="h-9 px-3.5 rounded-xl bg-purple-500/10 border border-purple-500/30 hover:border-purple-500 text-purple-700 dark:text-purple-300 text-xs font-heading font-semibold transition-all hover:shadow-[0_0_15px_rgba(168,85,247,0.3)] shadow-xs flex items-center gap-2 cursor-pointer"
            >
              <UploadCloud size={14} className="text-purple-600 dark:text-purple-400" />
              <span>Bulk Import</span>
            </button>
          )}

          {/* Contextual Primary Action (Dashboard Conic Laser Beam CTA) */}
          <button
            type="button"
            onClick={contextualPrimaryAction.onClick}
            className="h-9 group relative p-[2px] rounded-xl overflow-hidden flex items-center justify-center cursor-pointer transition-all duration-300 active:scale-95 shadow-[0_0_20px_rgba(99,36,252,0.35)] hover:shadow-[0_0_35px_rgba(0,229,255,0.5),0_0_20px_rgba(236,72,153,0.35)]"
          >
            {/* Perfectly Centered Square Conic Glow Aura */}
            <span
              className="absolute top-1/2 left-1/2 w-[450%] aspect-square -translate-x-1/2 -translate-y-1/2 animate-[spin_3s_linear_infinite] blur-[8px] opacity-85 pointer-events-none"
              style={{
                background: 'conic-gradient(from 0deg, transparent 0deg, transparent 60deg, #00e5ff 110deg, #6324fc 140deg, #ec4899 170deg, transparent 210deg, transparent 360deg)'
              }}
            />

            {/* Crisp Symmetrical Single Laser Beam Stream */}
            <span
              className="absolute top-1/2 left-1/2 w-[450%] aspect-square -translate-x-1/2 -translate-y-1/2 animate-[spin_3s_linear_infinite] opacity-100 pointer-events-none"
              style={{
                background: 'conic-gradient(from 0deg, transparent 0deg, transparent 60deg, #00e5ff 110deg, #6324fc 140deg, #ec4899 170deg, transparent 210deg, transparent 360deg)'
              }}
            />

            {/* Inner High-Contrast Surface */}
            <div className="relative z-10 w-full h-full px-3.5 rounded-[10px] bg-white dark:bg-[#0a0a0d] group-hover:bg-slate-50 dark:group-hover:bg-[#121218] text-slate-900 dark:text-white font-heading font-bold text-xs flex items-center gap-2 transition-all">
              <ContextualActionIcon size={15} className="text-[#00E5FF] group-hover:rotate-90 drop-shadow-[0_0_6px_#00E5FF] transition-transform duration-300" />
              <span className="tracking-wide group-hover:text-transparent group-hover:bg-clip-text group-hover:bg-gradient-to-r group-hover:from-slate-900 group-hover:to-[#6324FC] dark:group-hover:from-white dark:group-hover:via-[#00E5FF] dark:group-hover:to-[#EC4899] transition-all">
                {contextualPrimaryAction.label}
              </span>
            </div>
          </button>

        </div>
      </div>
    </>
  );
}
