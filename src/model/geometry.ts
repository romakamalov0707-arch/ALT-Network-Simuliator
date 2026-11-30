// Кампус геометриясы және есептеу торы (ТЗ 1.2, 6.2).
import type { Building, Campus, FloorGridInfo, Grid, Rect } from './types';

export function floorRect(b: Building, floor: number): Rect {
  if (floor === 0 && b.basementRect) return b.basementRect;
  return { x: b.x, y: b.y, w: b.w, h: b.h };
}

export function floorList(b: Building): number[] {
  const out: number[] = [];
  for (let k = b.basement ? 0 : 1; k <= b.floors; k++) out.push(k);
  return out;
}

/** Еден белгісі: k=1..n → 3,5(k−1); жертөле k=0 → −3,5 м. */
export function floorZ_m(b: Building, floor: number): number {
  return b.heightFloor_m * (floor - 1);
}
export function ueZ_m(campus: Campus, b: Building, floor: number): number {
  return floorZ_m(b, floor) + campus.ueHeight_m;
}
export function dotZ_m(campus: Campus, b: Building, floor: number): number {
  return floorZ_m(b, floor) + campus.dotHeight_m;
}
export function roofHeight_m(b: Building): number {
  return b.heightFloor_m * b.floors;
}

/** np.arange(start, start+len, step) баламасы. */
function arange(start: number, len: number, step: number): number[] {
  const n = Math.ceil(len / step);
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(start + i * step);
  return out;
}

interface RawCell { x: number; y: number; dx: number; dy: number }

function rectCells(r: Rect, step: number): { cells: RawCell[]; nx: number; ny: number } {
  const xs = arange(r.x, r.w, step);
  const ys = arange(r.y, r.h, step);
  const cells: RawCell[] = [];
  for (const y of ys) {
    const dy = Math.min(step, r.y + r.h - y);
    for (const x of xs) {
      const dx = Math.min(step, r.x + r.w - x);
      cells.push({ x: x + dx / 2, y: y + dy / 2, dx, dy });
    }
  }
  return { cells, nx: xs.length, ny: ys.length };
}

export function insideFootprint(b: Building, x: number, y: number): boolean {
  return x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
}

function overlap1(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

export function footprintArea_m2(campus: Campus): number {
  return campus.buildings.reduce((s, b) => s + b.w * b.h, 0);
}

export function generateGrid(campus: Campus): Grid {
  const step = campus.gridStep_m;
  const px: number[] = [], py: number[] = [], pz: number[] = [], pdx: number[] = [], pdy: number[] = [], pa: number[] = [];
  const pzone: number[] = [], pfloor: number[] = [];
  const floors: FloorGridInfo[] = [];

  // Ашық аумақ. Эталон: ұяшық центрі бойынша маска. Егер ол дәл ауданды жоғалтса — дәл қиып алу.
  const outer: Rect = { x: 0, y: 0, w: campus.width_m, h: campus.height_m };
  const oc = rectCells(outer, step);
  const exactOutdoor = campus.width_m * campus.height_m - footprintArea_m2(campus);
  const centerKept = oc.cells.filter(c => !campus.buildings.some(b => insideFootprint(b, c.x, c.y)));
  const centerArea = centerKept.reduce((s, c) => s + c.dx * c.dy, 0);
  const method: 'center' | 'clip' = Math.abs(centerArea - exactOutdoor) < 1e-6 ? 'center' : 'clip';
  const start0 = 0;
  if (method === 'center') {
    for (const c of centerKept) {
      px.push(c.x); py.push(c.y); pz.push(campus.ueHeight_m); pdx.push(c.dx); pdy.push(c.dy); pa.push(c.dx * c.dy);
      pzone.push(0); pfloor.push(0);
    }
  } else {
    for (const c of oc.cells) {
      const x0 = c.x - c.dx / 2, y0 = c.y - c.dy / 2;
      let rem = c.dx * c.dy;
      for (const b of campus.buildings) rem -= overlap1(x0, x0 + c.dx, b.x, b.x + b.w) * overlap1(y0, y0 + c.dy, b.y, b.y + b.h);
      if (rem <= 1e-9) continue;
      let cx = c.x, cy = c.y;
      if (campus.buildings.some(b => insideFootprint(b, cx, cy))) {
        // Қалған бөліктің центроиды (8×8 ішкі іріктеу)
        let sx = 0, sy = 0, n = 0;
        for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
          const qx = x0 + (i + 0.5) * c.dx / 8, qy = y0 + (j + 0.5) * c.dy / 8;
          if (!campus.buildings.some(b => insideFootprint(b, qx, qy))) { sx += qx; sy += qy; n++; }
        }
        if (n > 0) { cx = sx / n; cy = sy / n; }
      }
      px.push(cx); py.push(cy); pz.push(campus.ueHeight_m); pdx.push(c.dx); pdy.push(c.dy); pa.push(rem);
      pzone.push(0); pfloor.push(0);
    }
  }
  floors.push({ zoneId: 0, floor: 0, rect: outer, start: start0, count: px.length, nx: oc.nx, ny: oc.ny, area_m2: pa.reduce((s, v) => s + v, 0) });

  for (const b of campus.buildings) {
    for (const k of floorList(b)) {
      const r = floorRect(b, k);
      const fc = rectCells(r, step);
      const start = px.length;
      let area = 0;
      const z = ueZ_m(campus, b, k);
      for (const c of fc.cells) {
        px.push(c.x); py.push(c.y); pz.push(z); pdx.push(c.dx); pdy.push(c.dy); pa.push(c.dx * c.dy);
        pzone.push(b.id); pfloor.push(k); area += c.dx * c.dy;
      }
      floors.push({ zoneId: b.id, floor: k, rect: r, start, count: fc.cells.length, nx: fc.nx, ny: fc.ny, area_m2: area });
    }
  }
  return {
    n: px.length,
    x: Float64Array.from(px), y: Float64Array.from(py), z: Float64Array.from(pz),
    dx: Float64Array.from(pdx), dy: Float64Array.from(pdy), area: Float64Array.from(pa),
    zone: Int8Array.from(pzone), floor: Int8Array.from(pfloor),
    floors, outdoorMethod: method,
  };
}

/** Берілген координатадағы тор нүктесін табу (этажды ескере отырып). */
export function findPointIndex(grid: Grid, zoneId: number, floor: number, x: number, y: number): number {
  const f = grid.floors.find(g => g.zoneId === zoneId && g.floor === floor);
  if (!f) return -1;
  if (zoneId !== 0) {
    let best = -1;
    for (let i = f.start; i < f.start + f.count; i++) {
      if (Math.abs(grid.x[i] - x) <= grid.dx[i] / 2 + 1e-9 && Math.abs(grid.y[i] - y) <= grid.dy[i] / 2 + 1e-9) { best = i; break; }
    }
    return best;
  }
  let best = -1, bd = Infinity;
  for (let i = f.start; i < f.start + f.count; i++) {
    const d = Math.hypot(grid.x[i] - x, grid.y[i] - y);
    if (d < bd) { bd = d; best = i; }
  }
  return bd <= grid.dx[best] ? best : -1;
}

export function campusGeomKey(c: Campus): string {
  return JSON.stringify(c);
}
