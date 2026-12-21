// Web preview: no on-device translation model — Chinese queries use the dictionary expansion + BM25 as before.
export const MT_ENC_FILE = "mt-zh-en-encoder-int8.onnx";
export const MT_DEC_FILE = "mt-zh-en-decoder-int8.onnx";
export const MT_ENC_URL = "";
export const MT_DEC_URL = "";
export const MT_MB = 112.7;
export function mtModelInstalled(): boolean { return false; }
export async function downloadMtModel(): Promise<void> { throw new Error("Web 预览不支持下载翻译模型"); }
export async function translateZhToEn(_text: string): Promise<string | null> { return null; }
