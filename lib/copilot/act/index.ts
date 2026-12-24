import mongoose from 'mongoose';
import { CopilotAction } from '@/models/Copilot';
import { mayOpen, mayWrite, say, type Ctx } from '../context';
import type { ActionBlock } from '../types';
import { ACTIONS, ActionError, UNDO, type ActionKind } from './kinds';

/**
 * offer -> press -> done -> undo. The AI can only make an offer. The offer is saved here, and what the
 * press sends is its id alone, so nothing that a model, a lead's note or a browser says can change
 * what will happen between the card and the press.
 */

export { ActionError };

const WAITS_MS = 24 * 3_600_000;
const UNDO_MS = 3_600_000;

export const actionsFor = (ctx: Pick<Ctx, 'role'>): ActionKind[] => (mayWrite(ctx) ? ACTIONS.filter((a) => mayOpen(ctx, a.page)) : []);

const kindFor = (ctx: Ctx, kind: string): ActionKind => {
  const found = actionsFor(ctx).find((a) => a.kind === kind);
  if (!found) throw new ActionError(say(ctx, 'Your account cannot do this.', 'আপনার অ্যাকাউন্ট থেকে এটা করা যায় না।'));
  return found;
};

function blockOf(doc: any, now = Date.now()): ActionBlock {
  const made = new Date(doc.createdAt).getTime();
  // Still running after a minute means that the server stopped half-way.
  const stuck = doc.state === 'running' && now - new Date(doc.updatedAt).getTime() > 60_000;
  const state = doc.state === 'waiting' && now - made > WAITS_MS ? 'expired' : stuck ? 'failed' : doc.state === 'running' ? 'waiting' : doc.state;
  return {
    type: 'action',
    id: doc._id.toString(),
    ...doc.card,
    state,
    result: doc.result || undefined,
    href: doc.href || undefined,
    canUndo: state === 'done' && !!doc.undo && now - new Date(doc.updatedAt).getTime() < UNDO_MS,
  };
}

function parse(ctx: Ctx, kind: ActionKind, args: unknown): any {
  const res = kind.input.safeParse(args);
  if (res.success) return res.data;
  const issue = res.error.issues[0];
  throw new ActionError(`${issue?.path.join('.') || 'input'}: ${issue?.message || 'not valid'}`);
}

/** Writes nothing but the offer itself. */
export async function offerAction(ctx: Ctx, kindName: string, args: unknown): Promise<ActionBlock> {
  const kind = kindFor(ctx, kindName);
  const input = parse(ctx, kind, args);
  const { before, ...card } = await kind.offer(ctx, input);
  const doc = await CopilotAction.create({ userId: ctx.userId, kind: kindName, args: input, before: JSON.stringify(before ?? null), card });
  return blockOf(doc);
}

const own = (ctx: Ctx, id: string) => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ActionError(say(ctx, 'This card is no longer there.', 'এই কার্ডটা আর নেই।'));
  return { _id: id, userId: ctx.userId };
};
const get = async (ctx: Ctx, id: string): Promise<any> => {
  const doc = await CopilotAction.findOne(own(ctx, id)).lean();
  if (!doc) throw new ActionError(say(ctx, 'This card is no longer there.', 'এই কার্ডটা আর নেই।'));
  return doc;
};
const change = (ctx: Ctx, id: string, from: string, set: object): Promise<any> =>
  CopilotAction.findOneAndUpdate({ ...own(ctx, id), state: from }, { $set: set }, { returnDocument: 'after' }).lean() as Promise<any>;

/** The press. Runs at most once, and only while everything is still as the card says. */
export async function confirmAction(ctx: Ctx, id: string): Promise<ActionBlock> {
  const doc = await get(ctx, id);
  if (blockOf(doc).state !== 'waiting') return blockOf(doc);
  const kind = kindFor(ctx, doc.kind);

  let offer;
  try {
    offer = await kind.offer(ctx, doc.args);
  } catch (err) {
    if (!(err instanceof ActionError)) throw err;
    return blockOf((await change(ctx, id, 'waiting', { state: 'failed', result: err.message })) || (await get(ctx, id)));
  }
  if (JSON.stringify(offer.before ?? null) !== doc.before) {
    // Someone changed it in the meantime: show what a press would do now, and wait for that press.
    const { before, ...card } = offer;
    card.warning = [say(ctx, 'This changed in the meantime. Please look again.', 'এর মধ্যে এটা বদলে গেছে। আরেকবার দেখে নিন।'), card.warning].filter(Boolean).join(' ');
    return blockOf((await change(ctx, id, 'waiting', { card, before: JSON.stringify(before ?? null) })) || (await get(ctx, id)));
  }

  // Two quick presses, or two open tabs, must not do it twice.
  const mine = await change(ctx, id, 'waiting', { state: 'running' });
  if (!mine) return blockOf(await get(ctx, id));
  try {
    const done = await kind.run(ctx, doc.args);
    return blockOf(await change(ctx, id, 'running', { state: 'done', result: done.text, href: done.href, undo: done.undo }));
  } catch (err) {
    console.error('[copilot] action failed:', doc.kind, (err as Error)?.message);
    const text = err instanceof ActionError ? err.message : say(ctx, 'It could not be saved. Please try again.', 'সেভ করা যায়নি। আবার চেষ্টা করুন।');
    return blockOf(await change(ctx, id, 'running', { state: 'failed', result: text }));
  }
}

export async function cancelAction(ctx: Ctx, id: string): Promise<ActionBlock> {
  return blockOf((await change(ctx, id, 'waiting', { state: 'cancelled' })) || (await get(ctx, id)));
}

export async function undoAction(ctx: Ctx, id: string): Promise<ActionBlock> {
  const doc = await get(ctx, id);
  if (!blockOf(doc).canUndo) return blockOf(doc);
  kindFor(ctx, doc.kind);
  const mine = await change(ctx, id, 'done', { state: 'undone', result: say(ctx, 'Undone', 'আগের মতো করা হয়েছে') });
  if (!mine) return blockOf(await get(ctx, id));
  try {
    await UNDO[doc.undo.kind](ctx, doc.undo.args);
    return blockOf(mine);
  } catch (err) {
    console.error('[copilot] undo failed:', doc.kind, (err as Error)?.message);
    return blockOf(await change(ctx, id, 'undone', { state: 'done', result: err instanceof ActionError ? err.message : say(ctx, 'Could not be undone.', 'ফেরানো যায়নি।'), undo: null }));
  }
}

/** The cards of a saved chat, as they stand now. */
export async function currentCards(ctx: Ctx, ids: string[]): Promise<Map<string, ActionBlock>> {
  const docs: any[] = ids.length ? await CopilotAction.find({ _id: { $in: ids }, userId: ctx.userId }).lean() : [];
  return new Map(docs.map((d) => [d._id.toString(), blockOf(d)]));
}
