'use client';

import React, { useEffect, useId, useState } from 'react';
import { Loader2, Play } from 'lucide-react';
import toast from 'react-hot-toast';
import { fieldClass, primaryButton } from '@/components/ui/page';
import { askIdlePermission, idlePermission, loadChoices, startTimer, useWorkTimer } from '@/lib/workTimer/client';
import { askPopupPermission, canShareScreen, shareScreen, stopSharing } from '@/lib/workTimer/screen';
import type { TimerChoices } from '@/lib/workTimer/server';
import { NO_PROJECT } from '@/lib/workTimer/time';
import { ScreenshotRules } from './ScreenNotice';

/** Choose a project and a task, then start. Used in the corner and on Timesheets. */
export default function StartTimerForm({ project: preset, wide, onStarted }: { project?: string; wide?: boolean; onStarted?: () => void }) {
  const { busy } = useWorkTimer();
  const id = useId();
  const [choices, setChoices] = useState<TimerChoices | null>(null);
  const [failed, setFailed] = useState(false);
  const [project, setProject] = useState(preset?.trim() || '');
  const [task, setTask] = useState('');
  const [billable, setBillable] = useState(true);
  const [canAskIdle, setCanAskIdle] = useState(false);
  const [askIdle, setAskIdle] = useState(true);

  useEffect(() => {
    void loadChoices().then((c) => (c ? setChoices(c) : setFailed(true)));
    void idlePermission().then((p) => setCanAskIdle(p === 'prompt'));
  }, []);

  const start = async (input: { project: string; projectId?: string; task: string; billable: boolean }) => {
    // Until this is known the timer would start without screenshots by accident.
    if (!choices && !failed) return void toast('One moment, still loading.');
    // The browser only shows its questions right after a press, so ask before anything else.
    const pictures = !!choices?.pictures && canShareScreen();
    if (pictures) {
      const problem = await shareScreen();
      if (problem) return void toast.error(`${problem} The timer has not started.`);
      void askPopupPermission();
    } else if (canAskIdle && askIdle) {
      await askIdlePermission();
    }
    const res = await startTimer({ ...input, pictures });
    if (!res.success) {
      if (pictures) stopSharing();
      return void toast.error(res.error);
    }
    toast.success(`Timer started: ${input.task}`);
    onStarted?.();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return void toast.error('Choose a project first.');
    if (!task.trim()) return void toast.error('Write what you are working on.');
    void start({ project, projectId: choices?.projects.find((p) => p.name === project)?.id, task, billable: billable && project !== NO_PROJECT });
  };

  const active = choices?.projects.filter((p) => p.active) ?? [];
  const others = choices?.projects.filter((p) => !p.active) ?? [];

  return (
    <form onSubmit={submit} className="space-y-3">
      {choices?.pictures && <ScreenshotRules possible={canShareScreen()} />}

      {!!choices?.recent.length && !preset && (
        <div>
          <p className="mb-1.5 text-xs font-semibold text-secondary">Continue</p>
          <div className={wide ? 'flex flex-wrap gap-2' : 'space-y-1.5'}>
            {choices.recent.map((r) => (
              <button
                key={`${r.project}|${r.task}`}
                type="button"
                disabled={busy}
                onClick={() => void start({ ...r, billable: r.project !== NO_PROJECT })}
                className={`flex min-h-11 items-center gap-2.5 rounded-xl border border-line px-3 py-1.5 text-left transition-colors hover:border-brand-ink disabled:opacity-50 ${wide ? 'max-w-full sm:max-w-[320px]' : 'w-full'}`}
              >
                <Play className="h-3.5 w-3.5 shrink-0 fill-current text-brand-ink" />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold leading-snug text-primary">{r.task}</span>
                  <span className="block truncate text-[13px] leading-snug text-secondary">{r.project}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className={wide ? 'grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] md:items-end' : 'space-y-3'}>
        <div>
          <label htmlFor={`${id}-project`} className="mb-1 block text-xs font-semibold text-secondary">Project</label>
          <select id={`${id}-project`} value={project} onChange={(e) => setProject(e.target.value)} className={fieldClass}>
            <option value="" disabled>{choices || failed ? 'Choose a project' : 'Loading projects'}</option>
            {project && !choices && <option value={project}>{project}</option>}
            {active.length > 0 && <optgroup label="Projects">{active.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}</optgroup>}
            <optgroup label="Other work"><option value={NO_PROJECT}>General, no project</option></optgroup>
            {others.length > 0 && <optgroup label="Finished or used before">{others.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}</optgroup>}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-task`} className="mb-1 block text-xs font-semibold text-secondary">Task</label>
          <input
            id={`${id}-task`}
            value={task}
            maxLength={300}
            onChange={(e) => setTask(e.target.value)}
            list={`${id}-tasks`}
            autoComplete="off"
            placeholder="What are you working on?"
            className={fieldClass}
          />
          <datalist id={`${id}-tasks`}>{choices?.tasks.map((t) => <option key={t} value={t} />)}</datalist>
        </div>
        <button type="submit" disabled={busy} className={`${primaryButton} ${wide ? '' : 'w-full'}`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4 fill-current" />} Start timer
        </button>
      </div>

      <div className={`text-xs text-secondary ${wide ? 'flex flex-wrap items-center gap-x-5 gap-y-1' : 'space-y-1'}`}>
        <label className="flex min-h-8 items-center gap-2">
          <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={billable && project !== NO_PROJECT} disabled={project === NO_PROJECT} onChange={(e) => setBillable(e.target.checked)} />
          Billable
        </label>
        {canAskIdle && !(choices?.pictures && canShareScreen()) && (
          <label className="flex min-h-8 items-center gap-2">
            <input type="checkbox" className="h-4 w-4 accent-[var(--brand)]" checked={askIdle} onChange={(e) => setAskIdle(e.target.checked)} />
            Ask me about time away from the computer
          </label>
        )}
        <p>Keep one ERP tab open, any app can be in front. The owner sees your project, task and time.</p>
        {failed && <p className="text-rose-700 dark:text-rose-300">Projects could not be loaded. Reload the page to try again.</p>}
      </div>
    </form>
  );
}
