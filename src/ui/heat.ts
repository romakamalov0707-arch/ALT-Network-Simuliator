// Canvas жылу қабаты: тор нүктелері → сурет (SVG ішіне орналастырылады).
import type { Grid, Rect, Results, Tech } from '../model/types';
import { LEVEL_COLORS, NO_COVERAGE, loadClass, rsrpClass, sinrClass, type Layer, type TechView } from './colors';

export interface PointValue { rsrp: number | null; sinr: number | null; pass: boolean; served: number | null; tech: Tech | null }

/**
 * Нүктедегі мән. «Екеуі де» режимінде барлық көрсеткіштер БІР технологиядан алынады (бір қосылыс):
 * талапқа сай технология басым; екеуі де сай болса немесе екеуі де сай болмаса — SINR жоғарысы.
 * Бір технологияның RSRP-і мен екіншісінің SINR-ін біріктірмейміз.
 */
export function pointValue(res: Results, i: number, tech: TechView): PointValue {
  const val = (a: number) => (Number.isFinite(a) ? a : null);
  const pick = (t: Tech): PointValue => {
    const P = res.points[t];
    return { rsrp: val(P.rsrp[i]), sinr: val(P.sinr[i]), pass: !!P.pass[i], served: P.servedFrac ? P.servedFrac[i] : null, tech: t };
  };
  if (tech !== 'both') return pick(tech);
  const L = pick('LTE'), N = pick('NR');
  if (L.rsrp === null && N.rsrp === null) return { rsrp: null, sinr: null, pass: false, served: null, tech: null };
  if (L.rsrp === null) return N;
  if (N.rsrp === null) return L;
  if (L.pass !== N.pass) return L.pass ? L : N;
  if (L.pass && N.pass && (L.served ?? 1) !== (N.served ?? 1)) return (L.served ?? 1) > (N.served ?? 1) ? L : N;
  return (N.sinr ?? -Infinity) > (L.sinr ?? -Infinity) ? N : L;
}

export function colorFor(v: PointValue, layer: Layer): string {
  if (v.rsrp === null) return NO_COVERAGE;
  if (layer === 'rsrp') return LEVEL_COLORS[rsrpClass(v.rsrp)];
  if (layer === 'sinr') return v.sinr === null ? NO_COVERAGE : LEVEL_COLORS[sinrClass(v.sinr)];
  if (layer === 'load') return !v.pass ? NO_COVERAGE : LEVEL_COLORS[loadClass(v.served ?? 0)];
  return v.pass ? LEVEL_COLORS[0] : LEVEL_COLORS[4];
}

export function renderHeat(grid: Grid, res: Results, tech: TechView, layer: Layer, zoneId: number, floor: number, rect: Rect, pxPerM = 6, highlight?: { tech: Tech; cell: number }): string {
  if (layer === 'off') return '';
  const f = grid.floors.find(g => g.zoneId === zoneId && g.floor === floor);
  if (!f || typeof document === 'undefined' || grid.n !== res.points.LTE.rsrp.length) return '';
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(rect.w * pxPerM));
  canvas.height = Math.max(1, Math.round(rect.h * pxPerM));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  for (let i = f.start; i < f.start + f.count; i++) {
    let col = colorFor(pointValue(res, i, tech), layer);
    if (highlight) {
      // Таңдалған ұяшықтың қызмет көрсету аймағы ерекшеленеді, қалғаны бозарады
      const a = res.points[highlight.tech].assigned;
      if (!a || a[i] !== highlight.cell) col = '#E9EEF4';
    }
    ctx.fillStyle = col;
    const x0 = (grid.x[i] - grid.dx[i] / 2 - rect.x) * pxPerM;
    const y0 = (rect.y + rect.h - (grid.y[i] + grid.dy[i] / 2)) * pxPerM;
    ctx.fillRect(Math.floor(x0), Math.floor(y0), Math.ceil(grid.dx[i] * pxPerM) + 0.5, Math.ceil(grid.dy[i] * pxPerM) + 0.5);
  }
  return canvas.toDataURL('image/png');
}
