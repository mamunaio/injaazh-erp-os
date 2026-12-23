'use client';

import { primaryButton } from '@/components/ui/page';
import Link from 'next/link';
import { Edit, Eye, FileText, Plus, Search, Trash2 } from 'lucide-react';
import CustomSelect from '@/components/ui/CustomSelect';
import { REPORT_STATUS_OPTIONS } from './options';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function ReportsTab({ ws }: { ws: SeoWorkspace }) {
  const {
    project,
    activeMainTab,
    reportSearchQuery,
    setReportSearchQuery,
    reportStatusFilter,
    setReportStatusFilter,
    filteredReports,
    handleOpenAddReport,
    handleOpenEditReport,
    handleDeleteReport,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* TAB 5: WEEKLY SEO REPORTS MANAGEMENT */}
      {/* ========================================================================= */}
      {activeMainTab === 'reports' && (
        <div className="space-y-4">

          {/* Header & Create Report Action */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-surface p-5 rounded-2xl border border-line shadow-xs">
            <div>
              <h3 className="text-base font-heading font-extrabold text-primary flex items-center gap-2">
                <FileText size={18} className="text-brand-ink" />
                Weekly reports
              </h3>
              <p className="text-xs text-secondary mt-0.5">
                Write, send and follow weekly client reports
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                href={`/seo/${project.slug || project._id}`}
                target="_blank"
                className="px-3.5 py-2 rounded-xl bg-surface-raised border border-line text-primary text-xs font-heading font-bold hover:border-brand/50 transition-all flex items-center gap-1.5 shadow-xs"
              >
                <Eye size={14} className="text-brand-ink" />
                <span>Open client page</span>
              </Link>

              <button type="button" onClick={handleOpenAddReport} className={primaryButton}><Plus className="h-4 w-4" /> New weekly report</button>
            </div>
          </div>

          {/* Reports Search and Status Filter Bar */}
          <div className="bg-surface border border-line rounded-2xl p-3.5 shadow-xs flex flex-wrap gap-2.5 justify-between items-center">
            <div className="relative flex-1 min-w-[220px]">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary" />
              <input
                type="text"
                placeholder="Search reports"
                value={reportSearchQuery}
                onChange={(e) => setReportSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-surface-raised border border-line rounded-xl text-xs text-primary placeholder:text-slate-400 focus:outline-hidden focus:border-brand transition-colors"
              />
            </div>

            <div className="flex items-center gap-2">
              <CustomSelect
                value={reportStatusFilter}
                onChange={(val) => setReportStatusFilter(val)}
                options={[{ value: 'All', label: 'All Report Statuses' }, ...REPORT_STATUS_OPTIONS]}
                size="sm"
                minWidth={150}
              />
            </div>
          </div>

          {/* Reports List */}
          {filteredReports.length === 0 ? (
            <div className="py-16 px-6 text-center bg-surface rounded-2xl border border-line">
              <FileText size={32} className="mx-auto text-secondary mb-3 opacity-60" />
              <h4 className="text-sm font-heading font-bold text-primary">
                No Weekly Reports Published Yet
              </h4>
              <p className="text-xs text-secondary mt-1 max-w-sm mx-auto">
                Snapshot current task implementations and performance metrics into a weekly deliverable for {project.clientName}.
              </p>
              <button
                onClick={handleOpenAddReport}
                className="mt-4 px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold shadow-xs hover:brightness-110 transition-all"
              >
                Generate First Weekly Report
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredReports.map((report: any) => {
                return (
                  <div
                    key={report._id || report.reportId}
                    className="group glass-card rounded-2xl p-5 bg-surface border border-line hover:border-black/20 dark:hover:border-white/25 shadow-sm dark:shadow-md transition-all duration-300 relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                  >
                    {/* Top Accent Neon Line */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums font-bold text-xs text-brand-ink">
                          {report.reportId}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">•</span>
                        <span className="text-xs font-medium text-secondary">
                          {report.reportingDate}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[13px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
                          {report.status}
                        </span>
                      </div>
                      <h4 className="font-heading font-bold text-base text-primary">
                        {report.sprintTitle}
                      </h4>
                      {report.executiveSummary && (
                        <p className="text-xs text-secondary max-w-2xl line-clamp-2">
                          {report.executiveSummary}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <Link
                        href={`/seo/${project.slug || project._id}`}
                        target="_blank"
                        className="px-3 py-1.5 rounded-xl bg-surface-raised text-xs font-bold hover:bg-surface-raised transition-colors flex items-center gap-1.5"
                      >
                        <Eye size={13} /> Open
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleOpenEditReport(report)}
                        className="p-2 rounded-xl text-secondary hover:text-brand-ink hover:bg-brand/10 transition-colors"
                        title="Edit Report"
                      >
                        <Edit size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReport(report)}
                        className="p-2 rounded-xl text-secondary hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
                        title="Delete Report"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>
      )}
    </>
  );
}
