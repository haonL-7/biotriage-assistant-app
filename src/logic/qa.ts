// Pure Q&A orchestration: memory docs + bundled corpus index → extractive answer with citations.
import { buildExtractiveAnswer, type Citation } from "../core/answer.ts";
import { expandQueryForCorpus } from "./queryExpansion.ts";
import { rrfFuse } from "./semantic.ts";
import { MemoryIndex, type MemoryDoc } from "../core/memory.ts";
import type { CorpusDoc, ScoredDoc } from "../core/types.ts";

export type QAScope = "memory" | "corpus" | "all";

export interface LocalCitation extends Citation {
  origin: "memory" | "corpus";
  fullText: string;
  domain?: string;
  journal?: string;
  year?: number;
}

export interface QAResult {
  text: string;
  citations: LocalCitation[];
  confident: boolean;
  notice: string | null;
}

export interface CorpusSearcher {
  readonly docs: CorpusDoc[];
  searchWithFallback(query: string, domains?: string[] | null, topK?: number, minHits?: number): ScoredDoc[];
}

export interface QAInput {
  query: string;
  scope: QAScope;
  memoryDocs: MemoryDoc[];
  corpusIndex: CorpusSearcher | null;
  /** Prebuilt index over `memoryDocs` (reuse across queries); built on the fly when omitted. */
  memoryIndex?: MemoryIndex | null;
  /** Optional semantic (multilingual embedding) hits, fused with BM25 via RRF when provided. */
  semanticHits?: ScoredDoc[] | null;
  /** Optional translated query text (e.g. ZH→EN) appended to the corpus search only. */
  retrievalText?: string;
}

export const MAX_HITS = 6;
export const MAX_CITATIONS = 4;
export const SNIPPET_CHARS = 180;
export const NO_RESULT_TEXT = "暂无相关资料";
export const EMPTY_QUERY_TEXT = "请输入问题。";

function isMemoryDoc(doc: CorpusDoc): boolean {
  return typeof doc.memory_id === "string" || typeof doc.chunk_index === "number";
}

function enrich(c: Citation, hit: ScoredDoc): LocalCitation {
  const d = hit.doc;
  const fullText = [d.abstract, d.summary]
    .filter((x): x is string => typeof x === "string" && x.length > 0)
    .join("\n\n");
  return {
    ...c,
    origin: isMemoryDoc(d) ? "memory" : "corpus",
    fullText,
    domain: d.domain === undefined ? undefined : String(d.domain),
    journal: typeof d.journal === "string" ? d.journal : undefined,
    year: typeof d.year === "number" && Number.isFinite(d.year) ? d.year : undefined,
  };
}

function dedupe(hits: ScoredDoc[], prefix: string, seen: Set<string>): ScoredDoc[] {
  const out: ScoredDoc[] = [];
  for (const h of hits) {
    const key = prefix + String(h.doc.id);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(h);
  }
  return out;
}

/**
 * Memory hits always come first (in their own score order), then corpus hits.
 * When both have hits, at least one slot is kept for the corpus so "全部" still shows site papers.
 */
export function mergeHits(memHits: ScoredDoc[], corpusHits: ScoredDoc[], limit: number): ScoredDoc[] {
  const seen = new Set<string>();
  const mem = dedupe(memHits, "m:", seen);
  const corpus = dedupe(corpusHits, "c:", seen);
  const memQuota = corpus.length > 0 ? Math.max(0, limit - 1) : limit;
  const takenMem = mem.slice(0, memQuota);
  return [...takenMem, ...corpus.slice(0, limit - takenMem.length)];
}

/** Build (or reuse) the index for the user's memory docs; null when there are none. */
export function buildMemoryIndex(docs: MemoryDoc[]): MemoryIndex | null {
  return docs.length > 0 ? new MemoryIndex(docs) : null;
}

export function answerQuery(input: QAInput): QAResult {
  const query = String(input.query ?? "").trim();
  const scope = input.scope;
  if (!query) {
    return { text: EMPTY_QUERY_TEXT, citations: [], confident: false, notice: null };
  }
  const hasMemory = input.memoryDocs.length > 0;
  const memHits: ScoredDoc[] = [];
  const corpusHits: ScoredDoc[] = [];
  const notices: string[] = [];
  let corpusSearched = false;

  if ((scope === "memory" || scope === "all") && hasMemory) {
    const idx = input.memoryIndex ?? new MemoryIndex(input.memoryDocs);
    memHits.push(...idx.search(query, MAX_HITS));
  }
  if (scope === "corpus" || scope === "all") {
    if (input.corpusIndex) {
      const tail = input.retrievalText ? " " + input.retrievalText : "";
      let hits = input.corpusIndex.searchWithFallback(query + tail, null, MAX_HITS, 3);
      if (hits.length === 0) {
        const expanded = expandQueryForCorpus(query);
        if (expanded !== query) hits = input.corpusIndex.searchWithFallback(expanded + tail, null, MAX_HITS, 3);
      }
      const sem = input.semanticHits;
      if (sem && sem.length > 0) {
        // Hybrid retrieval: BM25 (exact terms) + multilingual embedding hits, fused with RRF.
        const byId = new Map<string, ScoredDoc>();
        for (const h of [...hits, ...sem]) byId.set(String(h.doc.id), h);
        const fused = rrfFuse([hits.map((h) => String(h.doc.id)), sem.map((h) => String(h.doc.id))], 60, MAX_HITS);
        corpusHits.push(...fused.map((f) => ({ score: f.score, doc: byId.get(f.id)!.doc })));
      } else {
        corpusHits.push(...hits);
      }
      corpusSearched = true;
    } else {
      notices.push("站点语料未加载。");
    }
  }
  if (!hasMemory) {
    notices.push(
      corpusSearched
        ? "用户记忆为空，本次仅检索站点语料（" + input.corpusIndex!.docs.length + " 篇 bioTriage 论文）。"
        : "用户记忆为空，请先在「用户记忆」页导入 .txt / .md / .json 资料。"
    );
  }

  const chosen = mergeHits(memHits, corpusHits, MAX_CITATIONS);
  const answer = buildExtractiveAnswer(query, chosen, { maxCitations: MAX_CITATIONS, snippetChars: SNIPPET_CHARS });
  const citations = answer.citations.map((c, i) => enrich(c, chosen[i]));
  let text = citations.length === 0 ? NO_RESULT_TEXT : answer.text;
  if (citations.length) {
    // Paper-specific question (from the star map card): answer with that paper, no generic “found N items” line.
    const paper = /《([^》]{4,})》/.exec(query);
    if (paper) {
      const want = paper[1].trim();
      const hit = chosen.find((h) => String(h.doc.title ?? "").trim() === want) ?? chosen[0];
      const body = String(hit.doc.abstract ?? hit.doc.summary ?? "").trim();
      if (body) text = "《" + String(hit.doc.title ?? want) + "》\n\n" + body;
    } else {
      text = text.replace(/^在你的资料中找到 (\d+) 条相关内容：/, "找到 $1 条相关内容：");
    }
  }
  return {
    text,
    citations,
    confident: citations.length > 0 ? answer.confident : false,
    notice: notices.length ? notices.join(" ") : null,
  };
}
