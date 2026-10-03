import { TranscriptTurn } from '@meeting-memory/shared';
import {
  TranscriptionConfig,
  TranscriptionErrorHandler,
  TranscriptionProvider,
  TranscriptionStatus,
  TranscriptionStatusHandler,
  TranscriptionTurnHandler,
} from '../types';

export interface SimulatedTurnInput {
  text: string;
  delayMs?: number;
  isFinal?: boolean;
  speaker?: 'user' | 'other' | 'unknown';
  language?: string;
}

export class MockTranscriptionProvider implements TranscriptionProvider {
  private _status: TranscriptionStatus = 'idle';
  private config: TranscriptionConfig = {
    language: 'en-US',
    speaker: 'user',
    continuous: true,
    interimResults: true,
  };

  private turnHandlers: Set<TranscriptionTurnHandler> = new Set();
  private errorHandlers: Set<TranscriptionErrorHandler> = new Set();
  private statusHandlers: Set<TranscriptionStatusHandler> = new Set();
  private turnCounter = 0;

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
    this._status = 'listening';
    this.notifyStatus();
  }

  public stop(): void {
    this._status = 'stopped';
    this.notifyStatus();
  }

  public pause(): void {
    this._status = 'paused';
    this.notifyStatus();
  }

  public resume(): void {
    this._status = 'listening';
    this.notifyStatus();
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

  /**
   * Emits a simulated turn to all subscribed listeners.
   */
  public emitTurn(
    turnOrText: string | Partial<TranscriptTurn>,
    isFinal: boolean = true,
  ): TranscriptTurn {
    this.turnCounter++;
    const now = Date.now();

    const turn: TranscriptTurn =
      typeof turnOrText === 'string'
        ? {
            id: `mock-turn-${this.turnCounter}-${now}`,
            speaker: this.config.speaker || 'user',
            text: turnOrText,
            startTime: now - 1000,
            endTime: now,
            confidence: 0.95,
            language: this.config.language || 'en-US',
            isFinal,
          }
        : {
            id: turnOrText.id || `mock-turn-${this.turnCounter}-${now}`,
            speaker: turnOrText.speaker || this.config.speaker || 'user',
            text: turnOrText.text || '',
            startTime: turnOrText.startTime ?? now - 1000,
            endTime: turnOrText.endTime ?? now,
            confidence: turnOrText.confidence ?? 0.95,
            language: turnOrText.language || this.config.language || 'en-US',
            isFinal: turnOrText.isFinal ?? isFinal,
          };

    for (const handler of this.turnHandlers) {
      try {
        handler(turn);
      } catch {
        // Suppress subscriber errors
      }
    }

    return turn;
  }

  /**
   * Simulates an error event.
   */
  public emitError(error: Error | string): void {
    this._status = 'error';
    this.notifyStatus();
    for (const handler of this.errorHandlers) {
      try {
        handler(error);
      } catch {
        // Suppress subscriber errors
      }
    }
  }

  /**
   * Plays a simulated sequence of spoken turns with specified delays.
   */
  public async simulateStream(turns: SimulatedTurnInput[]): Promise<void> {
    if (this._status !== 'listening') {
      this.start();
    }

    for (const item of turns) {
      if (item.delayMs && item.delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, item.delayMs));
      }
      this.emitTurn(
        {
          text: item.text,
          speaker: item.speaker || 'user',
          isFinal: item.isFinal ?? true,
          language: item.language || this.config.language,
        },
        item.isFinal ?? true,
      );
    }
  }

  /**
   * Plays the canonical PRD fumble scenario:
   * "The reason we chose Algolia was..." -> pause / fillers -> "uh basically so..."
   */
  public async simulateCanonicalFumble(): Promise<void> {
    const t0 = Date.now();
    this.emitTurn(
      {
        text: 'The reason we chose Algolia was',
        startTime: t0,
        endTime: t0 + 1500,
        isFinal: true,
      },
      true,
    );
    await new Promise((resolve) => setTimeout(resolve, 150));
    this.emitTurn(
      {
        text: 'uh basically so',
        startTime: t0 + 4700,
        endTime: t0 + 5500,
        isFinal: true,
      },
      true,
    );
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
