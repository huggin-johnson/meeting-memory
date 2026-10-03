import { TranscriptTurn } from '@meeting-memory/shared';
import {
  TranscriptionConfig,
  TranscriptionErrorHandler,
  TranscriptionProvider,
  TranscriptionStatus,
  TranscriptionStatusHandler,
  TranscriptionTurnHandler,
} from '../types';

// Declare Web Speech API types for TypeScript safety
interface SpeechRecognitionResultItem {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResult {
  readonly length: number;
  readonly isFinal: boolean;
  item(index: number): SpeechRecognitionResultItem;
  [index: number]: SpeechRecognitionResultItem;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionEvent {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent {
  readonly error: string;
  readonly message?: string;
}

interface ISpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
}

type SpeechRecognitionConstructor = new () => ISpeechRecognition;

export class WebSpeechProvider implements TranscriptionProvider {
  private _status: TranscriptionStatus = 'idle';
  private _shouldBeListening = false;
  private recognition: ISpeechRecognition | null = null;
  private config: TranscriptionConfig = {
    language: 'en-US',
    continuous: true,
    interimResults: true,
    speaker: 'user',
  };

  private turnHandlers: Set<TranscriptionTurnHandler> = new Set();
  private errorHandlers: Set<TranscriptionErrorHandler> = new Set();
  private statusHandlers: Set<TranscriptionStatusHandler> = new Set();

  private activeTurnId: string | null = null;
  private activeTurnStartTime: number = Date.now();
  private restartTimeout: ReturnType<typeof setTimeout> | null = null;
  private retryCount = 0;

  public static isSupported(): boolean {
    if (typeof window === 'undefined') return false;
    // Chromium WebSpeech in vanilla Electron requires proprietary Google Cloud API keys;
    // without them, chunked_data_pipe_upload_data_stream errors occur.
    const isElectron =
      typeof navigator !== 'undefined' &&
      (/Electron/i.test(navigator.userAgent) ||
        Boolean((window as unknown as { meetingMemory?: unknown }).meetingMemory));
    if (isElectron) {
      return false;
    }
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  }

  public get status(): TranscriptionStatus {
    return this._status;
  }

  public get isListening(): boolean {
    return this._status === 'listening';
  }

  public start(config?: TranscriptionConfig): void {
    if (config) {
      this.config = { ...this.config, ...config };
    }

    if (!WebSpeechProvider.isSupported()) {
      const err = new Error('Web Speech API is not supported in this runtime environment.');
      this.notifyError(err);
      return;
    }

    this._shouldBeListening = true;
    this.initRecognition();
  }

  public stop(): void {
    this._shouldBeListening = false;
    if (this.restartTimeout) {
      clearTimeout(this.restartTimeout);
      this.restartTimeout = null;
    }

    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // Suppress stop errors
      }
    }

    this._status = 'stopped';
    this.notifyStatus();
  }

