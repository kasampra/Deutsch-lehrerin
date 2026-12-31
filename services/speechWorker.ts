// Turns the learner's voice into text, on this computer. Runs beside the page so the page stays smooth.
import { AutoModel, env, pipeline, Tensor } from '@huggingface/transformers';
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url';
import { SAMPLE_RATE, SentenceCutter } from '../utils/sentenceCutter';
import { modelStore } from './modelStore';
import { cleanTranscript, SPEECH_MODELS, SpeechModel, VOICE_DETECTOR, WorkerRequest, WorkerReply } from './speechModels';

env.useCustomCache = true;
env.customCache = modelStore;
env.allowLocalModels = false;
// Serve the engine from the app itself. The library would fetch it from a public server.
env.useWasmCache = false;
env.backends.onnx.wasm!.wasmPaths = { wasm, mjs };

const online = env.fetch;
const reply = (message: WorkerReply) => postMessage(message);

let detector: any;
let listener: any;
let state: any;
const cutter = new SentenceCutter(() => reply({ type: 'speech' }));

function forget() {
  cutter.reset();
  state = new Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
}

async function load(model: SpeechModel, download: boolean) {
  // During lessons nothing may be fetched, so a missing file is an error and not a surprise download
  env.fetch = download ? online : async () => new Response(null, { status: 404 });
  const { repo, revision } = SPEECH_MODELS[model];
  detector = await AutoModel.from_pretrained(VOICE_DETECTOR.repo, {
    revision: VOICE_DETECTOR.revision,
    config: { model_type: 'custom' } as any,
    dtype: 'fp32',
    device: 'wasm',
  });
  listener = await pipeline('automatic-speech-recognition', repo, {
    revision,
    dtype: 'q8',
    device: 'wasm',
    progress_callback: (event: any) => {
      if (event.status === 'progress_total') reply({ type: 'progress', loaded: event.loaded, total: event.total });
    },
  });
  // The first run is slow. Do it now and not after the learner's first sentence.
  await listener(new Float32Array(SAMPLE_RATE), { language: 'german', task: 'transcribe', max_new_tokens: 1 });
  forget();
  reply({ type: 'ready' });
}

async function hear(frame: Float32Array) {
  const { output, stateN } = await detector({
    input: new Tensor('float32', frame, [1, frame.length]),
    sr: new Tensor('int64', [BigInt(SAMPLE_RATE)], []),
    state,
  });
  state = stateN;
  await write(cutter.push(frame, output.data[0]));
}

async function write(sentence: Float32Array | null) {
  if (!sentence) return;
  const from = performance.now();
  const { text } = await listener(sentence, { language: 'german', task: 'transcribe' });
  const seconds = (ms: number) => (ms / 1000).toFixed(1);
  console.debug(`Understood ${seconds((sentence.length / SAMPLE_RATE) * 1000)} s of speech in ${seconds(performance.now() - from)} s`);
  reply({ type: 'text', text: cleanTranscript(text) });
}

const handle: { [K in WorkerRequest['type']]: (request: Extract<WorkerRequest, { type: K }>) => unknown } = {
  load: ({ model, download }) => load(model, download),
  audio: ({ frame }) => hear(frame),
  forget,
};

// One at a time and in order
let queue: Promise<unknown> = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
  queue = queue
    .then(() => (handle[data.type] as (request: WorkerRequest) => unknown)(data))
    .catch((error) => reply({ type: 'error', message: error?.message ?? String(error) }));
};
