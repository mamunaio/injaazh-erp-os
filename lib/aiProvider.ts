import { GoogleGenAI } from '@google/genai';
import { kindOf } from '@/lib/ai/chat';
import { keyFailed, keyWorked, takeKey, type UsableKey } from '@/lib/ai/keys';
import { DEFAULT_MODELS, isMissingModel, modelsFor, type AiProvider } from '@/lib/ai/models';

interface GenerateOptions {
  prompt: string;
  systemInstruction?: string;
  jsonMode?: boolean;
  useSearch?: boolean;
}

/** For one-off texts. The Copilot, which streams and looks things up, uses lib/ai/chat.ts. */
export async function generateAIContent(options: GenerateOptions, excludeKeys: string[] = []): Promise<{ success: boolean; text?: string; error?: string }> {
  try {
    const key = await takeKey(excludeKeys);
    if (!key) return { success: false, error: 'No active AI Keys with remaining quota available.' };

    try {
      const done = await withModel(key, (model) =>
        key.provider === 'gemini' ? callGemini(key.apiKey, model, options)
        : key.provider === 'anthropic' ? callAnthropic(key.apiKey, model, options)
        : callOpenAICompatible(key, model, options)
      );
      await keyWorked(key);
      return done;
    } catch (apiError: any) {
      const errorMsg = apiError.message || '';
      await keyFailed(key.id, kindOf(Number(apiError.status) || (errorMsg.includes('402') ? 402 : 0), errorMsg));
      // The key from the environment is the last one there is.
      if (!key.id) return { success: false, error: errorMsg || 'AI Generation Failed' };

      // Auto-Rotate: Try the next available key!
      console.warn(`[AI ROTATION] Key ${key.provider} failed. Retrying with another key... Error: ${errorMsg}`);
      return generateAIContent(options, [...excludeKeys, key.id]);
    }
  } catch (error: any) {
    console.error('AI Generation Error:', error);
    return { success: false, error: error.message || 'AI Generation Failed' };
  }
}

/** These texts have always been written by this model, so it stays first here for as long as Google serves it. */
const TEXT_MODELS: Partial<Record<AiProvider, string[]>> = { gemini: ['gemini-2.5-flash', ...DEFAULT_MODELS.gemini] };

async function withModel<T>(key: UsableKey, run: (model: string) => Promise<T>): Promise<T> {
  let last: any;
  for (const model of new Set((!key.modelId && TEXT_MODELS[key.provider]) || modelsFor(key))) {
    try {
      return await run(model);
    } catch (err: any) {
      last = err;
      // Overloaded is the model, not the key, so the next one may well answer.
      if (!isMissingModel(err.status || 404, err.message || '') && !(err.status >= 500)) throw err;
    }
  }
  throw last || new Error(`Unsupported provider: ${key.provider}`);
}

async function callGemini(apiKey: string, model: string, options: GenerateOptions) {
  const ai = new GoogleGenAI({ apiKey });
  
  // Combine system instruction into prompt for basic gemini handling if needed,
  // or use the new GenAI SDK correctly.
  let fullPrompt = options.prompt;
  if (options.systemInstruction) {
    fullPrompt = options.systemInstruction + "\n\n" + options.prompt;
  }

  const response = await ai.models.generateContent({
    model,
    contents: fullPrompt,
    config: options.jsonMode ? { responseMimeType: 'application/json' } : undefined,
  });

  const text = response.text;
  if (!text) throw new Error('Empty response from Gemini');
  
  return { success: true, text };
}

const ENDPOINTS: Partial<Record<AiProvider, string>> = {
  openai: 'https://api.openai.com/v1/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  deepseek: 'https://api.deepseek.com/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
};

async function callOpenAICompatible(keyDoc: UsableKey, model: string, options: GenerateOptions) {
  const endpoint = ENDPOINTS[keyDoc.provider];
  if (!endpoint) throw new Error(`Unsupported provider: ${keyDoc.provider}`);

  const messages = [];
  if (options.systemInstruction) {
    messages.push({ role: 'system', content: options.systemInstruction });
  }
  messages.push({ role: 'user', content: options.prompt });

  const body: any = {
    model,
    messages,
  };

  if (options.jsonMode) {
    // Some OpenRouter models (like tencent/hy3) do not support the json_object format natively.
    // So we only enforce the strict API json_object format for providers that universally support it.
    if (keyDoc.provider !== 'openrouter') {
      body.response_format = { type: 'json_object' };
    }
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${keyDoc.apiKey}`
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`${keyDoc.provider} API Error: ${errText}`);
  }

  const data = await res.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error(`Empty response from ${keyDoc.provider}`);

  return { success: true, text };
}

async function callAnthropic(apiKey: string, model: string, options: GenerateOptions) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model,
      max_tokens: 8000,
      ...(options.systemInstruction ? { system: options.systemInstruction } : {}),
      messages: [{ role: 'user', content: options.prompt }]
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Anthropic API Error: ${errText}`);
  }

  const data = await res.json();
  // Newer models put their thinking in a block before the answer.
  const text = data.content?.find((b: any) => b.type === 'text')?.text;
  if (!text) throw new Error('Empty response from Anthropic');

  return { success: true, text };
}
