'use client';

import { Check, Loader2, X } from 'lucide-react';
import DatePicker from '@/components/ui/DatePicker';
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-surface rounded-3xl border border-line shadow-2xl max-w-xl w-full overflow-hidden text-primary animate-in fade-in zoom-in-95 duration-150">

            <div className="p-6 border-b border-line flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 rounded-full bg-brand-ink" />
                  <span className="text-[13px] font-bold text-brand-ink">
                    Weekly report
                  </span>
                </div>
                <h3 className="text-lg font-heading font-extrabold text-primary">
                  {editingReport ? 'Edit Weekly Performance Report' : 'Generate Weekly SEO Report'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="icon-btn"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveReport} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-bold text-secondary mb-1">
                    Report Document ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={reportForm.reportId}
                    onChange={(e) => setReportForm({ ...reportForm, reportId: e.target.value })}
                    className="control tabular-nums"
                  />
                </div>

                <div>
                  <label className="block text-[13px] font-bold text-secondary mb-1">
                    Reporting Date
                  </label>
                  <DatePicker value={reportForm.reportingDate} onChange={(date) => setReportForm({ ...reportForm, reportingDate: date })} />
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-bold text-secondary mb-1">
                  Report title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sprint 01: Baseline Audit & Technical Deliverables"
                  value={reportForm.sprintTitle}
                  onChange={(e) => setReportForm({ ...reportForm, sprintTitle: e.target.value })}
                  className="control"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-bold text-secondary mb-1">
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
                  <label className="block text-[13px] font-bold text-secondary mb-1">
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
                <label className="block text-[13px] font-bold text-secondary mb-1">
                  Summary for the client
                </label>
                <textarea
                  rows={3}
                  placeholder="What was done this week and what changed for the client"
                  value={reportForm.executiveSummary}
                  onChange={(e) => setReportForm({ ...reportForm, executiveSummary: e.target.value })}
                  className="control"
                />
              </div>

              <div>
                <label className="block text-[13px] font-bold text-secondary mb-1">
                  Next steps
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Resolve placeholder page approvals, implement NJ commercial photography headings..."
                  value={reportForm.nextSprintFocus}
                  onChange={(e) => setReportForm({ ...reportForm, nextSprintFocus: e.target.value })}
                  className="control"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-line">
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="btn btn-plain"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReport}
                  className="btn btn-primary"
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
