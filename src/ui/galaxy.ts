// Galaxy layout — trimmed from context-labs/aella-data-explorer (MIT) `frontend/src/utils/layoutTransforms.ts`.
// One tilted 3D spiral galaxy per domain, arranged on a ring in 3D space.
// Shares the coordinate transform with the embedded canvas viewer (`galaxyHtml.ts`) and the RN search (`searchDocs`).
import type { CorpusDoc } from "../core/types.ts";

export interface Point3D { x: number; y: number; z: number; }

export interface TransformConfig {
  clusterIndex: number;
  totalClusters: number;
  pointIndex: number;
  /** Total papers in the galaxy (keeps large galaxies compact: seq term is normalised by it). */
  pointCount?: number;
}

export interface Bounds { minX: number; maxX: number; minY: number; maxY: number; }

/** Trimmed port of aella's galaxyTransform (spiral arms, flattened galaxy; pointIndex term normalised). */
export function galaxyTransform(point: Point3D, config: TransformConfig, bounds: Bounds): Point3D {
  const nx = (point.x - bounds.minX) / (bounds.maxX - bounds.minX || 1);
  const ny = (point.y - bounds.minY) / (bounds.maxY - bounds.minY || 1);
  const armCount = Math.max(3, config.totalClusters);
  const armIndex = config.clusterIndex % armCount;
  const baseAngle = (armIndex / armCount) * 2 * Math.PI;
  const seq = config.pointCount && config.pointCount > 0 ? (config.pointIndex / config.pointCount) * 6 : config.pointIndex * 0.02;
  const distanceFromCenter = 20 + nx * 80 + seq;
  const spiralAngle = baseAngle + distanceFromCenter * 0.15;
  const offsetAngle = (ny - 0.5) * 0.3;
  const offsetRadius = (ny - 0.5) * 10;
  const finalAngle = spiralAngle + offsetAngle;
  const finalRadius = distanceFromCenter + offsetRadius;
  const height = (point.z || 0) * 0.2 + (ny - 0.5) * 5;
  return { x: finalRadius * Math.cos(finalAngle), y: finalRadius * Math.sin(finalAngle), z: height };
}

/** Low-saturation 18-colour ring (adjacent neighbours differ in hue); gold is reserved for interaction. */
export const GALAXY_COLORS = [
  "#9DB8D9", "#7FA6CF", "#B7C8DE", "#8DB3C7", "#A3AEDB", "#C3D3E6", "#8FB5B0", "#B4C0CF",
];

export function galaxyColor(i: number): string {
  return i < GALAXY_COLORS.length ? GALAXY_COLORS[i] : "hsl(" + (((i * 137.508) % 360).toFixed(1)) + ", 28%, 72%)";
}

export function mixHex(a: string, b: string, t: number): string {
  const pa = /^#([0-9a-f]{6})$/i.exec(a), pb = /^#([0-9a-f]{6})$/i.exec(b);
  if (!pa || !pb) return a;
  const A = parseInt(pa[1], 16), B = parseInt(pb[1], 16);
  const ch = (sh: number) => Math.round((((A >> sh) & 255) * (1 - t)) + (((B >> sh) & 255) * t));
  return "#" + [ch(16), ch(8), ch(0)].map((v) => v.toString(16).padStart(2, "0")).join("");
}

export interface GalaxyCluster {
  domain: string; count: number;
  color: string; core: string; edge: string;
  cx: number; cy: number; cz: number;
  radius: number; tiltX: number; tiltZ: number; arms: number;
}

export interface GalaxyPoint {
  x: number; y: number; z: number;
  c: number;       // cluster index
  i: string;       // doc id
  t: string;       // title
  yr?: number;     // publication year
  d?: number;      // 1 = decorative arm star (not clickable)
  m: number;       // brightness tier 0 dim · 1 mid · 2 bright
  k: number;       // normalised radius in its galaxy (0 centre … 1 edge)
}

export interface GalaxyData { clusters: GalaxyCluster[]; points: GalaxyPoint[]; total: number; }

