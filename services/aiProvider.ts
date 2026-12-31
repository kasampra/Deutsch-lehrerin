import { GoogleGenAI } from '@google/genai';
import { FeedbackReport, TranscriptionItem } from '../types';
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

async function postJson(url: string, body: unknown, name: string): Promise<any> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${name} error: ${response.status} ${response.statusText}`);
  return response.json();
}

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

export class LMStudioProvider implements AIProvider {
  constructor(private model: string, private baseUrl: string = 'http://localhost:1234/v1') {}

  private async complete(messages: { role: string; content: string }[]): Promise<string> {
    const data = await postJson(
      `${this.baseUrl}/chat/completions`,
      { model: this.model, messages, temperature: 0.7 },
      'LM Studio',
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
