// Metro-only module: bundles the 10 corpus JSONs (503 docs) and builds the RagIndex lazily, once.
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

function docsOf(mod: unknown): CorpusDoc[] {
  if (!mod || typeof mod !== "object") return [];
  const documents = (mod as { documents?: unknown }).documents;
  return Array.isArray(documents) ? (documents as CorpusDoc[]) : [];
}

export function getCorpusIndex(): RagIndex {
  if (!cached) {
    const docs: CorpusDoc[] = [];
    for (const mod of BUNDLED_MODULES) docs.push(...docsOf(mod));
    cached = new RagIndex(docs);
  }
  return cached;
}
