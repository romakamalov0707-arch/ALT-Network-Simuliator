import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Grid, Results, Scenario, Tech } from '../model/types';
import { Engine } from '../model/engine';
import type { Layer, TechView } from './colors';
import { STORAGE_KEY } from '../model/scenarios';
import { exportPayload } from '../model/validation';

export type Focus =
  | { kind: 'building'; block: number; floor: number }
  | { kind: 'station'; siteId: string; tech: Tech }
  | { kind: 'dot'; cellId: string; block: number; floor: number }
  | { kind: 'point'; tech: Tech; point: { x: number; y: number; z: number; zoneId: number; floor: number } };

export type Panel = 'map' | 'equipment' | 'load' | 'calc' | 'compare' | 'settings' | 'about';

export interface UiState {
  tech: TechView;
  layer: Layer;
  showBeams: boolean;
  pointMode: boolean;
  editMode: boolean;
  drawer: Panel | null;
}

export interface BaselineSummary { outdoor: number | null; indoor: number | null; outdoorT: Record<Tech, number | null>; indoorT: Record<Tech, number | null>; available: number }

interface Ctx {
  scenario: Scenario;
  update: (fn: (s: Scenario) => Scenario) => void;
  replace: (s: Scenario, opts?: { baseline?: boolean }) => void;
  results: Results | null;
  grid: Grid | null;
  busy: boolean;
  ui: UiState;
  setUi: (p: Partial<UiState>) => void;
  stack: Focus[];
  pushFocus: (f: Focus) => void;
  popFocus: () => void;
  replaceTop: (f: Focus) => void;
  clearFocus: () => void;
  engine: Engine;
  compare: (scs: Scenario[]) => Promise<CompareRow[]>;
  baseline: BaselineSummary | null;
  toast: (msg: string) => void;
}

export interface CompareRow {
  coverage: { outdoor: Results['coverage']['outdoor']; indoor: Results['coverage']['indoor'] };
  capacity: Results['capacity']['byTech'];
  deficits: number;
}

export const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error('AppCtx');
  return c;
};

export function AppProvider({ initial, children, toast }: { initial: Scenario; children: React.ReactNode; toast: (m: string) => void }) {
  const [scenario, setScenario] = useState<Scenario>(initial);
  const [results, setResults] = useState<Results | null>(null);
  const [grid, setGrid] = useState<Grid | null>(null);
  const [busy, setBusy] = useState(true);
  const [ui, setUiState] = useState<UiState>({ tech: 'both', layer: 'pass', showBeams: true, pointMode: false, editMode: false, drawer: null });
  const [stack, setStack] = useState<Focus[]>([]);
  const [baseline, setBaseline] = useState<BaselineSummary | null>(null);
  const wantBaseline = useRef(true);
  const worker = useRef<Worker | null>(null);
  const rev = useRef(0);
  const cmpId = useRef(0);
  const cmpWait = useRef(new Map<number, (rows: CompareRow[]) => void>());
  const engine = useMemo(() => new Engine(), []);

  useEffect(() => {
    const w = new Worker(new URL('../model/compute.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === 'result') {
        const r: Results = m.result;
        if (r.grid) setGrid(r.grid);
        if (r.revision !== rev.current) return; // ескірген нәтиже
        setResults(r);
        setBusy(false);
        if (wantBaseline.current) {
          wantBaseline.current = false;
          setBaseline({
            outdoor: r.coverage.outdoor.dl.any, indoor: r.coverage.indoor.dl.any,
            outdoorT: { LTE: r.coverage.outdoor.dl.LTE, NR: r.coverage.outdoor.dl.NR },
            indoorT: { LTE: r.coverage.indoor.dl.LTE, NR: r.coverage.indoor.dl.NR },
            available: r.capacity.byTech.LTE.available_Mbps + r.capacity.byTech.NR.available_Mbps,
          });
        }
      } else if (m.type === 'compare') {
        cmpWait.current.get(m.id)?.(m.rows);
        cmpWait.current.delete(m.id);
      } else if (m.type === 'error') {
        setBusy(false);
        console.error(m.message);
      }
    };
    worker.current = w;
    return () => w.terminate();
  }, []);

  useEffect(() => {
    setBusy(true);
    const t = setTimeout(() => {
      rev.current += 1;
      worker.current?.postMessage({ type: 'compute', revision: rev.current, scenario });
    }, 160);
    return () => clearTimeout(t);
  }, [scenario]);

  // Жергілікті автосақтау (тек осы браузерде)
  useEffect(() => {
    const t = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(exportPayload(scenario))); } catch { /* жад қолжетімсіз */ }
    }, 800);
    return () => clearTimeout(t);
  }, [scenario]);

  const update = useCallback((fn: (s: Scenario) => Scenario) => setScenario(s => {
    const n = fn(s);
    return n === s ? s : { ...n, preset: 'custom' };
  }), []);
  const replace = useCallback((s: Scenario, opts?: { baseline?: boolean }) => {
    if (opts?.baseline !== false) wantBaseline.current = true;
    setScenario(s);
  }, []);
  const setUi = useCallback((p: Partial<UiState>) => setUiState(u => ({ ...u, ...p })), []);
  const pushFocus = useCallback((f: Focus) => setStack(s => [...s, f]), []);
  const popFocus = useCallback(() => setStack(s => s.slice(0, -1)), []);
  const replaceTop = useCallback((f: Focus) => setStack(s => [...s.slice(0, -1), f]), []);
  const clearFocus = useCallback(() => setStack([]), []);
  const compare = useCallback((scs: Scenario[]) => new Promise<CompareRow[]>(res => {
    const id = ++cmpId.current;
    cmpWait.current.set(id, res);
    worker.current?.postMessage({ type: 'compare', id, scenarios: scs });
  }), []);

  // Жойылған ұяшыққа сілтейтін фокус қалмауы керек
  useEffect(() => {
    setStack(s => s.filter(f => f.kind !== 'dot' || scenario.cells.some(c => c.id === f.cellId))
      .filter(f => f.kind !== 'station' || scenario.sites.some(x => x.id === f.siteId))
      .filter(f => f.kind !== 'building' || scenario.campus.buildings.some(b => b.id === f.block)));
  }, [scenario]);

  const value: Ctx = {
    scenario, update, replace, results, grid, busy, ui, setUi, stack, pushFocus, popFocus, replaceTop, clearFocus,
    engine, compare, baseline, toast,
  };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
