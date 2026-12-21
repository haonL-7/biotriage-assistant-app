// Dense semantic retrieval over the corpus with multilingual-e5-small embeddings (384-d).
// The document vectors are int8-quantized offline (docs_q8.bin: [n, dim] uint32 header + n float32 scales + n*dim int8 codes).
export const E5_DIM = 384;

export interface SemanticIndex { n: number; dim: number; scale: Float32Array; codes: Int8Array }

export function decodeSemanticIndex(buf: ArrayBuffer): SemanticIndex {
  const view = new DataView(buf);
  const n = view.getUint32(0, true);
  const dim = view.getUint32(4, true);
  if (dim !== E5_DIM) throw new Error("unexpected e5 dim " + dim);
  const scale = new Float32Array(buf.slice(8, 8 + n * 4));
  const codes = new Int8Array(buf.slice(8 + n * 4, 8 + n * 4 + n * dim));
  return { n, dim, scale, codes };
}

/** Cosine top-K against int8 doc vectors (query is expected to be L2-normalised). */
export function semanticTopK(idx: SemanticIndex, query: ArrayLike<number>, topK = 24): { index: number; score: number }[] {
  const { n, dim, scale, codes } = idx;
  const out: { index: number; score: number }[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const off = i * dim; let dot = 0;
    for (let d = 0; d < dim; d++) dot += codes[off + d] * query[d];
    out[i] = { index: i, score: dot * scale[i] };
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, topK);
}

/** Reciprocal-rank fusion (RRF) over ranked id lists: score = Σ 1/(k + rank), rank starting at 1. */
export function rrfFuse(lists: string[][], k = 60, topN = 6): { id: string; score: number }[] {
  const score = new Map<string, number>();
  for (const ids of lists) {
    const seen = new Set<string>();
    let rank = 0;
    for (const id of ids) {
      if (seen.has(id)) continue; seen.add(id); rank += 1;
      score.set(id, (score.get(id) ?? 0) + 1 / (k + rank));
    }
  }
  return Array.from(score, ([id, s]) => ({ id, score: s })).sort((a, b) => b.score - a.score).slice(0, topN);
}
