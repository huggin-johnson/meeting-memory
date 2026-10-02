import { ParsedDocument, DocumentSection } from './types';

export function parseMarkdown(markdown: string, sourceName = 'document.md'): ParsedDocument {
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  const lines = normalized.split('\n');

  const sections: DocumentSection[] = [];
  let currentTitle = 'Overview';
  let currentLines: string[] = [];

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      if (currentLines.length > 0) {
        sections.push({
          title: currentTitle,
          text: currentLines.join('\n').trim(),
        });
        currentLines = [];
      }
      currentTitle = headingMatch[2]?.trim() || 'Section';
    } else {
      currentLines.push(line);
    }
  }

  if (currentLines.length > 0) {
    sections.push({
      title: currentTitle,
      text: currentLines.join('\n').trim(),
    });
  }

  return {
    id: `md-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    sourceName,
    sourceType: 'md',
    rawText: normalized,
    sections: sections.filter((s) => s.text.length > 0),
  };
}
