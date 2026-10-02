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
    currentMeetingState = {
      ...currentMeetingState,
      status: 'ended',
    };
    broadcastMeetingState(currentMeetingState);
    return currentMeetingState;
  });

  ipcMain.handle(IPC_CHANNELS.MEETING_DISCARD_SESSION, (): boolean => {
    // Ephemeral discard - wipe live session data per P7
    currentIntelligenceEngine.clearSession();
    currentMeetingState = currentIntelligenceEngine.getState();
    broadcastMeetingState(currentMeetingState);
    broadcastIntervention(null);
    logger.info('Live meeting session data discarded per ephemeral privacy policy');
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.MEETING_TRIGGER_FALLBACK, (): Intervention | null => {
    // Explicit manual retrieval trigger (Ctrl + Space)
    if (activeChunks.length > 0) {
      const result = currentRetrievalEngine.query({
        currentTopic: currentMeetingState.currentTopic,
        activeThoughtTopic: currentMeetingState.activeThought?.topic,
        activeThoughtClaim: currentMeetingState.activeThought?.intendedClaim,
        agendaItemTitle: currentMeetingState.agenda.find((a) => a.status === 'in_progress')?.title,
      });

      if (result.matches.length > 0) {
        const topMatch = result.matches[0];
        const intervention: Intervention = {
          id: `fallback-${Date.now()}`,
          type: 'recovery',
          title: 'YOU WERE SAYING...',
          text: topMatch?.chunk.topic || topMatch?.chunk.text.slice(0, 50) || 'Active point',
          supportingPoints: result.supportingFacts,
          confidence: 1.0,
          relevance: 1.0,
          urgency: 1.0,
          distractionCost: 0,
          sourceIds: result.sourceIds,
          createdAt: Date.now(),
        };
        currentMeetingState.lastIntervention = intervention;
        broadcastMeetingState(currentMeetingState);
        return intervention;
      }
    }

    if (currentMeetingState.activeThought) {
      const fallbackIntervention: Intervention = {
        id: `fallback-${Date.now()}`,
        type: 'recovery',
        title: 'YOU WERE SAYING...',
        text:
          currentMeetingState.activeThought.intendedClaim ||
          currentMeetingState.activeThought.topic,
        supportingPoints: currentMeetingState.activeThought.supportingFacts,
        confidence: 1.0,
        relevance: 1.0,
        urgency: 1.0,
        distractionCost: 0,
        sourceIds: currentMeetingState.activeThought.relatedContextIds,
        createdAt: Date.now(),
      };
      currentMeetingState.lastIntervention = fallbackIntervention;
      broadcastMeetingState(currentMeetingState);
      return fallbackIntervention;
    }
    return null;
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
      const doc = await parseSingleFile(filePath);
      return chunkDocument(doc);
    },
  );

  ipcMain.handle(
    IPC_CHANNELS.MEETING_ADD_CONTEXT_TEXT,
    async (_event, text: string, sourceName = 'notes.md'): Promise<ContextChunk[]> => {
      const doc = parseMarkdown(text, sourceName);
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

  ipcMain.handle(IPC_CHANNELS.TRANSCRIPTION_SUBMIT_TURN, (_event, turn: TranscriptTurn): void => {
    broadcastTranscriptTurn(turn);

    const { state: updatedState } = currentIntelligenceEngine.processTurn(turn);
    currentMeetingState = updatedState;

    const metrics = sessionTranscriptBuffer.getSpeechMetrics();

    // If noticeable fillers or restarts detected, update fumble signal indicators
    if (metrics.fillerCount > 0 || metrics.restartsDetected > 0) {
      currentMeetingState.detectedFumble = {
        id: `fumble-turn-${Date.now()}`,
        timestamp: Date.now(),
        confidence: Math.min(95, 40 + metrics.fillerDensity * 1.5 + metrics.restartsDetected * 15),
        level: metrics.fillerCount >= 2 ? 'likely_fumble' : 'potential_fumble',
        signals: {
          pauseDurationMs: metrics.pauseDurationMs,
          pauseSignal: Math.min(1.0, metrics.pauseDurationMs / 4000),
          fillerDensity: metrics.fillerDensity,
          fillerSignal: Math.min(1.0, metrics.fillerCount / 3),
          restartDetected: metrics.restartsDetected > 0,
          restartSignal: metrics.restartsDetected > 0 ? 0.8 : 0.0,
          sentenceIncompleteness: 0.8,
          semanticDriftSignal: 0.5,
          repetitionSignal: metrics.restartsDetected > 0 ? 0.7 : 0.0,
          topicDriftSignal: 0.2,
          activeThoughtIncompleteness: 0.75,
        },
      };
    }

    broadcastMeetingState(currentMeetingState);
  });

  ipcMain.handle(IPC_CHANNELS.TRANSCRIPTION_SIMULATE_FUMBLE, async (): Promise<void> => {
    logger.info('Simulating canonical PRD fumble scenario');

    // Reset previous cue so the recovery cue visibly appears upon fumble
    currentMeetingState.lastIntervention = undefined;
    currentMeetingState.detectedFumble = undefined;
    broadcastMeetingState(currentMeetingState);
    broadcastIntervention(null);

    const unsubscribe = mockSttProvider.onTurn((turn) => {
      broadcastTranscriptTurn(turn);
      const { state: updatedState } = currentIntelligenceEngine.processTurn(turn);
      currentMeetingState = updatedState;

      // If user starts explaining point ("The reason we chose Algolia was")
      if (turn.text.includes('chose Algolia was')) {
        currentMeetingState.activeThought = {
          id: `thought-${Date.now()}`,
          topic: 'Search architecture',
          intendedClaim: 'Explain why Algolia was selected',
          sentenceStart: 'The reason we chose Algolia was',
          supportingFacts: ['Existing infrastructure', 'Lower DB load', 'Faster search'],
          relatedContextIds: ['presentation.pptx-slide-4'],
          completionConfidence: 0.34,
          startedAt: Date.now() - 3000,
          lastUpdatedAt: Date.now(),
          status: 'active',
        };
        broadcastMeetingState(currentMeetingState);
      }

      // If user begins fumbling ("uh basically so")
      if (turn.text.includes('uh basically so')) {
        currentMeetingState.detectedFumble = {
          id: `fumble-${Date.now()}`,
          timestamp: Date.now(),
          confidence: 85,
          level: 'likely_fumble',
          signals: {
            pauseDurationMs: 3200,
            pauseSignal: 0.88,
            fillerDensity: 75.0,
            fillerSignal: 0.95,
            restartDetected: true,
            restartSignal: 0.8,
            sentenceIncompleteness: 0.92,
            semanticDriftSignal: 0.65,
            repetitionSignal: 0.7,
            topicDriftSignal: 0.2,
            activeThoughtIncompleteness: 0.94,
          },
        };

        const recoveryIntervention: Intervention = {
          id: `recovery-fumble-${Date.now()}`,
          type: 'recovery',
          title: 'YOU WERE SAYING...',
          text: 'Why we chose Algolia',
          supportingPoints: ['Existing infrastructure', 'Lower DB load', 'Faster search'],
          confidence: 0.96,
          relevance: 0.98,
          urgency: 0.91,
          distractionCost: 0.05,
          sourceIds: ['presentation.pptx-slide-4', 'notes.md'],
          createdAt: Date.now(),
        };

        currentMeetingState.lastIntervention = recoveryIntervention;
        broadcastMeetingState(currentMeetingState);
        broadcastIntervention(recoveryIntervention);
      }
    });

    try {
      await mockSttProvider.simulateCanonicalFumble();
    } finally {
      unsubscribe();
    }
  });

  logger.info('Registered all IPC handlers successfully');
}
