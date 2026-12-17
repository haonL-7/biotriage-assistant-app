// Native on-device LLM via llama.rn (open-source: github.com/mybigday/llama.rn, MIT).
// Web build resolves ./provider.web.ts instead of this file (Metro platform extension).
import { initLlama, type LlamaContext } from "llama.rn";
import type { LlmMessage } from "./prompt.ts";
import type { LocalLlmProvider } from "./types.ts";

let ctx: LlamaContext | null = null;
let currentPath: string | null = null;

const STOP = ["<|im_end|>", "<|im_start|>", "</s>", "<|endoftext|>"];

export const llmProvider: LocalLlmProvider = {
  kind: "native",
  isSupported: () => true,
  isLoaded: () => ctx !== null,

  async load(modelPath: string) {
    if (ctx && currentPath === modelPath) return;
    if (ctx) await this.unload();
    ctx = await initLlama({
      model: modelPath,
      n_ctx: 2048,
      n_gpu_layers: 99,
      use_mlock: false,
      use_mmap: true,
    });
    currentPath = modelPath;
  },

  async unload() {
    const c = ctx;
    ctx = null;
    currentPath = null;
    if (c) {
      try { await c.stopCompletion(); } catch { /* ignore */ }
      try { await c.release(); } catch { /* ignore */ }
    }
  },

  async generate(messages: LlmMessage[], onToken?: (token: string) => void): Promise<string> {
    if (!ctx) throw new Error("模型尚未加载");
    const res = await ctx.completion(
      { messages, n_predict: 256, temperature: 0.3, top_p: 0.9, stop: STOP },
      (data) => { if (data && data.token && onToken) onToken(data.token); }
    );
    return String(res.text ?? "").trim();
  },

  async stop() {
    if (ctx) {
      try { await ctx.stopCompletion(); } catch { /* ignore */ }
    }
  },
};
