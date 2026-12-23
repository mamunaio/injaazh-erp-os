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
          <div className="group glass-card rounded-2xl p-6 bg-surface border border-line hover:border-black/20 dark:hover:border-white/25 shadow-sm dark:shadow-md transition-all duration-300 relative overflow-hidden space-y-4">
            {/* Top Accent Neon Line */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-heading font-extrabold text-primary flex items-center gap-2">
                  <BarChart3 size={18} className="text-brand-ink" />
                  Google Search Console Baseline
                </h3>
                <span className="text-xs text-secondary tabular-nums">
                  Filter: {project.baseline?.gsc?.period || 'Last 3 months / United States / Web'}
                </span>
              </div>
              <span className="text-xs tabular-nums font-bold text-brand-ink px-2.5 py-1 rounded-lg bg-brand/10 border border-brand/20">
                US Search Filtered
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-surface-raised border border-line">
                <span className="text-[13px] font-bold text-secondary block">Total Clicks</span>
                <div className="text-2xl tabular-nums font-black text-primary mt-1">
                  {project.baseline?.gsc?.organicClicks || 20}
                </div>
                <span className="text-[13px] text-secondary">US Organic Traffic</span>
              </div>

              <div className="p-4 rounded-xl bg-surface-raised border border-line">
                <span className="text-[13px] font-bold text-secondary block">Impressions</span>
                <div className="text-2xl tabular-nums font-black text-primary mt-1">
                  {project.baseline?.gsc?.impressions || 374}
                </div>
                <span className="text-[13px] text-secondary">Search Appearances</span>
              </div>

              <div className="p-4 rounded-xl bg-surface-raised border border-line">
                <span className="text-[13px] font-bold text-secondary block">Average CTR</span>
                <div className="text-2xl tabular-nums font-black text-emerald-700 dark:text-emerald-300 mt-1">
                  {((project.baseline?.gsc?.ctr || 0.053) * 100).toFixed(1)}%
                </div>
                <span className="text-[13px] text-secondary">Click-through Rate</span>
              </div>

              <div className="p-4 rounded-xl bg-surface-raised border border-line">
                <span className="text-[13px] font-bold text-secondary block">Avg Position</span>
                <div className="text-2xl tabular-nums font-black text-primary mt-1">
                  {project.baseline?.gsc?.averagePosition || 28.5}
                </div>
                <span className="text-[13px] text-secondary">All Tracked Queries</span>
              </div>
            </div>
          </div>

          {/* Google Business Profile Discovery (Dashboard Glassmorphic Standard) */}
          <div className="group glass-card rounded-2xl p-6 bg-surface border border-line hover:border-black/20 dark:hover:border-white/25 shadow-sm dark:shadow-md transition-all duration-300 relative overflow-hidden space-y-4">
            {/* Top Accent Neon Line */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-heading font-extrabold text-primary flex items-center gap-2">
                  <Globe size={18} className="text-brand-ink" />
                  Google Business Profile (October Discovery)
                </h3>
                <span className="text-xs text-secondary tabular-nums">
                  Period: {project.baseline?.gbp?.period || 'October 2026 Discovery Matrix'}
                </span>
              </div>
              <span className="text-xs tabular-nums font-bold text-emerald-700 dark:text-emerald-300 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20">
                {project.baseline?.gbp?.profileViews || 246} Profile Views
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-xl bg-surface-raised border border-line">
                <span className="text-[13px] font-bold text-secondary block">Calls Initiated</span>
                <div className="text-2xl tabular-nums font-black text-primary mt-1">
                  {project.baseline?.gbp?.calls || 3}
                </div>
                <span className="text-[13px] text-secondary">Phone inquiries</span>
              </div>

              <div className="p-4 rounded-xl bg-surface-raised border border-line">
                <span className="text-[13px] font-bold text-secondary block">Direction Requests</span>
                <div className="text-2xl tabular-nums font-black text-primary mt-1">
                  {project.baseline?.gbp?.directionRequests || 31}
                </div>
                <span className="text-[13px] text-secondary">Studio maps routing</span>
              </div>

              <div className="p-4 rounded-xl bg-surface-raised border border-line">
                <span className="text-[13px] font-bold text-secondary block">Website Clicks</span>
                <div className="text-2xl tabular-nums font-black text-primary mt-1">
                  {project.baseline?.gbp?.websiteClicks || 2}
                </div>
                <span className="text-[13px] text-secondary">From Google Maps</span>
              </div>

              <div className="p-4 rounded-xl bg-surface-raised border border-line">
                <span className="text-[13px] font-bold text-secondary block">Total Interactions</span>
                <div className="text-2xl tabular-nums font-black text-brand-ink mt-1">
                  {project.baseline?.gbp?.profileInteractions || 36}
                </div>
                <span className="text-[13px] text-secondary">Combined discovery actions</span>
              </div>
            </div>
          </div>

          {/* Core Web Vitals Lab Baseline (Dashboard Glassmorphic Standard) */}
          <div className="group glass-card rounded-2xl p-6 bg-surface border border-line hover:border-black/20 dark:hover:border-white/25 shadow-sm dark:shadow-md transition-all duration-300 relative overflow-hidden space-y-4">
            {/* Top Accent Neon Line */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-heading font-extrabold text-primary flex items-center gap-2">
                  <Gauge size={18} className="text-rose-700 dark:text-rose-300" />
                  Lighthouse Speed &amp; Web Vitals Diagnostics
                </h3>
                <span className="text-xs text-secondary tabular-nums">
                  Baseline test captured on {format(new Date(project.lastAudited || new Date()), 'PPpp')}
                </span>
              </div>
              <span className="text-xs tabular-nums font-bold text-rose-700 dark:text-rose-300 px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/20">
                Mobile LCP Investigation (SEO-016)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

              {/* Mobile Diagnostic Card */}
              <div className="p-4 rounded-xl bg-surface-raised border border-line space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-heading font-bold text-xs text-secondary">Mobile Lighthouse</span>
                  <span className="tabular-nums font-black text-rose-700 dark:text-rose-300 text-lg">
                    {project.baseline?.pageSpeed?.mobile?.performance || 48} / 100
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                  <div className="p-2 rounded-lg bg-surface border border-line">
                    <span className="text-[13px] text-secondary block">LCP</span>
                    <span className="font-bold text-rose-700 dark:text-rose-300">{project.baseline?.pageSpeed?.mobile?.lcp || 17.8}s</span>
                  </div>
                  <div className="p-2 rounded-lg bg-surface border border-line">
                    <span className="text-[13px] text-secondary block">FCP</span>
                    <span className="font-bold text-amber-700 dark:text-amber-300">{project.baseline?.pageSpeed?.mobile?.fcp || 5.5}s</span>
                  </div>
                  <div className="p-2 rounded-lg bg-surface border border-line">
                    <span className="text-[13px] text-secondary block">TBT</span>
                    <span className="font-bold text-primary">{project.baseline?.pageSpeed?.mobile?.tbt || 340}ms</span>
                  </div>
                  <div className="p-2 rounded-lg bg-surface border border-line">
                    <span className="text-[13px] text-secondary block">CLS</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">{project.baseline?.pageSpeed?.mobile?.cls || 0}</span>
                  </div>
                </div>
              </div>

              {/* Desktop Diagnostic Card */}
              <div className="p-4 rounded-xl bg-surface-raised border border-line space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-heading font-bold text-xs text-secondary">Desktop Lighthouse</span>
                  <span className="tabular-nums font-black text-emerald-700 dark:text-emerald-300 text-lg">
                    {project.baseline?.pageSpeed?.desktop?.performance || 86} / 100
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                  <div className="p-2 rounded-lg bg-surface border border-line">
                    <span className="text-[13px] text-secondary block">LCP</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">{project.baseline?.pageSpeed?.desktop?.lcp || 3.3}s</span>
                  </div>
                  <div className="p-2 rounded-lg bg-surface border border-line">
                    <span className="text-[13px] text-secondary block">FCP</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">{project.baseline?.pageSpeed?.desktop?.fcp || 0.9}s</span>
                  </div>
                  <div className="p-2 rounded-lg bg-surface border border-line">
                    <span className="text-[13px] text-secondary block">TBT</span>
                    <span className="font-bold text-amber-700 dark:text-amber-300">{project.baseline?.pageSpeed?.desktop?.tbt || 830}ms</span>
                  </div>
                  <div className="p-2 rounded-lg bg-surface border border-line">
                    <span className="text-[13px] text-secondary block">CLS</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">{project.baseline?.pageSpeed?.desktop?.cls || 0}</span>
                  </div>
                </div>
              </div>

            </div>
          </div>

          {/* Granular Historical Baseline Observations (Requirement B) */}
          <div className="space-y-4 pt-2">
            <div className="bg-surface border border-line rounded-2xl p-5 shadow-xs flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h3 className="text-base font-heading font-extrabold text-primary flex items-center gap-2">
                  <BarChart3 size={18} className="text-brand-ink" />
                  Historical Baseline Observations &amp; Performance Logs
                </h3>
                <p className="text-xs text-secondary mt-0.5">
                  Manual audit observations and historical benchmark logs with date-based tracking
                </p>
              </div>

              <button
                type="button"
                onClick={handleOpenAddObservation}
                className="px-3.5 py-2 rounded-xl bg-brand hover:brightness-110 text-white text-xs font-heading font-bold shadow-xs flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus size={14} />
                <span>+ Add Observation</span>
              </button>
            </div>

            {/* Filter and Search Bar */}
            <div className="bg-surface border border-line rounded-2xl p-3.5 shadow-xs flex flex-wrap gap-2.5 justify-between items-center">
              <div className="relative flex-1 min-w-[220px]">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary" />
                <input
                  type="text"
                  placeholder="Search observations by metric name, notes, target URL..."
                  value={obsSearchQuery}
                  onChange={(e) => setObsSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-surface-raised border border-line rounded-xl text-xs text-primary placeholder:text-slate-400 focus:outline-hidden focus:border-brand transition-colors"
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
            <div className="rounded-2xl border border-line bg-surface shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-raised border-b border-line text-[13px] font-heading font-extrabold text-secondary">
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
                          <p className="text-sm font-heading font-bold text-primary">
                            {observations.length === 0 ? 'No Historical Observations Yet' : 'No observations match your filter'}
                          </p>
                          <p className="text-xs text-secondary mt-1 max-w-sm mx-auto">
                            Record dated baseline metrics and manual audits to maintain historical comparison without overwriting.
                          </p>
                          {observations.length === 0 && (
                            <button
                              type="button"
                              onClick={handleOpenAddObservation}
                              className="mt-4 px-4 py-2 rounded-xl bg-brand text-white text-xs font-bold shadow-xs hover:brightness-110 transition-all"
                            >
                              + Add First Observation
                            </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      filteredObservations.map((obs: any) => (
                        <tr key={obs._id || obs.metricName} className="hover:bg-surface-raised transition-colors">
                          <td className="py-3.5 px-3.5 align-top">
                            <span className="font-heading font-bold text-primary block">
                              {obs.metricName}
                            </span>
                            {obs.location && (
                              <span className="text-[13px] text-secondary flex items-center gap-1 mt-0.5">
                                <MapPin size={10} />
                                <span>{obs.location}</span>
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3 align-top">
                            <span className={`inline-block px-2 py-0.5 rounded text-[13px] font-bold ${
                              obs.source === 'Manual'
                                ? 'bg-brand/10 text-brand-ink border border-brand/20'
                                : obs.source === 'GSC'
                                ? 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20'
                                : obs.source === 'GBP'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
                                : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                            }`}>
                              {obs.source}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 align-top text-secondary font-medium">
                            {obs.category || 'General'}
                          </td>

                          <td className="py-3.5 px-3 align-top tabular-nums font-bold text-primary">
                            {obs.metricValue} {obs.unit && <span className="text-xs text-secondary font-normal">{obs.unit}</span>}
                          </td>

                          <td className="py-3.5 px-3 align-top text-[13px] text-secondary">
                            <div>{obs.observationDate}</div>
                            {obs.period && <div className="text-[13px] text-secondary font-sans">{obs.period}</div>}
                          </td>

                          <td className="py-3.5 px-3 align-top text-[13px]">
                            {obs.targetUrl && (
                              <div className="truncate max-w-[150px] tabular-nums text-secondary">
                                {obs.targetUrl}
                              </div>
                            )}
                            {obs.device && (
                              <span className="text-[13px] px-1.5 py-0.2 rounded bg-surface-raised text-secondary border border-line inline-block mt-0.5">
                                {obs.device}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3 align-top text-[13px] text-secondary max-w-[200px]">
                            {obs.notes && <p className="line-clamp-2">{obs.notes}</p>}
                            {obs.evidence && (
                              <span className="text-[13px] text-secondary italic block mt-0.5 truncate">
                                Evidence: {obs.evidence}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-3.5 align-top text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditObservation(obs)}
                                className="p-1.5 rounded-lg text-secondary hover:text-brand-ink hover:bg-brand/10 transition-colors"
                                title="Edit Observation"
                              >
                                <Edit size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteObservation(obs)}
                                className="p-1.5 rounded-lg text-secondary hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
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
