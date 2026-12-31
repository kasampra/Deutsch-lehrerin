import { GoogleGenAI } from '@google/genai';
import { FeedbackReport, ProviderType, TranscriptionItem } from '../types';
import { feedbackPrompt, parseFeedback } from './feedbackService';

export type ChatHistory = { role: 'user' | 'assistant'; content: string }[];

export interface AIProvider {
  generateFeedback(history: TranscriptionItem[]): Promise<FeedbackReport>;
  chat(text: string, systemInstruction: string, history: ChatHistory): Promise<string>;
}

// See https://ai.google.dev/gemini-api/docs/deprecations before changing.
export const GEMINI_TEXT_MODEL = 'gemini-3.6-flash';
export const GEMINI_LIVE_MODEL = 'gemini-3.8-live';

function requireText(text: unknown): string {
  if (typeof text !== 'string' || !text.trim()) throw new Error('The AI sent an empty answer.');
  return text;
}

/** A failed request. The status tells the learner's key problem apart from an outage. */
export class AIError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

async function requestJson(url: string, name: string, init: RequestInit = {}): Promise<any> {
  const response = await fetch(url, init);
  if (!response.ok) throw new AIError(`${name} error: ${response.status} ${response.statusText}`, response.status);
  return response.json();
}

const postJson = (url: string, body: unknown, name: string, headers: Record<string, string> = {}) =>
  requestJson(url, name, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

export class GeminiProvider implements AIProvider {
  private ai: GoogleGenAI;

  constructor(apiKey: string) {
    this.ai = new GoogleGenAI({ apiKey });
  }

  async chat(text: string, systemInstruction: string, history: ChatHistory): Promise<string> {
    const response = await this.ai.models.generateContent({
      model: GEMINI_TEXT_MODEL,
      contents: [
        ...history.map((h) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.content }],
        })),
        { role: 'user', parts: [{ text }] },
      ],
      config: { systemInstruction },
    });
    return requireText(response.text);
  }

  async generateFeedback(history: TranscriptionItem[]): Promise<FeedbackReport> {
    const response = await this.ai.models.generateContent({
      model: GEMINI_TEXT_MODEL,
      contents: feedbackPrompt(history),
      config: { responseMimeType: 'application/json' },
    });
    return parseFeedback(requireText(response.text));
  }
}

export class OllamaProvider implements AIProvider {
  constructor(private model: string, private baseUrl: string = 'http://localhost:11434') {}

  async chat(text: string, systemInstruction: string, history: ChatHistory): Promise<string> {
    const data = await postJson(
      `${this.baseUrl}/api/chat`,
      {
        model: this.model,
        messages: [{ role: 'system', content: systemInstruction }, ...history, { role: 'user', content: text }],
        stream: false,
      },
      'Ollama',
    );
    return requireText(data?.message?.content);
  }

  async generateFeedback(history: TranscriptionItem[]): Promise<FeedbackReport> {
    const data = await postJson(
      `${this.baseUrl}/api/generate`,
      { model: this.model, prompt: feedbackPrompt(history), stream: false, format: 'json' },
      'Ollama',
    );
    return parseFeedback(requireText(data?.response));
  }
}

/** LM Studio and OpenAI answer the same kind of request. */
class ChatCompletionsProvider implements AIProvider {
  constructor(
    private name: string,
    private model: string,
    private baseUrl: string,
    private headers: Record<string, string> = {},
  ) {}

  private async complete(messages: { role: string; content: string }[]): Promise<string> {
    const data = await postJson(
      `${this.baseUrl}/chat/completions`,
      { model: this.model, messages },
      this.name,
      this.headers,
    );
    return requireText(data?.choices?.[0]?.message?.content);
  }

  chat(text: string, systemInstruction: string, history: ChatHistory): Promise<string> {
    return this.complete([
      { role: 'system', content: systemInstruction },
      ...history,
      { role: 'user', content: text },
    ]);
  }

  async generateFeedback(history: TranscriptionItem[]): Promise<FeedbackReport> {
    return parseFeedback(await this.complete([{ role: 'user', content: feedbackPrompt(history) }]));
  }
}

export class LMStudioProvider extends ChatCompletionsProvider {
  constructor(model: string, baseUrl: string = 'http://localhost:1234/v1') {
    super('LM Studio', model, baseUrl);
  }
}

const OPENAI_URL = 'https://api.openai.com/v1';
const openaiHeaders = (apiKey: string) => ({ Authorization: `Bearer ${apiKey}` });

export class OpenAIProvider extends ChatCompletionsProvider {
  constructor(apiKey: string, model: string) {
    super('OpenAI', model, OPENAI_URL, openaiHeaders(apiKey));
  }
}

const ANTHROPIC_URL = 'https://api.anthropic.com/v1';
const anthropicHeaders = (apiKey: string) => ({
  'x-api-key': apiKey,
  'anthropic-version': '2023-06-01',
  // Needed for calls from a browser. The key belongs to the learner and stays on their device.
  'anthropic-dangerous-direct-browser-access': 'true',
});

export class AnthropicProvider implements AIProvider {
  constructor(private apiKey: string, private model: string) {}

