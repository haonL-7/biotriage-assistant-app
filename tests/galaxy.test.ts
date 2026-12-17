import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGalaxy, galaxyTransform, GALAXY_COLORS } from "../src/ui/galaxy.ts";
import { buildGalaxyHtml } from "../src/ui/galaxyHtml.ts";
import type { CorpusDoc } from "../src/core/types.ts";

function docs(n: number): CorpusDoc[] {
  const out: CorpusDoc[] = [];
  const doms = ["evidence", "single-cell-omics", "systems-biology"];
  for (let i = 0; i < n; i++) out.push({ id: "p" + i, title: "Paper " + i, domain: doms[i % doms.length], year: 2020 + (i % 5), abstract: "x" });
  return out;
}

test("galaxyTransform: matches aella formula for a sample point", () => {
  const p = galaxyTransform({ x: 50, y: 50, z: 0 }, { clusterIndex: 0, totalClusters: 6, pointIndex: 0 }, { minX: 0, maxX: 100, minY: 0, maxY: 100 });
  assert.ok(Math.abs(p.x - 60 * Math.cos(9)) < 1e-9);
  assert.ok(Math.abs(p.y - 60 * Math.sin(9)) < 1e-9);
  assert.ok(Math.abs(p.z) < 1e-9);
});

test("galaxyTransform: arm count has a floor of 3 and wraps by clusterIndex", () => {
  const b = { minX: 0, maxX: 100, minY: 0, maxY: 100 };
  const a0 = galaxyTransform({ x: 10, y: 50, z: 0 }, { clusterIndex: 0, totalClusters: 2, pointIndex: 0 }, b);
  const a2 = galaxyTransform({ x: 10, y: 50, z: 0 }, { clusterIndex: 2, totalClusters: 2, pointIndex: 0 }, b);
  assert.notDeepEqual(a0, a2);
  const a3 = galaxyTransform({ x: 10, y: 50, z: 0 }, { clusterIndex: 3, totalClusters: 2, pointIndex: 0 }, b);
  assert.deepEqual(a0, a3);
});

test("galaxyTransform: 10 clusters get 10 distinct arm angles", () => {
  const b = { minX: 0, maxX: 100, minY: 0, maxY: 100 };
  const outs = Array.from({ length: 10 }, (_, i) => galaxyTransform({ x: 10, y: 50, z: 0 }, { clusterIndex: i, totalClusters: 10, pointIndex: 0 }, b));
  const angles = outs.map((p) => Math.round(Math.atan2(p.y, p.x) * 100));
  assert.equal(new Set(angles).size, 10);
});

test("buildGalaxy: clusters sorted by count, one point per doc, deterministic", () => {
  const g = buildGalaxy(docs(30));
  assert.equal(g.points.length, 30);
  assert.deepEqual(g.clusters.map((c) => c.count), [10, 10, 10]);
  for (const c of g.clusters) assert.ok(GALAXY_COLORS.includes(c.color));
  assert.deepEqual(g, buildGalaxy(docs(30)));
  assert.ok(g.points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)));
});

test("buildGalaxy: bigger domains come first and points map to their cluster", () => {
  const list: CorpusDoc[] = [
    ...Array.from({ length: 15 }, (_, i) => ({ id: "big-" + i, title: "B" + i, domain: "big" })),
    ...Array.from({ length: 5 }, (_, i) => ({ id: "small-" + i, title: "S" + i, domain: "small" })),
  ];
  const g = buildGalaxy(list);
  assert.equal(g.clusters[0].domain, "big");
  assert.equal(g.clusters[0].count, 15);
  assert.equal(g.clusters[1].count, 5);
  for (const p of g.points) assert.equal(g.clusters[p.c].domain, p.i.startsWith("big") ? "big" : "small");
  assert.equal(g.points.find((p) => p.i === "big-3")?.yr, undefined);
});

test("buildGalaxy: empty or missing domains are handled", () => {
  assert.deepEqual(buildGalaxy([]), { clusters: [], points: [] });
  const g = buildGalaxy([{ id: "x", title: "X" }]);
  assert.equal(g.clusters[0].domain, "other");
  assert.equal(g.points.length, 1);
});

