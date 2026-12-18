import { test } from "node:test";
import assert from "node:assert/strict";
import { cosSimilarity, pca2d, preprocessSeCells, SE_EMBED_DIM, SE_PAD } from "../src/logic/cellState.ts";

test("cellState: cosSimilarity basics", () => {
  assert.ok(Math.abs(cosSimilarity([1, 2, 3], [1, 2, 3], 3) - 1) < 1e-9);
  assert.ok(Math.abs(cosSimilarity([1, 0, 0], [0, 1, 0], 3)) < 1e-9);
  assert.ok(Math.abs(cosSimilarity([1, 2], [2, 4], 2) - 1) < 1e-9);
});

test("cellState: preprocess mirrors the collator recipe", () => {
  const geneRow = { A: 0, B: 1, C: 2, D: 3, E: 4, F: 5 };
  const [inp] = preprocessSeCells([{ genes: ["A", "B", "C", "D", "E", "F"], counts: [0, 10, 0, 5, 0, 1] }], geneRow);
  assert.equal(inp.geneIds.length, SE_PAD);
  assert.equal(inp.counts.length, SE_PAD);
  const S = Math.log1p(10) + Math.log1p(5) + Math.log1p(1);
  const w = (c: number) => (100 * Math.log1p(c)) / S;
  assert.equal(inp.geneIds[0], 3n);
  assert.ok(Math.abs(inp.counts[0] - w(5)) < 1e-4);
  assert.equal(inp.geneIds[1], 1n);
  assert.ok(Math.abs(inp.counts[1] - w(10)) < 1e-4);
  assert.equal(inp.geneIds[2], 3n);
  assert.equal(inp.geneIds[3], 5n);
  for (let i = 4; i < SE_PAD; i++) assert.ok([0n, 2n, 4n].includes(inp.geneIds[i]));
  assert.equal(inp.counts[4], 0);
});

test("cellState: pca2d returns bounded 2D coordinates", () => {
  const vecs = [0, 1, 2, 3].map((k) => { const v = new Float32Array(16); for (let i = 0; i < 16; i++) v[i] = (i === k % 16 ? 1 : 0) + 0.01 * k; return v; });
  const pts = pca2d(vecs, 16, 12);
  assert.equal(pts.length, 4);
  for (const p of pts) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert.ok(Math.abs(p.x) <= 1.0001 && Math.abs(p.y) <= 1.0001);
  }
});
