// Corpus update helpers: fetch list, parse + merge corpus JSON from the bioTriage repo (pure, node-testable).
import type { CorpusDoc } from "../core/types.ts";

export const CORPUS_FILES = [
  "ai-drug-discovery",
  "computational-genomics",
  "databases-knowledge-graphs",
  "evidence",
  "gut-legacy",
  "metagenomics-informatics",
  "ml-biology",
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

export interface AellaInfo { total: number; updatedAt: number; }
export interface CorpusUpdateRecord { updatedAt: number; docs: CorpusDoc[]; aella?: AellaInfo; }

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
  const a = r.aella as { total?: unknown; updatedAt?: unknown } | undefined;
  const aella = a && typeof a.total === "number" && typeof a.updatedAt === "number" ? { total: a.total, updatedAt: a.updatedAt } : undefined;
  return { updatedAt: typeof r.updatedAt === "number" ? r.updatedAt : 0, docs, aella };
}

/* ---- Aella extended corpus pack (bioTriage-data/aella, sharded JSON + manifest) ---- */
const GITHUB_DATA_BASE = [
  "https://cdn.jsdelivr.net/gh/haonL-7/bioTriage-data@main/",
  "https://raw.githubusercontent.com/haonL-7/bioTriage-data/main/",
];

export function aellaManifestUrls(): string[] { return GITHUB_DATA_BASE.map((b) => b + "aella/manifest.json"); }
export function aellaShardUrls(name: string): string[] { return GITHUB_DATA_BASE.map((b) => b + "aella/" + name); }

export interface AellaManifest { total: number; chunks: number; updated_at?: string; shards: { name: string; count: number }[]; }

export function parseAellaManifest(raw: unknown): AellaManifest | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.shards) || !r.shards.length) return null;
  const shards: { name: string; count: number }[] = [];
  for (const sh of r.shards) {
    if (sh && typeof sh === "object" && typeof (sh as { name?: unknown }).name === "string" && /^[a-z0-9._-]+\.json$/i.test((sh as { name: string }).name)) {
      shards.push({ name: (sh as { name: string }).name, count: Number((sh as { count?: unknown }).count) || 0 });
    }
  }
  if (!shards.length) return null;
  return { total: Number(r.total) || 0, chunks: Number(r.chunks) || shards.length, updated_at: typeof r.updated_at === "string" ? r.updated_at : undefined, shards };
}
