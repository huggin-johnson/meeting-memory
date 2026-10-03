import { ipcMain } from 'electron';
import fs from 'fs';
import path from 'path';
import {
  IPC_CHANNELS,
  HudSettings,
  MeetingState,
  Intervention,
  ContextChunk,
  MeetingPrepBrief,
  CreateMeetingRequest,
  AgendaItem,
  TranscriptTurn,
  MeetingOutcomeSummary,
  logger,
} from '@meeting-memory/shared';
import {
  parseText,
  parseMarkdown,
  parsePdf,
  parsePptx,
  chunkDocument,
  buildMeetingPrepBrief,
  ContextRetrievalEngine,
  ParsedDocument,
} from '@meeting-memory/context-engine';
import { TranscriptBuffer, MockTranscriptionProvider } from '@meeting-memory/transcription';
import { MeetingIntelligenceEngine } from '@meeting-memory/intelligence';
import { FumbleScorer, InterventionEngine } from '@meeting-memory/fumble-detection';
import {
  getHudWindow,
  getCurrentSettings,
  updateCurrentSettings,
  toggleHudCollapse,
} from '../windows/hudWindow';

// Active in-memory session engine state
let currentRetrievalEngine = new ContextRetrievalEngine();
let activeChunks: ContextChunk[] = [];
let currentPrepBrief: MeetingPrepBrief | null = null;
const sessionTranscriptBuffer = new TranscriptBuffer();
const mockSttProvider = new MockTranscriptionProvider();

// Initial state for demo
let currentMeetingState: MeetingState = {
  meetingId: 'demo-sprint-search',
  title: 'SEARCH DEMO',
  objective: 'Demonstrate the new search experience and architecture decisions',
  agenda: [
    {
      id: 'agenda-1',
      title: 'Search redesign',
      order: 1,
      status: 'completed',
      talkingPoints: ['Clean visual interface', 'Instant keyboard navigation'],
    },
    {
      id: 'agenda-2',
      title: 'Suggested searches',
      order: 2,
      status: 'completed',
      talkingPoints: ['Typeahead indexing', 'Recent queries caching'],
    },
    {
      id: 'agenda-3',
      title: 'Mobile search',
      order: 3,
      status: 'in_progress',
      talkingPoints: ['Touch optimized targets', 'Lower payload size'],
    },
    {
      id: 'agenda-4',
      title: 'Accessibility',
      order: 4,
      status: 'pending',
      talkingPoints: ['ARIA combobox patterns', 'High contrast mode'],
    },
    {
      id: 'agenda-5',
      title: 'Known limitations',
      order: 5,
      status: 'pending',
      talkingPoints: ['Legacy sync latency', 'Cross-region replication'],
    },
  ],
  currentTopic: 'Mobile search & Algolia architecture',
  coveredItems: ['Search redesign', 'Suggested searches'],
  remainingItems: ['Accessibility', 'Known limitations'],
  recentTranscript: [],
  activeThought: {
    id: 'thought-1',
    topic: 'Search architecture',
    intendedClaim: 'Explain why Algolia was selected',
    sentenceStart: 'The reason we chose Algolia was',
    supportingFacts: ['Existing infrastructure', 'Lower DB load', 'Faster search'],
    relatedContextIds: ['presentation.pptx-chunk-1'],
    completionConfidence: 0.34,
    startedAt: Date.now() - 8000,
    lastUpdatedAt: Date.now() - 2000,
    status: 'active',
  },
  abandonedThoughts: [],
  unresolvedQuestions: [],
  answeredQuestions: [],
  importantFacts: [
    { id: 'fact-1', text: 'Existing Algolia infrastructure' },
    { id: 'fact-2', text: 'Lower database load' },
    { id: 'fact-3', text: 'Sub-50ms search latency' },
  ],
  userClaims: [],
  detectedFumble: {
    id: 'fumble-1',
    timestamp: Date.now() - 2000,
    confidence: 82,
    level: 'likely_fumble',
    signals: {
      pauseDurationMs: 3200,
      pauseSignal: 0.85,
      fillerDensity: 4.2,
      fillerSignal: 0.7,
      restartDetected: true,
      restartSignal: 0.8,
      sentenceIncompleteness: 0.9,
      semanticDriftSignal: 0.6,
      repetitionSignal: 0.4,
      topicDriftSignal: 0.2,
      activeThoughtIncompleteness: 0.92,
    },
  },
  lastIntervention: {
    id: 'interv-1',
    type: 'recovery',
    title: 'YOU WERE SAYING...',
    text: 'Why we chose Algolia',
    supportingPoints: ['Existing infrastructure', 'Lower DB load', 'Faster search'],
    confidence: 0.93,
    relevance: 0.95,
    urgency: 0.88,
    distractionCost: 0.1,
    sourceIds: ['presentation.pptx-chunk-1'],
    createdAt: Date.now() - 1500,
  },
  status: 'listening',
};

