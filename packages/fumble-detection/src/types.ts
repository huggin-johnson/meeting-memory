import { ActiveThought, Intervention, TranscriptTurn, MeetingState } from '@meeting-memory/shared';

export type FumbleSignalType =
  | 'pause'
  | 'filler_density'
  | 'speech_restart'
  | 'sentence_incompleteness'
  | 'semantic_drift'
  | 'topic_drift'
  | 'repetition'
  | 'speaking_rate'
  | 'active_thought_incompleteness';

export interface FumbleSignals {
  pauseDurationMs: number;
  pauseSignal: number; // 0.0 to 1.0
  fillerDensity: number; // percentage
  fillerSignal: number; // 0.0 to 1.0
  restartDetected: boolean;
  restartSignal: number; // 0.0 to 1.0
  sentenceIncompleteness: number; // 0.0 to 1.0
  semanticDriftSignal: number; // 0.0 to 1.0
  topicDriftSignal: number; // 0.0 to 1.0
  repetitionSignal: number; // 0.0 to 1.0
  speakingRateChangeSignal: number; // 0.0 to 1.0
  activeThoughtIncompleteness: number; // 0.0 to 1.0
}

export type FumbleLevel = 'normal' | 'potential_fumble' | 'likely_fumble';

export interface FumbleConfidenceScore {
  confidence: number; // 0 to 100
  level: FumbleLevel;
  signals: FumbleSignals;
  recommendedTier: 'orientation' | 'recovery' | 'retrieval' | 'none';
  timestamp: number;
}

export interface FumbleScorerConfig {
  thresholdLikelyFumble?: number; // default 75
  thresholdPotentialFumble?: number; // default 50
  weights?: {
    pause?: number;
    filler?: number;
    restart?: number;
    incompleteness?: number;
    activeThought?: number;
    repetition?: number;
    drift?: number;
    speakingRate?: number;
  };
}

export interface InterventionEvaluationResult {
  shouldIntervene: boolean;
  intervention?: Intervention;
  reason?: string;
  tier: 'orientation' | 'recovery' | 'retrieval' | 'none';
}

export interface InterventionEngineConfig {
  interventionThreshold?: number; // default 75
  cooldownMs?: number; // default 5000ms
  autoDismissWordsThreshold?: number; // default 4 coherent words
}

export interface FumbleEvaluationContext {
  turn: TranscriptTurn;
  recentTurns: TranscriptTurn[];
  activeThought?: ActiveThought;
  meetingState: MeetingState;
  pauseDurationMs?: number;
  currentWpm?: number;
}
