export type AiProvider = 'gemini' | 'openai' | 'anthropic' | 'groq' | 'deepseek' | 'openrouter';

/**
 * Models to use when a key has none of its own, best first. The next one is tried when a name is no
 * longer known, and when a model is overloaded, which happens to the newest ones most. So a small and
 * quick one belongs in the list too. Checked in their own docs in December 2026.
 */
export const DEFAULT_MODELS: Record<AiProvider, string[]> = {
  gemini: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'],
  openai: ['gpt-6-luna', 'gpt-4o-mini'],
  anthropic: ['claude-haiku-5-5', 'claude-haiku-4-5'],
  groq: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b'],
  deepseek: ['deepseek-flash', 'deepseek-chat'],
  openrouter: ['openrouter/free'],
};

export const PROVIDER_NAMES: Record<AiProvider, string> = {
  gemini: 'Gemini',
  openai: 'OpenAI',
  anthropic: 'Claude',
  groq: 'Groq',
  deepseek: 'DeepSeek',
  openrouter: 'OpenRouter',
};

/** The key's own model first. When that is gone or overloaded, the usual ones of its provider still work with the key. */
export const modelsFor = (key: { provider: string; modelId?: string | null }): string[] =>
  [...new Set([key.modelId?.trim() || '', ...(DEFAULT_MODELS[key.provider as AiProvider] || [])])].filter(Boolean);

/** The provider says that it has no such model, or never had one of that name. */
export const isMissingModel = (status: number, message: string): boolean =>
  (status === 404 || status === 400) &&
  /model/i.test(message) &&
  /not found|not exist|no longer|decommission|deprecat|not supported|unknown model|invalid model|not_found|unavailable|unexpected model name|not a valid model/i.test(message);

/** A model name as it is saved with a key. Google writes "models/" in front in some places, the ERP does not. */
export const cleanModel = (name: unknown): string => String(name ?? '').trim().replace(/^models\//, '');
/** Provider's own form of a name. The rest shows when it is tested. */
export const looksLikeModel = (provider: string, name: string): boolean =>
  /^[a-z\d][\w.:/-]{1,118}$/i.test(name) && !/^[\d.]+$/.test(name) && (provider !== 'gemini' || /^(gemini|gemma)-/.test(name)) && (provider !== 'openrouter' || name.includes('/'));
