// Canvas жылу қабаты: тор нүктелері → сурет (SVG ішіне орналастырылады).
import type { Grid, Rect, Results, Tech } from '../model/types';
import { LEVEL_COLORS, NO_COVERAGE, rsrpClass, type Layer, type TechView } from './colors';

/** Нүктедегі RSRP: таңдалған технология немесе «Екеуі де» режимінде күштірегі (технологиясы көрсетіледі). */
export function pointRsrp(res: Results, i: number, tech: TechView): { rsrp: number | null; tech: Tech | null } {
  const v = (t: Tech) => (Number.isFinite(res.points[t].rsrp[i]) ? res.points[t].rsrp[i] : null);
  if (tech !== 'both') return { rsrp: v(tech), tech };
  const l = v('LTE'), n = v('NR');
  if (l === null && n === null) return { rsrp: null, tech: null };
  if (n === null || (l !== null && l >= n)) return { rsrp: l, tech: 'LTE' };
  return { rsrp: n, tech: 'NR' };
}

export function colorFor(rsrp: number | null, layer: Layer, threshold: number): string {
  if (rsrp === null) return NO_COVERAGE;
  if (layer === 'rsrp') return LEVEL_COLORS[rsrpClass(rsrp)];
  return rsrp >= threshold ? LEVEL_COLORS[0] : LEVEL_COLORS[4];
}

export function renderHeat(
  grid: Grid, res: Results, tech: TechView, layer: Layer, threshold: number,
  zoneId: number, floor: number, rect: Rect, pxPerM = 6, highlight?: { tech: Tech; cell: number },
): string {
  if (layer === 'off') return '';
  const f = grid.floors.find(g => g.zoneId === zoneId && g.floor === floor);
  if (!f || typeof document === 'undefined' || grid.n !== res.points.LTE.rsrp.length) return '';
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(rect.w * pxPerM));
  canvas.height = Math.max(1, Math.round(rect.h * pxPerM));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  for (let i = f.start; i < f.start + f.count; i++) {
    let col = colorFor(pointRsrp(res, i, tech).rsrp, layer, threshold);
    // Таңдалған радиомодуль ең күшті сигнал беретін аймақ ерекшеленеді
    if (highlight && res.points[highlight.tech].serving[i] !== highlight.cell) col = '#E9EEF4';
    ctx.fillStyle = col;
    const x0 = (grid.x[i] - grid.dx[i] / 2 - rect.x) * pxPerM;
    const y0 = (rect.y + rect.h - (grid.y[i] + grid.dy[i] / 2)) * pxPerM;
    ctx.fillRect(Math.floor(x0), Math.floor(y0), Math.ceil(grid.dx[i] * pxPerM) + 0.5, Math.ceil(grid.dy[i] * pxPerM) + 0.5);
  }
  return canvas.toDataURL('image/png');
}
