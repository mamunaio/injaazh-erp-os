export type AiProvider = 'gemini' | 'openai' | 'anthropic' | 'groq' | 'deepseek' | 'openrouter';

/**
 * Models to use when a key has none of its own, newest first. Providers retire models every few
 * months, so the next one is tried when a name is no longer known. Checked in their own docs in December 2026.
 */
export const DEFAULT_MODELS: Record<AiProvider, string[]> = {
  gemini: ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-2.5-flash'],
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

export const modelsFor = (key: { provider: string; modelId?: string | null }): string[] =>
  key.modelId?.trim() ? [key.modelId.trim()] : DEFAULT_MODELS[key.provider as AiProvider] || [];

/** The provider says that it has no such model (any more). */
export const isMissingModel = (status: number, message: string): boolean =>
  (status === 404 || status === 400) &&
  /model/i.test(message) &&
  /not found|not exist|no longer|decommission|deprecat|not supported|unknown model|invalid model|not_found|unavailable/i.test(message);
