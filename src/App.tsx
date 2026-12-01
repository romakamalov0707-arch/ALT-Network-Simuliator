import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppCtx, AppProvider, useApp, type Focus, type Panel } from './ui/store';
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
import { floorName, fmt, kk, mbps, pct, zoneName } from './data/kk';
import { buildPreset, countCells, STORAGE_KEY } from './model/scenarios';
import { exportPayload, parseImport } from './model/validation';
import type { PresetName, Scenario, Warning } from './model/types';
import type { Move, OptResult } from './model/optimize';
import type { Layer } from './ui/colors';

export const DEMO_PRESET: PresetName = 'optimizedCandidate';

export default function App({ initial, restored }: { initial: Scenario; restored: boolean }) {
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const toast = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, msg }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3600);
  }, []);
  const toastShown = useRef(false);
  useEffect(() => {
    if (restored && !toastShown.current) { toastShown.current = true; toast(kk.restoredFromStorage); }
  }, []); // eslint-disable-line
  const initialName = initial.preset === 'custom' ? kk.presets.custom : kk.presets[initial.preset];
  return (
    <AppProvider initial={initial} initialName={initialName} toast={toast}>
      <Shell />
      <div className="toasts" role="status" aria-live="polite">{toasts.map(t => <div key={t.id} className="toast">{t.msg}</div>)}</div>
    </AppProvider>
  );
}

export function warningText(w: Warning): string {
  const W = kk.warn;
  const where = w.block ? `${zoneName(w.block)}, ${floorName(w.floor ?? 1)}` : kk.outdoor;
  switch (w.code) {
    case 'outdoorTarget': return W.outdoorTarget(fmt(w.value ?? 0, 2, { sign: true }));
    case 'indoorTarget': return W.indoorTarget(fmt(w.value ?? 0, 2, { sign: true }), where);
    case 'unserved': return W.unserved(fmt(w.value ?? 0, 1), w.count ?? 0);
    case 'uncovered': return W.uncovered(fmt(w.value ?? 0, 1));
    case 'reserve': return W.reserve(fmt(w.value ?? 0, 1));
    case 'overloadMaxRsrp': return W.overloadMaxRsrp(w.count ?? 0, w.cellId ?? '', fmt(w.value ?? 0, 0));
    case 'planningDeficit': return W.planningDeficit(w.count ?? 0);
    default: return W[w.code] as string;
  }
}

