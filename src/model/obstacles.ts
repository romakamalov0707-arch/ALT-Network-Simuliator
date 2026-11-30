// Кедергі жазықтықтары және сәуле–жазықтық қиылысуы (ТЗ 1.3, 4.3).
// Python эталонының алгоритмі сақталған: бір типтегі, бір осьтегі, бір координатадағы
// жазықтықтар топқа біріктіріледі және бір өтуде бір рет есептеледі.
import type { Campus, Grid, ObstacleType, Plane } from './types';
import { floorList, floorRect } from './geometry';

export const EPS_U = 1e-7;
export const EPS_AXIS = 1e-8;

export function generatePlanes(campus: Campus): Plane[] {
  const planes: Plane[] = [];
  const plane = (axis: 0 | 1 | 2, value: number, lo1: number, hi1: number, lo2: number, hi2: number, type: ObstacleType) =>
    planes.push({ axis, value, lo1, hi1, lo2, hi2, type });
  const volume = (x: number, y: number, w: number, h: number, zlo: number, zhi: number, type: ObstacleType) => {
    for (const X of [x, x + w]) plane(0, X, y, y + h, zlo, zhi, type);
    for (const Y of [y, y + h]) plane(1, Y, x, x + w, zlo, zhi, type);
  };
  const half = campus.corridorWidth_m / 2;
  for (const b of campus.buildings) {
    const hf = b.heightFloor_m;
    volume(b.x, b.y, b.w, b.h, 0, hf * b.floors, 0);
    for (let k = 1; k <= b.floors; k++) plane(2, hf * k, b.x, b.x + b.w, b.y, b.y + b.h, 2);
    if (b.basement) {
      const r = floorRect(b, 0);
      volume(r.x, r.y, r.w, r.h, -hf, 0, 3);
      plane(2, 0, r.x, r.x + r.w, r.y, r.y + r.h, 2);
    }
    for (const k of floorList(b)) {
      const r = floorRect(b, k);
      const zl = hf * (k - 1), zh = zl + hf;
      if (r.w >= r.h) {
        const mid = r.y + r.h / 2;
        for (const Y of [mid - half, mid + half]) plane(1, Y, r.x, r.x + r.w, zl, zh, 1);
        for (const frac of campus.partitionFractions)
          for (const [l, rr] of [[r.y, mid - half], [mid + half, r.y + r.h]]) plane(0, r.x + r.w * frac, l, rr, zl, zh, 1);
      } else {
        const mid = r.x + r.w / 2;
        for (const X of [mid - half, mid + half]) plane(0, X, r.y, r.y + r.h, zl, zh, 1);
        for (const frac of campus.partitionFractions)
          for (const [l, rr] of [[r.x, mid - half], [mid + half, r.x + r.w]]) plane(1, r.y + r.h * frac, l, rr, zl, zh, 1);
      }
    }
  }
  return planes;
}

export interface PlaneGroup {
  axis: 0 | 1 | 2;
  value: number;
  type: ObstacleType;
  ranges: Float64Array; // [lo1,hi1,lo2,hi2]*
  bb: [number, number, number, number];
}

export interface ObstacleIndex {
  groups: PlaneGroup[];
  byAxis: PlaneGroup[][]; // мәні бойынша сұрыпталған
  values: Float64Array[];
}

export function buildObstacleIndex(planes: Plane[]): ObstacleIndex {
  const map = new Map<string, Plane[]>();
  for (const p of planes) {
    const k = `${p.axis}|${p.value}|${p.type}`;
    let arr = map.get(k);
    if (!arr) { arr = []; map.set(k, arr); }
    arr.push(p);
  }
  const groups: PlaneGroup[] = [];
  for (const arr of map.values()) {
    const ranges = new Float64Array(arr.length * 4);
    const bb: [number, number, number, number] = [Infinity, -Infinity, Infinity, -Infinity];
    arr.forEach((p, i) => {
      ranges[i * 4] = p.lo1; ranges[i * 4 + 1] = p.hi1; ranges[i * 4 + 2] = p.lo2; ranges[i * 4 + 3] = p.hi2;
      bb[0] = Math.min(bb[0], p.lo1); bb[1] = Math.max(bb[1], p.hi1); bb[2] = Math.min(bb[2], p.lo2); bb[3] = Math.max(bb[3], p.hi2);
    });
    groups.push({ axis: arr[0].axis, value: arr[0].value, type: arr[0].type, ranges, bb });
  }
  const byAxis: PlaneGroup[][] = [[], [], []];
  for (const g of groups) byAxis[g.axis].push(g);
  for (const a of byAxis) a.sort((p, q) => p.value - q.value);
  return { groups, byAxis, values: byAxis.map(a => Float64Array.from(a.map(g => g.value))) };
}

