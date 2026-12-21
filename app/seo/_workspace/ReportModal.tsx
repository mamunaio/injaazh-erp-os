'use client';

import { Check, Loader2, X } from 'lucide-react';
import CustomSelect from '@/components/ui/CustomSelect';
import { REPORT_CADENCE_OPTIONS, REPORT_STATUS_OPTIONS } from './options';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function ReportModal({ ws }: { ws: SeoWorkspace }) {
  const {
    isReportModalOpen,
    setIsReportModalOpen,
    editingReport,
    isSubmittingReport,
    reportForm,
    setReportForm,
    handleSaveReport,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* MODAL: CREATE / EDIT WEEKLY SEO REPORT */}
      {/* ========================================================================= */}
      {isReportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0E0F17] rounded-3xl border border-black/10 dark:border-white/10 shadow-2xl max-w-xl w-full overflow-hidden text-slate-900 dark:text-white animate-in fade-in zoom-in-95 duration-150">

            <div className="p-6 border-b border-black/5 dark:border-white/10 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 rounded-full bg-[#00E5FF]" />
                  <span className="text-[10px] font-mono font-bold text-[#6324FC] dark:text-[#00E5FF] uppercase tracking-wider">
                    WEEKLY CLIENT DELIVERABLE
                  </span>
                </div>
                <h3 className="text-lg font-heading font-extrabold text-slate-900 dark:text-white">
                  {editingReport ? 'Edit Weekly Performance Report' : 'Generate Weekly SEO Report'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveReport} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Report Document ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={reportForm.reportId}
                    onChange={(e) => setReportForm({ ...reportForm, reportId: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Reporting Date
                  </label>
                  <input
                    type="date"
                    value={reportForm.reportingDate}
                    onChange={(e) => setReportForm({ ...reportForm, reportingDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Sprint / Deliverable Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sprint 01: Baseline Audit & Technical Deliverables"
                  value={reportForm.sprintTitle}
                  onChange={(e) => setReportForm({ ...reportForm, sprintTitle: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Account Cadence
                  </label>
                  <CustomSelect
                    value={reportForm.accountCadence}
                    onChange={(val) => setReportForm({ ...reportForm, accountCadence: val })}
                    options={REPORT_CADENCE_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Publication Status
                  </label>
                  <CustomSelect
                    value={reportForm.status}
                    onChange={(val) => setReportForm({ ...reportForm, status: val })}
                    options={REPORT_STATUS_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Executive Summary Narrative
                </label>
                <textarea
                  rows={3}
                  placeholder="Summarize key sprint achievements, title template fixes, and search visibility trends for the client..."
                  value={reportForm.executiveSummary}
                  onChange={(e) => setReportForm({ ...reportForm, executiveSummary: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Upcoming Sprint Focus / Next Steps
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Resolve placeholder page approvals, implement NJ commercial photography headings..."
                  value={reportForm.nextSprintFocus}
                  onChange={(e) => setReportForm({ ...reportForm, nextSprintFocus: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-black/5 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-black dark:hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReport}
                  className="px-5 py-2.5 rounded-xl bg-[#6324FC] hover:bg-[#521bd6] text-white text-xs font-bold shadow-md shadow-[#6324FC]/25 flex items-center gap-1.5"
                >
                  {isSubmittingReport ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>{editingReport ? 'Save Report Changes' : 'Publish Report'}</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}
    </>
  );
}
