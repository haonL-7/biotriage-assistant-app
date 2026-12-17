import { test } from "node:test";
import assert from "node:assert/strict";
import { threadTitle, sanitizeThreads, recentExcerpts, needsContext, augmentQuery, newThreadId, type StoredTurn } from "../src/logic/threads.ts";
import { MODEL_PRESETS, fileNameForPreset, formatBytes, isHttpUrl } from "../src/logic/models.ts";
import { CORPUS_FILES, corpusUrls, extractDocs, mergeCorpusDocs, sanitizeCorpusUpdate } from "../src/logic/corpusUpdate.ts";
import { buildLlmMessages } from "../src/llm/prompt.ts";
import type { LocalCitation } from "../src/logic/qa.ts";

const turn = (id: number, query: string, extra: Partial<StoredTurn> = {}): StoredTurn => ({
  id, query, scope: "all",
  result: { text: "answer " + id, citations: [], confident: true, notice: null },
  llm: null, stopped: false, ...extra,
});

test("threads: title from first question, truncated", () => {
  assert.equal(threadTitle([]), "新对话");
  assert.equal(threadTitle([turn(1, "单细胞去卷积有哪些方法？")]), "单细胞去卷积有哪些方法？");
  const long = threadTitle([turn(1, "x".repeat(60))]);
  assert.ok(long.length <= 25 && long.endsWith("…"));
});

test("threads: sanitizeThreads drops junk, sorts by updatedAt, caps turns", () => {
  const raw = [
    { id: "a", title: "A", createdAt: 1, updatedAt: 10, turns: [turn(1, "q1"), { bad: true }] },
    { id: "b", updatedAt: 20, turns: Array.from({ length: 30 }, (_, i) => turn(i + 1, "q" + i)) },
    { nope: 1 },
  ];
  const list = sanitizeThreads(raw);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, "b");
  assert.equal(list[0].turns.length, 20);
  assert.equal(list[1].id, "a");
  assert.equal(list[1].turns.length, 1);
  assert.equal(list[1].title, "A");
  assert.deepEqual(sanitizeThreads("nonsense"), []);
});

test("threads: recentExcerpts prefers llm answer and takes the last N", () => {
  const turns = [turn(1, "q1"), turn(2, "q2", { llm: "llm answer" }), turn(3, "q3", { result: null })];
  const ex = recentExcerpts(turns, 3);
  assert.deepEqual(ex.map((e) => e.query), ["q1", "q2"]);
  assert.equal(ex[1].answer, "llm answer");
});

test("threads: follow-up detection + augmentQuery", () => {
  const hist = [{ query: "单细胞去卷积有哪些方法？", answer: "…" }];
  assert.equal(needsContext("单细胞去卷积有哪些方法？"), false);
  assert.equal(needsContext("它和 SpatialDecon 有什么区别"), true);
  assert.equal(augmentQuery("它有什么局限", hist), "单细胞去卷积有哪些方法？ 它有什么局限");
  assert.equal(augmentQuery("肠道菌群与 IBD 的关联证据", hist), "肠道菌群与 IBD 的关联证据");
  assert.equal(augmentQuery("它呢", []), "它呢");
});

test("models: presets are https, sized and named", () => {
  assert.ok(MODEL_PRESETS.length >= 2);
  for (const p of MODEL_PRESETS) { assert.ok(isHttpUrl(p.url)); assert.ok(p.sizeMB > 0); assert.ok(/\.gguf$/.test(fileNameForPreset(p))); }
  assert.equal(fileNameForPreset(MODEL_PRESETS[0]), "Qwen3-0.6B-Q4_K_M.gguf");
});

test("models: formatBytes", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(2048), "2 KB");
  assert.equal(formatBytes(378 * 1024 * 1024), "378 MB");
  assert.equal(formatBytes(1024 * 1024 * 1024), "1.00 GB");
});

test("corpusUpdate: urls have jsdelivr + raw fallback for every file", () => {
  assert.equal(CORPUS_FILES.length, 10);
  for (const f of CORPUS_FILES) {
    const urls = corpusUrls(f);
    assert.ok(urls.every((u) => u.includes("bioTriage-data")));
    assert.ok(urls.some((u) => u.includes("cdn.jsdelivr.net")));
    assert.ok(urls.some((u) => u.includes("raw.githubusercontent.com")));
  }
});

test("corpusUpdate: extractDocs validates, mergeCorpusDocs prefers updates", () => {
  const docs = extractDocs({ documents: [{ id: "a", title: "A" }, { id: "b" }, null, "x", { id: "c", title: "C", abstract: "new" }] });
  assert.deepEqual(docs.map((d) => d.id), ["a", "c"]);
  const merged = mergeCorpusDocs([{ id: "a", title: "A" }, { id: "b", title: "B" }], docs);
  assert.deepEqual(merged.map((d) => d.id).sort(), ["a", "b", "c"]);
  assert.equal(merged.find((d) => d.id === "c")?.abstract, "new");
  assert.equal(extractDocs(null).length, 0);
});

test("corpusUpdate: sanitizeCorpusUpdate", () => {
  assert.equal(sanitizeCorpusUpdate({ docs: [] }), null);
  const rec = sanitizeCorpusUpdate({ updatedAt: 123, docs: [{ id: "a", title: "A" }] });
  assert.equal(rec?.updatedAt, 123);
  assert.equal(rec?.docs.length, 1);
});

test("prompt: history is injected as user/assistant turns before the final question", () => {
  const cite = { id: "c1", title: "T", snippet: "s", score: 1, rank: 1, origin: "corpus", fullText: "body" } as LocalCitation;
  const msgs = buildLlmMessages("它有什么局限？", [cite], { history: [{ query: "前一个问题", answer: "前一个回答" }] });
  assert.deepEqual(msgs.map((m) => m.role), ["system", "user", "assistant", "user"]);
  assert.equal(msgs[1].content, "前一个问题");
  assert.equal(msgs[2].content, "前一个回答");
  assert.ok(msgs[3].content.includes("它有什么局限？"));
});
