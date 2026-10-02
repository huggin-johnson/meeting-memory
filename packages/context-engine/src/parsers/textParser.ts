import { ParsedDocument, DocumentSection } from './types';
import { SourceType } from '@meeting-memory/shared';

export function parseText(
  text: string,
  sourceName = 'manual-notes.txt',
  sourceType: SourceType = 'txt',
): ParsedDocument {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  const paragraphs = normalized.split(/\n\s*\n/).filter((p) => p.trim().length > 0);

  const sections: DocumentSection[] = paragraphs.map((p, index) => {
    const lines = p.split('\n');
    const firstLine = lines[0]?.trim();
    const isHeading = firstLine && firstLine.length < 60 && !firstLine.endsWith('.');

    return {
      title: isHeading ? firstLine : `Section ${index + 1}`,
      text: p.trim(),
    };
  });

  return {
    id: `doc-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    sourceName,
    sourceType,
    rawText: normalized,
    sections: sections.length > 0 ? sections : [{ text: normalized }],
  };
}
