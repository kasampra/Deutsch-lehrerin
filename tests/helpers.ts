import { vi } from 'vitest';

/** Stand-ins for the browser's speech features. Returns every recogniser the app creates. */
export function mockBrowser() {
  const recognisers: any[] = [];
  Object.assign(window, {
    SpeechRecognition: function (this: any) {
      this.start = vi.fn();
      this.stop = vi.fn();
      recognisers.push(this);
    },
    SpeechSynthesisUtterance: function (this: any, text: string) {
      this.text = text;
    },
    speechSynthesis: {
      speak: (u: any) => { u.onstart?.(); u.onend?.(); },
      cancel: vi.fn(),
      getVoices: () => [],
    },
  });
  HTMLCanvasElement.prototype.getContext = (() => null) as any;
  window.alert = vi.fn();
  return recognisers;
}

export const speech = (transcript: string) => ({
  resultIndex: 0,
  results: [Object.assign([{ transcript }], { isFinal: true })],
});

export const goodReport = {
  grammar: { score: 6, strengths: ['Wortstellung'], areasForImprovement: ['Perfekt'], actionableTips: ['Perfekt mit sein üben'] },
  vocabulary: { score: 7, strengths: [], areasForImprovement: [], actionableTips: [] },
  generalSummary: 'Gute Arbeit!',
};
