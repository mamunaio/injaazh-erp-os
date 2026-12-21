'use client';

import { Loader2, UploadCloud, X } from 'lucide-react';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function KeywordImportModal({ ws }: { ws: SeoWorkspace }) {
  const {
    isImportModalOpen,
    setIsImportModalOpen,
    importRawText,
    setImportRawText,
    isSubmittingImport,
    handleBulkImportSubmit,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* MODAL: BULK CSV KEYWORD IMPORT (Requirement A6) */}
      {/* ========================================================================= */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0E0F17] rounded-3xl border border-black/10 dark:border-white/10 shadow-2xl max-w-xl w-full overflow-hidden text-slate-900 dark:text-white animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6 border-b border-black/5 dark:border-white/10 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 rounded-full bg-[#6324FC]" />
                  <span className="text-[10px] font-mono font-bold text-[#6324FC] dark:text-[#00E5FF] uppercase tracking-wider">
                    BULK KEYWORD IMPORT
                  </span>
                </div>
                <h3 className="text-lg font-heading font-extrabold text-slate-900 dark:text-white">
                  Import Target Keywords from CSV
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleBulkImportSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-black/10 dark:border-white/10 text-[11px] text-slate-600 dark:text-slate-400">
                <span className="font-bold text-slate-900 dark:text-white block mb-1">CSV Format Guidelines:</span>
                <code>Keyword, Target URL, Role (Primary/Secondary), Search Intent, Volume, Difficulty, Current Rank, Target Rank, Selection Rationale, Notes</code>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Paste CSV Lines (One per row) *
                </label>
                <textarea
                  rows={8}
                  required
                  placeholder={"Wedding photographer Passaic NJ, /, Primary, Commercial, 1200, 42, 18, 3, Core local ranking target, Optimize H1\nNorth Jersey wedding photographer, /, Secondary, Commercial, 850, 38, 24, 5, Regional variant, Anchor text"}
                  value={importRawText}
                  onChange={(e) => setImportRawText(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-black/5 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-black dark:hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingImport}
                  className="px-5 py-2.5 rounded-xl bg-[#6324FC] hover:bg-[#521bd6] text-white text-xs font-bold shadow-md shadow-[#6324FC]/25 flex items-center gap-1.5 transition-all disabled:opacity-50"
                >
                  {isSubmittingImport ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />}
                  <span>Confirm Import</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
