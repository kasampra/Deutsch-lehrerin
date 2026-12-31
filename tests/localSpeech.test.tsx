import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HearingSettings from '../components/HearingSettings';
import OllamaSetup from '../components/OllamaSetup';
import { LocalLiveClient } from '../services/localLiveClient';
import { createRecogniser, getHearing, installModel, removeModels } from '../services/localSpeech';
import { downloadOllamaModel } from '../services/ollamaSetup';
import { cleanTranscript } from '../services/speechModels';
import { ConnectionState } from '../types';
import { FRAME, SentenceCutter } from '../utils/sentenceCutter';
import { germanVoice } from '../utils/speak';
import { mockBrowser } from './helpers';

vi.mock('../services/modelStore', () => ({ clearModelStore: vi.fn(async () => {}) }));

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe('cutting speech into sentences', () => {
  const push = (cutter: SentenceCutter, count: number, voice: number) => {
    const sentences = [];
    for (let i = 0; i < count; i++) {
      const sentence = cutter.push(new Float32Array(FRAME), voice);
      if (sentence) sentences.push(sentence);
    }
    return sentences;
  };

  it('waits while the learner stops to think, and ends after a longer pause', () => {
    const cutter = new SentenceCutter();
    expect(push(cutter, 30, 0.9)).toHaveLength(0);
    expect(push(cutter, 30, 0.1)).toHaveLength(0); // about one second
    expect(push(cutter, 30, 0.9)).toHaveLength(0);
    expect(push(cutter, 60, 0.1)).toHaveLength(1);
  });

  it('ignores a cough and never passes 30 seconds to the model', () => {
    const cutter = new SentenceCutter();
    push(cutter, 3, 0.9);
    expect(push(cutter, 60, 0.1)).toHaveLength(0);
    const [first] = push(cutter, 1000, 0.9);
    expect(first.length).toBeLessThan(30 * 16000);
  });

  it('keeps the start of the first word', () => {
    const cutter = new SentenceCutter();
    push(cutter, 100, 0.1);
    push(cutter, 20, 0.9);
    const [sentence] = push(cutter, 60, 0.1);
    expect(sentence.length).toBeGreaterThan((20 + 38) * FRAME);
  });
});

describe('what the model writes for noise', () => {
  it.each(['[Musik]', ' (Applaus) ', 'Untertitel der Amara.org-Community', '...', '*hustet*'])('drops %s', (text) => {
    expect(cleanTranscript(text)).toBe('');
  });
  it('keeps real speech', () => {
    expect(cleanTranscript(' Ich schaue Filme mit Untertiteln. ')).toBe('Ich schaue Filme mit Untertiteln.');
  });
});

