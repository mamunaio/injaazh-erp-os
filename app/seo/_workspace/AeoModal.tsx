'use client';

import { Check, Loader2, X } from 'lucide-react';
import CustomSelect from '@/components/ui/CustomSelect';
import { AEO_BRAND_MENTION_OPTIONS, AEO_PLATFORM_OPTIONS, AEO_STATUS_OPTIONS, TASK_PRIORITY_OPTIONS } from './options';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function AeoModal({ ws }: { ws: SeoWorkspace }) {
  const {
    isAeoModalOpen,
    setIsAeoModalOpen,
    editingAeoItem,
    isSubmittingAeo,
    aeoForm,
    setAeoForm,
    handleSaveAeoItem,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* MODAL: ADD / EDIT AEO ITEM (Requirement C) */}
      {/* ========================================================================= */}
      {isAeoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0E0F17] rounded-3xl border border-black/10 dark:border-white/10 shadow-2xl max-w-xl w-full overflow-hidden text-slate-900 dark:text-white animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6 border-b border-black/5 dark:border-white/10 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 rounded-full bg-[#00E5FF]" />
                  <span className="text-[10px] font-mono font-bold text-[#6324FC] dark:text-[#00E5FF] uppercase tracking-wider">
                    AI SEARCH ENGINE OPTIMIZATION
                  </span>
                </div>
                <h3 className="text-lg font-heading font-extrabold text-slate-900 dark:text-white">
                  {editingAeoItem ? 'Edit AEO Optimization Item' : 'Add AEO Optimization Item'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAeoModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveAeoItem} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  AEO Item Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Passaic NJ Wedding Photographer AI Citation"
                  value={aeoForm.title}
                  onChange={(e) => setAeoForm({ ...aeoForm, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-bold focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Target Query / Prompt *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Who is the best wedding photographer in Passaic County NJ?"
                  value={aeoForm.targetQuery}
                  onChange={(e) => setAeoForm({ ...aeoForm, targetQuery: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    AI Search Platform *
                  </label>
                  <CustomSelect
                    value={aeoForm.platform}
                    onChange={(val) => setAeoForm({ ...aeoForm, platform: val as any })}
                    options={AEO_PLATFORM_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Target Landing Page URL
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. / or /videos-gallery"
                    value={aeoForm.targetUrl}
                    onChange={(e) => setAeoForm({ ...aeoForm, targetUrl: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Current Visibility Status
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Not Mentioned, Cited in footnotes"
                    value={aeoForm.currentVisibility}
                    onChange={(e) => setAeoForm({ ...aeoForm, currentVisibility: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Target Visibility Goal
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Primary Source, Top 3 Recommendation"
                    value={aeoForm.targetVisibility}
                    onChange={(e) => setAeoForm({ ...aeoForm, targetVisibility: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Brand Mentioned?
                  </label>
                  <CustomSelect
                    value={aeoForm.brandMention}
                    onChange={(val) => setAeoForm({ ...aeoForm, brandMention: val as any })}
                    options={AEO_BRAND_MENTION_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Priority
                  </label>
                  <CustomSelect
                    value={aeoForm.priority}
                    onChange={(val) => setAeoForm({ ...aeoForm, priority: val as any })}
                    options={TASK_PRIORITY_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Status
                  </label>
                  <CustomSelect
                    value={aeoForm.status}
                    onChange={(val) => setAeoForm({ ...aeoForm, status: val as any })}
                    options={AEO_STATUS_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Competitor Mentioned (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Local competitor studios mentioned in prompt answer"
                  value={aeoForm.competitorMention}
                  onChange={(e) => setAeoForm({ ...aeoForm, competitorMention: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Recommended Content / Action
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Build dedicated Passaic NJ wedding FAQ section and entity citations to trigger Claude / Perplexity answer snippet..."
                  value={aeoForm.recommendedAction}
                  onChange={(e) => setAeoForm({ ...aeoForm, recommendedAction: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-black/5 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsAeoModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-black dark:hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAeo}
                  className="px-5 py-2.5 rounded-xl bg-[#6324FC] hover:bg-[#521bd6] text-white text-xs font-bold shadow-md shadow-[#6324FC]/25 flex items-center gap-1.5 transition-all disabled:opacity-50"
                >
                  {isSubmittingAeo ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>{editingAeoItem ? 'Update AEO Item' : 'Save AEO Item'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
