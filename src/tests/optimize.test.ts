import { describe, it, expect } from 'vitest';
import { applyMove, optimize, score, sensitivity } from '../model/optimize';
import { Engine } from '../model/engine';
import { buildPreset } from '../model/scenarios';

describe('оңтайландыру және сезімталдық', () => {
  it('оңтайландыру нақты есептеу арқылы мақсат функциясын жақсартады', () => {
    const sc = buildPreset('optimizedCandidate');
    const t0 = Date.now();
    const res = optimize(sc, { rounds: 2 });
    console.log('optimize ms', Date.now() - t0, 'evaluated', res.evaluated, res.steps.map(s => JSON.stringify(s.move) + ' ' + s.after.value.toFixed(1)).join(' | '), 'start', res.start.value.toFixed(1));
    expect(res.final.value).toBeLessThanOrEqual(res.start.value);
    // Қайта есептеу ұсынылған нәтижені растайды (дайын мән емес)
    const e = new Engine();
    expect(score(res.scenario, e.compute(res.scenario)).value).toBeCloseTo(res.final.value, 6);
    expect(res.scenario.q).toBe(sc.q);
    expect(res.scenario.beta).toBe(sc.beta);
  });
  it('қуатты азайту қадамы тек сол алаңның ұяшықтарына әсер етеді', () => {
    const sc = buildPreset('initial');
    const n = applyMove(sc, { kind: 'power', siteId: 'BS-1', factor: 0.5 });
    expect(n.cells.find(c => c.id === 'BS-1-LTE')!.power_W).toBe(40);
    expect(n.cells.find(c => c.id === 'BS-2-LTE')!.power_W).toBe(80);
  });
  it('q × β кестесі: q қамтуға, β тек сыйымдылыққа әсер етеді', () => {
    const rows = sensitivity(buildPreset('optimizedCandidate'), [1, 0.1], [1, 0.5]);
    const a = rows.find(r => r.q === 0.1 && r.beta === 1)!, b = rows.find(r => r.q === 0.1 && r.beta === 0.5)!;
    expect(a.outdoor).toBe(b.outdoor);
    expect(b.available).toBeCloseTo(a.available / 2, 6);
    expect(rows.find(r => r.q === 1 && r.beta === 1)!.outdoor!).toBeLessThan(a.outdoor!);
  });
});
