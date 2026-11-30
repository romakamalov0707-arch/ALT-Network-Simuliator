// Есептеу конвейері кэшпен (ТЗ 12.3). Worker пен тесттерде қолданылады.
import type { Grid, ResolvedCell, Results, Scenario, Tech, TechPointResults } from './types';
import { TECHS } from './types';
import { campusGeomKey, generateGrid } from './geometry';
import { buildObstacleIndex, generatePlanes, type ObstacleIndex, type PathData, pathToGrid } from './obstacles';
import { computeCoverageMetrics, computePointResults, computeTechMatrix, inspectPoint, type TechMatrix } from './coverage';
import { computeCapacity } from './capacity';
import { resolveCells } from './scenarios';

export type WarningCode =
  | 'qBeta' | 'q0' | 'allOff' | 'lteOff' | 'nrOff' | 'clipGrid' | 'powerAbove' | 'targetFail' | 'deficit' | 'fineGrid';

interface GeomCache { key: string; grid: Grid; idx: ObstacleIndex; paths: Map<string, PathData> }

export class Engine {
  private geom: GeomCache | null = null;
  private matrices = new Map<Tech, { key: string; tm: TechMatrix }>();

  geometry(sc: Scenario): GeomCache {
    const key = campusGeomKey(sc.campus) + '|' + sc.radio.minDistance_m;
    if (!this.geom || this.geom.key !== key) {
      const grid = generateGrid(sc.campus);
      const idx = buildObstacleIndex(generatePlanes(sc.campus));
      this.geom = { key, grid, idx, paths: new Map() };
      this.matrices.clear();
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

  matrix(sc: Scenario, tech: Tech): TechMatrix {
    const g = this.geometry(sc);
    const cells = resolveCells(sc, tech);
    const key = JSON.stringify([cells.map(c => [c.x, c.y, c.z, c.eirp_dBm, c.azimuth_deg, c.tilt_deg, c.outdoor, c.profile]), sc.radio]);
    const hit = this.matrices.get(tech);
    if (hit && hit.key === key) return hit.tm;
    const tm = computeTechMatrix(sc, g.grid, cells, c => this.path(g, c, sc.radio.minDistance_m));
    this.matrices.set(tech, { key, tm });
    return tm;
  }

  compute(sc: Scenario, revision = 0, opts: { includeGrid?: boolean; capacity?: boolean } = {}): Results {
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const g = this.geometry(sc);
    const points = {} as Record<Tech, TechPointResults>;
    const cellIndex = {} as Record<Tech, string[]>;
    const has = {} as Record<Tech, boolean>;
    const allCells: ResolvedCell[] = [];
    for (const t of TECHS) {
      const tm = this.matrix(sc, t);
      points[t] = computePointResults(sc, g.grid, tm, t);
      cellIndex[t] = tm.cells.map(c => c.id);
      has[t] = tm.cells.length > 0;
      allCells.push(...tm.cells);
    }
    const coverage = computeCoverageMetrics(sc, g.grid, points, has);
    const capacity = computeCapacity(sc, g.grid, points, cellIndex);
    const warnings: WarningCode[] = [];
    if (sc.q < 1 && sc.beta === 1) warnings.push('qBeta');
    if (sc.q === 0) warnings.push('q0');
    if (!has.LTE && !has.NR) warnings.push('allOff');
    else { if (!has.LTE) warnings.push('lteOff'); if (!has.NR) warnings.push('nrOff'); }
    if (g.grid.outdoorMethod === 'clip') warnings.push('clipGrid');
    if (sc.campus.gridStep_m < 2) warnings.push('fineGrid');
    if (sc.cells.some(c => c.power_W > sc.profiles[c.profileId].nominalPower_W + 1e-12)) warnings.push('powerAbove');
    if (capacity.deficits.length) warnings.push('deficit');
    const o = coverage.outdoor.dl.any ?? 0, i = coverage.indoor.dl.any ?? 0;
    if (o < sc.thresholds.outdoorCoverage * 100 || i < sc.thresholds.indoorCoverage * 100) warnings.push('targetFail');
    const t1 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    return {
      revision, geomKey: g.key, grid: opts.includeGrid ? g.grid : undefined, points, coverage, capacity,
      cells: allCells, warnings, timing_ms: t1 - t0,
    };
  }

  inspect(sc: Scenario, tech: Tech, point: { x: number; y: number; z: number; zoneId: number; floor: number }) {
    const g = this.geometry(sc);
    return inspectPoint(sc, g.idx, resolveCells(sc), tech, point);
  }

  obstacleIndex(sc: Scenario) { return this.geometry(sc).idx; }
}
