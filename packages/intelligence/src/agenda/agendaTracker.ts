import { AgendaItem, TranscriptTurn } from '@meeting-memory/shared';
import { AgendaTransitionEvent } from '../types';

export class AgendaTrackerEngine {
  private agenda: AgendaItem[] = [];
  private currentTopicTitle?: string;

  public setAgenda(items: AgendaItem[]): void {
    this.agenda = items.map((item) => ({ ...item }));
    this.updateTopicLists();
  }

  public getAgenda(): AgendaItem[] {
    return [...this.agenda];
  }

  public getCoveredItems(): string[] {
    return this.agenda.filter((i) => i.status === 'completed').map((i) => i.title);
  }

  public getRemainingItems(): string[] {
    return this.agenda.filter((i) => i.status === 'pending').map((i) => i.title);
  }

  public getCurrentTopic(): string | undefined {
    const active = this.agenda.find((i) => i.status === 'in_progress');
    return active?.title || this.currentTopicTitle;
  }

  /**
   * Evaluates spoken turns to advance agenda items automatically (PRD UC5).
   */
  public processTurn(turn: TranscriptTurn): AgendaTransitionEvent | null {
    if (this.agenda.length === 0 || !turn.text) {
      return null;
    }

    const text = turn.text.toLowerCase();
    const now = Date.now();

    // Check for explicit progression markers
    const hasProgression =
      /\b(moving (on )?to|next up is|next item|let'?s talk about|now (discussing|covering)|transitioning to)\b/i.test(
        text,
      );

    // Find the best matching agenda item for the turn
    let bestItem: AgendaItem | null = null;
    let highestScore = 0;

    for (const item of this.agenda) {
      const score = this.calculateMatchScore(text, item);
      if (score > highestScore) {
        highestScore = score;
        bestItem = item;
      }
    }

    // Threshold score for match (or lower threshold if explicit transition phrasing used)
    const threshold = hasProgression ? 0.35 : 0.6;

    if (bestItem && highestScore >= threshold) {
      const currentActive = this.agenda.find((i) => i.status === 'in_progress');

      // If matching an item that is still pending or not yet active
      if (bestItem.status === 'pending') {
        // Complete current active item if one exists
        if (currentActive && currentActive.id !== bestItem.id) {
          currentActive.status = 'completed';
        }

        const prevStatus = bestItem.status;
        bestItem.status = 'in_progress';
        this.currentTopicTitle = bestItem.title;
        this.updateTopicLists();

        return {
          type: 'agenda_transition',
          itemId: bestItem.id,
          itemTitle: bestItem.title,
          previousStatus: prevStatus,
          newStatus: 'in_progress',
          matchedTurnId: turn.id,
          timestamp: now,
        };
      }
    }

    return null;
  }

  public clear(): void {
    this.agenda = [];
    this.currentTopicTitle = undefined;
  }

  private calculateMatchScore(text: string, item: AgendaItem): number {
    const titleWords = item.title
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 2);
    let matched = 0;

    for (const word of titleWords) {
      if (text.includes(word)) {
        matched++;
      }
    }

    let talkingPointMatches = 0;
    if (item.talkingPoints) {
      for (const tp of item.talkingPoints) {
        const tpWords = tp
          .toLowerCase()
          .split(/\s+/)
          .filter((w) => w.length > 3);
        for (const w of tpWords) {
          if (text.includes(w)) {
            talkingPointMatches++;
          }
        }
      }
    }

    const titleScore = titleWords.length > 0 ? matched / titleWords.length : 0;
    const tpScore = Math.min(0.5, talkingPointMatches * 0.25);

    return titleScore + tpScore;
  }

  private updateTopicLists(): void {
    const inProgress = this.agenda.find((i) => i.status === 'in_progress');
    if (inProgress) {
      this.currentTopicTitle = inProgress.title;
    }
  }
}
