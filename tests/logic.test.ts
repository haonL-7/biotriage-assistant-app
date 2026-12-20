import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CORPUS_DOC_COUNT } from "../src/constants.ts";
import { parseImportFile } from "../src/logic/importParser.ts";
import { answerQuery, NO_RESULT_TEXT } from "../src/logic/qa.ts";
import { expandQueryForCorpus } from "../src/logic/queryExpansion.ts";
import { chunkText, MemoryIndex, type MemoryDoc } from "../src/core/memory.ts";
import { RagIndex } from "../src/core/retrieval.ts";
import type { CorpusDoc } from "../src/core/types.ts";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

function loadCorpus(): CorpusDoc[] {
  const dir = join(appRoot, "assets", "corpus");
  const out: CorpusDoc[] = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
    const mod = JSON.parse(readFileSync(join(dir, f), "utf8")) as { documents?: CorpusDoc[] };
    out.push(...(mod.documents ?? []));
  }
  return out;
}

const corpus = loadCorpus();
const corpusIndex = new RagIndex(corpus);

test("import: .md / .txt use file name as title and keep content", () => {
  const md = parseImportFile("组会笔记.md", "# 组会\n单细胞去卷积用 scvi。", { now: 1700000000000 });
  assert.equal(md.error, null);
  assert.equal(md.docs.length, 1);
  assert.equal(md.docs[0].title, "组会笔记.md");
  assert.equal(md.docs[0].content, "# 组会\n单细胞去卷积用 scvi。");
  assert.equal(md.docs[0].source, "组会笔记.md");
  assert.equal(md.docs[0].importedAt, 1700000000000);
  const txt = parseImportFile("notes.txt", "CRISPR 脱靶率偏高。");
  assert.equal(txt.docs[0].title, "notes.txt");
});

test("import: rejects unsupported / empty files", () => {
  assert.ok(parseImportFile("paper.pdf", "x").error);
  assert.ok(parseImportFile("empty.md", "   \n").error);
});

test("import: .json accepts single object or array, skips invalid entries", () => {
  const one = parseImportFile("a.json", JSON.stringify({ title: "笔记A", content: "单细胞批次校正" }));
  assert.equal(one.error, null);
  assert.equal(one.docs.length, 1);
  assert.equal(one.docs[0].title, "笔记A");
  const arr = parseImportFile("b.json", JSON.stringify([
    { title: "笔记B", content: "肠道菌群与 IBD" },
    { title: "", content: "缺标题" },
    { title: "笔记C" },
    "junk",
  ]));
  assert.equal(arr.error, null);
  assert.equal(arr.docs.length, 1);
  assert.equal(arr.docs[0].title, "笔记B");
  assert.equal(arr.skipped, 3);
  assert.ok(parseImportFile("bad.json", "{not json").error);
  assert.ok(parseImportFile("none.json", JSON.stringify({ title: "x" })).error);
});

test("chunk + MemoryIndex: imported notes are searchable in Chinese", () => {
  const parsed = parseImportFile("实验记录.md", "CRISPR 脱靶率偏高，需要更换 guide RNA 设计工具。".repeat(40));
  assert.equal(parsed.docs.length, 1);
  assert.ok(chunkText(parsed.docs[0].content).length > 1);
  const idx = new MemoryIndex(parsed.docs);
  const hits = idx.search("CRISPR 脱靶", 3);
  assert.ok(hits.length > 0);
  assert.equal(hits[0].doc.title, "实验记录.md");
});

test("qa: empty query and no hits", () => {
  const empty = answerQuery({ query: "  ", scope: "all", memoryDocs: [], corpusIndex });
  assert.equal(empty.text, "请输入问题。");
  const miss = answerQuery({ query: "zzzqqqxyz", scope: "corpus", memoryDocs: [], corpusIndex });
  assert.equal(miss.text, NO_RESULT_TEXT);
  assert.equal(miss.citations.length, 0);
});

test("qa: empty user memory + corpus search is called out", () => {
  const res = answerQuery({ query: "single cell deconvolution", scope: "corpus", memoryDocs: [], corpusIndex });
  assert.ok(res.citations.length > 0);
  assert.ok(res.notice && res.notice.includes("我的记忆为空"));
  assert.ok(res.notice!.includes("503"));
  const zh = answerQuery({ query: "单细胞去卷积", scope: "all", memoryDocs: [], corpusIndex });
  assert.ok(zh.notice && zh.notice.includes("我的记忆为空"));
});

