// Pure LLM prompt builder for on-device generation (no RN / Expo imports).
import { isChinese } from "../core/answer.ts";
import type { LocalCitation } from "../logic/qa.ts";

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface PromptOptions {
  maxDocs?: number;
  maxCharsPerDoc?: number;
  /** Recent turns for multi-turn follow-ups (oldest first). */
  history?: { query: string; answer: string }[];
}

export function isGgufFile(name: string): boolean {
  return /\.gguf$/i.test(String(name ?? "").trim());
}

export function buildLlmMessages(query: string, citations: LocalCitation[], opts: PromptOptions = {}): LlmMessage[] {
  const maxDocs = opts.maxDocs ?? 4;
  const maxCharsPerDoc = opts.maxCharsPerDoc ?? 900;
  const zh = isChinese(query);
  const docs = citations
    .slice(0, maxDocs)
    .map((c, i) => {
      const body = String(c.fullText || c.snippet || "").replace(/\s+/g, " ").trim().slice(0, maxCharsPerDoc);
      return "[" + (i + 1) + "] " + c.title + "\n" + body;
    })
    .join("\n\n");
  const system = zh
    ? "你是星辇（BioTriage Local）的文献记忆助手。只能依据给定资料回答，不要编造；回答用中文，并用 [1][2] 标注来源编号；资料不足时明确说资料不足。"
    : "You are XingNian (BioTriage Local)'s literature memory assistant. Answer ONLY from the given sources and cite them as [1][2]; say so when the sources are insufficient. Answer in English.";
  const user = zh
    ? "问题：" + query + "\n\n资料：\n" + (docs || "（无）")
    : "Question: " + query + "\n\nSources:\n" + (docs || "(none)");
  const out: LlmMessage[] = [{ role: "system", content: system }];
  for (const h of (opts.history ?? []).slice(-3)) {
    const q = String(h.query ?? "").trim();
    const a = String(h.answer ?? "").trim().slice(0, 400);
    if (!q || !a) continue;
    out.push({ role: "user", content: q });
    out.push({ role: "assistant", content: a });
  }
  out.push({ role: "user", content: user });
  return out;
}
