import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppCtx, AppProvider, useApp, type Focus } from './ui/store';
import { CampusMap, type MapHandle } from './ui/CampusMap';
import { BuildingView } from './ui/BuildingView';
import { StationView } from './ui/StationView';
import { DotView } from './ui/DotView';
import { PointView } from './ui/PointView';
import { Drawer } from './ui/Panels';
import { LayerLegend } from './ui/Legend';
import { NavCtx } from './ui/ViewHeader';
import { Icon, Modal, Segmented } from './ui/common';
import { prefersReducedMotion, type VB } from './ui/useViewBox';
import { fmt, kk, mbps, pct } from './data/kk';
import { buildPreset, countCells, STORAGE_KEY } from './model/scenarios';
import { exportPayload, parseImport } from './model/validation';
import type { PresetName, Scenario } from './model/types';
import type { WarningCode } from './model/engine';

export default function App({ initial, restored }: { initial: Scenario; restored: boolean }) {
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const toast = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, msg }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3200);
  }, []);
  const toastShown = useRef(false);
  useEffect(() => {
    if (restored && !toastShown.current) { toastShown.current = true; toast(kk.restoredFromStorage); }
  }, []); // eslint-disable-line
  return (
    <AppProvider initial={initial} toast={toast}>
      <Shell />
      <div className="toasts" role="status" aria-live="polite">{toasts.map(t => <div key={t.id} className="toast">{t.msg}</div>)}</div>
    </AppProvider>
  );
}

const WARN_TEXT: Record<WarningCode, string> = {
  qBeta: kk.qBetaWarning, q0: kk.q0Warning, allOff: kk.allOffWarning, lteOff: kk.lteOffWarning, nrOff: kk.nrOffWarning,
  clipGrid: kk.clipWarning, powerAbove: kk.powerWarning, targetFail: kk.targetFailWarning, deficit: kk.deficitWarning, fineGrid: kk.fineGridWarning,
};

