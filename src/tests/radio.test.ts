import { describe, it, expect } from 'vitest';
import { wToDbm, fspl_dB, obstacleLoss_dB, rsrp_dBm, directionalLoss, sinr_dB, dbmToMw, noise_dBm, wavelength_m, maxRange_m } from '../model/radio';
import { buildPreset } from '../model/scenarios';
import { Engine } from '../model/engine';

const r = buildPreset('initial').radio;
describe('радио формулалары', () => {
  it('қуатты аудару', () => {
    expect(wToDbm(1)).toBeCloseTo(30, 6);
    expect(wToDbm(80)).toBeCloseTo(49.03, 2);
    expect(wToDbm(0.1)).toBeCloseTo(20, 6);
  });
  it('толқын ұзындығы', () => {
    expect(wavelength_m(1850)).toBeCloseTo(0.162, 3);
    expect(wavelength_m(3650)).toBeCloseTo(0.082, 3);
  });
  it('FSPL 100 м және екі есе қашықтық', () => {
    expect(Math.abs(fspl_dB(1850, 100) - 77.78)).toBeLessThan(0.02);
    expect(Math.abs(fspl_dB(3650, 100) - 83.69)).toBeLessThan(0.02);
    expect(fspl_dB(1850, 200) - fspl_dB(1850, 100)).toBeCloseTo(6.02, 2);
  });
  it('қабырғалар 17/26 дБ', () => {
    expect(obstacleLoss_dB([1, 1, 0, 0], r.wallLoss_dB.LTE)).toBe(17);
    expect(obstacleLoss_dB([1, 1, 0, 0], r.wallLoss_dB.NR)).toBe(26);
  });
  it('RSRP 100 м, 2 қабырға', () => {
    expect(rsrp_dBm(30, 0, fspl_dB(1850, 100) + 17, 2, 0)).toBeCloseTo(-66.78, 1);
    expect(rsrp_dBm(34, 0, fspl_dB(3650, 100) + 26, 2, 0)).toBeCloseTo(-77.69, 1);
  });
  it('бағыттылық', () => {
    expect(directionalLoss(0, 10, 0, 0, 0).aDir_dB).toBeCloseTo(0, 9);
    const az = 32.5 * Math.PI / 180;
    expect(directionalLoss(Math.sin(az) * 10, Math.cos(az) * 10, 0, 0, 0).aDir_dB).toBeCloseTo(3, 6);
    expect(directionalLoss(0, -10, 0, 0, 0).aDir_dB).toBe(30);
  });
  it('шу және SINR', () => {
    expect(noise_dBm(15000, 10)).toBeCloseTo(-122.24, 2);
    expect(noise_dBm(30000, 10)).toBeCloseTo(-119.23, 2);
    const s = sinr_dB(dbmToMw(-80), dbmToMw(-95), 1, dbmToMw(-122.24));
    expect(s).toBeCloseTo(14.99, 1);
    expect(sinr_dB(dbmToMw(-80), dbmToMw(-90), 1, dbmToMw(-122.24))).toBeLessThan(s);
  });
  it('аналитикалық қашықтық', () => {
    expect(maxRange_m(30, 0, 2, -100, 0, 0, 1850).lMax_dB).toBe(128);
    expect(Math.abs(maxRange_m(30, 0, 2, -100, 2 * 15 + 17, 0, 1850).d_m - 145)).toBeLessThan(1);
    expect(Math.abs(maxRange_m(34, 0, 2, -100, 2 * 18 + 26, 0, 3650).d_m - 20.7)).toBeLessThan(0.1);
  });
});

