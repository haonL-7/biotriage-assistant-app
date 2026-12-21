// On-device Chinese→English query translation (opus-mt-zh-en, int8 ONNX encoder+decoder) — native only.
import { Asset } from "expo-asset";
import { Directory, File, Paths } from "expo-file-system";
import { createMarianTokenizer, type MarianTokenizer } from "./marianTokenizer.ts";
import { mirrorUrls } from "./update.ts";

declare const require: (id: string) => number;

export const MT_ENC_FILE = "mt-zh-en-encoder-int8.onnx";
export const MT_DEC_FILE = "mt-zh-en-decoder-int8.onnx";
const REL = "https://github.com/haonL-7/biotriage-assistant-app/releases/download/mt-zh-en-v1/";
export const MT_ENC_URL = REL + MT_ENC_FILE;
export const MT_DEC_URL = REL + MT_DEC_FILE;
export const MT_MB = 112.7;
const MT_PAD_ID = 65000;
const MT_EOS_ID = 0;
const MAX_NEW = 48;

let ortMod: any = null; let encSession: any = null; let decSession: any = null; let mtTok: MarianTokenizer | null = null;
let loading: Promise<boolean> | null = null;
const CJK_RE = /[\u4e00-\u9fff]/;

const modelsDir = (): Directory => new Directory(Paths.document, "models");
const encFile = (): File => new File(modelsDir(), MT_ENC_FILE);
const decFile = (): File => new File(modelsDir(), MT_DEC_FILE);

export function mtModelInstalled(): boolean {
  try { return encFile().exists && decFile().exists && Number(encFile().size ?? 0) > 40e6 && Number(decFile().size ?? 0) > 40e6; } catch { return false; }
}

async function downloadTo(dest: File, url: string): Promise<void> {
  let lastErr: unknown = null;
  for (const u of [url, ...mirrorUrls(url)]) {
    try { const f = await File.downloadFileAsync(u, dest, { idempotent: true }); if (f.exists && Number(f.size ?? 0) > 10e6) return; lastErr = new Error("下载文件不完整"); }
    catch (e) { lastErr = e; }
  }
  throw lastErr ?? new Error("下载失败");
}

export async function downloadMtModel(): Promise<void> {
  const dir = modelsDir(); if (!dir.exists) dir.create({ intermediates: true });
  await downloadTo(encFile(), MT_ENC_URL);
  await downloadTo(decFile(), MT_DEC_URL);
  if (!mtModelInstalled()) throw new Error("模型文件不完整");
}

async function assetFile(mod: number): Promise<File> { const a = Asset.fromModule(mod); await a.downloadAsync(); return new File(a.localUri ?? a.uri); }

async function ensureMt(): Promise<boolean> {
  if (encSession && decSession && mtTok) return true;
  if (loading) return loading;
  loading = (async () => {
    try {
      if (!mtModelInstalled()) return false;
      ortMod = await import("onnxruntime-react-native");
      const opts = { executionProviders: ["cpu"], graphOptimizationLevel: "all" };
      const open = async (f: File) => { const uri = f.uri; try { return await ortMod.InferenceSession.create(uri, opts); } catch { return await ortMod.InferenceSession.create(uri.replace(/^file:\/\//, ""), opts); } };
      encSession = await open(encFile());
      decSession = await open(decFile());
      const vtxt = await (await assetFile(require("../../assets/mt/vocab.txt"))).text();
      const sbuf = await (await assetFile(require("../../assets/mt/scores.f32"))).bytes();
      mtTok = createMarianTokenizer(vtxt, new Float32Array(sbuf.buffer, sbuf.byteOffset, Math.floor(sbuf.byteLength / 4)));
      return true;
    } catch (e) { console.warn("mt load failed", e); encSession = null; decSession = null; mtTok = null; return false; }
    finally { loading = null; }
  })();
  return loading;
}

/** Translate a Chinese query to English; null when the query is not Chinese, the model is missing, or translation fails. */
export async function translateZhToEn(text: string): Promise<string | null> {
  const q = String(text ?? "").trim();
  if (!q || !CJK_RE.test(q)) return null;
  if (!(await ensureMt())) return null;
  try {
    const ids = mtTok!.encode(q.slice(0, 200));
    const L = ids.length;
    const inIds = new BigInt64Array(L), mask = new BigInt64Array(L);
    for (let i = 0; i < L; i++) { inIds[i] = BigInt(ids[i]); mask[i] = 1n; }
    const enc = await encSession.run({ input_ids: new ortMod.Tensor("int64", inIds, [1, L]), attention_mask: new ortMod.Tensor("int64", mask, [1, L]) });
    const hs = enc.last_hidden_state ?? enc[Object.keys(enc)[0]];
    const out: number[] = [MT_PAD_ID];
    for (let step = 0; step < MAX_NEW; step++) {
      const t = out.length;
      const di = new BigInt64Array(t); for (let i = 0; i < t; i++) di[i] = BigInt(out[i]);
      const dec = await decSession.run({
        input_ids: new ortMod.Tensor("int64", di, [1, t]),
        encoder_hidden_states: new ortMod.Tensor("float32", hs.data, [1, L, 512]),
        encoder_attention_mask: new ortMod.Tensor("int64", mask, [1, L]),
      });
      const lg = dec.logits ?? dec[Object.keys(dec)[0]];
      const data = lg.data as Float32Array; const dims = lg.dims as number[]; const V = dims[dims.length - 1];
      const off = (t - 1) * V; let best = 0, bestV = -Infinity;
      for (let v = 0; v < V; v++) { const x = data[off + v]; if (x > bestV) { bestV = x; best = v; } }
      if (best === MT_EOS_ID || best === MT_PAD_ID) break;
      out.push(best);
    }
    const en = mtTok!.decode(out.slice(1)).trim();
    return en || null;
  } catch (e) { console.warn("mt translate failed", e); return null; }
}