function Shell() {
  const app = useApp();
  const { scenario, stack, pushFocus, popFocus, ui, setUi, error, retry } = app;
  const mapRef = useRef<MapHandle>(null);
  const saved = useRef<VB | null>(null);
  const savedUi = useRef<{ tech: typeof ui.tech; layer: Layer } | null>(null);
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
    setUi({ drawer: null });
    if (stack.length > 0 || !mapRef.current) { pushFocus(f); return; }
    returnEl.current = document.activeElement as HTMLElement | null;
    saved.current = mapRef.current.getView();
    savedUi.current = { tech: ui.tech, layer: ui.layer };
    const { vb, key } = rectFor(f);
    setFocusKey(key); setPhase('in');
    mapRef.current.zoomTo(vb, () => { pushFocus(f); setPhase('idle'); });
  }, [phase, stack.length, pushFocus, rectFor, setUi, ui.tech, ui.layer]);

  const back = useCallback(() => {
    if (phase !== 'idle') return;
    if (stack.length > 1) { popFocus(); return; }
    if (stack.length === 0) return;
    const top = stack[0];
    const { vb } = rectFor(top);
    setPhase('out');
    const finish = () => {
      popFocus();
      // Картаның бұрынғы технологиясы мен қабаты қалпына келтіріледі
      if (savedUi.current) setUi(savedUi.current);
      mapRef.current?.setView(vb);
      const target = saved.current;
      const done = () => { setPhase('idle'); setFocusKey(null); returnEl.current?.focus?.({ preventScroll: true }); };
      if (target) mapRef.current?.animateTo(target, done); else { mapRef.current?.fit(); done(); }
    };
    if (prefersReducedMotion()) finish(); else setTimeout(finish, 160);
  }, [phase, stack, popFocus, rectFor, setUi]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('.modal-back')) return;
      if (stack.length) { e.preventDefault(); back(); } else if (ui.drawer) setUi({ drawer: null });
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [stack.length, back, ui.drawer, setUi]);

  /** Ескертуді басу: тиісті нысанға немесе бөлімге өту. */
  const goWarning = useCallback((w: Warning) => {
    if (w.siteId) open({ kind: 'station', siteId: w.siteId, tech: w.tech ?? 'LTE' });
    else if (w.cellId && w.block !== undefined && w.floor !== undefined) open({ kind: 'dot', cellId: w.cellId, block: w.block, floor: w.floor });
    else if (w.block !== undefined && w.floor !== undefined) open({ kind: 'building', block: w.block, floor: w.floor });
    else if (w.panel) setUi({ drawer: w.panel as Panel });
  }, [open, setUi]);

  const inFocus = stack.length > 0;
  const dimmed = phase !== 'idle' || inFocus;

  return (
    <NavCtx.Provider value={{ back }}>
      <div className="app">
        <TopBar hidden={inFocus} />
        <main className="workspace">
          <div className={`map-layer ${inFocus && phase === 'idle' ? 'map-hidden' : ''}`}>
            <div className="map-area">
              <CampusMap ref={mapRef} dimmed={dimmed} focusKey={focusKey}
                onOpenBuilding={b => open({ kind: 'building', block: b, floor: 1 })}
                onOpenStation={s => open({ kind: 'station', siteId: s, tech: ui.tech === 'NR' ? 'NR' : 'LTE' })}
                onPickPoint={p => open({ kind: 'point', tech: ui.tech === 'NR' ? 'NR' : 'LTE', point: p })} />
              <div className={`legend-wrap ${dimmed ? 'hide' : ''}`}><LayerLegend collapsible /></div>
            </div>
            <KpiBar hidden={dimmed} onWarning={goWarning} />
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
          {error && (
            <div className="err-banner" role="alert">
              <span>⚠ {kk.calcError}: {error}</span>
              <button className="btn sm primary" onClick={retry}>{kk.retry}</button>
            </div>
          )}
        </main>
      </div>
    </NavCtx.Provider>
  );
}

/** Мәзір ішіндегі «ашу» әрекеттері де картадан тегіс өтуді қолдансын. */
function DrawerWithNav({ open }: { open: (f: Focus) => void }) {
  const app = useApp();
  return (
    <AppCtx.Provider value={{ ...app, pushFocus: open }}>
      <Drawer />
    </AppCtx.Provider>
  );
}

export function moveText(m: Move): string {
  switch (m.kind) {
    case 'power': return `${m.siteId}: сыртқы ұяшықтардың қуатын ${fmt((m.factor ?? 1) * 100, 0)}%-ға дейін азайту`;
    case 'azimuth': return `${m.siteId}: азимутты ${fmt(m.delta ?? 0, 0, { sign: true })}° бұру`;
    case 'tilt': return `${m.siteId}: еңкею бұрышын ${fmt(m.delta ?? 0, 0, { sign: true })}° өзгерту`;
    case 'addCell': return `${m.block}-блок, ${floorName(m.floor ?? 1)}: тағы бір ${m.tech} ұяшығын қосу`;
  }
}

