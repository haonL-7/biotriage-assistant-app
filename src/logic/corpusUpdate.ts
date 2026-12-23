// Corpus update helpers: fetch list, parse + merge corpus JSON from the bioTriage repo (pure, node-testable).
import type { CorpusDoc } from "../core/types.ts";

export const CORPUS_FILES = [
  "ai-drug-discovery",
  "cancer-biology",
  "computational-genomics",
  "databases-knowledge-graphs",
  "developmental-stem-cells",
  "evidence",
  "gut-legacy",
  "immunology-host-microbe",
  "metagenomics-informatics",
  "microbiology-infectious-disease",
  "ml-biology",
  "molecular-cellular-biology",
  "neuroscience-circuits",
  "pharmacology-chemical-biology",
  "physiology-metabolism",
  "single-cell-omics",
  "structural-bioinformatics",
  "systems-biology",
];

/** jsDelivr first (often reachable in CN), raw.githubusercontent as fallback. */
export function corpusUrls(file: string): string[] {
  return [
    "https://cdn.jsdelivr.net/gh/haonL-7/bioTriage-data@main/corpus/" + file + ".json",
    "https://raw.githubusercontent.com/haonL-7/bioTriage-data/main/corpus/" + file + ".json",
  ];
}

export interface CorpusUpdateRecord { updatedAt: number; docs: CorpusDoc[]; }

export function extractDocs(json: unknown): CorpusDoc[] {
  if (!json || typeof json !== "object") return [];
  const docs = (json as { documents?: unknown }).documents;
  if (!Array.isArray(docs)) return [];
  const out: CorpusDoc[] = [];
  for (const d of docs) {
    if (!d || typeof d !== "object") continue;
    const doc = d as Record<string, unknown>;
    if (typeof doc.id !== "string" || !doc.id || typeof doc.title !== "string" || !doc.title) continue;
    out.push(doc as CorpusDoc);
  }
  return out;
}

/** Merge a fetched channel into the snapshot: same id → new wins; new ids appended. */
export function mergeCorpusDocs(base: CorpusDoc[], updates: CorpusDoc[]): CorpusDoc[] {
  const byId = new Map<string, CorpusDoc>();
  for (const d of base) byId.set(String(d.id), d);
  for (const d of updates) byId.set(String(d.id), d);
  return Array.from(byId.values());
}

export function sanitizeCorpusUpdate(raw: unknown): CorpusUpdateRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const docs = Array.isArray(r.docs) ? extractDocs({ documents: r.docs }) : [];
  if (!docs.length) return null;
  return { updatedAt: typeof r.updatedAt === "number" ? r.updatedAt : 0, docs };
}
