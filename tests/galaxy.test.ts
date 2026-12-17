import { test } from "node:test";
import assert from "node:assert/strict";
import { abstractOf, buildGalaxy, flyMessage, galaxyInjectScript, galaxyTransform, GALAXY_COLORS, legendItems, paperMeta, paperQuestion, pointForDoc, searchDocs, shouldSearch } from "../src/ui/galaxy.ts";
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
  assert.equal(g.points.filter((p) => !p.d).length, 30);
  assert.equal(g.points.filter((p) => p.d).length, 192);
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
  for (const p of g.points) if (!p.d) assert.equal(g.clusters[p.c].domain, p.i.startsWith("big") ? "big" : "small");
  assert.equal(g.points.find((p) => p.i === "big-3")?.yr, undefined);
});

test("buildGalaxy: empty or missing domains are handled", () => {
  assert.deepEqual(buildGalaxy([]), { clusters: [], points: [], total: 0 });
  const g = buildGalaxy([{ id: "x", title: "X" }]);
  assert.equal(g.clusters[0].domain, "other");
  assert.equal(g.points.filter((p) => !p.d).length, 1);
});

test("buildGalaxyHtml: embeds data safely (no $ replacement pitfalls, escapes '<')", () => {
  const g = buildGalaxy(docs(12));
  const html = buildGalaxyHtml({ ...g, labels: { evidence: "循证证据" } });
  assert.ok(html.includes("<canvas"));
  assert.ok(html.includes("pointerdown"));
  assert.ok(html.includes("ReactNativeWebView"));
  assert.ok(html.includes("postMessage"));
  assert.ok(html.includes("lighter"));
  assert.ok(html.includes("__galaxy"));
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
  const h = buildGalaxyHtml({ clusters: [], points: [], labels: {}, total: 0 });
  assert.ok(h.includes("<canvas"));
  assert.ok(!h.includes("__DATA__"));
  assert.equal(h.split("</script>").length - 1, 1);
});
test("buildGalaxy: each domain is its own 3D galaxy (own center, tilt, thickness)", () => {
  const g = buildGalaxy(docs(60));
  assert.equal(g.clusters.length, 3);
  const centers = g.clusters.map((c) => [Math.round(c.cx), Math.round(c.cy), Math.round(c.cz)].join(","));
  assert.equal(new Set(centers).size, 3, "galaxies must not share a center");
  assert.ok(g.clusters.every((c) => c.radius > 20 && c.radius <= 85));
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
  assert.ok(h.includes("focusGalaxy"));
  const m = h.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m);
  assert.doesNotThrow(() => new Function(m![1]));
});
test("buildGalaxy: sampling caps total points at 8000 and keeps true counts", () => {
  const big: CorpusDoc[] = [];
  for (let i = 0; i < 20000; i++) big.push({ id: "b" + i, title: "T" + i, domain: ["a", "b", "c", "d"][i % 4] });
  const g = buildGalaxy(big);
  assert.ok(g.points.length <= 8000, "points " + g.points.length);
  assert.equal(g.total, 20000);
  assert.equal(g.clusters.reduce((s, c) => s + c.count, 0), 20000);
  assert.ok(g.points.every((p) => p.k >= 0 && p.k <= 1));
  assert.ok(g.points.every((p) => p.m === 0 || p.m === 1 || p.m === 2));
  assert.ok(g.points.filter((p) => p.m === 2).length < g.points.length * 0.1);
});
test("pointForDoc agrees with buildGalaxy for a sampled paper and works for unsampled", () => {
  const list = docs(40);
  const g = buildGalaxy(list);
  for (const p of g.points.slice(0, 5)) {
    const q = pointForDoc(list, p.i);
    assert.ok(q);
    assert.equal(q!.x, p.x); assert.equal(q!.y, p.y); assert.equal(q!.z, p.z); assert.equal(q!.c, p.c);
  }
  const big: CorpusDoc[] = [];
  for (let i = 0; i < 3000; i++) big.push({ id: "big" + i, title: "T" + i, domain: "only" });
  const gb = buildGalaxy(big);
  assert.ok(gb.points.length < 3000, "must be sampled");
  const found = big.find((d) => !gb.points.some((p) => p.i === d.id))!;
  const q = pointForDoc(big, found.id);
  assert.ok(q && Number.isFinite(q.x) && q.c === 0);
});
test("searchDocs: title prefix beats substring, year and domain help, multi-word AND", () => {
  const list: CorpusDoc[] = [
    { id: "1", title: "Gut microbiome and obesity", domain: "nutrition", year: 2023 },
    { id: "2", title: "Obesity and the gut microbiome", domain: "nutrition", year: 2024 },
    { id: "3", title: "Single-cell atlas of the liver", domain: "single-cell-omics", year: 2021 },
    { id: "4", title: "Unrelated paper", domain: "other", year: 2020 },
  ];
  const hits = searchDocs(list, "gut", 10);
  assert.equal(hits.length, 2);
  assert.equal(hits[0].id, "1");
  assert.equal(searchDocs(list, "microbiome obesity").length, 2);
  assert.equal(searchDocs(list, "2024").some((h) => h.id === "2"), true);
  const domHits = searchDocs(list, "单细胞", 10, (d) => d === "single-cell-omics" ? "单细胞组学" : d);
  assert.equal(domHits.length, 1); assert.equal(domHits[0].id, "3");
});
test("shouldSearch: ≥1 CJK or ≥2 Latin/digits", () => {
  assert.equal(shouldSearch(""), false);
  assert.equal(shouldSearch(" a "), false);
  assert.equal(shouldSearch("ab"), true);
  assert.equal(shouldSearch("菌"), true);
  assert.equal(shouldSearch("20"), true);
  assert.equal(shouldSearch("-+"), false);
});
test("searchDocs: cached titles stay correct across queries and a replaced corpus", () => {
  const a: CorpusDoc[] = [{ id: "1", title: "CRISPR screens", domain: "x", year: 2022 }, { id: "2", title: "Gut flora", domain: "x" }];
  assert.equal(searchDocs(a, "crispr")[0].id, "1");
  assert.equal(searchDocs(a, "gut")[0].id, "2");
  const b: CorpusDoc[] = [{ id: "9", title: "CRISPR base editing", domain: "y" }];
  assert.deepEqual(searchDocs(b, "crispr").map((h) => h.id), ["9"]);
  assert.equal(searchDocs(a, "crispr 2022").length, 1);
});
test("flyMessage / galaxyInjectScript: payload round-trips and is injection-safe", () => {
  const list = docs(9);
  const p = pointForDoc(list, "p4")!;
  const m = flyMessage(p);
  assert.equal(m.type, "fly");
  if (m.type !== "fly") return;
  assert.equal(m.id, "p4"); assert.equal(m.c, p.c); assert.equal(m.x, p.x);
  const js = galaxyInjectScript({ ...m, t: "</script><b> x" });
  assert.ok(js.endsWith("true;"));
  assert.ok(!js.includes("<"));
  assert.ok(!js.includes(" "));
  let got: unknown = null;
  new Function("window", js)({ __galaxyMsg: (x: unknown) => { got = x; } });
  assert.equal((got as { t: string }).t, "</script><b> x");
  assert.doesNotThrow(() => new Function("window", galaxyInjectScript({ type: "reset" }))({}));
});
test("legendItems / paperMeta / paperQuestion / abstractOf", () => {
  const g = buildGalaxy(docs(30));
  const items = legendItems(g.clusters, (d) => d === "evidence" ? "循证证据" : d);
  assert.equal(items.length, 3);
  assert.deepEqual(items.map((i) => i.c), [0, 1, 2]);
  assert.equal(items.reduce((s, i) => s + i.count, 0), 30);
  assert.equal(items.find((i) => i.domain === "evidence")!.label, "循证证据");
  assert.equal(items[0].color, g.clusters[0].color);
  assert.equal(paperMeta("单细胞组学", 2023), "单细胞组学 · 2023");
  assert.equal(paperMeta("单细胞组学", null), "单细胞组学");
  assert.equal(paperMeta("", 2023), "2023");
  assert.ok(paperQuestion("  Gut   microbiome ").includes("《Gut microbiome》"));
  assert.equal(paperQuestion("  "), "");
  assert.equal(abstractOf([{ id: "a", title: "A", abstract: " hi " }], "a"), "hi");
  assert.equal(abstractOf([{ id: "a", title: "A" }], "a"), "");
  assert.equal(abstractOf([], "zz"), "");
});
test("buildGalaxyHtml: RN → page message handler covers fly/focus/reset/deselect/config", () => {
  const h = buildGalaxyHtml({ ...buildGalaxy(docs(12)), labels: {} });
  for (const k of ["__galaxyMsg", "'focus'", "'reset'", "'deselect'", "'config'", "tipOn", "topInset", "shownLabels"]) assert.ok(h.includes(k), k);
  const m = h.match(/<script>([\s\S]*?)<\/script>/);
  assert.doesNotThrow(() => new Function(m![1]));
});
test("relatedDocs: same-domain content similarity; constellationFor returns world coords", async () => {
  const { relatedDocs, constellationFor } = await import("../src/ui/galaxy.ts");
  const list: CorpusDoc[] = [
    { id: "t", title: "Gut microbiome and obesity", abstract: "microbiome obesity insulin resistance", domain: "nutrition" },
    { id: "a", title: "Gut microbiome in obesity", abstract: "obesity microbiome insulin", domain: "nutrition" },
    { id: "b", title: "Random geology paper", abstract: "rocks and minerals", domain: "nutrition" },
    { id: "c", title: "Gut microbiome and obesity", abstract: "microbiome obesity insulin resistance", domain: "other" },
  ];
  const rel = relatedDocs(list, "t", 5);
  assert.equal(rel.length, 1);
  assert.equal(rel[0].id, "a");
  assert.ok(rel[0].score > 0);
  const msg = constellationFor(list, "t", 5);
  assert.equal(msg.type, "constellation");
  if (msg.type === "constellation") {
    assert.equal(msg.links.length, 1);
    assert.equal(msg.links[0].id, "a");
    assert.ok(Number.isFinite(msg.links[0].x) && Number.isFinite(msg.links[0].y) && Number.isFinite(msg.links[0].z));
  }
  assert.deepEqual(relatedDocs(list, "nope"), []);
});
test("IncrementalRagIndex matches core RagIndex scoring", async () => {
  const { RagIndex } = await import("../src/core/retrieval.ts");
  const { IncrementalRagIndex } = await import("../src/logic/corpusIndex.ts");
  const list: CorpusDoc[] = [];
  for (let i = 0; i < 160; i++) list.push({ id: "d" + i, title: "Gut microbiome obesity " + (i % 7 === 0 ? "insulin" : "study" + i), abstract: "analysis of the microbiome and metabolism " + i, domain: i % 2 ? "nutrition" : "medicine", pool: ["hot", "warm", "archive"][i % 3] } as CorpusDoc);
  const a = new RagIndex(list);
  const b = new IncrementalRagIndex(list.length);
  for (const d of list) b.add(d);
  for (const q of ["gut microbiome", "obesity insulin", "metabolism"]) {
    const ra = a.search(q, null, 6), rb = b.search(q, null, 6);
    assert.deepEqual(rb.map((x) => [x.doc.id, Math.round(x.score * 1e6)]), ra.map((x) => [x.doc.id, Math.round(x.score * 1e6)]));
    assert.deepEqual(b.searchWithFallback(q, null, 6, 3).map((x) => x.doc.id), a.searchWithFallback(q, null, 6, 3).map((x) => x.doc.id));
  }
});
