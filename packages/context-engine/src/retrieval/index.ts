import { ContextChunk, Fact } from '@meeting-memory/shared';

export interface RetrievalQuery {
  activeThoughtTopic?: string;
  activeThoughtClaim?: string;
  currentTopic?: string;
  recentSpeech?: string;
  agendaItemTitle?: string;
  topK?: number;
  minScore?: number;
}

export interface RetrievalMatch {
  chunk: ContextChunk;
  score: number;
  matchedTerms: string[];
}

export interface GroundedRetrievalResult {
  matches: RetrievalMatch[];
  supportingFacts: string[];
  sourceIds: string[];
  bestTopic?: string;
}

// Stopwords to filter out noise
const STOPWORDS = new Set([
  'a',
  'about',
  'above',
  'after',
  'again',
  'against',
  'all',
  'am',
  'an',
  'and',
  'any',
  'are',
  'as',
  'at',
  'be',
  'because',
  'been',
  'before',
  'being',
  'below',
  'between',
  'both',
  'but',
  'by',
  'could',
  'did',
  'do',
  'does',
  'doing',
  'down',
  'during',
  'each',
  'few',
  'for',
  'from',
  'further',
  'had',
  'has',
  'have',
  'having',
  'he',
  'her',
  'here',
  'hers',
  'herself',
  'him',
  'himself',
  'his',
  'how',
  'i',
  'if',
  'in',
  'into',
  'is',
  'it',
  'its',
  'itself',
  'just',
  'me',
  'more',
  'most',
  'my',
  'myself',
  'no',
  'nor',
  'not',
  'now',
  'of',
  'off',
  'on',
  'once',
  'only',
  'or',
  'other',
  'our',
  'ours',
  'ourselves',
  'out',
  'over',
  'own',
  'same',
  'she',
  'should',
  'so',
  'some',
  'such',
  'than',
  'that',
  'the',
  'their',
  'theirs',
  'them',
  'themselves',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'through',
  'to',
  'too',
  'under',
  'until',
  'up',
  'very',
  'was',
  'we',
  'were',
  'what',
  'when',
  'where',
  'which',
  'while',
  'who',
  'whom',
  'why',
  'with',
  'would',
  'you',
  'your',
  'yours',
  'yourself',
  'yourselves',
  // Speech fillers to ignore in semantic matching
  'basically',
  'like',
  'uh',
  'um',
  'actually',
  'mean',
  'sort',
  'kind',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

export class ContextRetrievalEngine {
  private chunks: ContextChunk[] = [];
  private facts: Fact[] = [];
  private chunkTokens: Map<string, string[]> = new Map();
  private idfMap: Map<string, number> = new Map();

  constructor(chunks: ContextChunk[] = [], facts: Fact[] = []) {
    this.index(chunks, facts);
  }

  public index(chunks: ContextChunk[], facts: Fact[] = []): void {
    this.chunks = chunks;
    this.facts = facts;
    this.chunkTokens.clear();
    this.idfMap.clear();

    const docFreq = new Map<string, number>();

    for (const chunk of chunks) {
      const fullContent = `${chunk.topic || ''} ${chunk.text}`;
      const tokens = Array.from(new Set(tokenize(fullContent)));
      this.chunkTokens.set(chunk.id, tokens);

      for (const token of tokens) {
        docFreq.set(token, (docFreq.get(token) || 0) + 1);
      }
    }

    const totalDocs = Math.max(1, chunks.length);
    for (const [token, count] of docFreq.entries()) {
      // Standard BM25-like inverse document frequency
      this.idfMap.set(token, Math.log((totalDocs - count + 0.5) / (count + 0.5) + 1));
    }
  }

  public query(query: RetrievalQuery, timeoutMs = 150): GroundedRetrievalResult {
    const startTime = Date.now();
    try {
      const topK = query.topK ?? 3;
      const minScore = query.minScore ?? 0.1;

      // Weight different query facets per PRD hierarchy:
      // 1. active thought claim/topic (high weight)
      // 2. current topic / recent speech (medium weight)
      // 3. agenda item (supporting weight)
      const activeThoughtTokens = tokenize(
        `${query.activeThoughtClaim || ''} ${query.activeThoughtTopic || ''}`,
      );
      const contextTokens = tokenize(`${query.currentTopic || ''} ${query.recentSpeech || ''}`);
      const agendaTokens = tokenize(query.agendaItemTitle || '');

      const queryTokens = Array.from(
        new Set([...activeThoughtTokens, ...contextTokens, ...agendaTokens]),
      );

      if (queryTokens.length === 0 || this.chunks.length === 0) {
        return { matches: [], supportingFacts: [], sourceIds: [] };
      }

      const scoredMatches: RetrievalMatch[] = [];

      for (const chunk of this.chunks) {
        // Safe timeout guard (e.g. 150ms limit) to prevent UI or main process lag
        if (Date.now() - startTime > timeoutMs) {
          break;
        }

        const chunkTokenList = this.chunkTokens.get(chunk.id) || [];
        const chunkTokenSet = new Set(chunkTokenList);

        let score = 0;
        const matchedTerms: string[] = [];

        for (const token of queryTokens) {
          if (chunkTokenSet.has(token)) {
            matchedTerms.push(token);
            const idf = this.idfMap.get(token) || 1.0;

            let weight = 1.0;
            if (activeThoughtTokens.includes(token)) weight = 2.5;
            else if (contextTokens.includes(token)) weight = 1.5;

            score += idf * weight;
          }
        }

        // Bonus if chunk topic matches current topic
        if (
          query.currentTopic &&
          chunk.topic &&
          chunk.topic.toLowerCase().includes(query.currentTopic.toLowerCase())
        ) {
          score += 2.0;
        }

        if (score >= minScore) {
          scoredMatches.push({ chunk, score, matchedTerms });
        }
      }

      scoredMatches.sort((a, b) => b.score - a.score);
      const topMatches = scoredMatches.slice(0, topK);

      // Extract supporting facts associated with the winning chunks
      const sourceIds = Array.from(new Set(topMatches.map((m) => m.chunk.id)));
      const supportingFacts: string[] = [];

      for (const match of topMatches) {
        // Check pre-extracted facts that reference this chunk or have overlapping keywords
        for (const fact of this.facts) {
          if (fact.sourceId === match.chunk.id) {
            supportingFacts.push(fact.text);
          } else {
            const factTokens = tokenize(fact.text);
            const hasOverlap = match.matchedTerms.some((t) => factTokens.includes(t));
            if (hasOverlap && !supportingFacts.includes(fact.text)) {
              supportingFacts.push(fact.text);
            }
          }
        }

        // If no pre-extracted facts matched, extract short glanceable bullet sentences from chunk
        if (supportingFacts.length === 0) {
          const sentences = match.chunk.text
            .split(/[\n.]/)
            .map((s) => s.trim())
            .filter((s) => s.length > 5 && s.length < 80);
          supportingFacts.push(...sentences.slice(0, 3));
        }
      }

      // Deduplicate and limit supporting points to 3 for glanceable HUD display
      const uniquePoints = Array.from(new Set(supportingFacts)).slice(0, 3);

      return {
        matches: topMatches,
        supportingFacts: uniquePoints,
        sourceIds,
        bestTopic: topMatches[0]?.chunk.topic,
      };
    } catch {
      return { matches: [], supportingFacts: [], sourceIds: [] };
    }
  }
}
