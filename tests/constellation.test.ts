import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutConstellation, starRect, boxesIntersect, constellationRows, hashString, mulberry32 } from "../src/ui/constellation.ts";

const DOMAINS = [
  { domain: "evidence", count: 99 }, { domain: "metagenomics-informatics", count: 55 },
  { domain: "ai-drug-discovery", count: 54 }, { domain: "computational-genomics", count: 54 },
  { domain: "structural-bioinformatics", count: 49 }, { domain: "ml-biology", count: 47 },
  { domain: "single-cell-omics", count: 46 }, { domain: "databases-knowledge-graphs", count: 40 },
  { domain: "systems-biology", count: 37 }, { domain: "gut-legacy", count: 22 },
];
const WIDTHS = [320, 375, 414, 900];

test("constellation: deterministic for the same input", () => {
  assert.deepEqual(layoutConstellation(DOMAINS, 360), layoutConstellation(DOMAINS, 360));
  assert.equal(hashString("abc"), hashString("abc"));
  const a = mulberry32(42), b = mulberry32(42);
  assert.equal(a(), b());
});

test("constellation: one star per paper (503), sorted by count", () => {
  const l = layoutConstellation(DOMAINS, 360);
  assert.equal(l.clusters.reduce((s, c) => s + c.stars.length, 0), 503);
  for (const c of l.clusters) assert.equal(c.stars.length, c.count);
  assert.equal(l.clusters[0].domain, "evidence");
  assert.equal(l.clusters[l.clusters.length - 1].domain, "gut-legacy");
});

test("constellation: every star edge stays inside its cell and the canvas", () => {
  for (const w of WIDTHS) {
    const l = layoutConstellation(DOMAINS, w);
    for (const c of l.clusters) {
      for (const s of c.stars) {
        assert.ok(s.x - s.s / 2 >= c.cell.x && s.x + s.s / 2 <= c.cell.x + c.cell.w, `star x outside cell at ${w}`);
        assert.ok(s.y - s.s / 2 >= c.cell.y && s.y + s.s / 2 <= c.cell.y + c.cell.h, `star y outside cell at ${w}`);
        assert.ok(s.x >= 0 && s.x <= w && s.y >= 0 && s.y <= l.height);
      }
    }
  }
});

test("constellation: starRect puts stars back around the cluster core", () => {
  const l = layoutConstellation(DOMAINS, 360);
  for (const c of l.clusters) {
    if (!c.stars.length) continue;
    let sx = 0, sy = 0;
    for (const s of c.stars) {
      const r = starRect(s, c.cell);
      assert.ok(r.left >= 0 && r.left + r.size <= c.cell.w, `starRect left out at ${c.domain}`);
      assert.ok(r.top >= 0 && r.top + r.size <= c.cell.h, `starRect top out at ${c.domain}`);
      sx += r.left + r.size / 2; sy += r.top + r.size / 2;
    }
    const mx = sx / c.stars.length, my = sy / c.stars.length;
    const dx = mx - (c.cx - c.cell.x), dy = my - (c.cy - c.cell.y);
    assert.ok(Math.hypot(dx, dy) <= Math.max(1.5, 0.35 * c.r), `centroid off by ${Math.hypot(dx, dy).toFixed(2)} for ${c.domain}`);
  }
});

test("constellation: labels never overlap at 320/375/414/900 widths", () => {
  for (const w of WIDTHS) {
    const l = layoutConstellation(DOMAINS, w);
    for (let i = 0; i < l.clusters.length; i++) for (let j = i + 1; j < l.clusters.length; j++) {
      assert.equal(boxesIntersect(l.clusters[i].label, l.clusters[j].label), false, `labels ${i}/${j} overlap at ${w}`);
    }
  }
});

test("constellation: cluster radius stays between cell top and label band", () => {
  for (const w of WIDTHS) {
    const l = layoutConstellation(DOMAINS, w);
    for (const c of l.clusters) {
      assert.ok(c.cy + c.r <= c.label.y, `cluster ${c.domain} reaches label at ${w}`);
      assert.ok(c.cy - c.r >= c.cell.y, `cluster ${c.domain} leaves cell top at ${w}`);
    }
  }
});

