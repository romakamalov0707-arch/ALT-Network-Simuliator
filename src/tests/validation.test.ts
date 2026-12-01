import { describe, it, expect } from 'vitest';
import { buildPreset, setFloorCount } from '../model/scenarios';
import { exportPayload, parseImport, validateScenario } from '../model/validation';
import { Engine } from '../model/engine';

describe('сақтау, импорт, тексеру', () => {
  it('экспорт → импорт бірдей параметрлер мен нәтиже береді', () => {
    const a = { ...buildPreset('expanded'), q: 0.37, beta: 0.8 };
    const b = parseImport(JSON.stringify(exportPayload(a)));
    expect(b.ok).toBe(true);
    expect(b.scenario).toEqual(a);
    const e = new Engine();
    const r1 = e.compute(a), r2 = new Engine().compute(b.scenario!);
    expect(r2.coverage.outdoor.dl).toEqual(r1.coverage.outdoor.dl);
    expect(r2.capacity.byTech).toEqual(r1.capacity.byTech);
  });
  it('бүлінген JSON қазақша қатемен қабылданбайды', () => {
    const r = parseImport('{ бұл JSON емес');
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/JSON/);
    expect(parseImport(JSON.stringify({ app: 'x' })).ok).toBe(false);
  });
  it('шектен тыс мәндер қабылданбайды', () => {
    const bad = { ...buildPreset('initial'), q: 1.5 };
    expect(validateScenario(bad).ok).toBe(false);
    const nan = { ...buildPreset('initial'), beta: NaN };
    expect(validateScenario(nan).ok).toBe(false);
    const sc = buildPreset('initial');
    const b1 = sc.cells.find(c => c.zoneId === 1)!;
    const wrong = { ...sc, cells: [...sc.cells, { ...b1, id: 'X', floor: 0 }] };
    expect(validateScenario(wrong).ok).toBe(false); // 1-блокта жертөле жоқ
    const overlap = { ...sc, campus: { ...sc.campus, buildings: sc.campus.buildings.map(b => (b.id === 1 ? { ...b, x: 70 } : b)) } };
    expect(validateScenario(overlap).ok).toBe(false);
  });
  it('құрылымы бұзылған импорт құлатпайды, қате қайтарады', () => {
    const base = buildPreset('initial');
    const cases: unknown[] = [
      null, 42, [], { ...base, campus: 'x' }, { ...base, cells: {} }, { ...base, cells: [null] },
      { ...base, cells: [{ ...base.cells[5], profileId: 'XXX' }] },
      { ...base, cells: [{ ...base.cells[5], tech: 'NR' }] }, // профиль LTE, техн. NR
      { ...base, cells: [{ ...base.cells[5], floor: 1.5 }] },
      { ...base, cells: [{ ...base.cells[5], power_W: -1 }] },
      { ...base, preset: 'hack' },
      { ...base, campus: { ...base.campus, buildings: [null] } },
      { ...base, sites: [{ id: 5 }] },
    ];
    for (const c of cases) {
      const r = validateScenario(c);
      expect(r.ok).toBe(false);
      expect(r.errors.length).toBeGreaterThan(0);
    }
    expect(parseImport(JSON.stringify({ app: 'alt-network-simulator', version: 1, scenario: { version: 1 } })).ok).toBe(false);
  });
  it('ұяшық санын өзгерту тұрақты ID береді', () => {
    const s = setFloorCount(buildPreset('initial'), 2, 5, 'LTE', 2);
    expect(s.cells.filter(c => c.zoneId === 2 && c.floor === 5 && c.tech === 'LTE').map(c => c.id)).toEqual(['B2-F05-LTE-01', 'B2-F05-LTE-02']);
    expect(buildPreset('initial').cells.some(c => c.id === 'B5-B1-NR-01')).toBe(true);
  });
});
