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

const AELLA_MODULES: unknown[] = [];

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

// ---------- runtime corpus for the web build ----------
// The 30k-paper corpus is NOT bundled into the JS (that made the bundle 34 MB and crashed
// iPhone Safari). Instead, after first paint we fetch the site's sharded search index
// (same origin, 16 shards, ~12 MB total, updated daily by CI):
//   <site>/search/data/manifest.json + part-000.json ...
// and swap it in as the corpus snapshot. Records are snippet-level (~180 chars), so memory
// stays far below the old full-abstract bundle.
let webLoading: Promise<void> | null = null;
let webLoaded = false;

function searchIndexBase(): string {
  try {
    if (typeof location !== "undefined") return new URL("../../search/data/", location.href).href;
  } catch {}
  return "../../search/data/";
}

export function loadWebCorpus(force?: boolean): Promise<void> {
  if (webLoaded && !force) return Promise.resolve();
  if (force) webLoading = null;
  if (!webLoading) webLoading = loadWebCorpusInner();
  return webLoading;
}

async function loadWebCorpusInner(): Promise<void> {
  try {
    const base = searchIndexBase();
    const m = await (await fetch(base + "manifest.json")).json();
    const shards = m && Array.isArray(m.shards) ? m.shards : [];
    const out: CorpusDoc[] = [];
    let next = 0;
    const worker = async () => {
      while (next < shards.length) {
        const s = shards[next++];
        try {
          const arr = await (await fetch(base + s.name)).json();
          if (!Array.isArray(arr)) continue;
          for (const r of arr) {
            if (!r || !r.t) continue;
            out.push({
              id: String(r.i || ""),
              title: String(r.t),
              abstract: String(r.a || ""),
              domain: String(r.d || "other"),
              year: r.y ? String(r.y) : "",
              journal: String(r.g || ""),
            });
          }
        } catch { /* skip a failed shard */ }
      }
    };
    await Promise.all([worker(), worker(), worker(), worker()]);
    if (out.length > 0) {
      setCorpusSnapshot(out, Date.now());
      webLoaded = true;
    }
  } catch { /* offline or not deployed: keep the bundled 503-doc corpus */ }
}
