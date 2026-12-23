// Galaxy layout — trimmed from context-labs/aella-data-explorer (MIT) `frontend/src/utils/layoutTransforms.ts`.
// Each domain is a tilted 3D galaxy; galaxies are spread through a 3D shell (bold z spread).
// Shares the coordinate transform with the embedded canvas viewer (`galaxyHtml.ts`) and the RN search (`searchDocs`).
import type { CorpusDoc } from "../core/types.ts";
import { getLang } from "./lang.ts";

export interface Point3D { x: number; y: number; z: number; }

export interface TransformConfig {
  clusterIndex: number;
  totalClusters: number;
  pointIndex: number;
  pointCount?: number;
}

export interface Bounds { minX: number; maxX: number; minY: number; maxY: number; }

/** Trimmed port of aella's galaxyTransform (kept for the spiral-arm maths / tests). */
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

/** Low-saturation cool palette; gold is reserved for interaction states. */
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

const MAX_PAPERS = 3400;
const DECO_PER_GALAXY = 64;

function computeCluster(domain: string, count: number, i: number, n: number, maxCount: number): GalaxyCluster {
  const rnd = mulberry32(hashStr(domain));
  // Fibonacci shell: bold 3D spread (x, y and a deep z axis), radius varying per galaxy.
  const R3 = n > 1 ? 1000 : 0; // field galaxies 3.3x farther apart than the original 300
  const yy = n > 1 ? 1 - ((i + 0.5) * 2) / n : 0;
  const rr = Math.sqrt(Math.max(0, 1 - yy * yy));
  const th = i * 2.399963229728653 + 0.4;
  const depth = 0.78 + rnd() * 0.42;
  const size = 0.5 + 0.5 * Math.sqrt(count / maxCount);
  const color = galaxyColor(i);
  const radius = 78 * size;
  const tiltX = (rnd() - 0.5) * 2.3;
  const tiltZ = (rnd() - 0.5) * 2.8;
  return {
    domain, count, color,
    core: mixHex(color, "#FFF4DC", 0.65),
    edge: mixHex(color, "#6F8FB8", 0.35),
    cx: Math.cos(th) * rr * R3 * depth,
    cy: yy * R3 * depth * 0.95,
    cz: Math.sin(th) * rr * R3 * depth * 1.45,
    radius, tiltX, tiltZ, arms: 2 + (i % 3),
  };
}

/** Organic 3D galaxy: thick stellar disc with loose density-wave arms, a spherical bulge and scattered halo stars. */
function localOf(u1: number, u2: number, u3: number, u4: number, cl: GalaxyCluster): Point3D {
  const R = 100;
  if (u4 < 0.16) {
    // Bulge: spherical, dense center
    const r = R * 0.26 * Math.cbrt(u1);
    const ct = 2 * u2 - 1; const st = Math.sqrt(Math.max(0, 1 - ct * ct)); const ph = u3 * Math.PI * 2;
    return { x: r * st * Math.cos(ph), y: r * st * Math.sin(ph), z: r * ct * 1.05 };
  }
  if (u4 < 0.34) {
    // Halo: far, flattened sphere of old stars
    const r = R * (0.34 + 0.64 * Math.pow(u1, 0.5));
    const ct = 2 * u2 - 1; const st = Math.sqrt(Math.max(0, 1 - ct * ct)); const ph = u3 * Math.PI * 2;
    return { x: r * st * Math.cos(ph), y: r * st * Math.sin(ph), z: r * ct * 0.62 };
  }
  const field = u4 < 0.62;
  let r: number, th: number;
  if (field) {
    r = R * Math.pow(u1, 0.55);
    th = u2 * Math.PI * 2;
  } else {
    const arm = Math.min(cl.arms - 1, Math.floor(u3 * cl.arms));
    r = R * Math.pow(u1, 0.62);
    const wind = 0.95; // total winding along the arm — a loose sweep, not a coil
    const spread = 0.5 + 0.75 * (r / R);
    th = (arm / cl.arms) * Math.PI * 2 + wind * (r / R) + (u2 - 0.5) * spread;
  }
  // Thick disc with a swelling bulge — enough volume that a galaxy reads as 3D, not a flat plate
  const z = (u3 - 0.5) * 2 * (15 + 36 * Math.exp(-r / (R * 0.34)));
  return { x: Math.cos(th) * r, y: Math.sin(th) * r, z };
}

