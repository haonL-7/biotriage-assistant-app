import { test } from "node:test";
import assert from "node:assert/strict";
import { friendlyLlmError, stripThinking } from "../src/llm/output.ts";
import { openableUrl, urlHost } from "../src/logic/links.ts";
import { answerQuery, buildMemoryIndex, mergeHits, MAX_CITATIONS } from "../src/logic/qa.ts";
import type { MemoryDoc } from "../src/core/memory.ts";
import type { CorpusDoc, ScoredDoc } from "../src/core/types.ts";

const mem = (id: string, score: number): ScoredDoc => ({ score, doc: { id, title: id, memory_id: id, chunk_index: 0 } as CorpusDoc });
const cor = (id: string, score: number): ScoredDoc => ({ score, doc: { id, title: id } as CorpusDoc });

test("mergeHits: memory first even when corpus scores higher, one slot kept for corpus", () => {
  const out = mergeHits([mem("m1", 0.1), mem("m2", 0.05), mem("m3", 0.04), mem("m4", 0.03)], [cor("c1", 9), cor("c2", 8)], 4);
  assert.deepEqual(out.map((h) => h.doc.id), ["m1", "m2", "m3", "c1"]);
});

test("mergeHits: fills with corpus when memory is short; memory-only uses all slots; dedupes", () => {
  assert.deepEqual(mergeHits([mem("m1", 1)], [cor("c1", 5), cor("c2", 4), cor("c3", 3), cor("c4", 2)], 4).map((h) => h.doc.id), ["m1", "c1", "c2", "c3"]);
  assert.deepEqual(mergeHits([mem("a", 3), mem("b", 2), mem("a", 1), mem("c", 1), mem("d", 1)], [], 4).map((h) => h.doc.id), ["a", "b", "c", "d"]);
  assert.deepEqual(mergeHits([], [cor("x", 1), cor("x", 1)], 4).map((h) => h.doc.id), ["x"]);
});

test("answerQuery: reuses a prebuilt memoryIndex (same result as building on the fly)", () => {
  const docs: MemoryDoc[] = [{ id: "n1", title: "笔记", content: "CRISPR 脱靶率偏高，需要更换 guide RNA 设计工具。", importedAt: 1 }];
  assert.equal(buildMemoryIndex([]), null);
  const idx = buildMemoryIndex(docs);
  assert.ok(idx);
  const a = answerQuery({ query: "CRISPR 脱靶", scope: "memory", memoryDocs: docs, corpusIndex: null, memoryIndex: idx });
  const b = answerQuery({ query: "CRISPR 脱靶", scope: "memory", memoryDocs: docs, corpusIndex: null });
  assert.deepEqual(a, b);
  assert.ok(a.citations.length > 0 && a.citations.length <= MAX_CITATIONS);
});

test("answerQuery: empty memory notice points to the 「用户记忆」 tab", () => {
  const r = answerQuery({ query: "x", scope: "memory", memoryDocs: [], corpusIndex: null });
  assert.ok(r.notice && r.notice.includes("「用户记忆」页"));
});

test("openableUrl / urlHost", () => {
  assert.equal(openableUrl(" https://doi.org/10.1/abc "), "https://doi.org/10.1/abc");
  assert.equal(openableUrl("http://www.ncbi.nlm.nih.gov/pubmed/1"), "http://www.ncbi.nlm.nih.gov/pubmed/1");
  assert.equal(openableUrl("javascript:alert(1)"), null);
  assert.equal(openableUrl("file:///etc/passwd"), null);
  assert.equal(openableUrl("not a url"), null);
  assert.equal(openableUrl(undefined), null);
  assert.equal(urlHost("https://www.nature.com/articles/x"), "nature.com");
  assert.equal(urlHost("https://pubmed.ncbi.nlm.nih.gov/123?x=1"), "pubmed.ncbi.nlm.nih.gov");
});

test("stripThinking: removes closed and streaming <think> blocks", () => {
  assert.equal(stripThinking("<think>reasoning</think>\n\n答案 [1]"), "答案 [1]");
  assert.equal(stripThinking("<think>still thinking"), "");
  assert.equal(stripThinking("plain answer"), "plain answer");
  assert.equal(stripThinking("<think>a</think>A<think>b"), "A");
});

test("friendlyLlmError: maps common failures to actionable hints", () => {
  assert.ok(friendlyLlmError(new Error("ENOENT: no such file"), "load").startsWith("找不到模型文件"));
  assert.ok(friendlyLlmError(new Error("failed to allocate memory"), "load").startsWith("设备内存不足"));
  assert.ok(friendlyLlmError(new Error("invalid magic number in gguf"), "load").startsWith("模型文件无法识别"));
  assert.equal(friendlyLlmError(null, "generate"), "生成失败。");
  assert.ok(friendlyLlmError("weird", "load").includes("（weird）"));
});
