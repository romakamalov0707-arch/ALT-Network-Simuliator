import { describe, it, expect } from 'vitest';
import { computeCapacity, demandSummary } from '../model/capacity';
import { buildPreset } from '../model/scenarios';

describe('жүктеме және өткізу қабілеті', () => {
  it('1200 белсенді, 6000/7200 Мбит/с', () => {
    const d = demandSummary(buildPreset('initial'));
    expect(d.active).toBe(1200); expect(d.demand).toBe(6000); expect(d.plan).toBeCloseTo(7200, 9);
  });
  it('технологиялар бойынша', () => {
    const c = computeCapacity(buildPreset('initial'), null, null, null);
    expect(c.byTech.LTE.users).toBeCloseTo(240, 9);
    expect(c.byTech.LTE.demand_Mbps).toBeCloseTo(1440, 9);
    expect(c.byTech.NR.demand_Mbps).toBeCloseTo(5760, 9);
    expect(c.byTech.LTE.requiredCells).toBe(38);
    expect(c.byTech.NR.requiredCells).toBe(27);
  });
  it('67 / 81 / 83 сота сыйымдылығы', () => {
    const cap = (n: 'initial' | 'expanded' | 'optimizedCandidate') => { const c = computeCapacity(buildPreset(n), null, null, null); return [c.byTech.LTE.available_Mbps, c.byTech.NR.available_Mbps]; };
    expect(cap('initial')).toEqual([1520, 6675]);
    expect(cap('expanded')).toEqual([2000, 7125]);
    expect(cap('optimizedCandidate')).toEqual([2040, 7425]);
  });
  it('β=0,75 (83 сота): 1530 / 5568,75', () => {
    const c = computeCapacity({ ...buildPreset('optimizedCandidate'), beta: 0.75 }, null, null, null);
    expect(c.byTech.LTE.available_Mbps).toBeCloseTo(1530, 9);
    expect(c.byTech.NR.available_Mbps).toBeCloseTo(5568.75, 9);
  });
  it('бастапқы тапшылықтар: 12 LTE + 2 NR этаж, кеңейтілгенде жоқ', () => {
    const c = computeCapacity(buildPreset('initial'), null, null, null);
    const key = (f: { zoneId: number; floor: number | null }) => `${f.zoneId}-${f.floor}`;
    const lte = c.planningDeficits.filter(d => d.tech === 'LTE').map(key).sort();
    const nr = c.planningDeficits.filter(d => d.tech === 'NR').map(key).sort();
    expect(lte).toEqual(['2-0', '2-5', '2-6', '2-7', '2-8', '3-0', '3-2', '5-0', '5-4', '5-5', '5-6', '5-7'].sort());
    expect(nr).toEqual(['1-2', '5-0']);
    const b5 = c.floors.find(f => f.tech === 'LTE' && f.zoneId === 5 && f.floor === 0)!;
    expect(b5.demand_Mbps).toBeCloseTo(72.78, 2);
    expect(computeCapacity(buildPreset('expanded'), null, null, null).planningDeficits).toHaveLength(0);
  });
});
