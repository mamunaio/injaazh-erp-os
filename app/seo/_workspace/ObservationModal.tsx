'use client';

import { Check, Loader2, X } from 'lucide-react';
import CustomSelect from '@/components/ui/CustomSelect';
import { OBSERVATION_CATEGORY_OPTIONS, OBSERVATION_DEVICE_OPTIONS, OBSERVATION_SOURCE_OPTIONS } from './options';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function ObservationModal({ ws }: { ws: SeoWorkspace }) {
  const {
    isObservationModalOpen,
    setIsObservationModalOpen,
    editingObservation,
    isSubmittingObservation,
    observationForm,
    setObservationForm,
    handleSaveObservation,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* MODAL: ADD / EDIT BASELINE OBSERVATION (Requirement B) */}
      {/* ========================================================================= */}
      {isObservationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0E0F17] rounded-3xl border border-black/10 dark:border-white/10 shadow-2xl max-w-xl w-full overflow-hidden text-slate-900 dark:text-white animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6 border-b border-black/5 dark:border-white/10 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 rounded-full bg-[#6324FC]" />
                  <span className="text-[10px] font-mono font-bold text-[#6324FC] dark:text-[#00E5FF] uppercase tracking-wider">
                    BASELINE METRICS &amp; OBSERVATION
                  </span>
                </div>
                <h3 className="text-lg font-heading font-extrabold text-slate-900 dark:text-white">
                  {editingObservation ? 'Edit Baseline Observation' : 'Add Baseline Observation'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsObservationModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveObservation} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Metric Name / Observation *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mobile LCP (Largest Contentful Paint)"
                  value={observationForm.metricName}
                  onChange={(e) => setObservationForm({ ...observationForm, metricName: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-bold focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Data Source
                  </label>
                  <CustomSelect
                    value={observationForm.source}
                    onChange={(val) => setObservationForm({ ...observationForm, source: val as any })}
                    options={OBSERVATION_SOURCE_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Metric Category
                  </label>
                  <CustomSelect
                    value={observationForm.category}
                    onChange={(val) => setObservationForm({ ...observationForm, category: val })}
                    options={OBSERVATION_CATEGORY_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Metric Value *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. 5.5 or 374 or 18.2%"
                    value={observationForm.metricValue}
                    onChange={(e) => setObservationForm({ ...observationForm, metricValue: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono font-bold focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Unit (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. s, ms, clicks, impressions, %"
                    value={observationForm.unit}
                    onChange={(e) => setObservationForm({ ...observationForm, unit: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Observation Date
                  </label>
                  <input
                    type="date"
                    value={observationForm.observationDate}
                    onChange={(e) => setObservationForm({ ...observationForm, observationDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Period / Date Range
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Oct 2026 or Last 28 Days"
                    value={observationForm.period}
                    onChange={(e) => setObservationForm({ ...observationForm, period: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Target URL (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. / or /videos-gallery"
                    value={observationForm.targetUrl}
                    onChange={(e) => setObservationForm({ ...observationForm, targetUrl: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Device Type
                  </label>
                  <CustomSelect
                    value={observationForm.device}
                    onChange={(val) => setObservationForm({ ...observationForm, device: val as any })}
                    options={OBSERVATION_DEVICE_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Location / Geographic Scope
                </label>
                <input
                  type="text"
                  placeholder="e.g. Passaic, NJ or United States"
                  value={observationForm.location}
                  onChange={(e) => setObservationForm({ ...observationForm, location: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Observation Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Document findings, baseline conditions, or context..."
                  value={observationForm.notes}
                  onChange={(e) => setObservationForm({ ...observationForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Evidence / Source Link (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. GSC Performance Screenshot, PageSpeed test URL"
                  value={observationForm.evidence}
                  onChange={(e) => setObservationForm({ ...observationForm, evidence: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-black/5 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsObservationModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-black dark:hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingObservation}
                  className="px-5 py-2.5 rounded-xl bg-[#6324FC] hover:bg-[#521bd6] text-white text-xs font-bold shadow-md shadow-[#6324FC]/25 flex items-center gap-1.5 transition-all disabled:opacity-50"
                >
                  {isSubmittingObservation ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>{editingObservation ? 'Update Observation' : 'Save Observation'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
