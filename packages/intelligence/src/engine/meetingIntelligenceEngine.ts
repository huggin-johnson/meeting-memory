import {
  MeetingState,
  TranscriptTurn,
  Intervention,
  Claim,
  AgendaItem,
} from '@meeting-memory/shared';
import { ContextRetrievalEngine } from '@meeting-memory/context-engine';
import { TranscriptBuffer } from '@meeting-memory/transcription';
import { ThoughtTracker } from '../activeThought/thoughtTracker';
import { AgendaTrackerEngine } from '../agenda/agendaTracker';
import { QuestionDetector } from '../questions/questionDetector';
import { IntelligenceEvent, IntelligenceProcessResult } from '../types';

export class MeetingIntelligenceEngine {
  private state: MeetingState;
  private readonly thoughtTracker: ThoughtTracker;
  private readonly agendaTracker: AgendaTrackerEngine;
  private readonly questionDetector: QuestionDetector;
  private readonly transcriptBuffer: TranscriptBuffer;
  private retrievalEngine?: ContextRetrievalEngine;

  constructor(
    initialState?: Partial<MeetingState>,
    retrievalEngine?: ContextRetrievalEngine,
    transcriptBuffer?: TranscriptBuffer,
  ) {
    this.thoughtTracker = new ThoughtTracker();
    this.agendaTracker = new AgendaTrackerEngine();
    this.questionDetector = new QuestionDetector();
    this.transcriptBuffer = transcriptBuffer || new TranscriptBuffer();
    this.retrievalEngine = retrievalEngine;

    this.state = {
      meetingId: initialState?.meetingId || `meeting-${Date.now()}`,
      title: initialState?.title || 'Active Meeting',
      objective: initialState?.objective || 'General Discussion',
      agenda: initialState?.agenda || [],
      currentTopic: initialState?.currentTopic,
      coveredItems: initialState?.coveredItems || [],
      remainingItems: initialState?.remainingItems || [],
      recentTranscript: [],
      activeThought: initialState?.activeThought,
      abandonedThoughts: initialState?.abandonedThoughts || [],
      unresolvedQuestions: initialState?.unresolvedQuestions || [],
      answeredQuestions: initialState?.answeredQuestions || [],
      importantFacts: initialState?.importantFacts || [],
      userClaims: initialState?.userClaims || [],
      detectedFumble: initialState?.detectedFumble,
      lastIntervention: initialState?.lastIntervention,
      status: initialState?.status || 'listening',
    };

    if (this.state.agenda.length > 0) {
      this.agendaTracker.setAgenda(this.state.agenda);
    }
  }

  public setRetrievalEngine(engine: ContextRetrievalEngine): void {
    this.retrievalEngine = engine;
  }

  public setAgenda(items: AgendaItem[]): void {
    this.state.agenda = items;
    this.agendaTracker.setAgenda(items);
    this.state.coveredItems = this.agendaTracker.getCoveredItems();
    this.state.remainingItems = this.agendaTracker.getRemainingItems();
    this.state.currentTopic = this.agendaTracker.getCurrentTopic();
  }

  public getState(): MeetingState {
    return { ...this.state };
  }