function OptimizeDialog({ onClose }: { onClose: () => void }) {
  const { scenario, optimize, replace, toast, clearFocus } = useApp();
  const [prog, setProg] = useState<number | null>(null);
  const [res, setRes] = useState<OptResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const undo = useRef<Scenario | null>(null);
  const [applied, setApplied] = useState(false);
  const run = async () => {
    setErr(null); setRes(null); setProg(0);
    try { setRes(await optimize(scenario, p => setProg(p))); } catch (e) { setErr(String(e)); }
    setProg(null);
  };
  const apply = () => {
    if (!res) return;
    undo.current = scenario;
    clearFocus();
    replace(res.scenario, { baseline: false });
    setApplied(true);
    toast(kk.optimizeApplied);
  };
  const revert = () => { if (undo.current) { replace(undo.current, { baseline: false }); toast(kk.optimizeUndone); setApplied(false); } };
  const row = (label: string, a: number, b: number, digits = 2, unit = '', better: 'up' | 'down' = 'up') => {
    const d = b - a;
    const good = better === 'up' ? d > 1e-9 : d < -1e-9;
    const bad = better === 'up' ? d < -1e-9 : d > 1e-9;
    return <tr><td>{label}</td><td>{fmt(a, digits)}{unit}</td><td>{fmt(b, digits)}{unit}</td><td className={good ? 'txt-ok' : bad ? 'txt-bad' : ''}>{fmt(d, digits, { sign: true })}</td></tr>;
  };
  return (
    <Modal title={kk.optimizeTitle} onClose={onClose} wide
      actions={<>
        {applied ? <button className="btn" onClick={revert}>{kk.optimizeUndo}</button> : null}
        <button className="btn" onClick={onClose}>{kk.close}</button>
        {res && res.steps.length > 0 && !applied && <button className="btn primary" onClick={apply}>{kk.optimizeApply}</button>}
      </>}>
      <p className="small">{kk.optimizeIntro}</p>
      {!res && prog === null && <button className="btn primary" onClick={run}>{kk.optimizeRun}</button>}
      {prog !== null && (
        <div className="progress" role="progressbar" aria-valuenow={Math.round(prog * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${prog * 100}%` }} /><span>{kk.recalculating} {fmt(prog * 100, 0)}%</span>
        </div>
      )}
      {err && <p className="txt-bad">{kk.calcError}: {err}</p>}
      {res && (
        res.steps.length === 0 ? <p>{kk.optimizeNone} (тексерілді: {res.evaluated})</p> : (
          <>
            <ol className="opt-steps">{res.steps.map((s, i) => (
              <li key={i}><b>{moveText(s.move)}</b> <span className="muted small">— мақсат функциясы {fmt(s.before.value, 1)} → {fmt(s.after.value, 1)}</span></li>
            ))}</ol>
            <table className="tbl small">
              <thead><tr><th>{kk.expected}</th><th>{kk.current}</th><th>Ұсыныс</th><th>Δ</th></tr></thead>
              <tbody>
                {row(`${kk.outdoorCoverage}, %`, res.start.outdoor, res.final.outdoor)}
                {row(`${kk.indoorCoverage}, %`, res.start.indoor, res.final.indoor)}
                {row(`${kk.served}, Мбит/с`, res.start.served, res.final.served, 1)}
                {row(`${kk.unserved}, Мбит/с`, res.start.unserved, res.final.unserved, 1, '', 'down')}
                {row(`${kk.uncoveredDemand}, Мбит/с`, res.start.uncovered, res.final.uncovered, 1, '', 'down')}
                {row('Белсенді ұяшықтар', res.start.cells, res.final.cells, 0, '', 'down')}
                {row('Артық жүктелген (ең күшті RSRP)', res.start.overloaded, res.final.overloaded, 0, '', 'down')}
                {row(kk.score, res.start.value, res.final.value, 1, '', 'down')}
              </tbody>
            </table>
            <p className="muted small">Тексерілген нұсқалар: {res.evaluated}. Ашкөз іздеу ғаламдық оптимумға кепілдік бермейді. Қуатты азайту — шартты модельдегі нәтиже; нақты желіде өлшеу қажет.</p>
          </>
        )
      )}
    </Modal>
  );
}

function TopBar({ hidden }: { hidden: boolean }) {
  const { scenario, replace, ui, setUi, clearFocus, toast, busy } = useApp();
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [opt, setOpt] = useState(false);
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
    if (f.size > 5_000_000) { setErrors([kk.validation.range('файл, МБ', 0, 5)]); return; }
    const r = new FileReader();
    r.onload = () => {
      const res = parseImport(String(r.result ?? ''));
      if (res.ok && res.scenario) { clearFocus(); replace(res.scenario); toast(kk.imported); } else setErrors(res.errors.length ? res.errors : [kk.validation.badJson]);
    };
    r.onerror = () => setErrors([kk.validation.badJson]);
    r.readAsText(f);
    if (fileRef.current) fileRef.current.value = '';
    setMenu(false);
  };
  const doReset = () => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* жад қолжетімсіз */ }
    clearFocus();
    replace(buildPreset(DEMO_PRESET));
    setUi({ tech: 'both', layer: 'pass', pointMode: false, editMode: false, drawer: null, assignMode: 'balanced' });
    setConfirm(false);
  };
  const counts = countCells(scenario);

  return (
    <header className={`topbar ${hidden ? 'tb-hidden' : ''}`}>
      <div className="brand">
        {logoOk
          ? <span className="logo-tile"><img src="./alt-logo.png" alt="ALT University" className="logo-img" onError={() => setLogoOk(false)} /></span>
          : <span className="logo-text" aria-label="ALT University">ALT</span>}
        <div className="brand-txt">
          <h1>{kk.title}</h1>
          <div className="subtitle">{kk.subtitle}</div>
        </div>
      </div>
      <div className="tb-tools">
        <Segmented label={kk.technology} value={ui.tech} onChange={v => setUi({ tech: v })}
          options={[{ value: 'LTE', label: '4G' }, { value: 'NR', label: '5G' }, { value: 'both', label: kk.both }]} />
        <Segmented label={kk.coverage} value={ui.layer} onChange={v => setUi({ layer: v })}
          options={[
            { value: 'pass', label: kk.coverage, title: kk.passLayer },
            { value: 'rsrp', label: 'RSRP', title: kk.rsrp },
            { value: 'sinr', label: 'SINR', title: kk.sinr },
            { value: 'load', label: kk.layerLoad, title: kk.loadLegendTitle },
            { value: 'off', label: kk.layerOff, title: kk.layerOffHint },
          ]} />
        <label className="sel">
          <span className="sr">{kk.scenario}</span>
          <select value={scenario.preset} onChange={e => { const v = e.target.value as PresetName; clearFocus(); replace(buildPreset(v), { name: kk.presets[v] }); }} aria-label={kk.scenario}>
            <option value="initial">{kk.presets.initial} (67)</option>
            <option value="expanded">{kk.presets.expanded} (81)</option>
            <option value="optimizedCandidate">{kk.presets.optimizedCandidate} (83)</option>
            {scenario.preset === 'custom' && <option value="custom" disabled>{kk.presets.custom} ({counts.total})</option>}
          </select>
        </label>
        <button className="btn primary" onClick={() => setOpt(true)}><Icon name="compare" /><span className="hide-sm">{kk.optimizeBtn}</span></button>
        <button className="btn icon-only" onClick={() => setUi({ drawer: ui.drawer === 'settings' ? null : 'settings' })} title={kk.settings} aria-label={kk.settings}><Icon name="settings" /></button>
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
      </div>
      {busy && <span className="busy-dot" aria-hidden />}
      {opt && <OptimizeDialog onClose={() => setOpt(false)} />}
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

function KpiBar({ hidden, onWarning }: { hidden: boolean; onWarning: (w: Warning) => void }) {
  const { results, busy, baseline, ui, scenario } = useApp();
  const [warnOpen, setWarnOpen] = useState(false);
  if (!results) return <div className={`kpi-bar ${hidden ? 'hide' : ''}`}><div className="kpi"><span className="kpi-label">{kk.recalculating}</span></div></div>;
  const c = results.coverage;
  const key = ui.tech === 'both' ? 'any' : ui.tech;
  const o = c.outdoor.dl[key as keyof typeof c.outdoor.dl], i = c.indoor.dl[key as keyof typeof c.indoor.dl];
  const bo = baseline ? (ui.tech === 'both' ? baseline.outdoor : baseline.outdoorT[ui.tech]) : null;
  const bi = baseline ? (ui.tech === 'both' ? baseline.indoor : baseline.indoorT[ui.tech]) : null;
  const oT = scenario.thresholds.outdoorCoverage * 100, iT = scenario.thresholds.indoorCoverage * 100;
  const label = ui.tech === 'both' ? `${kk.both} (LTE немесе NR)` : ui.tech;
  const b = results.capacity.balanced;
  const served = b ? b.byTech.LTE.served_Mbps + b.byTech.NR.served_Mbps : 0;
  const demand = b ? b.byTech.LTE.demand_Mbps + b.byTech.NR.demand_Mbps : 0;
  const unserved = b ? b.byTech.LTE.unserved_Mbps + b.byTech.NR.unserved_Mbps : 0;
  const uncovered = b ? b.byTech.LTE.uncovered_Mbps + b.byTech.NR.uncovered_Mbps : 0;
  const planShort = b ? b.byTech.LTE.planShortfall_Mbps + b.byTech.NR.planShortfall_Mbps : 0;
  const capState = unserved > 0.5 || uncovered > 0.5 ? 'bad' : planShort > 0.5 ? 'warn' : 'ok';
  const lowQ = results.warnings.some(w => w.code === 'lowQOnly');
  const capReason = !b ? '' : unserved > 0.5
    ? `✕ ${fmt(unserved, 0)} Мбит/с өтелмеді · ${kk.problemFloors(b.problemFloors, b.problemPairs)}`
    : uncovered > 0.5 ? `✕ ${fmt(uncovered, 0)} Мбит/с қамтусыз`
      : planShort > 0.5 ? `! Жылдамдық жетеді, бірақ (1+r) қоры үшін ${fmt(planShort, 0)} Мбит/с жетпейді` : `✓ ${kk.sufficient}, қор да жеткілікті`;
  const coverageReason = (actual: number | null, target: number, which: 'o' | 'i') => {
    if (actual !== null && actual >= target) return lowQ ? '! тек шартты q арқасында' : '✓ мақсат орындалды';
    if (which === 'o') return kk.reasonOutdoor(pct(c.outdoor.dl.LTE), pct(c.outdoor.dl.NR));
    const worst = [...c.floors].sort((a, z) => (a.dl.any ?? 100) - (z.dl.any ?? 100))[0];
    return worst ? kk.reasonIndoor(`${zoneName(worst.zoneId)}, ${floorName(worst.floor ?? 1)} — ${pct(worst.dl.any)}`) : '';
  };
  const devs = (v: number | null, t: number, base: number | null) => (
    <span className="kpi-devs">
      <span title={kk.vsTarget}>{kk.vsTarget}: <b>{fmt((v ?? 0) - t, 2, { sign: true })} п.т.</b></span>
      {baseline && base !== null && v !== null && (
        <span title={kk.vsBaselineOf(baseline.name)}>{kk.vsBaselineOf(baseline.name)}: <b>{Math.abs(v - base) < 0.005 ? '0' : fmt(v - base, 2, { sign: true })} п.т.</b></span>
      )}
    </span>
  );
  return (
    <div className={`kpi-bar ${hidden ? 'hide' : ''}`} aria-live="polite">
      <div className={`kpi ${o !== null && o >= oT ? (lowQ ? 'warn' : 'ok') : 'bad'}`}>
        <span className="kpi-label">{kk.outdoorCoverage} · {label}</span>
        <span className="kpi-val">{pct(o, 2)} <small>/ {fmt(oT, 0)}%</small></span>
        {devs(o, oT, bo)}
        <span className="kpi-sub">{coverageReason(o, oT, 'o')}</span>
      </div>
      <div className={`kpi ${i !== null && i >= iT ? (lowQ ? 'warn' : 'ok') : 'bad'}`}>
        <span className="kpi-label">{kk.indoorCoverage} · {label}</span>
        <span className="kpi-val">{pct(i, 2)} <small>/ {fmt(iT, 0)}%</small></span>
        {devs(i, iT, bi)}
        <span className="kpi-sub">{coverageReason(i, iT, 'i')}</span>
      </div>
      <div className={`kpi ${capState}`}>
        <span className="kpi-label">{kk.served} / сұраныс ({kk.modeBalanced.toLowerCase()})</span>
        <span className="kpi-val">{mbps(served, 0)} <small>/ {mbps(demand, 0)}</small></span>
        <span className="kpi-devs"><span>{kk.availableCap}: <b>{mbps(results.capacity.byTech.LTE.available_Mbps + results.capacity.byTech.NR.available_Mbps, 0)}</b></span></span>
        <span className="kpi-sub">{capReason}</span>
      </div>
      <div className="kpi-side">
        {busy ? <span className="recalc">{kk.recalculating}</span> : <span className="muted small">{fmt(results.timing_ms, 0)} мс</span>}
        {results.warnings.length > 0 && (
          <div className="warn-wrap">
            <button className="chip warn" onClick={() => setWarnOpen(!warnOpen)} aria-expanded={warnOpen}>⚠ {results.warnings.length} ескерту</button>
            {warnOpen && (
              <div className="warn-pop" role="dialog" aria-label="Ескертулер">
                {results.warnings.map((w, k) => {
                  const nav = !!(w.siteId || w.block !== undefined || w.panel || w.cellId);
                  return (
                    <div key={k} className="warn-item">
                      <span>⚠ {warningText(w)}</span>
                      {nav && <button className="link-btn" onClick={() => { setWarnOpen(false); onWarning(w); }}>{kk.goTo}</button>}
                    </div>
                  );
                })}
                <div className="muted small">{kk.educationalNote}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
