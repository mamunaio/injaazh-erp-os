'use client';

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
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white dark:bg-[#0a0a0d] p-5 rounded-2xl border border-black/10 dark:border-white/10 shadow-xs">
            <div>
              <h3 className="text-base font-heading font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText size={18} className="text-[#6324FC]" />
                Weekly SEO Performance Deliverables
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Generate snapshot deliverables, manage sprint cadence, and track client approvals
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                href={`/seo/${project.slug || project._id}`}
                target="_blank"
                className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-white text-xs font-heading font-bold hover:border-[#6324FC]/50 transition-all flex items-center gap-1.5 shadow-xs"
              >
                <Eye size={14} className="text-[#6324FC]" />
                <span>View Public Portal</span>
              </Link>

              <button
                type="button"
                onClick={handleOpenAddReport}
                className="h-9 group relative p-[2px] rounded-xl overflow-hidden flex items-center justify-center cursor-pointer transition-all duration-300 active:scale-95 shadow-[0_0_20px_rgba(99,36,252,0.35)] hover:shadow-[0_0_35px_rgba(0,229,255,0.5),0_0_20px_rgba(236,72,153,0.35)]"
              >
                <span
                  className="absolute top-1/2 left-1/2 w-[450%] aspect-square -translate-x-1/2 -translate-y-1/2 animate-[spin_3s_linear_infinite] blur-[8px] opacity-85 pointer-events-none"
                  style={{
                    background: 'conic-gradient(from 0deg, transparent 0deg, transparent 60deg, #00e5ff 110deg, #6324fc 140deg, #ec4899 170deg, transparent 210deg, transparent 360deg)'
                  }}
                />
                <span
                  className="absolute top-1/2 left-1/2 w-[450%] aspect-square -translate-x-1/2 -translate-y-1/2 animate-[spin_3s_linear_infinite] opacity-100 pointer-events-none"
                  style={{
                    background: 'conic-gradient(from 0deg, transparent 0deg, transparent 60deg, #00e5ff 110deg, #6324fc 140deg, #ec4899 170deg, transparent 210deg, transparent 360deg)'
                  }}
                />
                <div className="relative z-10 w-full h-full px-3.5 rounded-[10px] bg-white dark:bg-[#0a0a0d] group-hover:bg-slate-50 dark:group-hover:bg-[#121218] text-slate-900 dark:text-white font-heading font-bold text-xs flex items-center gap-2 transition-all">
                  <Plus size={15} className="text-[#00E5FF] group-hover:rotate-90 drop-shadow-[0_0_6px_#00E5FF] transition-transform duration-300" />
                  <span className="tracking-wide group-hover:text-transparent group-hover:bg-clip-text group-hover:bg-gradient-to-r group-hover:from-slate-900 group-hover:to-[#6324FC] dark:group-hover:from-white dark:group-hover:via-[#00E5FF] dark:group-hover:to-[#EC4899] transition-all">
                    + Create Weekly Report
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* Reports Search and Status Filter Bar */}
          <div className="bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 rounded-2xl p-3.5 shadow-xs flex flex-wrap gap-2.5 justify-between items-center">
            <div className="relative flex-1 min-w-[220px]">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search reports by title, document ID, executive summary..."
                value={reportSearchQuery}
                onChange={(e) => setReportSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-white/[0.03] border border-black/10 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-[#6324FC] transition-colors"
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
            <div className="py-16 px-6 text-center bg-white dark:bg-[#0a0a0d] rounded-2xl border border-black/10 dark:border-white/10">
              <FileText size={32} className="mx-auto text-slate-400 mb-3 opacity-60" />
              <h4 className="text-sm font-heading font-bold text-slate-900 dark:text-white">
                No Weekly Reports Published Yet
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                Snapshot current task implementations and performance metrics into a weekly deliverable for {project.clientName}.
              </p>
              <button
                onClick={handleOpenAddReport}
                className="mt-4 px-4 py-2 rounded-xl bg-[#6324FC] text-white text-xs font-bold shadow-xs hover:bg-[#521bd6] transition-all"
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
                    className="group glass-card rounded-2xl p-5 bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 hover:border-black/20 dark:hover:border-white/25 shadow-sm dark:shadow-md transition-all duration-300 relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                  >
                    {/* Top Accent Neon Line */}
                    <div
                      className="absolute top-0 left-1/2 -translate-x-1/2 w-12 group-hover:w-full h-[2px] transition-all duration-500 opacity-80 group-hover:opacity-100"
                      style={{
                        backgroundImage: 'linear-gradient(to right, transparent, #6324FC, transparent)',
                        boxShadow: '0 0 10px #6324FC',
                      }}
                    />
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-xs text-[#6324FC] dark:text-[#00E5FF]">
                          {report.reportId}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">•</span>
                        <span className="text-xs font-medium text-slate-400">
                          {report.reportingDate}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                          {report.status}
                        </span>
                      </div>
                      <h4 className="font-heading font-bold text-base text-slate-900 dark:text-white">
                        {report.sprintTitle}
                      </h4>
                      {report.executiveSummary && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl line-clamp-2">
                          {report.executiveSummary}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <Link
                        href={`/seo/${project.slug || project._id}`}
                        target="_blank"
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 text-xs font-bold hover:bg-slate-200 dark:hover:bg-white/10 transition-colors flex items-center gap-1.5"
                      >
                        <Eye size={13} /> View Portal
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleOpenEditReport(report)}
                        className="p-2 rounded-xl text-slate-400 hover:text-[#6324FC] hover:bg-[#6324FC]/10 transition-colors"
                        title="Edit Report"
                      >
                        <Edit size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReport(report)}
                        className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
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