test("qa: memory-only answers cite user notes; scope all keeps memory first", () => {
  const docs: MemoryDoc[] = [
    { id: "m1", title: "我的阅读笔记", content: "gut microbiome 与肠道菌群：single cell deconvolution（单细胞去卷积）可以用 scvi 工具做批次校正。", importedAt: 1 },
  ];
  const mem = answerQuery({ query: "单细胞去卷积", scope: "memory", memoryDocs: docs, corpusIndex: null });
  assert.ok(mem.citations.length > 0);
  assert.equal(mem.citations[0].origin, "memory");
  assert.equal(mem.citations[0].title, "我的阅读笔记");
  assert.equal(mem.notice, null);
  assert.ok(mem.text.includes("我的阅读笔记"));

  const all = answerQuery({ query: "single cell deconvolution", scope: "all", memoryDocs: docs, corpusIndex });
  assert.equal(all.notice, null);
  assert.equal(all.citations[0].origin, "memory");
  assert.ok(all.citations.some((c) => c.origin === "corpus"));
});

test("qa: corpus citations carry rank, snippet, source/url", () => {
  const res = answerQuery({ query: "gut microbiome", scope: "corpus", memoryDocs: [], corpusIndex });
  assert.ok(res.citations.length >= 1);
  const c = res.citations[0];
  assert.equal(c.rank, 1);
  assert.ok(c.title.length > 0);
  assert.ok(c.snippet.length > 0);
  assert.equal(c.origin, "corpus");
  assert.ok(c.source || c.url);
  assert.ok(res.text.startsWith("Found "));
  const zh = answerQuery({ query: "肠道菌群", scope: "corpus", memoryDocs: [], corpusIndex });
  assert.ok(zh.citations.length >= 1);
  assert.ok(zh.text.startsWith("找到 "));
});

test("bundled corpus: 10 JSON files, 503 docs, matches CORPUS_DOC_COUNT", () => {
  const files = readdirSync(join(appRoot, "assets", "corpus")).filter((f) => f.endsWith(".json"));
  assert.ok(!files.includes("meta.json"));
  assert.equal(corpus.length, 503);
  assert.equal(CORPUS_DOC_COUNT, corpus.length);
  assert.equal(corpusIndex.docs.length, 503);
});

test("vendored core is verbatim (first line header only)", () => {
  for (const n of ["retrieval.ts", "memory.ts", "answer.ts", "types.ts", "lexicon.ts"]) {
    const vendored = readFileSync(join(appRoot, "src", "core", n), "utf8").split("\n");
    const source = readFileSync(join(appRoot, "..", "core", "src", n), "utf8");
    assert.ok(vendored[0].includes("core/src is the source of truth"), n + " header");
    assert.equal(vendored.slice(1).join("\n"), source, n + " body");
  }
});
test("qa: paper question answers with the paper itself, not the generic '找到 N 条' opener", () => {
  const doc = corpus[0];
  const res = answerQuery({ query: "这篇论文讲了什么？《" + doc.title + "》", scope: "corpus", memoryDocs: [], corpusIndex });
  assert.ok(res.citations.length >= 1);
  assert.ok(res.text.startsWith("《" + doc.title + "》"), res.text.slice(0, 60));
  assert.ok(!res.text.startsWith("找到 "));
  assert.ok(res.text.split("\n\n").slice(1).join(" ").includes(String(doc.abstract ?? "").slice(0, 30)));
  const generic = answerQuery({ query: "肠道菌群", scope: "corpus", memoryDocs: [], corpusIndex });
  assert.ok(!/^在你的资料中找到/.test(generic.text));
});

test("qa: suggestion missed by the core lexicon is expanded on zero hits", () => {
  const expanded = expandQueryForCorpus("蛋白质结构预测的最新进展");
  assert.ok(expanded.includes("protein structure"));
  assert.equal(expandQueryForCorpus("单细胞去卷积"), "单细胞去卷积");
  const res = answerQuery({ query: "蛋白质结构预测的最新进展", scope: "corpus", memoryDocs: [], corpusIndex });
  assert.ok(res.citations.length >= 1, "expanded query should find corpus docs");
});

test("qa: supplementary vocabulary covers more Chinese phrasings", () => {
  const cases: [string, string][] = [["化疗和放疗的区别", "chemotherapy"], ["糖尿病与肥胖的关系", "diabetes"], ["膳食纤维与短链脂肪酸", "short-chain fatty acids"], ["细胞间通讯分析", "cell-cell communication"], ["随机对照试验的偏倚", "randomized controlled trial"], ["系统评价与荟萃分析", "meta-analysis"], ["药代动力学与药物相互作用", "pharmacokinetics"]];
  for (const [q, en] of cases) assert.ok(expandQueryForCorpus(q).includes(en), q + " -> " + en);
});
