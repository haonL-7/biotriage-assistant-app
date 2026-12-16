// Vendored verbatim from core/src/types.ts — core/src is the source of truth.
export interface CorpusDoc {
  id: string;
  domain?: string;
  pool?: string;
  title?: string;
  abstract?: string;
  summary?: string;
  tags?: string[];
  [key: string]: unknown;
}

export interface ScoredDoc {
  score: number;
  doc: CorpusDoc;
}
