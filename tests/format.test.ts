import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { LocalCitation } from "../src/logic/qa.ts";
import { citationMeta, DOMAIN_LABELS, domainLabel, scopeSummary } from "../src/ui/format.ts";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

const cite = (p: Partial<LocalCitation>): LocalCitation =>
  ({ id: "x", rank: 1, title: "T", snippet: "", url: "", source: "", origin: "corpus", fullText: "", ...p }) as LocalCitation;

test("domainLabel: every bundled corpus domain has a Chinese label; unknown passes through", () => {
  for (const f of readdirSync(join(appRoot, "assets", "corpus"))) {
    const domain = f.replace(/\.json$/, "");
    assert.ok(DOMAIN_LABELS[domain], "missing label for " + domain);
  }
  assert.equal(domainLabel("new-domain"), "new-domain");
  assert.equal(domainLabel(undefined), "");
});

test("citationMeta: corpus shows domain · journal (year); memory shows source file", () => {
  assert.equal(citationMeta(cite({ domain: "single-cell-omics", journal: "Nature", year: 2024 })), "单细胞组学 · Nature (2024)");
  assert.equal(citationMeta(cite({ year: 2020 })), "2020");
  assert.equal(citationMeta(cite({ origin: "memory", title: "笔记", source: "notes.json" })), "notes.json");
  assert.equal(citationMeta(cite({ origin: "memory", title: "a.md", source: "a.md" })), "");
});

test("scopeSummary", () => {
  assert.equal(scopeSummary("memory", 3, 503), "检索 3 条用户记忆");
  assert.equal(scopeSummary("corpus", 3, 503), "检索 503 篇站点论文");
  assert.equal(scopeSummary("all", 0, 503), "0 条记忆 + 503 篇论文");
});
