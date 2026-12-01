// Қамту: RSRP/SINR/UL матрицалары және аудан бойынша пайыздар (ТЗ 5, 6.2, 12.3).
import type {
  CoverageMetrics, CoverageTriple, Grid, ResolvedCell, Scenario, Tech, TechPointResults, ZoneMetric,
} from './types';
import { dbmToMw, directionalLoss, dlNoise_dBm, fspl_dB, obstacleLoss_dB, rsrp_dBm, sinr_dB, ulSnr_dB, ulNoise_dBm } from './radio';
import { type Hit, type ObstacleIndex, type PathData, tracePath } from './obstacles';

export interface TechMatrix {
  cells: ResolvedCell[];
  R: Float64Array[]; // RSRP, дБм [cell][point]
  U: Float64Array[]; // UL SNR, дБ
}

export function computeTechMatrix(sc: Scenario, grid: Grid, cells: ResolvedCell[], getPath: (c: ResolvedCell) => PathData): TechMatrix {
  const r = sc.radio;
  const R: Float64Array[] = [];
  const U: Float64Array[] = [];
  for (const c of cells) {
    const p = c.profile;
    const w = r.wallLoss_dB[c.tech];
    const path = getPath(c);
    const n = grid.n;
    const Rc = new Float64Array(n), Uc = new Float64Array(n);
    const fTerm = 32.44 + 20 * Math.log10(p.fDL_MHz);
    const ulShift = 20 * Math.log10(p.fUL_MHz / p.fDL_MHz);
    const ulNoise = ulNoise_dBm(p, r);
    for (let i = 0; i < n; i++) {
      const L = fTerm + 20 * Math.log10(path.dist[i] / 1000) + obstacleLoss_dB(path.counts, w, i * 4);
      let A = 0;
      if (c.outdoor) {
        A = directionalLoss(grid.x[i] - c.x, grid.y[i] - c.y, grid.z[i] - c.z, c.azimuth_deg, c.tilt_deg,
          r.beamwidthAz_deg, r.beamwidthEl_deg, r.maxAttenuation_dB).aDir_dB;
      }
      Rc[i] = c.eirp_dBm + r.ueGain_dBi - L - A - r.systemLoss_dB;
      Uc[i] = r.ueUlPower_dBm + p.rxGain_dBi - (L + ulShift) - A - r.systemLoss_dB - ulNoise;
    }
    R.push(Rc); U.push(Uc);
  }
  return { cells, R, U };
}

/** Әр нүкте үшін қызмет көрсететін сота, SINR, өту белгісі. */
export function computePointResults(sc: Scenario, grid: Grid, tm: TechMatrix, tech: Tech): TechPointResults {
  const n = grid.n;
  const rsrp = new Float64Array(n).fill(NaN);
  const sinr = new Float64Array(n).fill(NaN);
  const ulSnr = new Float64Array(n).fill(NaN);
  const serving = new Int32Array(n).fill(-1);
  const pass = new Uint8Array(n);
  const ulPass = new Uint8Array(n);
  const C = tm.cells.length;
  if (C === 0) return { rsrp, sinr, ulSnr, serving, pass, ulPass };
  const profile = sc.profiles[tech === 'LTE' ? 'LTE-in' : 'NR-in'];
  // Шу технологияның SCS бойынша; сыртқы/ішкі профильдердің SCS бірдей.
  const noise_mW = dbmToMw(dlNoise_dBm(tm.cells[0].profile ?? profile, sc.radio));
  const q = sc.q;
  const th = sc.thresholds;
  for (let i = 0; i < n; i++) {
    let best = 0, bestR = tm.R[0][i], total = 0;
    for (let c = 0; c < C; c++) {
      const v = tm.R[c][i];
      total += Math.pow(10, v / 10);
      if (v > bestR) { bestR = v; best = c; }
    }
    const S = Math.pow(10, bestR / 10);
    const sn = sinr_dB(S, total - S, q, noise_mW);
    rsrp[i] = bestR; sinr[i] = sn; serving[i] = best;
    const u = tm.U[best][i];
    ulSnr[i] = u;
    pass[i] = bestR >= th.rsrp_dBm && sn >= th.sinr_dB ? 1 : 0;
    ulPass[i] = u >= th.ulSnr_dB ? 1 : 0;
  }
  return { rsrp, sinr, ulSnr, serving, pass, ulPass };
}

