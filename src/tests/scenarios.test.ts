import { describe, it, expect } from 'vitest';
import { Engine } from '../model/engine';
import { buildPreset, countCells } from '../model/scenarios';
import type { PresetName, Scenario } from '../model/types';

const engine = new Engine();
const run = (name: PresetName, q: number) => {
  const sc: Scenario = { ...buildPreset(name), q };
  return engine.compute(sc);
};
const near = (a: number | null, b: number, tol = 0.2) => expect(Math.abs((a ?? NaN) - b)).toBeLessThanOrEqual(tol);

describe('эталон 10.1: бастапқы желі, q=1', () => {
  const r = run('initial', 1);
  const z = r.coverage.zones;
  const ref = [[83.9, 82.5, 85.0], [67.6, 68.1, 81.8], [72.3, 74.4, 89.2], [80.6, 85.4, 97.6], [78.1, 87.9, 98.9], [58.4, 72.8, 87.2]];
  it('аймақтар бойынша', () => {
    ref.forEach((row, i) => { near(z[i].dl.LTE, row[0]); near(z[i].dl.NR, row[1]); near(z[i].dl.any, row[2]); });
  });
  it('ішкі өлшенген', () => { near(r.coverage.indoor.dl.LTE, 68.7); near(r.coverage.indoor.dl.NR, 75.9); near(r.coverage.indoor.dl.any, 89.8); });
  it('тек RSRP', () => {
    near(r.coverage.outdoor.rsrpOnly.LTE, 100); near(r.coverage.outdoor.rsrpOnly.NR, 96.6);
    near(r.coverage.indoor.rsrpOnly.LTE, 100); near(r.coverage.indoor.rsrpOnly.NR, 100);
  });
  it('этаждар (блок 5)', () => {
    const f = r.coverage.floors.filter(m => m.zoneId === 5);
    const ref5 = [[69.2, 84.6], [70.2, 86.5], [63.6, 81.8], [44.0, 73.1], [50.5, 61.8], [50.9, 61.8], [50.9, 61.8], [63.6, 66.2]];
    ref5.forEach((row, k) => { near(f[k].dl.LTE, row[0]); near(f[k].dl.NR, row[1]); });
  });
  it('этаждар (блок 2)', () => {
    const f = r.coverage.floors.filter(m => m.zoneId === 2);
    const ref2 = [[64.7, 86.3], [77.7, 89.7], [69.3, 74.7], [65.3, 69.3], [65.3, 68.7], [72.0, 68.3], [71.3, 67.3], [78.3, 69.0], [87.0, 76.0]];
    ref2.forEach((row, k) => { near(f[k].dl.LTE, row[0]); near(f[k].dl.NR, row[1]); });
  });
});

describe('эталон 10.3: сценарийлерді салыстыру', () => {
  const table: [PresetName, number, number[]][] = [
    ['initial', 1, [83.9, 82.5, 85.0, 68.7, 75.9, 89.8]],
    ['initial', 0.5, [87.2, 85.8, 88.1, 84.2, 90.2, 96.7]],
    ['initial', 0.25, [96.6, 94.5, 97.5, 97.1, 99.6, 100.0]],
    ['initial', 0.1, [98.8, 95.8, 99.5, 100, 100, 100]],
    ['expanded', 1, [83.82, 82.50, 84.92, 64.34, 74.75, 85.00]],
    ['expanded', 0.25, [96.52, 94.53, 97.44, 96.39, 99.61, 99.99]],
    ['expanded', 0.1, [98.78, 95.85, 99.42, 100, 100, 100]],
    ['optimizedCandidate', 1, [74.81, 73.86, 75.42, 57.54, 68.92, 79.03]],
    ['optimizedCandidate', 0.25, [97.92, 97.25, 98.44, 94.83, 98.90, 99.84]],
    ['optimizedCandidate', 0.1, [99.73, 98.60, 99.94, 100, 100, 100]],
  ];
  for (const [name, q, ref] of table) {
    it(`${name} q=${q}`, () => {
      const r = run(name, q);
      const o = r.coverage.outdoor.dl, i = r.coverage.indoor.dl;
      [o.LTE, o.NR, o.any, i.LTE, i.NR, i.any].forEach((v, k) => near(v, ref[k]));
    });
  }
  it('соталар саны 67/81/83', () => {
    expect(countCells(buildPreset('initial')).total).toBe(67);
    expect(countCells(buildPreset('expanded')).total).toBe(81);
    expect(countCells(buildPreset('optimizedCandidate')).total).toBe(83);
  });
});
