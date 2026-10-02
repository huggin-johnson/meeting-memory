import { describe, it, expect } from 'vitest';
import {
  ThoughtTracker,
  AgendaTrackerEngine,
  QuestionDetector,
  MeetingIntelligenceEngine,
} from './index';
import { AgendaItem, TranscriptTurn } from '@meeting-memory/shared';

describe('ThoughtTracker', () => {
  it('detects a new active thought from an opener phrase', () => {
    const tracker = new ThoughtTracker();

    const turn: TranscriptTurn = {
      id: 'turn-1',
      speaker: 'user',
      text: 'The reason we chose Algolia was',
      startTime: 1000,
      endTime: 3000,
      isFinal: true,
    };

    const event = tracker.processTurn(turn);
    expect(event).toBeDefined();
    expect(event?.reason).toBe('started');

    const active = tracker.getActiveThought();
    expect(active).toBeDefined();
    expect(active?.status).toBe('active');
    expect(active?.topic).toBe('Search architecture');
    expect(active?.completionConfidence).toBeLessThan(0.8);
  });

  it('marks active thought as interrupted when another speaker speaks', () => {
    const tracker = new ThoughtTracker();

    // User starts thought
    tracker.processTurn({
      id: 'turn-1',
      speaker: 'user',
      text: 'The reason we chose Algolia was',
      startTime: 1000,
      endTime: 3000,
      isFinal: true,
    });

    // Colleague interrupts
    const interruptTurn: TranscriptTurn = {
      id: 'turn-2',
      speaker: 'other',
      text: 'Does it support filtering on mobile devices?',
      startTime: 3500,
      endTime: 5500,
      isFinal: true,
    };

    const event = tracker.processTurn(interruptTurn);
    expect(event?.reason).toBe('interrupted');

    const abandoned = tracker.getAbandonedThoughts();
    expect(abandoned).toHaveLength(1);
    expect(abandoned[0]?.topic).toBe('Search architecture');
  });

  it('advances and completes thought as user speaks supporting facts', () => {
    const tracker = new ThoughtTracker();

    // Start
    tracker.processTurn({
      id: 'turn-1',
      speaker: 'user',
      text: 'The reason we chose Algolia was',
      startTime: 1000,
      endTime: 3000,
      isFinal: true,
    });

    // Advance 1
    tracker.processTurn({
      id: 'turn-2',
      speaker: 'user',
      text: 'because it reduces database load significantly',
      startTime: 3100,
      endTime: 5000,
      isFinal: true,
    });

    // Advance 2 - should complete
    const event = tracker.processTurn({
      id: 'turn-3',
      speaker: 'user',
      text: 'due to existing caching infrastructure and faster latency',
      startTime: 5100,
      endTime: 7000,
      isFinal: true,
    });

    expect(event?.reason).toBe('completed');
    expect(tracker.getActiveThought()?.status).toBe('completed');
  });
});

describe('AgendaTrackerEngine', () => {
  const sampleAgenda: AgendaItem[] = [
    {
      id: 'item-1',
      title: 'Search redesign',
      order: 1,
      status: 'pending',
      talkingPoints: ['Clean visual interface', 'Instant keyboard navigation'],
    },
    {
      id: 'item-2',
      title: 'Mobile search',
      order: 2,
      status: 'pending',
      talkingPoints: ['Touch optimized targets', 'Lower payload size'],
    },
    {
      id: 'item-3',
      title: 'Accessibility',
      order: 3,
      status: 'pending',
      talkingPoints: ['ARIA combobox patterns'],
    },
  ];

  it('progresses agenda items based on speech topic matches', () => {
    const tracker = new AgendaTrackerEngine();
    tracker.setAgenda(sampleAgenda);

    expect(tracker.getRemainingItems()).toHaveLength(3);
    expect(tracker.getCoveredItems()).toHaveLength(0);

    // Turn discussing first topic
    tracker.processTurn({
      id: 'turn-1',
      speaker: 'user',
      text: "Let's begin by discussing our search redesign and keyboard navigation.",
      startTime: 1000,
      endTime: 4000,
      isFinal: true,
    });

    expect(tracker.getCurrentTopic()).toBe('Search redesign');

    // Turn moving to second topic
    tracker.processTurn({
      id: 'turn-2',
      speaker: 'user',
      text: 'Moving on to mobile search and touch targets.',
      startTime: 5000,
      endTime: 8000,
      isFinal: true,
    });

    expect(tracker.getCurrentTopic()).toBe('Mobile search');
    expect(tracker.getCoveredItems()).toContain('Search redesign');
    expect(tracker.getRemainingItems()).toContain('Accessibility');
  });
});