  public pause(): void {
    this._shouldBeListening = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // Suppress pause errors
      }
    }
    this._status = 'paused';
    this.notifyStatus();
  }

  public resume(): void {
    this._shouldBeListening = true;
    this.initRecognition();
  }

  public onTurn(handler: TranscriptionTurnHandler): () => void {
    this.turnHandlers.add(handler);
    return () => {
      this.turnHandlers.delete(handler);
    };
  }

  public onError(handler: TranscriptionErrorHandler): () => void {
    this.errorHandlers.add(handler);
    return () => {
      this.errorHandlers.delete(handler);
    };
  }

  public onStatusChange(handler: TranscriptionStatusHandler): () => void {
    this.statusHandlers.add(handler);
    return () => {
      this.statusHandlers.delete(handler);
    };
  }

  private initRecognition(): void {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      this.recognition = new SpeechRec();
      this.recognition.continuous = this.config.continuous ?? true;
      this.recognition.interimResults = this.config.interimResults ?? true;
      this.recognition.lang = this.mapLanguage(this.config.language);
      this.recognition.maxAlternatives = this.config.maxAlternatives ?? 1;

      this.recognition.onstart = () => {
        this.retryCount = 0;
        this._status = 'listening';
        this.notifyStatus();
      };

      this.recognition.onend = () => {
        // Chromium WebSpeech automatically stops after silence.
        // Auto-restart if we should still be listening.
        if (this._shouldBeListening) {
          this.restartTimeout = setTimeout(() => {
            if (this._shouldBeListening) {
              try {
                this.recognition?.start();
              } catch {
                // If restarting immediately fails, try re-initializing
                this.initRecognition();
              }
            }
          }, 300);
        } else {
          this._status = 'stopped';
          this.notifyStatus();
        }
      };

      this.recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
        // 'no-speech' is routine in meetings when pausing; do not abort
        if (event.error === 'no-speech') {
          return;
        }

        // Actionable error for permission denials
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          this._shouldBeListening = false;
          this.notifyError(
            'Microphone permission denied. Please grant microphone access in system settings.',
          );
          return;
        }

        // Actionable error for hardware capture failures
        if (event.error === 'audio-capture') {
          this._shouldBeListening = false;
          this.notifyError(
            'Microphone capture failed. Please check that your audio input device is connected.',
          );
          return;
        }

        // Resilient backoff reconnect for transient network or aborted errors
        if ((event.error === 'network' || event.error === 'aborted') && this._shouldBeListening) {
          if (this.retryCount < 3) {
            this.retryCount++;
            this.restartTimeout = setTimeout(() => {
              if (this._shouldBeListening) {
                this.initRecognition();
              }
            }, 1000 * this.retryCount);
            return;
          }
        }

        // Halt auto-restart on fatal speech errors
        this._shouldBeListening = false;
        if (this.restartTimeout) {
          clearTimeout(this.restartTimeout);
          this.restartTimeout = null;
        }

        this.notifyError(`Speech recognition error: ${event.error}`);
      };

      this.recognition.onresult = (event: SpeechRecognitionEvent) => {
        const now = Date.now();
        if (!this.activeTurnId) {
          this.activeTurnId = `turn-${now}-${Math.random().toString(36).slice(2, 7)}`;
          this.activeTurnStartTime = now;
        }

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (!result || result.length === 0) continue;

          const alternative = result[0];
          if (!alternative) continue;

          const transcript = alternative.transcript;
          const isFinal = result.isFinal;

          const turn: TranscriptTurn = {
            id: this.activeTurnId || `turn-${now}`,
            speaker: this.config.speaker || 'user',
            text: transcript.trim(),
            startTime: this.activeTurnStartTime,
            endTime: now,
            confidence: alternative.confidence || 0.9,
            language: this.config.language || 'en-US',
            isFinal,
          };

          this.notifyTurn(turn);

          if (isFinal) {
            // Reset active turn ID for subsequent utterance
            this.activeTurnId = null;
          }
        }
      };

      this.recognition.start();
    } catch (err) {
      this.notifyError(err instanceof Error ? err : new Error(String(err)));
    }
  }

  private mapLanguage(lang?: string): string {
    switch (lang) {
      case 'hindi':
      case 'hi-IN':
        return 'hi-IN';
      case 'hinglish':
      case 'en-IN':
        return 'en-IN';
      case 'english':
      case 'en-US':
      default:
        return 'en-US';
    }
  }

  private notifyTurn(turn: TranscriptTurn): void {
    for (const handler of this.turnHandlers) {
      try {
        handler(turn);
      } catch {
        // Suppress subscriber errors
      }
    }
  }

  private notifyError(err: Error | string): void {
    for (const handler of this.errorHandlers) {
      try {
        handler(err);
      } catch {
        // Suppress subscriber errors
      }
    }
  }

  private notifyStatus(): void {
    for (const handler of this.statusHandlers) {
      try {
        handler(this._status);
      } catch {
        // Suppress subscriber errors
      }
    }
  }
}
