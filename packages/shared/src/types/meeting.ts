/**
 * Core Meeting Memory domain models based on product specifications.
 */

export interface AgendaItem {
  id: string;
  title: string;
  description?: string;
  order: number;
  status: 'pending' | 'in_progress' | 'completed' | 'skipped';
  talkingPoints?: string[];
}

export interface Fact {
  id: string;
  text: string;
  sourceId?: string;
  category?: string;
}

export interface Claim {
  id: string;
  text: string;
  expressedAt: number;
  confidence: number;
}

export interface Question {
  id: string;
  questionText: string;
  askedBy: 'user' | 'other' | 'unknown';
  askedAt: number;
  isAnswered: boolean;
  answerTurnId?: string;
}

export interface TranscriptTurn {
  id: string;
  speaker: 'user' | 'other' | 'unknown';
  text: string;
  startTime: number;
  endTime: number;
  confidence?: number;
  language?: string;
  isFinal: boolean;
}

export type SourceType = 'pdf' | 'pptx' | 'txt' | 'md' | 'manual';

export interface ContextChunk {
  id: string;
  text: string;
  sourceName: string;
  sourceType: SourceType;
  page?: number;
  slide?: number;
  topic?: string;
  facts?: string[];
}

export interface ActiveThought {
  id: string;
  topic: string;
  intendedClaim?: string;
  sentenceStart?: string;
  supportingFacts: string[];
  relatedContextIds: string[];
  completionConfidence: number; // 0.0 to 1.0
  startedAt: number;
  lastUpdatedAt: number;
  status: 'active' | 'completed' | 'abandoned' | 'interrupted' | 'recovered';
}

export interface FumbleSignals {
  pauseDurationMs: number;
  pauseSignal: number; // 0.0 to 1.0
  fillerDensity: number; // fillers per minute or per words
  fillerSignal: number;
  restartDetected: boolean;
  restartSignal: number;
  sentenceIncompleteness: number;
  semanticDriftSignal: number;
  repetitionSignal: number;
  topicDriftSignal: number;
  activeThoughtIncompleteness: number;
}

export type FumbleConfidenceLevel =
  'normal' | 'potential_fumble' | 'likely_fumble' | 'strong_fumble';

export interface FumbleEvent {
  id: string;
  timestamp: number;
  confidence: number; // 0 to 100
  level: FumbleConfidenceLevel;
  signals: FumbleSignals;
  activeThoughtId?: string;
}

export type InterventionType = 'orientation' | 'recovery' | 'coverage' | 'retrieval';

export interface Intervention {
  id: string;
  type: InterventionType;
  title?: string;
  text: string;
  supportingPoints?: string[];
  confidence: number;
  relevance: number;
  urgency: number;
  distractionCost: number;
  sourceIds: string[];
  createdAt: number;
}

export type MeetingSessionStatus =
  'idle' | 'listening' | 'tracking' | 'fumble_detected' | 'recovering' | 'paused' | 'ended';

export interface MeetingState {
  meetingId: string;
  title: string;
  objective: string;
  agenda: AgendaItem[];
  currentTopic?: string;
  coveredItems: string[];
  remainingItems: string[];
  recentTranscript: TranscriptTurn[];
  activeThought?: ActiveThought;
  abandonedThoughts: ActiveThought[];
  unresolvedQuestions: Question[];
  answeredQuestions: Question[];
  importantFacts: Fact[];
  userClaims: Claim[];
  detectedFumble?: FumbleEvent;
  lastIntervention?: Intervention;
  interventionCooldownUntil?: number;
  status: MeetingSessionStatus;
}

export interface MeetingPrepBrief {
  meetingId: string;
  title: string;
  objective: string;
  agenda: AgendaItem[];
  talkingPoints: string[];
  importantFacts: Fact[];
  technicalTerms: string[];
  potentialThreads: string[];
}

export interface MeetingOutcomeSummary {
  meetingId: string;
  title: string;
  objective?: string;
  endedAt: number;
  completedAgendaItems: string[];
  keyPointsCovered: string[];
  answeredQuestions: string[];
  unresolvedQuestions: string[];
  savedNotes?: string;
  markdownSummary: string;
}
