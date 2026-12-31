// Hands microphone audio to the app in pieces of 512 samples, the size the voice detector needs.
class Microphone extends AudioWorkletProcessor {
  frame = new Float32Array(512);
  filled = 0;

  process([input]) {
    for (const sample of input[0] ?? []) {
      this.frame[this.filled++] = sample;
      if (this.filled === this.frame.length) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = new Float32Array(512);
        this.filled = 0;
      }
    }
    return true;
  }
}

registerProcessor('microphone', Microphone);
