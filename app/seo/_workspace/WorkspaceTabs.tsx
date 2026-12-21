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
      <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 dark:bg-white/5 rounded-2xl border border-black/10 dark:border-white/10 overflow-x-auto custom-scrollbar">

        {/* Tab 1: Task Execution Matrix */}
        <button
          type="button"
          onClick={() => setActiveMainTab('tasks')}
          className={`px-4 py-2.5 rounded-xl text-xs font-heading font-bold transition-all flex items-center gap-2 shrink-0 ${
            activeMainTab === 'tasks'
              ? 'bg-[#6324FC] text-white shadow-md shadow-[#6324FC]/25'
              : 'text-slate-600 dark:text-slate-400 hover:text-black dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
          }`}
        >
          <CheckSquare size={14} />
          <span>Task Execution Matrix</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
            activeMainTab === 'tasks' ? 'bg-white/20 text-white' : 'bg-black/5 dark:bg-white/10 text-slate-400'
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
              ? 'bg-[#6324FC] text-white shadow-md shadow-[#6324FC]/25'
              : 'text-slate-600 dark:text-slate-400 hover:text-black dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
          }`}
        >
          <Key size={14} />
          <span>Keyword Mapping</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
            activeMainTab === 'keywords' ? 'bg-white/20 text-white' : 'bg-black/5 dark:bg-white/10 text-slate-400'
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
              ? 'bg-[#6324FC] text-white shadow-md shadow-[#6324FC]/25'
              : 'text-slate-600 dark:text-slate-400 hover:text-black dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
          }`}
        >
          <BarChart3 size={14} />
          <span>Baseline Observations (GSC, GBP, PageSpeed)</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
            activeMainTab === 'baseline' ? 'bg-white/20 text-white' : 'bg-black/5 dark:bg-white/10 text-slate-400'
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
              ? 'bg-[#6324FC] text-white shadow-md shadow-[#6324FC]/25'
              : 'text-slate-600 dark:text-slate-400 hover:text-black dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
          }`}
        >
          <Cpu size={14} />
          <span>AI Search Engine Optimization (AEO)</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
            activeMainTab === 'aeo' ? 'bg-white/20 text-white' : 'bg-black/5 dark:bg-white/10 text-slate-400'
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
              ? 'bg-[#6324FC] text-white shadow-md shadow-[#6324FC]/25'
              : 'text-slate-600 dark:text-slate-400 hover:text-black dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
          }`}
        >
          <FileText size={14} />
          <span>Weekly Reports</span>
          <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
            activeMainTab === 'reports' ? 'bg-white/20 text-white' : 'bg-black/5 dark:bg-white/10 text-slate-400'
          }`}>
            {reports.length}
          </span>
        </button>

      </div>
    </>
  );
}
