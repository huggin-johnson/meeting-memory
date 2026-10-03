import { ActiveThought, TranscriptTurn } from '@meeting-memory/shared';

/**
 * 15.1 Pause duration signal:
 * Evaluates the duration of silence since the last speech utterance.
 * Normal conversational pause is < 1200ms.
 * Pauses > 1800ms begin to indicate potential hesitation; > 3000ms strongly signal a fumble.
 */
export function calculatePauseSignal(pauseMs: number): number {
  if (pauseMs < 1200) {
    return 0.0;
  }
  if (pauseMs < 2000) {
    return Math.min(0.4, (pauseMs - 1200) / 2000);
  }
  if (pauseMs < 3500) {
    return 0.4 + ((pauseMs - 2000) / 1500) * 0.45; // 0.4 to 0.85
  }
  return Math.min(1.0, 0.85 + ((pauseMs - 3500) / 2500) * 0.15); // up to 1.0
}

/**
 * 15.2 Filler density signal:
 * Evaluates the density percentage and absolute count of fillers.
 * Incorporates English, Hindi, and Hinglish fillers.
 */
export function calculateFillerSignal(density: number, count: number): number {
  if (count === 0 || density < 5.0) {
    return 0.0;
  }
  if (count === 1 && density < 15.0) {
    return 0.35;
  }
  if (count >= 3 || density > 40.0) {
    return 0.95;
  }
  return Math.min(0.9, 0.4 + (density / 100) * 1.2);
}

/**
 * 15.3 Speech restart signal:
 * Evaluates stammering, false starts, and repeated sentence openers
 * (e.g., "the reason... the reason we chose").
 */
export function calculateRestartSignal(restartDetected: boolean, count: number): number {
  if (!restartDetected || count <= 0) {
    return 0.0;
  }
  if (count === 1) {
    return 0.8;
  }
  return Math.min(1.0, 0.8 + (count - 1) * 0.1);
}

/**
 * 15.4 Sentence incompleteness signal:
 * Evaluates whether an utterance ends abruptly with trailing conjunctions,
 * prepositions, fillers, or ellipsis.
 */
export function calculateSentenceIncompleteness(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) {
    return 0.5;
  }

  // Dangling clauses or trail-offs (including trailing punctuation/ellipsis/dashes)
  const cleaned = trimmed.replace(/[.,!?…\s]+$/, '');

  const TRAILING_INCOMPLETE_REGEX =
    /\b(and|or|but|because|so|which|that|like|if|when|where|as|while|uh|um|er|ah|matlab|yaani|basically|meaning|i mean|you know|is|was|were|are|be|been|to|of|in|for|on|with|at|by|from)\s*$/i;

  if (TRAILING_INCOMPLETE_REGEX.test(cleaned)) {
    return 0.95;
  }

  // Ellipsis trail-off
  if (/\.{2,}|…$/.test(trimmed)) {
    return 0.9;
  }

  // Completed sentences ending in full punctuation
  if (/[.!?]$/.test(trimmed) && trimmed.split(/\s+/).length >= 5) {
    return 0.1;
  }

  // Short fragments (< 4 words without punctuation)
  const wordCount = trimmed.split(/\s+/).length;
  if (wordCount <= 3) {
    return 0.75;
  }

  return 0.4;
}

/**
 * 15.5 Semantic degradation & 15.6 Topic drift:
 * Checks whether the user's latest words drift away from the active thought's topic or claim.
 */