test("constellation: dust stays away from clusters, inside canvas, not on labels", () => {
  const l = layoutConstellation(DOMAINS, 360);
  assert.ok(l.dust.length > 20);
  for (const d of l.dust) {
    assert.ok(d.x >= 0 && d.x <= l.width && d.y >= 0 && d.y <= l.height);
    for (const c of l.clusters) {
      assert.ok(Math.hypot(d.x - c.cx, d.y - c.cy) >= c.r + 6 - 1e-9);
      assert.equal(d.x >= c.label.x && d.x <= c.label.x + c.label.w && d.y >= c.label.y && d.y <= c.label.y + c.label.h, false);
    }
  }
});

test("constellation: rows adapt to cluster count and screen width", () => {
  assert.deepEqual(constellationRows(320, 10), [3, 2, 3, 2]);
  assert.deepEqual(constellationRows(320, 11), [3, 2, 3, 2, 1]);
  assert.deepEqual(constellationRows(900, 10), [5, 5]);
  assert.deepEqual(constellationRows(900, 11), [5, 5, 1]);
  assert.deepEqual(constellationRows(320, 3), [3]);
  assert.deepEqual(constellationRows(320, 0), []);
});

test("constellation: edge counts 0/1/3/11 produce matching clusters and height", () => {
  assert.equal(layoutConstellation([], 360).clusters.length, 0);
  assert.equal(layoutConstellation(DOMAINS.slice(0, 1), 360).clusters.length, 1);
  const three = layoutConstellation(DOMAINS.slice(0, 3), 360);
  assert.equal(three.clusters.length, 3);
  const eleven = layoutConstellation([...DOMAINS, { domain: "new-domain", count: 12 }], 360);
  assert.equal(eleven.clusters.length, 11);
  assert.ok(eleven.clusters.some((c) => c.domain === "new-domain"));
  const ten = layoutConstellation(DOMAINS, 360);
  assert.ok(three.height < ten.height, "fewer clusters should be shorter");
  assert.ok(eleven.height > ten.height, "more clusters should grow a row");
});

test("constellation: width 0 yields finite numbers only", () => {
  const l = layoutConstellation(DOMAINS, 0);
  const nums = JSON.stringify(l).match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
  assert.ok(nums.length > 0);
  assert.ok(nums.every((n) => Number.isFinite(n)));
});

test("constellation: starsPerPaper scales stars; links stay within rows", () => {
  const l = layoutConstellation(DOMAINS, 360, { starsPerPaper: 2 });
  assert.equal(l.clusters.reduce((s, c) => s + c.stars.length, 0), 1006);
  assert.ok(l.links.length > 0 && l.links.length <= l.clusters.length - 1);
  for (let i = 1; i < l.clusters.length; i++) {
    const a = l.clusters[i - 1], b = l.clusters[i];
    if (Math.abs(a.cell.y - b.cell.y) > 1) assert.ok(!l.links.some((k) => Math.abs(k.x - (a.cx + b.cx) / 2) < 0.01 && Math.abs(k.y - (a.cy + b.cy) / 2) < 0.01));
  }
});

test("constellation: random domain sets always stay inside cells (property test)", () => {
  const rnd = mulberry32(12345);
  for (let t = 0; t < 200; t++) {
    const n = 1 + Math.floor(rnd() * 14);
    const ds = Array.from({ length: n }, (_, i) => ({ domain: "d-" + t + "-" + i + "-" + Math.floor(rnd() * 1e6), count: Math.floor(rnd() * 120) }));
    const w = 300 + Math.floor(rnd() * 400);
    const l = layoutConstellation(ds, w);
    for (const c of l.clusters) for (const s of c.stars) {
      assert.ok(s.x - s.s / 2 >= c.cell.x - 1e-9 && s.x + s.s / 2 <= c.cell.x + c.cell.w + 1e-9, `x out (t=${t})`);
      assert.ok(s.y - s.s / 2 >= c.cell.y - 1e-9 && s.y + s.s / 2 <= c.cell.y + c.cell.h + 1e-9, `y out (t=${t})`);
      assert.ok(s.y + s.s / 2 <= c.label.y + 1e-9, `star enters label band (t=${t})`);
    }
  }
});
