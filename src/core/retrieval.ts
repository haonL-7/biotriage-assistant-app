// Vendored verbatim from core/src/retrieval.ts — core/src is the source of truth.
// Port of ref/rag/index.py — keep behaviour identical to the Python implementation.
import { LEXICON, ZH_QUERY_FILLER } from "./lexicon.ts";
import type { CorpusDoc, ScoredDoc } from "./types.ts";

const STOP = new Set(
  ("the a an of and or to in for with on by from at as is are was were be been this that these those " +
    "we our their its it not no but also using used use study studies results conclusion background " +
    "methods objective new based via towards toward can could may might here data").split(" ")
);

export const POOL_WEIGHT: Record<string, number> = { hot: 1.2, warm: 1.0, archive: 0.75 };

export function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && (word.endsWith("ies") || word.endsWith("ses"))) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

export function enTokens(text: unknown): string[] {
  const raw = String(text ?? "").toLowerCase().match(/[a-z][a-z0-9-]{2,}/g) ?? [];
  const words = raw.filter((w) => !STOP.has(w)).map(stem);
  const out = words.slice();
  for (let i = 0; i < words.length - 1; i++) out.push(words[i] + " " + words[i + 1]);
  return out;
}

function countTerms(tokens: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of tokens) m.set(t, (m.get(t) ?? 0) + 1);
  return m;
}

export type Tokenizer = (text: unknown) => string[];

export function expand(query: string, primary = 2.0, secondary = 1.2, tokenize: Tokenizer = enTokens): [string, number][] {
  let low = String(query ?? "").toLowerCase();
  for (const filler of ZH_QUERY_FILLER) low = low.split(filler).join(" ");
  const weights = new Map<string, number>();
  for (const [cn, ens] of Object.entries(LEXICON)) {
    if (!low.includes(cn)) continue;
    ens.forEach((english, i) => {
      const w = i === 0 ? primary : secondary;
      weights.set(english, Math.max(weights.get(english) ?? 0.0, w));
    });
  }
  for (const token of tokenize(query)) {
    weights.set(token, Math.max(weights.get(token) ?? 0.0, 1.0));
  }
  const out: [string, number][] = [];
  for (const [term, weight] of weights) {
    const key = term.includes(" ") ? term.split(" ").map(stem).join(" ") : stem(term);
    out.push([key, weight]);
  }
  return out;
}

export class RagIndex {
  readonly docs: CorpusDoc[];
  readonly byId = new Map<string, CorpusDoc>();
  private readonly postings = new Map<string, Map<string, number>>();
  private readonly df = new Map<string, number>();
  private readonly n: number;
  private readonly tokenize: Tokenizer;

  constructor(docs: CorpusDoc[], opts: { tokenize?: Tokenizer } = {}) {
    this.docs = docs.filter((d) => d && d.title);
    this.tokenize = opts.tokenize ?? enTokens;
    for (const doc of this.docs) {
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
    this.n = Math.max(1, this.docs.length);
  }

  search(query: string, domains?: string[] | null, topK = 3): ScoredDoc[] {
    const scored = new Map<string, number>();
    for (const [term, qweight] of expand(query, 2.0, 1.2, this.tokenize)) {
      const postings = this.postings.get(term);
      if (!postings) continue;
      const idf = Math.log(1 + this.n / (this.df.get(term) ?? 1));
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
