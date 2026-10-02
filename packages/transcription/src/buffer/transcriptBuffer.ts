import { TranscriptTurn } from '@meeting-memory/shared';
import { CircularBufferOptions, SpeechMetrics } from '../types';
import { calculateSpeechMetrics } from '../utils/speechMetrics';

export class TranscriptBuffer {
  private readonly maxTurns: number;
  private readonly maxAgeMs: number;
  private turns: TranscriptTurn[] = [];
  private activePartialTurn: TranscriptTurn | null = null;
  private listeners: Set<(turn: TranscriptTurn) => void> = new Set();

  constructor(options: CircularBufferOptions = {}) {
    this.maxTurns = options.maxTurns ?? 50;
    this.maxAgeMs = options.maxAgeMs ?? 10 * 60 * 1000; // 10 minutes default
  }

  /**
   * Adds or updates a transcript turn in the ephemeral buffer.
   */
  public addTurn(turn: TranscriptTurn): void {
    if (!turn.isFinal) {
      // Interim / partial turn
      this.activePartialTurn = turn;
      this.notifyListeners(turn);
      return;
    }

    // Finalized turn
    if (this.activePartialTurn && this.activePartialTurn.id === turn.id) {
      this.activePartialTurn = null;
    } else if (this.activePartialTurn && !turn.id) {
      this.activePartialTurn = null;
    }

    this.turns.push(turn);
    this.prune();
    this.notifyListeners(turn);
  }

  /**
   * Returns all finalized turns in chronological order.
   */
  public getFinalTurns(): TranscriptTurn[] {
    return [...this.turns];
  }

  /**
   * Returns all finalized turns plus any active interim turn.
   */
  public getAllTurns(): TranscriptTurn[] {
    const list = [...this.turns];
    if (this.activePartialTurn) {
      list.push(this.activePartialTurn);
    }
    return list;
  }

  /**
   * Returns the most recent N turns.
   */
  public getRecentTurns(count: number = 10): TranscriptTurn[] {
    const all = this.getAllTurns();
    return all.slice(Math.max(0, all.length - count));
  }

  /**
   * Returns the currently active in-progress interim turn, if any.
   */
  public getActivePartialTurn(): TranscriptTurn | null {
    return this.activePartialTurn;
  }

  /**
   * Returns combined text from recent turns.
   */
  public getCombinedText(lastNTurns?: number): string {
    const targetTurns = lastNTurns ? this.getRecentTurns(lastNTurns) : this.getAllTurns();
    return targetTurns
      .map((t) => t.text)
      .join(' ')
      .trim();
  }

  /**
   * Computes the current pause duration in ms since the last spoken turn.
   */
  public getPauseSinceLastSpeech(currentTime: number = Date.now()): number {
    const all = this.getAllTurns();
    if (all.length === 0) {
      return 0;
    }
    const lastTurn = all[all.length - 1];
    if (!lastTurn) return 0;
    return Math.max(0, currentTime - lastTurn.endTime);
  }

  /**
   * Calculates live speech metrics across the specified time window.
   */
  public getSpeechMetrics(
    windowMs: number = 60000,
    currentTime: number = Date.now(),
  ): SpeechMetrics {
    return calculateSpeechMetrics(this.getAllTurns(), windowMs, currentTime);
  }

  /**
   * Prunes turns that exceed max count or max age.
   */
  private prune(): void {
    if (this.turns.length === 0) return;

    const latestTurn = this.turns[this.turns.length - 1];
    const latestTimestamp = latestTurn ? latestTurn.endTime : Date.now();
    const minTimestamp = latestTimestamp - this.maxAgeMs;

    // Prune by age relative to stream time
    this.turns = this.turns.filter((turn) => turn.endTime >= minTimestamp);

    // Prune by max capacity
    if (this.turns.length > this.maxTurns) {
      this.turns = this.turns.slice(this.turns.length - this.maxTurns);
    }
  }

  /**
   * Completely purges the ephemeral memory buffer.
   */
  public clear(): void {
    this.turns = [];
    this.activePartialTurn = null;
  }

  /**
   * Subscribes to turn updates.
   */
  public subscribe(listener: (turn: TranscriptTurn) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners(turn: TranscriptTurn): void {
    for (const listener of this.listeners) {
      try {
        listener(turn);
      } catch {
        // Listener error suppressed to protect buffer pipeline
      }
    }
  }
}
