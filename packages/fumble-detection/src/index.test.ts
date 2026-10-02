import { describe, it, expect, beforeEach } from 'vitest';
import {
  calculatePauseSignal,
  calculateFillerSignal,
  calculateRestartSignal,
  calculateSentenceIncompleteness,
  calculateSemanticDrift,
  calculateRepetitionSignal,
  calculateSpeakingRateSignal,
  calculateActiveThoughtIncompleteness,
} from './signals/signalAnalyzers';
import { FumbleScorer } from './scorer/fumbleScorer';
import { InterventionEngine } from './intervention/interventionEngine';
import { MeetingState, ActiveThought, TranscriptTurn } from '@meeting-memory/shared';

describe('Signal Analyzers (9 Fumble Signals)', () => {
  it('calculates pause duration signal correctly', () => {
    expect(calculatePauseSignal(800)).toBe(0.0);
    expect(calculatePauseSignal(1800)).toBeGreaterThan(0.1);
    expect(calculatePauseSignal(3000)).toBeGreaterThan(0.6);
    expect(calculatePauseSignal(5000)).toBeGreaterThanOrEqual(0.9);
  });

  it('calculates filler signal for English and Hindi/Hinglish fillers', () => {
    expect(calculateFillerSignal(0, 0)).toBe(0.0);
    expect(calculateFillerSignal(10, 1)).toBeGreaterThanOrEqual(0.3);
    expect(calculateFillerSignal(45, 3)).toBeGreaterThanOrEqual(0.9);
  });

  it('calculates restart signal on stutter or false start', () => {
    expect(calculateRestartSignal(false, 0)).toBe(0.0);
    expect(calculateRestartSignal(true, 1)).toBe(0.8);
    expect(calculateRestartSignal(true, 3)).toBe(1.0);
  });

  it('detects sentence incompleteness on trailing conjunctions, prepositions and ellipsis', () => {
    expect(calculateSentenceIncompleteness('This is a complete sentence.')).toBe(0.1);
    expect(
      calculateSentenceIncompleteness('The reason we chose Algolia was because'),
    ).toBeGreaterThanOrEqual(0.85);
    expect(calculateSentenceIncompleteness('so basically...')).toBeGreaterThanOrEqual(0.85);
    expect(calculateSentenceIncompleteness('which was')).toBeGreaterThanOrEqual(0.85);
  });

  it('detects semantic drift from active thought', () => {
    const thought: ActiveThought = {
      id: 't-1',
      topic: 'Search architecture',
      intendedClaim: 'Explain why Algolia was selected',
      supportingFacts: ['Existing infrastructure', 'Faster search'],
      relatedContextIds: [],
      completionConfidence: 0.3,
      startedAt: 1000,
      lastUpdatedAt: 1500,
      status: 'active',
    };

    expect(calculateSemanticDrift('The infrastructure was already in place', thought)).toBe(0.1);
    expect(
      calculateSemanticDrift('uh basically stuff and like actually things', thought),
    ).toBeGreaterThanOrEqual(0.7);
  });

  it('detects phrase repetition', () => {
    expect(calculateRepetitionSignal('We selected Algolia for search speed', [])).toBe(0.1);
    expect(calculateRepetitionSignal('we chose we chose Algolia for latency', [])).toBe(0.85);
  });

  it('detects severe speaking rate deceleration', () => {
    expect(calculateSpeakingRateSignal(135, 135)).toBe(0.0);
    expect(calculateSpeakingRateSignal(40, 135)).toBeGreaterThanOrEqual(0.7);
  });

  it('detects active thought incompleteness and interruptions', () => {
    expect(calculateActiveThoughtIncompleteness(undefined)).toBe(0.2);
    expect(
      calculateActiveThoughtIncompleteness({
        id: 't-1',
        topic: 'Algolia',
        supportingFacts: [],
        relatedContextIds: [],
        completionConfidence: 0.3,
        startedAt: 1000,
        lastUpdatedAt: 1500,
        status: 'active',
      }),
    ).toBe(0.7);
    expect(
      calculateActiveThoughtIncompleteness({
        id: 't-1',
        topic: 'Algolia',
        supportingFacts: [],
        relatedContextIds: [],
        completionConfidence: 0.3,
        startedAt: 1000,
        lastUpdatedAt: 1500,
        status: 'interrupted',
      }),
    ).toBe(0.95);
  });
});

describe('FumbleScorer Engine', () => {
  let scorer: FumbleScorer;
  let mockState: MeetingState;

  beforeEach(() => {
    scorer = new FumbleScorer();
    mockState = {
      meetingId: 'm-1',
      title: 'Sprint Search Demo',
      objective: 'Demonstrate Algolia search',
      agenda: [],
      coveredItems: [],
      remainingItems: [],
      recentTranscript: [],
      abandonedThoughts: [],
      unresolvedQuestions: [],
      answeredQuestions: [],
      importantFacts: [],
      userClaims: [],
      status: 'listening',
    };
  });

  it('classifies coherent speech as normal', () => {
    const turn: TranscriptTurn = {
      id: 'turn-1',
      speaker: 'user',
      text: 'Today we are presenting the new search architecture redesign.',
      startTime: 1000,
      endTime: 3500,
      isFinal: true,
    };

    const score = scorer.evaluate({
      turn,
      recentTurns: [turn],
      meetingState: mockState,
      pauseDurationMs: 500,
      currentWpm: 140,
    });

    expect(score.level).toBe('normal');
    expect(score.confidence).toBeLessThan(50);
  });

  it('detects canonical PRD fumble scenario and classifies as likely_fumble', () => {
    const activeThought: ActiveThought = {
      id: 't-1',
      topic: 'Search architecture',
      intendedClaim: 'Explain why Algolia was selected',
      sentenceStart: 'The reason we chose Algolia was',
      supportingFacts: ['Existing infrastructure', 'Lower DB load', 'Faster search'],
      relatedContextIds: ['slide-1'],
      completionConfidence: 0.34,
      startedAt: 1000,
      lastUpdatedAt: 2000,
      status: 'active',
    };

    mockState.activeThought = activeThought;

    const fumbleTurn: TranscriptTurn = {
      id: 'turn-fumble',
      speaker: 'user',
      text: 'uh basically so...',
      startTime: 5500,
      endTime: 7500,
      isFinal: true,
    };

    const score = scorer.evaluate({
      turn: fumbleTurn,
      recentTurns: [
        {
          id: 'turn-1',
          speaker: 'user',
          text: 'The reason we chose Algolia was',
          startTime: 1000,
          endTime: 2500,
          isFinal: true,
        },
        fumbleTurn,
      ],
      activeThought,
      meetingState: mockState,
      pauseDurationMs: 3200,
      currentWpm: 45,
    });

    expect(score.level).toBe('likely_fumble');
    expect(score.confidence).toBeGreaterThanOrEqual(75);
    expect(score.recommendedTier).toBe('retrieval');
  });
});

