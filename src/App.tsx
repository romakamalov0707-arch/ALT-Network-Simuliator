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
import { Icon, Modal, Segmented, Toggle } from './ui/common';
import { prefersReducedMotion, type VB } from './ui/useViewBox';
import { fmt, kk, mbps, pct } from './data/kk';
import { buildDemo, indoorOn, setIndoor, STORAGE_KEY } from './model/scenarios';
import { exportPayload, parseImport } from './model/validation';
import type { Scenario } from './model/types';
import type { Layer } from './ui/colors';

export default function App({ initial, restored }: { initial: Scenario; restored: boolean }) {
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const toast = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t, { id, msg }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3200);
  }, []);
  const shown = useRef(false);
  useEffect(() => {
    if (restored && !shown.current) { shown.current = true; toast(kk.restoredFromStorage); }
  }, []); // eslint-disable-line
  return (
    <AppProvider initial={initial} toast={toast}>
      <Shell />
      <div className="toasts" role="status" aria-live="polite">{toasts.map(t => <div key={t.id} className="toast">{t.msg}</div>)}</div>
    </AppProvider>
  );
}

function Shell() {
  const { scenario, stack, pushFocus, popFocus, ui, setUi, error, retry } = useApp();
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

  /** Нысанды ашу: карта тегіс үлкейеді, содан кейін нысан беті ашылады. */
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
    const { vb } = rectFor(stack[0]);
    setPhase('out');
    const finish = () => {
      popFocus();
      if (savedUi.current) setUi(savedUi.current);
      mapRef.current?.setView(vb);
      const done = () => { setPhase('idle'); setFocusKey(null); returnEl.current?.focus?.({ preventScroll: true }); };
      if (saved.current) mapRef.current?.animateTo(saved.current, done); else { mapRef.current?.fit(); done(); }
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

/** Мәзірдегі «ашу» әрекеттері де картадан тегіс өтеді. */
function DrawerWithNav({ open }: { open: (f: Focus) => void }) {
  const app = useApp();
  return <AppCtx.Provider value={{ ...app, pushFocus: open }}><Drawer /></AppCtx.Provider>;
}

function TopBar({ hidden }: { hidden: boolean }) {
  const { scenario, replace, update, ui, setUi, clearFocus, toast, busy } = useApp();
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [errors, setErrors] = useState<string[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoOk, setLogoOk] = useState(true);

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
    replace(buildDemo());
    setUi({ tech: 'both', layer: 'rsrp', pointMode: false, editMode: false, drawer: null });
    setConfirm(false);
  };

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
        <Segmented label="Карта қабаты" value={ui.layer} onChange={v => setUi({ layer: v })}
          options={[{ value: 'rsrp', label: 'Сигнал қуаты' }, { value: 'pass', label: kk.coverage }, { value: 'off', label: kk.layerOff }]} />
        <div className="tb-toggle">
          <Toggle checked={indoorOn(scenario)} onChange={v => update(s => setIndoor(s, v))} label="Ішкі радиомодульдер" />
        </div>
        <div className="menu-wrap">
          <button className="btn" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name="file" /><span className="hide-sm">{kk.project}</span></button>
          {menu && (
            <div className="menu-pop" role="menu" onMouseLeave={() => setMenu(false)}>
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
      {confirm && (
        <Modal title={kk.reset} onClose={() => setConfirm(false)}
          actions={<><button className="btn" onClick={() => setConfirm(false)} autoFocus>{kk.cancel}</button><button className="btn primary" onClick={doReset}>{kk.yes}</button></>}>
          <p>Барлық өзгерістер өшіріліп, бастапқы күй (3 сыртқы станция және ішкі радиомодульдер) қалпына келтіріледі. Жалғастырасыз ба?</p>
        </Modal>
      )}
      {errors && (
        <Modal title={kk.importError.replace(': ', '')} onClose={() => setErrors(null)}>
          <ul className="err-list">{errors.slice(0, 12).map((e, i) => <li key={i}>{e}</li>)}</ul>
          <p className="muted small">Ағымдағы жоба өзгертілмеді.</p>
        </Modal>
      )}
    </header>
  );
}

/** Басты экрандағы тек үш көрсеткіш. */
function KpiBar({ hidden }: { hidden: boolean }) {
  const { results, busy, ui, scenario, setUi } = useApp();
  if (!results) return <div className={`kpi-bar ${hidden ? 'hide' : ''}`}><div className="kpi"><span className="kpi-label">{kk.recalculating}</span></div></div>;
  const c = results.coverage;
  const key = ui.tech === 'both' ? 'any' : ui.tech;
  const o = c.outdoor.rsrpOnly[key], i = c.indoor.rsrpOnly[key];
  const cap = results.capacity;
  const avail = cap.byTech.LTE.available_Mbps + cap.byTech.NR.available_Mbps;
  const demand = cap.demandNoReserve_Mbps;
  const capOk = cap.byTech.LTE.available_Mbps >= cap.byTech.LTE.demandNoReserve_Mbps && cap.byTech.NR.available_Mbps >= cap.byTech.NR.demandNoReserve_Mbps;
  const th = scenario.thresholds.rsrp_dBm;
  const label = ui.tech === 'both' ? '4G немесе 5G' : ui.tech === 'LTE' ? '4G' : '5G';
  const tone = (v: number | null, target: number) => (v !== null && v >= target ? 'ok' : 'bad');
  return (
    <div className={`kpi-bar ${hidden ? 'hide' : ''}`} aria-live="polite">
      <div className={`kpi ${tone(o, scenario.thresholds.outdoorCoverage * 100)}`}>
        <span className="kpi-label">Аумақты қамту · {label}</span>
        <span className="kpi-val">{pct(o, 1)}</span>
        <span className="kpi-sub">RSRP ≥ {fmt(th, 0)} дБм болатын ашық аумақ үлесі</span>
      </div>
      <div className={`kpi ${tone(i, scenario.thresholds.indoorCoverage * 100)}`}>
        <span className="kpi-label">Ғимарат ішін қамту · {label}</span>
        <span className="kpi-val">{pct(i, 1)}</span>
        <span className="kpi-sub">Барлық қабаттар мен жертөлелер бойынша</span>
      </div>
      <div className={`kpi ${capOk ? 'ok' : 'bad'}`}>
        <span className="kpi-label">Болжамды сыйымдылық</span>
        <span className="kpi-val">≈ {mbps(avail, 0)} <small>/ сұраныс {mbps(demand, 0)}</small></span>
        <span className="kpi-sub">{capOk ? 'Жалпы бағамен жеткілікті' : 'Бір технологияда жетіспейді'} · {fmt(cap.activeUsers, 0)} белсенді пайдаланушы</span>
      </div>
      <div className="kpi-side">
        {busy ? <span className="recalc">{kk.recalculating}</span> : null}
        <button className="link-btn" onClick={() => setUi({ drawer: 'about' })}>Модельдің шектеулері →</button>
      </div>
    </div>
  );
}
