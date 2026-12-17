// Metro-only module: bundles the 10 corpus JSONs (503 docs); an in-app updated snapshot can override them.
import { RagIndex } from "../core/retrieval.ts";
import type { CorpusDoc } from "../core/types.ts";

declare const require: (id: string) => unknown;

const BUNDLED_MODULES: unknown[] = [
  require("../../assets/corpus/ai-drug-discovery.json"),
  require("../../assets/corpus/computational-genomics.json"),
  require("../../assets/corpus/databases-knowledge-graphs.json"),
  require("../../assets/corpus/evidence.json"),
  require("../../assets/corpus/gut-legacy.json"),
  require("../../assets/corpus/metagenomics-informatics.json"),
  require("../../assets/corpus/ml-biology.json"),
  require("../../assets/corpus/single-cell-omics.json"),
  require("../../assets/corpus/structural-bioinformatics.json"),
  require("../../assets/corpus/systems-biology.json"),
];

let cached: RagIndex | null = null;
let snapshot: CorpusDoc[] | null = null;
let snapshotAt: number | null = null;

function docsOf(mod: unknown): CorpusDoc[] {
  if (!mod || typeof mod !== "object") return [];
  const documents = (mod as { documents?: unknown }).documents;
  return Array.isArray(documents) ? (documents as CorpusDoc[]) : [];
}

function bundledDocs(): CorpusDoc[] {
  const out: CorpusDoc[] = [];
  for (const mod of BUNDLED_MODULES) out.push(...docsOf(mod));
  return out;
}

/** Apply a fetched/merged corpus snapshot (null = go back to the bundled corpus). */
export function setCorpusSnapshot(docs: CorpusDoc[] | null, updatedAt: number | null = null): void {
  snapshot = Array.isArray(docs) && docs.length ? docs : null;
  snapshotAt = snapshot ? updatedAt : null;
  cached = null;
}

export function getCorpusDocs(): CorpusDoc[] {
  return snapshot ?? bundledDocs();
}

export function getCorpusStats(): { total: number; bundled: number; updated: boolean; updatedAt: number | null } {
  const bundled = bundledDocs().length;
  return { total: snapshot ? snapshot.length : bundled, bundled, updated: snapshot !== null, updatedAt: snapshotAt };
}

/** Per-domain document counts (cheap: reads the bundled JSON / snapshot, does not build the index). */
export function corpusDomainCounts(): { domain: string; count: number }[] {
  const docs = snapshot ?? bundledDocs();
  const counts = new Map<string, number>();
  for (const d of docs) {
    const domain = String(d.domain ?? "other");
    counts.set(domain, (counts.get(domain) ?? 0) + 1);
  }
  return Array.from(counts, ([domain, count]) => ({ domain, count })).sort((a, b) => b.count - a.count);
}

export function getCorpusIndex(): RagIndex {
  if (!cached) cached = new RagIndex(snapshot ?? bundledDocs());
  return cached;
}