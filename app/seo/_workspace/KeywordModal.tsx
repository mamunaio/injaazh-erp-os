'use client';

import { Check, Loader2, X } from 'lucide-react';
import CustomSelect from '@/components/ui/CustomSelect';
import { KEYWORD_ROLE_OPTIONS, KEYWORD_STATUS_OPTIONS, KEYWORD_TYPE_OPTIONS, SEARCH_INTENT_OPTIONS, TASK_PRIORITY_OPTIONS } from './options';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function KeywordModal({ ws }: { ws: SeoWorkspace }) {
  const {
    isKeywordModalOpen,
    setIsKeywordModalOpen,
    editingKeyword,
    isSubmittingKeyword,
    keywordForm,
    setKeywordForm,
    handleSaveKeyword,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* MODAL: ADD / EDIT KEYWORD MAPPING (Phase 5) */}
      {/* ========================================================================= */}
      {isKeywordModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0E0F17] rounded-3xl border border-black/10 dark:border-white/10 shadow-2xl max-w-xl w-full overflow-hidden text-slate-900 dark:text-white animate-in fade-in zoom-in-95 duration-150">

            {/* Modal Header */}
            <div className="p-6 border-b border-black/5 dark:border-white/10 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 rounded-full bg-[#6324FC]" />
                  <span className="text-[10px] font-mono font-bold text-[#6324FC] dark:text-[#00E5FF] uppercase tracking-wider">
                    TARGET KEYWORD &amp; URL MAPPING
                  </span>
                </div>
                <h3 className="text-lg font-heading font-extrabold text-slate-900 dark:text-white">
                  {editingKeyword ? 'Edit Target Keyword Mapping' : 'Add Target Search Keyword'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsKeywordModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Keyword Form */}
            <form onSubmit={handleSaveKeyword} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Target Search Keyword *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. wedding photographer new jersey"
                  value={keywordForm.keyword}
                  onChange={(e) => setKeywordForm({ ...keywordForm, keyword: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-bold focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Keyword Role * (Strategic)
                  </label>
                  <CustomSelect
                    value={keywordForm.keywordRole}
                    onChange={(val) => setKeywordForm({ ...keywordForm, keywordRole: val as any })}
                    options={KEYWORD_ROLE_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Keyword Type
                  </label>
                  <CustomSelect
                    value={keywordForm.keywordType}
                    onChange={(val) => setKeywordForm({ ...keywordForm, keywordType: val as any })}
                    options={KEYWORD_TYPE_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>



                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Search Intent
                  </label>
                  <CustomSelect
                    value={keywordForm.searchIntent}
                    onChange={(val) => setKeywordForm({ ...keywordForm, searchIntent: val as any })}
                    options={SEARCH_INTENT_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Target Landing Page URL
                </label>
                <input
                  type="text"
                  placeholder="e.g. https://hectorriveraphotography.com/pricing"
                  value={keywordForm.targetUrl}
                  onChange={(e) => setKeywordForm({ ...keywordForm, targetUrl: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Search Volume (Mo.)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 1200"
                    value={keywordForm.searchVolume || ''}
                    onChange={(e) => setKeywordForm({ ...keywordForm, searchVolume: parseInt(e.target.value) || 0 })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Difficulty (0-100)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    placeholder="e.g. 42"
                    value={keywordForm.keywordDifficulty || ''}
                    onChange={(e) => setKeywordForm({ ...keywordForm, keywordDifficulty: parseInt(e.target.value) || 0 })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Target Location
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. New Jersey, US"
                    value={keywordForm.targetLocation}
                    onChange={(e) => setKeywordForm({ ...keywordForm, targetLocation: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Current Google Rank
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="e.g. 18 (leave empty if unranked)"
                    value={keywordForm.currentPosition}
                    onChange={(e) => setKeywordForm({ ...keywordForm, currentPosition: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Target Goal Rank
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="e.g. 3"
                    value={keywordForm.targetPosition}
                    onChange={(e) => setKeywordForm({ ...keywordForm, targetPosition: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Priority
                  </label>
                  <CustomSelect
                    value={keywordForm.priority}
                    onChange={(val) => setKeywordForm({ ...keywordForm, priority: val as any })}
                    options={TASK_PRIORITY_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Mapping Status
                  </label>
                  <CustomSelect
                    value={keywordForm.mappingStatus}
                    onChange={(val) => setKeywordForm({ ...keywordForm, mappingStatus: val as any })}
                    options={KEYWORD_STATUS_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Selection Rationale (Why this keyword was selected)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Matches core wedding photography service in Passaic County, high local purchase intent..."
                  value={keywordForm.selectionRationale}
                  onChange={(e) => setKeywordForm({ ...keywordForm, selectionRationale: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Strategy Notes (Technical &amp; Content Notes)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Align H1, meta description, and alt tags with NJ wedding portfolio gallery..."
                  value={keywordForm.notes}
                  onChange={(e) => setKeywordForm({ ...keywordForm, notes: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              {/* Modal Footer Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-black/5 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsKeywordModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-black dark:hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingKeyword}
                  className="px-5 py-2.5 rounded-xl bg-[#6324FC] hover:bg-[#521bd6] text-white text-xs font-bold shadow-md shadow-[#6324FC]/25 flex items-center gap-1.5 transition-all disabled:opacity-50"
                >
                  {isSubmittingKeyword ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>{editingKeyword ? 'Update Keyword Mapping' : 'Save Keyword'}</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}
    </>
  );
}