function hashStr(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX_PAPERS = 6000;
const DECO_PER_GALAXY = 100;
const MAX_POINTS = 8000;
const FALLBACK_BOUNDS: Bounds = { minX: 0, maxX: 100, minY: 0, maxY: 100 };

function computeCluster(domain: string, count: number, i: number, n: number, maxCount: number): GalaxyCluster {
  const rnd = mulberry32(hashStr(domain));
  // Sunflower disk: spreads the galaxies over the whole canvas instead of crowding a ring.
  const ang = i * 2.399963229728653 + 0.4;
  const spread = n > 1 ? 320 * Math.sqrt((i + 0.5) / n) : 0;
  const size = 0.55 + 0.45 * Math.sqrt(count / maxCount);
  const color = galaxyColor(i);
  const radius = 78 * size;
  const tiltX = (rnd() - 0.5) * 1.3;
  const tiltZ = (rnd() - 0.5) * 1.1;
  return {
    domain, count, color,
    core: mixHex(color, "#FFF4DC", 0.65),
    edge: mixHex(color, "#6F8FB8", 0.35),
    cx: Math.cos(ang) * spread * (0.9 + rnd() * 0.15),
    cy: Math.sin(ang) * spread * (0.9 + rnd() * 0.15),
    cz: (rnd() - 0.5) * 120,
    radius, tiltX, tiltZ, arms: 3 + (i % 2),
  };
}

/** Deterministic world position of a single paper in its domain galaxy (works for unsampled papers too). */
function pointFromDoc(doc: CorpusDoc, pi: number, ci: number, cl: GalaxyCluster): GalaxyPoint {
  const id = String(doc.id);
  const rnd = mulberry32(hashStr(id));
  const p = { x: rnd() * 100, y: rnd() * 100, z: (rnd() - 0.5) * 50 };
  const local = galaxyTransform(p, { clusterIndex: ci, totalClusters: 4, pointIndex: pi, pointCount: cl.count }, FALLBACK_BOUNDS);
  const scale = cl.radius / 100;
  const x = local.x * scale, y = local.y * scale, z = local.z * scale * 2.2;
  const cz = Math.cos(cl.tiltZ), sz = Math.sin(cl.tiltZ);
  const x2 = x * cz - y * sz, y2 = x * sz + y * cz;
  const cx = Math.cos(cl.tiltX), sx = Math.sin(cl.tiltX);
  const y3 = y2 * cx - z * sx, z3 = y2 * sx + z * cx;
  const brnd = mulberry32(hashStr(id + "|m"));
  const u = brnd();
  const m = u < 0.03 ? 2 : u < 0.15 ? 1 : 0;
  const k = Math.max(0, Math.min(1, Math.hypot(local.x, local.y) / 100));
  return {
    x: Math.round((x2 + cl.cx) * 100) / 100, y: Math.round((y3 + cl.cy) * 100) / 100, z: Math.round((z3 + cl.cz) * 100) / 100,
    c: ci, i: id, t: String(doc.title ?? id),
    yr: typeof doc.year === "number" ? doc.year : undefined,
    m, k,
  };
}

/** Build the galaxy from the current corpus docs (clusters = domains sorted by count, sampled to ≤ 8000 points). */
export function buildGalaxy(docs: CorpusDoc[]): GalaxyData {
  const counts = new Map<string, number>();
  for (const d of docs) {
    const dom = String(d.domain ?? "other");
    counts.set(dom, (counts.get(dom) ?? 0) + 1);
  }
  const order = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const n = order.length;
  const maxCount = Math.max(1, ...order.map(([, c]) => c));
  const clusters = order.map(([domain, count], i) => computeCluster(domain, count, i, n, maxCount));
  const clusterIndex = new Map(order.map(([domain], i) => [domain, i] as [string, number]));
  const perCluster = new Map<string, number>();
  const total = Math.max(1, docs.length);
  const points: GalaxyPoint[] = [];
  for (const d of docs) {
    const dom = String(d.domain ?? "other");
    const ci = clusterIndex.get(dom) ?? 0;
    const cl = clusters[ci];
    const pi = perCluster.get(dom) ?? 0;
    perCluster.set(dom, pi + 1);
    const cap = Math.round(Math.min(550, Math.max(50, (MAX_PAPERS * cl.count) / total)));
    const step = Math.max(1, Math.ceil(cl.count / cap));
    if (pi % step !== 0) continue;
    points.push(pointFromDoc(d, pi, ci, cl));
  }
  // decorative arm stars (not papers, not clickable) so even small galaxies read as spirals
  for (let ci = 0; ci < clusters.length; ci++) {
    const cl = clusters[ci];
    const drnd = mulberry32(hashStr(cl.domain + "|deco|"));
    for (let k = 0; k < DECO_PER_GALAXY; k++) {
      const p = { x: drnd() * 100, y: drnd() * 100, z: (drnd() - 0.5) * 50 };
      const local = galaxyTransform(p, { clusterIndex: ci, totalClusters: 4, pointIndex: k, pointCount: DECO_PER_GALAXY }, FALLBACK_BOUNDS);
      const sc = cl.radius / 100;
      const x = local.x * sc, y = local.y * sc, z = local.z * sc * 2.2;
      const cz = Math.cos(cl.tiltZ), sz = Math.sin(cl.tiltZ);
      const x2 = x * cz - y * sz, y2 = x * sz + y * cz;
      const cx = Math.cos(cl.tiltX), sx = Math.sin(cl.tiltX);
      points.push({ x: Math.round((x2 + cl.cx) * 100) / 100, y: Math.round((y2 * cx - z * sx + cl.cy) * 100) / 100, z: Math.round((y2 * sx + z * cx + cl.cz) * 100) / 100, c: ci, i: "deco-" + ci + "-" + k, t: "", m: 0, k: 0.6, d: 1 });
    }
  }
  return { clusters, points, total: docs.length };
}

/** World position of one specific doc (even if sampling dropped it) — used by the search → fly flow. */
export function pointForDoc(docs: CorpusDoc[], docId: string): GalaxyPoint | null {
  const counts = new Map<string, number>();
  for (const d of docs) { const dom = String(d.domain ?? "other"); counts.set(dom, (counts.get(dom) ?? 0) + 1); }
  const order = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const n = order.length;
  const maxCount = Math.max(1, ...order.map(([, c]) => c));
  const ciOf = new Map(order.map(([domain], i) => [domain, i] as [string, number]));
  const per = new Map<string, number>();
  for (const d of docs) {
    const dom = String(d.domain ?? "other");
    const pi = per.get(dom) ?? 0;
    per.set(dom, pi + 1);
    if (String(d.id) !== docId) continue;
    const ci = ciOf.get(dom) ?? 0;
    const cl = computeCluster(order[ci][0], order[ci][1], ci, n, maxCount);
    return pointFromDoc(d, pi, ci, cl);
  }
  return null;
}

export interface SearchHit { id: string; title: string; domain: string; year?: number; score: number; }

function norm(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}]+/gu, " ").replace(/\s+/g, " ").trim();
}

