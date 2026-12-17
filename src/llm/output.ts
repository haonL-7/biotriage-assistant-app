// Pure helpers for on-device LLM output / errors (no RN imports) — tested under node --test.

/**
 * Remove reasoning blocks (Qwen3 etc. emit `<think>…</think>` by default).
 * Also hides an unterminated `<think>` tail while tokens are still streaming.
 */
export function stripThinking(text: string): string {
  let t = String(text ?? "").replace(/<think>[\s\S]*?<\/think>/gi, "");
  const open = t.search(/<think>/i);
  if (open >= 0) t = t.slice(0, open);
  return t.replace(/^\s+/, "");
}

/** Map raw llama.rn / file errors to a short, actionable Chinese message. */
export function friendlyLlmError(e: unknown, phase: "load" | "generate"): string {
  const raw = String((e as { message?: string } | null)?.message ?? e ?? "").trim();
  const low = raw.toLowerCase();
  let hint: string;
  if (/no such file|not found|enoent|does not exist|failed to open/.test(low)) {
    hint = "找不到模型文件，可能已被系统清理，请重新选择 .gguf 模型。";
  } else if (/memory|oom|alloc|bad_alloc/.test(low)) {
    hint = "设备内存不足，建议换更小的量化模型（如 Qwen3-0.6B Q4_K_M）并关闭其他应用。";
  } else if (/gguf|magic|invalid model|failed to load model|unknown model architecture|unsupported/.test(low)) {
    hint = "模型文件无法识别：请确认是完整的 .gguf 文件，且架构受 llama.cpp 支持。";
  } else if (/context|n_ctx|too long|exceeds/.test(low)) {
    hint = "输入超过模型上下文长度，可换更具体的问题重试。";
  } else {
    hint = phase === "load" ? "模型加载失败。" : "生成失败。";
  }
  const detail = raw ? "（" + raw.slice(0, 120) + "）" : "";
  return hint + detail;
}
