export type SpeechModel = 'base' | 'small';

/** Pinned, so everybody gets the files that were tested. Sizes include the voice detector. */
export const SPEECH_MODELS: Record<SpeechModel, { repo: string; revision: string; label: string; size: string }> = {
  base: {
    repo: 'onnx-community/whisper-base',
    revision: '27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c',
    label: 'Quick',
    size: '80 MB',
  },
  small: {
    repo: 'onnx-community/whisper-small',
    revision: '36050c46d777d46dc4b5f43f6d90574fc38f8732',
    label: 'Careful',
    size: '255 MB',
  },
};

export const VOICE_DETECTOR = {
  repo: 'onnx-community/silero-vad',
  revision: 'e71cae966052b992a7eca6b17738916ce0eca4ec',
};

export type WorkerRequest =
  | { type: 'load'; model: SpeechModel; download: boolean }
  | { type: 'audio'; frame: Float32Array }
  | { type: 'forget' };

export type WorkerReply =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready' }
  | { type: 'speech' }
  | { type: 'text'; text: string }
  | { type: 'error'; message: string };

/** Whisper was trained on subtitles. For noise it sometimes writes "[Musik]" or a subtitle credit. */
export function cleanTranscript(text: string): string {
  const spoken = text.replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ').replace(/\s+/g, ' ').trim();
  return /^(untertitel|copyright)\b|amara\.org/i.test(spoken) || !/\p{L}|\p{N}/u.test(spoken) ? '' : spoken;
}
