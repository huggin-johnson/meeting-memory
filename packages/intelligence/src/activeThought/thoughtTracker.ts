import { ActiveThought, TranscriptTurn } from '@meeting-memory/shared';
import { ThoughtTransitionEvent } from '../types';

export class ThoughtTracker {
  private activeThought?: ActiveThought;
  private abandonedThoughts: ActiveThought[] = [];
  private thoughtCounter = 0;

  /**
   * Processes a spoken turn and updates the active/abandoned thought models.
   */
  public processTurn(turn: TranscriptTurn): ThoughtTransitionEvent | null {
    const now = Date.now();
    const text = turn.text.trim();

    // Case 1: Interruption by another speaker
    if (turn.speaker === 'other') {
      if (this.activeThought && this.activeThought.status === 'active') {
        const previous = { ...this.activeThought };
        this.activeThought.status = 'interrupted';
        this.activeThought.lastUpdatedAt = now;

        // Add to abandoned stack if not already present
        if (!this.abandonedThoughts.some((t) => t.id === this.activeThought?.id)) {
          this.abandonedThoughts.push({ ...this.activeThought });
        }

        return {
          type: 'thought_transition',
          previousThought: previous,
          currentThought: this.activeThought,
          reason: 'interrupted',
          timestamp: now,
        };
      }
      return null;
    }

    // Case 2: Speaker is user
    // Check if user is recovering a previously abandoned thought
    const matchingAbandoned = this.findMatchingAbandoned(text);
    if (matchingAbandoned) {
      const recovered = this.recoverThought(matchingAbandoned.id);
      if (recovered) {
        return {
          type: 'thought_transition',
          currentThought: recovered,
          reason: 'recovered',
          timestamp: now,
        };
      }
    }

    // Check if this turn begins a new thought
    const isNewThoughtStart = this.detectNewThoughtStart(text);

    if (isNewThoughtStart) {
      const previous = this.activeThought ? { ...this.activeThought } : undefined;

      // If there was an active, incomplete thought, mark it as abandoned
      if (
        this.activeThought &&
        (this.activeThought.status === 'active' || this.activeThought.status === 'interrupted') &&
        this.activeThought.completionConfidence < 0.8
      ) {
        this.activeThought.status = 'abandoned';
        if (!this.abandonedThoughts.some((t) => t.id === this.activeThought?.id)) {
          this.abandonedThoughts.push({ ...this.activeThought });
        }
      }

      this.thoughtCounter++;
      const topic = this.extractTopicFromOpener(text);
      const sentenceStart = text.slice(0, Math.min(text.length, 60));

      this.activeThought = {
        id: `thought-${this.thoughtCounter}-${now}`,
        topic,
        intendedClaim: `Explain ${topic}`,
        sentenceStart,
        supportingFacts: [],
        relatedContextIds: [],
        completionConfidence: 0.35,
        startedAt: now,
        lastUpdatedAt: now,
        status: 'active',
      };

      return {
        type: 'thought_transition',
        previousThought: previous,
        currentThought: this.activeThought,
        reason: 'started',
        timestamp: now,
      };
    }

    // If continuing existing active thought
    if (this.activeThought && this.activeThought.status === 'active') {
      const previous = { ...this.activeThought };
      this.activeThought.lastUpdatedAt = now;

      // Check for explanatory tokens that advance thought completion
      const advancesThought =
        /\b(because|due to|is why|reduces|improves|faster|lower|latency|load|infrastructure|so that|meaning)\b/i.test(
          text,
        );

      if (advancesThought) {
        this.activeThought.completionConfidence = Math.min(
          1.0,
          this.activeThought.completionConfidence + 0.3,
        );

        // Extract simple supporting fact if meaningful
        if (text.length > 15 && text.length < 100) {
          if (!this.activeThought.supportingFacts.includes(text)) {
            this.activeThought.supportingFacts.push(text);
          }
        }

        // If confidence is high, complete the thought
        if (this.activeThought.completionConfidence >= 0.85) {
          this.activeThought.status = 'completed';
          return {
            type: 'thought_transition',
            previousThought: previous,
            currentThought: this.activeThought,
            reason: 'completed',
            timestamp: now,
          };
        }

        return {
          type: 'thought_transition',
          previousThought: previous,
          currentThought: this.activeThought,
          reason: 'advanced',
          timestamp: now,
        };
      }
    }

    return null;
  }

  public getActiveThought(): ActiveThought | undefined {
    return this.activeThought;
  }

  public getAbandonedThoughts(): ActiveThought[] {
    return [...this.abandonedThoughts];
  }

  public recoverThought(thoughtId: string): ActiveThought | undefined {
    const idx = this.abandonedThoughts.findIndex((t) => t.id === thoughtId);
    if (idx >= 0) {
      const recovered = this.abandonedThoughts.splice(idx, 1)[0];
      if (recovered) {
        recovered.status = 'recovered';
        recovered.lastUpdatedAt = Date.now();
        this.activeThought = recovered;
        return recovered;
      }
    }
    return undefined;
  }

  public clear(): void {
    this.activeThought = undefined;
    this.abandonedThoughts = [];
  }

  private detectNewThoughtStart(text: string): boolean {
    const OPENER_PATTERNS = [
      /^the reason (we|i) (chose|decided|went with|picked)/i,
      /^what we (realized|discovered|found|wanted)/i,
      /^the main (benefit|advantage|problem|goal) (is|was)/i,
      /^we (decided|chose|switched) to/i,
      /^first of all/i,
      /^moving on to/i,
      /^the point here is/i,
    ];

    return OPENER_PATTERNS.some((pattern) => pattern.test(text.trim()));
  }

  private extractTopicFromOpener(text: string): string {
    if (/algolia/i.test(text)) return 'Search architecture';
    if (/mobile/i.test(text)) return 'Mobile search';
    if (/accessib/i.test(text)) return 'Accessibility';
    if (/cache|caching/i.test(text)) return 'Caching infrastructure';
    if (/sync|replicate|replication/i.test(text)) return 'Data synchronization';
    return text.split(/\s+/).slice(0, 4).join(' ');
  }

  private findMatchingAbandoned(text: string): ActiveThought | undefined {
    const lower = text.toLowerCase();
    return this.abandonedThoughts.find(
      (t) =>
        lower.includes(t.topic.toLowerCase()) ||
        (t.sentenceStart && lower.includes(t.sentenceStart.toLowerCase())),
    );
  }
}
