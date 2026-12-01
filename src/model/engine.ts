// Есептеу конвейері кэшпен (ТЗ 12.3). Worker пен тесттерде қолданылады.
import type { Candidates, Grid, ResolvedCell, Results, Scenario, Tech, TechPointResults, Warning } from './types';
import { TECHS } from './types';
import { campusGeomKey, generateGrid } from './geometry';
import { buildObstacleIndex, generatePlanes, type ObstacleIndex, type PathData, pathToGrid } from './obstacles';
import { computeCandidates, computeCoverageMetrics, computePointResults, computeTechMatrix, inspectPoint, type TechMatrix } from './coverage';
import { computeCapacity } from './capacity';
import { PROBLEM_TOL_MBPS } from './assignment';
import { resolveCells } from './scenarios';

export type { WarningCode } from './types';

interface GeomCache { key: string; grid: Grid; idx: ObstacleIndex; paths: Map<string, PathData> }

export class Engine {
  private geom: GeomCache | null = null;
  private matrices = new Map<Tech, { key: string; tm: TechMatrix }>();
  private cands = new Map<Tech, { key: string; c: Candidates }>();

  geometry(sc: Scenario): GeomCache {
    const key = campusGeomKey(sc.campus) + '|' + sc.radio.minDistance_m;
    if (!this.geom || this.geom.key !== key) {
      const grid = generateGrid(sc.campus);
      const idx = buildObstacleIndex(generatePlanes(sc.campus));
      this.geom = { key, grid, idx, paths: new Map() };
      this.matrices.clear();
      this.cands.clear();
    }
    return this.geom;
  }

  private path(g: GeomCache, c: ResolvedCell, minD: number): PathData {
    const k = `${c.x},${c.y},${c.z}`;
    let p = g.paths.get(k);
    if (!p) {
      p = pathToGrid(g.idx, g.grid, c.x, c.y, c.z, minD);
      if (g.paths.size > 400) g.paths.clear();
      g.paths.set(k, p);
    }
    return p;
  }

  matrix(sc: Scenario, tech: Tech): { tm: TechMatrix; key: string } {
    const g = this.geometry(sc);
    const cells = resolveCells(sc, tech);
    const key = JSON.stringify([cells.map(c => [c.id, c.x, c.y, c.z, c.eirp_dBm, c.azimuth_deg, c.tilt_deg, c.outdoor, c.profile]), sc.radio]);
    const hit = this.matrices.get(tech);
    if (hit && hit.key === key) return { tm: hit.tm, key };
    const tm = computeTechMatrix(sc, g.grid, cells, c => this.path(g, c, sc.radio.minDistance_m));
    this.matrices.set(tech, { key, tm });
    return { tm, key };
  }

  private candidates(sc: Scenario, tech: Tech, tm: TechMatrix, mkey: string): Candidates {
    const key = `${mkey}|${sc.q}|${sc.thresholds.rsrp_dBm}|${sc.thresholds.sinr_dB}`;
    const hit = this.cands.get(tech);
    if (hit && hit.key === key) return hit.c;
    const c = computeCandidates(sc, this.geometry(sc).grid, tm);
    this.cands.set(tech, { key, c });
    return c;
  }

  compute(sc: Scenario, revision = 0, opts: { includeGrid?: boolean } = {}): Results {
    const t0 = now();
    const g = this.geometry(sc);
    const points = {} as Record<Tech, TechPointResults>;
    const inputs = {} as Record<Tech, { cells: ResolvedCell[]; cand: Candidates }>;
    const has = {} as Record<Tech, boolean>;
    const allCells: ResolvedCell[] = [];
    const tms = {} as Record<Tech, TechMatrix>;
    for (const t of TECHS) {
      const { tm, key } = this.matrix(sc, t);
      tms[t] = tm;
      points[t] = computePointResults(sc, g.grid, tm, t);
      inputs[t] = { cells: tm.cells, cand: this.candidates(sc, t, tm, key) };
      has[t] = tm.cells.length > 0;
      allCells.push(...tm.cells);
    }
    const coverage = computeCoverageMetrics(sc, g.grid, points, has);
    const capacity = computeCapacity(sc, g.grid, points, inputs);

    // q = 1 кезіндегі қамту: жоғары қамту тек шартты төмен кедергіге байланысты ма?
    let coverageAtQ1: Results['coverageAtQ1'] = null;
    if (sc.q < 1) {
      const sc1 = { ...sc, q: 1 };
      const p1 = { LTE: computePointResults(sc1, g.grid, tms.LTE, 'LTE'), NR: computePointResults(sc1, g.grid, tms.NR, 'NR') };
      const m1 = computeCoverageMetrics(sc1, g.grid, p1, has);
      coverageAtQ1 = { outdoor: m1.outdoor.dl.any, indoor: m1.indoor.dl.any };
    }

    const warnings = buildWarnings(sc, coverage, capacity, has, g.grid, coverageAtQ1);
    return {
      revision, geomKey: g.key, grid: opts.includeGrid ? g.grid : undefined, points, coverage, capacity,
      cells: allCells, warnings, coverageAtQ1, timing_ms: now() - t0,
    };
  }