test("buildGalaxyHtml: embeds data safely (no $ replacement pitfalls, escapes '<')", () => {
  const g = buildGalaxy(docs(12));
  const html = buildGalaxyHtml({ ...g, labels: { evidence: "循证证据" } });
  assert.ok(html.includes("<canvas"));
  assert.ok(html.includes("pointerdown"));
  assert.ok(html.includes("ReactNativeWebView"));
  assert.ok(html.includes("postMessage"));
  assert.ok(html.includes("return b.z-a.z"));
  assert.ok(!html.includes("__DATA__"));
  assert.equal(html.split("</script>").length - 1, 1);

  const tricky = docs(3).map((d, i) => ({ ...d, title: i === 0 ? "$'$&$$$` </script><b>" : d.title }));
  const g2 = buildGalaxy(tricky);
  const h2 = buildGalaxyHtml({ ...g2, labels: { evidence: "循证证据" } });
  assert.equal(h2.split("</script>").length - 1, 1);
  assert.ok(h2.includes("$'$&$$$`") || h2.includes("\\u003c/script>"));
  assert.ok(h2.includes("\\u003c/script>"));
});

test("buildGalaxyHtml: works with an empty corpus", () => {
  const h = buildGalaxyHtml({ clusters: [], points: [], labels: {} });
  assert.ok(h.includes("<canvas"));
  assert.ok(!h.includes("__DATA__"));
  assert.equal(h.split("</script>").length - 1, 1);
});
test("buildGalaxy: each domain is its own 3D galaxy (own center, tilt, thickness)", () => {
  const g = buildGalaxy(docs(60));
  assert.equal(g.clusters.length, 3);
  const centers = g.clusters.map((c) => [Math.round(c.cx), Math.round(c.cy), Math.round(c.cz)].join(","));
  assert.equal(new Set(centers).size, 3, "galaxies must not share a center");
  assert.ok(g.clusters.every((c) => c.radius > 20 && c.radius <= 75));
  for (const p of g.points) {
    const c = g.clusters[p.c];
    const d = Math.hypot(p.x - c.cx, p.y - c.cy, p.z - c.cz);
    assert.ok(d <= c.radius * 1.4, "point too far from its galaxy center: " + d);
  }
  const zs = g.points.map((p) => p.z);
  assert.ok(Math.max(...zs) - Math.min(...zs) > 40, "galaxy should have 3D thickness / ring z spread");
});
test("buildGalaxyHtml: hint mentions galaxy focus and script stays syntactically valid", () => {
  const g = buildGalaxy(docs(12));
  const h = buildGalaxyHtml({ ...g, labels: { evidence: "循证证据" } });
  assert.ok(h.includes("pickGalaxy"));
  assert.ok(h.includes("setFocus"));
  const m = h.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m);
  assert.doesNotThrow(() => new Function(m![1]));
});
test("aella pack: manifest urls point at bioTriage-data (jsdelivr + raw)", async () => {
  const { aellaManifestUrls, aellaShardUrls, parseAellaManifest } = await import("../src/logic/corpusUpdate.ts");
  const m = aellaManifestUrls();
  assert.equal(m.length, 2);
  assert.ok(m.every((u) => u.includes("haonL-7/bioTriage-data") && u.endsWith("/aella/manifest.json")));
  const s = aellaShardUrls("part-000.json");
  assert.ok(s.every((u) => u.includes("haonL-7/bioTriage-data") && u.endsWith("/aella/part-000.json")));
  const ok = parseAellaManifest({ total: 29998, chunks: 15, shards: [{ name: "part-000.json", count: 2000 }] });
  assert.ok(ok && ok.total === 29998 && ok.shards.length === 1);
  assert.equal(parseAellaManifest(null), null);
  assert.equal(parseAellaManifest({ shards: [] }), null);
  assert.equal(parseAellaManifest({ shards: [{ name: "../evil.json" }] }), null);
});
