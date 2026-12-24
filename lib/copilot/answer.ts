import { z } from 'zod';
import { AiError, chatStep, type FailureKind, type ToolCall, type ToolSpec, type Turn } from '@/lib/ai/chat';
import { countUse, keyFailed, keyStatus, takeKey } from '@/lib/ai/keys';
import { PROVIDER_NAMES, type AiProvider } from '@/lib/ai/models';
import { actionsFor, offerAction } from './act';
import { ActionError } from './act/kinds';
import { canUseTimer, offerTimer, timerInput } from './act/timer';
import { say, type Ctx } from './context';
import { systemPrompt } from './prompt';
import { guess, readToolsFor, readyQuestions } from './read';
import type { Block, CopilotEvent, CopilotStatus } from './types';

/** Good at calling tools first. With several keys of one kind, any of them is taken. */
export const PREFERRED: AiProvider[] = ['gemini', 'openai', 'anthropic', 'deepseek', 'groq', 'openrouter'];

/** Look-ups in a row for one question. The last round has to be the answer. */
const MAX_ROUNDS = 5;
const MAX_KEYS = 4;
/** A key that was refused, or has no room for now, is left alone for a while when there are others. */
const REST_MS: Partial<Record<FailureKind, number>> = { key: 3_600_000, limit: 60_000 };
const resting = new Map<string, number>();
const MAX_BLOCKS = 8;
/** Characters of one look-up that go to the AI. */
const MAX_RESULT = 12_000;

export interface Answer {
  text: string;
  blocks: Block[];
  looked: string[];
  suggestions: string[];
  problem?: string;
  /** Ids of what was shown, so that "the second one" can be understood in the next question. */
  refs: string;
}

export async function statusFor(ctx: Ctx): Promise<CopilotStatus> {
  const s = await keyStatus(PREFERRED);
  const manager = ctx.role === 'owner' || ctx.role === 'admin';
  if (s.state === 'ready') return { state: 'ready', label: PROVIDER_NAMES[s.provider!] || 'AI', ...(manager && s.left !== undefined ? { left: s.left } : {}) };
  return { state: 'cards', label: s.state === 'none' ? say(ctx, 'No AI key', 'AI key নেই') : say(ctx, "Today's AI answers are used up", 'আজকের AI উত্তর শেষ') };
}

const schemaOf = (input: z.ZodType) => {
  const { $schema: _drop, ...schema } = z.toJSONSchema(input, { io: 'input' }) as any;
  return schema;
};

/** "[[next: " or as much of it as has arrived */
const MARKER_BEGINS = /^\[\[\s*(n|ne|nex|next\s*(:[^\]]*\]?\]?\s*)?)?$/i;

/** Cuts "[[next: a | b]]" off the end while the text streams, so it never flashes by. */
export class TextFilter {
  private held = '';
  text = '';
  constructor(private readonly out: (piece: string) => void) {}
  push(piece: string) {
    this.held += piece;
    const at = this.held.lastIndexOf('[[');
    if (at >= 0 && MARKER_BEGINS.test(this.held.slice(at))) return this.release(at);
    // A single "[" at the very end may be the first half.
    this.release(this.held.length - (this.held.endsWith('[') ? 1 : 0));
  }
  private release(n: number) {
    if (n <= 0) return;
    const piece = this.held.slice(0, n);
    this.held = this.held.slice(n);
    this.text += piece;
    this.out(piece);
  }
  end(): string[] {
    const m = /^\[\[\s*next\s*:([^\]]*)(\]\]?)?\s*/i.exec(this.held);
    if (!m) {
      this.release(this.held.length);
      return [];
    }
    this.held = '';
    return m[1].split('|').map((s) => s.trim()).filter((s) => s && s.length <= 90).slice(0, 3);
  }
}