describe('listening on this computer', () => {
  let workers: any[];
  let recognisers: any[];

  beforeEach(async () => {
    localStorage.clear();
    recognisers = mockBrowser();
    workers = [];
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('Worker', function (this: any) {
      this.postMessage = vi.fn();
      this.terminate = vi.fn();
      this.reply = (data: any) => this.onmessage({ data });
      workers.push(this);
    });
    vi.stubGlobal('AudioContext', function (this: any) {
      this.audioWorklet = { addModule: async () => {} };
      this.createMediaStreamSource = () => ({ connect: () => {} });
      this.resume = async () => {};
      this.close = async () => {};
    });
    vi.stubGlobal('AudioWorkletNode', function (this: any) { this.port = {}; });
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [] })) },
    });
    await removeModels();
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  const install = async () => {
    const done = installModel('base', () => {});
    await settle();
    workers.at(-1).reply({ type: 'ready' });
    await done;
  };

  it('uses the model only after it has fully arrived', async () => {
    const done = installModel('base', () => {});
    await settle();
    expect(workers[0].postMessage).toHaveBeenCalledWith({ type: 'load', model: 'base', download: true }, []);
    expect(getHearing()).toBe('browser');
    workers[0].reply({ type: 'ready' });
    await done;
    expect(getHearing()).toBe('base');
  });

  it('keeps the browser service when the download fails, and says why nothing changed', async () => {
    render(<HearingSettings onChange={() => {}} />);
    fireEvent.click(screen.getByText('Quick'));
    await settle();
    act(() => workers[0].reply({ type: 'progress', loaded: 20_000_000, total: 80_000_000 }));
    expect(screen.getByRole('status').textContent).toBe('Downloading: 20 of 80 MB');
    act(() => workers[0].reply({ type: 'error', message: 'network' }));
    await settle();
    expect(screen.getByRole('alert').textContent).toContain('did not finish');
    expect(getHearing()).toBe('browser');
  });

  it('lets the learner cancel', async () => {
    render(<HearingSettings onChange={() => {}} />);
    fireEvent.click(screen.getByText('Careful'));
    await settle();
    fireEvent.click(screen.getByText('Cancel'));
    await settle();
    expect(workers[0].terminate).toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Careful')).toBeTruthy();
  });

  it('never fetches anything when a lesson loads the model', async () => {
    localStorage.setItem('deutsch_lehrerin_hearing', 'small');
    createRecogniser().prepare().catch(() => {}); // never finishes in this test
    expect(workers[0].postMessage).toHaveBeenCalledWith({ type: 'load', model: 'small', download: false }, []);
  });

  it('does not write down the teacher\'s own voice', async () => {
    await install();
    const spoken: any[] = [];
    window.speechSynthesis.speak = ((u: any) => spoken.push(u)) as any;
    const heard: string[] = [];
    const client = new LocalLiveClient(
      { chat: async () => 'Gut!', generateFeedback: vi.fn() } as any,
      '',
      { onStateChange: () => {}, onTranscription: (item) => heard.push(item.text), onAudioLevel: () => {} },
    );
    await client.connect();
    await settle();
    expect(recognisers).toHaveLength(0);
    workers[0].postMessage.mockClear();
    spoken[0].onstart();
    expect(workers[0].postMessage).toHaveBeenCalledWith({ type: 'forget' }, []);
    spoken[0].onend();
    act(() => workers[0].reply({ type: 'text', text: 'Ich habe gegangen' }));
    await settle();
    expect(heard).toContain('Ich habe gegangen');
    await client.disconnect();
  });

  it('tells the learner when the downloaded model no longer loads', async () => {
    localStorage.setItem('deutsch_lehrerin_hearing', 'base');
    const states: any[] = [];
    const client = new LocalLiveClient({} as any, '', {
      onStateChange: (...state) => states.push(state), onTranscription: () => {}, onAudioLevel: () => {},
    });
    const connecting = client.connect();
    workers[0].reply({ type: 'error', message: 'missing file' });
    await connecting;
    expect(states.at(-1)).toEqual([ConnectionState.ERROR, expect.stringContaining('install it again')]);
  });

  it('says so where the window has no microphone', () => {
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined });
    render(<HearingSettings onChange={() => {}} />);
    expect(screen.getByText(/cannot use the microphone/)).toBeTruthy();
  });
});

describe('German voice', () => {
  it('prefers one that works without internet', () => {
    mockBrowser();
    const voices = [
      { name: 'English', lang: 'en-US', localService: true },
      { name: 'Online', lang: 'de-DE', localService: false },
      { name: 'Anna', lang: 'de_DE', localService: true },
    ];
    window.speechSynthesis.getVoices = () => voices as any;
    expect(germanVoice()?.name).toBe('Anna');
  });
});

describe('Ollama download', () => {
  const answer = (...lines: object[]) =>
    vi.stubGlobal('fetch', vi.fn(async () => new Response(lines.map((line) => JSON.stringify(line)).join('\n'))));
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('adds up the parts and finishes', async () => {
    answer(
      { status: 'pulling manifest' },
      { status: 'pulling a', digest: 'a', total: 100, completed: 100 },
      { status: 'pulling b', digest: 'b', total: 50, completed: 10 },
      { status: 'success' },
    );
    const progress = vi.fn();
    await downloadOllamaModel('m', progress, new AbortController().signal);
    expect(progress).toHaveBeenLastCalledWith(110, 150);
  });

  it('is not finished when Ollama reports an error or stops half way', async () => {
    answer({ status: 'pulling a', digest: 'a', total: 100, completed: 5 }, { error: 'no space left' });
    await expect(downloadOllamaModel('m', () => {}, new AbortController().signal)).rejects.toThrow('no space left');
    answer({ status: 'pulling a', digest: 'a', total: 100, completed: 5 });
    await expect(downloadOllamaModel('m', () => {}, new AbortController().signal)).rejects.toThrow('stopped early');
  });

  it('shows how to install Ollama, or offers the model once it runs', async () => {
    const onInstalled = vi.fn();
    const { rerender } = render(<OllamaSetup running={false} onInstalled={onInstalled} />);
    expect(screen.getByText('Install Ollama').getAttribute('href')).toBe('https://ollama.com/download');
    answer({ status: 'success' });
    rerender(<OllamaSetup running onInstalled={onInstalled} />);
    fireEvent.click(screen.getByText(/^Download/));
    await settle();
    expect(onInstalled).toHaveBeenCalledWith('qwen2.5:7b');
  });
});