  private async send(messages: ChatHistory, system?: string): Promise<string> {
    const data = await postJson(
      `${ANTHROPIC_URL}/messages`,
      { model: this.model, max_tokens: 8192, ...(system && { system }), messages },
      'Claude',
      anthropicHeaders(this.apiKey),
    );
    const blocks: { type: string; text?: string }[] = Array.isArray(data?.content) ? data.content : [];
    return requireText(blocks.filter((b) => b.type === 'text').map((b) => b.text).join(''));
  }

  chat(text: string, systemInstruction: string, history: ChatHistory): Promise<string> {
    // Claude expects the learner to speak first, but Frau Müller opens every lesson.
    const opening: ChatHistory = history[0]?.role === 'assistant' ? [{ role: 'user', content: 'Guten Tag!' }] : [];
    return this.send([...opening, ...history, { role: 'user', content: text }], systemInstruction);
  }

  async generateFeedback(history: TranscriptionItem[]): Promise<FeedbackReport> {
    return parseFeedback(await this.send([{ role: 'user', content: feedbackPrompt(history) }]));
  }
}

export type KeyProvider = ProviderType.ANTHROPIC | ProviderType.OPENAI | ProviderType.GEMINI;

export const needsKey = (type: ProviderType): type is KeyProvider =>
  type === ProviderType.ANTHROPIC || type === ProviderType.OPENAI || type === ProviderType.GEMINI;

export const PROVIDER_NAMES: Record<ProviderType, string> = {
  [ProviderType.ANTHROPIC]: 'Claude',
  [ProviderType.OPENAI]: 'OpenAI',
  [ProviderType.GEMINI]: 'Gemini',
  [ProviderType.OLLAMA]: 'Ollama',
  [ProviderType.LM_STUDIO]: 'LM Studio',
};

export const DEFAULT_MODELS: Record<ProviderType, string> = {
  [ProviderType.ANTHROPIC]: 'claude-haiku-5-5',
  [ProviderType.OPENAI]: 'gpt-6.1-terra',
  [ProviderType.GEMINI]: GEMINI_TEXT_MODEL,
  [ProviderType.OLLAMA]: 'qwen2.5:7b',
  [ProviderType.LM_STUDIO]: '',
};

/** Lists the models this key or local server offers. Fails if the key is not accepted. */
export async function listModels(type: ProviderType, apiKey = ''): Promise<string[]> {
  const get = async (url: string, headers: Record<string, string> = {}) =>
    requestJson(url, PROVIDER_NAMES[type], { headers });
  const ids = (data: any): string[] => (data?.data ?? []).map((m: any) => m.id);
  switch (type) {
    case ProviderType.ANTHROPIC:
      return ids(await get(`${ANTHROPIC_URL}/models?limit=100`, anthropicHeaders(apiKey)));
    case ProviderType.OPENAI:
      // The list also holds models for sound, pictures and search
      return ids(await get(`${OPENAI_URL}/models`, openaiHeaders(apiKey)))
        .filter((id) => /^gpt-\d/.test(id) && !/audio|realtime|image|transcribe|tts|search|codex|cyber|instruct|pro\b/.test(id))
        .sort()
        .reverse();
    case ProviderType.GEMINI:
      await get('https://generativelanguage.googleapis.com/v1beta/models', { 'x-goog-api-key': apiKey });
      return [GEMINI_TEXT_MODEL];
    case ProviderType.OLLAMA:
      return ((await get('http://localhost:11434/api/tags'))?.models ?? []).map((m: any) => m.name);
    case ProviderType.LM_STUDIO:
      return ids(await get('http://localhost:1234/v1/models'));
  }
}

export function createProvider(type: ProviderType, model: string, apiKey: string): AIProvider | null {
  if (needsKey(type) && !apiKey) return null;
  switch (type) {
    case ProviderType.ANTHROPIC:
      return new AnthropicProvider(apiKey, model);
    case ProviderType.OPENAI:
      return new OpenAIProvider(apiKey, model);
    case ProviderType.GEMINI:
      return new GeminiProvider(apiKey);
    case ProviderType.OLLAMA:
      return new OllamaProvider(model);
    case ProviderType.LM_STUDIO:
      return new LMStudioProvider(model);
  }
}

/** What the learner can do about a failed request. */
export function explainProblem(type: ProviderType, model: string, error: unknown): string {
  const name = PROVIDER_NAMES[type];
  if (type === ProviderType.OLLAMA) return `Check that Ollama is running and the model "${model}" is installed.`;
  if (type === ProviderType.LM_STUDIO) return `Check that the LM Studio server is running and the model "${model}" is loaded.`;
  const status = (error as AIError | undefined)?.status;
  if (status === 401 || status === 403) return `${name} did not accept your key. Check it in the settings.`;
  if (status === 404) return `${name} does not offer the model "${model}" to your key. Choose another one.`;
  if (status === 429) return `${name} refused because of a usage limit or missing credit. Check your ${name} account.`;
  if (status && status >= 500) return `${name} has a problem at the moment. Try again in a few minutes.`;
  return `Check your internet connection and your ${name} account.`;
}
