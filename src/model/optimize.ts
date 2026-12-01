// «Желіні оңтайландыру»: нақты есептеулерге негізделген ашкөз іздеу (ТЗ 10.4).
// Әр қадамда шағын үміткер өзгерістер жиыны толық есептеледі (радио + жүктемені бөлу),
// мақсат функциясын ең көп жақсартатыны таңдалады. q және β өзгертілмейді — олар шартты жорамалдар.
import type { Results, Scenario, Tech } from './types';
import { Engine } from './engine';
import { autoPlaceFloor, setFloorCount } from './scenarios';

export interface Score {
  outdoor: number;
  indoor: number;
  served: number;
  unserved: number;
  uncovered: number;
  cells: number;
  overloaded: number;
  value: number; // кіші — жақсы
}

export type MoveKind = 'power' | 'azimuth' | 'tilt' | 'addCell';
export interface Move {
  kind: MoveKind;
  siteId?: string;
  factor?: number;
  delta?: number;
  block?: number;
  floor?: number;
  tech?: Tech;
}
export interface OptStep { move: Move; before: Score; after: Score }
export interface OptResult { steps: OptStep[]; start: Score; final: Score; scenario: Scenario; evaluated: number }

export function score(sc: Scenario, r: Results): Score {
  const b = r.capacity.balanced!;
  const o = r.coverage.outdoor.dl.any ?? 0, i = r.coverage.indoor.dl.any ?? 0;
  const oT = sc.thresholds.outdoorCoverage * 100, iT = sc.thresholds.indoorCoverage * 100;
  const served = b.byTech.LTE.served_Mbps + b.byTech.NR.served_Mbps;
  const unserved = b.byTech.LTE.unserved_Mbps + b.byTech.NR.unserved_Mbps;
  const uncovered = b.byTech.LTE.uncovered_Mbps + b.byTech.NR.uncovered_Mbps;
  const cells = sc.cells.filter(c => c.enabled && c.power_W > 0).length;
  const overloaded = (r.capacity.maxRsrp?.cells ?? []).filter(c => c.overloaded).length;
  // Салмақтар: қамту мақсатынан әр пайыздық тармақ = 4; 20 Мбит/с қызмет көрсетілмеген сұраныс = 1;
  // әр жаңа ұяшық = 0,5 (жабдықты үнемдеу).
  const value = 4 * Math.max(0, oT - o) + 4 * Math.max(0, iT - i) + (unserved + uncovered) / 20 + 0.5 * cells;
  return { outdoor: o, indoor: i, served, unserved, uncovered, cells, overloaded, value };
}

export function applyMove(sc: Scenario, m: Move): Scenario {
  switch (m.kind) {
    case 'power':
      return { ...sc, preset: 'custom', cells: sc.cells.map(c => (c.siteId === m.siteId ? { ...c, power_W: c.power_W * (m.factor ?? 1) } : c)) };
    case 'azimuth':
      return { ...sc, preset: 'custom', sites: sc.sites.map(s => (s.id === m.siteId ? { ...s, azimuth_deg: (((s.azimuth_deg + (m.delta ?? 0)) % 360) + 360) % 360 } : s)) };
    case 'tilt':
      return { ...sc, preset: 'custom', sites: sc.sites.map(s => (s.id === m.siteId ? { ...s, tilt_deg: Math.min(12, Math.max(0, s.tilt_deg + (m.delta ?? 0))) } : s)) };
    case 'addCell': {
      const n = sc.cells.filter(c => !c.siteId && c.zoneId === m.block && c.floor === m.floor && c.tech === m.tech).length;
      return { ...autoPlaceFloor(setFloorCount(sc, m.block!, m.floor!, m.tech!, n + 1), m.block!, m.floor!, m.tech!), preset: 'custom' };
    }
  }
}

