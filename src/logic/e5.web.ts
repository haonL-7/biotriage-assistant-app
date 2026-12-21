// Web preview: no ONNX Runtime for the e5 query encoder — semantic search is native-only; BM25 (+ dictionary) is used.
import type { ScoredDoc } from "../core/types.ts";

export const E5_MODEL_FILE = "e5-small-int8.onnx";
export const E5_MODEL_URL = "";
export const E5_MODEL_MB = 112.8;

export function e5ModelInstalled(): boolean { return false; }
export async function downloadE5Model(): Promise<void> { throw new Error("Web 预览不支持下载语义检索模型"); }
export async function semanticHitsFor(_query: string): Promise<ScoredDoc[] | null> { return null; }
