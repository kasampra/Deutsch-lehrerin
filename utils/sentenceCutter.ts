export const SAMPLE_RATE = 16000;
/** The voice detector only accepts pieces of exactly this length (32 ms). */
export const FRAME = 512;

const seconds = (s: number) => Math.round((s * SAMPLE_RATE) / FRAME);
const STARTS_AT = 0.5;
const CONTINUES_AT = 0.35;
const LEAD_IN = seconds(0.4);
// Learners stop to think in the middle of a sentence
const PAUSE = seconds(1.2);
const SHORTEST = seconds(0.25);
// The speech model hears at most 30 seconds at a time
const LONGEST = seconds(28);

/** Cuts a stream of microphone audio into spoken sentences. */
export class SentenceCutter {
  private frames: Float32Array[] = [];
  private speaking = false;
  private voiced = 0;
  private silent = 0;

  constructor(private onStart: () => void = () => {}) {}

  /** Takes one frame and how likely it is to hold a voice. Returns the audio once a sentence is over. */
  push(frame: Float32Array, voice: number): Float32Array | null {
    this.frames.push(frame);
    if (!this.speaking) {
      if (voice < STARTS_AT) {
        if (this.frames.length > LEAD_IN) this.frames.shift();
        return null;
      }
      this.speaking = true;
      this.onStart();
    }
    if (voice >= CONTINUES_AT) {
      this.voiced++;
      this.silent = 0;
    } else {
      this.silent++;
    }
    return this.silent >= PAUSE || this.frames.length >= LONGEST ? this.finish() : null;
  }

  /** Ends the sentence now. Returns null if nobody really spoke. */
  finish(): Float32Array | null {
    const { frames, voiced } = this;
    this.reset();
    if (voiced < SHORTEST) return null;
    const audio = new Float32Array(frames.length * FRAME);
    frames.forEach((frame, i) => audio.set(frame, i * FRAME));
    return audio;
  }

  reset() {
    this.frames = [];
    this.speaking = false;
    this.voiced = 0;
    this.silent = 0;
  }
}
