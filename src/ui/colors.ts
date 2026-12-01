// Ақпараттық қабаттардың түстері (ТЗ 11.1, 5.4).
export const LEVEL_COLORS = ['#237A51', '#82B77B', '#D5B85F', '#E19A57', '#C65B59'];
export const NO_COVERAGE = '#B7C1CC';
export const TECH_COLOR = { LTE: '#397DCE', NR: '#239A72' } as const;
export const ACCENT = '#155BB8';

/** rsrp/sinr/pass — радио қабаттары; load — сұраныстың қызмет көрсетілген үлесі; off — жылу қабаты жоқ. */
export type Layer = 'rsrp' | 'sinr' | 'pass' | 'load' | 'off';
export type TechView = 'LTE' | 'NR' | 'both';

export function rsrpClass(v: number): number {
  return v >= -80 ? 0 : v >= -90 ? 1 : v >= -100 ? 2 : v >= -110 ? 3 : 4;
}
export function sinrClass(v: number): number {
  return v >= 20 ? 0 : v >= 13 ? 1 : v >= 5 ? 2 : v >= 0 ? 3 : 4;
}
/** Қызмет көрсетілген үлес: 1 → толық, 0,5–1 → ішінара, 0–0,5 → көп бөлігі жоқ, 0 → мүлдем жоқ. */
export function loadClass(f: number): number {
  return f >= 0.999 ? 0 : f >= 0.5 ? 2 : f > 0 ? 3 : 4;
}
export function rsrpColor(v: number | null): string { return v === null || !Number.isFinite(v) ? NO_COVERAGE : LEVEL_COLORS[rsrpClass(v)]; }
export function sinrColor(v: number | null): string { return v === null || !Number.isFinite(v) ? NO_COVERAGE : LEVEL_COLORS[sinrClass(v)]; }
