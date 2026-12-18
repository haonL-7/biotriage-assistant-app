// Web preview: no ONNX Runtime native module — the cell-state tab shows the UI but cannot run the model.
import type { SeSession } from "./ort.ts";

export async function createSeSession(_modelUri: string): Promise<SeSession> {
  throw new Error("SE-100M 本地推理目前只支持手机端（ONNX Runtime 原生）；Web 预览不可用。");
}
