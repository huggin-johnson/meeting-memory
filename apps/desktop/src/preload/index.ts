import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';
import {
  IPC_CHANNELS,
  MeetingMemoryApi,
  HudSettings,
  MeetingState,
  TranscriptTurn,
  Intervention,
  FumbleEvent,
  MeetingPrepBrief,
  ContextChunk,
  CreateMeetingRequest,
  MeetingOutcomeSummary,
} from '@meeting-memory/shared';

const api: MeetingMemoryApi = {
  // HUD window operations
  setAlwaysOnTop: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.HUD_SET_ALWAYS_ON_TOP, enabled),

  setOpacity: (opacity: number): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.HUD_SET_OPACITY, opacity),

  setCaptureProtection: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.HUD_SET_CAPTURE_PROTECTION, enabled),

  setCollapsed: (collapsed: boolean): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.HUD_SET_COLLAPSED, collapsed),

  setClickThrough: (enabled: boolean): Promise<boolean> =>
    ipcRenderer.invoke(IPC_CHANNELS.HUD_SET_CLICK_THROUGH, enabled),

  minimizeHud: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.HUD_MINIMIZE),

  closeHud: (): Promise<void> => ipcRenderer.invoke(IPC_CHANNELS.HUD_CLOSE),

  getSettings: (): Promise<HudSettings> => ipcRenderer.invoke(IPC_CHANNELS.HUD_GET_SETTINGS),

  updateSettings: (settings: Partial<HudSettings>): Promise<HudSettings> =>
    ipcRenderer.invoke(IPC_CHANNELS.HUD_UPDATE_SETTINGS, settings),

  // Meeting operations
  getMeetingState: (): Promise<MeetingState> => ipcRenderer.invoke(IPC_CHANNELS.MEETING_GET_STATE),

  createMeeting: (data: CreateMeetingRequest): Promise<MeetingPrepBrief> =>
    ipcRenderer.invoke(IPC_CHANNELS.MEETING_CREATE, data),

  startMeeting: (meetingId?: string): Promise<MeetingState> =>
    ipcRenderer.invoke(IPC_CHANNELS.MEETING_START, meetingId),

  pauseMeeting: (): Promise<MeetingState> => ipcRenderer.invoke(IPC_CHANNELS.MEETING_PAUSE),

  resumeMeeting: (): Promise<MeetingState> => ipcRenderer.invoke(IPC_CHANNELS.MEETING_RESUME),

  stopMeeting: (): Promise<MeetingState> => ipcRenderer.invoke(IPC_CHANNELS.MEETING_STOP),

  saveOutcomes: (): Promise<MeetingOutcomeSummary> =>
    ipcRenderer.invoke(IPC_CHANNELS.MEETING_SAVE_OUTCOMES),

  discardSession: (): Promise<boolean> => ipcRenderer.invoke(IPC_CHANNELS.MEETING_DISCARD_SESSION),

  triggerFallback: (): Promise<Intervention | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.MEETING_TRIGGER_FALLBACK),

  recoverAbandonedThought: (thoughtId?: string): Promise<Intervention | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.MEETING_RECOVER_ABANDONED_THOUGHT, thoughtId),

  // Context preparation operations
  parseContextFile: (filePath: string): Promise<ContextChunk[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.MEETING_PARSE_DOCUMENT, filePath),

  addContextText: (text: string, sourceName?: string): Promise<ContextChunk[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.MEETING_ADD_CONTEXT_TEXT, text, sourceName),

  getPrepBrief: (meetingId?: string): Promise<MeetingPrepBrief | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.MEETING_GET_PREP_BRIEF, meetingId),

  // Transcription controls
  startTranscription: (config?: {
    language?: string;
    speaker?: 'user' | 'other' | 'unknown';
  }): Promise<boolean> => ipcRenderer.invoke(IPC_CHANNELS.TRANSCRIPTION_START, config),

  stopTranscription: (): Promise<boolean> => ipcRenderer.invoke(IPC_CHANNELS.TRANSCRIPTION_STOP),

  submitTranscriptTurn: (turn: TranscriptTurn): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.TRANSCRIPTION_SUBMIT_TURN, turn),

  simulateFumble: (): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.TRANSCRIPTION_SIMULATE_FUMBLE),

  // Event listener subscriptions with clean teardown
  onMeetingStateUpdate: (callback: (state: MeetingState) => void) => {
    const handler = (_event: IpcRendererEvent, state: MeetingState) => callback(state);
    ipcRenderer.on(IPC_CHANNELS.ON_MEETING_STATE_UPDATE, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.ON_MEETING_STATE_UPDATE, handler);
    };
  },

  onTranscriptUpdate: (callback: (turn: TranscriptTurn) => void) => {
    const handler = (_event: IpcRendererEvent, turn: TranscriptTurn) => callback(turn);
    ipcRenderer.on(IPC_CHANNELS.ON_TRANSCRIPT_UPDATE, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.ON_TRANSCRIPT_UPDATE, handler);
    };
  },

  onInterventionUpdate: (callback: (intervention: Intervention | null) => void) => {
    const handler = (_event: IpcRendererEvent, intervention: Intervention | null) =>
      callback(intervention);
    ipcRenderer.on(IPC_CHANNELS.ON_INTERVENTION_UPDATE, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.ON_INTERVENTION_UPDATE, handler);
    };
  },

  onFumbleUpdate: (callback: (event: FumbleEvent | null) => void) => {
    const handler = (_event: IpcRendererEvent, eventData: FumbleEvent | null) =>
      callback(eventData);
    ipcRenderer.on(IPC_CHANNELS.ON_FUMBLE_UPDATE, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.ON_FUMBLE_UPDATE, handler);
    };
  },

  onSettingsUpdate: (callback: (settings: HudSettings) => void) => {
    const handler = (_event: IpcRendererEvent, settings: HudSettings) => callback(settings);
    ipcRenderer.on(IPC_CHANNELS.ON_SETTINGS_UPDATE, handler);
    return () => {
      ipcRenderer.removeListener(IPC_CHANNELS.ON_SETTINGS_UPDATE, handler);
    };
  },
};

// Expose safe API to the renderer under window.meetingMemory
contextBridge.exposeInMainWorld('meetingMemory', api);