/**
 * Әр нүкте үшін RSRP және SINR талаптарына сай келетін ұяшықтар тізімі.
 * SINR_c = S_c / (q·(ΣS − S_c) + N) әр ұяшық үшін жеке есептеледі. Тізім RSRP бойынша кему ретімен.
 * SINR_c S_c бойынша монотонды өсетіндіктен, тізім бос болмауы тек ең күшті ұяшық өткенде ғана мүмкін —
 * яғни қамту көрсеткіші (pass) мен кандидаттар тізімі әрқашан келісімді.
 */
export function computeCandidates(sc: Scenario, grid: Grid, tm: TechMatrix): import('./types').Candidates {
  const n = grid.n, C = tm.cells.length;
  const off = new Int32Array(n + 1);
  if (C === 0) return { off, cell: new Int32Array(0) };
  const noise_mW = dbmToMw(dlNoise_dBm(tm.cells[0].profile, sc.radio));
  const th = sc.thresholds, q = sc.q;
  const out: number[] = [];
  const tmp: number[] = [];
  const M = new Float64Array(C);
  for (let i = 0; i < n; i++) {
    let total = 0;
    for (let c = 0; c < C; c++) { M[c] = Math.pow(10, tm.R[c][i] / 10); total += M[c]; }
    tmp.length = 0;
    for (let c = 0; c < C; c++) {
      if (!(tm.R[c][i] >= th.rsrp_dBm)) continue;
      const s = sinr_dB(M[c], total - M[c], q, noise_mW);
      if (s >= th.sinr_dB) tmp.push(c);
    }
    tmp.sort((a, b) => tm.R[b][i] - tm.R[a][i] || a - b);
    off[i] = out.length;
    for (const c of tmp) out.push(c);
  }
  off[n] = out.length;
  return { off, cell: Int32Array.from(out) };
}

interface Acc { area: number; lte: number; nr: number; any: number; rl: number; rn: number; ul: number; un: number }
const newAcc = (): Acc => ({ area: 0, lte: 0, nr: 0, any: 0, rl: 0, rn: 0, ul: 0, un: 0 });

export function computeCoverageMetrics(sc: Scenario, grid: Grid, pts: Record<Tech, TechPointResults>, has: Record<Tech, boolean>): CoverageMetrics {
  const zoneAcc = new Map<number, Acc>();
  const floorAcc = new Map<string, Acc>();
  const outdoor = newAcc(), indoor = newAcc();
  const th = sc.thresholds.rsrp_dBm;
  for (let i = 0; i < grid.n; i++) {
    const z = grid.zone[i], f = grid.floor[i], w = grid.area[i];
    const pl = pts.LTE.pass[i], pn = pts.NR.pass[i];
    const rl = pts.LTE.rsrp[i] >= th ? 1 : 0, rn = pts.NR.rsrp[i] >= th ? 1 : 0;
    const ul = pl & pts.LTE.ulPass[i], un = pn & pts.NR.ulPass[i];
    const accs = [z === 0 ? outdoor : indoor];
    let za = zoneAcc.get(z); if (!za) { za = newAcc(); zoneAcc.set(z, za); } accs.push(za);
    if (z !== 0) {
      const k = `${z}|${f}`;
      let fa = floorAcc.get(k); if (!fa) { fa = newAcc(); floorAcc.set(k, fa); } accs.push(fa);
    }
    for (const a of accs) {
      a.area += w; a.lte += w * pl; a.nr += w * pn; a.any += w * (pl | pn);
      a.rl += w * rl; a.rn += w * rn; a.ul += w * ul; a.un += w * un;
    }
  }
  const pct = (v: number, a: number) => (a > 0 ? 100 * v / a : null);
  const toMetric = (key: string, zoneId: number, floor: number | null, a: Acc): ZoneMetric => {
    const dl: CoverageTriple = { LTE: pct(a.lte, a.area), NR: pct(a.nr, a.area), any: pct(a.any, a.area) };
    return {
      key, zoneId, floor, area_m2: a.area, dl,
      rsrpOnly: { LTE: pct(a.rl, a.area), NR: pct(a.rn, a.area) },
      ul: { LTE: pct(a.ul, a.area), NR: pct(a.un, a.area) },
    };
  };
  void has;
  const zones: ZoneMetric[] = [];
  for (let z = 0; z <= sc.campus.buildings.length; z++) {
    const id = z === 0 ? 0 : sc.campus.buildings[z - 1].id;
    zones.push(toMetric(`z${id}`, id, null, zoneAcc.get(id) ?? newAcc()));
  }
  const floors: ZoneMetric[] = [];
  for (const g of grid.floors) {
    if (g.zoneId === 0) continue;
    floors.push(toMetric(`f${g.zoneId}-${g.floor}`, g.zoneId, g.floor, floorAcc.get(`${g.zoneId}|${g.floor}`) ?? newAcc()));
  }
  return { outdoor: toMetric('outdoor', 0, null, outdoor), indoor: toMetric('indoor', -1, null, indoor), zones, floors };
}

