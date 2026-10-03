import {
  MeetingState,
  TranscriptTurn,
  Intervention,
  FumbleEvent,
  MeetingPrepBrief,
  ContextChunk,
  MeetingOutcomeSummary,
} from './meeting';

export interface HudSettings {
  alwaysOnTop: boolean;
  captureProtection: boolean; // WDA_EXCLUDEFROMCAPTURE
  opacity: number; // 0.2 to 1.0
  collapsed: boolean;
  clickThrough: boolean;
  shortcutFallback: string; // e.g. "CommandOrControl+Space"
  theme: 'dark' | 'light' | 'system';
  languageMode: 'auto' | 'english' | 'hindi' | 'hinglish';
  interventionThreshold: number; // 40-90
}

export const DEFAULT_HUD_SETTINGS: HudSettings = {
  alwaysOnTop: true,
  captureProtection: true,
  opacity: 0.95,
  collapsed: false,
  clickThrough: false,
  shortcutFallback: 'CommandOrControl+Space',
  theme: 'dark',
  languageMode: 'auto',
  interventionThreshold: 75,
};

export const IPC_CHANNELS = {
  // Window & HUD Controls
  HUD_SET_ALWAYS_ON_TOP: 'hud:set-always-on-top',
  HUD_SET_OPACITY: 'hud:set-opacity',
  HUD_SET_CAPTURE_PROTECTION: 'hud:set-capture-protection',
  HUD_SET_COLLAPSED: 'hud:set-collapsed',
  HUD_SET_CLICK_THROUGH: 'hud:set-click-through',
  HUD_MINIMIZE: 'hud:minimize',
  HUD_CLOSE: 'hud:close',
  HUD_GET_SETTINGS: 'hud:get-settings',
  HUD_UPDATE_SETTINGS: 'hud:update-settings',

  // Meeting Lifecycle & Controls
  MEETING_GET_STATE: 'meeting:get-state',
  MEETING_CREATE: 'meeting:create',
  MEETING_START: 'meeting:start',
  MEETING_PAUSE: 'meeting:pause',
  MEETING_RESUME: 'meeting:resume',
  MEETING_STOP: 'meeting:stop',
  MEETING_SAVE_OUTCOMES: 'meeting:save-outcomes',
  MEETING_DISCARD_SESSION: 'meeting:discard-session',
  MEETING_TRIGGER_FALLBACK: 'meeting:trigger-fallback',
  MEETING_RECOVER_ABANDONED_THOUGHT: 'meeting:recover-abandoned-thought',

  // Context & Preparation Controls
  MEETING_PARSE_DOCUMENT: 'meeting:parse-document',
  MEETING_ADD_CONTEXT_TEXT: 'meeting:add-context-text',
  MEETING_GET_PREP_BRIEF: 'meeting:get-prep-brief',

  // Transcription Controls
  TRANSCRIPTION_START: 'transcription:start',
  TRANSCRIPTION_STOP: 'transcription:stop',
  TRANSCRIPTION_SUBMIT_TURN: 'transcription:submit-turn',
  TRANSCRIPTION_SIMULATE_FUMBLE: 'transcription:simulate-fumble',

  // Push notifications (Main -> Renderer)
  ON_MEETING_STATE_UPDATE: 'meeting:state-updated',
  ON_TRANSCRIPT_UPDATE: 'meeting:transcript-updated',
  ON_INTERVENTION_UPDATE: 'meeting:intervention-updated',
  ON_FUMBLE_UPDATE: 'meeting:fumble-updated',
  ON_SETTINGS_UPDATE: 'hud:settings-updated',
} as const;

export type IpcChannels = typeof IPC_CHANNELS;

export interface CreateMeetingRequest {
  title: string;
  objective: string;
  agenda?: string[];
  contextText?: string;
  contextFiles?: string[];
}

/**
 * Interface exposed on window.meetingMemory in preload
 */
export interface MeetingMemoryApi {
  // HUD controls
  setAlwaysOnTop: (enabled: boolean) => Promise<boolean>;
  setOpacity: (opacity: number) => Promise<boolean>;
  setCaptureProtection: (enabled: boolean) => Promise<boolean>;
  setCollapsed: (collapsed: boolean) => Promise<boolean>;
  setClickThrough: (enabled: boolean) => Promise<boolean>;
  minimizeHud: () => Promise<void>;
  closeHud: () => Promise<void>;
  getSettings: () => Promise<HudSettings>;
  updateSettings: (settings: Partial<HudSettings>) => Promise<HudSettings>;

  // Meeting controls
  getMeetingState: () => Promise<MeetingState>;
  createMeeting: (data: CreateMeetingRequest) => Promise<MeetingPrepBrief>;
  startMeeting: (meetingId?: string) => Promise<MeetingState>;
  pauseMeeting: () => Promise<MeetingState>;
  resumeMeeting: () => Promise<MeetingState>;
  stopMeeting: () => Promise<MeetingState>;
  saveOutcomes: () => Promise<MeetingOutcomeSummary>;
  discardSession: () => Promise<boolean>;
  triggerFallback: () => Promise<Intervention | null>;
  recoverAbandonedThought: (thoughtId?: string) => Promise<Intervention | null>;

  // Context preparation operations
  parseContextFile: (filePath: string) => Promise<ContextChunk[]>;
  addContextText: (text: string, sourceName?: string) => Promise<ContextChunk[]>;
  getPrepBrief: (meetingId?: string) => Promise<MeetingPrepBrief | null>;

  // Transcription controls
  startTranscription: (config?: {
    language?: string;
    speaker?: 'user' | 'other' | 'unknown';
  }) => Promise<boolean>;
  stopTranscription: () => Promise<boolean>;
  submitTranscriptTurn: (turn: TranscriptTurn) => Promise<void>;
  simulateFumble: () => Promise<void>;

  // Event subscriptions (strictly typed teardown callbacks)
  onMeetingStateUpdate: (callback: (state: MeetingState) => void) => () => void;
  onTranscriptUpdate: (callback: (turn: TranscriptTurn) => void) => () => void;
  onInterventionUpdate: (callback: (intervention: Intervention | null) => void) => () => void;
  onFumbleUpdate: (callback: (event: FumbleEvent | null) => void) => () => void;
  onSettingsUpdate: (callback: (settings: HudSettings) => void) => () => void;
}
