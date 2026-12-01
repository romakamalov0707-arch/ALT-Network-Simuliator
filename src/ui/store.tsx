import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AssignMode, Grid, Results, Scenario, Tech } from '../model/types';
import { Engine } from '../model/engine';
import type { Layer, TechView } from './colors';
import { STORAGE_KEY } from '../model/scenarios';
import { exportPayload } from '../model/validation';
import type { OptResult, SensRow } from '../model/optimize';

export type Focus =
  | { kind: 'building'; block: number; floor: number }
  | { kind: 'station'; siteId: string; tech: Tech }
  | { kind: 'dot'; cellId: string; block: number; floor: number }
  | { kind: 'point'; tech: Tech; point: { x: number; y: number; z: number; zoneId: number; floor: number } };

export type Panel = 'map' | 'equipment' | 'load' | 'calc' | 'compare' | 'settings' | 'learn' | 'about';

export interface UiState {
  tech: TechView;
  layer: Layer;
  showBeams: boolean;
  pointMode: boolean;
  editMode: boolean;
  drawer: Panel | null;
  assignMode: AssignMode;
}

export interface BaselineSummary {
  name: string;
  outdoor: number | null; indoor: number | null;
  outdoorT: Record<Tech, number | null>; indoorT: Record<Tech, number | null>;
  served: number;
}

export interface CompareRow {
  coverage: { outdoor: Results['coverage']['outdoor']; indoor: Results['coverage']['indoor'] };
  capacity: Results['capacity']['byTech'];
  balanced: { LTE: { served_Mbps: number; unserved_Mbps: number; uncovered_Mbps: number; demand_Mbps: number }; NR: { served_Mbps: number; unserved_Mbps: number; uncovered_Mbps: number; demand_Mbps: number }; problemFloors: number; problemPairs: number };
  overloadedMax: number;
  cells: number;
  sites: number;
  q: number;
  beta: number;
  deficits: number;
}

interface Ctx {
  scenario: Scenario;
  update: (fn: (s: Scenario) => Scenario) => void;
  replace: (s: Scenario, opts?: { baseline?: boolean; name?: string }) => void;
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
  compare: (scs: Scenario[]) => Promise<CompareRow[]>;
  optimize: (sc: Scenario, onProgress?: (p: number) => void) => Promise<OptResult>;
  sensitivity: (sc: Scenario, qs: number[], betas: number[]) => Promise<SensRow[]>;
  baseline: BaselineSummary | null;
  toast: (msg: string) => void;
}

export const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error('AppCtx');
  return c;
};

type Waiter = { resolve: (v: any) => void; reject: (e: Error) => void; progress?: (p: number) => void };

export function AppProvider({ initial, initialName, children, toast }: { initial: Scenario; initialName: string; children: React.ReactNode; toast: (m: string) => void }) {
  const [scenario, setScenario] = useState<Scenario>(initial);
  const [results, setResults] = useState<Results | null>(null);
  const [grid, setGrid] = useState<Grid | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ui, setUiState] = useState<UiState>({ tech: 'both', layer: 'pass', showBeams: true, pointMode: false, editMode: false, drawer: null, assignMode: 'balanced' });
  const [stack, setStack] = useState<Focus[]>([]);
  const [baseline, setBaseline] = useState<BaselineSummary | null>(null);
  const wantBaseline = useRef<string | null>(initialName);
  const worker = useRef<Worker | null>(null);
  const rev = useRef(0);
  const reqId = useRef(0);
  const waiters = useRef(new Map<number, Waiter>());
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
        if (r.grid) grids.current.set(r.geomKey, r.grid); // тор геометрия кілтімен сақталады
        if (r.revision !== rev.current) return; // ескірген нәтиже: метрикалар да, тор да жаңартылмайды
        const g = grids.current.get(r.geomKey);
        if (!g) { post(latest.current, true); return; } // тор жоқ — қайта сұрау
        setGrid(g);
        setResults(r);
        setBusy(false);
        setError(null);
        if (wantBaseline.current) {
          const name = wantBaseline.current;
          wantBaseline.current = null;
          const b = r.capacity.balanced;
          setBaseline({
            name,
            outdoor: r.coverage.outdoor.dl.any, indoor: r.coverage.indoor.dl.any,
            outdoorT: { LTE: r.coverage.outdoor.dl.LTE, NR: r.coverage.outdoor.dl.NR },
            indoorT: { LTE: r.coverage.indoor.dl.LTE, NR: r.coverage.indoor.dl.NR },
            served: b ? b.byTech.LTE.served_Mbps + b.byTech.NR.served_Mbps : 0,
          });
        }
      } else if (m.type === 'progress') {
        waiters.current.get(m.id)?.progress?.(m.done / Math.max(1, m.total));
      } else if (m.type === 'compare' || m.type === 'optimize' || m.type === 'sensitivity') {
        const w2 = waiters.current.get(m.id);
        waiters.current.delete(m.id);
        w2?.resolve(m.type === 'optimize' ? m.result : m.rows);
      } else if (m.type === 'error') {
        if (m.id !== undefined) {
          const w2 = waiters.current.get(m.id);
          waiters.current.delete(m.id);
          w2?.reject(new Error(m.message));
        } else if (m.revision === rev.current) {
          setBusy(false);
          setError(m.message);
        }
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

  // Жергілікті автосақтау (тек осы браузерде)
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
  const replace = useCallback((s: Scenario, opts?: { baseline?: boolean; name?: string }) => {
    if (opts?.baseline !== false) wantBaseline.current = opts?.name ?? s.preset;
    setScenario(s);
  }, []);
  const setUi = useCallback((p: Partial<UiState>) => setUiState(u => ({ ...u, ...p })), []);
  const pushFocus = useCallback((f: Focus) => setStack(s => [...s, f]), []);
  const popFocus = useCallback(() => setStack(s => s.slice(0, -1)), []);
  const replaceTop = useCallback((f: Focus) => setStack(s => [...s.slice(0, -1), f]), []);
  const clearFocus = useCallback(() => setStack([]), []);

  const request = useCallback(<T,>(msg: Record<string, unknown>, progress?: (p: number) => void) => new Promise<T>((resolve, reject) => {
    const id = ++reqId.current;
    waiters.current.set(id, { resolve, reject, progress });
    worker.current?.postMessage({ ...msg, id });
  }), []);
  const compare = useCallback((scs: Scenario[]) => request<CompareRow[]>({ type: 'compare', scenarios: scs }), [request]);
  const optimize = useCallback((sc: Scenario, onProgress?: (p: number) => void) => request<OptResult>({ type: 'optimize', scenario: sc, rounds: 3 }, onProgress), [request]);
  const sensitivity = useCallback((sc: Scenario, qs: number[], betas: number[]) => request<SensRow[]>({ type: 'sensitivity', scenario: sc, qs, betas }), [request]);

  // Жойылған нысанға сілтейтін фокус қалмауы керек
  useEffect(() => {
    setStack(s => s.filter(f => f.kind !== 'dot' || scenario.cells.some(c => c.id === f.cellId))
      .filter(f => f.kind !== 'station' || scenario.sites.some(x => x.id === f.siteId))
      .filter(f => f.kind !== 'building' || scenario.campus.buildings.some(b => b.id === f.block)));
  }, [scenario]);

  const value: Ctx = {
    scenario, update, replace, results, grid, busy, error, retry, ui, setUi, stack, pushFocus, popFocus, replaceTop, clearFocus,
    engine, compare, optimize, sensitivity, baseline, toast,
  };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
