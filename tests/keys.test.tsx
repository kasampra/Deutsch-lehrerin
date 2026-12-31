import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { AIError, AnthropicProvider, createProvider, explainProblem, listModels, OpenAIProvider } from '../services/aiProvider';
import { loadKey, saveKey } from '../services/keyStore';
import { ProviderType } from '../types';
import { exportSovereignData } from '../utils/progressUtils';
import { goodReport, mockBrowser, speech } from './helpers';

const desktop = vi.hoisted(() => ({ on: false, invoke: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => desktop.on, invoke: desktop.invoke }));

type Call = { url: string; headers: Record<string, string>; body: any };
let calls: Call[];
let respond: (call: Call) => { status?: number; json?: unknown };

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  desktop.on = false;
  desktop.invoke.mockReset();
  calls = [];
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  global.fetch = vi.fn(async (url: string, init: any = {}) => {
    const call = { url, headers: init.headers ?? {}, body: init.body && JSON.parse(init.body) };
    calls.push(call);
    const { status = 200, json = {} } = respond(call);
    return { ok: status < 400, status, statusText: '', json: async () => json };
  }) as any;
});
afterEach(cleanup);

const history = [{ role: 'assistant' as const, content: 'Hallo!' }];
const transcript = [{ speaker: 'user' as const, text: 'Hallo', isComplete: true, timestamp: 1 }];

describe('Claude', () => {
  const claude = new AnthropicProvider('sk-test', 'claude-test');

  it('sends the lesson with the learner speaking first, and reads only text', async () => {
    respond = () => ({ json: { content: [{ type: 'thinking', thinking: 'x' }, { type: 'text', text: 'Schön!' }] } });
    expect(await claude.chat('Guten Morgen', 'Du bist Frau Müller', history)).toBe('Schön!');
    const [{ url, headers, body }] = calls;
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    expect(headers['x-api-key']).toBe('sk-test');
    expect(body.system).toBe('Du bist Frau Müller');
    expect(body.messages.map((m: any) => m.role)).toEqual(['user', 'assistant', 'user']);
  });

  it('returns a checked report', async () => {
    respond = () => ({ json: { content: [{ type: 'text', text: JSON.stringify(goodReport) }] } });
    expect((await claude.generateFeedback(transcript)).grammar.score).toBe(6);
  });

  it('treats an empty answer as a failure', async () => {
    respond = () => ({ json: { content: [], stop_reason: 'refusal' } });
    await expect(claude.chat('Hallo', '', [])).rejects.toThrow('empty answer');
  });
});

describe('OpenAI', () => {
  it('sends the lesson and returns a checked report', async () => {
    const openai = new OpenAIProvider('sk-test', 'gpt-test');
    respond = () => ({ json: { choices: [{ message: { content: JSON.stringify(goodReport) } }] } });
    expect((await openai.generateFeedback(transcript)).generalSummary).toBe('Gute Arbeit!');
    expect(calls[0].url).toBe('https://api.openai.com/v1/chat/completions');
    expect(calls[0].headers.Authorization).toBe('Bearer sk-test');
  });

  it('offers only models that can hold a conversation', async () => {
    const ids = ['gpt-6-luna', 'gpt-6.1-terra', 'gpt-realtime-2', 'gpt-4o-transcribe', 'gpt-5.5-pro', 'dall-e-3', 'text-embedding-3-small'];
    respond = () => ({ json: { data: ids.map((id) => ({ id })) } });
    expect(await listModels(ProviderType.OPENAI, 'k')).toEqual(['gpt-6.1-terra', 'gpt-6-luna']);
  });
});

it('explains what the learner can do', () => {
  const say = (status?: number) => explainProblem(ProviderType.OPENAI, 'm', status ? new AIError('x', status) : new TypeError());
  expect(say(401)).toContain('did not accept your key');
  expect(say(429)).toContain('missing credit');
  expect(say(503)).toContain('Try again in a few minutes');
  expect(say()).toContain('internet connection');
});

it('needs a key for online providers', () => {
  expect(createProvider(ProviderType.ANTHROPIC, 'm', '')).toBeNull();
  expect(createProvider(ProviderType.OLLAMA, 'm', '')).not.toBeNull();
});