const CONTACTS = /[\w.+-]+@[\w-]+(\.[\w-]+)+|(https?:\/\/)?([\w-]+\.)?linkedin\.com\/[^\s"\\]+|\+\d[\d\s().-]{7,}\d|\(\d{3}\)\s?\d{3}[-\s]\d{4}|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b|\b01\d{9}\b/gi;
/** The look-ups leave contact details out. This catches the ones that people typed into notes and messages. */
export const withoutContacts = (json: string) => json.replace(CONTACTS, '[contact]');

/** Runs the look-ups of one question. The same look-up is done and shown only once, also when another AI takes over. */
export class Desk {
  readonly blocks: Block[] = [];
  readonly looked: string[] = [];
  private readonly answers = new Map<string, string>();
  private readonly next: string[] = [];
  private readonly shown = new Set<string>();
  readonly refs: string[] = [];
  private readonly reads;
  private readonly acts;

  constructor(private readonly ctx: Ctx, private readonly emit: (e: CopilotEvent) => void) {
    this.reads = readToolsFor(ctx);
    this.acts = actionsFor(ctx);
  }

  get canLookUp() {
    return this.reads.length > 0;
  }

  specs(): ToolSpec[] {
    return [
      ...this.reads.map((t) => ({ name: t.name, description: t.about, schema: schemaOf(t.input) })),
      ...this.acts.map((a) => ({ name: `offer_${a.kind}`, description: `${a.about} Shows a card; nothing changes before the person presses its button.`, schema: schemaOf(a.input) })),
      ...(canUseTimer(this.ctx)
        ? [{ name: 'offer_timer', description: "Shows a button that starts, pauses, resumes or stops the person's own work timer. Nothing happens before they press it.", schema: schemaOf(timerInput) }]
        : []),
    ];
  }

  private show(blocks: Block[]) {
    for (const block of blocks) {
      if (this.blocks.length >= MAX_BLOCKS) return;
      // Finding a lead and then reading about it needs one card, not two.
      if (block.type === 'leads' && block.items.every((i) => this.shown.has(i.id))) continue;
      if (block.type === 'leads') block.items.forEach((i) => this.shown.add(i.id));
      this.blocks.push(block);
      this.emit({ t: 'block', block });
    }
  }

  async use(name: string, args: unknown): Promise<string> {
    const key = `${name} ${JSON.stringify(args)}`;
    const known = this.answers.get(key);
    if (known !== undefined) return known;
    const result = withoutContacts(JSON.stringify(await this.run(name, args))).slice(0, MAX_RESULT);
    this.answers.set(key, result);
    return result;
  }

  private async run(name: string, args: unknown): Promise<unknown> {
    if (args === null) return { error: 'The arguments were not valid JSON.' };
    try {
      if (name === 'offer_timer' && canUseTimer(this.ctx)) {
        this.show([await offerTimer(this.ctx, args)]);
        return { shown: 'A card with the button. Nothing has happened yet.' };
      }
      if (name.startsWith('offer_')) {
        const block = await offerAction(this.ctx, name.slice(6), args);
        this.show([block]);
        return { shown: 'A card with the change and a button. Nothing has changed yet.', card: { title: block.title, lines: block.lines, warning: block.warning } };
      }
      const tool = this.reads.find((t) => t.name === name);
      if (!tool) return { error: `There is no ${name} for this account.` };
      const input = tool.input.safeParse(args ?? {});
      if (!input.success) return { error: input.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') };
      const label = tool.label[this.ctx.lang];
      if (!this.looked.includes(tool.page)) this.looked.push(tool.page);
      this.emit({ t: 'look', label, page: tool.page });
      const { data, blocks, next } = await tool.run(this.ctx, input.data);
      this.show(blocks);
      this.next.push(...(next || []));
      this.remember(blocks);
      return data;
    } catch (err) {
      if (err instanceof ActionError) return { error: err.message };
      console.error('[copilot] look-up failed:', name, (err as Error)?.message);
      return { error: 'This could not be read from the database just now. Say so.' };
    }
  }

  private remember(blocks: Block[]) {
    for (const b of blocks) {
      if (b.type === 'leads') b.items.forEach((i) => this.refs.push(`lead ${i.id} = ${i.name}`));
      if (b.type === 'tasks') b.items.forEach((i) => this.refs.push(`task ${i.id} = ${i.title}`));
    }
  }

  /** The ERP's own ideas for what to ask next. */
  suggestions(): string[] {
    return [...new Set(this.next)].slice(0, 3);
  }
}

const excuse = (ctx: Ctx, kind: FailureKind | 'none' | 'used-up', cards: boolean): string => {
  const why = {
    none: say(ctx, 'No AI key is set up in Settings, so I cannot write an answer.', 'Settings-এ কোনো AI key নেই, তাই লিখে উত্তর দিতে পারছি না।'),
    'used-up': say(ctx, "Today's limit of the AI keys is used up.", 'AI key-গুলোর আজকের সীমা শেষ।'),
    limit: say(ctx, 'The AI service says that its limit is reached.', 'AI সার্ভিস বলছে, তাদের সীমা শেষ হয়ে গেছে।'),
    key: say(ctx, 'The AI service does not accept the key. Check it under Settings.', 'AI সার্ভিস key-টা নিচ্ছে না। Settings-এ দেখে নিন।'),
    busy: say(ctx, 'The AI service does not answer right now.', 'AI সার্ভিস এই মুহূর্তে সাড়া দিচ্ছে না।'),
    tools: say(ctx, 'This AI could not work with the ERP.', 'এই AI ERP-এর সাথে কাজ করতে পারল না।'),
    other: say(ctx, 'The AI could not finish the answer.', 'AI উত্তরটা শেষ করতে পারেনি।'),
  }[kind];
  return cards ? `${why} ${say(ctx, 'What you see here comes straight from the ERP.', 'এখানে যা দেখছেন তা সরাসরি ERP থেকে নেওয়া।')}` : why;
};

/** A ready question: figures and cards from the ERP itself, no AI involved. */
export async function answerReady(ctx: Ctx, use: { tool: string; args?: Record<string, unknown> }[], emit: (e: CopilotEvent) => void): Promise<Answer> {
  const desk = new Desk(ctx, emit);
  for (const u of use) await desk.use(u.tool, u.args || {});
  const empty = !desk.blocks.length;
  const text = empty ? say(ctx, 'Nothing here right now. All clear.', 'এখন এখানে কিছু নেই। সব ঠিক আছে।') : '';
  return { text, blocks: desk.blocks, looked: desk.looked, suggestions: desk.suggestions(), refs: desk.refs.slice(0, 40).join('; ') };
}

export async function answer(ctx: Ctx, history: Turn[], question: string, emit: (e: CopilotEvent) => void, signal: AbortSignal): Promise<Answer> {
  const desk = new Desk(ctx, emit);
  const system = systemPrompt(ctx, desk.canLookUp);
  const tools = desk.specs();
  const tried: string[] = [];
  let failure: FailureKind | 'none' | 'used-up' = 'none';
  const result = (text: string, suggestions: string[], problem?: string): Answer => ({
    text, blocks: desk.blocks, looked: desk.looked, suggestions: suggestions.length ? suggestions : desk.suggestions(), problem, refs: desk.refs.slice(0, 40).join('; '),
  });

  for (let n = 0; n < MAX_KEYS; n++) {
    const tired = [...resting].filter(([, until]) => until > Date.now()).map(([id]) => id);
    const key = (await takeKey([...tried, ...tired], PREFERRED)) || (tired.length ? await takeKey(tried, PREFERRED) : null);
    if (!key) {
      if (!tried.length) failure = (await keyStatus(PREFERRED)).state === 'none' ? 'none' : 'used-up';
      break;
    }
    tried.push(key.id);
    const filter = new TextFilter((piece) => emit({ t: 'text', piece }));
    const turns: Turn[] = [...history, { role: 'user', text: question }];
    try {
      for (let round = 1; ; round++) {
        if (round > 1) await countUse(key.id);
        const before = filter.text.length;
        const reply = await chatStep(key, { system, turns, tools, answerOnly: round === MAX_ROUNDS, signal, onText: (p) => filter.push(p) });
        if (!reply.calls.length || round === MAX_ROUNDS) break;
        // Words before a look-up ("let me check") are a sentence of their own.
        if (filter.text.length > before && !filter.text.endsWith('\n')) filter.push('\n\n');
        turns.push({ role: 'assistant', text: reply.text, calls: reply.calls, raw: reply.raw });
        turns.push({ role: 'tools', results: await lookUpAll(desk, reply.calls) });
      }
      const suggestions = filter.end();
      return result(filter.text.trim(), suggestions);
    } catch (err) {
      if (signal.aborted) {
        filter.end();
        return result(filter.text.trim(), []);
      }
      const e = err instanceof AiError ? err : new AiError((err as Error)?.message || 'AI error', 0, 'other');
      failure = e.kind;
      console.warn(`[copilot] ${key.provider} failed (${e.status} ${e.kind}): ${e.message.slice(0, 200)}`);
      if (e.kind === 'tools' && desk.canLookUp) {
        const text = await withoutTools(ctx, desk, key, system, history, question, emit, signal).catch(() => null);
        if (text !== null) return result(text.text, text.suggestions);
      }
      await keyFailed(key.id, e.message, e.status);
      if (key.id && REST_MS[e.kind]) resting.set(key.id, Date.now() + REST_MS[e.kind]!);
      if (filter.text) emit({ t: 'restart' });
      if (!key.id) break;
    }
  }

  // No AI could answer. The ERP still can, with its own cards.
  if (!desk.blocks.length) for (const u of guess(ctx, question)) await desk.use(u.tool, u.args || {});
  const ideas = desk.blocks.length ? [] : readyQuestions(ctx).slice(0, 3).map((q) => q.label);
  return result('', ideas, excuse(ctx, failure, desk.blocks.length > 0));
}

/** One after the other: a card that depends on another look-up then finds it there, and the database stays calm. */
async function lookUpAll(desk: Desk, calls: ToolCall[]) {
  const results = [];
  for (const c of calls.slice(0, 8)) results.push({ id: c.id, name: c.name, content: await desk.use(c.name, c.args) });
  for (const c of calls.slice(8)) results.push({ id: c.id, name: c.name, content: '{"error":"Too many look-ups at once."}' });
  return results;
}

/** For models that cannot call tools: the ERP picks the look-ups, the model gets the results along with the question. */
async function withoutTools(
  ctx: Ctx, desk: Desk, key: Parameters<typeof chatStep>[0], system: string, history: Turn[], question: string, emit: (e: CopilotEvent) => void, signal: AbortSignal
) {
  const found = [];
  for (const u of guess(ctx, question)) found.push(`${u.tool}: ${await desk.use(u.tool, u.args || {})}`);
  await countUse(key.id);
  const filter = new TextFilter((piece) => emit({ t: 'text', piece }));
  const turns: Turn[] = [
    ...history,
    { role: 'user', text: `${question}\n\n(${found.length ? `The ERP looked this up for you:\n${found.join('\n')}` : 'The ERP found no look-up that fits.'}\nYou cannot call tools or offer changes in this answer.)` },
  ];
  await chatStep(key, { system, turns, signal, onText: (p) => filter.push(p) });
  const suggestions = filter.end();
  return { text: filter.text.trim(), suggestions };
}
