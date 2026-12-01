import { describe, it, expect } from 'vitest';
import { Engine } from '../model/engine';
import { buildPreset } from '../model/scenarios';
import type { AssignmentResult, Results, Scenario } from '../model/types';

const e = new Engine();
const sum = (xs: number[]) => xs.reduce((s, v) => s + v, 0);

function checkConsistency(r: Results, a: AssignmentResult) {
  for (const t of ['LTE', 'NR'] as const) {
    const b = a.byTech[t];
    // Сұраныс = қызмет көрсетілген + сыйымдылық жетпеген + қамту жоқ (екі рет санау жоқ)
    expect(b.served_Mbps + b.unserved_Mbps + b.uncovered_Mbps).toBeCloseTo(b.demand_Mbps, 6);
    const floors = a.floors.filter(f => f.tech === t);
    expect(sum(floors.map(f => f.demand_Mbps))).toBeCloseTo(b.demand_Mbps, 6);
    expect(sum(floors.map(f => f.served_Mbps))).toBeCloseTo(b.served_Mbps, 6);
    const cells = a.cells.filter(c => c.tech === t);
    expect(sum(cells.map(c => c.served_Mbps))).toBeCloseTo(b.served_Mbps, 6);
    // Қызмет көрсетілген көлем ешқашан сыйымдылықтан аспайды
    for (const c of cells) expect(c.served_Mbps).toBeLessThanOrEqual(c.capacity_Mbps + 1e-6);
  }
  void r;
}

describe('жүктемені бөлу', () => {
  it('келісімділік: барлық сценарийлер, екі режим', () => {
    for (const n of ['initial', 'expanded', 'optimizedCandidate'] as const) {
      const r = e.compute(buildPreset(n));
      checkConsistency(r, r.capacity.balanced!);
      checkConsistency(r, r.capacity.maxRsrp!);
    }
  });

  it('теңестіру ұяшықтардың сыйымдылығынан асырмайды және кем қызмет көрсетпейді', () => {
    const r = e.compute(buildPreset('optimizedCandidate'));
    const b = r.capacity.balanced!, m = r.capacity.maxRsrp!;
    for (const c of b.cells) expect(c.demand_Mbps).toBeLessThanOrEqual(c.capacity_Mbps + 1e-6);
    expect(b.cells.some(c => c.overloaded)).toBe(false);
    for (const t of ['LTE', 'NR'] as const) expect(b.byTech[t].served_Mbps).toBeGreaterThanOrEqual(m.byTech[t].served_Mbps - 1e-6);
    // Ең күшті RSRP режимінде 83 ұяшықтың сыртқы ұяшықтары артық жүктелген
    expect(m.cells.filter(c => c.outdoor && c.overloaded).length).toBe(6);
  });

  it('теңестіру тек сапа талаптарынан өтетін ұяшықтарға бөледі', () => {
    const sc = buildPreset('optimizedCandidate');
    const r = e.compute(sc, 0, { includeGrid: true });
    const P = r.points.NR;
    for (let i = 0; i < r.grid!.n; i += 37) {
      if (!P.pass[i]) { expect(P.servedFrac![i]).toBe(0); continue; }
      const c = P.assigned![i];
      const cell = r.cells.filter(x => x.tech === 'NR')[c];
      const ins = e.inspect(sc, 'NR', { x: r.grid!.x[i], y: r.grid!.y[i], z: r.grid!.z[i], zoneId: r.grid!.zone[i], floor: r.grid!.floor[i] });
      const d = ins.details.find(x => x.cell.id === cell.id)!;
      expect(d.rsrp_dBm).toBeGreaterThanOrEqual(sc.thresholds.rsrp_dBm);
    }
  });

  it('өшірілген немесе 0 Вт ұяшық: сыйымдылық 0, жүктеме бекітілмейді', () => {
    const sc = buildPreset('initial');
    const off: Scenario = { ...sc, cells: sc.cells.map(c => (c.id === 'B2-F05-LTE-01' ? { ...c, enabled: false } : c.id === 'B2-F05-NR-01' ? { ...c, power_W: 0 } : c)) };
    const r = e.compute(off);
    expect(r.capacity.balanced!.cells.find(c => c.cellId === 'B2-F05-LTE-01')).toBeUndefined();
    expect(r.capacity.balanced!.cells.find(c => c.cellId === 'B2-F05-NR-01')).toBeUndefined();
    expect(r.capacity.byTech.LTE.available_Mbps).toBe(1520 - 40);
    expect(r.capacity.byTech.NR.available_Mbps).toBe(6675 - 225);
  });

  it('сыйымдылық жетіспегенде қызмет көрсетілмеген сұраныс көрінеді', () => {
    const sc = buildPreset('expanded');
    const r = e.compute({ ...sc, beta: 0.05 });
    expect(r.capacity.balanced!.byTech.NR.unserved_Mbps).toBeGreaterThan(1000);
    expect(r.warnings.map(w => w.code)).toContain('unserved');
  });

  it('қамту жоқ: барлық сұраныс қамтусыз, NaN жоқ', () => {
    const sc = buildPreset('initial');
    const r = e.compute({ ...sc, cells: sc.cells.map(c => ({ ...c, enabled: false })) });
    const b = r.capacity.balanced!;
    expect(b.byTech.LTE.uncovered_Mbps).toBeCloseTo(b.byTech.LTE.demand_Mbps, 6);
    expect(b.byTech.LTE.served_Mbps).toBe(0);
    expect(JSON.stringify(b).includes('NaN')).toBe(false);
  });

  it('пайдаланушылар нөл: жүктеме жоқ, шексіз жылдамдық жоқ', () => {
    const sc = buildPreset('initial');
    const r = e.compute({ ...sc, load: { ...sc.load, people: 0 } });
    const b = r.capacity.balanced!;
    expect(b.byTech.NR.demand_Mbps).toBe(0);
    expect(b.cells.every(c => c.perUser_Mbps === null)).toBe(true);
    expect(r.warnings.map(w => w.code)).not.toContain('unserved');
  });

  it('жүктеме өзгергенде радио нәтижелері өзгермейді, тек бөлу өзгереді', () => {
    const sc = buildPreset('optimizedCandidate');
    const r1 = e.compute(sc), r2 = e.compute({ ...sc, load: { ...sc.load, people: 1000 } });
    expect(r2.coverage.outdoor.dl).toEqual(r1.coverage.outdoor.dl);
    expect(r2.capacity.balanced!.byTech.NR.unserved_Mbps).toBeLessThan(r1.capacity.balanced!.byTech.NR.unserved_Mbps);
  });

  it('төмен q арқасында ғана жоғары қамту туралы ескерту', () => {
    const r = e.compute(buildPreset('optimizedCandidate'));
    expect(r.coverageAtQ1).not.toBeNull();
    expect(r.warnings.map(w => w.code)).toContain('lowQOnly');
  });
});
