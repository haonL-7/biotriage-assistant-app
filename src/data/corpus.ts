// Metro-only module: bundles the 10 site corpus JSONs (503 docs) + the 15 Aella shards (29,998 docs);
// an in-app updated snapshot overrides the bundled docs.
import type { CorpusDoc } from "../core/types.ts";
import { IncrementalRagIndex } from "../logic/corpusIndex.ts";

declare const require: (id: string) => unknown;

const SITE_MODULES: unknown[] = [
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

// Aella extended corpus (core biomedical + nutrition subset), MIT-licensed data from LAION / Inference.net,
// packed by haonL-7/bioTriage-data (aella/). Bundled offline; see THIRD_PARTY_NOTICES.md.
const AELLA_MODULES: unknown[] = [
  require("../../assets/aella/part-000.json"),
  require("../../assets/aella/part-001.json"),
  require("../../assets/aella/part-002.json"),
  require("../../assets/aella/part-003.json"),
  require("../../assets/aella/part-004.json"),
  require("../../assets/aella/part-005.json"),
  require("../../assets/aella/part-006.json"),
  require("../../assets/aella/part-007.json"),
  require("../../assets/aella/part-008.json"),
  require("../../assets/aella/part-009.json"),
  require("../../assets/aella/part-010.json"),
  require("../../assets/aella/part-011.json"),
  require("../../assets/aella/part-012.json"),
  require("../../assets/aella/part-013.json"),
  require("../../assets/aella/part-014.json"),
];

let snapshot: CorpusDoc[] | null = null;
let snapshotAt: number | null = null;
let bundledCache: CorpusDoc[] | null = null;

function docsOf(mod: unknown): CorpusDoc[] {
  if (!mod || typeof mod !== "object") return [];
  const documents = (mod as { documents?: unknown }).documents;
  return Array.isArray(documents) ? (documents as CorpusDoc[]) : [];
}

/** The built-in corpus: 503 site papers + 29,998 Aella papers. Cached; do not mutate. */
export function getBundledDocs(): CorpusDoc[] {
  if (!bundledCache) {
    const out: CorpusDoc[] = [];
    for (const mod of SITE_MODULES) out.push(...docsOf(mod));
    for (const mod of AELLA_MODULES) out.push(...docsOf(mod));
    bundledCache = out;
  }
  return bundledCache;
}

// ---------- incremental corpus index (chunked so the JS thread never blocks for ~10 s) ----------
let index: IncrementalRagIndex | null = null;
let indexFor: CorpusDoc[] | null = null;
let indexBuild: Promise<IncrementalRagIndex> | null = null;

export function getCorpusIndexProgress(): number { return index ? index.progress : 0; }

/** Start (or join) the chunked index build for the current corpus docs. Resolves when fully built. */
export function getCorpusIndexAsync(): Promise<IncrementalRagIndex> {
  const docs = snapshot ?? getBundledDocs();
  if (index && indexFor === docs && indexBuild) return indexBuild;
  indexFor = docs;
  const idx = new IncrementalRagIndex(docs.length);
  index = idx;
  let i = 0;
  indexBuild = new Promise<IncrementalRagIndex>((resolve) => {
    const step = () => {
      const t0 = Date.now();
      while (i < docs.length && Date.now() - t0 < 14) idx.add(docs[i++]);
      if (i >= docs.length) { resolve(idx); return; }
      setTimeout(step, 0);
    };
    setTimeout(step, 0);
  });
  return indexBuild;
}

/** Apply a fetched/merged corpus snapshot (null = go back to the bundled corpus). */
export function setCorpusSnapshot(docs: CorpusDoc[] | null, updatedAt: number | null = null): void {
  snapshot = Array.isArray(docs) && docs.length ? docs : null;
  snapshotAt = snapshot ? updatedAt : null;
  index = null; indexFor = null; indexBuild = null;
}

/** Web only: load the site's sharded search index at runtime. No-op on native. */
export async function loadWebCorpus(_force?: boolean): Promise<void> {}

export function getCorpusDocs(): CorpusDoc[] {
  return snapshot ?? getBundledDocs();
}

export function getCorpusStats(): { total: number; bundled: number; updated: boolean; updatedAt: number | null } {
  const bundled = getBundledDocs().length;
  return { total: snapshot ? snapshot.length : bundled, bundled, updated: snapshot !== null, updatedAt: snapshotAt };
}

/** Per-domain document counts (cheap: reads the bundled JSON / snapshot, does not build the index). */
export function corpusDomainCounts(): { domain: string; count: number }[] {
  const docs = snapshot ?? getBundledDocs();
  const counts = new Map<string, number>();
  for (const d of docs) {
    const domain = String(d.domain ?? "other");
    counts.set(domain, (counts.get(domain) ?? 0) + 1);
  }
  return Array.from(counts, ([domain, count]) => ({ domain, count })).sort((a, b) => b.count - a.count);
}
