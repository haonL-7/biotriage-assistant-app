// Deterministic star-map layout for the corpus domain breakdown (pure, node-testable).

export interface DomainCount { domain: string; count: number; }
export interface Star { x: number; y: number; s: number; o: number; }
export interface Box { x: number; y: number; w: number; h: number; }
export interface Cluster {
  domain: string;
  count: number;
  cx: number;
  cy: number;
  r: number;
  cell: Box;
  label: Box;
  stars: Star[];
}
export interface Dust { x: number; y: number; s: number; o: number; }
export interface Link { x: number; y: number; len: number; deg: number; }
export interface ConstellationLayout {
  width: number;
  height: number;
  clusters: Cluster[];
  dust: Dust[];
  links: Link[];
}
export interface LayoutOptions {
  /** Stars drawn per paper (default 1: one star = one paper). */
  starsPerPaper?: number;
}

const GOLDEN_ANGLE = (137.508 * Math.PI) / 180;
export const LABEL_H = 34;
const PAD = 6;
const STAR_MAX_HALF = 1.8;

/** FNV-1a 32-bit hash of a string. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Row pattern for n clusters: narrow screens alternate 3/2, wide screens use 5 per row. */
export function constellationRows(width: number, n = 10): number[] {
  const per = width < 520 ? [3, 2] : [5];
  const rows: number[] = [];
  let left = Math.max(0, Math.round(n));
  for (let i = 0; left > 0; i++) {
    const take = Math.min(per[i % per.length], left);
    rows.push(take);
    left -= take;
  }
  return rows;
}

/** Position of a star relative to its cell's top-left corner (what the component renders). */
export function starRect(star: Star, cell: Box): { left: number; top: number; size: number } {
  return { left: star.x - cell.x - star.s / 2, top: star.y - cell.y - star.s / 2, size: star.s };
}

export function layoutConstellation(domains: DomainCount[], width: number, opts: LayoutOptions = {}): ConstellationLayout {
  const W = Math.max(0, Math.floor(width));
  const per = Math.max(1, Math.round(opts.starsPerPaper ?? 1));
  const seen = new Set<string>();
  const list = domains
    .filter((d) => Number.isFinite(d.count) && d.count >= 0)
    .filter((d) => { if (seen.has(d.domain)) return false; seen.add(d.domain); return true; })
    .sort((a, b) => b.count - a.count);
  const rows = constellationRows(W, list.length);
  const maxCols = W < 520 ? 3 : 5;
  const cellW = W / maxCols;
  const cellH = Math.min(140, Math.max(88, cellW * 0.95));
  const height = rows.length * cellH + PAD;
  const freeH = cellH - LABEL_H - 6;
  const maxCount = Math.max(1, ...list.map((d) => d.count));
  const jitterK = 0.25 / Math.sqrt(maxCount);
  // Largest radius such that a star (radius + jitter) never leaves the free band or the cell width.
  const hRoom = cellW * 0.47 - STAR_MAX_HALF;
  const vRoom = freeH / 2 - STAR_MAX_HALF - 5; // keep room for the selection ring
  const rMax = W > 0 ? Math.max(2, Math.min(hRoom, vRoom) / (1 + jitterK)) : 0;
  const k = rMax / Math.sqrt(maxCount);

  const clusters: Cluster[] = [];
  let idx = 0;
  for (let row = 0; row < rows.length; row++) {
    const colsInRow = rows[row];
    const rowOffset = ((maxCols - colsInRow) * cellW) / 2;
    for (let col = 0; col < colsInRow && idx < list.length; col++, idx++) {
      const d = list[idx];
      const rnd = mulberry32(hashString(d.domain));
      const cellX = rowOffset + col * cellW;
      const cellY = row * cellH;
      const r = k * Math.sqrt(Math.max(0, d.count));
      const jxMax = 0.02 * cellW;
      const jyMax = Math.max(0, freeH / 2 - r - 0.25 * k - STAR_MAX_HALF - 0.2);
      const jx = (rnd() * 2 - 1) * jxMax;
      const jy = (rnd() * 2 - 1) * Math.min(0.04 * cellH, jyMax);
      const cx = cellX + cellW / 2 + jx;
      const cy = cellY + freeH / 2 + jy;
      const theta0 = rnd() * Math.PI * 2;
      const count = Math.max(0, Math.round(d.count));
      const n = count * per;
      const stars: Star[] = [];
      for (let i = 0; i < n; i++) {
        const rho = k * Math.sqrt((i + 0.5) / per);
        const th = i * GOLDEN_ANGLE + theta0;
        const jitX = (rnd() * 2 - 1) * 0.25 * k;
        const jitY = (rnd() * 2 - 1) * 0.25 * k;
        const u = rnd();
        const bright = rnd() < 0.05;
        stars.push({
          x: cx + Math.cos(th) * rho + jitX,
          y: cy + Math.sin(th) * rho + jitY,
          s: bright ? 3.0 : 1.6 + 1.8 * u * u,
          o: bright ? 1.0 : 0.6 + 0.4 * rnd(),
        });
      }
      clusters.push({
        domain: String(d.domain),
        count,
        cx, cy, r,
        cell: { x: cellX, y: cellY, w: cellW, h: cellH },
        label: { x: cellX + 2, y: cellY + cellH - LABEL_H, w: cellW - 4, h: LABEL_H },
        stars,
      });
    }
  }

  // Background dust (deterministic), kept away from clusters and labels.
  const drnd = mulberry32(0xc0ffee);
  const dust: Dust[] = [];
  let guard = 0;
  while (dust.length < 48 && guard < 800 && W > 0) {
    guard++;
    const x = drnd() * W;
    const y = drnd() * height;
    if (clusters.some((c) => Math.hypot(x - c.cx, y - c.cy) < c.r + 6)) continue;
    if (clusters.some((c) => x >= c.label.x && x <= c.label.x + c.label.w && y >= c.label.y && y <= c.label.y + c.label.h)) continue;
    dust.push({ x, y, s: 0.8 + 0.4 * drnd(), o: 0.12 + 0.18 * drnd() });
  }

  // Links connecting cluster cores in rank order (midpoint + rotation convention).
  const links: Link[] = [];
  for (let i = 1; i < clusters.length; i++) {
    const a = clusters[i - 1];
    const b = clusters[i];
    if (Math.abs(a.cell.y - b.cell.y) > 1) continue; // only link clusters within the same row
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    links.push({ x: (a.cx + b.cx) / 2, y: (a.cy + b.cy) / 2, len: Math.hypot(dx, dy), deg: (Math.atan2(dy, dx) * 180) / Math.PI });
  }

  return { width: W, height, clusters, dust, links };
}

export function boxesIntersect(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}
