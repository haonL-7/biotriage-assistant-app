import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createXlmrTokenizer } from "../src/logic/xlmrTokenizer.ts";
import { createMarianTokenizer } from "../src/logic/marianTokenizer.ts";
import { decodeSemanticIndex, rrfFuse, semanticTopK } from "../src/logic/semantic.ts";

const appRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

test("semantic: rrfFuse combines ranked id lists", () => {
  const fused = rrfFuse([["a", "b", "c"], ["b", "c", "d"]], 60, 3);
  assert.equal(fused.length, 3);
  assert.equal(fused[0].id, "b");
  assert.ok(Math.abs(fused[0].score - (1 / 62 + 1 / 61)) < 1e-12);
  assert.equal(fused[1].id, "c");
  assert.ok(Math.abs(fused[1].score - (1 / 63 + 1 / 62)) < 1e-12);
  assert.equal(fused[2].id, "a");
  assert.deepEqual(rrfFuse([], 60, 3), []);
});

test("semantic: decode + topK over int8 doc vectors", () => {
  const n = 2, dim = 384;
  const buf = new ArrayBuffer(8 + n * 4 + n * dim);
  const dv = new DataView(buf); dv.setUint32(0, n, true); dv.setUint32(4, dim, true);
  const scale = new Float32Array(buf, 8, n); scale[0] = 0.01; scale[1] = 0.01;
  const codes = new Int8Array(buf, 8 + n * 4, n * dim);
  codes[0] = 100;            // doc0 ≈ e0
  codes[dim + 1] = 100;      // doc1 ≈ e1
  const idx = decodeSemanticIndex(buf);
  assert.equal(idx.n, 2); assert.equal(idx.dim, 384);
  const q = new Float32Array(dim); q[1] = 1;
  const top = semanticTopK(idx, q, 2);
  assert.equal(top[0].index, 1); assert.ok(top[0].score > top[1].score);
});

test("semantic: XLM-R tokenizer matches the python-tokenizers ids for sample queries", () => {
  const vocab = readFileSync(join(appRoot, "assets/e5/vocab.txt"), "utf8");
  const sbuf = readFileSync(join(appRoot, "assets/e5/scores.f32"));
  const scores = new Float32Array(sbuf.buffer, sbuf.byteOffset, Math.floor(sbuf.byteLength / 4));
  const tk = createXlmrTokenizer(vocab, scores);
  assert.deepEqual(Array.from(tk.encode("query: 蛋白质结构预测的最新进展")), [0, 41, 1294, 12, 6, 136989, 17491, 30530, 96499, 134351, 111597, 2]);
  assert.deepEqual(Array.from(tk.encode("单细胞去卷积有哪些方法？")), [0, 6, 9788, 139734, 1677, 31023, 53399, 87460, 5796, 32, 2]);
  const ids = Array.from(tk.encode("CRISPR 脱靶效应如何评估"));
  assert.equal(ids[0], 0); assert.equal(ids[ids.length - 1], 2); assert.ok(ids.length > 5);
});

test("semantic: Marian tokenizer ids match python-tokenizers for the zh-en query tokenizer", () => {
  const vocab = readFileSync(join(appRoot, "assets/mt/vocab.txt"), "utf8");
  const sbuf = readFileSync(join(appRoot, "assets/mt/scores.f32"));
  const scores = new Float32Array(sbuf.buffer, sbuf.byteOffset, Math.floor(sbuf.byteLength / 4));
  const tk = createMarianTokenizer(vocab, scores);
  assert.deepEqual(Array.from(tk.encode("化疗和放疗的区别")), [7, 1154, 26555, 16, 3143, 26555, 11, 7446, 0]);
  assert.deepEqual(Array.from(tk.encode("如何评估证据质量")), [7, 1068, 757, 2722, 5197, 0]);
  assert.deepEqual(Array.from(tk.encode("CRISPR off-target effects")), [337, 35633, 15723, 1122, 15, 49587, 2118, 0]);
  assert.equal(tk.decode([7, 1154, 26555, 16, 3143, 26555, 11, 7446, 0]), "化疗和放疗的区别");
});