describe('InterventionEngine & Proactive Recovery', () => {
  let engine: InterventionEngine;
  let mockState: MeetingState;

  beforeEach(() => {
    engine = new InterventionEngine({
      interventionThreshold: 75,
      cooldownMs: 4000,
      autoDismissWordsThreshold: 4,
    });

    mockState = {
      meetingId: 'm-1',
      title: 'Search Architecture Demo',
      objective: 'Explain search technology choice',
      agenda: [
        {
          id: 'a-1',
          title: 'Algolia Architecture',
          order: 1,
          status: 'in_progress',
          talkingPoints: ['Existing infrastructure', 'Lower DB load', 'Faster search'],
        },
      ],
      currentTopic: 'Algolia Architecture',
      coveredItems: [],
      remainingItems: [],
      recentTranscript: [],
      abandonedThoughts: [],
      activeThought: {
        id: 't-1',
        topic: 'Search architecture',
        intendedClaim: 'Why Algolia was selected',
        sentenceStart: 'The reason we chose Algolia was',
        supportingFacts: ['Existing infrastructure', 'Lower DB load', 'Faster search'],
        relatedContextIds: ['presentation.pptx-slide-4'],
        completionConfidence: 0.34,
        startedAt: 1000,
        lastUpdatedAt: 2000,
        status: 'active',
      },
      unresolvedQuestions: [],
      answeredQuestions: [],
      importantFacts: [],
      userClaims: [],
      status: 'listening',
    };
  });

  it('restrains intervention when score is below threshold', () => {
    const result = engine.evaluate(
      {
        confidence: 42,
        level: 'normal',
        signals: {} as any,
        recommendedTier: 'none',
        timestamp: Date.now(),
      },
      mockState,
    );

    expect(result.shouldIntervene).toBe(false);
    expect(result.tier).toBe('none');
  });

  it('surfaces grounded recovery cue when likely_fumble threshold is reached', () => {
    const result = engine.evaluate(
      {
        confidence: 88,
        level: 'likely_fumble',
        signals: {} as any,
        recommendedTier: 'retrieval',
        timestamp: Date.now(),
      },
      mockState,
    );

    expect(result.shouldIntervene).toBe(true);
    expect(result.tier).toBe('retrieval');
    expect(result.intervention).toBeDefined();
    expect(result.intervention?.title).toBe('YOU WERE SAYING...');
    expect(result.intervention?.supportingPoints).toHaveLength(3);
    expect(result.intervention?.supportingPoints?.[0]).toBe('Existing infrastructure');
  });

  it('enforces cooldown period to prevent annoying back-to-back interruptions', () => {
    // First intervention succeeds
    const first = engine.evaluate(
      {
        confidence: 85,
        level: 'likely_fumble',
        signals: {} as any,
        recommendedTier: 'retrieval',
        timestamp: Date.now(),
      },
      mockState,
    );
    expect(first.shouldIntervene).toBe(true);

    // Second intervention within 4s cooldown is blocked
    const second = engine.evaluate(
      {
        confidence: 85,
        level: 'likely_fumble',
        signals: {} as any,
        recommendedTier: 'retrieval',
        timestamp: Date.now() + 500,
      },
      mockState,
    );
    expect(second.shouldIntervene).toBe(false);
    expect(second.reason).toContain('In cooldown');
  });

  it('automatically dismisses recovery cue when user continues naturally', () => {
    // 1. Surface intervention
    engine.evaluate(
      {
        confidence: 88,
        level: 'likely_fumble',
        signals: {} as any,
        recommendedTier: 'retrieval',
        timestamp: Date.now(),
      },
      mockState,
    );

    // 2. User continues speaking coherently: "Right, because we already had the infrastructure in place."
    const coherentTurn: TranscriptTurn = {
      id: 'turn-resume',
      speaker: 'user',
      text: 'Right because we already had the infrastructure in place',
      startTime: 8000,
      endTime: 10500,
      isFinal: true,
    };

    const dismissed = engine.checkAutoDismiss(coherentTurn);
    expect(dismissed).toBe(true);
  });

  it('supports explicit manual fallback via Ctrl+Space', () => {
    const manualCue = engine.triggerManual(mockState);
    expect(manualCue).toBeDefined();
    expect(manualCue.title).toBe('YOU WERE SAYING...');
    expect(manualCue.supportingPoints).toHaveLength(3);
  });
});
