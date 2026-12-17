// Incremental, yield-friendly BM25 index for the 30k-doc corpus.
// Scoring is identical to core/src/retrieval.ts RagIndex (which stays vendored verbatim); this copy only adds
// add()/finish() so the app can build the index in small time slices instead of blocking the JS thread for ~10 s.
import { POOL_WEIGHT, enTokens, expand, type Tokenizer } from "../core/retrieval.ts";
import type { CorpusDoc, ScoredDoc } from "../core/types.ts";

function countTerms(tokens: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of tokens) m.set(t, (m.get(t) ?? 0) + 1);
  return m;
}

export class IncrementalRagIndex {
  readonly docs: CorpusDoc[] = [];
  readonly byId = new Map<string, CorpusDoc>();
  private readonly postings = new Map<string, Map<string, number>>();
  private readonly df = new Map<string, number>();
  private readonly tokenize: Tokenizer;
  private expected: number;

  constructor(expected: number, opts: { tokenize?: Tokenizer } = {}) {
    this.expected = Math.max(1, expected);
    this.tokenize = opts.tokenize ?? enTokens;
  }

  get progress(): number { return Math.min(1, this.docs.length / this.expected); }
  get done(): boolean { return this.docs.length >= this.expected; }

  /** Same per-document work as RagIndex's constructor body. */
  add(doc: CorpusDoc | null | undefined): void {
    if (!doc || !doc.title) { this.expected = Math.max(1, this.expected); return; }
    this.docs.push(doc);
    this.byId.set(doc.id, doc);
    const tagsText = Array.isArray(doc.tags) ? doc.tags.join(" ") : "";
    const fields: [number, Map<string, number>][] = [
      [3.0, countTerms(this.tokenize(doc.title))],
      [2.0, countTerms(this.tokenize(tagsText))],
      [1.0, countTerms(this.tokenize(doc.abstract))],
    ];
    for (const [fieldWeight, counts] of fields) {
      for (const [term, count] of counts) {
        const w = (term.includes(" ") ? 1.5 : 1.0) * fieldWeight * (1 + Math.log(1 + count));
        let p = this.postings.get(term);
        if (!p) { p = new Map(); this.postings.set(term, p); }
        p.set(doc.id, (p.get(doc.id) ?? 0) + w);
      }
    }
    for (const [, counts] of fields) {
      for (const term of counts.keys()) this.df.set(term, (this.df.get(term) ?? 0) + 1);
    }
  }

  search(query: string, domains?: string[] | null, topK = 3): ScoredDoc[] {
    const n = Math.max(1, this.docs.length);
    const scored = new Map<string, number>();
    for (const [term, qweight] of expand(query, 2.0, 1.2, this.tokenize)) {
      const postings = this.postings.get(term);
      if (!postings) continue;
      const idf = Math.log(1 + n / (this.df.get(term) ?? 1));
      for (const [did, weight] of postings) {
        scored.set(did, (scored.get(did) ?? 0) + qweight * weight * idf);
      }
    }
    const allow = domains && domains.length ? new Set(domains) : null;
    const ranked: ScoredDoc[] = [];
    for (const [did, score] of scored) {
      const doc = this.byId.get(did)!;
      if (allow && !allow.has(String(doc.domain))) continue;
      const pool = doc.pool === undefined ? "warm" : String(doc.pool);
      ranked.push({ score: score * (POOL_WEIGHT[pool] ?? 1.0), doc });
    }
    ranked.sort((a, b) => b.score - a.score);
    return ranked.slice(0, topK);
  }

  searchWithFallback(query: string, domains?: string[] | null, topK = 6, minHits = 3): ScoredDoc[] {
    const hits = this.search(query, domains, topK);
    const live = hits.filter((h) => h.doc.pool === "hot" || h.doc.pool === "warm");
    if (live.length >= minHits) return live;
    return hits.length ? hits : live;
  }
}
