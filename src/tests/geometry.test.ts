import { describe, it, expect } from 'vitest';
import { generateGrid } from '../model/geometry';
import { buildPreset } from '../model/scenarios';

describe('геометрия және тор', () => {
  const sc = buildPreset('initial');
  const g = generateGrid(sc.campus);
  it('нүктелер саны 10226 (3275/6951)', () => {
    expect(g.n).toBe(10226);
    let out = 0; for (let i = 0; i < g.n; i++) if (g.zone[i] === 0) out++;
    expect(out).toBe(3275);
    expect(g.n - out).toBe(6951);
    expect(g.outdoorMethod).toBe('center');
  });
  it('аудандар', () => {
    const sum = (z: number) => { let s = 0, c = 0; for (let i = 0; i < g.n; i++) if (g.zone[i] === z) { s += g.area[i]; c++; } return [c, s]; };
    expect([0, 1, 2, 3, 4, 5].map(sum)).toEqual([[3275, 13100], [520, 2000], [2700, 10800], [690, 2700], [720, 2800], [2321, 9260]]);
    expect(sc.campus.buildings.reduce((s, b) => s + b.w * b.h, 0)).toBe(4900);
  });
  it('өзгертілген геометрияда дәл қиып алу ауданды сақтайды', () => {
    const c2 = JSON.parse(JSON.stringify(sc.campus));
    c2.buildings[0].x = 85.5;
    const g2 = generateGrid(c2);
    expect(g2.outdoorMethod).toBe('clip');
    let s = 0; for (let i = 0; i < g2.n; i++) if (g2.zone[i] === 0) s += g2.area[i];
    expect(s).toBeCloseTo(13100, 6);
  });
});
