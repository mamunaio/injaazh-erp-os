'use client';

import { BarChart3, Edit, Gauge, Globe, MapPin, Plus, Search, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import CustomSelect from '@/components/ui/CustomSelect';
import { OBSERVATION_CATEGORY_FILTER_OPTIONS, OBSERVATION_SOURCE_FILTER_OPTIONS } from './options';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function ObservationsTab({ ws }: { ws: SeoWorkspace }) {
  const {
    project,
    activeMainTab,
    observations,
    obsSearchQuery,
    setObsSearchQuery,
    obsSourceFilter,
    setObsSourceFilter,
    obsCategoryFilter,
    setObsCategoryFilter,
    filteredObservations,
    handleOpenAddObservation,
    handleOpenEditObservation,
    handleDeleteObservation,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* TAB 3: BASELINE & SOURCE OBSERVATIONS */}
      {/* ========================================================================= */}
      {activeMainTab === 'baseline' && (
        <div className="space-y-6">

          {/* GSC Baseline Matrix (Dashboard Glassmorphic Standard) */}
          <div className="group glass-card rounded-2xl p-6 bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 hover:border-black/20 dark:hover:border-white/25 shadow-sm dark:shadow-md transition-all duration-300 relative overflow-hidden space-y-4">
            {/* Radial Hover Spotlight */}
            <div
              className="absolute -top-10 -right-10 w-36 h-36 blur-[35px] rounded-full opacity-20 dark:opacity-30 group-hover:opacity-80 transition-all duration-500 pointer-events-none"
              style={{ backgroundColor: '#6324FC' }}
            />
            {/* Top Accent Neon Line */}
            <div
              className="absolute top-0 left-1/2 -translate-x-1/2 w-14 group-hover:w-full h-[2.5px] transition-all duration-500 opacity-90 group-hover:opacity-100"
              style={{
                backgroundImage: 'linear-gradient(to right, transparent, #6324FC, transparent)',
                boxShadow: '0 0 10px #6324FC',
              }}
            />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-heading font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <BarChart3 size={18} className="text-[#6324FC]" />
                  Google Search Console Baseline
                </h3>
                <span className="text-xs text-slate-400 font-mono">
                  Filter: {project.baseline?.gsc?.period || 'Last 3 months / United States / Web'}
                </span>
              </div>
              <span className="text-xs font-mono font-bold text-[#6324FC] dark:text-[#00E5FF] px-2.5 py-1 rounded-lg bg-[#6324FC]/10 border border-[#6324FC]/20">
                US Search Filtered
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Total Clicks</span>
                <div className="text-2xl font-mono font-black text-slate-900 dark:text-white mt-1">
                  {project.baseline?.gsc?.organicClicks || 20}
                </div>
                <span className="text-[10px] text-slate-500">US Organic Traffic</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Impressions</span>
                <div className="text-2xl font-mono font-black text-slate-900 dark:text-white mt-1">
                  {project.baseline?.gsc?.impressions || 374}
                </div>
                <span className="text-[10px] text-slate-500">Search Appearances</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Average CTR</span>
                <div className="text-2xl font-mono font-black text-emerald-500 mt-1">
                  {((project.baseline?.gsc?.ctr || 0.053) * 100).toFixed(1)}%
                </div>
                <span className="text-[10px] text-slate-500">Click-through Rate</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Avg Position</span>
                <div className="text-2xl font-mono font-black text-slate-900 dark:text-white mt-1">
                  {project.baseline?.gsc?.averagePosition || 28.5}
                </div>
                <span className="text-[10px] text-slate-500">All Tracked Queries</span>
              </div>
            </div>
          </div>

          {/* Google Business Profile Discovery (Dashboard Glassmorphic Standard) */}
          <div className="group glass-card rounded-2xl p-6 bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 hover:border-black/20 dark:hover:border-white/25 shadow-sm dark:shadow-md transition-all duration-300 relative overflow-hidden space-y-4">
            {/* Radial Hover Spotlight */}
            <div
              className="absolute -top-10 -right-10 w-36 h-36 blur-[35px] rounded-full opacity-20 dark:opacity-30 group-hover:opacity-80 transition-all duration-500 pointer-events-none"
              style={{ backgroundColor: '#00E5FF' }}
            />
            {/* Top Accent Neon Line */}
            <div
              className="absolute top-0 left-1/2 -translate-x-1/2 w-14 group-hover:w-full h-[2.5px] transition-all duration-500 opacity-90 group-hover:opacity-100"
              style={{
                backgroundImage: 'linear-gradient(to right, transparent, #00E5FF, transparent)',
                boxShadow: '0 0 10px #00E5FF',
              }}
            />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-heading font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Globe size={18} className="text-[#00E5FF]" />
                  Google Business Profile (October Discovery)
                </h3>
                <span className="text-xs text-slate-400 font-mono">
                  Period: {project.baseline?.gbp?.period || 'October 2026 Discovery Matrix'}
                </span>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                {project.baseline?.gbp?.profileViews || 246} Profile Views
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Calls Initiated</span>
                <div className="text-2xl font-mono font-black text-slate-900 dark:text-white mt-1">
                  {project.baseline?.gbp?.calls || 3}
                </div>
                <span className="text-[10px] text-slate-500">Phone inquiries</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Direction Requests</span>
                <div className="text-2xl font-mono font-black text-slate-900 dark:text-white mt-1">
                  {project.baseline?.gbp?.directionRequests || 31}
                </div>
                <span className="text-[10px] text-slate-500">Studio maps routing</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Website Clicks</span>
                <div className="text-2xl font-mono font-black text-slate-900 dark:text-white mt-1">
                  {project.baseline?.gbp?.websiteClicks || 2}
                </div>
                <span className="text-[10px] text-slate-500">From Google Maps</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Total Interactions</span>
                <div className="text-2xl font-mono font-black text-[#6324FC] dark:text-[#00E5FF] mt-1">
                  {project.baseline?.gbp?.profileInteractions || 36}
                </div>
                <span className="text-[10px] text-slate-500">Combined discovery actions</span>
              </div>
            </div>
          </div>

          {/* Core Web Vitals Lab Baseline (Dashboard Glassmorphic Standard) */}
          <div className="group glass-card rounded-2xl p-6 bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 hover:border-black/20 dark:hover:border-white/25 shadow-sm dark:shadow-md transition-all duration-300 relative overflow-hidden space-y-4">
            {/* Radial Hover Spotlight */}
            <div
              className="absolute -top-10 -right-10 w-36 h-36 blur-[35px] rounded-full opacity-20 dark:opacity-30 group-hover:opacity-80 transition-all duration-500 pointer-events-none"
              style={{ backgroundColor: '#EF4444' }}
            />
            {/* Top Accent Neon Line */}
            <div
              className="absolute top-0 left-1/2 -translate-x-1/2 w-14 group-hover:w-full h-[2.5px] transition-all duration-500 opacity-90 group-hover:opacity-100"
              style={{
                backgroundImage: 'linear-gradient(to right, transparent, #EF4444, transparent)',
                boxShadow: '0 0 10px #EF4444',
              }}
            />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-heading font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <Gauge size={18} className="text-rose-500" />
                  Lighthouse Speed &amp; Web Vitals Diagnostics
                </h3>
                <span className="text-xs text-slate-400 font-mono">
                  Baseline test captured on {format(new Date(project.lastAudited || new Date()), 'PPpp')}
                </span>
              </div>
              <span className="text-xs font-mono font-bold text-rose-500 px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/20">
                Mobile LCP Investigation (SEO-016)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

              {/* Mobile Diagnostic Card */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-heading font-bold text-xs uppercase tracking-wider text-slate-500">Mobile Lighthouse</span>
                  <span className="font-mono font-black text-rose-500 text-lg">
                    {project.baseline?.pageSpeed?.mobile?.performance || 48} / 100
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  <div className="p-2 rounded-lg bg-white dark:bg-[#0c0d14] border border-black/5 dark:border-white/5">
                    <span className="text-[9px] text-slate-400 block">LCP</span>
                    <span className="font-bold text-rose-500">{project.baseline?.pageSpeed?.mobile?.lcp || 17.8}s</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-[#0c0d14] border border-black/5 dark:border-white/5">
                    <span className="text-[9px] text-slate-400 block">FCP</span>
                    <span className="font-bold text-amber-500">{project.baseline?.pageSpeed?.mobile?.fcp || 5.5}s</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-[#0c0d14] border border-black/5 dark:border-white/5">
                    <span className="text-[9px] text-slate-400 block">TBT</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{project.baseline?.pageSpeed?.mobile?.tbt || 340}ms</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-[#0c0d14] border border-black/5 dark:border-white/5">
                    <span className="text-[9px] text-slate-400 block">CLS</span>
                    <span className="font-bold text-emerald-500">{project.baseline?.pageSpeed?.mobile?.cls || 0}</span>
                  </div>
                </div>
              </div>

              {/* Desktop Diagnostic Card */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-white/[0.02] border border-black/5 dark:border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-heading font-bold text-xs uppercase tracking-wider text-slate-500">Desktop Lighthouse</span>
                  <span className="font-mono font-black text-emerald-500 text-lg">
                    {project.baseline?.pageSpeed?.desktop?.performance || 86} / 100
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  <div className="p-2 rounded-lg bg-white dark:bg-[#0c0d14] border border-black/5 dark:border-white/5">
                    <span className="text-[9px] text-slate-400 block">LCP</span>
                    <span className="font-bold text-emerald-500">{project.baseline?.pageSpeed?.desktop?.lcp || 3.3}s</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-[#0c0d14] border border-black/5 dark:border-white/5">
                    <span className="text-[9px] text-slate-400 block">FCP</span>
                    <span className="font-bold text-emerald-500">{project.baseline?.pageSpeed?.desktop?.fcp || 0.9}s</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-[#0c0d14] border border-black/5 dark:border-white/5">
                    <span className="text-[9px] text-slate-400 block">TBT</span>
                    <span className="font-bold text-amber-500">{project.baseline?.pageSpeed?.desktop?.tbt || 830}ms</span>
                  </div>
                  <div className="p-2 rounded-lg bg-white dark:bg-[#0c0d14] border border-black/5 dark:border-white/5">
                    <span className="text-[9px] text-slate-400 block">CLS</span>
                    <span className="font-bold text-emerald-500">{project.baseline?.pageSpeed?.desktop?.cls || 0}</span>
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* Granular Historical Baseline Observations (Requirement B) */}
          <div className="space-y-4 pt-2">
            <div className="bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h3 className="text-base font-heading font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <BarChart3 size={18} className="text-[#6324FC] dark:text-[#00E5FF]" />
                  Historical Baseline Observations &amp; Performance Logs
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Manual audit observations and historical benchmark logs with date-based tracking
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddObservation}
                className="px-3.5 py-2 rounded-xl bg-[#6324FC] hover:bg-[#521bd6] text-white text-xs font-heading font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus size={14} />
                <span>+ Add Observation</span>
              </button>
            </div>

            {/* Filter and Search Bar */}
            <div className="bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 rounded-2xl p-3.5 shadow-xs flex flex-wrap gap-2.5 justify-between items-center">
              <div className="relative flex-1 min-w-[220px]">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search observations by metric name, notes, target URL..."
                  value={obsSearchQuery}
                  onChange={(e) => setObsSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-white/[0.03] border border-black/10 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-[#6324FC] transition-colors"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <CustomSelect
                  value={obsSourceFilter}
                  onChange={(val) => setObsSourceFilter(val)}
                  options={OBSERVATION_SOURCE_FILTER_OPTIONS}
                  size="sm"
                  minWidth={140}
                />

                <CustomSelect
                  value={obsCategoryFilter}
                  onChange={(val) => setObsCategoryFilter(val)}
                  options={OBSERVATION_CATEGORY_FILTER_OPTIONS}
                  size="sm"
                  minWidth={140}
                />
              </div>
            </div>

            {/* Observations Table */}
            <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0a0a0d] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 dark:bg-white/[0.02] border-b border-black/10 dark:border-white/10 text-[9px] font-heading font-extrabold uppercase tracking-wider text-slate-400">
                      <th className="py-3.5 px-3.5 w-[220px]">Metric / Observation</th>
                      <th className="py-3.5 px-3 w-[120px]">Source</th>
                      <th className="py-3.5 px-3 w-[120px]">Category</th>
                      <th className="py-3.5 px-3 w-[120px]">Value</th>
                      <th className="py-3.5 px-3 w-[120px]">Date / Period</th>
                      <th className="py-3.5 px-3 w-[160px]">Target URL / Device</th>
                      <th className="py-3.5 px-3 w-[200px]">Notes &amp; Evidence</th>
                      <th className="py-3.5 px-3.5 text-right w-[80px]">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 dark:divide-white/5">
                    {filteredObservations.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-14 text-center">
                          <BarChart3 size={28} className="mx-auto text-slate-300 dark:text-slate-700 mb-2" />
                          <p className="text-sm font-heading font-bold text-slate-700 dark:text-slate-300">
                            {observations.length === 0 ? 'No Historical Observations Yet' : 'No observations match your filter'}
                          </p>
                          <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                            Record dated baseline metrics and manual audits to maintain historical comparison without overwriting.
                          </p>
                          {observations.length === 0 && (
                            <button
                              type="button"
                              onClick={handleOpenAddObservation}
                              className="mt-4 px-4 py-2 rounded-xl bg-[#6324FC] text-white text-xs font-bold shadow-xs hover:bg-[#521bd6] transition-all"
                            >
                              + Add First Observation
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredObservations.map((obs: any) => (
                        <tr key={obs._id || obs.metricName} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02] transition-colors">
                          <td className="py-3.5 px-3.5 align-top">
                            <span className="font-heading font-bold text-slate-900 dark:text-white block">
                              {obs.metricName}
                            </span>
                            {obs.location && (
                              <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                                <MapPin size={10} />
                                <span>{obs.location}</span>
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3 align-top">
                            <span className={`inline-block px-2 py-0.5 rounded text-[9.5px] font-bold ${
                              obs.source === 'Manual'
                                ? 'bg-[#6324FC]/10 text-[#6324FC] dark:text-[#a782fc] border border-[#6324FC]/20'
                                : obs.source === 'GSC'
                                ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                                : obs.source === 'GBP'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                            }`}>
                              {obs.source}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 align-top text-slate-600 dark:text-slate-400 font-medium">
                            {obs.category || 'General'}
                          </td>

                          <td className="py-3.5 px-3 align-top font-mono font-bold text-slate-900 dark:text-white">
                            {obs.metricValue} {obs.unit && <span className="text-xs text-slate-400 font-normal">{obs.unit}</span>}
                          </td>

                          <td className="py-3.5 px-3 align-top font-mono text-[11px] text-slate-600 dark:text-slate-400">
                            <div>{obs.observationDate}</div>
                            {obs.period && <div className="text-[10px] text-slate-400 font-sans">{obs.period}</div>}
                          </td>

                          <td className="py-3.5 px-3 align-top text-[11px]">
                            {obs.targetUrl && (
                              <div className="truncate max-w-[150px] font-mono text-slate-600 dark:text-slate-400">
                                {obs.targetUrl}
                              </div>
                            )}
                            {obs.device && (
                              <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-white/5 text-slate-500 border border-black/5 dark:border-white/5 inline-block mt-0.5">
                                {obs.device}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3 align-top text-[11px] text-slate-600 dark:text-slate-400 max-w-[200px]">
                            {obs.notes && <p className="line-clamp-2">{obs.notes}</p>}
                            {obs.evidence && (
                              <span className="text-[10px] text-slate-400 italic block mt-0.5 truncate">
                                Evidence: {obs.evidence}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3.5 align-top text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditObservation(obs)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#6324FC] hover:bg-[#6324FC]/10 transition-colors"
                                title="Edit Observation"
                              >
                                <Edit size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteObservation(obs)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
                                title="Delete Observation"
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
