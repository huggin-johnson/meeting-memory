import { ActiveThought, AgendaItem, Question, MeetingState } from '@meeting-memory/shared';

export type ThoughtTransitionReason =
  'started' | 'advanced' | 'completed' | 'interrupted' | 'abandoned' | 'recovered';

export interface ThoughtTransitionEvent {
  type: 'thought_transition';
  previousThought?: ActiveThought;
  currentThought?: ActiveThought;
  reason: ThoughtTransitionReason;
  timestamp: number;
}

export interface AgendaTransitionEvent {
  type: 'agenda_transition';
  itemId: string;
  itemTitle: string;
  previousStatus: AgendaItem['status'];
  newStatus: AgendaItem['status'];
  matchedTurnId?: string;
  timestamp: number;
}

export interface QuestionEvent {
  type: 'question_event';
  action: 'detected' | 'resolved';
  question: Question;
  resolvedByTurnId?: string;
  timestamp: number;
}

export type IntelligenceEvent = ThoughtTransitionEvent | AgendaTransitionEvent | QuestionEvent;

export interface IntelligenceProcessResult {
  state: MeetingState;
  events: IntelligenceEvent[];
}