function lowerBound(arr: Float64Array, v: number): number {
  let lo = 0, hi = arr.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m] < v) lo = m + 1; else hi = m; }
  return lo;
}

const OTHER: [number, number][] = [[1, 2], [0, 2], [0, 1]];

export interface Hit { u: number; type: ObstacleType; axis: number; x: number; y: number; z: number }

/**
 * A→P кесіндісі үшін кедергілер санын есептейді. counts[type] += 1 әр топқа.
 * hits берілсе, әр қиылысу тізімге жазылады.
 */
export function segmentCounts(
  idx: ObstacleIndex, a: ArrayLike<number>, p: ArrayLike<number>, counts: Uint8Array | number[], off: number, hits?: Hit[],
): void {
  for (let axis = 0; axis < 3; axis++) {
    const aA = a[axis], pA = p[axis];
    const d = pA - aA;
    if (d === 0) continue;
    const lo = Math.min(aA, pA) - 1e-6, hi = Math.max(aA, pA) + 1e-6;
    const vals = idx.values[axis];
    const groups = idx.byAxis[axis];
    const [i, j] = OTHER[axis];
    const ai = a[i], aj = a[j], Di = p[i] - ai, Dj = p[j] - aj;
    for (let g = lowerBound(vals, lo); g < vals.length && vals[g] <= hi; g++) {
      const G = groups[g];
      if (Math.abs(G.value - aA) < EPS_AXIS) continue;
      const u = (G.value - aA) / d;
      if (!(u > EPS_U && u < 1 - EPS_U)) continue;
      const V = ai + u * Di, T = aj + u * Dj;
      const bb = G.bb;
      if (V < bb[0] || V >= bb[1] || T < bb[2] || T >= bb[3]) continue;
      const r = G.ranges;
      let hit = false;
      for (let k = 0; k < r.length; k += 4) {
        if (V >= r[k] && V < r[k + 1] && T >= r[k + 2] && T < r[k + 3]) { hit = true; break; }
      }
      if (hit) {
        counts[off + G.type]++;
        if (hits) {
          const pt = [0, 0, 0];
          pt[axis] = G.value; pt[i] = V; pt[j] = T;
          hits.push({ u, type: G.type, axis, x: pt[0], y: pt[1], z: pt[2] });
        }
      }
    }
  }
}

export interface PathData { dist: Float64Array; counts: Uint8Array }

/** Бір антенна орнынан барлық тор нүктелеріне жол (Python path() баламасы). */
export function pathToGrid(idx: ObstacleIndex, grid: Grid, ax: number, ay: number, az: number, minDistance_m: number): PathData {
  const n = grid.n;
  const dist = new Float64Array(n);
  const counts = new Uint8Array(n * 4);
  const a = [ax, ay, az];
  const p = [0, 0, 0];
  for (let k = 0; k < n; k++) {
    p[0] = grid.x[k]; p[1] = grid.y[k]; p[2] = grid.z[k];
    const dx = p[0] - ax, dy = p[1] - ay, dz = p[2] - az;
    dist[k] = Math.max(Math.sqrt(dx * dx + dy * dy + dz * dz), minDistance_m);
    segmentCounts(idx, a, p, counts, k * 4);
  }
  return { dist, counts };
}

export function tracePath(idx: ObstacleIndex, a: [number, number, number], p: [number, number, number]): { counts: number[]; hits: Hit[] } {
  const counts = [0, 0, 0, 0];
  const hits: Hit[] = [];
  segmentCounts(idx, a, p, counts, 0, hits);
  hits.sort((h1, h2) => h1.u - h2.u);
  return { counts, hits };
}