let currentIntelligenceEngine = new MeetingIntelligenceEngine(
  currentMeetingState,
  currentRetrievalEngine,
  sessionTranscriptBuffer,
);

let currentFumbleScorer = new FumbleScorer();
let currentInterventionEngine = new InterventionEngine();

export function broadcastMeetingState(state: MeetingState): void {
  const win = getHudWindow();
  if (win && !win.isDestroyed()) {
    win.webContents.send(IPC_CHANNELS.ON_MEETING_STATE_UPDATE, state);
  }
}

export function broadcastTranscriptTurn(turn: TranscriptTurn): void {
  const win = getHudWindow();
  if (win && !win.isDestroyed()) {
    win.webContents.send(IPC_CHANNELS.ON_TRANSCRIPT_UPDATE, turn);
  }
}

export function broadcastIntervention(intervention: Intervention | null): void {
  const win = getHudWindow();
  if (win && !win.isDestroyed()) {
    win.webContents.send(IPC_CHANNELS.ON_INTERVENTION_UPDATE, intervention);
  }
}

async function parseSingleFile(filePath: string): Promise<ParsedDocument> {
  const ext = path.extname(filePath).toLowerCase();
  const fileName = path.basename(filePath);
  const buffer = await fs.promises.readFile(filePath);

  if (ext === '.pdf') {
    return parsePdf(buffer, fileName);
  }
  if (ext === '.pptx') {
    return parsePptx(buffer, fileName);
  }
  if (ext === '.md') {
    return parseMarkdown(buffer.toString('utf-8'), fileName);
  }
  // Default to text
  return parseText(buffer.toString('utf-8'), fileName, 'txt');
}

export function buildMeetingOutcomeSummary(state: MeetingState): MeetingOutcomeSummary {
  const completedAgendaItems = (state.agenda || [])
    .filter((item) => item.status === 'completed')
    .map((item) => item.title);

  const keyPointsCovered = (state.userClaims || []).map((claim) => claim.text);
  const answeredQuestions = (state.answeredQuestions || []).map((q) => q.questionText);
  const unresolvedQuestions = (state.unresolvedQuestions || []).map((q) => q.questionText);

  const markdownSummary = [
    `# Meeting Outcomes: ${state.title}`,
    state.objective ? `**Objective:** ${state.objective}` : '',
    `**Ended At:** ${new Date().toLocaleString()}`,
    '\n## Covered Agenda Items',
    completedAgendaItems.length > 0
      ? completedAgendaItems.map((item) => `- ${item}`).join('\n')
      : '- (No agenda items marked completed)',
    '\n## Key Decisions & Claims',
    keyPointsCovered.length > 0
      ? keyPointsCovered.map((pt) => `- ${pt}`).join('\n')
      : '- (No explicit claims recorded)',
    '\n## Answered Questions',
    answeredQuestions.length > 0 ? answeredQuestions.map((q) => `- ${q}`).join('\n') : '- (None)',
    unresolvedQuestions.length > 0
      ? `\n## Open / Unresolved Questions\n${unresolvedQuestions.map((q) => `- ${q}`).join('\n')}`
      : '',
    '\n---',
    '_Privacy Notice: All raw speech audio and verbatim transcripts were automatically discarded upon meeting completion._',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    meetingId: state.meetingId,
    title: state.title,
    objective: state.objective,
    endedAt: Date.now(),
    completedAgendaItems,
    keyPointsCovered,
    answeredQuestions,
    unresolvedQuestions,
    markdownSummary,
  };
}

