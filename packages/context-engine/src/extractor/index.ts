import { ContextChunk, Fact, AgendaItem, MeetingPrepBrief } from '@meeting-memory/shared';

export interface ExtractionResult {
  talkingPoints: string[];
  facts: Fact[];
  technicalTerms: string[];
  potentialThreads: string[];
  suggestedAgenda: AgendaItem[];
}

export function extractMeetingIntelligence(
  chunks: ContextChunk[],
  _meetingTitle = '',
  _meetingObjective = '',
  userAgenda: AgendaItem[] = [],
): ExtractionResult {
  const talkingPointsSet = new Set<string>();
  const factsList: Fact[] = [];
  const techTermsSet = new Set<string>();
  const potentialThreadsSet = new Set<string>();
  const suggestedAgendaList: AgendaItem[] = [...userAgenda];

  let factIdCounter = 1;

  // Common technical keywords to identify domain concepts
  const TECH_KEYWORDS = new Set([
    'algolia',
    'elasticsearch',
    'database',
    'postgres',
    'redis',
    'cache',
    'latency',
    'infrastructure',
    'architecture',
    'api',
    'graphql',
    'rest',
    'endpoint',
    'frontend',
    'backend',
    'mobile',
    'ios',
    'android',
    'accessibility',
    'aria',
    'combobox',
    'typeahead',
    'indexing',
    'payload',
    'replica',
  ]);

  for (const chunk of chunks) {
    const lines = chunk.text
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    for (const line of lines) {
      // 1. Detect bullet points & talking points
      if (/^[-*•✓→]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
        const cleanBullet = line.replace(/^[-*•✓→\d.]+\s*/, '').trim();
        if (cleanBullet.length > 3 && cleanBullet.length < 120) {
          talkingPointsSet.add(cleanBullet);
        }
      }

      // 2. Detect factual claims and rationales
      const hasMetric = /\b\d+(\.\d+)?(%|ms|s|gb|mb|k|x)?\b/i.test(line);
      const hasRationale =
        /\b(because|due to|is why|reduces|improves|faster|lower|selected|chose|infrastructure|architecture)\b/i.test(
          line,
        );
      if (hasMetric || hasRationale) {
        if (line.length > 10 && line.length < 200) {
          factsList.push({
            id: `fact-${factIdCounter++}`,
            text: line.replace(/^[-*•✓→\d.]+\s*/, '').trim(),
            sourceId: chunk.id,
            category: hasMetric ? 'metric' : 'rationale',
          });
        }
      }

      // 3. Extract technical terms & acronyms
      const words = line.split(/[\s,.;:()]+/);
      for (const word of words) {
        const cleanWord = word.trim();
        // Capitalized acronyms (e.g., API, DB, SLA, ARIA)
        if (/^[A-Z]{2,6}$/.test(cleanWord)) {
          techTermsSet.add(cleanWord);
        } else if (TECH_KEYWORDS.has(cleanWord.toLowerCase())) {
          // Capitalize first letter for neat display
          techTermsSet.add(cleanWord.charAt(0).toUpperCase() + cleanWord.slice(1).toLowerCase());
        }
      }

      // 4. Potential threads / unfinished topic ideas
      if (/\b(limitation|future|known issue|edge case|next step|todo|trade-off)\b/i.test(line)) {
        potentialThreadsSet.add(line.replace(/^[-*•✓→\d.]+\s*/, '').trim());
      }
    }

    // 5. If chunk has a distinct topic title and no agenda exists, suggest as agenda item
    if (chunk.topic && suggestedAgendaList.length === 0) {
      const isAlreadyAdded = suggestedAgendaList.some(
        (item) => item.title.toLowerCase() === chunk.topic?.toLowerCase(),
      );
      if (!isAlreadyAdded && chunk.topic.length > 3 && chunk.topic.length < 60) {
        suggestedAgendaList.push({
          id: `agenda-gen-${suggestedAgendaList.length + 1}`,
          title: chunk.topic,
          order: suggestedAgendaList.length + 1,
          status: 'pending',
          talkingPoints: [],
        });
      }
    }
  }

  // Deduplicate facts by text
  const uniqueFacts: Fact[] = [];
  const seenFactTexts = new Set<string>();
  for (const f of factsList) {
    const normalized = f.text.toLowerCase();
    if (!seenFactTexts.has(normalized)) {
      seenFactTexts.add(normalized);
      uniqueFacts.push(f);
    }
  }

  return {
    talkingPoints: Array.from(talkingPointsSet),
    facts: uniqueFacts.slice(0, 20), // Top 20 facts
    technicalTerms: Array.from(techTermsSet),
    potentialThreads: Array.from(potentialThreadsSet).slice(0, 10),
    suggestedAgenda: suggestedAgendaList,
  };
}

export function buildMeetingPrepBrief(
  meetingId: string,
  title: string,
  objective: string,
  chunks: ContextChunk[],
  agenda: AgendaItem[],
): MeetingPrepBrief {
  const extracted = extractMeetingIntelligence(chunks, title, objective, agenda);

  return {
    meetingId,
    title,
    objective,
    agenda: extracted.suggestedAgenda,
    talkingPoints: extracted.talkingPoints,
    importantFacts: extracted.facts,
    technicalTerms: extracted.technicalTerms,
    potentialThreads: extracted.potentialThreads,
  };
}
