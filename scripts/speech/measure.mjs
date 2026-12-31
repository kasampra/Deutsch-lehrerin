// Which speech model hears German best, and does it keep a learner's mistakes or tidy them away?
import { readFileSync } from 'node:fs';
import { pipeline } from '@huggingface/transformers';

const dir = process.argv[2];
const sentences = JSON.parse(readFileSync(new URL('./sentences.json', import.meta.url), 'utf8'));
const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim();

/** 16-bit mono WAV to 16 kHz samples. */
function readWav(path) {
  const file = readFileSync(path);
  const rate = file.readUInt32LE(24);
  const start = file.indexOf('data') + 8;
  const input = new Int16Array(file.buffer.slice(file.byteOffset + start, file.byteOffset + file.length - ((file.length - start) % 2)));
  const output = new Float32Array(Math.floor((input.length * 16000) / rate));
  for (let i = 0; i < output.length; i++) {
    const at = (i * rate) / 16000;
    const left = Math.floor(at);
    const right = Math.min(left + 1, input.length - 1);
    output[i] = (input[left] + (input[right] - input[left]) * (at - left)) / 32768;
  }
  return output;
}

for (const [model, dtype] of [
  ['onnx-community/whisper-base', 'q8'],
  ['onnx-community/whisper-base', { encoder_model: 'fp32', decoder_model_merged: 'q8' }],
  ['onnx-community/whisper-small', 'q8'],
]) {
  const listen = await pipeline('automatic-speech-recognition', model, { dtype });
  let same = 0;
  let kept = 0;
  let ms = 0;
  console.log(`\n## ${model} ${JSON.stringify(dtype)}`);
  for (const [i, { text, mistake }] of sentences.entries()) {
    const from = Date.now();
    const heard = (await listen(readWav(`${dir}/${i}.wav`), { language: 'german', task: 'transcribe' })).text.trim();
    ms += Date.now() - from;
    if (plain(heard) === plain(text)) same++;
    if (mistake && plain(heard).includes(plain(mistake))) kept++;
    console.log(plain(heard) === plain(text) ? 'same' : 'DIFF', '|', text, '|', heard);
  }
  console.log(`exact ${same}/${sentences.length}, mistakes kept ${kept}/${sentences.filter((s) => s.mistake).length}, average ${Math.round(ms / sentences.length)} ms`);
  await listen.dispose();
}
