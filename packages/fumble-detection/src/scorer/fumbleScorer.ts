import {
  FumbleConfidenceScore,
  FumbleEvaluationContext,
  FumbleScorerConfig,
  FumbleSignals,
} from '../types';
import {
  calculateActiveThoughtIncompleteness,
  calculateFillerSignal,
  calculatePauseSignal,
  calculateRepetitionSignal,
  calculateRestartSignal,
  calculateSemanticDrift,
  calculateSentenceIncompleteness,
  calculateSpeakingRateSignal,
  calculateTopicDrift,
} from '../signals/signalAnalyzers';
import { calculateSpeechMetrics } from '@meeting-memory/transcription';

export class FumbleScorer {
  private config: Required<FumbleScorerConfig>;

  constructor(config?: FumbleScorerConfig) {
    this.config = {
      thresholdLikelyFumble: config?.thresholdLikelyFumble ?? 75,
      thresholdPotentialFumble: config?.thresholdPotentialFumble ?? 50,
      weights: {
        pause: config?.weights?.pause ?? 0.22,
        filler: config?.weights?.filler ?? 0.18,
        restart: config?.weights?.restart ?? 0.16,
        incompleteness: config?.weights?.incompleteness ?? 0.16,
        activeThought: config?.weights?.activeThought ?? 0.14,
        repetition: config?.weights?.repetition ?? 0.06,
        drift: config?.weights?.drift ?? 0.04,
        speakingRate: config?.weights?.speakingRate ?? 0.04,
      },
    };
  }

  public evaluate(context: FumbleEvaluationContext): FumbleConfidenceScore {
    const { turn, recentTurns, activeThought, meetingState } = context;

    // Calculate speech metrics over recent turns if available
    const metrics = calculateSpeechMetrics(recentTurns.length > 0 ? recentTurns : [turn]);

    const pauseMs = context.pauseDurationMs ?? metrics.pauseDurationMs;
    const currentWpm = context.currentWpm ?? metrics.wordsPerMinute;

    // 1. Calculate each of the 9 signals
    const pauseSig = calculatePauseSignal(pauseMs);
    const fillerSig = calculateFillerSignal(metrics.fillerDensity, metrics.fillerCount);
    const restartSig = calculateRestartSignal(
      metrics.restartsDetected > 0,
      metrics.restartsDetected,
    );
    const incompSig = calculateSentenceIncompleteness(turn.text);
    const semDriftSig = calculateSemanticDrift(turn.text, activeThought);
    const topDriftSig = calculateTopicDrift(turn.text, meetingState.currentTopic);
    const repSig = calculateRepetitionSignal(turn.text, recentTurns);
    const rateSig = calculateSpeakingRateSignal(currentWpm);
    const thoughtIncompSig = calculateActiveThoughtIncompleteness(activeThought);

    const signals: FumbleSignals = {
      pauseDurationMs: pauseMs,
      pauseSignal: Number(pauseSig.toFixed(3)),
      fillerDensity: Number(metrics.fillerDensity.toFixed(1)),
      fillerSignal: Number(fillerSig.toFixed(3)),
      restartDetected: metrics.restartsDetected > 0,
      restartSignal: Number(restartSig.toFixed(3)),
      sentenceIncompleteness: Number(incompSig.toFixed(3)),
      semanticDriftSignal: Number(semDriftSig.toFixed(3)),
      topicDriftSignal: Number(topDriftSig.toFixed(3)),
      repetitionSignal: Number(repSig.toFixed(3)),
      speakingRateChangeSignal: Number(rateSig.toFixed(3)),
      activeThoughtIncompleteness: Number(thoughtIncompSig.toFixed(3)),
    };

    // 2. Weighted base score (0.0 to 1.0)
    const w = this.config.weights;
    let weightedScore =
      pauseSig * (w.pause || 0.22) +
      fillerSig * (w.filler || 0.18) +
      restartSig * (w.restart || 0.16) +
      incompSig * (w.incompleteness || 0.16) +
      thoughtIncompSig * (w.activeThought || 0.14) +
      repSig * (w.repetition || 0.06) +
      ((semDriftSig + topDriftSig) / 2) * (w.drift || 0.04) +
      rateSig * (w.speakingRate || 0.04);

    // 3. Synergy Boost: When classic multi-signal fumble symptoms coincide
    // E.g., significant pause + high fillers + incomplete sentence or thought:
    const pauseFillerIncompleteCombo =
      pauseSig >= 0.65 && fillerSig >= 0.75 && (incompSig >= 0.75 || thoughtIncompSig >= 0.6);

    const restartFumbleCombo =
      restartSig >= 0.8 && (pauseSig >= 0.4 || fillerSig >= 0.4 || incompSig >= 0.7);

    if (pauseFillerIncompleteCombo || restartFumbleCombo) {
      weightedScore = Math.min(1.0, Math.max(weightedScore * 1.35, 0.78));
    } else {
      const strongSignalsCount = [
        pauseSig > 0.6,
        fillerSig > 0.6,
        restartSig > 0.6,
        incompSig > 0.7,
        thoughtIncompSig > 0.6,
      ].filter(Boolean).length;

      if (strongSignalsCount >= 3) {
        weightedScore = Math.min(1.0, weightedScore * 1.35);
      } else if (strongSignalsCount === 2) {
        weightedScore = Math.min(1.0, weightedScore * 1.15);
      }
    }

    // Convert to percentage (0 - 100)
    const confidence = Math.min(100, Math.max(0, Math.round(weightedScore * 100)));

    // 4. Determine level
    let level: FumbleConfidenceScore['level'] = 'normal';
    if (confidence >= this.config.thresholdLikelyFumble) {
      level = 'likely_fumble';
    } else if (confidence >= this.config.thresholdPotentialFumble) {
      level = 'potential_fumble';
    }

    // 5. Recommended tier
    let recommendedTier: FumbleConfidenceScore['recommendedTier'] = 'none';
    if (level === 'likely_fumble') {
      if (activeThought && activeThought.supportingFacts.length > 0) {
        recommendedTier = 'retrieval';
      } else if (activeThought && (activeThought.intendedClaim || activeThought.topic)) {
        recommendedTier = 'recovery';
      } else {
        recommendedTier = 'orientation';
      }
    } else if (level === 'potential_fumble') {
      recommendedTier = 'recovery';
    }

    return {
      confidence,
      level,
      signals,
      recommendedTier,
      timestamp: Date.now(),
    };
  }

  public setLikelyThreshold(threshold: number): void {
    this.config.thresholdLikelyFumble = threshold;
  }
}
