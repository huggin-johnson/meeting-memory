import { describe, it, expect } from 'vitest';
import {
  DEFAULT_HUD_SETTINGS,
  HUD_DIMENSIONS,
  FUMBLE_THRESHOLDS,
  SafeLogger,
  MeetingState,
  IPC_CHANNELS,
} from './index';

describe('Shared Package Foundations', () => {
  it('provides default HUD settings adhering to specifications', () => {
    expect(DEFAULT_HUD_SETTINGS.alwaysOnTop).toBe(true);
    expect(DEFAULT_HUD_SETTINGS.captureProtection).toBe(true);
    expect(DEFAULT_HUD_SETTINGS.opacity).toBeGreaterThanOrEqual(0.8);
    expect(DEFAULT_HUD_SETTINGS.shortcutFallback).toBe('CommandOrControl+Space');
  });

  it('provides HUD dimensions with collapsed and expanded sizes', () => {
    expect(HUD_DIMENSIONS.DEFAULT_WIDTH).toBe(380);
    expect(HUD_DIMENSIONS.COLLAPSED_HEIGHT).toBeLessThan(HUD_DIMENSIONS.DEFAULT_HEIGHT);
  });

  it('defines fumble confidence thresholds', () => {
    expect(FUMBLE_THRESHOLDS.POTENTIAL_FUMBLE).toBe(40);
    expect(FUMBLE_THRESHOLDS.LIKELY_FUMBLE).toBe(70);
    expect(FUMBLE_THRESHOLDS.STRONG_FUMBLE).toBe(85);
  });

  it('defines typed IPC channels', () => {
    expect(IPC_CHANNELS.HUD_SET_ALWAYS_ON_TOP).toBe('hud:set-always-on-top');
    expect(IPC_CHANNELS.MEETING_START).toBe('meeting:start');
    expect(IPC_CHANNELS.ON_INTERVENTION_UPDATE).toBe('meeting:intervention-updated');
  });

  it('redacts sensitive speech and auth fields in SafeLogger', () => {
    const logger = new SafeLogger({ level: 'debug' });
    const sanitized = (
      logger as unknown as { sanitize: (d: unknown) => Record<string, unknown> }
    ).sanitize({
      meetingId: 'm-123',
      transcript: 'sensitive user speech turn',
      utterance: 'private utterance',
      speechText: 'raw speech',
      rawText: 'confidential slide content',
      userApiKey: 'secret_key_123',
      safeMetric: 42,
    });

    expect(sanitized.meetingId).toBe('m-123');
    expect(sanitized.transcript).toBe('[REDACTED_FOR_PRIVACY]');
    expect(sanitized.utterance).toBe('[REDACTED_FOR_PRIVACY]');
    expect(sanitized.speechText).toBe('[REDACTED_FOR_PRIVACY]');
    expect(sanitized.rawText).toBe('[REDACTED_FOR_PRIVACY]');
    expect(sanitized.userApiKey).toBe('[REDACTED_FOR_PRIVACY]');
    expect(sanitized.safeMetric).toBe(42);
  });

  it('validates MeetingState structure contract', () => {
    const mockState: MeetingState = {
      meetingId: 'm-demo',
      title: 'Search Architecture Review',
      objective: 'Review search indexing and latency',
      agenda: [
        {
          id: 'item-1',
          title: 'Algolia Migration',
          order: 1,
          status: 'in_progress',
        },
      ],
      coveredItems: ['Infra sizing'],
      remainingItems: ['Rollout plan'],
      recentTranscript: [],
      abandonedThoughts: [],
      unresolvedQuestions: [],
      answeredQuestions: [],
      importantFacts: [],
      userClaims: [],
      status: 'listening',
    };

    expect(mockState.meetingId).toBe('m-demo');
    expect(mockState.status).toBe('listening');
    expect(mockState.agenda).toHaveLength(1);
  });
});
