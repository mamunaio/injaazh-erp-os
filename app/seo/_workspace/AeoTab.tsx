'use client';

import { Bot, Cpu, Edit, Plus, Search, Trash2 } from 'lucide-react';
import CustomSelect from '@/components/ui/CustomSelect';
import { AEO_PLATFORM_FILTER_OPTIONS, AEO_STATUS_FILTER_OPTIONS } from './options';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function AeoTab({ ws }: { ws: SeoWorkspace }) {
  const {
    project,
    activeMainTab,
    aeoItems,
    aeoSearchQuery,
    setAeoSearchQuery,
    aeoPlatformFilter,
    setAeoPlatformFilter,
    aeoStatusFilter,
    setAeoStatusFilter,
    filteredAeoItems,
    handleOpenAddAeoItem,
    handleOpenEditAeoItem,
    handleDeleteAeoItem,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* TAB 4: AI SEARCH ENGINE OPTIMIZATION (AEO) */}
      {/* ========================================================================= */}
      {activeMainTab === 'aeo' && (
        <div className="space-y-4">
          <div className="p-6 rounded-2xl bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h3 className="text-base font-heading font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Cpu size={18} className="text-[#6324FC]" />
                  AI Search Engine Visibility (ChatGPT, Perplexity &amp; Claude Citations)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Evaluates how often Hector Rivera Photography is recommended in direct conversational AI prompt answers
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddAeoItem}
                className="px-3.5 py-2 rounded-xl bg-[#6324FC] hover:bg-[#521bd6] text-white text-xs font-heading font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus size={14} />
                <span>+ Add AEO Item</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5">
                <span className="text-xs font-heading font-bold text-slate-400 uppercase tracking-wider block">ChatGPT Mentions Score</span>
                <div className="text-3xl font-mono font-black text-[#6324FC] dark:text-[#00E5FF] mt-2">
                  {project.aeo?.chatgptMentions || 142}
                </div>
                <span className="text-xs text-emerald-500 font-semibold mt-1 inline-block">
                  ↑ +{project.aeo?.chatgptTrendValue || 14}% month-over-month growth
                </span>
              </div>

              <div className="p-5 rounded-2xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5">
                <span className="text-xs font-heading font-bold text-slate-400 uppercase tracking-wider block">Perplexity AI Recommendation Index</span>
                <div className="text-3xl font-mono font-black text-emerald-500 mt-2">
                  {project.aeo?.perplexityScore || 82} / 100
                </div>
                <span className="text-xs text-emerald-500 font-semibold mt-1 inline-block">
                  ↑ +{project.aeo?.perplexityTrendValue || 8}% top NJ wedding citations
                </span>
              </div>
            </div>
          </div>

          {/* Granular AEO Query Matrix & Citations (Requirement C) */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h3 className="text-base font-heading font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Bot size={18} className="text-[#6324FC] dark:text-[#00E5FF]" />
                  AEO Query Matrix &amp; Brand Citation Tracking
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Manual AI recommendation benchmarks, target prompts, visibility status, and answer optimization tasks
                </p>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 rounded-2xl p-3.5 shadow-xs flex flex-wrap gap-2.5 justify-between items-center">
              <div className="relative flex-1 min-w-[220px]">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search AEO queries, prompts, recommendations..."
                  value={aeoSearchQuery}
                  onChange={(e) => setAeoSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-white/[0.03] border border-black/10 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-[#6324FC] transition-colors"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <CustomSelect
                  value={aeoPlatformFilter}
                  onChange={(val) => setAeoPlatformFilter(val)}
                  options={AEO_PLATFORM_FILTER_OPTIONS}
                  size="sm"
                  minWidth={140}
                />

                <CustomSelect
                  value={aeoStatusFilter}
                  onChange={(val) => setAeoStatusFilter(val)}
                  options={AEO_STATUS_FILTER_OPTIONS}
                  size="sm"
                  minWidth={140}
                />
              </div>
            </div>

            {/* AEO Items Table */}
            <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0a0a0d] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 dark:bg-white/[0.02] border-b border-black/10 dark:border-white/10 text-[9px] font-heading font-extrabold uppercase tracking-wider text-slate-400">
                      <th className="py-3.5 px-3.5 w-[220px]">AEO Item / Target Prompt</th>
                      <th className="py-3.5 px-3 w-[110px]">Platform</th>
                      <th className="py-3.5 px-3 w-[150px]">Target Landing URL</th>
                      <th className="py-3.5 px-3 w-[130px]">Visibility (Current/Target)</th>
                      <th className="py-3.5 px-3 w-[100px]">Brand Mention</th>
                      <th className="py-3.5 px-3 w-[200px]">Recommended Action</th>
                      <th className="py-3.5 px-3 w-[110px]">Status</th>
                      <th className="py-3.5 px-3.5 text-right w-[80px]">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 dark:divide-white/5">
                    {filteredAeoItems.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-14 text-center">
                          <Bot size={28} className="mx-auto text-slate-300 dark:text-slate-700 mb-2" />
                          <p className="text-sm font-heading font-bold text-slate-700 dark:text-slate-300">
                            {aeoItems.length === 0 ? 'No AEO Items Tracked Yet' : 'No AEO items match your filter'}
                          </p>
                          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                            Log conversational prompts tested on ChatGPT, Gemini, and Perplexity with recommendations to win AI citations.
                          </p>
                          {aeoItems.length === 0 && (
                            <button
                              type="button"
                              onClick={handleOpenAddAeoItem}
                              className="mt-4 px-4 py-2 rounded-xl bg-[#6324FC] text-white text-xs font-bold shadow-xs hover:bg-[#521bd6] transition-all"
                            >
                              + Add First AEO Item
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredAeoItems.map((item: any) => (
                        <tr key={item._id || item.title} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02] transition-colors">
                          <td className="py-3.5 px-3.5 align-top">
                            <span className="font-heading font-bold text-slate-900 dark:text-white block">
                              {item.title}
                            </span>
                            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 block mt-0.5">
                              "{item.targetQuery}"
                            </span>
                            {item.category && (
                              <span className="text-[9.5px] text-slate-400 block mt-0.5">
                                {item.category}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3 align-top">
                            <span className={`inline-block px-2 py-0.5 rounded text-[9.5px] font-bold ${
                              item.platform === 'ChatGPT'
                                ? 'bg-[#10A37F]/10 text-[#10A37F] border border-[#10A37F]/20'
                                : item.platform === 'Perplexity'
                                ? 'bg-[#20B2AA]/10 text-[#20B2AA] border border-[#20B2AA]/20'
                                : item.platform === 'Gemini'
                                ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                                : item.platform === 'Claude'
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                                : 'bg-[#6324FC]/10 text-[#6324FC] border border-[#6324FC]/20'
                            }`}>
                              {item.platform}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 align-top font-mono text-[11px]">
                            {item.targetUrl ? (
                              <span className="text-slate-600 dark:text-slate-400 truncate max-w-[140px] block">
                                {item.targetUrl}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">Site-wide</span>
                            )}
                          </td>

                          <td className="py-3.5 px-3 align-top text-[11px]">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {item.currentVisibility || 'Not Mentioned'}
                            </div>
                            <div className="text-[10px] text-[#6324FC] dark:text-[#00E5FF]">
                              Target: {item.targetVisibility || 'Primary Source'}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 align-top">
                            <span className={`inline-block px-2 py-0.5 rounded text-[9.5px] font-bold ${
                              item.brandMention === 'Yes'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                : item.brandMention === 'Partial'
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                            }`}>
                              {item.brandMention}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 align-top text-[11px] text-slate-600 dark:text-slate-400 max-w-[200px]">
                            {item.recommendedAction && <p className="line-clamp-2">{item.recommendedAction}</p>}
                          </td>

                          <td className="py-3.5 px-3 align-top">
                            <span className="inline-block px-2 py-0.5 rounded text-[9.5px] font-bold bg-slate-100 dark:bg-white/5 border border-black/5 dark:border-white/5">
                              {item.status}
                            </span>
                          </td>

                          <td className="py-3.5 px-3.5 align-top text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditAeoItem(item)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#6324FC] hover:bg-[#6324FC]/10 transition-colors"
                                title="Edit AEO Item"
                              >
                                <Edit size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAeoItem(item)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
                                title="Delete AEO Item"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