function candidates(sc: Scenario, r: Results): Move[] {
  const out: Move[] = [];
  for (const s of sc.sites) {
    const active = sc.cells.filter(c => c.siteId === s.id && c.enabled && c.power_W > 0);
    if (!active.length) continue;
    if (active.some(c => c.power_W * 0.5 >= 1)) out.push({ kind: 'power', siteId: s.id, factor: 0.5 });
    if (active.some(c => c.power_W * 0.25 >= 1)) out.push({ kind: 'power', siteId: s.id, factor: 0.25 });
    out.push({ kind: 'azimuth', siteId: s.id, delta: 15 }, { kind: 'azimuth', siteId: s.id, delta: -15 });
    if (s.tilt_deg <= 9) out.push({ kind: 'tilt', siteId: s.id, delta: 3 });
    if (s.tilt_deg >= 3) out.push({ kind: 'tilt', siteId: s.id, delta: -3 });
  }
  // Қызмет көрсетілмеген сұранысы ең көп ішкі қабаттарға ұяшық қосу
  const worst = [...r.capacity.deficits].filter(f => f.zoneId > 0 && f.floor !== null).sort((a, b) => b.unserved_Mbps - a.unserved_Mbps).slice(0, 4);
  for (const f of worst) {
    const n = sc.cells.filter(c => !c.siteId && c.zoneId === f.zoneId && c.floor === f.floor && c.tech === f.tech).length;
    if (n < 4) out.push({ kind: 'addCell', block: f.zoneId, floor: f.floor!, tech: f.tech });
  }
  return out;
}

export function optimize(start: Scenario, opts: { rounds?: number; onProgress?: (done: number, total: number) => void; engine?: Engine } = {}): OptResult {
  const engine = opts.engine ?? new Engine();
  let sc = start;
  let r = engine.compute(sc);
  const s0 = score(sc, r);
  let cur = s0;
  const steps: OptStep[] = [];
  let evaluated = 0;
  const rounds = opts.rounds ?? 3;
  for (let round = 0; round < rounds; round++) {
    const moves = candidates(sc, r);
    let best: { m: Move; sc: Scenario; r: Results; s: Score } | null = null;
    moves.forEach((m, k) => {
      const nsc = applyMove(sc, m);
      const nr = engine.compute(nsc);
      const ns = score(nsc, nr);
      evaluated++;
      opts.onProgress?.(round * 100 + Math.round((100 * (k + 1)) / moves.length), rounds * 100);
      if (ns.value < (best?.s.value ?? cur.value) - 0.05) best = { m, sc: nsc, r: nr, s: ns };
    });
    if (!best) break;
    const b = best as { m: Move; sc: Scenario; r: Results; s: Score };
    steps.push({ move: b.m, before: cur, after: b.s });
    sc = b.sc; r = b.r; cur = b.s;
  }
  return { steps, start: s0, final: cur, scenario: sc, evaluated };
}

export interface SensRow { q: number; beta: number; outdoor: number | null; indoor: number | null; served: number; unserved: number; uncovered: number; demand: number; available: number }

/** q × β сезімталдығы: әр комбинация толық есептеледі. */
export function sensitivity(sc: Scenario, qs: number[], betas: number[], engine = new Engine()): SensRow[] {
  const rows: SensRow[] = [];
  for (const q of qs) for (const beta of betas) {
    const r = engine.compute({ ...sc, q, beta });
    const b = r.capacity.balanced!;
    rows.push({
      q, beta, outdoor: r.coverage.outdoor.dl.any, indoor: r.coverage.indoor.dl.any,
      served: b.byTech.LTE.served_Mbps + b.byTech.NR.served_Mbps,
      unserved: b.byTech.LTE.unserved_Mbps + b.byTech.NR.unserved_Mbps,
      uncovered: b.byTech.LTE.uncovered_Mbps + b.byTech.NR.uncovered_Mbps,
      demand: b.byTech.LTE.demand_Mbps + b.byTech.NR.demand_Mbps,
      available: b.byTech.LTE.capacity_Mbps + b.byTech.NR.capacity_Mbps,
    });
  }
  return rows;
}
