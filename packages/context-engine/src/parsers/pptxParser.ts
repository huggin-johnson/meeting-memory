import JSZip from 'jszip';
import { ParsedDocument, DocumentSection } from './types';
import { logger } from '@meeting-memory/shared';

export async function parsePptx(
  buffer: Buffer,
  sourceName = 'presentation.pptx',
): Promise<ParsedDocument> {
  try {
    const zip = await JSZip.loadAsync(buffer);
    const sections: DocumentSection[] = [];

    // Find all slide files
    const slideFileNames = Object.keys(zip.files).filter((fileName) =>
      /^ppt\/slides\/slide\d+\.xml$/.test(fileName),
    );

    // Sort numerically by slide index
    slideFileNames.sort((a, b) => {
      const numA = parseInt(a.replace(/[^\d]/g, ''), 10) || 0;
      const numB = parseInt(b.replace(/[^\d]/g, ''), 10) || 0;
      return numA - numB;
    });

    let fullTextAcc = '';

    for (const fileName of slideFileNames) {
      const slideNumber = parseInt(fileName.replace(/[^\d]/g, ''), 10) || sections.length + 1;
      const file = zip.file(fileName);
      if (!file) continue;

      const xmlContent = await file.async('string');

      // Extract all <a:t>...</a:t> text nodes
      const textMatches = xmlContent.match(/<a:t[^>]*>(.*?)<\/a:t>/g) || [];
      const extractedLines = textMatches.map((tag) =>
        tag
          .replace(/<a:t[^>]*>/, '')
          .replace(/<\/a:t>/, '')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&apos;/g, "'")
          .trim(),
      );

      const slideText = extractedLines.filter((l) => l.length > 0).join('\n');
      if (slideText.length > 0) {
        const firstLine = extractedLines[0] || `Slide ${slideNumber}`;
        sections.push({
          title: firstLine.length < 60 ? firstLine : `Slide ${slideNumber}`,
          text: slideText,
          slide: slideNumber,
        });
        fullTextAcc += `\n--- Slide ${slideNumber} ---\n` + slideText;
      }
    }

    return {
      id: `pptx-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      sourceName,
      sourceType: 'pptx',
      rawText: fullTextAcc.trim(),
      sections: sections.length > 0 ? sections : [{ text: 'Empty presentation', slide: 1 }],
      metadata: {
        totalSlides: slideFileNames.length,
      },
    };
  } catch (err) {
    logger.error(`Failed to parse PPTX presentation: ${sourceName}`, err);
    throw new Error(
      `Failed to parse PPTX "${sourceName}": ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
