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
          <div className="bg-surface border border-line rounded-2xl p-3.5 shadow-xs flex flex-col lg:flex-row gap-3 justify-between items-center">

            {/* Left: View Mode Switcher (Grid View vs List Table) */}
            <div className="flex items-center gap-1 p-1 bg-surface-raised rounded-xl border border-line w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={() => setTaskViewMode('grid')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-heading font-bold transition-all cursor-pointer ${
                  taskViewMode === 'grid'
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-secondary hover:text-primary'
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
                    ? 'bg-brand text-white shadow-sm'
                    : 'text-secondary hover:text-primary'
                }`}
              >
                <List size={13} />
                <span>List Table</span>
              </button>
            </div>

            {/* Search Bar */}
            <div className="relative flex-1 w-full max-w-md">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary" />
              <input
                type="text"
                placeholder="Search tasks by ID, action, platform, why it matters..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-surface-raised border border-line rounded-xl text-xs text-primary placeholder:text-slate-400 focus:outline-hidden focus:border-brand transition-colors"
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
          <div className="flex items-center justify-between text-xs tabular-nums text-secondary px-1">
            <span>Showing <strong className="text-primary font-bold">{filteredTasks.length}</strong> of {tasks.length} total tasks</span>
          </div>

          {/* VIEW MODE 1: GRID CARDS (Dashboard Matching) */}
          {taskViewMode === 'grid' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-5">
              {filteredTasks.length === 0 ? (
                <div className="col-span-full py-16 text-center bg-surface rounded-2xl border border-line">
                  <CheckSquare size={32} className="mx-auto text-secondary mb-2 opacity-60" />
                  <p className="text-sm font-heading font-bold text-primary">
                    No tasks match your current filter
                  </p>
                  <p className="text-xs text-secondary mt-1">
                    Try clearing search or changing your filter dropdowns.
                  </p>
                </div>
              ) : (
                filteredTasks.map((t: any) => {
                  const statusColor = t.status === 'Verified' ? '#1A9A6C' : t.status === 'In Progress' ? '#3B7DD8' : t.status === 'Needs Approval' ? '#BF7A10' : '#74858A';
                  const priorityBg = t.priority === 'High' ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20' : t.priority === 'Medium' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20' : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20';

                  return (
                    <div
                      key={t.taskId || t._id}
                      onClick={() => handleOpenEditTask(t)}
                      className="group glass-card rounded-2xl p-5 flex flex-col justify-between cursor-pointer relative overflow-hidden transition-all duration-300 bg-surface border border-line hover:border-black/20 dark:hover:border-white/25 shadow-sm dark:shadow-md select-none min-h-[240px]"
                    >



                      {/* Card Header: Task ID, Status & Priority Badges */}
                      <div className="relative z-10 flex justify-between items-start gap-2">
                        <span className="tabular-nums font-bold text-xs px-2.5 py-0.5 rounded-lg bg-brand/10 text-brand-ink border border-brand/25 shadow-xs">
                          {t.taskId}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className="px-2 py-0.5 rounded-md text-[13px] font-bold border flex items-center gap-1"
                            style={{
                              backgroundColor: `${statusColor}15`,
                              borderColor: `${statusColor}35`,
                              color: `color-mix(in srgb, ${statusColor} 65%, var(--text-primary))`,
                            }}
                          >
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: statusColor }} />
                            {t.status}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[13px] font-bold border ${priorityBg}`}>
                            {t.priority}
                          </span>
                        </div>
                      </div>

                      {/* Title & Platform Tags */}
                      <div className="relative z-10 my-3 space-y-2">
                        <h4 className="text-xs font-heading font-extrabold text-primary leading-snug line-clamp-2 group-hover:text-brand-ink transition-colors">
                          {t.task}
                        </h4>

                        <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface-raised border border-line tabular-nums text-secondary">
                            <Globe size={10} className="text-brand-ink" /> {t.pageOrPlatform}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-purple-500/10 text-brand-ink border border-brand/20 font-semibold text-[13px]">
                            {t.workType}
                          </span>
                        </div>

                        {/* Findings / Proposed Action */}
                        {t.doneProposedAction ? (
                          <p className="text-[13px] text-secondary line-clamp-2 leading-relaxed">
                            <span className="font-semibold text-primary">Action: </span>
                            {t.doneProposedAction}
                          </p>
                        ) : t.beforeFinding ? (
                          <p className="text-[13px] text-secondary line-clamp-2 leading-relaxed">
                            <span className="font-semibold text-primary">Before: </span>
                            {t.beforeFinding}
                          </p>
                        ) : null}
                      </div>

                      {/* Card Footer: Status Select + Owner & Actions */}
                      <div className="relative z-10 flex items-center justify-between pt-3 border-t border-line mt-auto">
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
                            className="w-6 h-6 rounded-full bg-purple-500/15 dark:bg-brand/20 text-brand-ink border border-line flex items-center justify-center text-[12px] font-bold shadow-xs"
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
                            className="p-1.5 rounded-lg text-secondary hover:text-brand-ink hover:bg-brand/10 transition-colors"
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
                            className="p-1.5 rounded-lg text-secondary hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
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
            <div className="rounded-2xl border border-line bg-surface shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-surface-raised border-b border-line text-[13px] font-heading font-extrabold text-secondary">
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
                        <td colSpan={10} className="py-14 text-center text-secondary italic">
                          No tasks match your current filter.
                        </td>
                      </tr>
                    ) : (
                      filteredTasks.map((t: any) => {
                        return (
                          <tr key={t.taskId || t._id} className="hover:bg-surface-raised transition-colors">

                            {/* ID */}
                            <td className="py-3.5 px-3.5 align-top tabular-nums font-bold text-brand-ink">
                              {t.taskId}
                            </td>

                            {/* Priority */}
                            <td className="py-3.5 px-2.5 align-top">
                              <span className={`inline-block px-2 py-0.5 rounded text-[13px] font-bold ${
                                t.priority === 'High'
                                  ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20'
                                  : t.priority === 'Medium'
                                  ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20'
                                  : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20'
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
                              <span className="font-semibold text-primary bg-surface-raised px-2 py-0.5 rounded text-[13px]">
                                {t.workType}
                              </span>
                            </td>

                            {/* Page / Platform */}
                            <td className="py-3.5 px-3.5 align-top text-[13px] text-secondary">
                              {t.pageOrPlatform}
                            </td>

                            {/* Task & Findings */}
                            <td className="py-3.5 px-3.5 align-top">
                              <div className="font-bold text-primary leading-snug">
                                {t.task}
                              </div>
                              {t.beforeFinding && (
                                <div className="text-[13px] text-secondary mt-1 leading-relaxed">
                                  <span className="font-semibold text-secondary">Before: </span>
                                  {t.beforeFinding}
                                </div>
                              )}
                            </td>

                            {/* Done / Proposed Action */}
                            <td className="py-3.5 px-4 align-top">
                              <div className="text-primary leading-relaxed font-medium">
                                {t.doneProposedAction}
                              </div>
                              {t.evidence && (
                                <div className="text-[13px] text-brand-ink mt-1.5 truncate">
                                  Source: {t.evidence}
                                </div>
                              )}
                            </td>

                            {/* Why It Matters */}
                            <td className="py-3.5 px-4 align-top text-secondary italic leading-relaxed text-[13px]">
                              {t.whyItMatters}
                            </td>

                            {/* Owner */}
                            <td className="py-3.5 px-3 align-top text-[13px] text-secondary">
                              {t.owner}
                            </td>

                            {/* Actions */}
                            <td className="py-3.5 px-3.5 align-top text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditTask(t)}
                                  className="p-1.5 rounded-lg text-secondary hover:text-brand-ink hover:bg-brand/10 transition-colors"
                                  title="Edit task details"
                                >
                                  <Edit size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTask(t.taskId || t._id)}
                                  className="p-1.5 rounded-lg text-secondary hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 transition-colors"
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
