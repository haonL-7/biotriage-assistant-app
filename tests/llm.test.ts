import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLlmMessages, isGgufFile } from "../src/llm/prompt.ts";
import type { LocalCitation } from "../src/logic/qa.ts";

function cite(partial: Partial<LocalCitation>): LocalCitation {
  return {
    id: "c1",
    title: "Title",
    snippet: "snippet",
    source: undefined,
    url: undefined,
    score: 1,
    rank: 1,
    origin: "corpus",
    fullText: "full text",
    ...partial,
  };
}

test("isGgufFile", () => {
  assert.equal(isGgufFile("Qwen3-0.6B-Q4_K_M.gguf"), true);
  assert.equal(isGgufFile("MODEL.GGUF"), true);
  assert.equal(isGgufFile("model.bin"), false);
  assert.equal(isGgufFile(""), false);
});

test("buildLlmMessages: Chinese query → Chinese prompt with numbered sources", () => {
  const msgs = buildLlmMessages("单细胞去卷积有哪些方法？", [
    cite({ title: "Paper A", fullText: "Method A text" }),
    cite({ title: "Paper B", fullText: "Method B text" }),
  ]);
  assert.equal(msgs.length, 2);
  assert.equal(msgs[0].role, "system");
  assert.ok(msgs[0].content.includes("文献记忆助手"));
  assert.equal(msgs[1].role, "user");
  assert.ok(msgs[1].content.includes("问题：单细胞去卷积有哪些方法？"));
  assert.ok(msgs[1].content.includes("[1] Paper A\nMethod A text"));
  assert.ok(msgs[1].content.includes("[2] Paper B\nMethod B text"));
});

test("buildLlmMessages: English query → English prompt", () => {
  const msgs = buildLlmMessages("What is deconvolution?", [cite({ title: "Paper A" })]);
  assert.ok(msgs[0].content.includes("literature memory assistant"));
  assert.ok(msgs[1].content.includes("Question: What is deconvolution?"));
  assert.ok(msgs[1].content.includes("Sources:"));
});

test("buildLlmMessages: truncates docs and respects maxDocs", () => {
  const long = "x".repeat(500);
  const cites = [1, 2, 3].map((i) => cite({ title: "P" + i, fullText: long }));
  const msgs = buildLlmMessages("query", cites, { maxDocs: 2, maxCharsPerDoc: 50 });
  assert.ok(msgs[1].content.includes("[1] P1"));
  assert.ok(msgs[1].content.includes("[2] P2"));
  assert.ok(!msgs[1].content.includes("[3] P3"));
  assert.ok(!msgs[1].content.includes("x".repeat(60)));
});

test("buildLlmMessages: empty citations → （无）", () => {
  const msgs = buildLlmMessages("问题", []);
  assert.ok(msgs[1].content.includes("（无）"));
});
