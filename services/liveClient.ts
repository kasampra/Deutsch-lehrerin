import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import { ConnectionState, TranscriptionItem } from "../types";
import { GEMINI_LIVE_MODEL } from "./aiProvider";
import { createPcmBlob, decodeAudioData, base64ToUint8Array } from "../utils/audioUtils";

// Audio configuration
const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;
const BUFFER_SIZE = 4096;

export class LiveClient {
  private ai: GoogleGenAI;
  private connectionState: ConnectionState = ConnectionState.DISCONNECTED;
  private sessionPromise: Promise<any> | null = null;
  
  // Audio Contexts
  private inputAudioContext: AudioContext | null = null;
  private outputAudioContext: AudioContext | null = null;
  private inputSource: MediaStreamAudioSourceNode | null = null;
  private micStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private outputNode: GainNode | null = null;
  
  // State Callbacks
  private onStateChange: (state: ConnectionState, errorMessage?: string) => void;
  private onTranscription: (item: TranscriptionItem) => void;
  private onAudioLevel: (level: number, source: 'user' | 'ai') => void;

  // Transcription State
  private currentInputTranscription = '';
  private currentOutputTranscription = '';

  // Playback State
  private nextStartTime = 0;
  private activeSources = new Set<AudioBufferSourceNode>();

  constructor(
    apiKey: string, 
    private systemInstruction: string,
    private voiceName: string,
    callbacks: {
      onStateChange: (state: ConnectionState, errorMessage?: string) => void;
      onTranscription: (item: TranscriptionItem) => void;
      onAudioLevel: (level: number, source: 'user' | 'ai') => void;
    }
  ) {
    this.ai = new GoogleGenAI({ apiKey });
    this.onStateChange = callbacks.onStateChange;
    this.onTranscription = callbacks.onTranscription;
    this.onAudioLevel = callbacks.onAudioLevel;

  }

