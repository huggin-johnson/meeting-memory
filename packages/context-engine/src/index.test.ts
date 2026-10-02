import { describe, it, expect } from 'vitest';
import {
  parseText,
  parseMarkdown,
  chunkDocument,
  extractMeetingIntelligence,
  buildMeetingPrepBrief,
  ContextRetrievalEngine,
} from './index';
import { AgendaItem } from '@meeting-memory/shared';

describe('Context Engine Document Parsers', () => {
  it('parses plain text documents and extracts sections', () => {
    const raw = `Search Architecture Overview\nWe are migrating search to Algolia.\n\nDatabase Impact\nThis drastically reduces query load on Postgres.`;
    const doc = parseText(raw, 'architecture.txt', 'txt');

    expect(doc.sourceName).toBe('architecture.txt');
    expect(doc.sourceType).toBe('txt');
    expect(doc.sections.length).toBe(2);
    expect(doc.sections[0]?.title).toBe('Search Architecture Overview');
  });

  it('parses markdown documents with nested headings and bullets', () => {
    const md = `# Sprint Demo — Search\n\n## Algolia Rationale\n- Existing infrastructure\n- Lower database load\n- 50ms query latency\n\n## Mobile Search\nTouch optimized keyboard navigation.`;
    const doc = parseMarkdown(md, 'demo.md');

    expect(doc.sourceType).toBe('md');
    expect(doc.sections.length).toBe(2);
    expect(doc.sections[0]?.title).toBe('Algolia Rationale');
    expect(doc.sections[1]?.title).toBe('Mobile Search');
  });

  it('handles empty or whitespace-only documents gracefully', () => {
    const emptyDoc = parseText('   ', 'empty.txt');
    expect(emptyDoc.sections).toHaveLength(1);
    expect(emptyDoc.rawText).toBe('');
  });
});

describe('Context Chunker', () => {
  it('creates chunks preserving source tracking and slide/page tags', () => {
    const doc = parseMarkdown(
      `## Architecture\nAlgolia was chosen because of existing infrastructure and lower DB load.\n## Mobile\nEnsures sub-50ms response on 4G networks.`,
      'slides.pptx',
    );
    const chunks = chunkDocument(doc);

    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0]?.sourceName).toBe('slides.pptx');
    expect(chunks[0]?.id).toContain('slides.pptx-chunk-');
    expect(chunks[0]?.text).toContain('Algolia');
  });

  it('splits large sections exceeding word limit with overlap', () => {
    const longText = Array(300).fill('search performance metric').join(' ');
    const doc = parseText(longText, 'large.txt');
    const chunks = chunkDocument(doc, { maxWordsPerChunk: 100, wordOverlap: 20 });

    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks[0]?.text.split(' ').length).toBeLessThanOrEqual(100);
  });
});

describe('Context Intelligence Extractor', () => {
  it('extracts talking points, facts, and technical terminology', () => {
    const doc = parseMarkdown(`
# Search Improvements
- Clean visual interface
- Instant typeahead indexing
- Touch optimized targets

## Infrastructure Rationale
Algolia was selected because it reduces database query load.
Response latency is now under 50ms across all regions.
Legacy sync is a known limitation.
    `);

    const chunks = chunkDocument(doc);
    const extracted = extractMeetingIntelligence(chunks, 'Search Demo', 'Demonstrate search');

    expect(extracted.talkingPoints).toContain('Clean visual interface');
    expect(extracted.talkingPoints).toContain('Instant typeahead indexing');

    // Verify facts extracted (rationales & metrics)
    const rationaleFact = extracted.facts.find((f) =>
      f.text.includes('reduces database query load'),
    );
    expect(rationaleFact).toBeDefined();

    // Verify technical terms extracted
    expect(extracted.technicalTerms).toContain('Algolia');

    // Verify potential threads extracted
    expect(extracted.potentialThreads.some((t) => t.includes('known limitation'))).toBe(true);
  });

  it('builds structured MeetingPrepBrief', () => {
    const agenda: AgendaItem[] = [
      { id: '1', title: 'Search redesign', order: 1, status: 'pending' },
    ];
    const doc = parseText(`- Suggested queries\nAlgolia infrastructure reduces DB load.`);
    const chunks = chunkDocument(doc);

    const brief = buildMeetingPrepBrief(
      'meeting-1',
      'Search Demo',
      'Review search changes',
      chunks,
      agenda,
    );

    expect(brief.meetingId).toBe('meeting-1');
    expect(brief.title).toBe('Search Demo');
    expect(brief.agenda).toHaveLength(1);
    expect(brief.talkingPoints).toContain('Suggested queries');
  });
});

describe('Semantic Context Retrieval Engine', () => {
  it('retrieves relevant chunks grounded with source IDs matching fumble scenario', () => {
    const doc = parseMarkdown(
      `
## Search architecture
The reason we chose Algolia was existing infrastructure, lower database load, and faster search under 50ms.

## Accessibility
ARIA combobox patterns and keyboard navigation support.
    `,
      'presentation.pptx',
    );

    const chunks = chunkDocument(doc);
    const extracted = extractMeetingIntelligence(chunks, 'Search Demo', 'Demo');

    const engine = new ContextRetrievalEngine(chunks, extracted.facts);

    // Simulate fumble query from PRD Section 2:
    // User says: "The reason we chose Algolia was..."
    const result = engine.query({
      activeThoughtTopic: 'Search architecture',
      activeThoughtClaim: 'Explain why Algolia was selected',
      recentSpeech: 'The reason we chose Algolia was',
      currentTopic: 'Search architecture',
    });

    expect(result.matches.length).toBeGreaterThan(0);
    expect(result.matches[0]?.chunk.text).toContain('Algolia');
    expect(result.sourceIds).toContain('presentation.pptx-chunk-1');
    expect(result.supportingFacts.length).toBeGreaterThan(0);
  });

  it('returns empty result when no relevant terms match query', () => {
    const doc = parseText('General discussion about team vacation calendar.');
    const chunks = chunkDocument(doc);
    const engine = new ContextRetrievalEngine(chunks, []);

    const result = engine.query({
      activeThoughtTopic: 'Quantum physics particle accelerators',
      minScore: 2.0,
    });

    expect(result.matches).toHaveLength(0);
  });
});
