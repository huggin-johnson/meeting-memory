import { create } from 'zustand';
import {
  MeetingState,
  Intervention,
  TranscriptTurn,
  MeetingOutcomeSummary,
} from '@meeting-memory/shared';
import {
  WebSpeechProvider,
  MockTranscriptionProvider,
  SpeechMetrics,
  calculateSpeechMetrics,
} from '@meeting-memory/transcription';

let localSpeechProvider: WebSpeechProvider | MockTranscriptionProvider | null = null;

// Initial demo placeholder state matching PRD
const initialPlaceholderState: MeetingState = {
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
    relatedContextIds: ['slide-14', 'notes-3'],
    completionConfidence: 0.34,
    startedAt: Date.now() - 5000,
    lastUpdatedAt: Date.now() - 1000,
    status: 'active',
  },
  abandonedThoughts: [],
  unresolvedQuestions: [],
  answeredQuestions: [],
  importantFacts: [],
  userClaims: [],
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
    createdAt: Date.now() - 1000,
  },
  status: 'listening',
};

interface MeetingStoreState {
  state: MeetingState;
  activeCue: Intervention | null;
  isMicActive: boolean;
  micError: string | null;
  currentTurn: TranscriptTurn | null;
  speechMetrics: SpeechMetrics | null;
  initSession: () => Promise<void>;
  setMeetingState: (state: MeetingState) => void;
  setActiveCue: (cue: Intervention | null) => void;
  dismissCue: () => void;
  dismissMicError: () => void;
  toggleMicrophone: () => Promise<void>;
  simulateFumbleScenario: () => Promise<void>;
  triggerManualFallback: () => Promise<void>;
  recoverAbandonedThought: (thoughtId?: string) => Promise<void>;
  stopMeeting: () => Promise<void>;
  saveOutcomes: () => Promise<MeetingOutcomeSummary | null>;
  discardSession: () => Promise<void>;
}