function Shell() {
  const app = useApp();
  const { scenario, stack, pushFocus, popFocus, ui, setUi } = app;
  const mapRef = useRef<MapHandle>(null);
  const saved = useRef<VB | null>(null);
  const returnEl = useRef<HTMLElement | null>(null);
  const [phase, setPhase] = useState<'idle' | 'in' | 'out'>('idle');
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const H = scenario.campus.height_m;

  const rectFor = useCallback((f: Focus): { vb: VB; key: string } => {
    if (f.kind === 'building' || f.kind === 'dot') {
      const b = scenario.campus.buildings.find(x => x.id === f.block)!;
      const pad = Math.max(b.w, b.h) * 0.15;
      return { vb: { x: b.x - pad, y: H - b.y - b.h - pad, w: b.w + 2 * pad, h: b.h + 2 * pad }, key: 'b' + b.id };
    }
    if (f.kind === 'station') {
      const s = scenario.sites.find(x => x.id === f.siteId)!;
      return { vb: { x: s.x - 18, y: H - s.y - 18, w: 36, h: 36 }, key: 's' + s.id };
    }
    const p = f.point;
    if (p.zoneId > 0) return rectFor({ kind: 'building', block: p.zoneId, floor: p.floor });
    return { vb: { x: p.x - 15, y: H - p.y - 15, w: 30, h: 30 }, key: 'p' };
  }, [scenario, H]);

  /** Картадан нысанды ашу: тегіс үлкейту → фокус күйі. */
  const open = useCallback((f: Focus) => {
    if (phase !== 'idle') return;
    if (stack.length > 0 || !mapRef.current) { pushFocus(f); return; }
    returnEl.current = document.activeElement as HTMLElement | null;
    saved.current = mapRef.current.getView();
    const { vb, key } = rectFor(f);
    setFocusKey(key); setPhase('in');
    mapRef.current.zoomTo(vb, () => { pushFocus(f); setPhase('idle'); });
  }, [phase, stack.length, pushFocus, rectFor]);

  const back = useCallback(() => {
    if (phase !== 'idle') return;
    if (stack.length > 1) { popFocus(); return; }
    if (stack.length === 0) return;
    const top = stack[0];
    const { vb } = rectFor(top);
    setPhase('out');
    const finish = () => {
      popFocus();
      mapRef.current?.setView(vb);
      const target = saved.current;
      const done = () => { setPhase('idle'); setFocusKey(null); returnEl.current?.focus?.({ preventScroll: true }); };
      if (target) mapRef.current?.animateTo(target, done); else { mapRef.current?.fit(); done(); }
    };
    if (prefersReducedMotion()) finish(); else setTimeout(finish, 160);
  }, [phase, stack, popFocus, rectFor]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (stack.length) { e.preventDefault(); back(); } else if (ui.drawer) setUi({ drawer: null });
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [stack.length, back, ui.drawer, setUi]);

  const inFocus = stack.length > 0;
  const dimmed = phase !== 'idle' || inFocus;

  return (
    <NavCtx.Provider value={{ back }}>
      <div className="app">
        <TopBar hidden={inFocus} />
        <main className="workspace">
          <div className={`map-layer ${inFocus && phase === 'idle' ? 'map-hidden' : ''}`}>
            <CampusMap ref={mapRef} dimmed={dimmed} focusKey={focusKey}
              onOpenBuilding={b => open({ kind: 'building', block: b, floor: 1 })}
              onOpenStation={s => open({ kind: 'station', siteId: s, tech: ui.tech === 'NR' ? 'NR' : 'LTE' })}
              onPickPoint={p => open({ kind: 'point', tech: ui.tech === 'NR' ? 'NR' : 'LTE', point: p })} />
            <div className={`legend-wrap ${dimmed ? 'hide' : ''}`}><LayerLegend /></div>
            <KpiBar hidden={dimmed} />
          </div>
          {stack.map((f, i) => {
            const active = i === stack.length - 1;
            return (
              <div key={i + f.kind} className={`layer ${active ? 'active' : 'below'} ${phase === 'out' ? 'leaving' : ''}`}>
                {f.kind === 'building' && <BuildingView block={f.block} floor={f.floor} active={active} />}
                {f.kind === 'station' && <StationView siteId={f.siteId} tech={f.tech} active={active} />}
                {f.kind === 'dot' && <DotView cellId={f.cellId} block={f.block} floor={f.floor} active={active} />}
                {f.kind === 'point' && <PointView tech={f.tech} point={f.point} active={active} />}
              </div>
            );
          })}
          {!inFocus && (
            <button className={`menu-fab ${dimmed ? 'hide' : ''}`} onClick={() => setUi({ drawer: ui.drawer ? null : 'map' })} aria-expanded={!!ui.drawer}>
              <Icon name="menu" /><span>{kk.menu}</span>
            </button>
          )}
          {!inFocus && <DrawerWithNav open={open} />}
        </main>
      </div>
    </NavCtx.Provider>
  );
}

/** Мәзір ішіндегі «ашу» әрекеттері де картадан тегіс өтуді қолдансын. */
function DrawerWithNav({ open }: { open: (f: Focus) => void }) {
  const app = useApp();
  // Мәзір ішінде pushFocus картадан тегіс өтетін open-мен алмастырылады
  return (
    <AppCtx.Provider value={{ ...app, pushFocus: open }}>
      <Drawer />
    </AppCtx.Provider>
  );
}

