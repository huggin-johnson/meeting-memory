import { describe, it, expect, beforeEach } from 'vitest';
import { useHudStore } from './useHudStore';
import { useMeetingStore } from './useMeetingStore';

describe('Desktop HUD State Store', () => {
  beforeEach(() => {
    useHudStore.setState({
      collapsed: false,
      showSettingsModal: false,
      showDebugPanel: false,
    });
  });

  it('initializes with default uncollapsed state and settings', () => {
    const state = useHudStore.getState();
    expect(state.collapsed).toBe(false);
    expect(state.settings.alwaysOnTop).toBe(true);
    expect(state.settings.captureProtection).toBe(true);
    expect(state.settings.opacity).toBeGreaterThanOrEqual(0.8);
  });

  it('toggles collapsed state', async () => {
    await useHudStore.getState().toggleCollapsed();
    expect(useHudStore.getState().collapsed).toBe(true);

    await useHudStore.getState().toggleCollapsed();
    expect(useHudStore.getState().collapsed).toBe(false);
  });

  it('updates settings', async () => {
    await useHudStore.getState().updateSettings({ opacity: 0.85, alwaysOnTop: false });
    const settings = useHudStore.getState().settings;
    expect(settings.opacity).toBe(0.85);
    expect(settings.alwaysOnTop).toBe(false);
  });

  it('toggles settings modal and debug panel visibility', () => {
    useHudStore.getState().setShowSettingsModal(true);
    expect(useHudStore.getState().showSettingsModal).toBe(true);

    useHudStore.getState().setShowDebugPanel(true);
    expect(useHudStore.getState().showDebugPanel).toBe(true);
  });
});

describe('Desktop Meeting State Store', () => {
  it('loads initial sprint demo meeting state matching PRD', () => {
    const meeting = useMeetingStore.getState().state;
    expect(meeting.title).toBe('SEARCH DEMO');
    expect(meeting.status).toBe('listening');
    expect(meeting.agenda.length).toBeGreaterThan(0);
    expect(meeting.coveredItems).toContain('Search redesign');
    expect(meeting.activeThought?.topic).toBe('Search architecture');
  });

  it('exposes proactive recovery cue on initial state', () => {
    const cue = useMeetingStore.getState().activeCue;
    expect(cue).toBeDefined();
    expect(cue?.text).toBe('Why we chose Algolia');
    expect(cue?.supportingPoints).toContain('Existing infrastructure');
    expect(cue?.supportingPoints).toContain('Lower DB load');
  });

  it('allows dismissing active cue cleanly', () => {
    useMeetingStore.getState().dismissCue();
    expect(useMeetingStore.getState().activeCue).toBeNull();
  });

  it('toggles microphone state cleanly', async () => {
    expect(useMeetingStore.getState().isMicActive).toBe(true);

    await useMeetingStore.getState().toggleMicrophone();
    expect(useMeetingStore.getState().isMicActive).toBe(false);

    await useMeetingStore.getState().toggleMicrophone();
    expect(useMeetingStore.getState().isMicActive).toBe(true);
  });

  it('resets ephemeral session data and active turn on discardSession()', async () => {
    await useMeetingStore.getState().discardSession();
    const meetingState = useMeetingStore.getState().state;
    expect(meetingState.status).toBe('idle');
    expect(meetingState.recentTranscript).toHaveLength(0);
    expect(meetingState.activeThought).toBeUndefined();
    expect(useMeetingStore.getState().activeCue).toBeNull();
    expect(useMeetingStore.getState().currentTurn).toBeNull();
  });

  it('transitions state to ended on stopMeeting() and clears active thoughts and transcripts', async () => {
    await useMeetingStore.getState().stopMeeting();
    const meetingState = useMeetingStore.getState().state;
    expect(meetingState.status).toBe('ended');
    expect(meetingState.recentTranscript).toHaveLength(0);
    expect(meetingState.activeThought).toBeUndefined();
    expect(useMeetingStore.getState().activeCue).toBeNull();
  });

  it('generates structured MeetingOutcomeSummary without raw speech or audio on saveOutcomes()', async () => {
    const outcomes = await useMeetingStore.getState().saveOutcomes();
    expect(outcomes).toBeDefined();
    expect(outcomes?.title).toBeDefined();
    expect(outcomes?.completedAgendaItems).toBeInstanceOf(Array);
    expect(outcomes?.markdownSummary).toContain('Meeting Outcomes');
    const outcomesRecord = outcomes as unknown as Record<string, unknown>;
    expect(outcomesRecord.transcript).toBeUndefined();
    expect(outcomesRecord.audio).toBeUndefined();
  });

  it('manages micError and dismisses it cleanly', () => {
    useMeetingStore.setState({ micError: 'Microphone access denied' });
    expect(useMeetingStore.getState().micError).toBe('Microphone access denied');

    useMeetingStore.getState().dismissMicError();
    expect(useMeetingStore.getState().micError).toBeNull();
  });
});