export const useMeetingStore = create<MeetingStoreState>((set, get) => ({
  state: initialPlaceholderState,
  activeCue: initialPlaceholderState.lastIntervention || null,
  isMicActive: true,
  micError: null,
  currentTurn: null,
  speechMetrics: null,

  initSession: async () => {
    if (typeof window !== 'undefined' && window.meetingMemory) {
      try {
        const remoteState = await window.meetingMemory.getMeetingState();
        if (remoteState) {
          set({
            state: remoteState,
            activeCue: remoteState.lastIntervention || null,
          });
        }
      } catch {
        // Fallback to local initial placeholder
      }

      // Listen for push updates from Electron Main
      window.meetingMemory.onMeetingStateUpdate((newState) => {
        const metrics = calculateSpeechMetrics(newState.recentTranscript);
        set({
          state: newState,
          activeCue: newState.lastIntervention || null,
          speechMetrics: metrics,
        });
      });

      window.meetingMemory.onTranscriptUpdate((turn) => {
        set((prev) => {
          const updatedTurns = [...prev.state.recentTranscript];
          const existingIdx = updatedTurns.findIndex((t) => t.id === turn.id);
          if (existingIdx >= 0) {
            updatedTurns[existingIdx] = turn;
          } else {
            updatedTurns.push(turn);
          }
          return {
            currentTurn: turn,
            speechMetrics: calculateSpeechMetrics(updatedTurns),
          };
        });
      });

      window.meetingMemory.onInterventionUpdate((intervention) => {
        set({ activeCue: intervention });
      });
    }
  },

  setMeetingState: (state: MeetingState) => set({ state }),

  setActiveCue: (cue: Intervention | null) => set({ activeCue: cue }),

  dismissCue: () => set({ activeCue: null }),

  dismissMicError: () => set({ micError: null }),

  toggleMicrophone: async () => {
    const isCurrentlyActive = get().isMicActive;
    if (isCurrentlyActive) {
      if (localSpeechProvider) {
        localSpeechProvider.stop();
        localSpeechProvider = null;
      }
      if (typeof window !== 'undefined' && window.meetingMemory) {
        await window.meetingMemory.stopTranscription();
      }
      set({ isMicActive: false, currentTurn: null });
    } else {
      set({ micError: null });
      if (WebSpeechProvider.isSupported()) {
        localSpeechProvider = new WebSpeechProvider();
      } else {
        localSpeechProvider = new MockTranscriptionProvider();
      }

      localSpeechProvider.onTurn((turn) => {
        set({ currentTurn: turn });
        if (typeof window !== 'undefined' && window.meetingMemory) {
          window.meetingMemory.submitTranscriptTurn(turn);
        }
      });

      localSpeechProvider.onError((err) => {
        const msg = err instanceof Error ? err.message : String(err);
        set({ micError: msg });
      });

      try {
        localSpeechProvider.start();
        if (typeof window !== 'undefined' && window.meetingMemory) {
          await window.meetingMemory.startTranscription();
        }
        set({ isMicActive: true });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        set({ micError: msg, isMicActive: false });
      }
    }
  },

  stopMeeting: async () => {
    if (localSpeechProvider) {
      localSpeechProvider.stop();
      localSpeechProvider = null;
    }
    if (typeof window !== 'undefined' && window.meetingMemory) {
      const newState = await window.meetingMemory.stopMeeting();
      set({
        state: newState,
        isMicActive: false,
        currentTurn: null,
        activeCue: null,
      });
    } else {
      set((prev) => ({
        state: {
          ...prev.state,
          status: 'ended',
          recentTranscript: [],
          activeThought: undefined,
          lastIntervention: undefined,
        },
        isMicActive: false,
        currentTurn: null,
        activeCue: null,
      }));
    }
  },

  saveOutcomes: async (): Promise<MeetingOutcomeSummary | null> => {
    if (typeof window !== 'undefined' && window.meetingMemory) {
      return window.meetingMemory.saveOutcomes();
    }
    const st = get().state;
    return {
      meetingId: st.meetingId,
      title: st.title,
      objective: st.objective,
      endedAt: Date.now(),
      completedAgendaItems: (st.agenda || [])
        .filter((a) => a.status === 'completed')
        .map((a) => a.title),
      keyPointsCovered: (st.userClaims || []).map((c) => c.text),
      answeredQuestions: (st.answeredQuestions || []).map((q) => q.questionText),
      unresolvedQuestions: (st.unresolvedQuestions || []).map((q) => q.questionText),
      markdownSummary: `# Meeting Outcomes: ${st.title}\n\n## Covered Agenda Items\n${st.coveredItems.join('\n')}`,
    };
  },

  simulateFumbleScenario: async () => {
    // Visually clear previous cue so the recovery card visibly animates upon fumble
    set({ activeCue: null });
    if (typeof window !== 'undefined' && window.meetingMemory) {
      await window.meetingMemory.simulateFumble();
    }
  },

  triggerManualFallback: async () => {
    if (typeof window !== 'undefined' && window.meetingMemory) {
      const cue = await window.meetingMemory.triggerFallback();
      if (cue) {
        set({ activeCue: cue });
      }
    }
  },

  recoverAbandonedThought: async (thoughtId?: string) => {
    if (typeof window !== 'undefined' && window.meetingMemory) {
      const cue = await window.meetingMemory.recoverAbandonedThought(thoughtId);
      if (cue) {
        set({ activeCue: cue });
      }
    }
  },

  discardSession: async () => {
    if (localSpeechProvider) {
      localSpeechProvider.stop();
      localSpeechProvider = null;
    }
    if (typeof window !== 'undefined' && window.meetingMemory) {
      await window.meetingMemory.discardSession();
    }
    set({
      activeCue: null,
      isMicActive: false,
      micError: null,
      currentTurn: null,
      speechMetrics: null,
      state: {
        ...initialPlaceholderState,
        status: 'idle',
        recentTranscript: [],
        activeThought: undefined,
        lastIntervention: undefined,
      },
    });
  },
}));
