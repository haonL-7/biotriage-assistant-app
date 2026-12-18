// ONNX Runtime for the cell-state tab — native only (web preview uses ort.web.ts, which throws a friendly error).
import { SE_PAD } from "./cellState.ts";

export interface SeSession {
  run(geneIds: ArrayLike<number>, counts: ArrayLike<number>): Promise<Float32Array>;
  release(): Promise<void>;
  backend: string;
}

export async function createSeSession(modelUri: string): Promise<SeSession> {
  const ort: any = await import("onnxruntime-react-native");
  const opts = { executionProviders: ["cpu"], graphOptimizationLevel: "all" };
  let session: any;
  try { session = await ort.InferenceSession.create(modelUri, opts); }
  catch (e) { session = await ort.InferenceSession.create(modelUri.replace(/^file:\/\//, ""), opts); }
  return {
    backend: "onnxruntime-react-native",
    async run(geneIds, counts) {
      const ids = geneIds instanceof BigInt64Array ? geneIds : BigInt64Array.from(Array.from(geneIds as ArrayLike<number>, (x) => BigInt(Math.round(x))));
      const c = counts instanceof Float32Array ? counts : Float32Array.from(counts as ArrayLike<number>);
      const feed = { gene_ids: new ort.Tensor("int64", ids, [1, SE_PAD]), counts: new ort.Tensor("float32", c, [1, SE_PAD]) };
      const out = await session.run(feed);
      const y = out.x_state ?? out[Object.keys(out)[0]];
      return Float32Array.from(y.data as ArrayLike<number>);
    },
    async release() { try { await session.release(); } catch {} },
  };
}