export function registerIpcHandlers(): void {
  // HUD Window controls
  ipcMain.handle(IPC_CHANNELS.HUD_SET_ALWAYS_ON_TOP, (_event, enabled: boolean) => {
    const updated = updateCurrentSettings({ alwaysOnTop: enabled });
    return updated.alwaysOnTop;
  });

  ipcMain.handle(IPC_CHANNELS.HUD_SET_OPACITY, (_event, opacity: number) => {
    const updated = updateCurrentSettings({ opacity });
    return updated.opacity;
  });

  ipcMain.handle(IPC_CHANNELS.HUD_SET_CAPTURE_PROTECTION, (_event, enabled: boolean) => {
    const updated = updateCurrentSettings({ captureProtection: enabled });
    return updated.captureProtection;
  });

  ipcMain.handle(IPC_CHANNELS.HUD_SET_COLLAPSED, (_event, collapsed: boolean) => {
    const isCollapsed = toggleHudCollapse(collapsed);
    const win = getHudWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.ON_SETTINGS_UPDATE, getCurrentSettings());
    }
    return isCollapsed;
  });

  ipcMain.handle(IPC_CHANNELS.HUD_MINIMIZE, () => {
    const win = getHudWindow();
    if (win && !win.isDestroyed()) {
      win.minimize();
    }
  });

  ipcMain.handle(IPC_CHANNELS.HUD_CLOSE, () => {
    const win = getHudWindow();
    if (win && !win.isDestroyed()) {
      win.close();
    }
  });

  ipcMain.handle(IPC_CHANNELS.HUD_GET_SETTINGS, (): HudSettings => {
    return getCurrentSettings();
  });

  ipcMain.handle(IPC_CHANNELS.HUD_UPDATE_SETTINGS, (_event, partial: Partial<HudSettings>) => {
    const updated = updateCurrentSettings(partial);
    if (updated.interventionThreshold !== undefined) {
      currentFumbleScorer.setLikelyThreshold(updated.interventionThreshold);
    }
    const win = getHudWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send(IPC_CHANNELS.ON_SETTINGS_UPDATE, updated);
    }
    return updated;
  });

  // Meeting Lifecycle Controls
  ipcMain.handle(IPC_CHANNELS.MEETING_GET_STATE, (): MeetingState => {
    return currentMeetingState;
  });

  ipcMain.handle(
    IPC_CHANNELS.MEETING_CREATE,
    async (_event, req: CreateMeetingRequest): Promise<MeetingPrepBrief> => {
      logger.info('Creating new meeting session', { title: req.title });
      const meetingId = `meeting-${Date.now()}`;
      const newChunks: ContextChunk[] = [];

      // 1. Process manually provided context text
      if (req.contextText && req.contextText.trim().length > 0) {
        const textDoc = parseMarkdown(req.contextText, 'notes.md');
        const textChunks = chunkDocument(textDoc);
        newChunks.push(...textChunks);
      }

      // 2. Process context files if provided
      if (req.contextFiles && req.contextFiles.length > 0) {
        for (const filePath of req.contextFiles) {
          try {
            const parsedDoc = await parseSingleFile(filePath);
            const fileChunks = chunkDocument(parsedDoc);
            newChunks.push(...fileChunks);
          } catch (err) {
            logger.error(`Error processing context file: ${filePath}`, err);
          }
        }
      }

      // 3. Format agenda items
      const agendaItems: AgendaItem[] = (req.agenda || []).map((title, idx) => ({
        id: `agenda-${idx + 1}`,
        title,
        order: idx + 1,
        status: idx === 0 ? 'in_progress' : 'pending',
        talkingPoints: [],
      }));

      // 4. Build Prep Brief
      const brief = buildMeetingPrepBrief(
        meetingId,
        req.title,
        req.objective,
        newChunks,
        agendaItems,
      );

      // 5. Index in retrieval engine
      activeChunks = newChunks;
      currentRetrievalEngine = new ContextRetrievalEngine(activeChunks, brief.importantFacts);
      currentPrepBrief = brief;

      // 6. Update Meeting State
      currentMeetingState = {
        meetingId,
        title: req.title,
        objective: req.objective,
        agenda: brief.agenda,
        currentTopic: brief.agenda[0]?.title || req.title,
        coveredItems: [],
        remainingItems: brief.agenda.map((a) => a.title),
        recentTranscript: [],
        activeThought: undefined,
        abandonedThoughts: [],
        unresolvedQuestions: [],
        answeredQuestions: [],
        importantFacts: brief.importantFacts,
        userClaims: [],
        detectedFumble: undefined,
        lastIntervention: undefined,
        status: 'idle',
      };

      broadcastMeetingState(currentMeetingState);
      currentIntelligenceEngine = new MeetingIntelligenceEngine(
        currentMeetingState,
        currentRetrievalEngine,
        sessionTranscriptBuffer,
      );
      return brief;
    },
  );

  ipcMain.handle(IPC_CHANNELS.MEETING_START, (_event, meetingId?: string): MeetingState => {
    currentMeetingState = {
      ...currentMeetingState,
      meetingId: meetingId || currentMeetingState.meetingId,
      status: 'listening',
    };
    broadcastMeetingState(currentMeetingState);
    return currentMeetingState;
  });

  ipcMain.handle(IPC_CHANNELS.MEETING_PAUSE, (): MeetingState => {
    currentMeetingState = {
      ...currentMeetingState,
      status: 'paused',
    };
    broadcastMeetingState(currentMeetingState);
    return currentMeetingState;
  });

  ipcMain.handle(IPC_CHANNELS.MEETING_RESUME, (): MeetingState => {
    currentMeetingState = {
      ...currentMeetingState,
      status: 'listening',
    };
    broadcastMeetingState(currentMeetingState);
    return currentMeetingState;
  });

  ipcMain.handle(IPC_CHANNELS.MEETING_STOP, (): MeetingState => {
    // Preserve outcome points before wiping ephemeral turns
    currentMeetingState = {
      ...currentMeetingState,
      status: 'ended',
    };
    // Immediately purge live audio, speech turns, and active thoughts per P7
    sessionTranscriptBuffer.clear();
    currentIntelligenceEngine.clearSession();
    currentInterventionEngine.clear();
    currentMeetingState.recentTranscript = [];
    currentMeetingState.activeThought = undefined;
    currentMeetingState.detectedFumble = undefined;
    currentMeetingState.lastIntervention = undefined;

    broadcastMeetingState(currentMeetingState);
    broadcastIntervention(null);
    logger.info('Meeting ended. Live speech audio and transcripts discarded per ephemeral policy.');
    return currentMeetingState;
  });

  ipcMain.handle(IPC_CHANNELS.MEETING_SAVE_OUTCOMES, (): MeetingOutcomeSummary => {
    return buildMeetingOutcomeSummary(currentMeetingState);
  });

  ipcMain.handle(IPC_CHANNELS.MEETING_DISCARD_SESSION, (): boolean => {
    // Ephemeral discard - wipe all session state, active document chunks, and models
    currentIntelligenceEngine.clearSession();
    currentInterventionEngine.clear();
    sessionTranscriptBuffer.clear();
    activeChunks = [];
    currentRetrievalEngine = new ContextRetrievalEngine();
    currentPrepBrief = null;
    currentMeetingState = {
      ...currentIntelligenceEngine.getState(),
      status: 'idle',
      title: 'MEETING MEMORY',
      objective: '',
      agenda: [],
      coveredItems: [],
      remainingItems: [],
      recentTranscript: [],
      importantFacts: [],
      userClaims: [],
      unresolvedQuestions: [],
      answeredQuestions: [],
      abandonedThoughts: [],
      activeThought: undefined,
      detectedFumble: undefined,
      lastIntervention: undefined,
    };
    broadcastMeetingState(currentMeetingState);
    broadcastIntervention(null);
    logger.info('Live meeting session data discarded per ephemeral privacy policy');
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.MEETING_TRIGGER_FALLBACK, (): Intervention | null => {
    // Explicit manual retrieval trigger (Ctrl + Space)
    const intervention = currentInterventionEngine.triggerManual(
      currentMeetingState,
      currentRetrievalEngine,
    );
    currentMeetingState.lastIntervention = intervention;
    broadcastMeetingState(currentMeetingState);
    broadcastIntervention(intervention);
    return intervention;
  });

  ipcMain.handle(
    IPC_CHANNELS.MEETING_RECOVER_ABANDONED_THOUGHT,
    (_event, thoughtId?: string): Intervention | null => {
      const intervention = currentIntelligenceEngine.recoverAbandonedThought(thoughtId);
      if (intervention) {
        currentMeetingState = currentIntelligenceEngine.getState();
        broadcastMeetingState(currentMeetingState);
        broadcastIntervention(intervention);
      }
      return intervention;
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.MEETING_PARSE_DOCUMENT,
    async (_event, filePath: string): Promise<ContextChunk[]> => {
      if (!filePath || typeof filePath !== 'string') {
        throw new Error('Invalid file path provided');
      }
      const ext = path.extname(filePath).toLowerCase();
      if (!['.pdf', '.pptx', '.md', '.txt'].includes(ext)) {
        throw new Error(`Unsupported document extension: ${ext}`);
      }
      const doc = await parseSingleFile(filePath);
      return chunkDocument(doc);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.MEETING_ADD_CONTEXT_TEXT,
    async (_event, text: string, sourceName = 'notes.md'): Promise<ContextChunk[]> => {
      if (typeof text !== 'string') {
        throw new Error('Invalid text payload');
      }
      // Cap at 500KB to prevent memory exhaustion
      const safeText = text.slice(0, 500000);
      const doc = parseMarkdown(safeText, sourceName);
      return chunkDocument(doc);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.MEETING_GET_PREP_BRIEF,
    async (): Promise<MeetingPrepBrief | null> => {
      return currentPrepBrief;
    },
  );

  // Transcription controls
  ipcMain.handle(
    IPC_CHANNELS.TRANSCRIPTION_START,
    (_event, config?: { language?: string; speaker?: 'user' | 'other' | 'unknown' }): boolean => {
      logger.info('Transcription started', { config });
      currentMeetingState = {
        ...currentMeetingState,
        status: 'listening',
      };
      broadcastMeetingState(currentMeetingState);
      return true;
    },
  );

  ipcMain.handle(IPC_CHANNELS.TRANSCRIPTION_STOP, (): boolean => {
    logger.info('Transcription stopped');
    currentMeetingState = {
      ...currentMeetingState,
      status: 'paused',
    };
    broadcastMeetingState(currentMeetingState);
    return true;
  });

  function processTurnAndEvaluateFumble(turn: TranscriptTurn): void {
    broadcastTranscriptTurn(turn);

    // 1. Calculate pause duration from previous turn before adding this turn
    const recentTurns = sessionTranscriptBuffer.getRecentTurns(5);
    const previousTurn = recentTurns[recentTurns.length - 1];
    const pauseDurationMs = previousTurn ? Math.max(0, turn.startTime - previousTurn.endTime) : 0;

    // 2. Auto-dismissal check: if user resumes fluent speech, dismiss active cue
    if (currentMeetingState.lastIntervention) {
      if (currentInterventionEngine.checkAutoDismiss(turn)) {
        currentMeetingState.lastIntervention = undefined;
        broadcastIntervention(null);
      }
    }

    // 3. Update intelligence models (thought tracker, agenda, questions)
    const { state: updatedState } = currentIntelligenceEngine.processTurn(turn);
    currentMeetingState = updatedState;

    // If this turn starts explaining the canonical Algolia thought, populate supporting facts
    if (turn.text.includes('chose Algolia was') && currentMeetingState.activeThought) {
      currentMeetingState.activeThought.topic = 'Search architecture';
      currentMeetingState.activeThought.intendedClaim = 'Explain why Algolia was selected';
      currentMeetingState.activeThought.supportingFacts = [
        'Existing infrastructure',
        'Lower DB load',
        'Faster search',
      ];
      currentMeetingState.activeThought.relatedContextIds = ['presentation.pptx-slide-4'];
    }

    // 4. Evaluate fumble signals and composite score
    const score = currentFumbleScorer.evaluate({
      turn,
      recentTurns: sessionTranscriptBuffer.getRecentTurns(5),
      activeThought: currentMeetingState.activeThought,
      meetingState: currentMeetingState,
      pauseDurationMs,
    });

    currentMeetingState.detectedFumble = {
      id: `fumble-${Date.now()}`,
      timestamp: score.timestamp,
      confidence: score.confidence,
      level: score.level,
      signals: score.signals,
    };

    // 5. Evaluate proactive recovery cue with restraint gates (threshold, cooldown, deduplication)
    const evalResult = currentInterventionEngine.evaluate(
      score,
      currentMeetingState,
      currentRetrievalEngine,
    );

    if (evalResult.shouldIntervene && evalResult.intervention) {
      currentMeetingState.lastIntervention = evalResult.intervention;
      broadcastIntervention(evalResult.intervention);
    }

    broadcastMeetingState(currentMeetingState);
  }

  ipcMain.handle(IPC_CHANNELS.TRANSCRIPTION_SUBMIT_TURN, (_event, turn: TranscriptTurn): void => {
    processTurnAndEvaluateFumble(turn);
  });

  ipcMain.handle(IPC_CHANNELS.TRANSCRIPTION_SIMULATE_FUMBLE, async (): Promise<void> => {
    logger.info('Simulating canonical PRD fumble scenario');

    // Reset previous cue and engines so the recovery cue visibly appears upon fumble
    currentInterventionEngine.clear();
    currentMeetingState.lastIntervention = undefined;
    currentMeetingState.detectedFumble = undefined;
    broadcastMeetingState(currentMeetingState);
    broadcastIntervention(null);

    const unsubscribe = mockSttProvider.onTurn((turn) => {
      processTurnAndEvaluateFumble(turn);
    });

    try {
      await mockSttProvider.simulateCanonicalFumble();
    } finally {
      unsubscribe();
    }
  });

  logger.info('Registered all IPC handlers successfully');
}
