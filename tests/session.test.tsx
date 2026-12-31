// One regression test for each fault found in the review before v0.2.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { getProgress } from '../utils/progressUtils';
import { goodReport, mockBrowser, speech } from './helpers';

let recognisers: any[];
let ollama: { chat: any; report: any };

const exercises = JSON.stringify([{ german: 'Ich bin gegangen.', english: 'I went.', focus: 'Perfekt' }]);

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('deutsch_lehrerin_visited', 'true');
  localStorage.setItem('deutsch_lehrerin_provider', 'OLLAMA');
  recognisers = mockBrowser();
  ollama = { chat: vi.fn(async () => 'Schön!'), report: vi.fn(async () => JSON.stringify(goodReport)) };
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  global.fetch = vi.fn(async (url: string, init?: any) => {
    const reply = (body: unknown) => ({ ok: true, json: async () => body });
    if (url.endsWith('/api/tags')) return reply({ models: [{ name: 'qwen2.5:7b' }] });
    if (url.endsWith('/api/generate')) return reply({ response: await ollama.report() });
    const request = JSON.parse(init.body);
    if (request.messages[0].content.includes('exercise generator')) return reply({ message: { content: exercises } });
    return reply({ message: { content: await ollama.chat(request) } });
  }) as any;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const flush = () => act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); });
const click = async (name: string | RegExp) => {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
  await flush();
};
const mic = () => recognisers.at(-1);
const say = async (text: string) => { await act(async () => mic().onresult(speech(text))); await flush(); };
const begin = async () => { render(<App />); await flush(); await click(/Start: Freies/); };

describe('a spoken lesson', () => {
  it('gives the AI the teacher role and the learner\'s sentence', async () => {
    await begin();
    await say('Ich habe gegangen');
    const { messages } = ollama.chat.mock.calls[0][0];
    expect(messages[0].content).toContain('Frau Müller');
    expect(messages[0].content).toContain('[Korrektur:');
    expect(messages.at(-1).content).toBe('Ich habe gegangen');
  });

  it('tells the learner when the AI does not answer, and lets them retry', async () => {
    ollama.chat.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await begin();
    await say('Hallo');
    expect(screen.getByRole('alert')).toHaveTextContent('Check that Ollama is running');
    await say('Hallo');
    expect(screen.getByText('Schön!')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('stops asking for the microphone once it is blocked', async () => {
    await begin();
    const starts = mic().start.mock.calls.length;
    await act(async () => { mic().onerror({ error: 'not-allowed' }); mic().onend(); mic().onend(); });
    expect(mic().start.mock.calls.length).toBe(starts);
    expect(screen.getByText(/Microphone access is blocked/)).toBeInTheDocument();
  });

  it('does not end when an ordinary sentence contains "stop"', async () => {
    await begin();
    await say('Der Bus stoppt vor meinem Haus');
    expect(ollama.chat).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Ich erstelle jetzt deinen Bericht/)).not.toBeInTheDocument();
  });

  it('keeps the report on screen until the learner starts training', async () => {
    await begin();
    await say('Ich lerne Deutsch');
    await click('End Session');
    expect(screen.getByText('Gute Arbeit!')).toBeInTheDocument();
    expect(screen.queryByText(/pronunciation/i)).not.toBeInTheDocument();
    await click('Practise your weak points');
    expect(screen.getByText('Ich bin gegangen.')).toBeInTheDocument();
  });

  it('saves the session and says so when the report fails', async () => {
    ollama.report.mockResolvedValue('{"grammar":{}}');
    await begin();
    await say('Ich lerne Deutsch');
    await click('End Session');
    expect(screen.getByRole('alert')).toHaveTextContent('Your session was saved');
    expect(getProgress().sessions).toHaveLength(1);
  });

  it('saves one session when the 15 minutes run out', async () => {
    vi.useFakeTimers();
    await begin();
    await say('Ich lerne Deutsch');
    for (let i = 0; i < 905; i++) await act(async () => { vi.advanceTimersByTime(1000); });
    await flush();
    expect(getProgress().sessions).toHaveLength(1);
    expect(ollama.report).toHaveBeenCalledTimes(1);
  });
});

it('never invents a letter explanation when no AI is connected', async () => {
  localStorage.setItem('deutsch_lehrerin_provider', 'GEMINI');
  render(<App />);
  await click(/Briefkasten/);
  fireEvent.change(screen.getByLabelText('German letter text'), { target: { value: 'Kündigung. Widerspruch bis 5. Januar.' } });
  await click(/Explain This Letter/);
  expect(screen.getByRole('alert')).toHaveTextContent('No AI is connected');
  expect(screen.queryByText(/What You Must Do/)).not.toBeInTheDocument();
});
