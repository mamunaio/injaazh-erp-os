'use client';

import { primaryButton } from '@/components/ui/page';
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
          <div className="bg-surface border border-line rounded-2xl p-5 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
              <h3 className="text-base font-heading font-extrabold text-primary flex items-center gap-2">
                <Key size={18} className="text-brand-ink" />
                Keywords and pages
              </h3>
              <p className="text-xs text-secondary mt-0.5">
                Which page should rank for which search
              </p>
            </div>

            <button type="button" onClick={handleOpenAddKeyword} className={primaryButton}><Plus className="h-4 w-4" /> Add keyword</button>
          </div>

          {/* Keyword Mini Telemetry Matrix */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="group glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden bg-surface border border-line transition-all duration-300">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[13px] font-heading font-bold text-secondary">Total Keywords</span>
                <Key size={16} className="text-brand-ink" />
              </div>
              <div>
                <div className="text-2xl font-heading font-black tabular-nums text-primary">
                  {keywordMetrics.total}
                </div>
                <span className="text-[13px] text-secondary mt-0.5 block">Targeted search queries</span>
              </div>
            </div>

            <div className="group glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden bg-surface border border-emerald-500/20 transition-all duration-300">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[13px] font-heading font-bold text-emerald-700 dark:text-emerald-300">Mapped Pages</span>
                <CheckCircle2 size={16} className="text-emerald-700 dark:text-emerald-300" />
              </div>
              <div>
                <div className="text-2xl font-heading font-black tabular-nums text-emerald-700 dark:text-emerald-300">
                  {keywordMetrics.mapped}
                </div>
                <span className="text-[13px] text-secondary mt-0.5 block">Assigned to landing URLs</span>
              </div>
            </div>

            <div className="group glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden bg-surface border border-amber-500/20 transition-all duration-300">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[13px] font-heading font-bold text-amber-700 dark:text-amber-300">Needs Review</span>
                <AlertCircle size={16} className="text-amber-700 dark:text-amber-300" />
              </div>
              <div>
                <div className="text-2xl font-heading font-black tabular-nums text-amber-700 dark:text-amber-300">
                  {keywordMetrics.needsReview}
                </div>
                <span className="text-[13px] text-secondary mt-0.5 block">Optimization required</span>
              </div>
            </div>

            <div className="group glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between relative overflow-hidden bg-surface border border-cyan-500/20 transition-all duration-300">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[13px] font-heading font-bold text-cyan-700 dark:text-cyan-300">Avg Difficulty</span>
                <Activity size={16} className="text-cyan-700 dark:text-cyan-300" />
              </div>
              <div>
                <div className="text-2xl font-heading font-black tabular-nums text-brand-ink">
                  {keywordMetrics.avgDifficulty} / 100
                </div>
                <span className="text-[13px] text-secondary mt-0.5 block">Competitive index</span>
              </div>
            </div>
          </div>

          {/* Keyword Filter & Control Bar */}
          <div className="bg-surface border border-line rounded-2xl p-3.5 shadow-xs flex flex-wrap gap-2.5 justify-between items-center">

            {/* Search */}
            <div className="relative flex-1 min-w-[220px]">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary" />
              <input
                type="text"
                placeholder="Search keywords, target URL, or strategy notes..."
                value={keywordSearchQuery}
                onChange={(e) => setKeywordSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-surface-raised border border-line rounded-xl text-xs text-primary placeholder:text-slate-400 focus:outline-hidden focus:border-brand transition-colors"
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
          <div className="rounded-2xl border border-line bg-surface shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">

                <thead>
                  <tr className="bg-surface-raised border-b border-line text-[13px] font-heading font-extrabold text-secondary">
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
                        <p className="text-sm font-heading font-bold text-primary">
                          {keywords.length === 0 ? 'No Keywords Mapped Yet' : 'No keywords match your filter'}
                        </p>
                        <p className="text-xs text-secondary mt-1 max-w-sm mx-auto">
                          {keywords.length === 0
                            ? 'Map your target commercial phrases and search intent to designated pages.'
                            : 'Try adjusting your search query or dropdown filter.'}
                        </p>
                        {keywords.length === 0 && (
                          <button
                            type="button"
                            onClick={handleOpenAddKeyword}
                            className="mt-4 px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold shadow-xs hover:brightness-110 transition-all"
                          >
                            + Add First Target Keyword
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredKeywords.map((kw: any) => {
                      return (
                        <tr key={kw._id || kw.keyword} className="hover:bg-surface-raised transition-colors">

                          {/* Keyword Title & Notes / Rationale */}
                          <td className="py-3.5 px-3.5 align-top">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-heading font-bold text-primary block">
                                {kw.keyword}
                              </span>
                              {kw.selectionRationale && (
                                <button
                                  type="button"
                                  onClick={() => setExpandedRationaleKwId(expandedRationaleKwId === (kw._id || kw.keyword) ? null : (kw._id || kw.keyword))}
                                  className="px-1.5 py-0.5 rounded text-[13px] font-bold bg-brand/10 hover:bg-brand/20 text-brand-ink border border-brand/20 transition-colors flex items-center gap-1 cursor-pointer"
                                  title="View Strategic Selection Rationale"
                                >
                                  <Info size={10} />
                                  <span>Rationale</span>
                                </button>
                              )}
                            </div>
                            {expandedRationaleKwId === (kw._id || kw.keyword) && kw.selectionRationale && (
                              <div className="mt-2 p-2.5 rounded-xl bg-surface-raised border border-brand/25 text-[13px] text-primary leading-relaxed shadow-xs">
                                <span className="font-bold text-brand-ink text-[13px] block mb-1">
                                  Selection Rationale:
                                </span>
                                {kw.selectionRationale}
                              </div>
                            )}
                            {kw.notes && (
                              <span className="text-[13px] text-secondary italic block mt-0.5">
                                {kw.notes}
                              </span>
                            )}
                          </td>

                          {/* Role (Requirement A3) */}
                          <td className="py-3.5 px-3 align-top">
                            <span className={`inline-block px-2 py-0.5 rounded text-[13px] font-bold ${
                              (kw.keywordRole || 'Primary') === 'Primary'
                                ? 'bg-brand/10 text-brand-ink border border-brand/20'
                                : 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border border-cyan-500/20'
                            }`}>
                              {kw.keywordRole || 'Primary'}
                            </span>
                          </td>

                          {/* Type */}
                          <td className="py-3.5 px-3 align-top">
                            <span className={`inline-block px-2 py-0.5 rounded text-[13px] font-bold ${
                              kw.keywordType === 'Primary'
                                ? 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20'
                                : 'bg-slate-500/10 text-secondary border border-slate-500/20'
                            }`}>
                              {kw.keywordType}
                            </span>
                          </td>

                          {/* Search Intent */}
                          <td className="py-3.5 px-3 align-top">
                            <span className="font-semibold text-primary text-[13px] block">
                              {kw.searchIntent}
                            </span>
                          </td>

                          {/* Target URL (Requirement A5: Supports /, relative, and full URLs) */}
                          <td className="py-3.5 px-3.5 align-top text-[13px]">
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
                                className="text-secondary hover:text-brand-ink flex items-center gap-1 transition-colors truncate max-w-[190px]"
                                title={kw.targetUrl}
                              >
                                <Globe size={11} className="shrink-0 text-brand-ink" />
                                <span className="truncate">{kw.targetUrl}</span>
                              </a>
                            ) : (
                              <span className="text-secondary italic">Unassigned</span>
                            )}
                          </td>

                          {/* Location */}
                          <td className="py-3.5 px-3 align-top text-secondary font-medium">
                            {kw.targetLocation || 'New Jersey, US'}
                          </td>

                          {/* Volume */}
                          <td className="py-3.5 px-2.5 align-top text-center tabular-nums font-bold text-primary">
                            {kw.searchVolume ? kw.searchVolume.toLocaleString() : '—'}
                          </td>

                          {/* Difficulty */}
                          <td className="py-3.5 px-2.5 align-top text-center">
                            <span className={`tabular-nums font-bold ${
                              kw.keywordDifficulty > 60
                                ? 'text-rose-700 dark:text-rose-300'
                                : kw.keywordDifficulty > 30
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-emerald-700 dark:text-emerald-300'
                            }`}>
                              {kw.keywordDifficulty || 0}
                            </span>
                          </td>

                          {/* Current Position */}
                          <td className="py-3.5 px-2.5 align-top text-center tabular-nums font-extrabold text-primary">
                            {kw.currentPosition !== null && kw.currentPosition !== undefined ? `#${kw.currentPosition}` : '—'}
                          </td>

                          {/* Target Position */}
                          <td className="py-3.5 px-2.5 align-top text-center tabular-nums font-bold text-brand-ink">
                            {kw.targetPosition !== null && kw.targetPosition !== undefined ? `#${kw.targetPosition}` : '—'}
                          </td>

                          {/* Priority */}
                          <td className="py-3.5 px-2.5 align-top">
                            <span className={`inline-block px-1.5 py-0.5 rounded text-[12px] font-bold ${
                              kw.priority === 'High'
                                ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20'
                                : kw.priority === 'Medium'
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                                : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                            }`}>
                              {kw.priority}
                            </span>
                          </td>

                          {/* Mapping Status */}
                          <td className="py-3.5 px-3 align-top">
                            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[13px] font-bold ${
                              kw.mappingStatus === 'Mapped'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                                : kw.mappingStatus === 'Needs Review'
                                ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                                : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20'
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
                                className="p-1.5 rounded-lg text-secondary hover:text-brand-ink hover:bg-brand/10 transition-colors"
                                title="Edit keyword mapping"
                              >
                                <Edit size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteKeyword(kw)}
                                className="p-1.5 rounded-lg text-secondary hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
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