/** Deterministic world position of a single paper in its domain galaxy (works for unsampled papers too). */
function pointFromDoc(doc: CorpusDoc, pi: number, ci: number, cl: GalaxyCluster): GalaxyPoint {
  const id = String(doc.id);
  const rnd = mulberry32(hashStr(id));
  const local = localOf(rnd(), rnd(), rnd(), rnd(), cl);
  const scale = cl.radius / 100;
  const x = local.x * scale, y = local.y * scale, z = local.z * scale;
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
  // decorative arm stars (not papers, not clickable) so even small galaxies read as galaxies
  for (let ci = 0; ci < clusters.length; ci++) {
    const cl = clusters[ci];
    const drnd = mulberry32(hashStr(cl.domain + "|deco"));
    for (let k = 0; k < DECO_PER_GALAXY; k++) {
      const local = localOf(drnd(), drnd(), drnd(), drnd(), cl);
      const scale = cl.radius / 100;
      const x = local.x * scale, y = local.y * scale, z = local.z * scale;
      const cz = Math.cos(cl.tiltZ), sz = Math.sin(cl.tiltZ);
      const x2 = x * cz - y * sz, y2 = x * sz + y * cz;
      const cx = Math.cos(cl.tiltX), sx = Math.sin(cl.tiltX);
      points.push({
        x: Math.round((x2 + cl.cx) * 100) / 100, y: Math.round((y2 * cx - z * sx + cl.cy) * 100) / 100,
        z: Math.round((y2 * sx + z * cx + cl.cz) * 100) / 100,
        c: ci, i: "deco-" + ci + "-" + k, t: "", m: 0, k: 0.6, d: 1,
      });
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

// Normalised titles are cached per docs array (30k titles × NFKC/regex per keystroke is the hot path).
const titleCache = new WeakMap<CorpusDoc[], string[]>();
function normTitles(docs: CorpusDoc[]): string[] {
  let t = titleCache.get(docs);
  if (!t || t.length !== docs.length) { t = docs.map((d) => norm(String(d.title ?? ""))); titleCache.set(docs, t); }
  return t;
}

/** Title/domain/year search over the full corpus; multi-word AND, prefix > word-start > substring scoring. */
export function searchDocs(docs: CorpusDoc[], query: string, limit = 20, domainLabelOf?: (d: string) => string): SearchHit[] {
  const terms = norm(query).split(" ").filter(Boolean);
  if (!terms.length) return [];
  const hits: SearchHit[] = [];
  const titles = normTitles(docs);
  const domNorm = new Map<string, string>();
  for (let di = 0; di < docs.length; di++) {
    const d = docs[di];
    const title = titles[di];
    if (!title) continue;
    const dom = String(d.domain ?? "other");
    let domText = domNorm.get(dom);
    if (domText === undefined) { domText = norm(domainLabelOf ? domainLabelOf(dom) : dom); domNorm.set(dom, domText); }
    const yr = typeof d.year === "number" ? d.year : undefined;
    let score = 0, ok = true;
    for (const t of terms) {
      if (/^\d{4}$/.test(t) && yr === Number(t)) { score += 5; continue; }
      const idx = title.indexOf(t);
      if (idx >= 0) { score += idx === 0 ? 10 : (/\s/.test(title[idx - 1]) ? 6 : 3); }
      else if (domText.includes(t)) score += 2;
      else { ok = false; break; }
    }
    if (!ok) continue;
    hits.push({ id: String(d.id), title: String(d.title ?? d.id), domain: dom, year: yr, score: score + (yr ? yr / 10000 : 0) });
  }
  hits.sort((a, b) => b.score - a.score || (b.year ?? 0) - (a.year ?? 0));
  return hits.slice(0, limit);
}

// ---------- 星图 Tab: RN ↔ page protocol + pure helpers (shared by Galaxy.tsx / Galaxy.web.tsx / GalaxyTab.tsx) ----------

export interface GalaxySelection { id: string; title: string; domain: string; year: number | null; }

/** RN → page. `focus` toggles (same c again = back to overview); `config` sets overlay insets and the in-canvas tip. */
export type GalaxyInMsg =
  | { type: "fly"; id: string; x: number; y: number; z: number; c: number; t: string; yr?: number }
  | { type: "focus"; c: number }
  | { type: "reset" }
  | { type: "deselect" }
  | { type: "config"; top?: number; bottom?: number; tip?: boolean }
  | { type: "constellation"; links: ConstellationStar[] }
  | { type: "pause"; on: boolean };

export interface GalaxyHandle { send(msg: GalaxyInMsg): void; }

export interface ConstellationStar { id: string; x: number; y: number; z: number; c: number; t: string; yr?: number; }

/** Search gate: ≥1 CJK character or ≥2 Latin letters/digits. */
export function shouldSearch(q: string): boolean {
  const s = q.trim();
  if (/[\u3400-\u9fff\uf900-\ufaff]/.test(s)) return true;
  return (s.match(/[\p{L}\p{N}]/gu) ?? []).length >= 2;
}

export function flyMessage(p: GalaxyPoint): GalaxyInMsg {
  return { type: "fly", id: p.i, x: p.x, y: p.y, z: p.z, c: p.c, t: p.t, yr: p.yr };
}

/** JS snippet for react-native-webview `injectJavaScript` (must end in `true;`). */
export function galaxyInjectScript(msg: GalaxyInMsg): string {
  const json = JSON.stringify(msg).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return "window.__galaxyMsg&&window.__galaxyMsg(" + json + ");true;";
}

export interface LegendItem { c: number; domain: string; label: string; count: number; color: string; }

export function legendItems(clusters: GalaxyCluster[], labelOf: (d: string) => string = (d) => d): LegendItem[] {
  return clusters.map((cl, c) => ({ c, domain: cl.domain, label: labelOf(cl.domain) || cl.domain, count: cl.count, color: cl.color }));
}

/** 「领域 · 年份」 */
export function paperMeta(domainText: string, year?: number | null): string {
  return [domainText, typeof year === "number" ? String(year) : ""].filter(Boolean).join(" · ");
}

/** Question sent to 问答 when the user taps「就此提问」 — the title keeps retrieval anchored on the paper. */
export function paperQuestion(title: string): string {
  const t = title.trim().replace(/\s+/g, " ");
  if (!t) return "";
  return getLang() === "en" ? "What is this paper about? " + t : "这篇论文讲了什么？《" + t + "》";
}

export function abstractOf(docs: CorpusDoc[], id: string): string {
  const d = docs.find((x) => String(x.id) === id);
  return String(d?.abstract ?? "").trim();
}

// ---------- related papers (constellation) ----------

const STOP = new Set(["that","this","with","from","were","have","been","into","their","there","these","those","which","using","used","were","also","such","than","then","they","them","more","most","some","other","among","between","through","however","while","within","without","based","study","studies","results","result","paper","analysis","significant","significantly","associated","association","compared","compared","higher","lower","increase","increased","decrease","decreased","effect","effects","data","were","showed","show","found","using"]);
function termsOf(text: string): string[] {
  const s = text.normalize("NFKC").toLowerCase();
  const out = new Set<string>();
  for (const m of s.matchAll(/[a-z][a-z0-9-]{3,}/g)) { const w = m[0]; if (!STOP.has(w)) out.add(w); }
  for (const m of s.matchAll(/[\u3400-\u9fff]+/g)) { const run = m[0]; for (let i = 0; i + 1 < run.length; i++) out.add(run.slice(i, i + 2)); }
  return Array.from(out);
}

export interface RelatedPaper { id: string; title: string; domain: string; year?: number; score: number; }

/** Content-similar papers inside the same domain galaxy (IDF-weighted shared title/abstract terms) — used for constellation links. */
export function relatedDocs(docs: CorpusDoc[], id: string, limit = 6): RelatedPaper[] {
  const target = docs.find((d) => String(d.id) === id);
  if (!target) return [];
  const targetTerms = new Set(termsOf(String(target.title ?? "") + " " + String(target.abstract ?? "")));
  if (!targetTerms.size) return [];
  const dom = String(target.domain ?? "other");
  const cands: { doc: CorpusDoc; set: Set<string> }[] = [];
  const df = new Map<string, number>();
  for (const d of docs) {
    if (String(d.domain ?? "other") !== dom || String(d.id) === id) continue;
    const set = new Set(termsOf(String(d.title ?? "") + " " + String(d.abstract ?? "")));
    if (!set.size) continue;
    cands.push({ doc: d, set });
    for (const t of set) if (targetTerms.has(t)) df.set(t, (df.get(t) ?? 0) + 1);
  }
  if (!cands.length) return [];
  const N = cands.length;
  const out: RelatedPaper[] = [];
  for (const c of cands) {
    let score = 0, shared = 0;
    for (const t of c.set) {
      if (!targetTerms.has(t)) continue;
      shared++;
      score += Math.log(1 + N / Math.max(1, df.get(t) ?? N));
    }
    if (!shared) continue;
    const title = String(c.doc.title ?? "");
    const norm = score / Math.sqrt(c.set.size + 8) + (title && String(target.title ?? "").toLowerCase().slice(0, 24) === title.toLowerCase().slice(0, 24) ? 0.5 : 0);
    out.push({ id: String(c.doc.id), title: title || String(c.doc.id), domain: dom, year: typeof c.doc.year === "number" ? c.doc.year : undefined, score: norm });
  }
  out.sort((a, b) => b.score - a.score || (b.year ?? 0) - (a.year ?? 0));
  return out.slice(0, limit);
}

/** Build the constellation message for a selected paper: its related papers as world coordinates. */
export function constellationFor(docs: CorpusDoc[], id: string, limit = 6): GalaxyInMsg {
  const rel = relatedDocs(docs, id, limit);
  const links: ConstellationStar[] = [];
  for (const r of rel) {
    const p = pointForDoc(docs, r.id);
    if (p) links.push({ id: p.i, x: p.x, y: p.y, z: p.z, c: p.c, t: p.t, yr: p.yr });
  }
  return { type: "constellation", links };
}
