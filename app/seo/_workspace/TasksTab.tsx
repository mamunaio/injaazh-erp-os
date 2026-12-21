'use client';

import { CheckSquare, Edit, Globe, LayoutGrid, List, Search, Trash2 } from 'lucide-react';
import CustomSelect from '@/components/ui/CustomSelect';
import { TASK_STATUS_OPTIONS, TASK_WORK_TYPE_FILTER_OPTIONS } from './options';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function TasksTab({ ws }: { ws: SeoWorkspace }) {
  const {
    activeMainTab,
    statusFilter,
    setStatusFilter,
    taskViewMode,
    setTaskViewMode,
    workTypeFilter,
    setWorkTypeFilter,
    searchQuery,
    setSearchQuery,
    tasks,
    filteredTasks,
    handleOpenEditTask,
    handleDeleteTask,
    handleQuickStatusChange,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* TAB 1: TASK EXECUTION MATRIX */}
      {/* ========================================================================= */}
      {activeMainTab === 'tasks' && (
        <div className="space-y-4">

          {/* View Mode Switcher + Search + Filters Bar (Matching Projects Dashboard) */}
          <div className="bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 rounded-2xl p-3.5 shadow-xs flex flex-col lg:flex-row gap-3 justify-between items-center">

            {/* Left: View Mode Switcher (Grid View vs List Table) */}
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-white/5 rounded-xl border border-black/10 dark:border-white/10 w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={() => setTaskViewMode('grid')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-heading font-bold transition-all cursor-pointer ${
                  taskViewMode === 'grid'
                    ? 'bg-[#6324FC] text-white shadow-sm'
                    : 'text-secondary hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <LayoutGrid size={13} />
                <span>Grid View</span>
              </button>
              <button
                type="button"
                onClick={() => setTaskViewMode('table')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-heading font-bold transition-all cursor-pointer ${
                  taskViewMode === 'table'
                    ? 'bg-[#6324FC] text-white shadow-sm'
                    : 'text-secondary hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <List size={13} />
                <span>List Table</span>
              </button>
            </div>

            {/* Search Bar */}
            <div className="relative flex-1 w-full max-w-md">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search tasks by ID, action, platform, why it matters..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-slate-50 dark:bg-white/[0.03] border border-black/10 dark:border-white/10 rounded-xl text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:border-[#6324FC] transition-colors"
              />
            </div>

            {/* Status and Work Type Filters */}
            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
              <CustomSelect
                value={statusFilter}
                onChange={(val) => setStatusFilter(val)}
                options={[
                  { value: 'All', label: 'All Statuses' },
                  ...TASK_STATUS_OPTIONS
                ]}
                labelPrefix="Status"
                size="sm"
                minWidth={140}
              />

              <CustomSelect
                value={workTypeFilter}
                onChange={(val) => setWorkTypeFilter(val)}
                options={TASK_WORK_TYPE_FILTER_OPTIONS}
                labelPrefix="Work Type"
                size="sm"
                minWidth={160}
              />
            </div>

          </div>

          {/* Showing Count */}
          <div className="flex items-center justify-between text-xs font-mono text-secondary px-1">
            <span>Showing <strong className="text-slate-900 dark:text-white font-bold">{filteredTasks.length}</strong> of {tasks.length} total tasks</span>
          </div>

          {/* VIEW MODE 1: GRID CARDS (Dashboard Matching) */}
          {taskViewMode === 'grid' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-5">
              {filteredTasks.length === 0 ? (
                <div className="col-span-full py-16 text-center bg-white dark:bg-[#0a0a0d] rounded-2xl border border-black/10 dark:border-white/10">
                  <CheckSquare size={32} className="mx-auto text-slate-400 mb-2 opacity-60" />
                  <p className="text-sm font-heading font-bold text-slate-700 dark:text-slate-300">
                    No tasks match your current filter
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    Try clearing search or changing your filter dropdowns.
                  </p>
                </div>
              ) : (
                filteredTasks.map((t: any) => {
                  const statusColor = t.status === 'Verified' ? '#10B981' : t.status === 'In Progress' ? '#00E5FF' : t.status === 'Needs Approval' ? '#F59E0B' : '#94A3B8';
                  const priorityBg = t.priority === 'High' ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20' : t.priority === 'Medium' ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';

                  return (
                    <div
                      key={t.taskId || t._id}
                      onClick={() => handleOpenEditTask(t)}
                      className="group glass-card rounded-2xl p-5 flex flex-col justify-between cursor-pointer relative overflow-hidden transition-all duration-300 hover:-translate-y-1 bg-white dark:bg-[#0a0a0d] border border-black/10 dark:border-white/10 hover:border-black/20 dark:hover:border-white/25 shadow-sm dark:shadow-md select-none min-h-[240px]"
                    >
                      {/* Radial Hover Spotlight */}
                      <div
                        className="absolute -top-10 -right-10 w-32 h-32 blur-[30px] rounded-full opacity-20 dark:opacity-30 group-hover:opacity-90 group-hover:scale-150 transition-all duration-500 pointer-events-none"
                        style={{ backgroundColor: statusColor }}
                      />

                      {/* Top Accent Neon Line - Expands on hover */}
                      <div
                        className="absolute top-0 left-1/2 -translate-x-1/2 w-10 group-hover:w-full h-[2.5px] transition-all duration-500 opacity-80 group-hover:opacity-100"
                        style={{
                          backgroundImage: `linear-gradient(to right, transparent, ${statusColor}, transparent)`,
                          boxShadow: `0 0 10px ${statusColor}`,
                        }}
                      />

                      {/* Subtle Card Glass Sheen Overlay */}
                      <div className="absolute inset-0 bg-gradient-to-b from-black/[0.02] dark:from-white/[0.04] via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

                      {/* Card Header: Task ID, Status & Priority Badges */}
                      <div className="relative z-10 flex justify-between items-start gap-2">
                        <span className="font-mono font-bold text-xs px-2.5 py-0.5 rounded-lg bg-[#6324FC]/10 text-[#6324FC] dark:text-[#00E5FF] border border-[#6324FC]/25 shadow-xs">
                          {t.taskId}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className="px-2 py-0.5 rounded-md text-[9px] font-mono font-bold uppercase tracking-wider border flex items-center gap-1"
                            style={{
                              backgroundColor: `${statusColor}15`,
                              borderColor: `${statusColor}35`,
                              color: statusColor,
                            }}
                          >
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: statusColor }} />
                            {t.status}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[9px] font-mono font-bold uppercase tracking-wider border ${priorityBg}`}>
                            {t.priority}
                          </span>
                        </div>
                      </div>

                      {/* Title & Platform Tags */}
                      <div className="relative z-10 my-3 space-y-2">
                        <h4 className="text-xs font-heading font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2 group-hover:text-[#6324FC] dark:group-hover:text-[#00E5FF] transition-colors">
                          {t.task}
                        </h4>

                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 border border-black/5 dark:border-white/5 font-mono text-secondary">
                            <Globe size={10} className="text-[#6324FC]" /> {t.pageOrPlatform}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-purple-500/10 text-[#6324FC] dark:text-[#00E5FF] border border-[#6324FC]/20 font-semibold text-[9px]">
                            {t.workType}
                          </span>
                        </div>

                        {/* Findings / Proposed Action */}
                        {t.doneProposedAction ? (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                            <span className="font-semibold text-slate-900 dark:text-white">Action: </span>
                            {t.doneProposedAction}
                          </p>
                        ) : t.beforeFinding ? (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">Before: </span>
                            {t.beforeFinding}
                          </p>
                        ) : null}
                      </div>

                      {/* Card Footer: Status Select + Owner & Actions */}
                      <div className="relative z-10 flex items-center justify-between pt-3 border-t border-black/5 dark:border-white/5 mt-auto">
                        <div onClick={(e) => e.stopPropagation()}>
                          <CustomSelect
                            value={t.status}
                            onChange={(newVal) => handleQuickStatusChange(t, newVal)}
                            options={TASK_STATUS_OPTIONS}
                            size="sm"
                            minWidth={130}
                          />
                        </div>

                        <div className="flex items-center gap-1.5">
                          <div
                            className="w-6 h-6 rounded-full bg-purple-500/15 dark:bg-[#6324FC]/20 text-[#6324FC] dark:text-[#00E5FF] border border-black/10 dark:border-white/10 flex items-center justify-center text-[7px] font-bold shadow-xs"
                            title={`Owner: ${t.owner || 'Mamun'}`}
                          >
                            {(t.owner || 'M').substring(0, 2).toUpperCase()}
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenEditTask(t);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-[#6324FC] hover:bg-[#6324FC]/10 transition-colors"
                            title="Edit Task"
                          >
                            <Edit size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteTask(t.taskId || t._id);
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
                            title="Delete Task"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* VIEW MODE 2: LIST TABLE (Comprehensive 10-Column Matrix) */}
          {taskViewMode === 'table' && (
            <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#0a0a0d] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/90 dark:bg-white/[0.02] border-b border-black/10 dark:border-white/10 text-[9px] font-heading font-extrabold uppercase tracking-wider text-slate-400">
                      <th className="py-3.5 px-3.5 w-[75px]">ID</th>
                      <th className="py-3.5 px-2.5 w-[75px]">Priority</th>
                      <th className="py-3.5 px-3 w-[140px]">Status</th>
                      <th className="py-3.5 px-3 w-[110px]">Work Type</th>
                      <th className="py-3.5 px-3.5 w-[125px]">Page / Target</th>
                      <th className="py-3.5 px-3.5 w-[230px]">Task &amp; Findings</th>
                      <th className="py-3.5 px-4 w-[250px]">Action Taken</th>
                      <th className="py-3.5 px-4 w-[220px]">Why It Matters</th>
                      <th className="py-3.5 px-3 w-[85px]">Owner</th>
                      <th className="py-3.5 px-3.5 text-right w-[80px]">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-black/5 dark:divide-white/5">
                    {filteredTasks.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-14 text-center text-slate-400 italic">
                          No tasks match your current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredTasks.map((t: any) => {
                        return (
                          <tr key={t.taskId || t._id} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.02] transition-colors">

                            {/* ID */}
                            <td className="py-3.5 px-3.5 align-top font-mono font-bold text-[#6324FC] dark:text-[#00E5FF]">
                              {t.taskId}
                            </td>

                            {/* Priority */}
                            <td className="py-3.5 px-2.5 align-top">
                              <span className={`inline-block px-2 py-0.5 rounded text-[9px] font-mono font-bold ${
                                t.priority === 'High'
                                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                                  : t.priority === 'Medium'
                                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                              }`}>
                                {t.priority}
                              </span>
                            </td>

                            {/* Status (Interactive Custom Dropdown) */}
                            <td className="py-3.5 px-3 align-top">
                              <CustomSelect
                                value={t.status}
                                onChange={(newVal) => handleQuickStatusChange(t, newVal)}
                                options={TASK_STATUS_OPTIONS}
                                size="sm"
                                minWidth={140}
                              />
                            </td>

                            {/* Work Type */}
                            <td className="py-3.5 px-3 align-top">
                              <span className="font-semibold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded text-[11px]">
                                {t.workType}
                              </span>
                            </td>

                            {/* Page / Platform */}
                            <td className="py-3.5 px-3.5 align-top font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {t.pageOrPlatform}
                            </td>

                            {/* Task & Findings */}
                            <td className="py-3.5 px-3.5 align-top">
                              <div className="font-bold text-slate-900 dark:text-white leading-snug">
                                {t.task}
                              </div>
                              {t.beforeFinding && (
                                <div className="text-[10.5px] text-slate-400 mt-1 leading-relaxed">
                                  <span className="font-semibold text-slate-500">Before: </span>
                                  {t.beforeFinding}
                                </div>
                              )}
                            </td>

                            {/* Done / Proposed Action */}
                            <td className="py-3.5 px-4 align-top">
                              <div className="text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                                {t.doneProposedAction}
                              </div>
                              {t.evidence && (
                                <div className="text-[9.5px] font-mono text-[#6324FC] dark:text-[#00E5FF] mt-1.5 truncate">
                                  Source: {t.evidence}
                                </div>
                              )}
                            </td>

                            {/* Why It Matters */}
                            <td className="py-3.5 px-4 align-top text-slate-600 dark:text-slate-400 italic leading-relaxed text-[11px]">
                              {t.whyItMatters}
                            </td>

                            {/* Owner */}
                            <td className="py-3.5 px-3 align-top font-mono text-[10px] text-slate-500">
                              {t.owner}
                            </td>

                            {/* Actions */}
                            <td className="py-3.5 px-3.5 align-top text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditTask(t)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#6324FC] hover:bg-[#6324FC]/10 transition-colors"
                                  title="Edit task details"
                                >
                                  <Edit size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTask(t.taskId || t._id)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
                                  title="Delete task"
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
          )}

        </div>
      )}
    </>
  );
}