describe('QuestionDetector', () => {
  it('detects and resolves questions from other meeting participants', () => {
    const detector = new QuestionDetector();

    // Colleague asks question
    const qTurn: TranscriptTurn = {
      id: 'turn-1',
      speaker: 'other',
      text: 'Does Algolia support mobile search filtering?',
      startTime: 1000,
      endTime: 3000,
      isFinal: true,
    };

    const qEvent = detector.processTurn(qTurn);
    expect(qEvent?.action).toBe('detected');
    expect(detector.getUnresolvedQuestions()).toHaveLength(1);
    expect(detector.getAnsweredQuestions()).toHaveLength(0);

    // User answers question
    const aTurn: TranscriptTurn = {
      id: 'turn-2',
      speaker: 'user',
      text: 'Yes, it supports full faceted filtering on mobile apps.',
      startTime: 3200,
      endTime: 5500,
      isFinal: true,
    };

    const aEvent = detector.processTurn(aTurn);
    expect(aEvent?.action).toBe('resolved');
    expect(detector.getUnresolvedQuestions()).toHaveLength(0);
    expect(detector.getAnsweredQuestions()).toHaveLength(1);
    expect(detector.getAnsweredQuestions()[0]?.answerTurnId).toBe('turn-2');
  });
});

describe('MeetingIntelligenceEngine (Canonical Abandoned Thought Scenario UC4)', () => {
  it('executes full PRD UC4 abandoned thought recovery workflow', () => {
    const engine = new MeetingIntelligenceEngine();

    // 1. User starts explaining Algolia
    engine.processTurn({
      id: 'turn-1',
      speaker: 'user',
      text: 'The reason we chose Algolia was',
      startTime: 1000,
      endTime: 3000,
      isFinal: true,
    });

    expect(engine.getState().activeThought?.topic).toBe('Search architecture');

    // 2. Colleague interrupts with question
    engine.processTurn({
      id: 'turn-2',
      speaker: 'other',
      text: 'Does it support filtering on mobile?',
      startTime: 3200,
      endTime: 5000,
      isFinal: true,
    });

    expect(engine.getState().unresolvedQuestions).toHaveLength(1);
    expect(engine.getState().abandonedThoughts).toHaveLength(1);

    // 3. User answers the question
    engine.processTurn({
      id: 'turn-3',
      speaker: 'user',
      text: 'Yes, absolutely, mobile filtering works out of the box.',
      startTime: 5200,
      endTime: 8000,
      isFinal: true,
    });

    expect(engine.getState().unresolvedQuestions).toHaveLength(0);
    expect(engine.getState().answeredQuestions).toHaveLength(1);
    expect(engine.getState().abandonedThoughts).toHaveLength(1);

    // 4. Meeting Memory surfaces recovery cue for the abandoned thought
    const recoveryIntervention = engine.recoverAbandonedThought();
    expect(recoveryIntervention).toBeDefined();
    expect(recoveryIntervention?.type).toBe('recovery');
    expect(recoveryIntervention?.text).toContain('Search architecture');
    expect(engine.getState().abandonedThoughts).toHaveLength(0);
    expect(engine.getState().activeThought?.status).toBe('recovered');

    // 5. Ephemeral session discard wipes all memory
    engine.clearSession();
    expect(engine.getState().recentTranscript).toHaveLength(0);
    expect(engine.getState().activeThought).toBeUndefined();
    expect(engine.getState().abandonedThoughts).toHaveLength(0);
    expect(engine.getState().unresolvedQuestions).toHaveLength(0);
  });
});
