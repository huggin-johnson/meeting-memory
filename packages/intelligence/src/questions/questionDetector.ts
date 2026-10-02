import { Question, TranscriptTurn } from '@meeting-memory/shared';
import { QuestionEvent } from '../types';

export class QuestionDetector {
  private unresolvedQuestions: Question[] = [];
  private answeredQuestions: Question[] = [];
  private questionCounter = 0;

  public processTurn(turn: TranscriptTurn): QuestionEvent | null {
    const text = turn.text.trim();
    if (!text) return null;
    const now = Date.now();

    // Check if the turn is asking a question
    const isQuestion = this.isQuestionUtterance(text);

    if (isQuestion) {
      this.questionCounter++;
      const question: Question = {
        id: `question-${this.questionCounter}-${now}`,
        questionText: text,
        askedBy: turn.speaker,
        askedAt: now,
        isAnswered: false,
      };

      if (turn.speaker === 'other' || turn.speaker === 'unknown') {
        this.unresolvedQuestions.push(question);
      }

      return {
        type: 'question_event',
        action: 'detected',
        question,
        timestamp: now,
      };
    }

    // If turn is NOT a question, and is spoken by 'user', check if it answers an unresolved question
    if (turn.speaker === 'user' && this.unresolvedQuestions.length > 0) {
      const activeUnresolved = this.unresolvedQuestions[0];
      if (activeUnresolved && this.isPlausibleAnswer(text, activeUnresolved.questionText)) {
        activeUnresolved.isAnswered = true;
        activeUnresolved.answerTurnId = turn.id;

        // Move to answered list
        this.unresolvedQuestions.shift();
        this.answeredQuestions.push(activeUnresolved);

        return {
          type: 'question_event',
          action: 'resolved',
          question: activeUnresolved,
          resolvedByTurnId: turn.id,
          timestamp: now,
        };
      }
    }

    return null;
  }

  public getUnresolvedQuestions(): Question[] {
    return [...this.unresolvedQuestions];
  }

  public getAnsweredQuestions(): Question[] {
    return [...this.answeredQuestions];
  }

  public clear(): void {
    this.unresolvedQuestions = [];
    this.answeredQuestions = [];
  }

  private isQuestionUtterance(text: string): boolean {
    if (text.includes('?')) {
      return true;
    }

    const lower = text.toLowerCase();

    // Inverted questions & interrogatives
    const INTERROGATIVE_STARTS = [
      /^(does|do|can|could|would|will|is|are|has|have) (it|we|this|you|there)/i,
      /^(what|why|how|when|where|which|who) (about|does|is|are|did|can|will|do)/i,
      /^(is it possible|any reason|what about)/i,
    ];

    if (INTERROGATIVE_STARTS.some((re) => re.test(lower))) {
      return true;
    }

    // Hinglish and tag questions
    const TAG_ENDS = [/\bright\?*$/i, /\bna\?*$/i, /\bhai na\?*$/i, /\bisn't it\?*$/i];
    return TAG_ENDS.some((re) => re.test(lower));
  }

  private isPlausibleAnswer(answerText: string, _questionText: string): boolean {
    const lower = answerText.toLowerCase();

    // Direct affirmative/negative or explanatory responses
    const DIRECT_ANSWERS = [
      /^(yes|no|yeah|yep|nope|sure|absolutely|definitely|not yet|partially)/i,
      /\b(it does|we do|it supports|we support|because|due to|actually)\b/i,
    ];

    if (DIRECT_ANSWERS.some((re) => re.test(lower))) {
      return true;
    }

    // If response is longer than 5 words, it is likely an explanatory answer
    const words = answerText.split(/\s+/).filter((w) => w.length > 0);
    return words.length >= 4;
  }
}
