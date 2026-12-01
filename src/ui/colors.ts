// Ақпараттық қабаттардың түстері.
export const LEVEL_COLORS = ['#237A51', '#82B77B', '#D5B85F', '#E19A57', '#C65B59'];
export const NO_COVERAGE = '#B7C1CC';
export const TECH_COLOR = { LTE: '#397DCE', NR: '#239A72' } as const;
export const ACCENT = '#155BB8';

/** rsrp — сигнал қуаты 5 деңгейде; pass — RSRP ≥ табалдырық (иә/жоқ); off — жылу қабаты жоқ. */
export type Layer = 'rsrp' | 'pass' | 'off';
export type TechView = 'LTE' | 'NR' | 'both';

export function rsrpClass(v: number): number {
  return v >= -80 ? 0 : v >= -90 ? 1 : v >= -100 ? 2 : v >= -110 ? 3 : 4;
}
export function rsrpColor(v: number | null): string { return v === null || !Number.isFinite(v) ? NO_COVERAGE : LEVEL_COLORS[rsrpClass(v)]; }
