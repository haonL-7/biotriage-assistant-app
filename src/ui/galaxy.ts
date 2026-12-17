// Galaxy layout, trimmed from context-labs/aella-data-explorer (MIT) `frontend/src/utils/layoutTransforms.ts`.
// Each domain is its own tilted 3D spiral galaxy; the galaxies sit on a ring in 3D space.
import type { CorpusDoc } from "../core/types.ts";

export interface Point3D { x: number; y: number; z: number; }

export interface TransformConfig {
  clusterIndex: number;
  totalClusters: number;
  pointIndex: number;
}

export interface Bounds { minX: number; maxX: number; minY: number; maxY: number; }

/** Trimmed port of aella's galaxyTransform (spiral arms, flattened galaxy). */
export function galaxyTransform(point: Point3D, config: TransformConfig, bounds: Bounds): Point3D {
  const nx = (point.x - bounds.minX) / (bounds.maxX - bounds.minX || 1);
  const ny = (point.y - bounds.minY) / (bounds.maxY - bounds.minY || 1);
  const armCount = Math.max(3, config.totalClusters);
  const armIndex = config.clusterIndex % armCount;
  const baseAngle = (armIndex / armCount) * 2 * Math.PI;
  const distanceFromCenter = 20 + nx * 80 + config.pointIndex * 0.02;
  const spiralAngle = baseAngle + distanceFromCenter * 0.15;
  const offsetAngle = (ny - 0.5) * 0.3;
  const offsetRadius = (ny - 0.5) * 10;
  const finalAngle = spiralAngle + offsetAngle;
  const finalRadius = distanceFromCenter + offsetRadius;
  const height = (point.z || 0) * 0.2 + (ny - 0.5) * 5;
  return { x: finalRadius * Math.cos(finalAngle), y: finalRadius * Math.sin(finalAngle), z: height };
}

export const GALAXY_COLORS = ["#7FB3FF", "#F2C14E", "#8EE6C8", "#FF9D7A", "#C79BFF", "#6FD3E8", "#F7A8D8", "#B9D36A", "#FFD166", "#9FB4CC"];

export interface GalaxyCluster { domain: string; count: number; color: string; cx: number; cy: number; cz: number; radius: number; tiltX: number; tiltZ: number; arms: number; }

export interface GalaxyPoint {
  x: number; y: number; z: number;
  c: number;      // cluster index
  i: string;      // doc id
  t: string;      // title
  yr?: number;    // publication year
}

export interface GalaxyData { clusters: GalaxyCluster[]; points: GalaxyPoint[]; }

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

/** Build one 3D galaxy per domain (galaxies arranged on a ring), one point per paper. */
export function buildGalaxy(docs: CorpusDoc[]): GalaxyData {
  const counts = new Map<string, number>();
  for (const d of docs) {
    const dom = String(d.domain ?? "other");
    counts.set(dom, (counts.get(dom) ?? 0) + 1);
  }
  const order = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const n = order.length;
  const maxCount = Math.max(1, ...order.map(([, c]) => c));
  const RING = n > 1 ? 300 : 0;
  const clusters: GalaxyCluster[] = order.map(([domain, count], i) => {
    const rnd = mulberry32(hashStr(domain));
    const ang = (i / Math.max(1, n)) * Math.PI * 2 + 0.4;
    const size = 0.55 + 0.45 * Math.sqrt(count / maxCount);
    return {
      domain, count,
      color: GALAXY_COLORS[i % GALAXY_COLORS.length],
      cx: Math.cos(ang) * RING * (0.85 + rnd() * 0.25),
      cy: Math.sin(ang) * RING * (0.85 + rnd() * 0.25),
      cz: (rnd() - 0.5) * 140,
      radius: 70 * size,
      tiltX: (rnd() - 0.5) * 1.3,
      tiltZ: (rnd() - 0.5) * 1.1,
      arms: 3 + (i % 2),
    };
  });
  const clusterIndex = new Map(order.map(([domain], i) => [domain, i] as [string, number]));
  const perCluster = new Map<string, number>();
  const STEP = 1;
  const bounds: Bounds = { minX: 0, maxX: 100, minY: 0, maxY: 100 };
  const points: GalaxyPoint[] = [];
  for (const d of docs) {
    const dom = String(d.domain ?? "other");
    const ci = clusterIndex.get(dom) ?? 0;
    const cl = clusters[ci];
    const pi = perCluster.get(dom) ?? 0;
    perCluster.set(dom, pi + 1);
    const step = Math.max(1, Math.ceil(cl.count / 420));
    if (pi % step !== 0) continue;
    const rnd = mulberry32(hashStr(String(d.id)));
    const p = { x: rnd() * 100, y: rnd() * 100, z: (rnd() - 0.5) * 50 };
    // Local galaxy coords: aella's galaxyTransform, 4 spiral arms per domain-galaxy, scaled by galaxy radius.
    const local = galaxyTransform(p, { clusterIndex: ci, totalClusters: 4, pointIndex: pi }, bounds);
    const scale = cl.radius / 100;
    let x = local.x * scale, y = local.y * scale, z = local.z * scale * 2.2;
    // Tilt the local galaxy (Z then X) and translate it to its ring position.
    const cz = Math.cos(cl.tiltZ), sz = Math.sin(cl.tiltZ);
    const x2 = x * cz - y * sz, y2 = x * sz + y * cz;
    const cx = Math.cos(cl.tiltX), sx = Math.sin(cl.tiltX);
    const y3 = y2 * cx - z * sx, z3 = y2 * sx + z * cx;
    points.push({
      x: Math.round((x2 + cl.cx) * 100) / 100, y: Math.round((y3 + cl.cy) * 100) / 100, z: Math.round((z3 + cl.cz) * 100) / 100,
      c: ci, i: String(d.id), t: String(d.title ?? d.id),
      yr: typeof d.year === "number" ? d.year : undefined,
    });
  }
  return { clusters, points };
}
