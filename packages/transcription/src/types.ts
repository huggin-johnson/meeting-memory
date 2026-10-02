import { TranscriptTurn } from '@meeting-memory/shared';

export type TranscriptionStatus = 'idle' | 'listening' | 'paused' | 'stopped' | 'error';

export interface TranscriptionConfig {
  language?: 'en-US' | 'en-IN' | 'hi-IN' | 'auto' | string;
  continuous?: boolean;
  interimResults?: boolean;
  maxAlternatives?: number;
  speaker?: 'user' | 'other' | 'unknown';
  fillerDetection?: boolean;
}

export type TranscriptionTurnHandler = (turn: TranscriptTurn) => void;
export type TranscriptionErrorHandler = (error: Error | string) => void;
export type TranscriptionStatusHandler = (status: TranscriptionStatus) => void;

export interface TranscriptionProvider {
  readonly status: TranscriptionStatus;
  readonly isListening: boolean;
  start(config?: TranscriptionConfig): Promise<void> | void;
  stop(): Promise<void> | void;
  pause?(): void;
  resume?(): void;
  onTurn(handler: TranscriptionTurnHandler): () => void;
  onError(handler: TranscriptionErrorHandler): () => void;
  onStatusChange?(handler: TranscriptionStatusHandler): () => void;
}

export interface SpeechMetrics {
  wordCount: number;
  wordsPerMinute: number;
  durationMs: number;
  pauseDurationMs: number;
  fillerCount: number;
  fillerDensity: number; // Fillers per minute or per 100 words
  fillersDetected: string[];
  restartsDetected: number;
  dominantLanguage?: string;
}

export interface CircularBufferOptions {
  maxTurns?: number; // Maximum turns in memory (e.g. 50)
  maxAgeMs?: number; // Maximum retention duration (e.g. 10 minutes)
}
