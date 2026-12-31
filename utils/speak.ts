/** The best German voice on this computer. One that works without internet comes first. */
export function germanVoice(): SpeechSynthesisVoice | undefined {
  const german = (window.speechSynthesis?.getVoices() ?? []).filter((voice) => /^de([-_]|$)/i.test(voice.lang));
  return german.find((voice) => voice.localService) ?? german[0];
}

export function germanUtterance(text: string): SpeechSynthesisUtterance {
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = germanVoice();
  utterance.lang = 'de-DE';
  if (voice) utterance.voice = voice;
  return utterance;
}

/** Reads German aloud. Does nothing where the system has no speech output. */
export function speak(text: string): void {
  window.speechSynthesis?.speak(germanUtterance(text));
}
