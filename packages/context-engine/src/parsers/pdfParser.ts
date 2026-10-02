import pdfParse from 'pdf-parse';
import { ParsedDocument, DocumentSection } from './types';
import { logger } from '@meeting-memory/shared';

export async function parsePdf(
  buffer: Buffer,
  sourceName = 'document.pdf',
): Promise<ParsedDocument> {
  try {
    const data = await pdfParse(buffer);
    const rawText = data.text.replace(/\r\n/g, '\n').trim();

    // Split by form feeds or page marks if available, otherwise chunk by double newlines
    const rawPages = rawText
      .split('\f')
      .flatMap((part) => part.split(/\n\s*---\s*Page\s+\d+\s*---\n/));
    const sections: DocumentSection[] = [];

    rawPages.forEach((pageContent, pageIndex) => {
      const cleanContent = pageContent.trim();
      if (cleanContent.length > 0) {
        sections.push({
          title: `Page ${pageIndex + 1}`,
          text: cleanContent,
          page: pageIndex + 1,
        });
      }
    });

    return {
      id: `pdf-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      sourceName,
      sourceType: 'pdf',
      rawText,
      sections: sections.length > 0 ? sections : [{ text: rawText, page: 1 }],
      metadata: {
        numpages: data.numpages,
        info: data.info,
      },
    };
  } catch (err) {
    logger.error(`Failed to parse PDF document: ${sourceName}`, err);
    throw new Error(
      `Failed to parse PDF "${sourceName}": ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