/** Title/domain/year search over the full corpus; multi-word AND, prefix > word-start > substring scoring. */
export function searchDocs(docs: CorpusDoc[], query: string, limit = 20, domainLabelOf?: (d: string) => string): SearchHit[] {
  const terms = norm(query).split(" ").filter(Boolean);
  if (!terms.length) return [];
  const hits: SearchHit[] = [];
  for (const d of docs) {
    const title = norm(String(d.title ?? ""));
    if (!title) continue;
    const dom = String(d.domain ?? "other");
    const domText = norm(domainLabelOf ? domainLabelOf(dom) : dom);
    const yr = typeof d.year === "number" ? d.year : undefined;
    let score = 0, ok = true;
    for (const t of terms) {
      if (/^\d{4}$/.test(t) && yr === Number(t)) { score += 5; continue; }
      const idx = title.indexOf(t);
      if (idx >= 0) { score += idx === 0 ? 10 : (idx === 0 || /\s/.test(title[idx - 1]) ? 6 : 3) + (d.title && String(d.title).toLowerCase().startsWith(t) ? 4 : 0); }
      else if (domText.includes(t)) score += 2;
      else { ok = false; break; }
    }
    if (!ok) continue;
    hits.push({ id: String(d.id), title: String(d.title ?? d.id), domain: dom, year: yr, score: score + (yr ? yr / 10000 : 0) });
  }
  hits.sort((a, b) => b.score - a.score || (b.year ?? 0) - (a.year ?? 0));
  return hits.slice(0, limit);
}
