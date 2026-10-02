import { ipcMain } from 'electron';
import {
  IPC_CHANNELS,
  HudSettings,
  MeetingState,
  Intervention,
  logger,
} from '@meeting-memory/shared';
import {
  getHudWindow,
  getCurrentSettings,
  updateCurrentSettings,
  toggleHudCollapse,
} from '../windows/hudWindow';

// Initial placeholder state for Phase 01 matching PRD specifications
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
  recentTranscript: [
    {
      id: 'turn-1',
      speaker: 'user',
      text: 'First we shipped the full search redesign with suggested queries.',
      startTime: Date.now() - 35000,
      endTime: Date.now() - 28000,
      isFinal: true,
    },
    {
      id: 'turn-2',
      speaker: 'user',
      text: 'The reason we chose Algolia was...',
      startTime: Date.now() - 8000,
      endTime: Date.now() - 2000,
      isFinal: true,
    },
  ],
  activeThought: {
    id: 'thought-1',
    topic: 'Search architecture',
    intendedClaim: 'Explain why Algolia was selected',
    sentenceStart: 'The reason we chose Algolia was',
    supportingFacts: ['Existing infrastructure', 'Lower database load', 'Faster search'],
    relatedContextIds: ['slide-14', 'notes-search-arch'],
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
    sourceIds: ['slide-14', 'notes-3'],
    createdAt: Date.now() - 1500,
  },
  status: 'listening',
};

export function broadcastMeetingState(state: MeetingState): void {
  const win = getHudWindow();
  if (win && !win.isDestroyed()) {
    win.webContents.send(IPC_CHANNELS.ON_MEETING_STATE_UPDATE, state);
  }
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

  ipcMain.handle(IPC_CHANNELS.MEETING_START, (_event, meetingId?: string): MeetingState => {
    currentMeetingState = {
      ...currentMeetingState,
      meetingId: meetingId || `session-${Date.now()}`,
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
    // Ephemeral discard - wipe live session data
    currentMeetingState = {
      ...currentMeetingState,
      recentTranscript: [],
      activeThought: undefined,
      abandonedThoughts: [],
      detectedFumble: undefined,
      lastIntervention: undefined,
      status: 'idle',
    };
    broadcastMeetingState(currentMeetingState);
    logger.info('Live meeting session data discarded per ephemeral privacy policy');
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.MEETING_TRIGGER_FALLBACK, (): Intervention | null => {
    // Explicit manual retrieval trigger (Ctrl + Space)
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

  logger.info('Registered all IPC handlers successfully');
}
