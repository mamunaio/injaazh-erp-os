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
          <div className="p-6 rounded-2xl bg-surface border border-line shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h3 className="text-base font-heading font-extrabold text-primary flex items-center gap-2">
                  <Cpu size={18} className="text-brand-ink" />
                  AI Search Engine Visibility (ChatGPT, Perplexity &amp; Claude Citations)
                </h3>
                <p className="text-xs text-secondary mt-0.5">
                  Evaluates how often Hector Rivera Photography is recommended in direct conversational AI prompt answers
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddAeoItem}
                className="px-3.5 py-2 rounded-xl bg-brand hover:brightness-110 text-white text-xs font-heading font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus size={14} />
                <span>+ Add AEO Item</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-5 rounded-2xl bg-surface-raised border border-line">
                <span className="text-xs font-heading font-bold text-secondary block">ChatGPT Mentions Score</span>
                <div className="text-3xl tabular-nums font-black text-brand-ink mt-2">
                  {project.aeo?.chatgptMentions || 142}
                </div>
                <span className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold mt-1 inline-block">
                  ↑ +{project.aeo?.chatgptTrendValue || 14}% month-over-month growth
                </span>
              </div>

              <div className="p-5 rounded-2xl bg-surface-raised border border-line">
                <span className="text-xs font-heading font-bold text-secondary block">Perplexity AI Recommendation Index</span>
                <div className="text-3xl tabular-nums font-black text-emerald-700 dark:text-emerald-300 mt-2">
                  {project.aeo?.perplexityScore || 82} / 100
                </div>
                <span className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold mt-1 inline-block">
                  ↑ +{project.aeo?.perplexityTrendValue || 8}% top NJ wedding citations
                </span>
              </div>
            </div>
          </div>

          {/* Granular AEO Query Matrix & Citations (Requirement C) */}
          <div className="space-y-4">
            <div className="bg-surface border border-line rounded-2xl p-5 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h3 className="text-base font-heading font-extrabold text-primary flex items-center gap-2">
                  <Bot size={18} className="text-brand-ink" />
                  AEO Query Matrix &amp; Brand Citation Tracking
                </h3>
                <p className="text-xs text-secondary mt-0.5">
                  Manual AI recommendation benchmarks, target prompts, visibility status, and answer optimization tasks
                </p>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="bg-surface border border-line rounded-2xl p-3.5 shadow-xs flex flex-wrap gap-2.5 justify-between items-center">
              <div className="relative flex-1 min-w-[220px]">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary" />
                <input
                  type="text"
                  placeholder="Search AEO queries, prompts, recommendations..."
                  value={aeoSearchQuery}
                  onChange={(e) => setAeoSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-surface-raised border border-line rounded-xl text-xs text-primary placeholder:text-slate-400 focus:outline-hidden focus:border-brand transition-colors"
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
            <div className="rounded-2xl border border-line bg-surface shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-raised border-b border-line text-[13px] font-heading font-extrabold text-secondary">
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
                          <p className="text-sm font-heading font-bold text-primary">
                            {aeoItems.length === 0 ? 'No AEO Items Tracked Yet' : 'No AEO items match your filter'}
                          </p>
                          <p className="text-xs text-secondary mt-1 max-w-sm mx-auto">
                            Log conversational prompts tested on ChatGPT, Gemini, and Perplexity with recommendations to win AI citations.
                          </p>
                          {aeoItems.length === 0 && (
                            <button
                              type="button"
                              onClick={handleOpenAddAeoItem}
                              className="mt-4 px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold shadow-xs hover:brightness-110 transition-all"
                            >
                              + Add First AEO Item
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredAeoItems.map((item: any) => (
                        <tr key={item._id || item.title} className="hover:bg-surface-raised transition-colors">
                          <td className="py-3.5 px-3.5 align-top">
                            <span className="font-heading font-bold text-primary block">
                              {item.title}
                            </span>
                            <span className="text-[13px] text-secondary block mt-0.5">
                              "{item.targetQuery}"
                            </span>
                            {item.category && (
                              <span className="text-[13px] text-secondary block mt-0.5">
                                {item.category}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3 align-top">
                            <span className={`inline-block px-2 py-0.5 rounded text-[13px] font-bold ${
                              item.platform === 'ChatGPT'
                                ? 'bg-[#10A37F]/10 text-[#10A37F] border border-[#10A37F]/20'
                                : item.platform === 'Perplexity'
                                ? 'bg-[#20B2AA]/10 text-[#20B2AA] border border-[#20B2AA]/20'
                                : item.platform === 'Gemini'
                                ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20'
                                : item.platform === 'Claude'
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                                : 'bg-brand/10 text-brand-ink border border-brand/20'
                            }`}>
                              {item.platform}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 align-top text-[13px]">
                            {item.targetUrl ? (
                              <span className="text-secondary truncate max-w-[140px] block">
                                {item.targetUrl}
                              </span>
                            ) : (
                              <span className="text-secondary italic">Site-wide</span>
                            )}
                          </td>

                          <td className="py-3.5 px-3 align-top text-[13px]">
                            <div className="font-semibold text-primary">
                              {item.currentVisibility || 'Not Mentioned'}
                            </div>
                            <div className="text-[13px] text-brand-ink">
                              Target: {item.targetVisibility || 'Primary Source'}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 align-top">
                            <span className={`inline-block px-2 py-0.5 rounded text-[13px] font-bold ${
                              item.brandMention === 'Yes'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                                : item.brandMention === 'Partial'
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                                : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20'
                            }`}>
                              {item.brandMention}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 align-top text-[13px] text-secondary max-w-[200px]">
                            {item.recommendedAction && <p className="line-clamp-2">{item.recommendedAction}</p>}
                          </td>

                          <td className="py-3.5 px-3 align-top">
                            <span className="inline-block px-2 py-0.5 rounded text-[13px] font-bold bg-surface-raised border border-line">
                              {item.status}
                            </span>
                          </td>

                          <td className="py-3.5 px-3.5 align-top text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditAeoItem(item)}
                                className="p-1.5 rounded-lg text-secondary hover:text-brand-ink hover:bg-brand/10 transition-colors"
                                title="Edit AEO Item"
                              >
                                <Edit size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAeoItem(item)}
                                className="p-1.5 rounded-lg text-secondary hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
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
