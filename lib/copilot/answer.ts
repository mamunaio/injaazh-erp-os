import { z } from 'zod';
import { AiError, chatStep, type FailureKind, type ToolCall, type ToolSpec, type Turn } from '@/lib/ai/chat';
import { countUse, keyFailed, keyStatus, keyWorked, takeKey, type UsableKey } from '@/lib/ai/keys';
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
/** So long the person waits at most before the last try begins. */
const PATIENCE_MS = 90_000;
/** A key that cannot answer right now comes after the others for a while. */
const REST_MS: Partial<Record<FailureKind, number>> = { limit: 60_000, busy: 60_000, slow: 60_000, offline: 60_000, place: 600_000 };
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

const isManager = (ctx: Ctx) => ctx.role === 'owner' || ctx.role === 'admin';

export async function statusFor(ctx: Ctx): Promise<CopilotStatus> {
  const s = await keyStatus(PREFERRED);
  if (s.state === 'ready') return { state: 'ready', label: PROVIDER_NAMES[s.provider!] || 'AI', ...(isManager(ctx) && s.left !== undefined ? { left: s.left } : {}) };
  const label = {
    none: say(ctx, 'No AI key', 'AI key নেই'),
    off: say(ctx, 'AI keys are switched off', 'AI key বন্ধ করা আছে'),
    paused: say(ctx, 'AI keys are refused', 'AI key কাজ করছে না'),
    'used-up': say(ctx, "Today's AI answers are used up", 'আজকের AI উত্তর শেষ'),
  }[s.state];
  return { state: 'cards', label };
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

/** What went wrong, and with whom. */
interface Failure {
  kind: FailureKind | Exclude<Awaited<ReturnType<typeof keyStatus>>['state'], 'ready'>;
  who?: string;
  /** For whoever can do something about it: the status or the network's word. */
  code?: string;
}

const reason = (ctx: Ctx, { kind, who = 'AI', code }: Failure): string => {
  const why = {
    none: say(ctx, 'No AI key is set up in Settings, so I cannot write an answer.', 'Settings-এ কোনো AI key নেই, তাই লিখে উত্তর দিতে পারছি না।'),
    'used-up': say(ctx, "Today's limit of the AI keys is used up.", 'AI key-গুলোর আজকের সীমা শেষ।'),
    off: say(ctx, 'All AI keys are switched off in Settings.', 'Settings-এ সব AI key বন্ধ করা আছে।'),
    paused: say(ctx, 'The AI services refused the keys a short while ago. Settings shows why.', 'AI সার্ভিস একটু আগে key-গুলো নেয়নি। কারণ Settings-এ দেখা যাবে।'),
    limit: say(ctx, `${who} says that its limit is reached.`, `${who} বলছে, তাদের সীমা শেষ হয়ে গেছে।`),
    key: say(ctx, `${who} does not accept the key. Check it under Settings.`, `${who} key-টা নিচ্ছে না। Settings-এ দেখে নিন।`),
    credit: say(ctx, `The key for ${who} has no credit left.`, `${who}-এর key-তে টাকা (credit) শেষ।`),
    place: say(ctx, `${who} does not answer servers at this address. Move the ERP to another server or use a key of another provider.`, `ERP যে সার্ভারে চলছে, ${who} সেখান থেকে অনুরোধ নেয় না। ERP অন্য সার্ভারে নিন, বা অন্য সার্ভিসের key দিন।`),
    model: say(ctx, `${who} has no model of the name that is saved in Settings. Choose another one there.`, `${who}-এর জন্য Settings-এ যে মডেল সেভ করা আছে, সেই নামে কোনো মডেল নেই। ওখানে বদলে দিন।`),
    busy: say(ctx, `${who} is overloaded right now. Try again in a minute.`, `${who}-এর সার্ভারে এখন অনেক চাপ। এক মিনিট পরে আবার চেষ্টা করুন।`),
    slow: say(ctx, `${who} took too long to answer. Try again in a minute.`, `${who} সময়মতো উত্তর দেয়নি। এক মিনিট পরে আবার চেষ্টা করুন।`),
    offline: say(ctx, `The ERP could not reach ${who}. Check the internet connection of the computer it runs on.`, `ERP থেকে ${who}-এ পৌঁছানো যাচ্ছে না। যে কম্পিউটারে ERP চলছে তার ইন্টারনেট দেখুন।`),
    empty: say(ctx, `${who} sent an empty answer. Try again.`, `${who} খালি উত্তর পাঠিয়েছে। আবার চেষ্টা করুন।`),
    tools: say(ctx, 'This AI could not work with the ERP.', 'এই AI ERP-এর সাথে কাজ করতে পারল না।'),
    other: say(ctx, 'The AI could not finish the answer.', 'AI উত্তরটা শেষ করতে পারেনি।'),
  }[kind];
  return code && isManager(ctx) ? why.replace(/([.।])$/, ` (${code})$1`) : why;
};

/** What passes by itself comes first: it says what to do now. A key that needs work is only for those who can see it in Settings. */
const NEEDS_WORK: Failure['kind'][] = ['key', 'credit', 'model', 'place'];
const excuse = (ctx: Ctx, failures: Failure[], cards: boolean): string => {
  const inOrder = [...failures].sort((a, b) => Number(NEEDS_WORK.includes(a.kind)) - Number(NEEDS_WORK.includes(b.kind)));
  const why = [...new Set((isManager(ctx) ? inOrder : inOrder.slice(0, 1)).map((f) => reason(ctx, f)))].join(' ');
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
  const failures: Failure[] = [];
  const until = Date.now() + PATIENCE_MS;
  let again: UsableKey | null = null;
  const result = (text: string, suggestions: string[], problem?: string): Answer => ({
    text, blocks: desk.blocks, looked: desk.looked, suggestions: suggestions.length ? suggestions : desk.suggestions(), problem, refs: desk.refs.slice(0, 40).join('; '),
  });

  for (let n = 0; n < MAX_KEYS; n++) {
    const tired = [...resting].filter(([, until]) => until > Date.now()).map(([id]) => id);
    const key: UsableKey | null = again || (await takeKey([...tried, ...tired], PREFERRED)) || (tired.length ? await takeKey(tried, PREFERRED) : null);
    if (!key) {
      const { state } = await keyStatus(PREFERRED);
      if (!tried.length && state !== 'ready') failures.push({ kind: state });
      break;
    }
    const second = !!again;
    again = null;
    if (!second) tried.push(key.id);
    const who = PROVIDER_NAMES[key.provider] || 'AI';
    const onWait = (kind: FailureKind) => emit({
      t: 'wait',
      label: kind === 'offline' ? say(ctx, `No connection to ${who}, trying again`, `${who}-এর সংযোগ পাচ্ছি না, আবার চেষ্টা করছি`)
        : kind === 'busy' ? say(ctx, `${who} is overloaded, trying another way`, `${who}-এ এখন চাপ বেশি, অন্যভাবে চেষ্টা করছি`)
        : say(ctx, `${who} does not answer, trying another way`, `${who} সাড়া দিচ্ছে না, অন্যভাবে চেষ্টা করছি`),
    });
    const filter = new TextFilter((piece) => emit({ t: 'text', piece }));
    const turns: Turn[] = [...history, { role: 'user', text: question }];
    let gone = false;
    try {
      for (let round = 1; ; round++) {
        if (round > 1) await countUse(key.id);
        const before = filter.text.length;
        const reply = await chatStep(key, { system, turns, tools, answerOnly: round === MAX_ROUNDS, signal, until, onWait, onText: (p) => filter.push(p) });
        gone = !!reply.ownModelGone;
        if (!reply.calls.length || round === MAX_ROUNDS) break;
        // Words before a look-up ("let me check") are a sentence of their own.
        if (filter.text.length > before && !filter.text.endsWith('\n')) filter.push('\n\n');
        turns.push({ role: 'assistant', text: reply.text, calls: reply.calls, raw: reply.raw, model: reply.model });
        turns.push({ role: 'tools', results: await lookUpAll(desk, reply.calls) });
      }
      const suggestions = filter.end();
      await keyWorked(key, gone);
      return result(filter.text.trim(), suggestions);
    } catch (err) {
      if (signal.aborted) {
        filter.end();
        return result(filter.text.trim(), []);
      }
      const e = err instanceof AiError ? err : new AiError((err as Error)?.message || 'AI error', 0, 'other');
      failures.push({ kind: e.kind, who, code: e.status ? (e.status === 200 ? '' : String(e.status)) : e.code });
      console.warn(`[copilot] ${key.provider} failed (${e.status || e.code} ${e.kind}): ${e.message.slice(0, 200)}`);
      if (e.kind === 'tools' && desk.canLookUp) {
        const text = await withoutTools(ctx, desk, key, system, history, question, emit, signal).catch(() => null);
        if (text !== null) await keyWorked(key);
        if (text !== null) return result(text.text, text.suggestions);
      }
      await keyFailed(key.id, e.kind);
      if (filter.text) emit({ t: 'restart' });
      if (Date.now() > until) break;
      // It broke off while writing. Another model of the same key begins again, the look-ups are still there.
      if (filter.text && !second && ['busy', 'slow', 'offline'].includes(e.kind)) {
        again = key;
        await countUse(key.id);
        continue;
      }
      if (key.id && REST_MS[e.kind]) resting.set(key.id, Date.now() + REST_MS[e.kind]!);
      if (!key.id) break;
    }
  }

  // No AI could answer. The ERP still can, with its own cards.
  if (!desk.blocks.length) for (const u of guess(ctx, question)) await desk.use(u.tool, u.args || {});
  const ideas = desk.blocks.length ? [] : readyQuestions(ctx).slice(0, 3).map((q) => q.label);
  return result('', ideas, excuse(ctx, failures, desk.blocks.length > 0));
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
