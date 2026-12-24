import { z } from 'zod';
import { getTimer, timerChoices } from '@/lib/workTimer/server';
import { NO_PROJECT, isPaused } from '@/lib/workTimer/time';
import { mayOpen, mayWrite, say, type Ctx } from '../context';
import type { TimerBlock } from '../types';
import { ActionError } from './kinds';

export const timerInput = z.object({
  op: z.enum(['start', 'pause', 'resume', 'stop']),
  project: z.string().max(200).optional().describe('Name of a project. Leave out for work without a project.'),
  task: z.string().trim().max(300).optional().describe('What they are going to work on. Needed for start.'),
});

export const canUseTimer = (ctx: Ctx) => mayWrite(ctx) && mayOpen(ctx, '/timesheets');

/**
 * A card with the timer's own button. The timer runs through its own route from the browser, because
 * starting and stopping can take a screenshot, for which the browser wants a press.
 */
export async function offerTimer(ctx: Ctx, input: unknown): Promise<TimerBlock> {
  const res = timerInput.safeParse(input);
  if (!res.success) throw new ActionError(res.error.issues[0]?.message || 'Not valid');
  const { op, project, task } = res.data;
  const timer = await getTimer(ctx.userId);
  if (op !== 'start') {
    if (!timer) throw new ActionError(say(ctx, 'No timer is running.', 'কোনো টাইমার চলছে না।'));
    if (op === 'pause' && isPaused(timer)) throw new ActionError(say(ctx, 'The timer is paused already.', 'টাইমার আগেই থামানো আছে।'));
    if (op === 'resume' && !isPaused(timer)) throw new ActionError(say(ctx, 'The timer is running already.', 'টাইমার চলছেই।'));
    return { type: 'timer', op, project: timer.project, task: timer.task };
  }
  if (timer) throw new ActionError(say(ctx, `A timer is running already: ${timer.task}. Stop it first.`, `একটা টাইমার চলছে: ${timer.task}। আগে সেটা বন্ধ করুন।`));
  if (!task) throw new ActionError('Ask the person what they are going to work on, then call this again.');
  if (!project || project.toLowerCase() === NO_PROJECT.toLowerCase()) return { type: 'timer', op, project: NO_PROJECT, task, billable: false };
  const { projects } = await timerChoices(ctx.userId);
  const wanted = project.trim().toLowerCase();
  const hits = projects.filter((p) => p.name.toLowerCase() === wanted);
  const found = hits.length ? hits : projects.filter((p) => p.name.toLowerCase().includes(wanted));
  if (found.length !== 1) {
    throw new ActionError(found.length ? `Several projects fit: ${found.slice(0, 6).map((p) => p.name).join('; ')}. Ask which one.` : `No project has this name. Active ones: ${projects.filter((p) => p.active).slice(0, 15).map((p) => p.name).join('; ') || 'none'}.`);
  }
  return { type: 'timer', op, project: found[0].name, projectId: found[0].id, task, billable: true };
}
