// Pure import logic (no React Native / Expo imports) so it can run under node --test.
import type { MemoryDoc } from "../core/memory.ts";

const ALLOWED_EXT = [".txt", ".md", ".json"];
let idSeq = 0;

export interface ImportParseResult {
  docs: MemoryDoc[];
  skipped: number;
  error: string | null;
}

export interface ParseOptions {
  now?: number;
}

function extOf(fileName: string): string {
  const i = fileName.lastIndexOf(".");
  return i >= 0 ? fileName.slice(i).toLowerCase() : "";
}

function nextId(now: number): string {
  idSeq += 1;
  return "mem-" + now.toString(36) + "-" + idSeq.toString(36);
}

function fromJsonEntry(entry: unknown): { title: string; content: string } | null {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  const rec = entry as Record<string, unknown>;
  const title = typeof rec.title === "string" ? rec.title.trim() : "";
  const content = typeof rec.content === "string" ? rec.content : "";
  if (!title || !content.trim()) return null;
  return { title, content };
}

export function parseImportFile(fileName: string, rawText: string, opts: ParseOptions = {}): ImportParseResult {
  const now = opts.now ?? Date.now();
  const name = String(fileName ?? "").trim();
  const text = String(rawText ?? "");
  const ext = extOf(name);
  if (!ALLOWED_EXT.includes(ext)) {
    return { docs: [], skipped: 0, error: "仅支持 .txt / .md / .json 文件" };
  }
  if (!text.trim()) {
    return { docs: [], skipped: 0, error: "文件内容为空" };
  }
  if (ext === ".txt" || ext === ".md") {
    return {
      docs: [{ id: nextId(now), title: name, content: text, source: name, importedAt: now }],
      skipped: 0,
      error: null,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return { docs: [], skipped: 0, error: "JSON 解析失败" };
  }
  const entries: unknown[] = Array.isArray(parsed) ? parsed : parsed && typeof parsed === "object" ? [parsed] : [];
  if (entries.length === 0) {
    return { docs: [], skipped: 0, error: "JSON 需为 {title, content} 或它们的数组" };
  }
  const docs: MemoryDoc[] = [];
  let skipped = 0;
  for (const entry of entries) {
    const item = fromJsonEntry(entry);
    if (!item) {
      skipped += 1;
      continue;
    }
    docs.push({ id: nextId(now), title: item.title, content: item.content, source: name, importedAt: now });
  }
  if (docs.length === 0) {
    return { docs: [], skipped, error: "JSON 中没有可导入的 {title, content} 条目（title 与 content 均须为非空字符串）" };
  }
  return { docs, skipped, error: null };
}

export function formatImportedAt(ts?: number): string {
  if (!ts) return "";
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
}