  /**
   * Processes an incoming spoken transcript turn and updates all intelligence models.
   */
  public processTurn(turn: TranscriptTurn): IntelligenceProcessResult {
    const events: IntelligenceEvent[] = [];

    // 1. Buffer transcript
    this.transcriptBuffer.addTurn(turn);
    this.state.recentTranscript = this.transcriptBuffer.getAllTurns();

    // 2. Question detection
    const questionEvent = this.questionDetector.processTurn(turn);
    if (questionEvent) {
      events.push(questionEvent);
      this.state.unresolvedQuestions = this.questionDetector.getUnresolvedQuestions();
      this.state.answeredQuestions = this.questionDetector.getAnsweredQuestions();
    }

    // 3. Active Thought tracking
    const thoughtEvent = this.thoughtTracker.processTurn(turn);
    if (thoughtEvent) {
      events.push(thoughtEvent);
      this.state.activeThought = this.thoughtTracker.getActiveThought();
      this.state.abandonedThoughts = this.thoughtTracker.getAbandonedThoughts();
    }

    // 4. Agenda tracking
    const agendaEvent = this.agendaTracker.processTurn(turn);
    if (agendaEvent) {
      events.push(agendaEvent);
      this.state.agenda = this.agendaTracker.getAgenda();
      this.state.coveredItems = this.agendaTracker.getCoveredItems();
      this.state.remainingItems = this.agendaTracker.getRemainingItems();
      this.state.currentTopic = this.agendaTracker.getCurrentTopic();
    }

    // 5. Track claims from user
    if (turn.speaker === 'user' && turn.text.length > 20 && !turn.text.includes('?')) {
      const claim: Claim = {
        id: `claim-${Date.now()}`,
        text: turn.text,
        expressedAt: Date.now(),
        confidence: turn.confidence || 0.9,
      };
      this.state.userClaims.push(claim);
      if (this.state.userClaims.length > 20) {
        this.state.userClaims = this.state.userClaims.slice(-20);
      }
    }

    return {
      state: { ...this.state },
      events,
    };
  }

  /**
   * Recovers the most recent abandoned thought (PRD UC4 - Abandoned thought recovery).
   */
  public recoverAbandonedThought(thoughtId?: string): Intervention | null {
    const abandonedList = this.thoughtTracker.getAbandonedThoughts();
    if (abandonedList.length === 0) {
      return null;
    }

    const targetThought = thoughtId
      ? abandonedList.find((t) => t.id === thoughtId)
      : abandonedList[abandonedList.length - 1];

    if (!targetThought) {
      return null;
    }

    // Recover thought in tracker
    this.thoughtTracker.recoverThought(targetThought.id);
    this.state.activeThought = this.thoughtTracker.getActiveThought();
    this.state.abandonedThoughts = this.thoughtTracker.getAbandonedThoughts();

    // Query retrieval engine if available to fetch supporting points
    let supportingPoints = targetThought.supportingFacts;
    let sourceIds = targetThought.relatedContextIds;

    if (this.retrievalEngine) {
      const queryResult = this.retrievalEngine.query({
        currentTopic: targetThought.topic,
        activeThoughtTopic: targetThought.topic,
        activeThoughtClaim: targetThought.intendedClaim,
      });

      if (queryResult.supportingFacts.length > 0) {
        supportingPoints = queryResult.supportingFacts;
      }
      if (queryResult.sourceIds.length > 0) {
        sourceIds = queryResult.sourceIds;
      }
    }

    const intervention: Intervention = {
      id: `interv-recover-${Date.now()}`,
      type: 'recovery',
      title: 'YOU WERE SAYING...',
      text: targetThought.intendedClaim || targetThought.topic,
      supportingPoints:
        supportingPoints.length > 0 ? supportingPoints : ['Return to your active point'],
      confidence: 0.95,
      relevance: 0.97,
      urgency: 0.9,
      distractionCost: 0.05,
      sourceIds,
      createdAt: Date.now(),
    };

    this.state.lastIntervention = intervention;
    return intervention;
  }

  /**
   * Ephemeral wipe per Product Principle P7 (zero disk persistence).
   */
  public clearSession(): void {
    this.thoughtTracker.clear();
    this.agendaTracker.clear();
    this.questionDetector.clear();
    this.transcriptBuffer.clear();

    this.state = {
      ...this.state,
      recentTranscript: [],
      activeThought: undefined,
      abandonedThoughts: [],
      unresolvedQuestions: [],
      answeredQuestions: [],
      userClaims: [],
      detectedFumble: undefined,
      lastIntervention: undefined,
      status: 'idle',
    };
  }
}
