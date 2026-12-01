// Есептеу конвейері кэшпен. Worker пен тесттерде қолданылады.
// 1) геометрия және тор → 2) әр ұяшықтан әр нүктеге RSRP → 3) аудан бойынша қамту → 4) ориентировочная ёмкость.
import type { Grid, ResolvedCell, Results, Scenario, Tech, TechPointResults } from './types';
import { TECHS } from './types';
import { campusGeomKey, generateGrid } from './geometry';
import { buildObstacleIndex, generatePlanes, type ObstacleIndex, type PathData, pathToGrid } from './obstacles';
import { computeCoverageMetrics, computePointResults, computeTechMatrix, inspectPoint, type TechMatrix } from './coverage';
import { computeCapacity } from './capacity';
import { resolveCells } from './scenarios';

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

  /** Антенна орнынан барлық нүктеге дейінгі қашықтық және кедергілер саны (орын бойынша кэш). */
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
    const key = JSON.stringify([cells.map(c => [c.id, c.x, c.y, c.z, c.eirp_dBm, c.azimuth_deg, c.tilt_deg, c.outdoor, c.profile]), sc.radio]);
    const hit = this.matrices.get(tech);
    if (hit && hit.key === key) return hit.tm;
    const tm = computeTechMatrix(sc, g.grid, cells, c => this.path(g, c, sc.radio.minDistance_m));
    this.matrices.set(tech, { key, tm });
    return tm;
  }

  compute(sc: Scenario, revision = 0, opts: { includeGrid?: boolean } = {}): Results {
    const t0 = now();
    const g = this.geometry(sc);
    const points = {} as Record<Tech, TechPointResults>;
    const has = {} as Record<Tech, boolean>;
    const allCells: ResolvedCell[] = [];
    for (const t of TECHS) {
      const tm = this.matrix(sc, t);
      points[t] = computePointResults(sc, g.grid, tm, t);
      has[t] = tm.cells.length > 0;
      allCells.push(...tm.cells);
    }
    const coverage = computeCoverageMetrics(sc, g.grid, points, has);
    const capacity = computeCapacity(sc, g.grid);
    return {
      revision, geomKey: g.key, grid: opts.includeGrid ? g.grid : undefined, points, coverage, capacity,
      cells: allCells, timing_ms: now() - t0,
    };
  }

  inspect(sc: Scenario, tech: Tech, point: { x: number; y: number; z: number; zoneId: number; floor: number }) {
    const g = this.geometry(sc);
    return inspectPoint(sc, g.idx, resolveCells(sc), tech, point);
  }
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