describe('q, β, табалдырық, өшіру', () => {
  const e = new Engine();
  it('q RSRP-ті өзгертпейді, β RSRP/SINR-ді өзгертпейді', () => {
    const a = buildPreset('initial');
    const r1 = e.compute(a), r2 = e.compute({ ...a, q: 0.25 }), r3 = e.compute({ ...a, beta: 0.5 });
    expect(Array.from(r2.points.LTE.rsrp)).toEqual(Array.from(r1.points.LTE.rsrp));
    expect(r2.coverage.indoor.dl.LTE!).toBeGreaterThan(r1.coverage.indoor.dl.LTE!);
    expect(Array.from(r3.points.NR.sinr)).toEqual(Array.from(r1.points.NR.sinr));
    expect(r3.capacity.byTech.NR.available_Mbps).toBeCloseTo(r1.capacity.byTech.NR.available_Mbps / 2, 6);
    expect(r2.warnings.map(w => w.code)).toContain('qBeta');
  });
  it('пайдаланушылар саны RSRP-ке әсер етпейді', () => {
    const a = buildPreset('initial');
    const r1 = e.compute(a), r2 = e.compute({ ...a, load: { ...a.load, people: 9000 } });
    expect(Array.from(r2.points.NR.rsrp)).toEqual(Array.from(r1.points.NR.rsrp));
    expect(r2.capacity.demand_Mbps).toBeGreaterThan(r1.capacity.demand_Mbps);
  });
  it('табалдырық қосылған', () => {
    const a = buildPreset('initial');
    const r1 = e.compute(a);
    const i = 100;
    const t = { ...a.thresholds, rsrp_dBm: r1.points.LTE.rsrp[i], sinr_dB: r1.points.LTE.sinr[i] };
    expect(e.compute({ ...a, thresholds: t }).points.LTE.pass[i]).toBe(1);
    const t2 = { ...t, sinr_dB: r1.points.LTE.sinr[i] + 1e-9 };
    expect(e.compute({ ...a, thresholds: t2 }).points.LTE.pass[i]).toBe(0);
  });
  it('барлық соталар өшірулі: 0, NaN/Infinity жоқ', () => {
    const a = buildPreset('initial');
    const r0 = e.compute({ ...a, cells: a.cells.map(c => ({ ...c, enabled: false })) });
    expect(r0.coverage.outdoor.dl.any).toBe(0);
    expect(r0.coverage.indoor.dl.any).toBe(0);
    expect(r0.capacity.byTech.LTE.available_Mbps).toBe(0);
    expect(r0.capacity.byTech.NR.loadPercent).toBeNull();
    expect(r0.warnings.map(w => w.code)).toContain('allOff');
    const txt = JSON.stringify(r0.capacity);
    expect(txt.includes('NaN') || txt.includes('Infinity')).toBe(false);
  });
  it('станцияны жылжыту және қуат', () => {
    const a = buildPreset('initial');
    const r1 = e.compute(a);
    const moved = { ...a, sites: a.sites.map(s => s.id === 'BS-1' ? { ...s, x: 40 } : s) };
    expect(e.compute(moved).coverage.outdoor.dl.LTE).not.toBe(r1.coverage.outdoor.dl.LTE);
    const pw = { ...a, cells: a.cells.map(c => c.id === 'BS-1-LTE' ? { ...c, power_W: 40 } : c) };
    const r2 = e.compute(pw);
    const i = Array.from(r1.points.LTE.serving).findIndex(s => s === 0);
    expect(r1.points.LTE.rsrp[i] - r2.points.LTE.rsrp[i]).toBeCloseTo(3.0103, 3);
  });
  it('нүктені талдау тор мәнімен сәйкес', () => {
    const a = buildPreset('initial');
    const r1 = e.compute(a, 0, { includeGrid: true });
    const g = r1.grid!;
    const i = 5000;
    const ins = e.inspect(a, 'NR', { x: g.x[i], y: g.y[i], z: g.z[i], zoneId: g.zone[i], floor: g.floor[i] });
    expect(ins.serving!.rsrp_dBm).toBeCloseTo(r1.points.NR.rsrp[i], 9);
    expect(ins.sinr_dB!).toBeCloseTo(r1.points.NR.sinr[i], 9);
  });
});