  inspect(sc: Scenario, tech: Tech, point: { x: number; y: number; z: number; zoneId: number; floor: number }) {
    const g = this.geometry(sc);
    return inspectPoint(sc, g.idx, resolveCells(sc), tech, point);
  }

  obstacleIndex(sc: Scenario) { return this.geometry(sc).idx; }
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function buildWarnings(
  sc: Scenario, cov: Results['coverage'], cap: Results['capacity'], has: Record<Tech, boolean>, grid: Grid,
  q1: Results['coverageAtQ1'],
): Warning[] {
  const w: Warning[] = [];
  const oT = sc.thresholds.outdoorCoverage * 100, iT = sc.thresholds.indoorCoverage * 100;
  if (!has.LTE && !has.NR) w.push({ code: 'allOff', panel: 'equipment' });
  else { if (!has.LTE) w.push({ code: 'lteOff', panel: 'equipment' }); if (!has.NR) w.push({ code: 'nrOff', panel: 'equipment' }); }
  const o = cov.outdoor.dl.any ?? 0, i = cov.indoor.dl.any ?? 0;
  if (o < oT) w.push({ code: 'outdoorTarget', value: o - oT, panel: 'map' });
  if (i < iT) {
    // Ең нашар қамтылған қабатқа апару
    const worst = [...cov.floors].sort((a, b) => (a.dl.any ?? 100) - (b.dl.any ?? 100))[0];
    w.push({ code: 'indoorTarget', value: i - iT, block: worst?.zoneId, floor: worst?.floor ?? undefined });
  }
  if (sc.q < 1 && q1) {
    const okNow = o >= oT && i >= iT;
    const okQ1 = (q1.outdoor ?? 0) >= oT && (q1.indoor ?? 0) >= iT;
    if (okNow && !okQ1) w.push({ code: 'lowQOnly', panel: 'settings' });
  }
  if (sc.q < 1 && sc.beta === 1) w.push({ code: 'qBeta', panel: 'settings' });
  if (sc.q === 0) w.push({ code: 'q0', panel: 'settings' });
  const b = cap.balanced;
  if (b) {
    const unserved = b.byTech.LTE.unserved_Mbps + b.byTech.NR.unserved_Mbps;
    if (unserved > PROBLEM_TOL_MBPS) {
      const worst = [...cap.deficits].sort((x, y) => y.unserved_Mbps - x.unserved_Mbps)[0];
      w.push({ code: 'unserved', value: unserved, count: b.problemPairs, block: worst && worst.zoneId > 0 ? worst.zoneId : undefined, floor: worst?.floor ?? undefined, tech: worst?.tech, panel: worst && worst.zoneId === 0 ? 'load' : undefined });
    }
    const unc = b.byTech.LTE.uncovered_Mbps + b.byTech.NR.uncovered_Mbps;
    if (unc > PROBLEM_TOL_MBPS) w.push({ code: 'uncovered', value: b.byTech.LTE.uncoveredUsers + b.byTech.NR.uncoveredUsers, panel: 'load' });
    const plan = b.byTech.LTE.planShortfall_Mbps + b.byTech.NR.planShortfall_Mbps;
    if (plan > PROBLEM_TOL_MBPS && unserved <= PROBLEM_TOL_MBPS) w.push({ code: 'reserve', value: plan, panel: 'load' });
  }
  const m = cap.maxRsrp;
  if (m) {
    const over = m.cells.filter(c => c.overloaded).sort((x, y) => (y.loadPercent ?? 0) - (x.loadPercent ?? 0));
    if (over.length) {
      const c = over[0];
      const cell = sc.cells.find(x => x.id === c.cellId);
      w.push({ code: 'overloadMaxRsrp', count: over.length, value: c.loadPercent ?? undefined, cellId: c.cellId, siteId: cell?.siteId, block: cell && !cell.siteId ? cell.zoneId : undefined, floor: cell && !cell.siteId ? cell.floor : undefined, tech: c.tech });
    }
  }
  if (cap.planningDeficits.length) w.push({ code: 'planningDeficit', count: cap.planningDeficits.length, panel: 'load' });
  if (grid.outdoorMethod === 'clip') w.push({ code: 'clipGrid' });
  if (sc.campus.gridStep_m < 2) w.push({ code: 'fineGrid', panel: 'settings' });
  if (sc.cells.some(c => c.power_W > sc.profiles[c.profileId].nominalPower_W + 1e-12)) w.push({ code: 'powerAbove', panel: 'equipment' });
  return w;
}
