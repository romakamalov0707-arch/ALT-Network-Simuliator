// Canvas жылу қабаты: тор нүктелері → сурет (SVG ішіне орналастырылады).
import type { Grid, Rect, Results } from '../model/types';
import { LEVEL_COLORS, NO_COVERAGE, rsrpClass, sinrClass, type Layer, type TechView } from './colors';

export interface PointValue { rsrp: number | null; sinr: number | null; pass: boolean; tech: 'LTE' | 'NR' | null }

/** Нүктедегі мән; «Екеуі де» режимінде әр көрсеткіш үшін ең жақсы технология. */
export function pointValue(res: Results, i: number, tech: TechView): PointValue {
  const L = res.points.LTE, N = res.points.NR;
  const val = (a: number) => (Number.isFinite(a) ? a : null);
  if (tech !== 'both') {
    const P = tech === 'LTE' ? L : N;
    return { rsrp: val(P.rsrp[i]), sinr: val(P.sinr[i]), pass: !!P.pass[i], tech };
  }
  const rl = val(L.rsrp[i]), rn = val(N.rsrp[i]);
  const sl = val(L.sinr[i]), sn = val(N.sinr[i]);
  const rsrp = rl === null ? rn : rn === null ? rl : Math.max(rl, rn);
  const sinr = sl === null ? sn : sn === null ? sl : Math.max(sl, sn);
  return { rsrp, sinr, pass: !!(L.pass[i] | N.pass[i]), tech: rl === null && rn === null ? null : (rn ?? -Infinity) > (rl ?? -Infinity) ? 'NR' : 'LTE' };
}

export function colorFor(v: PointValue, layer: Layer): string {
  if (v.rsrp === null) return NO_COVERAGE;
  if (layer === 'rsrp') return LEVEL_COLORS[rsrpClass(v.rsrp)];
  if (layer === 'sinr') return v.sinr === null ? NO_COVERAGE : LEVEL_COLORS[sinrClass(v.sinr)];
  return v.pass ? LEVEL_COLORS[0] : LEVEL_COLORS[4];
}

export function renderHeat(grid: Grid, res: Results, tech: TechView, layer: Layer, zoneId: number, floor: number, rect: Rect, pxPerM = 6): string {
  const f = grid.floors.find(g => g.zoneId === zoneId && g.floor === floor);
  if (!f || typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(rect.w * pxPerM));
  canvas.height = Math.max(1, Math.round(rect.h * pxPerM));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  for (let i = f.start; i < f.start + f.count; i++) {
    ctx.fillStyle = colorFor(pointValue(res, i, tech), layer);
    const x0 = (grid.x[i] - grid.dx[i] / 2 - rect.x) * pxPerM;
    const y0 = (rect.y + rect.h - (grid.y[i] + grid.dy[i] / 2)) * pxPerM;
    ctx.fillRect(Math.floor(x0), Math.floor(y0), Math.ceil(grid.dx[i] * pxPerM) + 0.5, Math.ceil(grid.dy[i] * pxPerM) + 0.5);
  }
  return canvas.toDataURL('image/png');
}
