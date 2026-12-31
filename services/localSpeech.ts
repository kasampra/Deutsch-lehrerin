import { clearModelStore } from './modelStore';
import { SpeechModel, WorkerReply, WorkerRequest } from './speechModels';

export type Hearing = SpeechModel | 'browser';

const SETTING = 'deutsch_lehrerin_hearing';

const browserRecogniser = () => (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export const browserCanHear = (): boolean => !!browserRecogniser();

/** Some app windows, and pages opened over plain http from another computer, get no microphone. */
export const microphoneAvailable = (): boolean => !!navigator.mediaDevices?.getUserMedia;

/** Who listens: a downloaded model, the browser's service, or nobody yet. */
export function getHearing(): Hearing | null {
  const saved = localStorage.getItem(SETTING);
  if (saved === 'base' || saved === 'small') return saved;
  return browserCanHear() ? 'browser' : null;
}

let worker: Worker | null = null;
let ready: { model: SpeechModel; promise: Promise<void> } | null = null;
let giveUp: ((error: Error) => void) | null = null;
let onProgress: ((loaded: number, total: number) => void) | null = null;
let active: LocalRecogniser | null = null;

const send = (request: WorkerRequest, transfer: Transferable[] = []) => worker!.postMessage(request, transfer);

function stopWorker(reason = 'stopped') {
  worker?.terminate();
  worker = null;
  ready = null;
  giveUp?.(new Error(reason));
  giveUp = null;
}

function prepare(model: SpeechModel, download: boolean): Promise<void> {
  if (ready?.model === model) return ready.promise;
  stopWorker();
  const mine = new Worker(new URL('./speechWorker.ts', import.meta.url), { type: 'module' });
  worker = mine;
  const promise = new Promise<void>((resolve, reject) => {
    let loading = true;
    giveUp = reject;
    const fail = (message: string) => {
      console.error('Local speech recognition failed:', message);
      if (loading) {
        stopWorker(message);
      } else {
        active?.fail('local-speech');
      }
    };
    mine.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      if (data.type === 'progress') onProgress?.(data.loaded, data.total);
      else if (data.type === 'ready') { loading = false; giveUp = null; resolve(); }
      else if (data.type === 'error') fail(data.message);
      else active?.receive(data);
    };
    mine.onerror = (event) => fail(event.message);
  });
  ready = { model, promise };
  send({ type: 'load', model, download });
  return promise;
}

/** Downloads a model once and uses it from then on. Files that already arrived are not fetched again. */
export async function installModel(model: SpeechModel, progress: (loaded: number, total: number) => void): Promise<void> {
  onProgress = progress;
  try {
    // Ask the browser not to clear the model when the disk gets full
    await navigator.storage?.persist?.();
    await prepare(model, true);
    localStorage.setItem(SETTING, model);
  } finally {
    onProgress = null;
  }
}

export function cancelInstall() {
  stopWorker('cancelled');
}

export async function removeModels(): Promise<void> {
  stopWorker();
  localStorage.removeItem(SETTING);
  await clearModelStore();
}

/** Behaves like the browser's SpeechRecognition, as far as this app uses it. */
class LocalRecogniser {
  lang = 'de-DE';
  continuous = false;
  interimResults = false;
  onresult: ((event: any) => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  private stream: MediaStream | null = null;
  private audio: AudioContext | null = null;
  private running = false;
  private isMuted = false;

  constructor(private model: SpeechModel) {}

  /** While the teacher speaks, her voice must not be written down as the learner's. */
  set muted(muted: boolean) {
    this.isMuted = muted;
    if (muted && active === this) send({ type: 'forget' });
  }

  /** Loads the model, which takes a few seconds the first time. */
  prepare(): Promise<void> {
    return prepare(this.model, false);
  }

  async start() {
    if (this.running) return;
    this.running = true;
    active = this;
    if (!microphoneAvailable()) return this.fail('no-microphone');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      this.stream = stream;
      if (!this.running) return this.release();
      await this.prepare();
      this.audio = new AudioContext({ sampleRate: 16000 });
      await this.audio.audioWorklet.addModule('/microphone.js');
      if (!this.running) return this.release();
      send({ type: 'forget' });
      const microphone = new AudioWorkletNode(this.audio, 'microphone');
      microphone.port.onmessage = ({ data }) => {
        if (this.running && !this.isMuted) send({ type: 'audio', frame: data }, [data.buffer]);
      };
      this.audio.createMediaStreamSource(stream).connect(microphone);
      await this.audio.resume();
    } catch (error: any) {
      console.error('Could not start listening:', error);
      const known: Record<string, string> = { NotAllowedError: 'not-allowed', NotFoundError: 'audio-capture' };
      this.fail(known[error?.name] ?? 'local-speech');
    }
  }

  stop() {
    if (!this.running) return;
    this.release();
    this.onend?.();
  }

  receive(message: Extract<WorkerReply, { type: 'speech' | 'text' }>) {
    if (!this.running) return;
    if (message.type === 'speech') {
      if (this.interimResults) this.result('…', false);
      return;
    }
    if (message.text) this.result(message.text, true);
    if (!this.continuous) {
      if (!message.text) this.onerror?.({ error: 'no-speech' });
      this.stop();
    }
  }

  fail(error: string) {
    if (!this.running) return;
    this.release();
    this.onerror?.({ error });
    this.onend?.();
  }

  private result(transcript: string, isFinal: boolean) {
    this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript }], { isFinal })] });
  }

  private release() {
    this.running = false;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    void this.audio?.close();
    this.audio = null;
    if (active === this) active = null;
  }
}

/** The recogniser the learner chose, or null if nothing can listen yet. */
export function createRecogniser(): any | null {
  const hearing = getHearing();
  if (!hearing) return null;
  if (hearing === 'browser') return new (browserRecogniser())();
  return new LocalRecogniser(hearing);
}