export function calculateSemanticDrift(text: string, activeThought?: ActiveThought): number {
  if (!activeThought || !activeThought.topic) {
    return 0.2;
  }

  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 3);

  if (words.length === 0) {
    return 0.5;
  }

  const thoughtKeywords = [
    ...activeThought.topic.toLowerCase().split(/\s+/),
    ...(activeThought.intendedClaim?.toLowerCase().split(/\s+/) || []),
    ...activeThought.supportingFacts.flatMap((f) => f.toLowerCase().split(/\s+/)),
  ].filter((w) => w.length > 3);

  const matchedKeywords = words.filter((w) => thoughtKeywords.includes(w));
  if (matchedKeywords.length > 0) {
    return 0.1; // Strong semantic alignment
  }

  // If words are mostly generic filler/fumble words
  const FUMBLE_WORDS = new Set([
    'basically',
    'thing',
    'stuff',
    'mean',
    'uh',
    'um',
    'like',
    'actually',
  ]);
  const fumbleWordCount = words.filter((w) => FUMBLE_WORDS.has(w)).length;
  if (fumbleWordCount / words.length > 0.5) {
    return 0.85; // High semantic drift
  }

  return 0.45;
}

/**
 * 15.6 Topic drift against overall current topic
 */
export function calculateTopicDrift(text: string, currentTopic?: string): number {
  if (!currentTopic) {
    return 0.1;
  }

  const topicWords = currentTopic
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 3);

  if (topicWords.length === 0) {
    return 0.1;
  }

  const textWords = text
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .split(/\s+/)
    .filter((w) => w.length > 3);

  const overlap = textWords.filter((w) => topicWords.includes(w)).length;
  if (overlap > 0) {
    return 0.1;
  }

  return 0.35;
}

/**
 * 15.7 Repetition signal:
 * Detects circular phrase looping or repetitive stuttering within turn or recent turns.
 */
export function calculateRepetitionSignal(text: string, recentTurns: TranscriptTurn[]): number {
  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length < 4) {
    return 0.0;
  }

  // Check n-gram repetition within current text (e.g. "we chose... we chose...")
  for (let n = 2; n <= 4; n++) {
    for (let i = 0; i <= words.length - 2 * n; i++) {
      const phrase1 = words.slice(i, i + n).join(' ');
      const phrase2 = words.slice(i + n, i + 2 * n).join(' ');
      if (phrase1 === phrase2) {
        return 0.85;
      }
    }
  }

  // Check repetition across immediate previous turn
  if (recentTurns.length > 0) {
    const prevTurn = recentTurns[recentTurns.length - 1];
    if (prevTurn && prevTurn.speaker === 'user') {
      const prevWords = prevTurn.text
        .toLowerCase()
        .replace(/[^\w\s]/g, '')
        .split(/\s+/)
        .filter((w) => w.length > 3);

      const common = words.filter((w) => prevWords.includes(w));
      if (common.length >= 3 && text.length < 35) {
        return 0.7;
      }
    }
  }

  return 0.1;
}

/**
 * 15.8 Speaking rate change signal:
 * Evaluates whether speech rate drops significantly below baseline (120-150 WPM).
 * Severe slowing during an active sentence (< 60 WPM) indicates cognitive searching.
 */
export function calculateSpeakingRateSignal(currentWpm?: number, baselineWpm = 135): number {
  if (currentWpm === undefined || currentWpm <= 0) {
    return 0.2;
  }
  if (currentWpm >= baselineWpm * 0.85) {
    return 0.0; // Normal fluent rate
  }
  if (currentWpm < 50) {
    return 0.8; // Extremely slow
  }
  if (currentWpm < 80) {
    return 0.55;
  }
  return 0.25;
}

/**
 * 15.9 Active thought incompleteness:
 * Evaluates the completion level and status of the current active thought.
 */
export function calculateActiveThoughtIncompleteness(activeThought?: ActiveThought): number {
  if (!activeThought) {
    return 0.2;
  }
  if (activeThought.status === 'interrupted') {
    return 0.95;
  }
  if (activeThought.status === 'abandoned') {
    return 0.9;
  }
  if (activeThought.status === 'active') {
    return Math.max(0.1, 1.0 - activeThought.completionConfidence);
  }
  if (activeThought.status === 'completed') {
    return 0.0;
  }
  return 0.3;
}
