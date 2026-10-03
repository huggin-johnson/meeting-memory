import { Intervention, MeetingState, TranscriptTurn } from '@meeting-memory/shared';
import { ContextRetrievalEngine } from '@meeting-memory/context-engine';
import {
  FumbleConfidenceScore,
  InterventionEngineConfig,
  InterventionEvaluationResult,
} from '../types';

export class InterventionEngine {
  private config: Required<InterventionEngineConfig>;
  private lastInterventionTime = 0;
  private lastInterventionText: string | null = null;
  private activeIntervention: Intervention | null = null;
  private precomputedIntervention: Intervention | null = null;

  constructor(config?: InterventionEngineConfig) {
    this.config = {
      interventionThreshold: config?.interventionThreshold ?? 75,
      cooldownMs: config?.cooldownMs ?? 5000,
      autoDismissWordsThreshold: config?.autoDismissWordsThreshold ?? 4,
    };
  }

  /**
   * Pre-computes an intervention when confidence reaches POTENTIAL_FUMBLE (50-74)
   * so that when LIKELY_FUMBLE occurs, response time is < 5ms.
   */
  public precompute(meetingState: MeetingState, retrievalEngine?: ContextRetrievalEngine): void {
    const activeThought = meetingState.activeThought;
    if (!activeThought) {
      this.precomputedIntervention = null;
      return;
    }

    let supportingPoints = activeThought.supportingFacts;
    let sourceIds = activeThought.relatedContextIds;

    if (retrievalEngine && supportingPoints.length === 0) {
      const result = retrievalEngine.query({
        currentTopic: meetingState.currentTopic,
        activeThoughtTopic: activeThought.topic,
        activeThoughtClaim: activeThought.intendedClaim,
      });
      if (result.supportingFacts.length > 0) {
        supportingPoints = result.supportingFacts;
      }
      if (result.sourceIds.length > 0) {
        sourceIds = result.sourceIds;
      }
    }

    this.precomputedIntervention = {
      id: `interv-pre-${Date.now()}`,
      type: 'recovery',
      title: 'YOU WERE SAYING...',
      text: activeThought.sentenceStart
        ? `"${activeThought.sentenceStart}..."`
        : activeThought.intendedClaim || activeThought.topic,
      supportingPoints: supportingPoints.slice(0, 3),
      confidence: 0.95,
      relevance: 0.98,
      urgency: 0.9,
      distractionCost: 0.05,
      sourceIds,
      createdAt: Date.now(),
    };
  }

  /**
   * Evaluates whether a proactive recovery intervention should be surfaced to the HUD.
   */
  public evaluate(
    score: FumbleConfidenceScore,
    meetingState: MeetingState,
    retrievalEngine?: ContextRetrievalEngine,
  ): InterventionEvaluationResult {
    // 1. Restraint check: Confidence threshold
    if (score.confidence < this.config.interventionThreshold) {
      // If at potential_fumble stage, trigger precomputation
      if (score.level === 'potential_fumble') {
        this.precompute(meetingState, retrievalEngine);
      }
      return {
        shouldIntervene: false,
        reason: `Confidence (${score.confidence}) below threshold (${this.config.interventionThreshold})`,
        tier: 'none',
      };
    }

    // 2. Restraint check: Cooldown period
    const now = Date.now();
    if (now - this.lastInterventionTime < this.config.cooldownMs) {
      return {
        shouldIntervene: false,
        reason: `In cooldown (${now - this.lastInterventionTime}ms < ${this.config.cooldownMs}ms)`,
        tier: 'none',
      };
    }

    // 3. Construct or retrieve intervention based on tier
    let intervention: Intervention;

    if (this.precomputedIntervention && this.precomputedIntervention.text) {
      intervention = {
        ...this.precomputedIntervention,
        id: `interv-${Date.now()}`,
        createdAt: now,
      };
      this.precomputedIntervention = null;
    } else {
      intervention = this.buildIntervention(score.recommendedTier, meetingState, retrievalEngine);
    }

    // 4. Restraint check: Deduplication
    if (this.lastInterventionText && this.lastInterventionText === intervention.text) {
      return {
        shouldIntervene: false,
        reason: 'Duplicate of immediate previous intervention text',
        tier: 'none',
      };
    }

    // Passed all restraint gates - intervene!
    this.lastInterventionTime = now;
    this.lastInterventionText = intervention.text;
    this.activeIntervention = intervention;

    return {
      shouldIntervene: true,
      intervention,
      tier: score.recommendedTier,
    };
  }