  public async connect() {
    try {
      this.updateState(ConnectionState.CONNECTING);

      // Initialize Audio Contexts
      this.inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: INPUT_SAMPLE_RATE,
      });
      this.outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: OUTPUT_SAMPLE_RATE,
      });
      this.outputNode = this.outputAudioContext.createGain();
      this.outputNode.connect(this.outputAudioContext.destination);

      // Get Microphone Stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.micStream = stream;
      
      this.sessionPromise = this.ai.live.connect({
        model: GEMINI_LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: this.systemInstruction,
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: this.voiceName } },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: this.handleOpen.bind(this, stream),
          onmessage: this.handleMessage.bind(this),
          onerror: this.handleError.bind(this),
          onclose: this.handleClose.bind(this),
        },
      });
      await this.sessionPromise;
    } catch (error) {
      console.error("Connection failed:", error);
      const blocked = (error as DOMException)?.name === 'NotAllowedError';
      this.fail(blocked
        ? 'Microphone access is blocked. Allow it in your browser settings, then try again.'
        : 'Could not connect to Gemini. Check your API key and internet connection.');
    }
  }

  public async disconnect() {
    const session = await this.sessionPromise?.catch(() => null);
    this.sessionPromise = null;
    session?.close();
    this.stopAudio();
    this.updateState(ConnectionState.DISCONNECTED);
  }

  /** Ends the session but keeps the message on screen until the learner closes it. */
  private fail(message: string) {
    this.sessionPromise = null;
    this.stopAudio();
    this.updateState(ConnectionState.ERROR, message);
  }

  private updateState(state: ConnectionState, message?: string) {
    this.connectionState = state;
    this.onStateChange(state, message);
  }

  private handleOpen(stream: MediaStream) {
    this.updateState(ConnectionState.CONNECTED);
    this.startAudioInput(stream);
  }

  private startAudioInput(stream: MediaStream) {
    if (!this.inputAudioContext) return;

    this.inputSource = this.inputAudioContext.createMediaStreamSource(stream);
    this.processor = this.inputAudioContext.createScriptProcessor(BUFFER_SIZE, 1, 1);

    this.processor.onaudioprocess = (e) => {
      const inputData = e.inputBuffer.getChannelData(0);
      
      // Calculate volume for visualizer
      let sum = 0;
      for (let i = 0; i < inputData.length; i++) sum += inputData[i] * inputData[i];
      const rms = Math.sqrt(sum / inputData.length);
      this.onAudioLevel(rms, 'user');

      const pcmBlob = createPcmBlob(inputData);
      
      if (this.sessionPromise) {
        this.sessionPromise
          .then((session) => session.sendRealtimeInput({ audio: pcmBlob }))
          .catch(() => undefined); // connect() reports the failure
      }
    };

    this.inputSource.connect(this.processor);
    this.processor.connect(this.inputAudioContext.destination);
  }

  private async handleMessage(message: LiveServerMessage) {
    // 1. Handle Transcription
    this.handleTranscription(message);

    // 2. Handle Audio Output
    for (const part of message.serverContent?.modelTurn?.parts ?? []) {
        const base64Audio = part.inlineData?.data;
        if (!base64Audio || !this.outputAudioContext || !this.outputNode) continue;
        const audioBuffer = await decodeAudioData(
            base64ToUint8Array(base64Audio),
            this.outputAudioContext,
            OUTPUT_SAMPLE_RATE,
            1
        );

        // Analyze audio for visualizer (AI)
        // Since we are scheduling this in the future, realtime visualization is tricky.
        // We'll just trigger a visualizer 'pulse' proportional to buffer length for simplicity
        // or use an AnalyserNode on the output if we wanted perfect sync. 
        // For now, we simulate activity when scheduling.
        this.onAudioLevel(0.5, 'ai'); // Pulse visualizer
        setTimeout(() => this.onAudioLevel(0, 'ai'), audioBuffer.duration * 1000);

        this.nextStartTime = Math.max(this.nextStartTime, this.outputAudioContext.currentTime);
        
        const source = this.outputAudioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(this.outputNode);
        
        source.addEventListener('ended', () => {
            this.activeSources.delete(source);
        });

        source.start(this.nextStartTime);
        this.nextStartTime += audioBuffer.duration;
        this.activeSources.add(source);
    }

    // 3. Handle Interruption
    if (message.serverContent?.interrupted) {
        this.activeSources.forEach(source => source.stop());
        this.activeSources.clear();
        this.nextStartTime = 0;
        this.currentOutputTranscription = ''; // Reset partial
    }
  }

  private handleTranscription(message: LiveServerMessage) {
    if (message.serverContent?.outputTranscription) {
        const text = message.serverContent.outputTranscription.text;
        this.currentOutputTranscription += text;
        this.onTranscription({
            speaker: 'ai',
            text: this.currentOutputTranscription,
            isComplete: false,
            timestamp: Date.now()
        });
    } else if (message.serverContent?.inputTranscription) {
        const text = message.serverContent.inputTranscription.text;
        this.currentInputTranscription += text;
        this.onTranscription({
            speaker: 'user',
            text: this.currentInputTranscription,
            isComplete: false,
            timestamp: Date.now()
        });
    }

    if (message.serverContent?.turnComplete) {
        // Finalize turns
        if (this.currentInputTranscription.trim()) {
             this.onTranscription({
                speaker: 'user',
                text: this.currentInputTranscription,
                isComplete: true,
                timestamp: Date.now()
            });
            this.currentInputTranscription = '';
        }
        if (this.currentOutputTranscription.trim()) {
            this.onTranscription({
                speaker: 'ai',
                text: this.currentOutputTranscription,
                isComplete: true,
                timestamp: Date.now()
            });
            this.currentOutputTranscription = '';
        }
    }
  }

  private handleError(e: ErrorEvent) {
    console.error("Session Error", e);
    this.fail('The connection to Gemini was lost. Check your internet connection and try again.');
  }

  private handleClose(e: CloseEvent) {
    // disconnect() and fail() have already set the final state.
    if (this.connectionState !== ConnectionState.CONNECTED || !this.sessionPromise) return;
    console.log("Session closed by Gemini", e.reason);
    this.fail('Gemini ended the session. Start again to continue.');
  }

  private stopAudio() {
    this.micStream?.getTracks().forEach((track) => track.stop());
    this.micStream = null;
    if (this.processor) {
        this.processor.disconnect();
        this.processor = null;
    }
    if (this.inputSource) {
        this.inputSource.disconnect();
        this.inputSource = null;
    }
    if (this.inputAudioContext) {
        this.inputAudioContext.close();
        this.inputAudioContext = null;
    }
    if (this.outputAudioContext) {
        this.outputAudioContext.close();
        this.outputAudioContext = null;
    }
    this.activeSources.forEach(s => s.stop());
    this.activeSources.clear();
  }
}
