// Conversation threads: persistence shape + multi-turn helpers (pure, node-testable).
import type { QAScope, QAResult } from "./qa.ts";

export interface StoredTurn {
  id: number;
  query: string;
  scope: QAScope;
  result: QAResult | null;
  llm: string | null;
  stopped: boolean;
}

export interface ThreadRecord {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  turns: StoredTurn[];
}

export interface HistoryExcerpt { query: string; answer: string; }

export const MAX_THREADS = 30;
export const MAX_TURNS = 20;
const CJK = /[\u3400-\u9fff]/;
const SCOPES: QAScope[] = ["all", "memory", "corpus"];

export function newThreadId(now = Date.now()): string {
  return "t" + now.toString(36) + Math.random().toString(36).slice(2, 6);
}

export function threadTitle(turns: StoredTurn[]): string {
  const q = (turns.find((t) => t && typeof t.query === "string" && t.query.trim())?.query ?? "").trim();
  if (!q) return "新对话";
  return q.length > 24 ? q.slice(0, 24) + "…" : q;
}

export function answerOfTurn(t: StoredTurn): string {
  if (t.llm && t.llm.trim()) return t.llm.trim();
  return t.result?.text ?? "";
}

export function recentExcerpts(turns: StoredTurn[], max = 3): HistoryExcerpt[] {
  const out: HistoryExcerpt[] = [];
  for (let i = turns.length - 1; i >= 0 && out.length < max; i--) {
    const t = turns[i];
    const answer = answerOfTurn(t);
    if (t.query && answer) out.unshift({ query: t.query, answer });
  }
  return out;
}

const FOLLOW_UP_WORDS = ["它", "它们", "这个", "那个", "这篇", "那篇", "上面", "上述", "前面", "刚才", "作者是谁", "该方法", "这个方法", "这个模型", "第一", "第二", "第三", "为什么", "凭什么", "依据"];

export function needsContext(query: string): boolean {
  const q = query.trim();
  if (!q) return false;
  if (FOLLOW_UP_WORDS.some((w) => q.includes(w))) return true;
  if (CJK.test(q)) return q.replace(/[\s，。？！,.?!]/g, "").length <= 6;
  return q.split(/\s+/).filter(Boolean).length <= 2;
}

/** Retrieval query for a follow-up: prepend the previous question so context is not lost. */
export function augmentQuery(query: string, history: HistoryExcerpt[]): string {
  const q = query.trim();
  if (!history.length || !needsContext(q)) return q;
  const prev = history[history.length - 1].query.trim().slice(0, 80);
  return prev + " " + q;
}

function sanitizeTurn(raw: unknown): StoredTurn | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  if (typeof t.query !== "string" || !t.query.trim()) return null;
  return {
    id: typeof t.id === "number" && Number.isFinite(t.id) ? t.id : 0,
    query: t.query,
    scope: SCOPES.includes(t.scope as QAScope) ? (t.scope as QAScope) : "all",
    result: t.result && typeof t.result === "object" ? (t.result as QAResult) : null,
    llm: typeof t.llm === "string" ? t.llm : null,
    stopped: t.stopped === true,
  };
}

export function sanitizeThreads(raw: unknown): ThreadRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: ThreadRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    if (typeof r.id !== "string" || !r.id) continue;
    const turns = Array.isArray(r.turns) ? (r.turns.map(sanitizeTurn).filter(Boolean) as StoredTurn[]).slice(-MAX_TURNS) : [];
    if (!turns.length) continue;
    const updatedAt = typeof r.updatedAt === "number" ? r.updatedAt : 0;
    out.push({
      id: r.id,
      title: typeof r.title === "string" && r.title ? r.title : threadTitle(turns),
      createdAt: typeof r.createdAt === "number" ? r.createdAt : updatedAt,
      updatedAt,
      turns,
    });
  }
  out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out.slice(0, MAX_THREADS);
}
