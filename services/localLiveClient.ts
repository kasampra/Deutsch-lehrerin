import { ConnectionState, TranscriptionItem } from "../types";
import { AIProvider } from "./aiProvider";
import { createRecogniser } from "./localSpeech";
import { germanUtterance } from "../utils/speak";

export function sanitizeTTS(text: string): string {
  const correctionMatch = text.match(/\[Korrektur:\s*['"`]?(.*?)['"`]?\s*->\s*['"`]?(.*?)['"`]?\s*\|\s*(.*?)\]/i);
  let cleaned = text;
  if (correctionMatch) {
    const [, , correct] = correctionMatch;
    cleaned = text.replace(correctionMatch[0], `Merke: ${correct}. `).trim();
  }
  return cleaned.replace(/[*#_`]/g, '').trim();
}

const STOP_COMMANDS = ['stop', 'stopp', 'ende', 'ich bin fertig', 'tschüss', 'auf wiedersehen'];

/** True only when the whole utterance is a goodbye, so "Der Bus stoppt hier" is not. */
export function isStopCommand(text: string): boolean {
  const spoken = text.toLowerCase().replace(/[.,!?]/g, '').replace(/\s+/g, ' ').trim();
  const withoutOpener = spoken.replace(/^((okay|ok|gut|so|danke|vielen dank) )+/, '');
  return STOP_COMMANDS.includes(withoutOpener);
}

export class LocalLiveClient {
  private recognition: any | null = null;
  private synthesis: SpeechSynthesis | undefined = window.speechSynthesis;
  private isConnected: boolean = false;
  private isAISpeaking: boolean = false;
  private conversationHistory: { role: 'user' | 'assistant', content: string }[] = [];

  constructor(
    private provider: AIProvider,
    private systemInstruction: string,
    private callbacks: {
      onStateChange: (state: ConnectionState, errorMessage?: string) => void;
      onTranscription: (item: TranscriptionItem) => void;
      onAudioLevel: (level: number, source: 'user' | 'ai') => void;
      /** The AI gave no answer. The session stays open so the learner can retry. */
      onAIProblem?: (error: unknown) => void;
      onAutoStop?: () => void;
    }
  ) {
    this.recognition = createRecogniser();
    if (this.recognition) {
      this.recognition.continuous = true;
      this.recognition.interimResults = true;
      this.recognition.lang = 'de-DE';

      this.recognition.onresult = (event: any) => {
        // Echo suppression: Ignore mic buffer while AI speech synthesis is playing
        if (this.isAISpeaking) return;

        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }

        if (finalTranscript) {
          this.handleUserSpeech(finalTranscript);
        } else if (interimTranscript) {
          this.callbacks.onTranscription({
            speaker: 'user',
            text: interimTranscript,
            isComplete: false,
            timestamp: Date.now()
          });
        }
      };

      this.recognition.onend = () => {
        // Automatically restart listening if session is active and AI is not speaking
        if (this.isConnected && !this.isAISpeaking) {
          try {
            this.recognition.start();
          } catch (e) {
            // Already running or starting
          }
        }
      };

      this.recognition.onerror = (event: any) => {
        console.error('Speech recognition error', event.error);
        if (event.error === 'no-speech' || event.error === 'aborted') return;

        let msg = 'An unexpected speech recognition error occurred.';
        if (event.error === 'not-allowed') {
          msg = 'Microphone access is blocked. Please click the camera/mic icon in the browser address bar and grant access to continue.';
        } else if (event.error === 'network') {
          msg = 'Speech recognition failed due to a network issue. Your browser needs the internet to understand speech. Choose a download under "Listening" to do it on your own computer.';
        } else if (event.error === 'audio-capture') {
          msg = 'No microphone was detected. Connect an input device and try again.';
        } else if (event.error === 'language-not-supported') {
          msg = 'Tutor speech recognition failed because the selected language is not supported by your browser\'s voice engine.';
        } else if (event.error === 'no-microphone') {
          msg = 'This window cannot use the microphone. Open the app in Chrome or Edge.';
        } else if (event.error === 'local-speech') {
          msg = 'Listening on your computer stopped working. Under "Listening", remove the download and install it again.';
        } else if (event.error) {
          msg = `Speech recognition error: ${event.error}`;
        }
        
        this.fail(msg);
      };
    }
  }

  public async connect() {
    if (!this.recognition) {
      this.fail('The app cannot hear you yet. Choose a download under "Listening" first.');
      return;
    }

    this.isConnected = true;
    if (this.recognition.prepare) {
      this.callbacks.onStateChange(ConnectionState.CONNECTING);
      try {
        await this.recognition.prepare();
      } catch (e) {
        if (this.isConnected) this.recognition.onerror({ error: 'local-speech' });
        return;
      }
      if (!this.isConnected) return; // The learner left while the model was loading
    }
    this.callbacks.onStateChange(ConnectionState.CONNECTED);
    this.recognition.start();
    
    // Initial greeting
    const greeting = "Hallo! Ich bin bereit. Wie kann ich dir heute beim Deutschlernen helfen?";
    
    this.conversationHistory = [{ role: 'assistant', content: greeting }];
    this.handleAISpeech(greeting);
  }

  /** Stops listening for good, so a blocked microphone is not asked for again and again. */
  private fail(message: string) {
    this.isConnected = false;
    try {
      this.recognition?.stop();
    } catch (e) {
      // Already stopped
    }
    this.synthesis?.cancel();
    this.callbacks.onStateChange(ConnectionState.ERROR, message);
  }

  public async disconnect() {
    this.isConnected = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {
        // Recognition might already be stopped
      }
    }
    this.synthesis?.cancel();
    this.callbacks.onStateChange(ConnectionState.DISCONNECTED);
  }

  private async handleUserSpeech(text: string) {
    // Finalize user transcription
    this.callbacks.onTranscription({
      speaker: 'user',
      text: text,
      isComplete: true,
      timestamp: Date.now()
    });

    if (isStopCommand(text)) {
      this.handleAISpeech("Auf Wiedersehen! Ich erstelle jetzt deinen Bericht.");
      // Give it a moment to speak then disconnect
      setTimeout(() => {
        if (this.isConnected) {
          this.callbacks.onAutoStop?.();
        }
      }, 3000);
      return;
    }

    // Pulse visualizer for user
    this.callbacks.onAudioLevel(0.8, 'user');
    setTimeout(() => this.callbacks.onAudioLevel(0, 'user'), 500);

    // Get response from Local LLM
    try {
      const responseText = await this.getLLMResponse(text);
      
      if (this.isConnected) this.handleAISpeech(responseText);
    } catch (error) {
      console.error("LLM Error:", error);
      if (this.isConnected) this.callbacks.onAIProblem?.(error);
    }
  }

  private async getLLMResponse(text: string): Promise<string> {
    const responseText = await this.provider.chat(text, this.systemInstruction, this.conversationHistory);
    this.conversationHistory.push({ role: 'user', content: text });
    this.conversationHistory.push({ role: 'assistant', content: responseText });
    return responseText;
  }

  private setAISpeaking(speaking: boolean) {
    this.isAISpeaking = speaking;
    // Local recognition answers a few seconds late, so it must stop hearing now and not when the text arrives
    if (this.recognition) this.recognition.muted = speaking;
  }

  private handleAISpeech(text: string) {
    this.callbacks.onTranscription({
      speaker: 'ai',
      text: text,
      isComplete: true,
      timestamp: Date.now()
    });

    if (!this.synthesis) return;
    const spokenText = sanitizeTTS(text);
    const utterance = germanUtterance(spokenText);
    
    utterance.onstart = () => {
      this.setAISpeaking(true);
      this.callbacks.onAudioLevel(0.8, 'ai');
    };
    
    utterance.onend = () => {
      this.setAISpeaking(false);
      this.callbacks.onAudioLevel(0, 'ai');
      // Ensure microphone continues listening after AI finishes speaking
      if (this.isConnected && this.recognition) {
        try {
          this.recognition.start();
        } catch (e) {
          // Already listening
        }
      }
    };

    utterance.onerror = () => {
      this.setAISpeaking(false);
      this.callbacks.onAudioLevel(0, 'ai');
    };

    this.synthesis.speak(utterance);
  }
}
