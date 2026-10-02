import { SourceType } from '@meeting-memory/shared';

export interface DocumentSection {
  title?: string;
  text: string;
  page?: number;
  slide?: number;
}

export interface ParsedDocument {
  id: string;
  sourceName: string;
  sourceType: SourceType;
  rawText: string;
  sections: DocumentSection[];
  metadata?: Record<string, unknown>;
}
