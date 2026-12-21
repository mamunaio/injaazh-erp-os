'use client';

import { Check, Loader2, Lock, X } from 'lucide-react';
import CustomSelect from '@/components/ui/CustomSelect';
import { TASK_APPROVAL_SCOPE_OPTIONS, TASK_PRIORITY_OPTIONS, TASK_STATUS_OPTIONS, TASK_WORK_TYPE_OPTIONS } from './options';
import type { SeoWorkspace } from './useSeoWorkspace';

export default function TaskModal({ ws }: { ws: SeoWorkspace }) {
  const {
    isTaskModalOpen,
    setIsTaskModalOpen,
    editingTask,
    isSubmittingTask,
    taskForm,
    setTaskForm,
    handleSaveTask,
  } = ws;

  return (
    <>
      {/* ========================================================================= */}
      {/* MODAL: ADD / EDIT SEO TASK (Preserves Task ID on Edit, Custom Dropdowns) */}
      {/* ========================================================================= */}
      {isTaskModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0E0F17] rounded-3xl border border-black/10 dark:border-white/10 shadow-2xl max-w-2xl w-full overflow-hidden text-slate-900 dark:text-white animate-in fade-in zoom-in-95 duration-150">

            {/* Modal Header */}
            <div className="p-6 border-b border-black/5 dark:border-white/10 flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 rounded-full bg-[#6324FC]" />
                  <span className="text-[10px] font-mono font-bold text-[#6324FC] dark:text-[#00E5FF] uppercase tracking-wider">
                    {editingTask ? `EDIT TASK — ${taskForm.taskId}` : 'NEW WORK ITEM'}
                  </span>
                </div>
                <h3 className="text-lg font-heading font-extrabold text-slate-900 dark:text-white">
                  {editingTask ? 'Edit SEO Task Execution Item' : 'Add New SEO Work Item'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTaskModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveTask} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto custom-scrollbar">

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Task ID (Read-only on edit) */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1 flex items-center gap-1">
                    <span>Task ID *</span>
                    {editingTask && <Lock size={11} className="text-slate-400" />}
                  </label>
                  <input
                    type="text"
                    required
                    readOnly={Boolean(editingTask)}
                    value={taskForm.taskId}
                    onChange={(e) => !editingTask && setTaskForm({ ...taskForm, taskId: e.target.value })}
                    className={`w-full px-3 py-2.5 rounded-xl border text-xs font-mono font-bold ${
                      editingTask
                        ? 'bg-slate-100 dark:bg-white/[0.04] border-slate-200 dark:border-white/5 text-slate-500 cursor-not-allowed'
                        : 'bg-slate-50 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-900 dark:text-white'
                    }`}
                  />
                  {editingTask && (
                    <span className="text-[9.5px] text-slate-400 mt-1 block">
                      Canonical identifier is locked
                    </span>
                  )}
                </div>

                {/* Priority Custom Dropdown */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Priority Level
                  </label>
                  <CustomSelect
                    value={taskForm.priority}
                    onChange={(val) => setTaskForm({ ...taskForm, priority: val as any })}
                    options={TASK_PRIORITY_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>

                {/* Status Custom Dropdown */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Execution Status
                  </label>
                  <CustomSelect
                    value={taskForm.status}
                    onChange={(val) => setTaskForm({ ...taskForm, status: val as any })}
                    options={TASK_STATUS_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Work Type (Canonical 8 from Excel) */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Work Type (Taxonomy)
                  </label>
                  <CustomSelect
                    value={taskForm.workType}
                    onChange={(val) => setTaskForm({ ...taskForm, workType: val as any })}
                    options={TASK_WORK_TYPE_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                </div>

                {/* Page / Platform */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Page / Platform Target *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Homepage, /pricing, GSC, GBP"
                    value={taskForm.pageOrPlatform}
                    onChange={(e) => setTaskForm({ ...taskForm, pageOrPlatform: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Task Title &amp; Core Focus *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Remove extra title in Code Block"
                  value={taskForm.task}
                  onChange={(e) => setTaskForm({ ...taskForm, task: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-bold focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Before / Audit Finding
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Public HTML contains duplicate title tags causing search engine snippet confusion..."
                  value={taskForm.beforeFinding}
                  onChange={(e) => setTaskForm({ ...taskForm, beforeFinding: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Done / Proposed Implementation Action
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Removed conflicting <title> tag from custom embedded code block on /pricing page..."
                  value={taskForm.doneProposedAction}
                  onChange={(e) => setTaskForm({ ...taskForm, doneProposedAction: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Why It Matters (Commercial &amp; Technical SEO Impact)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Keeps single canonical title to prevent conflicting snippet output and indexation drops..."
                  value={taskForm.whyItMatters}
                  onChange={(e) => setTaskForm({ ...taskForm, whyItMatters: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Next Step / Acceptance Criteria
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Acceptance criteria, next milestone, or follow-up action before implementation..."
                  value={taskForm.nextStep}
                  onChange={(e) => setTaskForm({ ...taskForm, nextStep: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Task Owner / Lead
                  </label>
                  <input
                    type="text"
                    value={taskForm.owner}
                    onChange={(e) => setTaskForm({ ...taskForm, owner: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs focus:outline-hidden focus:border-[#6324FC]"
                  />
                </div>

                {/* Client Approval / Scope Custom Dropdown */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                    Client Approval / Scope
                  </label>
                  <CustomSelect
                    value={taskForm.approvalScope}
                    onChange={(val) => setTaskForm({ ...taskForm, approvalScope: val })}
                    options={TASK_APPROVAL_SCOPE_OPTIONS}
                    className="w-full"
                    triggerClassName="w-full"
                  />
                  <span className="text-[9.5px] text-slate-400 mt-1 block">
                    Controls whether client authorization is required before live release
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Evidence / Source Verification
                </label>
                <input
                  type="text"
                  placeholder="e.g. URL link, screenshot citation, live HTML audit on Oct 28"
                  value={taskForm.evidence}
                  onChange={(e) => setTaskForm({ ...taskForm, evidence: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-mono focus:outline-hidden focus:border-[#6324FC]"
                />
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-black/5 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-500 hover:text-black dark:hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingTask}
                  className="px-5 py-2.5 rounded-xl bg-[#6324FC] hover:bg-[#521bd6] text-white text-xs font-bold shadow-md shadow-[#6324FC]/25 flex items-center gap-1.5 transition-all disabled:opacity-50"
                >
                  {isSubmittingTask ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>{editingTask ? 'Save Task Changes' : 'Create Task Item'}</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}
    </>
  );
}