describe('where keys are kept', () => {
  it('forgets a key with the tab unless the learner chooses to keep it', async () => {
    await saveKey(ProviderType.OPENAI, 'secret-1', false);
    expect(JSON.stringify(localStorage)).not.toContain('secret-1');
    expect(await loadKey(ProviderType.OPENAI)).toBe('secret-1');
    await saveKey(ProviderType.OPENAI, 'secret-2', true);
    sessionStorage.clear();
    expect(await loadKey(ProviderType.OPENAI)).toBe('secret-2');
  });

  it('never puts a key in a backup', async () => {
    await saveKey(ProviderType.ANTHROPIC, 'secret-3', true);
    expect(exportSovereignData()).not.toContain('secret-3');
  });

  it('uses the password store on the desktop, and moves an old Gemini key into it', async () => {
    desktop.on = true;
    desktop.invoke.mockResolvedValue('old-key');
    localStorage.setItem('deutsch_lehrerin_gemini_api_key', 'old-key');
    expect(await loadKey(ProviderType.GEMINI)).toBe('old-key');
    expect(desktop.invoke).toHaveBeenCalledWith('set_api_key', { provider: 'GEMINI', key: 'old-key' });
    expect(JSON.stringify(localStorage)).not.toContain('old-key');
  });

  it('keeps the old key if the password store refuses it', async () => {
    desktop.on = true;
    desktop.invoke.mockRejectedValue(new Error('locked'));
    localStorage.setItem('deutsch_lehrerin_gemini_api_key', 'old-key');
    await expect(loadKey(ProviderType.GEMINI)).rejects.toThrow();
    expect(localStorage.getItem('deutsch_lehrerin_gemini_api_key')).toBe('old-key');
  });
});

describe('the settings screen', () => {
  let recognisers: any[];
  beforeEach(() => {
    localStorage.setItem('deutsch_lehrerin_visited', 'true');
    recognisers = mockBrowser();
    respond = ({ url, headers }) => {
      if (url.includes('anthropic') && headers['x-api-key'] !== 'good') return { status: 401 };
      if (url.endsWith('/messages')) return { json: { content: [{ type: 'text', text: 'Schön!' }] } };
      return { json: { data: [{ id: 'claude-haiku-5-5' }, { id: 'claude-other' }] } };
    };
  });
  const flush = () => act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); });
  const click = async (name: string | RegExp) => {
    await act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
    await flush();
  };
  const enter = async (key: string) => {
    fireEvent.change(screen.getByLabelText(/API key/), { target: { value: key } });
    await click('Save');
  };
  const open = async (provider: ProviderType) => {
    localStorage.setItem('deutsch_lehrerin_provider', provider);
    render(<App />);
    await flush();
  };

  it('checks a key, saves only a good one, and holds a lesson with it', async () => {
    await open(ProviderType.ANTHROPIC);
    await enter('bad');
    expect(screen.getByRole('alert')).toHaveTextContent('did not accept your key');
    expect(await loadKey(ProviderType.ANTHROPIC)).toBe('');
    await enter('good');
    expect(screen.getByText(/Your Claude key is ready/)).toBeInTheDocument();
    await click(/Start: Freies/);
    await act(async () => recognisers.at(-1).onresult(speech('Guten Tag')));
    await flush();
    expect(screen.getByText('Schön!')).toBeInTheDocument();
  });

  it('never sends one company\'s key to another', async () => {
    await saveKey(ProviderType.ANTHROPIC, 'good', false);
    await open(ProviderType.ANTHROPIC);
    for (const name of [/^🌐/, /^☁️/, /^✳️/, /^🦙/]) await click(name);
    expect(calls.filter((c) => JSON.stringify(c.headers).includes('good')).length).toBeGreaterThan(0);
    for (const c of calls) {
      if (!c.url.startsWith('https://api.anthropic.com/')) expect(JSON.stringify(c.headers)).not.toContain('good');
    }
  });

  it('asks for a key instead of starting without one', async () => {
    await open(ProviderType.OPENAI);
    await click(/Start: Freies/);
    expect(screen.getByRole('alert')).toHaveTextContent('Add your OpenAI key');
  });

  it('removes a key', async () => {
    await saveKey(ProviderType.ANTHROPIC, 'good', true);
    await open(ProviderType.ANTHROPIC);
    await click('Remove key');
    expect(await loadKey(ProviderType.ANTHROPIC)).toBe('');
    expect(screen.getByLabelText('Claude API key')).toBeInTheDocument();
  });
});
