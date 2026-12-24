import { isMissingModel, modelsFor, type AiProvider } from './models';
import type { UsableKey } from './keys';

/**
 * One streamed conversation step with any of the supported AI providers, including tool calls.
 * Providers differ in how they write a conversation down; everything outside this file uses `Turn`.
 */

export interface ToolSpec {
  name: string;
  description: string;
  /** JSON Schema of the arguments. */
  schema: Record<string, any>;
}

export interface ToolCall {
  id: string;
  name: string;
  args: unknown;
}

export type Turn =
  | { role: 'user'; text: string }
  /** raw: the provider's own form of this message. It has to go back to the same provider unchanged. */
  | { role: 'assistant'; text: string; calls?: ToolCall[]; raw?: unknown }
  | { role: 'tools'; results: { id: string; name: string; content: string }[] };

export interface ChatRequest {
  system: string;
  turns: Turn[];
  tools?: ToolSpec[];
  /** The tools stay described, but the model has to answer in words now. */
  answerOnly?: boolean;
  signal?: AbortSignal;
  onText?: (piece: string) => void;
}

export interface ChatReply {
  text: string;
  calls: ToolCall[];
  raw: unknown;
}

export type FailureKind = 'limit' | 'key' | 'tools' | 'busy' | 'other';

export class AiError extends Error {
  constructor(message: string, readonly status: number, readonly kind: FailureKind) {
    super(message);
  }
}

function kindOf(status: number, message: string): FailureKind {
  if (status === 429 || /quota|rate limit|resource_exhausted/i.test(message)) return 'limit';
  if (status === 401 || status === 402 || status === 403 || /api key|api_key|Insufficient Balance|credits|credit balance/i.test(message)) return 'key';
  if ((status === 400 || status === 404 || status === 422) && /tool|function/i.test(message)) return 'tools';
  if (status >= 500 || status === 408) return 'busy';
  return 'other';
}

const HOSTS: Record<AiProvider, string> = {
  gemini: 'https://generativelanguage.googleapis.com',
  openai: 'https://api.openai.com',
  anthropic: 'https://api.anthropic.com',
  groq: 'https://api.groq.com/openai',
  deepseek: 'https://api.deepseek.com',
  openrouter: 'https://openrouter.ai/api',
};

/** Browser tests answer in place of the providers. Only an address on this same computer is accepted, so keys never leave by it. */
function hostOf(provider: AiProvider): string {
  const test = process.env.AI_TEST_URL;
  return test && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(test) ? `${test}/${provider}` : HOSTS[provider];
}

const STEP_TIMEOUT_MS = 60_000;

async function post(url: string, headers: Record<string, string>, body: object, signal?: AbortSignal): Promise<Response> {
  const limit = AbortSignal.timeout(STEP_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new AiError('The AI service could not be reached.', 0, 'busy');
  }
  if (!res.ok) {
    const text = (await res.text().catch(() => '')).slice(0, 1000);
    throw new AiError(text || res.statusText, res.status, kindOf(res.status, text));
  }
  return res;
}

/** The JSON of every "data:" line of a server-sent event stream. */
export async function* events(res: Response): AsyncGenerator<any> {
  if (!res.body) return;
  const decoder = new TextDecoder();
  let rest = '';
  const parse = (line: string) => {
    const data = line.startsWith('data:') ? line.slice(5).trim() : '';
    if (!data || data === '[DONE]') return null;
    try {
      return JSON.parse(data);
    } catch {
      return null;
    }
  };
  for await (const chunk of res.body as any as AsyncIterable<Uint8Array>) {
    rest += decoder.decode(chunk, { stream: true });
    const lines = rest.split(/\r?\n/);
    rest = lines.pop()!;
    for (const line of lines) {
      const event = parse(line);
      if (event) yield event;
    }
  }
  const last = parse(rest + decoder.decode());
  if (last) yield last;
}

const parseArgs = (json: string): unknown => {
  try {
    return json.trim() ? JSON.parse(json) : {};
  } catch {
    return null;
  }
};

// ─── Gemini ───────────────────────────────────────────────────────────────────