function TopBar({ hidden }: { hidden: boolean }) {
  const { scenario, replace, ui, setUi, clearFocus, toast, busy } = useApp();
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [errors, setErrors] = useState<string[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoOk, setLogoOk] = useState(true);

  const save = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(exportPayload(scenario))); toast(kk.saved); } catch { toast(kk.storageError); }
    setMenu(false);
  };
  const doExport = () => {
    const blob = new Blob([JSON.stringify(exportPayload(scenario), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `alt-network-simulator-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast(kk.exported); setMenu(false);
  };
  const onFile = (f: File | undefined) => {
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      const res = parseImport(String(r.result));
      if (res.ok && res.scenario) { clearFocus(); replace(res.scenario); toast(kk.imported); } else setErrors(res.errors);
    };
    r.onerror = () => setErrors([kk.validation.badJson]);
    r.readAsText(f);
    if (fileRef.current) fileRef.current.value = '';
    setMenu(false);
  };
  const doReset = () => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* жад қолжетімсіз */ }
    clearFocus();
    replace(buildPreset('initial'));
    setUi({ tech: 'both', layer: 'pass', pointMode: false, editMode: false, drawer: null });
    setConfirm(false);
  };
  const counts = countCells(scenario);

  return (
    <header className={`topbar ${hidden ? 'tb-hidden' : ''}`}>
      <div className="brand">
        {logoOk ? <img src="./alt-logo.svg" alt="ALT University" className="logo-img" onError={() => setLogoOk(false)} /> : <span className="logo-text" aria-label="ALT University">ALT</span>}
        <div className="brand-txt">
          <h1>{kk.title}</h1>
          <div className="subtitle">{kk.subtitle}</div>
        </div>
      </div>
      <div className="tb-tools">
        <Segmented label={kk.technology} value={ui.tech} onChange={v => setUi({ tech: v })}
          options={[{ value: 'LTE', label: '4G' }, { value: 'NR', label: '5G' }, { value: 'both', label: kk.both }]} />
        <Segmented label={kk.coverage} value={ui.layer} onChange={v => setUi({ layer: v })}
          options={[{ value: 'rsrp', label: 'RSRP', title: kk.rsrp }, { value: 'sinr', label: 'SINR', title: kk.sinr }, { value: 'pass', label: kk.coverage, title: kk.passLayer }]} />
        <label className="sel">
          <span className="sr">{kk.scenario}</span>
          <select value={scenario.preset} onChange={e => { const v = e.target.value as PresetName; clearFocus(); replace(buildPreset(v)); }} aria-label={kk.scenario}>
            <option value="initial">{kk.presets.initial} (67)</option>
            <option value="expanded">{kk.presets.expanded} (81)</option>
            <option value="optimizedCandidate">{kk.presets.optimizedCandidate} (83)</option>
            {scenario.preset === 'custom' && <option value="custom" disabled>{kk.presets.custom} ({counts.total})</option>}
          </select>
        </label>
        <button className="btn" onClick={() => setUi({ drawer: ui.drawer === 'settings' ? null : 'settings' })}><Icon name="settings" /><span className="hide-sm">{kk.settings}</span></button>
        <div className="menu-wrap">
          <button className="btn" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="file" /><span className="hide-sm">{kk.project}</span></button>
          {menu && (
            <div className="menu-pop" role="menu" onMouseLeave={() => setMenu(false)}>
              <button role="menuitem" onClick={save}>{kk.save}</button>
              <button role="menuitem" onClick={doExport}>{kk.export} (JSON)</button>
              <button role="menuitem" onClick={() => fileRef.current?.click()}>{kk.import} (JSON)</button>
              <hr />
              <button role="menuitem" className="danger" onClick={() => { setConfirm(true); setMenu(false); }}>{kk.reset}</button>
            </div>
          )}
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={e => onFile(e.target.files?.[0])} />
        </div>
        <button className="btn icon-only" onClick={() => setConfirm(true)} title={kk.reset} aria-label={kk.reset}><Icon name="reset" /></button>
      </div>
      {busy && <span className="busy-dot" aria-hidden />}
      {confirm && (
        <Modal title={kk.reset} onClose={() => setConfirm(false)}
          actions={<><button className="btn" onClick={() => setConfirm(false)} autoFocus>{kk.cancel}</button><button className="btn primary" onClick={doReset}>{kk.yes}</button></>}>
          <p>{kk.confirmReset}</p>
        </Modal>
      )}
      {errors && (
        <Modal title={kk.importError.replace(': ', '')} onClose={() => setErrors(null)}>
          <ul className="err-list">{errors.slice(0, 12).map((e, i) => <li key={i}>{e}</li>)}</ul>
          {errors.length > 12 && <p className="muted">… +{errors.length - 12}</p>}
          <p className="muted small">Ағымдағы сценарий өзгертілмеді.</p>
        </Modal>
      )}
    </header>
  );
}

function KpiBar({ hidden }: { hidden: boolean }) {
  const { results, busy, baseline, ui, scenario } = useApp();
  const [warnOpen, setWarnOpen] = useState(false);
  if (!results) return <div className={`kpi-bar ${hidden ? 'hide' : ''}`}><div className="kpi"><span className="kpi-label">{kk.recalculating}</span></div></div>;
  const c = results.coverage;
  const key = ui.tech === 'both' ? 'any' : ui.tech;
  const o = (c.outdoor.dl as any)[key] as number | null, i = (c.indoor.dl as any)[key] as number | null;
  const bo = baseline ? (ui.tech === 'both' ? baseline.outdoor : baseline.outdoorT[ui.tech]) : null;
  const bi = baseline ? (ui.tech === 'both' ? baseline.indoor : baseline.indoorT[ui.tech]) : null;
  const cap = results.capacity;
  const avail = cap.byTech.LTE.available_Mbps + cap.byTech.NR.available_Mbps;
  const capOk = cap.deficits.length === 0 && cap.byTech.LTE.headroom_Mbps >= 0 && cap.byTech.NR.headroom_Mbps >= 0;
  const delta = (v: number | null, b: number | null) => (v === null || b === null || Math.abs(v - b) < 0.005 ? null : kk.ppDelta(fmt(v - b, 2, { sign: true })));
  const oT = scenario.thresholds.outdoorCoverage * 100, iT = scenario.thresholds.indoorCoverage * 100;
  const label = ui.tech === 'both' ? kk.both : ui.tech;
  return (
    <div className={`kpi-bar ${hidden ? 'hide' : ''}`} aria-live="polite">
      <div className={`kpi ${o !== null && o >= oT ? 'ok' : 'bad'}`}>
        <span className="kpi-label">{kk.outdoorCoverage} · {label}</span>
        <span className="kpi-val">{pct(o, 1)}</span>
        <span className="kpi-sub">{o !== null && o >= oT ? '✓' : '✕'} мақсат ≥ {fmt(oT, 0)}%{delta(o, bo) ? ` · ${delta(o, bo)}` : ''}</span>
      </div>
      <div className={`kpi ${i !== null && i >= iT ? 'ok' : 'bad'}`}>
        <span className="kpi-label">{kk.indoorCoverage} · {label}</span>
        <span className="kpi-val">{pct(i, 1)}</span>
        <span className="kpi-sub">{i !== null && i >= iT ? '✓' : '✕'} мақсат ≥ {fmt(iT, 0)}%{delta(i, bi) ? ` · ${delta(i, bi)}` : ''}</span>
      </div>
      <div className={`kpi ${capOk ? 'ok' : 'bad'}`}>
        <span className="kpi-label">{kk.capacityVsDemand}</span>
        <span className="kpi-val">{mbps(avail, 0)} / {mbps(cap.demand_Mbps, 0)}</span>
        <span className="kpi-sub">{capOk ? `✓ ${kk.sufficient}` : `✕ ${kk.deficit}${cap.deficits.length ? `: ${cap.deficits.length} қабат` : ''}`} · {fmt(cap.activeUsers, 0)} {kk.activeUsers.toLowerCase()}</span>
      </div>
      <div className="kpi-side">
        {busy ? <span className="recalc">{kk.recalculating}</span> : <span className="muted small">{fmt(results.timing_ms, 0)} мс</span>}
        {results.warnings.length > 0 && (
          <div className="warn-wrap">
            <button className="chip warn" onClick={() => setWarnOpen(!warnOpen)} aria-expanded={warnOpen}>⚠ {results.warnings.length}</button>
            {warnOpen && (
              <div className="warn-pop" role="dialog" aria-label="Ескертулер">
                {results.warnings.map(w => <div key={w}>⚠ {WARN_TEXT[w as WarningCode]}</div>)}
                <div className="muted small">{kk.educationalNote}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
