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

export type Panel = 'map' | 'equipment' | 'load' | 'calc' | 'about';

export interface UiState {
  tech: TechView;
  layer: Layer;
  showBeams: boolean;
  pointMode: boolean;
  editMode: boolean;
  drawer: Panel | null;
}

interface Ctx {
  scenario: Scenario;
  update: (fn: (s: Scenario) => Scenario) => void;
  replace: (s: Scenario) => void;
  results: Results | null;
  grid: Grid | null;
  busy: boolean;
  error: string | null;
  retry: () => void;
  ui: UiState;
  setUi: (p: Partial<UiState>) => void;
  stack: Focus[];
  pushFocus: (f: Focus) => void;
  popFocus: () => void;
  replaceTop: (f: Focus) => void;
  clearFocus: () => void;
  engine: Engine;
  toast: (msg: string) => void;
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
  const [error, setError] = useState<string | null>(null);
  const [ui, setUiState] = useState<UiState>({ tech: 'both', layer: 'rsrp', showBeams: true, pointMode: false, editMode: false, drawer: null });
  const [stack, setStack] = useState<Focus[]>([]);
  const worker = useRef<Worker | null>(null);
  const rev = useRef(0);
  const grids = useRef(new Map<string, Grid>());
  const latest = useRef(scenario);
  latest.current = scenario;
  const engine = useMemo(() => new Engine(), []);

  const post = useCallback((sc: Scenario, resetGeom = false) => {
    rev.current += 1;
    setBusy(true);
    worker.current?.postMessage({ type: 'compute', revision: rev.current, scenario: sc, resetGeom });
  }, []);

  const startWorker = useCallback(() => {
    worker.current?.terminate();
    grids.current.clear();
    const w = new Worker(new URL('../model/compute.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === 'result') {
        const r: Results = m.result;
        if (r.grid) grids.current.set(r.geomKey, r.grid);
        if (r.revision !== rev.current) return; // ескірген нәтиже қолданылмайды
        const g = grids.current.get(r.geomKey);
        if (!g) { post(latest.current, true); return; }
        setGrid(g);
        setResults(r);
        setBusy(false);
        setError(null);
      } else if (m.type === 'error' && m.revision === rev.current) {
        setBusy(false);
        setError(m.message);
      }
    };
    w.onerror = ev => { setBusy(false); setError(ev.message || 'Worker'); };
    worker.current = w;
  }, [post]);

  useEffect(() => {
    startWorker();
    return () => worker.current?.terminate();
  }, [startWorker]);

  useEffect(() => {
    setBusy(true);
    const t = setTimeout(() => post(scenario), 160);
    return () => clearTimeout(t);
  }, [scenario, post]);

  // Осы браузерде автоматты сақтау
  useEffect(() => {
    const t = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(exportPayload(scenario))); } catch { /* жад қолжетімсіз */ }
    }, 800);
    return () => clearTimeout(t);
  }, [scenario]);

  const retry = useCallback(() => { setError(null); startWorker(); setTimeout(() => post(latest.current, true), 0); }, [startWorker, post]);
  const update = useCallback((fn: (s: Scenario) => Scenario) => setScenario(s => {
    const n = fn(s);
    return n === s ? s : { ...n, preset: 'custom' };
  }), []);
  const replace = useCallback((s: Scenario) => setScenario(s), []);
  const setUi = useCallback((p: Partial<UiState>) => setUiState(u => ({ ...u, ...p })), []);
  const pushFocus = useCallback((f: Focus) => setStack(s => [...s, f]), []);
  const popFocus = useCallback(() => setStack(s => s.slice(0, -1)), []);
  const replaceTop = useCallback((f: Focus) => setStack(s => [...s.slice(0, -1), f]), []);
  const clearFocus = useCallback(() => setStack([]), []);

  // Жойылған нысанға сілтейтін фокус қалмауы керек
  useEffect(() => {
    setStack(s => s.filter(f => f.kind !== 'dot' || scenario.cells.some(c => c.id === f.cellId))
      .filter(f => f.kind !== 'station' || scenario.sites.some(x => x.id === f.siteId)));
  }, [scenario]);

  const value: Ctx = {
    scenario, update, replace, results, grid, busy, error, retry, ui, setUi, stack, pushFocus, popFocus, replaceTop, clearFocus, engine, toast,
  };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
