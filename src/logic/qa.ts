// Pure Q&A orchestration: memory docs + bundled corpus index → extractive answer with citations.
import { buildExtractiveAnswer, type Citation } from "../core/answer.ts";
import { MemoryIndex, type MemoryDoc } from "../core/memory.ts";
import type { RagIndex } from "../core/retrieval.ts";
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

export interface QAInput {
  query: string;
  scope: QAScope;
  memoryDocs: MemoryDoc[];
  corpusIndex: RagIndex | null;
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

function mergeNormalized(memHits: ScoredDoc[], corpusHits: ScoredDoc[]): ScoredDoc[] {
  const normalize = (arr: ScoredDoc[]): ScoredDoc[] => {
    const top = arr.length ? arr[0].score : 1;
    return arr.map((h) => ({ score: top > 0 ? h.score / top : 0, doc: h.doc }));
  };
  return [...normalize(memHits), ...normalize(corpusHits)].sort((a, b) => b.score - a.score);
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
    memHits.push(...new MemoryIndex(input.memoryDocs).search(query, scope === "all" ? 4 : MAX_HITS));
  }
  if (scope === "corpus" || scope === "all") {
    if (input.corpusIndex) {
      corpusHits.push(...input.corpusIndex.searchWithFallback(query, null, MAX_HITS, 3));
      corpusSearched = true;
    } else {
      notices.push("站点语料未加载。");
    }
  }
  if (!hasMemory) {
    notices.push(
      corpusSearched
        ? "我的记忆为空，本次仅检索站点语料（" + input.corpusIndex!.docs.length + " 篇 bioTriage 论文）。"
        : "我的记忆为空，请先在「导入」中导入 .txt / .md / .json 资料。"
    );
  }

  const ordered = scope === "all" && memHits.length && corpusHits.length
    ? mergeNormalized(memHits, corpusHits)
    : [...memHits, ...corpusHits];

  const seen = new Set<string>();
  const merged: ScoredDoc[] = [];
  for (const h of ordered) {
    const key = (isMemoryDoc(h.doc) ? "m:" : "c:") + String(h.doc.id);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(h);
    if (merged.length >= MAX_HITS) break;
  }

  const chosen = merged.slice(0, MAX_CITATIONS);
  const answer = buildExtractiveAnswer(query, chosen, { maxCitations: MAX_CITATIONS, snippetChars: SNIPPET_CHARS });
  const citations = answer.citations.map((c, i) => enrich(c, chosen[i]));
  return {
    text: citations.length === 0 ? NO_RESULT_TEXT : answer.text,
    citations,
    confident: citations.length > 0 ? answer.confident : false,
    notice: notices.length ? notices.join(" ") : null,
  };
}
