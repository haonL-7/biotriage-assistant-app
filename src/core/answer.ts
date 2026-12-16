// Vendored verbatim from core/src/answer.ts — core/src is the source of truth.
// Extractive fallback answer builder: no LLM needed, always cites sources.
import type { ScoredDoc } from "./types.ts";

export interface Citation {
  id: string;
  title: string;
  snippet: string;
  source?: string;
  url?: string;
  score: number;
  rank: number;
}

export interface ExtractiveAnswer {
  text: string;
  citations: Citation[];
  confident: boolean;
}

const CJK_RE = /[\u3400-\u9fff]/;

export function isChinese(text: string): boolean {
  return CJK_RE.test(String(text ?? ""));
}

function clip(text: string, max: number): string {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max - 1).trimEnd() + "…";
}

export function buildExtractiveAnswer(
  query: string,
  hits: ScoredDoc[],
  opts: { maxCitations?: number; snippetChars?: number; confidentScore?: number } = {}
): ExtractiveAnswer {
  const maxCitations = opts.maxCitations ?? 3;
  const snippetChars = opts.snippetChars ?? 180;
  const confidentScore = opts.confidentScore ?? 1.0;
  const zh = isChinese(query);
  const chosen = (hits ?? []).slice(0, maxCitations);
  if (!chosen.length) {
    return { text: zh ? "暂无相关资料" : "No relevant material found.", citations: [], confident: false };
  }
  const citations: Citation[] = chosen.map((h, i) => {
    const d = h.doc;
    return {
      id: String(d.id),
      title: String(d.title ?? d.id),
      snippet: clip(String(d.abstract ?? d.summary ?? ""), snippetChars),
      source: d.source !== undefined ? String(d.source) : d.domain !== undefined ? String(d.domain) : undefined,
      url: typeof d.url === "string" ? d.url : undefined,
      score: h.score,
      rank: i + 1,
    };
  });
  const lines: string[] = [];
  if (zh) {
    lines.push(`在你的资料中找到 ${citations.length} 条相关内容：`);
  } else {
    lines.push(`Found ${citations.length} relevant passage(s) in your library:`);
  }
  for (const c of citations) {
    lines.push(`${c.rank}. ${c.title} — ${c.snippet}`);
  }
  return { text: lines.join("\n"), citations, confident: chosen[0].score >= confidentScore };
}
