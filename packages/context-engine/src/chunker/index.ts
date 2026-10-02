import { ParsedDocument } from '../parsers/types';
import { ContextChunk } from '@meeting-memory/shared';

export interface ChunkOptions {
  maxWordsPerChunk?: number;
  wordOverlap?: number;
}

const DEFAULT_OPTIONS: Required<ChunkOptions> = {
  maxWordsPerChunk: 180,
  wordOverlap: 25,
};

export function chunkDocument(doc: ParsedDocument, options: ChunkOptions = {}): ContextChunk[] {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const chunks: ContextChunk[] = [];
  let chunkCounter = 1;

  for (const section of doc.sections) {
    const words = section.text.split(/\s+/).filter((w) => w.length > 0);

    // If section fits in one chunk, keep it intact to preserve full context
    if (words.length <= opts.maxWordsPerChunk) {
      chunks.push({
        id: `${doc.sourceName}-chunk-${chunkCounter++}`,
        text: section.text.trim(),
        sourceName: doc.sourceName,
        sourceType: doc.sourceType,
        page: section.page,
        slide: section.slide,
        topic: section.title,
      });
      continue;
    }

    // Otherwise split with sliding window overlap
    let startIndex = 0;
    while (startIndex < words.length) {
      const endIndex = Math.min(startIndex + opts.maxWordsPerChunk, words.length);
      const chunkWords = words.slice(startIndex, endIndex);
      const chunkText = chunkWords.join(' ');

      chunks.push({
        id: `${doc.sourceName}-chunk-${chunkCounter++}`,
        text: chunkText,
        sourceName: doc.sourceName,
        sourceType: doc.sourceType,
        page: section.page,
        slide: section.slide,
        topic: section.title,
      });

      if (endIndex === words.length) {
        break;
      }

      startIndex += opts.maxWordsPerChunk - opts.wordOverlap;
    }
  }

  return chunks;
}
