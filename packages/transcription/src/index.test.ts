import { describe, it, expect, vi } from 'vitest';
import {
  TranscriptBuffer,
  MockTranscriptionProvider,
  WebSpeechProvider,
  detectFillers,
  detectRestarts,
  calculateSpeechMetrics,
} from './index';
import { TranscriptTurn } from '@meeting-memory/shared';

describe('TranscriptBuffer', () => {
  it('handles interim and final speech turns correctly', () => {
    const buffer = new TranscriptBuffer();

    const partialTurn: TranscriptTurn = {
      id: 'turn-1',
      speaker: 'user',
      text: 'The reason we chose',
      startTime: 1000,
      endTime: 2000,
      isFinal: false,
    };

    buffer.addTurn(partialTurn);
    expect(buffer.getActivePartialTurn()).toEqual(partialTurn);
    expect(buffer.getFinalTurns()).toHaveLength(0);
    expect(buffer.getAllTurns()).toHaveLength(1);

    const finalTurn: TranscriptTurn = {
      id: 'turn-1',
      speaker: 'user',
      text: 'The reason we chose Algolia was existing infrastructure',
      startTime: 1000,
      endTime: 3000,
      isFinal: true,
    };

    buffer.addTurn(finalTurn);
    expect(buffer.getActivePartialTurn()).toBeNull();
    expect(buffer.getFinalTurns()).toHaveLength(1);
    expect(buffer.getFinalTurns()[0]?.text).toContain('Algolia');
  });

  it('enforces circular max capacity limits', () => {
    const buffer = new TranscriptBuffer({ maxTurns: 3 });

    for (let i = 1; i <= 5; i++) {
      buffer.addTurn({
        id: `turn-${i}`,
        speaker: 'user',
        text: `Turn ${i}`,
        startTime: i * 1000,
        endTime: i * 1000 + 500,
        isFinal: true,
      });
    }

    const turns = buffer.getFinalTurns();
    expect(turns).toHaveLength(3);
    expect(turns[0]?.text).toBe('Turn 3');
    expect(turns[2]?.text).toBe('Turn 5');
  });

  it('clears all ephemeral session data upon clear()', () => {
    const buffer = new TranscriptBuffer();
    buffer.addTurn({
      id: 'turn-1',
      speaker: 'user',
      text: 'Sensitive meeting statement',
      startTime: 1000,
      endTime: 2000,
      isFinal: true,
    });

    expect(buffer.getFinalTurns()).toHaveLength(1);
    buffer.clear();
    expect(buffer.getFinalTurns()).toHaveLength(0);
    expect(buffer.getActivePartialTurn()).toBeNull();
  });

  it('calculates pause duration since last speech turn', () => {
    const buffer = new TranscriptBuffer();
    const fixedEndTime = 10000;

    buffer.addTurn({
      id: 'turn-1',
      speaker: 'user',
      text: 'Hello world',
      startTime: 8000,
      endTime: fixedEndTime,
      isFinal: true,
    });

    const pause = buffer.getPauseSinceLastSpeech(13500);
    expect(pause).toBe(3500);
  });
});

describe('Speech Metrics & Filler Detection', () => {
  it('detects English fillers accurately', () => {
    const text = 'The reason was um basically like Algolia reduces db load';
    const result = detectFillers(text);

    expect(result.count).toBe(3);
    expect(result.fillers).toContain('um');
    expect(result.fillers).toContain('basically');
    expect(result.fillers).toContain('like');
  });

  it('detects Hindi and Hinglish fillers accurately', () => {
    const text = 'humne socha ki matlab we should use Algolia yaani DB load kam ho';
    const result = detectFillers(text);

    expect(result.count).toBe(2);
    expect(result.fillers).toContain('matlab');
    expect(result.fillers).toContain('yaani');
  });

  it('detects word and phrase restarts', () => {
    const text1 = 'we we decided to use caching';
    const result1 = detectRestarts(text1);
    expect(result1.restartsCount).toBe(1);
    expect(result1.restartedPhrases).toContain('we');

    const text2 = 'the reason the reason we chose this was lower latency';
    const result2 = detectRestarts(text2);
    expect(result2.restartsCount).toBe(1);
    expect(result2.restartedPhrases).toContain('the reason');
  });

  it('computes aggregated speech metrics for fumble detection', () => {
    const now = 20000;
    const turns: TranscriptTurn[] = [
      {
        id: 'turn-1',
        speaker: 'user',
        text: 'The reason we chose Algolia was',
        startTime: 10000,
        endTime: 13000,
        isFinal: true,
      },
      {
        id: 'turn-2',
        speaker: 'user',
        text: 'uh basically so',
        startTime: 14000,
        endTime: 16000,
        isFinal: true,
      },
    ];

    const metrics = calculateSpeechMetrics(turns, 60000, now);

    expect(metrics.wordCount).toBe(9);
    expect(metrics.fillerCount).toBe(3); // uh, basically, so
    expect(metrics.fillerDensity).toBeGreaterThan(30);
    expect(metrics.pauseDurationMs).toBe(4000); // 20000 - 16000
  });
});

describe('MockTranscriptionProvider', () => {
  it('streams turns and triggers subscriber handlers', async () => {
    const provider = new MockTranscriptionProvider();
    const receivedTurns: TranscriptTurn[] = [];

    provider.onTurn((turn) => {
      receivedTurns.push(turn);
    });

    provider.start();
    expect(provider.isListening).toBe(true);

    provider.emitTurn('Testing transcription stream');
    expect(receivedTurns).toHaveLength(1);
    expect(receivedTurns[0]?.text).toBe('Testing transcription stream');

    provider.stop();
    expect(provider.isListening).toBe(false);
  });

  it('simulates canonical fumble sequence matching PRD demo', async () => {
    const provider = new MockTranscriptionProvider();
    const receivedTexts: string[] = [];

    provider.onTurn((turn) => {
      receivedTexts.push(turn.text);
    });

    await provider.simulateCanonicalFumble();

    expect(receivedTexts).toHaveLength(2);
    expect(receivedTexts[0]).toBe('The reason we chose Algolia was');
    expect(receivedTexts[1]).toBe('uh basically so');
  });
});

describe('WebSpeechProvider', () => {
  it('reports unsupported gracefully in headless Node environment', () => {
    expect(WebSpeechProvider.isSupported()).toBe(false);

    const provider = new WebSpeechProvider();
    const errorHandler = vi.fn();
    provider.onError(errorHandler);

    provider.start();
    expect(errorHandler).toHaveBeenCalled();
  });
});
