'use client';

import { BarChart3, CheckSquare, Cpu, FileText, Key } from 'lucide-react';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function WorkspaceTabs({ ws }: { ws: SeoWorkspace }) {
  const {
    activeMainTab,
    setActiveMainTab,
    keywords,
    observations,
    aeoItems,
    reports,
    tasks,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* MAIN NAVIGATION TABS (Strict Order: 1. Tasks, 2. Keywords, 3. Baseline, 4. AEO, 5. Reports) */}
      {/* ========================================================================= */}
      <div className="flex items-center gap-1.5 p-1.5 bg-surface-raised rounded-2xl border border-line overflow-x-auto custom-scrollbar">

        {/* Tab 1: Tasks */}
        <button
          type="button"
          onClick={() => setActiveMainTab('tasks')}
          className={`px-4 py-2.5 rounded-xl text-xs font-heading font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeMainTab === 'tasks'
              ? 'bg-brand text-white shadow-md '
              : 'text-secondary hover:text-black dark:hover:text-white hover:bg-surface-raised'
          }`}
        >
          <CheckSquare size={14} />
          <span>Tasks</span>
          <span className={`text-[13px] px-1.5 py-0.2 rounded-full ${
            activeMainTab === 'tasks' ? 'bg-white/20 text-white' : 'bg-surface-raised text-secondary'
          }`}>
            {tasks.length}
          </span>
        </button>

        {/* Tab 2: Keyword Mapping (Immediately After Tasks) */}
        <button
          type="button"
          onClick={() => setActiveMainTab('keywords')}
          className={`px-4 py-2.5 rounded-xl text-xs font-heading font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeMainTab === 'keywords'
              ? 'bg-brand text-white shadow-md '
              : 'text-secondary hover:text-black dark:hover:text-white hover:bg-surface-raised'
          }`}
        >
          <Key size={14} />
          <span>Keyword Mapping</span>
          <span className={`text-[13px] px-1.5 py-0.2 rounded-full ${
            activeMainTab === 'keywords' ? 'bg-white/20 text-white' : 'bg-surface-raised text-secondary'
          }`}>
            {keywords.length}
          </span>
        </button>

        {/* Tab 3: Baseline Observations */}
        <button
          type="button"
          onClick={() => setActiveMainTab('baseline')}
          className={`px-4 py-2.5 rounded-xl text-xs font-heading font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeMainTab === 'baseline'
              ? 'bg-brand text-white shadow-md '
              : 'text-secondary hover:text-black dark:hover:text-white hover:bg-surface-raised'
          }`}
        >
          <BarChart3 size={14} />
          <span>Baseline Observations (GSC, GBP, PageSpeed)</span>
          <span className={`text-[13px] px-1.5 py-0.2 rounded-full ${
            activeMainTab === 'baseline' ? 'bg-white/20 text-white' : 'bg-surface-raised text-secondary'
          }`}>
            {observations.length}
          </span>
        </button>

        {/* Tab 4: AI Search Optimization */}
        <button
          type="button"
          onClick={() => setActiveMainTab('aeo')}
          className={`px-4 py-2.5 rounded-xl text-xs font-heading font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeMainTab === 'aeo'
              ? 'bg-brand text-white shadow-md '
              : 'text-secondary hover:text-black dark:hover:text-white hover:bg-surface-raised'
          }`}
        >
          <Cpu size={14} />
          <span>AI search</span>
          <span className={`text-[13px] px-1.5 py-0.2 rounded-full ${
            activeMainTab === 'aeo' ? 'bg-white/20 text-white' : 'bg-surface-raised text-secondary'
          }`}>
            {aeoItems.length}
          </span>
        </button>

        {/* Tab 5: Weekly Reports */}
        <button
          type="button"
          onClick={() => setActiveMainTab('reports')}
          className={`px-4 py-2.5 rounded-xl text-xs font-heading font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeMainTab === 'reports'
              ? 'bg-brand text-white shadow-md '
              : 'text-secondary hover:text-black dark:hover:text-white hover:bg-surface-raised'
          }`}
        >
          <FileText size={14} />
          <span>Weekly Reports</span>
          <span className={`text-[13px] px-1.5 py-0.2 rounded-full ${
            activeMainTab === 'reports' ? 'bg-white/20 text-white' : 'bg-surface-raised text-secondary'
          }`}>
            {reports.length}
          </span>
        </button>

      </div>
    </>
  );
}
