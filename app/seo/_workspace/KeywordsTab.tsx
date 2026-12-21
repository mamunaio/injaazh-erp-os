'use client';

import { Activity, AlertCircle, CheckCircle2, Edit, Globe, Info, Key, Plus, Search, Trash2 } from 'lucide-react';
import CustomSelect from '@/components/ui/CustomSelect';
import { KEYWORD_ROLE_FILTER_OPTIONS, KEYWORD_STATUS_FILTER_OPTIONS, KEYWORD_TYPE_FILTER_OPTIONS, SEARCH_INTENT_FILTER_OPTIONS } from './options';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function KeywordsTab({ ws }: { ws: SeoWorkspace }) {
  const {
    project,
    activeMainTab,
    keywords,
    keywordSearchQuery,
    setKeywordSearchQuery,
    keywordRoleFilter,
    setKeywordRoleFilter,
    keywordTypeFilter,
    setKeywordTypeFilter,
    keywordIntentFilter,
    setKeywordIntentFilter,
    keywordStatusFilter,
    setKeywordStatusFilter,
    expandedRationaleKwId,
    setExpandedRationaleKwId,
    keywordMetrics,
    filteredKeywords,
    handleOpenAddKeyword,
    handleOpenEditKeyword,
    handleDeleteKeyword,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* TAB 2: KEYWORD MAPPING (Immediately After Tasks) */}
      {/* ========================================================================= */}
      {activeMainTab === 'keywords' && (
        <div className="space-y-4">

          {/* Keyword Telemetry Header */}
          <div className="bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h3 className="text-base font-heading font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Key size={18} className="text-[#6324FC] dark:text-[#00E5FF]" />
                Keyword Mapping &amp; Target Landing Pages
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Map target commercial queries, search intent, and ranking benchmarks to client property URLs
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              {/* + Add Keyword Laser CTA Button */}
              <button
                type="button"
                onClick={handleOpenAddKeyword}
                className="h-9 group relative p-[2px] rounded-xl overflow-hidden flex items-center justify-center cursor-pointer transition-all duration-300 active:scale-95 shadow-[0_0_20px_rgba(99,36,252,0.35)] hover:shadow-[0_0_35px_rgba(0,229,255,0.5),0_0_20px_rgba(236,72,153,0.35)]"
              >
                <span
                  className="absolute top-1/2 left-1/2 w-[450%] aspect-square -translate-x-1/2 -translate-y-1/2 animate-[spin_3s_linear_infinite] blur-[8px] opacity-85 pointer-events-none"
                  style={{
                    background: 'conic-gradient(from 0deg, transparent 0deg, transparent 60deg, #00e5ff 110deg, #6324fc 140deg, #ec4899 170deg, transparent 210deg, transparent 360deg)'
                  }}
                />
                <span
                  className="absolute top-1/2 left-1/2 w-[450%] aspect-square -translate-x-1/2 -translate-y-1/2 animate-[spin_3s_linear_infinite] opacity-100 pointer-events-none"
                  style={{
                    background: 'conic-gradient(from 0deg, transparent 0deg, transparent 60deg, #00e5ff 110deg, #6324fc 140deg, #ec4899 170deg, transparent 210deg, transparent 360deg)'
                  }}
                />
                <div className="relative z-10 w-full h-full px-3.5 rounded-[10px] bg-white dark:bg-[#0a0a0d] group-hover:bg-slate-50 dark:group-hover:bg-[#121218] text-slate-900 dark:text-white font-heading font-bold text-xs flex items-center gap-2 transition-all">
                  <Plus size={15} className="text-[#00E5FF] group-hover:rotate-90 drop-shadow-[0_0_6px_#00E5FF] transition-transform duration-300" />
                  <span className="tracking-wide group-hover:text-transparent group-hover:bg-clip-text group-hover:bg-gradient-to-r group-hover:from-slate-900 group-hover:to-[#6324FC] dark:group-hover:from-white dark:group-hover:via-[#00E5FF] dark:group-hover:to-[#EC4899] transition-all">
                    + Add Keyword
                  </span>
                </div>
              </button>
            </div>
          </div>

          {/* Keyword Mini Telemetry Matrix */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="group glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 hover:-translate-y-1 transition-all duration-300">
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-10 group-hover:w-full h-[2px] bg-[#6324FC] transition-all duration-300 shadow-[0_0_8px_#6324FC]" />
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-heading font-bold text-slate-400 uppercase tracking-wider">Total Keywords</span>
                <Key size={16} className="text-[#6324FC]" />
              </div>
              <div>
                <div className="text-2xl font-heading font-black font-mono text-slate-900 dark:text-white">
                  {keywordMetrics.total}
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">Targeted search queries</span>
              </div>
            </div>

            <div className="group glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden bg-white dark:bg-[#0a0a0d] border border-emerald-500/20 hover:-translate-y-1 transition-all duration-300">
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-10 group-hover:w-full h-[2px] bg-emerald-500 transition-all duration-300 shadow-[0_0_8px_#10B981]" />
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-heading font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Mapped Pages</span>
                <CheckCircle2 size={16} className="text-emerald-500" />
              </div>
              <div>
                <div className="text-2xl font-heading font-black font-mono text-emerald-600 dark:text-emerald-400">
                  {keywordMetrics.mapped}
                </div>
                <span className="text-[10px] text-emerald-600/70 mt-0.5 block">Assigned to landing URLs</span>
              </div>
            </div>

            <div className="group glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden bg-white dark:bg-[#0a0a0d] border border-amber-500/20 hover:-translate-y-1 transition-all duration-300">
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-10 group-hover:w-full h-[2px] bg-amber-500 transition-all duration-300 shadow-[0_0_8px_#F59E0B]" />
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-heading font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">Needs Review</span>
                <AlertCircle size={16} className="text-amber-500" />
              </div>
              <div>
                <div className="text-2xl font-heading font-black font-mono text-amber-600 dark:text-amber-400">
                  {keywordMetrics.needsReview}
                </div>
                <span className="text-[10px] text-amber-600/70 mt-0.5 block">Optimization required</span>
              </div>
            </div>

            <div className="group glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden bg-white dark:bg-[#0a0a0d] border border-cyan-500/20 hover:-translate-y-1 transition-all duration-300">
              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-10 group-hover:w-full h-[2px] bg-cyan-500 transition-all duration-300 shadow-[0_0_8px_#00E5FF]" />
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-heading font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wider">Avg Difficulty</span>
                <Activity size={16} className="text-cyan-500" />
              </div>
              <div>
                <div className="text-2xl font-heading font-black font-mono text-[#6324FC] dark:text-[#00E5FF]">
                  {keywordMetrics.avgDifficulty} / 100
                </div>
                <span className="text-[10px] text-slate-400 mt-0.5 block">Competitive index</span>
              </div>
            </div>
          </div>

          {/* Keyword Filter & Control Bar */}
          <div className="bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 rounded-2xl p-3.5 shadow-xs flex flex-wrap gap-2.5 justify-between items-center">

            {/* Search */}
            <div className="relative flex-1 min-w-[220px]">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search keywords, target URL, or strategy notes..."
                value={keywordSearchQuery}
                onChange={(e) => setKeywordSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-white/[0.03] border border-black/10 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-[#6324FC] transition-colors"
              />
            </div>

            {/* Custom Dropdown Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <CustomSelect
                value={keywordRoleFilter}
                onChange={(val) => setKeywordRoleFilter(val)}
                options={KEYWORD_ROLE_FILTER_OPTIONS}
                size="sm"
                minWidth={130}
              />

              <CustomSelect
                value={keywordTypeFilter}
                onChange={(val) => setKeywordTypeFilter(val)}
                options={KEYWORD_TYPE_FILTER_OPTIONS}
                size="sm"
                minWidth={130}
              />

              <CustomSelect
                value={keywordIntentFilter}
                onChange={(val) => setKeywordIntentFilter(val)}
                options={SEARCH_INTENT_FILTER_OPTIONS}
                size="sm"
                minWidth={140}
              />

              <CustomSelect
                value={keywordStatusFilter}
                onChange={(val) => setKeywordStatusFilter(val)}
                options={KEYWORD_STATUS_FILTER_OPTIONS}
                size="sm"
                minWidth={140}
              />
            </div>

          </div>

          {/* Keyword Mapping Table */}
          <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0a0a0d] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">

                <thead>
                  <tr className="bg-slate-50/90 dark:bg-white/[0.02] border-b border-black/10 dark:border-white/10 text-[9px] font-heading font-extrabold uppercase tracking-wider text-slate-400">
                    <th className="py-3.5 px-3.5 w-[220px]">Keyword</th>
                    <th className="py-3.5 px-3 w-[100px]">Role</th>
                    <th className="py-3.5 px-3 w-[100px]">Type</th>
                    <th className="py-3.5 px-3 w-[120px]">Search Intent</th>
                    <th className="py-3.5 px-3.5 w-[200px]">Target Landing URL</th>
                    <th className="py-3.5 px-3 w-[130px]">Location</th>
                    <th className="py-3.5 px-2.5 w-[85px] text-center">Volume</th>
                    <th className="py-3.5 px-2.5 w-[85px] text-center">Difficulty</th>
                    <th className="py-3.5 px-2.5 w-[85px] text-center">Current</th>
                    <th className="py-3.5 px-2.5 w-[85px] text-center">Target</th>
                    <th className="py-3.5 px-2.5 w-[85px]">Priority</th>
                    <th className="py-3.5 px-3 w-[130px]">Mapping Status</th>
                    <th className="py-3.5 px-3.5 text-right w-[80px]">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-black/5 dark:divide-white/5">
                  {filteredKeywords.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-16 text-center">
                        <Key size={30} className="mx-auto text-slate-300 dark:text-slate-700 mb-2" />
                        <p className="text-sm font-heading font-bold text-slate-700 dark:text-slate-300">
                          {keywords.length === 0 ? 'No Keywords Mapped Yet' : 'No keywords match your filter'}
                        </p>
                        <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                          {keywords.length === 0
                            ? 'Map your target commercial phrases and search intent to designated pages.'
                            : 'Try adjusting your search query or dropdown filter.'}
                        </p>
                        {keywords.length === 0 && (
                          <button
                            type="button"
                            onClick={handleOpenAddKeyword}
                            className="mt-4 px-4 py-2 rounded-xl bg-[#6324FC] text-white text-xs font-bold shadow-xs hover:bg-[#521bd6] transition-all"
                          >
                            + Add First Target Keyword
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredKeywords.map((kw: any) => {
                      return (
                        <tr key={kw._id || kw.keyword} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02] transition-colors">

                          {/* Keyword Title & Notes / Rationale */}
                          <td className="py-3.5 px-3.5 align-top">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-heading font-bold text-slate-900 dark:text-white block">
                                {kw.keyword}
                              </span>
                              {kw.selectionRationale && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedRationaleKwId(expandedRationaleKwId === (kw._id || kw.keyword) ? null : (kw._id || kw.keyword))}
                                  className="px-1.5 py-0.5 rounded text-[9.5px] font-bold bg-[#6324FC]/10 hover:bg-[#6324FC]/20 text-[#6324FC] dark:text-[#00E5FF] border border-[#6324FC]/20 transition-colors flex items-center gap-1 cursor-pointer"
                                  title="View Strategic Selection Rationale"
                                >
                                  <Info size={10} />
                                  <span>Rationale</span>
                                </button>
                              )}
                            </div>
                            {expandedRationaleKwId === (kw._id || kw.keyword) && kw.selectionRationale && (
                              <div className="mt-2 p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-[#6324FC]/25 text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed shadow-xs">
                                <span className="font-bold text-[#6324FC] dark:text-[#00E5FF] text-[9.5px] uppercase tracking-wider block mb-1">
                                  Selection Rationale:
                                </span>
                                {kw.selectionRationale}
                              </div>
                            )}
                            {kw.notes && (
                              <span className="text-[10px] text-slate-400 italic block mt-0.5">
                                {kw.notes}
                              </span>
                            )}
                          </td>

                          {/* Role (Requirement A3) */}
                          <td className="py-3.5 px-3 align-top">
                            <span className={`inline-block px-2 py-0.5 rounded text-[9.5px] font-bold ${
                              (kw.keywordRole || 'Primary') === 'Primary'
                                ? 'bg-[#6324FC]/10 text-[#6324FC] dark:text-[#a782fc] border border-[#6324FC]/20'
                                : 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20'
                            }`}>
                              {kw.keywordRole || 'Primary'}
                            </span>
                          </td>

                          {/* Type */}
                          <td className="py-3.5 px-3 align-top">
                            <span className={`inline-block px-2 py-0.5 rounded text-[9.5px] font-bold ${
                              kw.keywordType === 'Primary'
                                ? 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20'
                                : 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20'
                            }`}>
                              {kw.keywordType}
                            </span>
                          </td>

                          {/* Search Intent */}
                          <td className="py-3.5 px-3 align-top">
                            <span className="font-semibold text-slate-700 dark:text-slate-300 text-[11px] block">
                              {kw.searchIntent}
                            </span>
                          </td>

                          {/* Target URL (Requirement A5: Supports /, relative, and full URLs) */}
                          <td className="py-3.5 px-3.5 align-top font-mono text-[11px]">
                            {kw.targetUrl ? (
                              <a
                                href={
                                  kw.targetUrl.startsWith('http')
                                    ? kw.targetUrl
                                    : kw.targetUrl.startsWith('/')
                                    ? `${project.url.replace(/\/+$/, '')}${kw.targetUrl}`
                                    : `https://${kw.targetUrl}`
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-slate-600 dark:text-slate-400 hover:text-[#6324FC] dark:hover:text-[#00E5FF] flex items-center gap-1 transition-colors truncate max-w-[190px]"
                                title={kw.targetUrl}
                              >
                                <Globe size={11} className="shrink-0 text-[#6324FC]" />
                                <span className="truncate">{kw.targetUrl}</span>
                              </a>
                            ) : (
                              <span className="text-slate-400 italic">Unassigned</span>
                            )}
                          </td>

                          {/* Location */}
                          <td className="py-3.5 px-3 align-top text-slate-600 dark:text-slate-400 font-medium">
                            {kw.targetLocation || 'New Jersey, US'}
                          </td>

                          {/* Volume */}
                          <td className="py-3.5 px-2.5 align-top text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                            {kw.searchVolume ? kw.searchVolume.toLocaleString() : '—'}
                          </td>

                          {/* Difficulty */}
                          <td className="py-3.5 px-2.5 align-top text-center">
                            <span className={`font-mono font-bold ${
                              kw.keywordDifficulty > 60
                                ? 'text-rose-500'
                                : kw.keywordDifficulty > 30
                                ? 'text-amber-500'
                                : 'text-emerald-500'
                            }`}>
                              {kw.keywordDifficulty || 0}
                            </span>
                          </td>

                          {/* Current Position */}
                          <td className="py-3.5 px-2.5 align-top text-center font-mono font-extrabold text-slate-900 dark:text-white">
                            {kw.currentPosition !== null && kw.currentPosition !== undefined ? `#${kw.currentPosition}` : '—'}
                          </td>

                          {/* Target Position */}
                          <td className="py-3.5 px-2.5 align-top text-center font-mono font-bold text-[#6324FC] dark:text-[#00E5FF]">
                            {kw.targetPosition !== null && kw.targetPosition !== undefined ? `#${kw.targetPosition}` : '—'}
                          </td>

                          {/* Priority */}
                          <td className="py-3.5 px-2.5 align-top">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[8.5px] font-mono font-bold ${
                              kw.priority === 'High'
                                ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                : kw.priority === 'Medium'
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                                : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                            }`}>
                              {kw.priority}
                            </span>
                          </td>

                          {/* Mapping Status */}
                          <td className="py-3.5 px-3 align-top">
                            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              kw.mappingStatus === 'Mapped'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                : kw.mappingStatus === 'Needs Review'
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                            }`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${
                                kw.mappingStatus === 'Mapped' ? 'bg-emerald-500' : kw.mappingStatus === 'Needs Review' ? 'bg-amber-500' : 'bg-rose-500'
                              }`} />
                              <span>{kw.mappingStatus}</span>
                            </span>
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-3.5 align-top text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditKeyword(kw)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#6324FC] hover:bg-[#6324FC]/10 transition-colors"
                                title="Edit keyword mapping"
                              >
                                <Edit size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteKeyword(kw)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
                                title="Delete keyword"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>

                        </tr>
                      );
                    })
                  )}
                </tbody>

              </table>
            </div>
          </div>

        </div>
      )}
    </>
  );
}
