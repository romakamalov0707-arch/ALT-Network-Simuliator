// Ақпараттық қабаттардың түстері (ТЗ 11.1, 5.4).
export const LEVEL_COLORS = ['#237A51', '#82B77B', '#D5B85F', '#E19A57', '#C65B59'];
export const NO_COVERAGE = '#B7C1CC';
export const TECH_COLOR = { LTE: '#397DCE', NR: '#239A72' } as const;
export const ACCENT = '#155BB8';

export type Layer = 'rsrp' | 'sinr' | 'pass';
export type TechView = 'LTE' | 'NR' | 'both';

export function rsrpClass(v: number): number {
  return v >= -80 ? 0 : v >= -90 ? 1 : v >= -100 ? 2 : v >= -110 ? 3 : 4;
}
export function sinrClass(v: number): number {
  return v >= 20 ? 0 : v >= 13 ? 1 : v >= 5 ? 2 : v >= 0 ? 3 : 4;
}
export function rsrpColor(v: number | null): string { return v === null || !Number.isFinite(v) ? NO_COVERAGE : LEVEL_COLORS[rsrpClass(v)]; }
export function sinrColor(v: number | null): string { return v === null || !Number.isFinite(v) ? NO_COVERAGE : LEVEL_COLORS[sinrClass(v)]; }

export function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
