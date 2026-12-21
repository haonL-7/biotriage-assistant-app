// multilingual-e5-small semantic search over the corpus — native only (ONNX Runtime + expo-asset + expo-file-system).
import { Asset } from "expo-asset";
import { Directory, File, Paths } from "expo-file-system";
import { getCorpusDocs } from "../data/corpus.ts";
import { decodeSemanticIndex, semanticTopK, type SemanticIndex } from "./semantic.ts";
import { createXlmrTokenizer, type XlmrTokenizer } from "./xlmrTokenizer.ts";
import { mirrorUrls } from "./update.ts";
import type { ScoredDoc } from "../core/types.ts";

declare const require: (id: string) => number;

export const E5_MODEL_FILE = "e5-small-int8.onnx";
export const E5_MODEL_URL = "https://github.com/haonL-7/biotriage-assistant-app/releases/download/e5-small-v1/e5-small-int8.onnx";
export const E5_MODEL_MB = 112.8;

let ortMod: any = null;
let session: any = null;
let tokenizer: XlmrTokenizer | null = null;
let semIndex: SemanticIndex | null = null;
let loading: Promise<boolean> | null = null;
const CJK_RE = /[\u4e00-\u9fff]/;

function modelFile(): File { return new File(new Directory(Paths.document, "models"), E5_MODEL_FILE); }

export function e5ModelInstalled(): boolean { try { return modelFile().exists; } catch { return false; } }

export async function downloadE5Model(): Promise<void> {
  const dir = new Directory(Paths.document, "models");
  if (!dir.exists) dir.create({ intermediates: true });
  const dest = modelFile();
  let lastErr: unknown = null;
  for (const u of [E5_MODEL_URL, ...mirrorUrls(E5_MODEL_URL)]) {
    try {
      const f = await File.downloadFileAsync(u, dest, { idempotent: true });
      if (f.exists && Number(f.size ?? 0) > 100 * 1024 * 1024) return;
      lastErr = new Error("下载文件不完整");
    } catch (e) { lastErr = e; }
  }
  throw lastErr ?? new Error("下载失败");
}

async function assetFile(mod: number): Promise<File> {
  const a = Asset.fromModule(mod);
  await a.downloadAsync();
  return new File(a.localUri ?? a.uri);
}

async function ensureLoaded(): Promise<boolean> {
  if (session && tokenizer && semIndex) return true;
  if (loading) return loading;
  loading = (async () => {
    try {
      if (!e5ModelInstalled()) return false;
      ortMod = await import("onnxruntime-react-native");
      const opts = { executionProviders: ["cpu"], graphOptimizationLevel: "all" };
      const uri = modelFile().uri;
      try { session = await ortMod.InferenceSession.create(uri, opts); }
      catch { session = await ortMod.InferenceSession.create(uri.replace(/^file:\/\//, ""), opts); }
      const vtxt = await (await assetFile(require("../../assets/e5/vocab.txt"))).text();
      const sbuf = await (await assetFile(require("../../assets/e5/scores.f32"))).bytes();
      const dbuf = await (await assetFile(require("../../assets/e5/docs_q8.bin"))).bytes();
      tokenizer = createXlmrTokenizer(vtxt, new Float32Array(sbuf.buffer, sbuf.byteOffset, Math.floor(sbuf.byteLength / 4)));
      semIndex = decodeSemanticIndex(dbuf.buffer.slice(dbuf.byteOffset, dbuf.byteOffset + dbuf.byteLength));
      return true;
    } catch (e) {
      console.warn("e5 load failed", e);
      session = null; tokenizer = null; semIndex = null;
      return false;
    } finally { loading = null; }
  })();
  return loading;
}

async function embedQuery(text: string): Promise<Float32Array> {
  const ids = tokenizer!.encode("query: " + text, 128);
  const L = ids.length;
  const ids64 = new BigInt64Array(L), mask = new BigInt64Array(L), types = new BigInt64Array(L);
  for (let i = 0; i < L; i++) { ids64[i] = BigInt(ids[i]); mask[i] = 1n; }
  const out = await session.run({
    input_ids: new ortMod.Tensor("int64", ids64, [1, L]),
    attention_mask: new ortMod.Tensor("int64", mask, [1, L]),
    token_type_ids: new ortMod.Tensor("int64", types, [1, L]),
  });
  const t = out.last_hidden_state ?? out[Object.keys(out)[0]];
  const data = t.data as Float32Array;
  const dim = 384; const pooled = new Float32Array(dim);
  for (let i = 0; i < L; i++) { const off = i * dim; for (let d = 0; d < dim; d++) pooled[d] += data[off + d]; }
  let norm = 0; for (let d = 0; d < dim; d++) norm += pooled[d] * pooled[d]; norm = Math.sqrt(norm) || 1;
  for (let d = 0; d < dim; d++) pooled[d] /= norm;
  return pooled;
}

/** Top semantic hits for a query (null when the model is not installed / docs mismatch → callers fall back to BM25). */
export async function semanticHitsFor(query: string): Promise<ScoredDoc[] | null> {
  if (!(await ensureLoaded())) return null;
  const docs = getCorpusDocs();
  if (!semIndex || docs.length !== semIndex.n) return null;
  const qv = await embedQuery(query);
  // e5 puts same-language docs unusually close: for a CJK query, skip CJK-titled docs (91 of 30,501).
  const skipCjk = CJK_RE.test(query);
  const top = semanticTopK(semIndex, qv, 96);
  const out: ScoredDoc[] = [];
  for (const t of top) {
    const d = docs[t.index]; if (!d) continue;
    if (skipCjk && CJK_RE.test(String(d.title ?? ""))) continue;
    out.push({ score: t.score, doc: d });
    if (out.length >= 24) break;
  }
  return out.length ? out : null;
}
