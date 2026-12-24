import crypto from 'crypto';
import mongoose from 'mongoose';
import type { Turn } from '@/lib/ai/chat';
import { CopilotChat } from '@/models/Copilot';
import { getLeadGenFullState } from '@/lib/leadGenStore';
import DailyTask from '@/models/DailyTask';
import { currentCards } from './act';
import { mayOpen, type Ctx } from './context';
import { leadsBlock } from './read/leads';
import { failedTry, type ActionBlock, type Block, type ChatMessage } from './types';

/** Saved conversations. Every query carries the person's own id and their role of now. */

/** Kept per chat, and sent along to the AI with a new question. */
const KEEP = 60;
const REMEMBER = 10;

/** refs stays on the server: ids that only the AI needs. */
export type SavedMessage = ChatMessage & { refs?: string };

const mine = (ctx: Ctx, id?: string) => ({ userId: new mongoose.Types.ObjectId(ctx.userId), role: ctx.role, ...(id ? { _id: id } : {}) });
const valid = (id: unknown): id is string => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id);

export const newId = () => crypto.randomBytes(6).toString('hex');

export async function listChats(ctx: Ctx) {
  const rows: any[] = await CopilotChat.find(mine(ctx)).sort({ updatedAt: -1 }).limit(30).select('title updatedAt').lean();
  return rows.map((c) => ({ id: c._id.toString(), title: c.title, at: new Date(c.updatedAt).getTime() }));
}

async function messagesOf(ctx: Ctx, id: unknown): Promise<SavedMessage[] | null> {
  if (!valid(id)) return null;
  const chat: any = await CopilotChat.findOne(mine(ctx, id)).lean();
  if (!chat) return null;
  const messages: SavedMessage[] = chat.messages || [];
  // A card may have been pressed since it was saved.
  const ids = messages.flatMap((m) => (m.blocks || []).filter((b): b is ActionBlock => b.type === 'action').map((b) => b.id));
  const cards = await currentCards(ctx, ids);
  return messages.map((m) => ({ ...m, blocks: m.blocks?.map((b) => (b.type === 'action' ? cards.get(b.id) || { ...b, state: 'expired' as const } : b)) }));
}

/** Leads and tasks on older cards get the status that they have now. Their buttons would offer the wrong step otherwise. */
async function freshen(ctx: Ctx, messages: SavedMessage[]): Promise<SavedMessage[]> {
  const blocks = messages.flatMap((m) => m.blocks || []);
  const taskIds = blocks.flatMap((b) => (b.type === 'tasks' && b.canTick ? b.items.map((i) => i.id) : [])).filter(valid);
  const [tasks, state] = await Promise.all([
    taskIds.length ? DailyTask.find({ _id: { $in: taskIds }, userId: new mongoose.Types.ObjectId(ctx.userId) }).select('completed').lean() : [],
    blocks.some((b) => b.type === 'leads') && mayOpen(ctx, '/lead-gen/dashboard') ? getLeadGenFullState() : null,
  ]);
  const done = new Map((tasks as any[]).map((t) => [t._id.toString(), !!t.completed]));
  const leads = new Map((state?.prospects || []).map((p) => [p.id, p]));
  const now = (b: Block): Block => {
    if (b.type === 'tasks' && b.canTick) return { ...b, items: b.items.map((i) => ({ ...i, done: done.get(i.id) ?? i.done })) };
    if (b.type !== 'leads') return b;
    return { ...b, items: b.items.map((i) => (leads.has(i.id) ? leadsBlock(ctx, '', [leads.get(i.id)!]).items[0] : { ...i, next: undefined })) };
  };
  return messages.map((m) => ({ ...m, blocks: m.blocks?.map(now) }));
}

export async function openChat(ctx: Ctx, id: unknown): Promise<ChatMessage[] | null> {
  const messages = await messagesOf(ctx, id);
  return messages && (await freshen(ctx, messages)).map(({ refs: _refs, ...m }) => m);
}

/** What the AI gets to know of the conversation: the words, what was shown, and which offers were pressed. */
export async function historyFor(ctx: Ctx, id: unknown): Promise<Turn[]> {
  const messages = ((await messagesOf(ctx, id)) || []).slice(-REMEMBER);
  while (messages.length && messages[0].from !== 'user') messages.shift();
  const turns: Turn[] = [];
  for (const m of messages) {
    if (m.from === 'user') {
      // Two in a row happen when an answer was stopped. Providers want them to take turns.
      if (turns[turns.length - 1]?.role === 'user') turns.push({ role: 'assistant', text: '…' });
      turns.push({ role: 'user', text: m.text.slice(0, 4000) });
      continue;
    }
    const extra = [
      m.looked?.length && !m.text ? 'The person saw cards with the answer from the ERP.' : '',
      m.refs ? `Shown on cards, in this order: ${m.refs}` : '',
      ...(m.blocks || []).filter((b): b is ActionBlock => b.type === 'action').map((b) => `Offered "${b.title}": ${b.state === 'waiting' ? 'not pressed yet' : b.state}`),
    ].filter(Boolean);
    const text = [m.text.slice(0, 4000), extra.length ? `(${extra.join('. ')})` : ''].filter(Boolean).join('\n') || '…';
    if (turns[turns.length - 1]?.role === 'assistant') (turns[turns.length - 1] as { text: string }).text += `\n${text}`;
    else turns.push({ role: 'assistant', text });
  }
  if (turns[turns.length - 1]?.role === 'user') turns.push({ role: 'assistant', text: '…' });
  return turns;
}

/** Adds to a chat, or begins one. Gives its id. */
export async function saveMessages(ctx: Ctx, id: unknown, messages: SavedMessage[]): Promise<string> {
  if (valid(id)) {
    const res = await CopilotChat.updateOne(mine(ctx, id), { $push: { messages: { $each: messages, $slice: -KEEP } } });
    if (res.matchedCount) return id;
  }
  const first = messages.find((m) => m.from === 'user')?.text || messages[0]?.text || '';
  const chat = await CopilotChat.create({ userId: ctx.userId, role: ctx.role, title: first.replace(/\s+/g, ' ').slice(0, 80), messages });
  return chat._id.toString();
}

/** Before a question is tried again. */
export async function dropFailedTry(ctx: Ctx, id: unknown): Promise<void> {
  if (!valid(id)) return;
  const chat: any = await CopilotChat.findOne(mine(ctx, id)).select('messages').lean();
  const ids = failedTry(chat?.messages || []).map((m) => m.id);
  if (ids.length) await CopilotChat.updateOne(mine(ctx, id), { $pull: { messages: { id: { $in: ids } } } });
}

export async function deleteChat(ctx: Ctx, id: unknown): Promise<boolean> {
  return valid(id) && (await CopilotChat.deleteOne(mine(ctx, id))).deletedCount > 0;
}
