// Web fallback: on-device llama.rn is not available in the browser build.
import type { LlmMessage } from "./prompt.ts";
import type { LocalLlmProvider } from "./types.ts";

export const llmProvider: LocalLlmProvider = {
  kind: "web",
  isSupported: () => false,
  isLoaded: () => false,
  async load(_modelPath: string) { throw new Error("端侧 LLM 仅在 iOS / Android 构建中可用"); },
  async unload() {},
  async generate(_messages: LlmMessage[]) { throw new Error("端侧 LLM 仅在 iOS / Android 构建中可用"); },
  async stop() {},
};
