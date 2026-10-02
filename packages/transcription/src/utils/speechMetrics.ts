import { TranscriptTurn } from '@meeting-memory/shared';
import { SpeechMetrics } from '../types';

export const ENGLISH_FILLERS = [
  'um',
  'uh',
  'er',
  'ah',
  'like',
  'basically',
  'so',
  'you know',
  'actually',
  'i mean',
  'sort of',
  'kind of',
  'literally',
];

export const HINDI_HINGLISH_FILLERS = [
  'matlab',
  'yaani',
  'toh',
  'woh',
  'aisa',
  'arrey',
  'na',
  'haan toh',
  'kuch',
];

export const ALL_FILLERS = [...ENGLISH_FILLERS, ...HINDI_HINGLISH_FILLERS];

/**
 * Detects occurrences of known filler words in spoken transcript text.
 */
export function detectFillers(text: string): { fillers: string[]; count: number } {
  if (!text || text.trim().length === 0) {
    return { fillers: [], count: 0 };
  }

  const normalized = text.toLowerCase();
  const detected: string[] = [];
  let count = 0;

  // Multi-word fillers first
  const multiWordFillers = ALL_FILLERS.filter((f) => f.includes(' '));
  for (const filler of multiWordFillers) {
    const regex = new RegExp(`\\b${filler}\\b`, 'gi');
    const matches = normalized.match(regex);
    if (matches) {
      count += matches.length;
      for (let i = 0; i < matches.length; i++) {
        detected.push(filler);
      }
    }
  }

  // Single-word fillers
  const singleWordFillers = new Set(ALL_FILLERS.filter((f) => !f.includes(' ')));
  const words = normalized
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);

  for (const word of words) {
    if (singleWordFillers.has(word)) {
      count++;
      detected.push(word);
    }
  }

  return { fillers: detected, count };
}

/**
 * Detects word or phrase restarts (e.g. "the reason... the reason we", "we we decided").
 */
export function detectRestarts(text: string): {
  restartsCount: number;
  restartedPhrases: string[];
} {
  if (!text || text.trim().length === 0) {
    return { restartsCount: 0, restartedPhrases: [] };
  }

  const normalized = text.toLowerCase().replace(/[^\w\s]/g, ' ');
  const words = normalized.split(/\s+/).filter((w) => w.length > 0);
  const restartedPhrases: string[] = [];

  // Check 1: Consecutive identical words ("we we", "I I")
  for (let i = 0; i < words.length - 1; i++) {
    const currentWord = words[i];
    if (currentWord && currentWord === words[i + 1] && currentWord.length > 1) {
      restartedPhrases.push(currentWord);
    }
  }

  // Check 2: 2-3 word phrase restarts ("the reason ... the reason", "so basically ... so basically")
  for (let i = 0; i < words.length - 3; i++) {
    const twoWord = `${words[i]} ${words[i + 1]}`;
    // Check if the next 2 words match
    if (words[i + 2] === words[i] && words[i + 3] === words[i + 1]) {
      restartedPhrases.push(twoWord);
    }
  }

  return {
    restartsCount: restartedPhrases.length,
    restartedPhrases,
  };
}

/**
 * Calculates real-time speech metrics from an array of transcript turns.
 */
export function calculateSpeechMetrics(
  turns: TranscriptTurn[],
  windowMs: number = 60000,
  currentTime?: number,
): SpeechMetrics {
  if (turns.length === 0) {
    return {
      wordCount: 0,
      wordsPerMinute: 0,
      durationMs: 0,
      pauseDurationMs: 0,
      fillerCount: 0,
      fillerDensity: 0,
      fillersDetected: [],
      restartsDetected: 0,
    };
  }

  const latestTurnEnd = turns[turns.length - 1]?.endTime || 0;
  const effectiveCurrentTime = currentTime ?? (latestTurnEnd > 0 ? latestTurnEnd : Date.now());
  const windowStart = effectiveCurrentTime - windowMs;
  const recentTurns = turns.filter((t) => t.endTime >= windowStart || t.startTime >= windowStart);

  if (recentTurns.length === 0) {
    return {
      wordCount: 0,
      wordsPerMinute: 0,
      durationMs: 0,
      pauseDurationMs: 0,
      fillerCount: 0,
      fillerDensity: 0,
      fillersDetected: [],
      restartsDetected: 0,
    };
  }

  let totalWords = 0;
  let allText = '';
  let totalSpeakingDurationMs = 0;

  for (const turn of recentTurns) {
    const words = turn.text
      .trim()
      .split(/\s+/)
      .filter((w) => w.length > 0);
    totalWords += words.length;
    allText += (allText ? ' ' : '') + turn.text;
    const duration = Math.max(0, turn.endTime - turn.startTime);
    totalSpeakingDurationMs += duration;
  }

  // Detect fillers & restarts
  const fillerResult = detectFillers(allText);
  const restartResult = detectRestarts(allText);

  // Time elapsed in active window (in minutes)
  const windowMinutes = Math.max(totalSpeakingDurationMs / 60000, 0.1);
  const wordsPerMinute = Math.round(totalWords / windowMinutes);

  // Filler density: fillers per 100 words or per minute
  const fillerDensity =
    totalWords > 0 ? Number(((fillerResult.count / totalWords) * 100).toFixed(1)) : 0;

  // Pause duration: time since end of the latest turn
  const latestTurn = recentTurns[recentTurns.length - 1];
  const pauseDurationMs = latestTurn ? Math.max(0, effectiveCurrentTime - latestTurn.endTime) : 0;

  return {
    wordCount: totalWords,
    wordsPerMinute,
    durationMs: totalSpeakingDurationMs,
    pauseDurationMs,
    fillerCount: fillerResult.count,
    fillerDensity,
    fillersDetected: fillerResult.fillers,
    restartsDetected: restartResult.restartsCount,
    dominantLanguage: latestTurn?.language || 'en-US',
  };
}