/** Gemini takes a subset of JSON Schema and refuses the rest. */
export function geminiSchema(schema: any): any {
  if (Array.isArray(schema.anyOf)) return geminiSchema(schema.anyOf.find((s: any) => s.type !== 'null') || {});
  const out: any = { type: schema.type || 'string' };
  if (schema.description) out.description = schema.description;
  if (schema.enum) out.enum = schema.enum.map(String).filter(Boolean);
  if (schema.items) out.items = geminiSchema(schema.items);
  if (schema.properties) {
    out.properties = Object.fromEntries(Object.entries(schema.properties).map(([k, v]) => [k, geminiSchema(v)]));
    if (schema.required?.length) out.required = schema.required;
  }
  return out;
}

async function gemini(key: UsableKey, model: string, req: ChatRequest): Promise<ChatReply> {
  const contents = req.turns.map((t) => {
    if (t.role === 'user') return { role: 'user', parts: [{ text: t.text }] };
    if (t.role === 'tools') {
      return {
        role: 'user',
        parts: t.results.map((r) => ({
          functionResponse: { ...(r.id.startsWith('call-') ? {} : { id: r.id }), name: r.name, response: { result: r.content } },
        })),
      };
    }
    return { role: 'model', parts: t.raw || [{ text: t.text || '…' }] };
  });
  const res = await post(
    `${hostOf('gemini')}/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    { 'x-goog-api-key': key.apiKey },
    {
      systemInstruction: { parts: [{ text: req.system }] },
      contents,
      ...(req.tools?.length
        ? {
            tools: [{
              functionDeclarations: req.tools.map((t) => ({
                name: t.name,
                description: t.description,
                ...(Object.keys(t.schema.properties || {}).length ? { parameters: geminiSchema(t.schema) } : {}),
              })),
            }],
            toolConfig: { functionCallingConfig: { mode: req.answerOnly ? 'NONE' : 'AUTO' } },
          }
        : {}),
    },
    req.signal
  );
  let text = '';
  const parts: any[] = [];
  const calls: ToolCall[] = [];
  for await (const e of events(res)) {
    if (e.error) throw new AiError(e.error.message || 'Gemini error', e.error.code || 500, kindOf(e.error.code || 500, e.error.message || ''));
    for (const part of e.candidates?.[0]?.content?.parts || []) {
      parts.push(part);
      if (part.functionCall) {
        calls.push({ id: part.functionCall.id || `call-${calls.length + 1}`, name: part.functionCall.name, args: part.functionCall.args || {} });
      } else if (part.text && !part.thought) {
        text += part.text;
        req.onText?.(part.text);
      }
    }
  }
  return { text, calls, raw: parts };
}

// ─── OpenAI and everyone who speaks its language ──────────────────────────────

async function openAi(key: UsableKey, model: string, req: ChatRequest): Promise<ChatReply> {
  const { provider } = key;
  const messages: any[] = [{ role: 'system', content: req.system }];
  for (const t of req.turns) {
    if (t.role === 'user') messages.push({ role: 'user', content: t.text });
    else if (t.role === 'tools') t.results.forEach((r) => messages.push({ role: 'tool', tool_call_id: r.id, content: r.content }));
    else messages.push(t.raw || { role: 'assistant', content: t.text || '…' });
  }
  const tools = req.tools?.length ? req.tools : null;
  const res = await post(
    `${hostOf(provider)}${provider === 'deepseek' ? '' : '/v1'}/chat/completions`,
    { Authorization: `Bearer ${key.apiKey}` },
    {
      model,
      messages,
      stream: true,
      ...(tools
        ? {
            tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.schema } })),
            tool_choice: req.answerOnly ? 'none' : 'auto',
          }
        : {}),
      // Their newer models only take tools here with reasoning off.
      ...(provider === 'openai' && tools && /^gpt-(5\.[1-9]|[6-9])/.test(model) ? { reasoning_effort: 'none' } : {}),
      ...(provider === 'deepseek' && model === 'deepseek-flash' ? { thinking: { type: 'disabled' } } : {}),
    },
    req.signal
  );
  let text = '';
  let reasoning = '';
  const reasoningDetails: any[] = [];
  const open = new Map<number, { id: string; name: string; json: string }>();
  for await (const e of events(res)) {
    if (e.error) throw new AiError(e.error.message || 'AI error', Number(e.error.code) || 500, kindOf(Number(e.error.code) || 500, e.error.message || ''));
    const delta = e.choices?.[0]?.delta;
    if (!delta) continue;
    if (delta.content) {
      text += delta.content;
      req.onText?.(delta.content);
    }
    if (delta.reasoning_content) reasoning += delta.reasoning_content;
    if (Array.isArray(delta.reasoning_details)) reasoningDetails.push(...delta.reasoning_details);
    for (const c of delta.tool_calls || []) {
      const at = c.index ?? open.size;
      const call = open.get(at) || { id: '', name: '', json: '' };
      if (c.id) call.id = c.id;
      if (c.function?.name) call.name = c.function.name;
      if (c.function?.arguments) call.json += c.function.arguments;
      open.set(at, call);
    }
  }
  const list = [...open.values()].filter((c) => c.name).map((c, i) => ({ ...c, id: c.id || `call-${i + 1}` }));
  return {
    text,
    calls: list.map((c) => ({ id: c.id, name: c.name, args: parseArgs(c.json) })),
    raw: {
      role: 'assistant',
      content: text || null,
      ...(list.length ? { tool_calls: list.map((c) => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.json || '{}' } })) } : {}),
      ...(provider === 'deepseek' && reasoning ? { reasoning_content: reasoning } : {}),
      ...(provider === 'openrouter' && reasoningDetails.length ? { reasoning_details: reasoningDetails } : {}),
    },
  };
}

// ─── Claude ───────────────────────────────────────────────────────────────────

async function anthropic(key: UsableKey, model: string, req: ChatRequest): Promise<ChatReply> {
  const messages = req.turns.map((t) => {
    if (t.role === 'user') return { role: 'user', content: t.text };
    if (t.role === 'tools') return { role: 'user', content: t.results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.content })) };
    return { role: 'assistant', content: t.raw || t.text || '…' };
  });
  const res = await post(
    `${hostOf('anthropic')}/v1/messages`,
    { 'x-api-key': key.apiKey, 'anthropic-version': '2023-06-01' },
    {
      model,
      max_tokens: 8000,
      stream: true,
      system: req.system,
      messages,
      ...(req.tools?.length
        ? {
            tools: req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema })),
            tool_choice: { type: req.answerOnly ? 'none' : 'auto' },
          }
        : {}),
    },
    req.signal
  );
  let text = '';
  let stop = '';
  const blocks: any[] = [];
  const json: Record<number, string> = {};
  for await (const e of events(res)) {
    if (e.type === 'error') throw new AiError(e.error?.message || 'Claude error', 500, kindOf(500, e.error?.message || ''));
    if (e.type === 'content_block_start') blocks[e.index] = { ...e.content_block };
    else if (e.type === 'message_delta') stop = e.delta?.stop_reason || stop;
    else if (e.type === 'content_block_delta') {
      const block = blocks[e.index];
      const d = e.delta;
      if (d.type === 'text_delta') {
        block.text += d.text;
        text += d.text;
        req.onText?.(d.text);
      } else if (d.type === 'input_json_delta') json[e.index] = (json[e.index] || '') + d.partial_json;
      else if (d.type === 'thinking_delta') block.thinking += d.thinking;
      else if (d.type === 'signature_delta') block.signature = (block.signature || '') + d.signature;
    }
  }
  const content = blocks.map((b, i) => (b.type === 'tool_use' ? { ...b, input: parseArgs(json[i] || '') ?? {} } : b)).filter((b) => b.type !== 'text' || b.text);
  // A call that was cut off half-way is not one to carry out.
  const calls = stop === 'tool_use' ? content.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, args: b.input })) : [];
  return { text, calls, raw: content };
}

// ─── One step ─────────────────────────────────────────────────────────────────

const ADAPTERS: Record<AiProvider, typeof openAi> = { gemini, anthropic, openai: openAi, groq: openAi, deepseek: openAi, openrouter: openAi };

/** Model that last worked for a provider, so a retired one is asked for only once. */
const working = new Map<string, string>();

export async function chatStep(key: UsableKey, req: ChatRequest): Promise<ChatReply> {
  const adapter = ADAPTERS[key.provider];
  if (!adapter) throw new AiError(`Unsupported provider: ${key.provider}`, 400, 'other');
  const models = modelsFor(key);
  const known = working.get(key.provider);
  const order = known && models.includes(known) ? [known, ...models.filter((m) => m !== known)] : models;
  let last: unknown;
  for (const model of order) {
    try {
      const reply = await adapter(key, model, req);
      if (!reply.text && !reply.calls.length) throw new AiError('The AI gave an empty answer.', 200, 'other');
      if (!key.modelId) working.set(key.provider, model);
      return reply;
    } catch (err) {
      last = err;
      if (!(err instanceof AiError) || !isMissingModel(err.status, err.message)) throw err;
    }
  }
  throw last;
}