// ---------- Бір нүктені толық талдау («Есептеу жолы») ----------

export interface CellDetail {
  cell: ResolvedCell;
  d2D_m: number;
  d3D_m: number;
  fspl_dB: number;
  counts: number[];
  hits: Hit[];
  obsLoss_dB: number;
  dir: ReturnType<typeof directionalLoss> | null;
  aDir_dB: number;
  lTotal_dB: number;
  rsrp_dBm: number;
  rsrp_mW: number;
  ul: ReturnType<typeof ulSnr_dB>;
}

export interface PointInspection {
  tech: Tech;
  point: { x: number; y: number; z: number; zoneId: number; floor: number };
  details: CellDetail[]; // RSRP бойынша кему ретімен
  serving: CellDetail | null;
  noise_dBm: number;
  interference_mW: number;
  interference_dBm: number | null;
  sinr_dB: number | null;
  dlPass: boolean;
  ulPass: boolean;
}

export function inspectPoint(
  sc: Scenario, idx: ObstacleIndex, cells: ResolvedCell[], tech: Tech,
  point: { x: number; y: number; z: number; zoneId: number; floor: number },
): PointInspection {
  const r = sc.radio;
  const details: CellDetail[] = [];
  const list = cells.filter(c => c.tech === tech);
  for (const c of list) {
    const p = c.profile;
    const dx = point.x - c.x, dy = point.y - c.y, dz = point.z - c.z;
    const d2 = Math.hypot(dx, dy);
    const d3 = Math.max(r.minDistance_m, Math.sqrt(dx * dx + dy * dy + dz * dz));
    const fs = fspl_dB(p.fDL_MHz, d3, r.minDistance_m);
    const tp = tracePath(idx, [c.x, c.y, c.z], [point.x, point.y, point.z]);
    const ol = obstacleLoss_dB(tp.counts, r.wallLoss_dB[tech]);
    const dir = c.outdoor ? directionalLoss(dx, dy, dz, c.azimuth_deg, c.tilt_deg, r.beamwidthAz_deg, r.beamwidthEl_deg, r.maxAttenuation_dB) : null;
    const A = dir ? dir.aDir_dB : 0;
    const L = fs + ol;
    const R = rsrp_dBm(c.eirp_dBm, r.ueGain_dBi, L, r.systemLoss_dB, A);
    details.push({
      cell: c, d2D_m: d2, d3D_m: d3, fspl_dB: fs, counts: tp.counts, hits: tp.hits, obsLoss_dB: ol, dir, aDir_dB: A,
      lTotal_dB: L, rsrp_dBm: R, rsrp_mW: dbmToMw(R), ul: ulSnr_dB(L, p, r, A),
    });
  }
  // Тұрақты таңдау: максимум, тең болса — бірінші (сота ретімен)
  let servingIdx = -1;
  details.forEach((d, i) => { if (servingIdx < 0 || d.rsrp_dBm > details[servingIdx].rsrp_dBm) servingIdx = i; });
  const serving = servingIdx >= 0 ? details[servingIdx] : null;
  const prof = list[0]?.profile ?? sc.profiles[tech === 'LTE' ? 'LTE-in' : 'NR-in'];
  const noise = dlNoise_dBm(prof, r);
  let I = 0;
  for (const d of details) if (d !== serving) I += d.rsrp_mW;
  const sinr = serving ? sinr_dB(serving.rsrp_mW, I, sc.q, dbmToMw(noise)) : null;
  const sorted = [...details].sort((a, b) => b.rsrp_dBm - a.rsrp_dBm);
  return {
    tech, point, details: sorted, serving, noise_dBm: noise, interference_mW: I,
    interference_dBm: I > 0 ? 10 * Math.log10(I) : null, sinr_dB: sinr,
    dlPass: !!serving && serving.rsrp_dBm >= sc.thresholds.rsrp_dBm && (sinr as number) >= sc.thresholds.sinr_dB,
    ulPass: !!serving && serving.ul.snr_dB >= sc.thresholds.ulSnr_dB,
  };
}
