// Pure logic for the SE-100M (Arc STATE) cell-state embedding: tensor packing, cosine self-check, PCA for the 2D plot.
export const SE_PAD = 2048;
export const SE_CLS_LOCAL = 3; // cfg.dataset.cls_token_idx — local index into the filtered gene list (CLS slot, counts = w[3])
export const SE_COUNTS_SCALE = 100;
export const SE_EMBED_DIM = 1024;
export const SE_OUT_DIM = 1034;
export const SE_MODEL_FILE = "se100m_selective_int8.onnx";
export const SE_MODEL_MB = 460.5;
export const SE_MODEL_URL = "https://github.com/haonL-7/biotriage-assistant-app/releases/download/se100m-v1/se100m_selective_int8.onnx";

export interface SeDemoCell { id: string; drug: string; cellLine: string; geneIds: number[]; counts: number[]; expected?: number[] }
export interface SeDemo { padLength: number; embeddingDim: number; outputDim: number; cells: SeDemoCell[] }
export interface SeRawCell { genes: string[]; counts: number[] }
export interface SeInputs { geneIds: BigInt64Array; counts: Float32Array }

export function cosSimilarity(a: ArrayLike<number>, b: ArrayLike<number>, dim = SE_EMBED_DIM): number {
  let dot = 0, na = 0, nb = 0;
  const n = Math.min(dim, a.length, b.length);
  for (let i = 0; i < n; i++) { const x = a[i], y = b[i]; dot += x * y; na += x * x; nb += y * y; }
  return dot / (Math.sqrt(na) * Math.sqrt(nb) + 1e-12);
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => { t = (t + 0x6D2B79F5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Mirrors the state collator (loader.py sample_cell_sentences):
 * valid genes keep the file's own order (local index); lc = log1p(max(count,0)); w = 100 * lc / sum(lc);
 * slot 0 = CLS local index 3 with its weight; slots 1.. = top (pad-1) genes by lc; empty slots = zero-count genes (random).
 */
export function preprocessSeCells(cells: SeRawCell[], geneRow: Record<string, number>, opts: { pad?: number; seed?: number } = {}): SeInputs[] {
  const pad = opts.pad ?? SE_PAD;
  const rnd = mulberry32(opts.seed ?? 1);
  return cells.map((cell) => {
    const localGenes: number[] = [];
    const lc: number[] = [];
    for (let i = 0; i < cell.genes.length; i++) {
      const row = geneRow[cell.genes[i]];
      if (row === undefined) continue;
      localGenes.push(row);
      lc.push(Math.log1p(Math.max(0, Number(cell.counts[i] ?? 0))));
    }
    const nValid = lc.length;
    let sum = 0; for (const x of lc) sum += x;
    const w = sum > 0 ? lc.map((x) => (x / sum) * SE_COUNTS_SCALE) : lc.slice();
    const order: number[] = []; for (let i = 0; i < nValid; i++) if (lc[i] > 0) order.push(i);
    order.sort((a, b) => (lc[b] - lc[a]) || (a - b));
    const k = Math.min(order.length, pad - 1);
    const geneIds = new BigInt64Array(pad);
    const counts = new Float32Array(pad);
    const zeros: number[] = []; for (let i = 0; i < nValid; i++) if (lc[i] <= 0) zeros.push(i);
    const cls = nValid > SE_CLS_LOCAL ? SE_CLS_LOCAL : 0;
    if (nValid > 0) { geneIds[0] = BigInt(localGenes[cls]); counts[0] = w[cls]; }
    for (let j = 0; j < k; j++) { const li = order[j]; geneIds[1 + j] = BigInt(localGenes[li]); counts[1 + j] = w[li]; }
    for (let j = 0; j < pad - 1 - k && zeros.length > 0; j++) {
      const li = zeros[Math.floor(rnd() * zeros.length)];
      geneIds[1 + k + j] = BigInt(localGenes[li]);
      counts[1 + k + j] = w[li];
    }
    return { geneIds, counts };
  });
}

/** 2D PCA via power iteration + deflation; coordinates scaled to [-1, 1]. */
export function pca2d(vectors: ArrayLike<number>[], dim = SE_EMBED_DIM, iters = 24): { x: number; y: number }[] {
  const n = vectors.length;
  if (n === 0) return [];
  const mean = new Float64Array(dim);
  for (const v of vectors) for (let i = 0; i < dim; i++) mean[i] += (v[i] ?? 0) / n;
  const X = vectors.map((v) => { const r = new Float64Array(dim); for (let i = 0; i < dim; i++) r[i] = (v[i] ?? 0) - mean[i]; return r; });
  const comp = (orth: Float64Array[]): Float64Array => {
    let v = new Float64Array(dim);
    for (let i = 0; i < dim; i++) v[i] = Math.sin(i * 12.9898 + 1) + 1e-3 * (i % 7);
    for (let it = 0; it < iters; it++) {
      const u = new Float64Array(n);
      for (let j = 0; j < n; j++) { let s = 0; const r = X[j]; for (let i = 0; i < dim; i++) s += r[i] * v[i]; u[j] = s; }
      const w = new Float64Array(dim);
      for (let j = 0; j < n; j++) { const r = X[j], uj = u[j]; for (let i = 0; i < dim; i++) w[i] += r[i] * uj; }
      for (const o of orth) { let d = 0; for (let i = 0; i < dim; i++) d += w[i] * o[i]; for (let i = 0; i < dim; i++) w[i] -= d * o[i]; }
      let norm = 0; for (let i = 0; i < dim; i++) norm += w[i] * w[i]; norm = Math.sqrt(norm) || 1;
      for (let i = 0; i < dim; i++) v[i] = w[i] / norm;
    }
    return v;
  };
  const v1 = comp([]); const v2 = comp([v1]);
  const pts = X.map((r) => { let a = 0, b = 0; for (let i = 0; i < dim; i++) { a += r[i] * v1[i]; b += r[i] * v2[i]; } return { x: a, y: b }; });
  let max = 1e-9; for (const p of pts) max = Math.max(max, Math.abs(p.x), Math.abs(p.y));
  return pts.map((p) => ({ x: p.x / max, y: p.y / max }));
}

export function formatMB(bytes: number): string {
  return Math.max(0, (Number(bytes) || 0) / 1048576).toFixed(1) + " MB";
}
