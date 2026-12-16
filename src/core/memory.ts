// Vendored verbatim from core/src/memory.ts — core/src is the source of truth.
// Local memory: user-uploaded documents → chunks → same retrieval index as site corpus.
import { RagIndex, enTokens } from "./retrieval.ts";
import type { CorpusDoc, ScoredDoc } from "./types.ts";

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]+/g;

/** English tokenizer + CJK bigrams (no segmenter needed for user notes). */
export function cjkTokens(text: unknown): string[] {
  const out = enTokens(text);
  for (const run of String(text ?? "").match(CJK_RE) ?? []) {
    if (run.length === 1) { out.push(run); continue; }
    for (let i = 0; i < run.length - 1; i++) out.push(run.slice(i, i + 2));
  }
  return out;
}

export interface MemoryDoc {
  id: string;
  title: string;
  content: string;
  source?: string;
  tags?: string[];
  importedAt?: number;
}

export interface ChunkOptions {
  maxChars?: number;
  overlapChars?: number;
}

export function chunkText(text: string, opts: ChunkOptions = {}): string[] {
  const maxChars = opts.maxChars ?? 800;
  const overlap = Math.min(opts.overlapChars ?? 120, Math.max(0, maxChars - 1));
  const clean = String(text ?? "").replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  if (clean.length <= maxChars) return [clean];
  const chunks: string[] = [];
  let start = 0;
  while (start < clean.length) {
    let end = Math.min(clean.length, start + maxChars);
    if (end < clean.length) {
      const window = clean.slice(start, end);
      const cut = Math.max(
        window.lastIndexOf("\n\n"),
        window.lastIndexOf("。"),
        window.lastIndexOf(". "),
        window.lastIndexOf("！"),
        window.lastIndexOf("？")
      );
      if (cut > maxChars * 0.5) end = start + cut + 1;
    }
    chunks.push(clean.slice(start, end).trim());
    if (end >= clean.length) break;
    start = Math.max(end - overlap, start + 1);
  }
  return chunks.filter(Boolean);
}

export function toCorpusDocs(mem: MemoryDoc, opts?: ChunkOptions): CorpusDoc[] {
  return chunkText(mem.content, opts).map((chunk, i) => ({
    id: `${mem.id}#${i}`,
    title: mem.title,
    abstract: chunk,
    tags: mem.tags ?? [],
    domain: mem.source ?? "local",
    pool: "hot",
    chunk_index: i,
    memory_id: mem.id,
  }));
}

export class MemoryIndex {
  readonly docs: CorpusDoc[];
  readonly index: RagIndex;

  constructor(memoryDocs: MemoryDoc[], opts?: ChunkOptions) {
    this.docs = memoryDocs.flatMap((d) => toCorpusDocs(d, opts));
    this.index = new RagIndex(this.docs, { tokenize: cjkTokens });
  }

  search(query: string, topK = 6): ScoredDoc[] {
    return this.index.search(query, null, topK);
  }
}