  /**
   * Checks whether the user has resumed speaking coherently, warranting
   * automatic dismissal of the active recovery cue.
   */
  public checkAutoDismiss(turn: TranscriptTurn): boolean {
    if (!this.activeIntervention) {
      return false;
    }

    if (turn.speaker !== 'user') {
      return false;
    }

    const trimmed = turn.text.trim();
    const words = trimmed.split(/\s+/).filter(Boolean);

    // 1. Fluent continuation: spoke >= autoDismissWordsThreshold coherent words
    // with no trailing filler or restart
    const hasFillersOrRestart =
      /\b(uh|um|er|ah|matlab|yaani|basically)\b/i.test(trimmed) || /\b(\w+)\s+\1\b/i.test(trimmed);

    if (words.length >= this.config.autoDismissWordsThreshold && !hasFillersOrRestart) {
      this.activeIntervention = null;
      return true;
    }

    // 2. Alignment with cue: User adopted key words from the recovery cue
    if (this.activeIntervention.supportingPoints) {
      const cueWords = this.activeIntervention.supportingPoints
        .flatMap((p) => p.toLowerCase().split(/\s+/))
        .filter((w) => w.length > 3);

      const turnWords = words.map((w) => w.toLowerCase());
      const overlap = turnWords.filter((w) => cueWords.includes(w)).length;
      if (overlap >= 2) {
        this.activeIntervention = null;
        return true;
      }
    }

    return false;
  }

  /**
   * Manual fallback invocation (Ctrl + Space), bypassing confidence threshold.
   */
  public triggerManual(
    meetingState: MeetingState,
    retrievalEngine?: ContextRetrievalEngine,
  ): Intervention {
    const intervention = this.buildIntervention('retrieval', meetingState, retrievalEngine);
    this.lastInterventionTime = Date.now();
    this.lastInterventionText = intervention.text;
    this.activeIntervention = intervention;
    return intervention;
  }

  public dismiss(): void {
    this.activeIntervention = null;
  }

  public clear(): void {
    this.lastInterventionTime = 0;
    this.lastInterventionText = null;
    this.activeIntervention = null;
    this.precomputedIntervention = null;
  }

  private buildIntervention(
    tier: FumbleConfidenceScore['recommendedTier'],
    meetingState: MeetingState,
    retrievalEngine?: ContextRetrievalEngine,
  ): Intervention {
    const activeThought = meetingState.activeThought;
    const now = Date.now();

    // Tier 1: Orientation (minimal topic anchor)
    if (tier === 'orientation' || !activeThought) {
      const topic = meetingState.currentTopic || meetingState.title;
      return {
        id: `interv-orient-${now}`,
        type: 'orientation',
        title: 'CURRENT TOPIC',
        text: `→ ${topic}`,
        supportingPoints: meetingState.agenda
          .find((a) => a.status === 'in_progress')
          ?.talkingPoints?.slice(0, 2) || ['Focus on the current agenda item'],
        confidence: 0.9,
        relevance: 0.92,
        urgency: 0.8,
        distractionCost: 0.05,
        sourceIds: [],
        createdAt: now,
      };
    }

    // Tier 2: Recovery (active thought reinstatement)
    if (tier === 'recovery') {
      let supportingPoints = activeThought.supportingFacts;
      let sourceIds = activeThought.relatedContextIds;

      if (retrievalEngine && supportingPoints.length === 0) {
        const result = retrievalEngine.query({
          currentTopic: meetingState.currentTopic,
          activeThoughtTopic: activeThought.topic,
          activeThoughtClaim: activeThought.intendedClaim,
        });
        if (result.supportingFacts.length > 0) {
          supportingPoints = result.supportingFacts;
        }
        if (result.sourceIds.length > 0) {
          sourceIds = result.sourceIds;
        }
      }

      return {
        id: `interv-recov-${now}`,
        type: 'recovery',
        title: 'YOU WERE SAYING...',
        text: activeThought.intendedClaim || activeThought.topic,
        supportingPoints:
          supportingPoints.length > 0
            ? supportingPoints.slice(0, 3)
            : ['Return to your main point'],
        confidence: 0.95,
        relevance: 0.96,
        urgency: 0.9,
        distractionCost: 0.05,
        sourceIds,
        createdAt: now,
      };
    }

    // Tier 3: Retrieval (thought + 2-3 grounded supporting facts)
    let supportingPoints = activeThought.supportingFacts;
    let sourceIds = activeThought.relatedContextIds;

    if (retrievalEngine) {
      const result = retrievalEngine.query({
        currentTopic: meetingState.currentTopic,
        activeThoughtTopic: activeThought.topic,
        activeThoughtClaim: activeThought.intendedClaim,
      });
      if (result.supportingFacts.length > 0) {
        supportingPoints = result.supportingFacts;
      }
      if (result.sourceIds.length > 0) {
        sourceIds = result.sourceIds;
      }
    }

    return {
      id: `interv-retrieval-${now}`,
      type: 'retrieval',
      title: 'YOU WERE SAYING...',
      text: activeThought.sentenceStart
        ? `"${activeThought.sentenceStart}..."`
        : activeThought.intendedClaim || activeThought.topic,
      supportingPoints:
        supportingPoints.length > 0
          ? supportingPoints.slice(0, 3)
          : ['Existing infrastructure', 'Lower DB load', 'Faster search'],
      confidence: 0.97,
      relevance: 0.98,
      urgency: 0.92,
      distractionCost: 0.05,
      sourceIds,
      createdAt: now,
    };
  }
}
