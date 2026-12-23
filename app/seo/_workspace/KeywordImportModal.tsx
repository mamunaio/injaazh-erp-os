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
          <div className="bg-surface rounded-3xl border border-line shadow-2xl max-w-xl w-full overflow-hidden text-primary animate-in fade-in zoom-in-95 duration-150">
            <div className="p-6 border-b border-line flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 rounded-full bg-brand" />
                  <span className="text-[13px] font-bold text-brand-ink">
                    BULK KEYWORD IMPORT
                  </span>
                </div>
                <h3 className="text-lg font-heading font-extrabold text-primary">
                  Import Target Keywords from CSV
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="p-2 rounded-xl text-secondary hover:text-primary hover:bg-surface-raised transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleBulkImportSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">
              <div className="p-3 rounded-xl bg-surface-raised border border-line text-[13px] text-secondary">
                <span className="font-bold text-primary block mb-1">CSV Format Guidelines:</span>
                <code>Keyword, Target URL, Role (Primary/Secondary), Search Intent, Volume, Difficulty, Current Rank, Target Rank, Selection Rationale, Notes</code>
              </div>

              <div>
                <label className="block text-[13px] font-bold text-secondary mb-1">
                  Paste CSV Lines (One per row) *
                </label>
                <textarea
                  rows={8}
                  required
                  placeholder={"Wedding photographer Passaic NJ, /, Primary, Commercial, 1200, 42, 18, 3, Core local ranking target, Optimize H1\nNorth Jersey wedding photographer, /, Secondary, Commercial, 850, 38, 24, 5, Regional variant, Anchor text"}
                  value={importRawText}
                  onChange={(e) => setImportRawText(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-surface-raised border border-line text-xs tabular-nums focus:outline-hidden focus:border-brand"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-line">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-secondary hover:text-black dark:hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingImport}
                  className="px-5 py-2.5 rounded-xl bg-brand hover:brightness-110 text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition-all disabled:opacity-50"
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
