// Мәзір панельдері: баптаулар, жабдықтар, салыстыру, жоба туралы.
import React, { useState } from 'react';
import { useApp, type CompareRow, type Panel } from './store';
import { Accordion, Icon, Note, NumberField, Segmented, Toggle } from './common';
import { CapacityView } from './CapacityView';
import { FormulaPanel } from './FormulaPanel';
import { TECH_COLOR } from './colors';
import { floorName, fmt, kk, pct, techLabel } from '../data/kk';
import { SOURCES } from '../data/equipment';
import { TERMS, TERM_ORDER } from '../data/glossary';
import { buildPreset, DEFAULTS, makeIndoorCells, makeSiteCells, sitesCatalog } from '../model/scenarios';
import { floorList } from '../model/geometry';
import { validateScenario } from '../model/validation';
import type { Building, PresetName, ProfileId, Scenario } from '../model/types';

const NAV: { id: Panel; icon: string; label: string }[] = [
  { id: 'map', icon: 'map', label: kk.map },
  { id: 'equipment', icon: 'antenna', label: kk.equipment },
  { id: 'load', icon: 'users', label: kk.load },
  { id: 'calc', icon: 'calc', label: kk.calculations },
  { id: 'compare', icon: 'compare', label: kk.compare },
  { id: 'settings', icon: 'settings', label: kk.settings },
  { id: 'learn', icon: 'calc', label: 'Анықтамалық' },
  { id: 'about', icon: 'info', label: kk.about },
];

export function Drawer() {
  const { ui, setUi } = useApp();
  if (!ui.drawer) return null;
  const cur = NAV.find(n => n.id === ui.drawer)!;
  return (
    <aside className="drawer" aria-label={kk.menu}>
      <div className="drawer-head">
        <h2>{cur.label}</h2>
        <button className="icon-btn" onClick={() => setUi({ drawer: null })} aria-label={kk.close}><Icon name="close" /></button>
      </div>
      <nav className="drawer-nav" aria-label={kk.menu}>
        {NAV.map(n => (
          <button key={n.id} className={n.id === ui.drawer ? 'on' : ''} aria-current={n.id === ui.drawer} onClick={() => setUi({ drawer: n.id })} title={n.label}>
            <Icon name={n.icon} /><span>{n.label}</span>
          </button>
        ))}
      </nav>
      <div className="drawer-body">
        {ui.drawer === 'map' && <MapPanel />}
        {ui.drawer === 'equipment' && <EquipmentPanel />}
        {ui.drawer === 'load' && <CapacityView />}
        {ui.drawer === 'calc' && <FormulaPanel />}
        {ui.drawer === 'compare' && <ComparePanel />}
        {ui.drawer === 'settings' && <SettingsPanel />}
        {ui.drawer === 'learn' && <LearnPanel />}
        {ui.drawer === 'about' && <AboutPanel />}
      </div>
    </aside>
  );
}

function MapPanel() {
  const { ui, setUi, results, scenario, pushFocus } = useApp();
  return (
    <div className="panel-body">
      <Segmented label={kk.technology} value={ui.tech} onChange={v => setUi({ tech: v })} options={[{ value: 'LTE', label: '4G' }, { value: 'NR', label: '5G' }, { value: 'both', label: kk.both }]} />
      <Segmented label={kk.coverage} value={ui.layer} onChange={v => setUi({ layer: v })} options={[{ value: 'pass', label: kk.coverage }, { value: 'rsrp', label: 'RSRP' }, { value: 'sinr', label: 'SINR' }, { value: 'load', label: kk.layerLoad }, { value: 'off', label: kk.layerOff }]} />
      <Toggle checked={ui.showBeams} onChange={v => setUi({ showBeams: v })} label={kk.showBeams} />
      <Toggle checked={ui.pointMode} onChange={v => setUi({ pointMode: v, editMode: false })} label={kk.inspectPoint} />
      <Toggle checked={ui.editMode} onChange={v => setUi({ editMode: v, pointMode: false })} label={kk.editPosition} />
      <h4>{kk.coverage}: аймақтар</h4>
      <table className="tbl">
        <thead><tr><th>Аймақ</th><th>LTE</th><th>NR</th><th>{kk.both}</th></tr></thead>
        <tbody>
          {results?.coverage.zones.map(z => (
            <tr key={z.key} className="clickable" onClick={() => z.zoneId > 0 && pushFocus({ kind: 'building', block: z.zoneId, floor: 1 })}>
              <td>{z.zoneId === 0 ? kk.outdoor : `${z.zoneId}-блок`}</td><td>{pct(z.dl.LTE)}</td><td>{pct(z.dl.NR)}</td><td><b>{pct(z.dl.any)}</b></td>
            </tr>
          ))}
          {results && <tr className="sum"><td>{kk.indoor}</td><td>{pct(results.coverage.indoor.dl.LTE)}</td><td>{pct(results.coverage.indoor.dl.NR)}</td><td><b>{pct(results.coverage.indoor.dl.any)}</b></td></tr>}
        </tbody>
      </table>
      {results && (
        <p className="muted small">Тек RSRP бойынша: ашық LTE {pct(results.coverage.outdoor.rsrpOnly.LTE)}, NR {pct(results.coverage.outdoor.rsrpOnly.NR)}; ішкі LTE {pct(results.coverage.indoor.rsrpOnly.LTE)}, NR {pct(results.coverage.indoor.rsrpOnly.NR)}. Тор: {results.grid ? '' : ''}{fmt(scenario.campus.gridStep_m, 0)} м.</p>
      )}
    </div>
  );
}

function EquipmentPanel() {
  const { scenario, update, pushFocus, setUi } = useApp();
  const setCell = (id: string, enabled: boolean) => update(s => ({ ...s, cells: s.cells.map(c => (c.id === id ? { ...c, enabled } : c)) }));
  const catalog = sitesCatalog();
  const toggleSite = (id: string, on: boolean) => update(s => {
    if (on) {
      const site = catalog.find(x => x.id === id)!;
      return { ...s, sites: [...s.sites, site], cells: [...makeSiteCells(s, site), ...s.cells] };
    }
    return { ...s, sites: s.sites.filter(x => x.id !== id), cells: s.cells.filter(c => c.siteId !== id) };
  });
  const open = (f: Parameters<typeof pushFocus>[0]) => { setUi({ drawer: null }); pushFocus(f); };
  return (
    <div className="panel-body">
      <h4>{kk.baseStation}</h4>
      {catalog.map(site => {
        const inSc = scenario.sites.some(s => s.id === site.id);
        const cells = scenario.cells.filter(c => c.siteId === site.id);
        return (
          <div key={site.id} className="eq-site">
            <div className="row-between">
              <Toggle checked={inSc} onChange={v => toggleSite(site.id, v)} label={`${site.id}${site.id === 'BS-3' ? ' (кеңейтілген)' : ''}`} />
              {inSc && <button className="btn sm" onClick={() => open({ kind: 'station', siteId: site.id, tech: 'LTE' })}>Ашу →</button>}
            </div>
            {inSc && (
              <div className="eq-cells">
                {cells.map(c => (
                  <label key={c.id} className="check"><input type="checkbox" checked={c.enabled} onChange={e => setCell(c.id, e.target.checked)} />
                    <span className="dotc" style={{ background: TECH_COLOR[c.tech] }} />{c.id} · {fmt(c.power_W, 1)} Вт</label>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <h4>Ішкі ұяшықтар (Radio Dot)</h4>
      {scenario.campus.buildings.map(b => {
        const list = scenario.cells.filter(c => !c.siteId && c.zoneId === b.id);
        return (
          <Accordion key={b.id} title={<span><span className="dotc" style={{ background: b.color }} />{b.id}-блок · LTE {list.filter(c => c.tech === 'LTE').length} / NR {list.filter(c => c.tech === 'NR').length}</span>}>
            {floorList(b).reverse().map(k => {
              const fl = list.filter(c => c.floor === k);
              return (
                <div key={k} className="eq-floor">
                  <button className="link-btn" onClick={() => open({ kind: 'building', block: b.id, floor: k })}>{floorName(k)}</button>
                  <div className="eq-cells">
                    {fl.length === 0 && <span className="muted small">0/0</span>}
                    {fl.map(c => (
                      <span key={c.id} className="eq-cell">
                        <input type="checkbox" aria-label={`${c.id} ${kk.onOff}`} checked={c.enabled} onChange={e => setCell(c.id, e.target.checked)} />
                        <button className="link-btn" onClick={() => open({ kind: 'dot', cellId: c.id, block: b.id, floor: k })} style={{ color: TECH_COLOR[c.tech] }}>{c.id}</button>
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </Accordion>
        );
      })}
      <div className="row-btns">
        <button className="btn sm" onClick={() => update(s => ({ ...s, cells: s.cells.map(c => ({ ...c, enabled: true })) }))}>Барлығын қосу</button>
        <button className="btn sm" onClick={() => update(s => ({ ...s, cells: s.cells.map(c => ({ ...c, enabled: false })) }))}>Барлығын өшіру</button>
      </div>
      <Note>Бір ішкі ұяшық нысаны әдепкі бойынша бір есептік радиотүйінге сәйкес — бұл модельдік жорамал, сатып алу тізімі емес. Логикалық ұяшықтар физикалық базалық станциялар саны емес.</Note>
    </div>
  );
}

function SettingsPanel() {
  const { scenario, update, replace } = useApp();
  const set = (p: Partial<Scenario>) => update(s => ({ ...s, ...p }));
  const th = scenario.thresholds;
  const setTh = (p: Partial<Scenario['thresholds']>) => update(s => ({ ...s, thresholds: { ...s.thresholds, ...p } }));
  const setRadio = (p: Partial<Scenario['radio']>) => update(s => ({ ...s, radio: { ...s.radio, ...p } }));
  const setProf = (id: ProfileId, p: Partial<Scenario['profiles'][ProfileId]>) => update(s => ({ ...s, profiles: { ...s.profiles, [id]: { ...s.profiles[id], ...p } } }));
  return (
    <div className="panel-body">
      <h4>{kk.qCoef} q</h4>
      <NumberField label="q" value={scenario.q} min={0} max={1} step={0.01} digits={2} def={1} onChange={v => set({ q: v })} hint={kk.qHint} />
      <div className="row-btns">{[1, 0.5, 0.25, 0.1, 0].map(v => <button key={v} className={`chip ${scenario.q === v ? 'on' : ''}`} onClick={() => set({ q: v })}>q = {fmt(v, 2)}</button>)}</div>
      {scenario.q < 1 && <Note tone="warn">{kk.qLimitation}</Note>}
      {scenario.q === 0 && <Note tone="warn">{kk.q0Warning}</Note>}
      <h4>{kk.betaCoef} β</h4>
      <NumberField label="β" value={scenario.beta} min={0} max={1} step={0.01} digits={3} def={1} onChange={v => set({ beta: v })} hint={kk.betaHint} />
      {scenario.q < 1 && scenario.beta === 1 && <Note tone="warn">{kk.qBetaWarning}</Note>}
      <h4>Табалдырықтар</h4>
      <NumberField label="RSRP_min" unit="дБм" value={th.rsrp_dBm} min={-140} max={-60} step={1} digits={1} def={DEFAULTS.thresholds.rsrp_dBm} onChange={v => setTh({ rsrp_dBm: v })} />
      <NumberField label="SINR_min" unit="дБ" value={th.sinr_dB} min={-10} max={30} step={0.5} digits={1} def={DEFAULTS.thresholds.sinr_dB} onChange={v => setTh({ sinr_dB: v })} />
      <NumberField label="UL SNR_min" unit="дБ" value={th.ulSnr_dB} min={-10} max={30} step={0.5} digits={1} def={DEFAULTS.thresholds.ulSnr_dB} onChange={v => setTh({ ulSnr_dB: v })} />
      <NumberField label="Ашық аумақ мақсаты" unit="%" value={th.outdoorCoverage} scale={100} min={0} max={1} step={0.5} digits={1} def={DEFAULTS.thresholds.outdoorCoverage} onChange={v => setTh({ outdoorCoverage: v })} />
      <NumberField label="Ғимарат іші мақсаты" unit="%" value={th.indoorCoverage} scale={100} min={0} max={1} step={0.5} digits={1} def={DEFAULTS.thresholds.indoorCoverage} onChange={v => setTh({ indoorCoverage: v })} />
      <p className="muted small">Бұл интерфейс шкалалары, 3GPP-нің әмбебап нормативтері емес.</p>

      <h4>{kk.advanced}</h4>
      <Accordion title="Кедергілер шығыны, дБ">
        <table className="tbl small">
          <thead><tr><th></th><th>LTE B3</th><th>NR n78</th></tr></thead>
          <tbody>
            {(['exterior', 'interior', 'slab', 'basement'] as const).map((k, i) => (
              <tr key={k}><td>{[kk.extWall, kk.intWall, kk.slab, kk.basementWall][i]}</td>
                {(['LTE', 'NR'] as const).map(t => (
                  <td key={t}><input className="num" type="number" min={0} max={200} step={1} value={scenario.radio.wallLoss_dB[t][k]}
                    aria-label={`${t} ${k}`}
                    onChange={e => { const v = parseFloat(e.target.value); if (Number.isFinite(v) && v >= 0 && v <= 200) setRadio({ wallLoss_dB: { ...scenario.radio.wallLoss_dB, [t]: { ...scenario.radio.wallLoss_dB[t], [k]: v } } }); }} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">Келісілген шартты коэффициенттер, ALT материалдарының өлшемі емес.</p>
      </Accordion>
      <Accordion title="Жабдық профильдері (η, k_DL, EIRP_RS, жиілік)">
        {(['LTE-out', 'NR-out', 'LTE-in', 'NR-in'] as ProfileId[]).map(id => {
          const p = scenario.profiles[id]; const d = DEFAULTS.profiles[id];
          return (
            <div key={id} className="prof-block">
              <b style={{ color: TECH_COLOR[p.tech] }}>{id} · {p.model}</b>
              <NumberField label="η" unit="бит/с/Гц" value={p.eta} min={0} max={10} step={0.1} digits={2} def={d.eta} onChange={v => setProf(id, { eta: v })} />
              <NumberField label="k_DL" value={p.kDL} min={0} max={1} step={0.01} digits={2} def={d.kDL} onChange={v => setProf(id, { kDL: v })} />
              <NumberField label="EIRP_RS0" unit="дБм" value={p.referenceEirp_dBm} min={-40} max={60} step={0.5} digits={1} def={d.referenceEirp_dBm} onChange={v => setProf(id, { referenceEirp_dBm: v })} />
              <NumberField label={kk.bandwidth} unit="МГц" value={p.bandwidth_MHz} min={1} max={200} step={1} digits={0} def={d.bandwidth_MHz} onChange={v => setProf(id, { bandwidth_MHz: v })} />
              <NumberField label={`${kk.frequency} DL`} unit="МГц" value={p.fDL_MHz} min={400} max={7000} step={5} digits={0} def={d.fDL_MHz} onChange={v => setProf(id, { fDL_MHz: v })} />
              <NumberField label="G_RX (UL)" unit="dBi" value={p.rxGain_dBi} min={-5} max={30} step={0.5} digits={1} def={d.rxGain_dBi} onChange={v => setProf(id, { rxGain_dBi: v })} />
            </div>
          );
        })}
        <Note>Бір технологияның барлық ұяшықтары бір арнада (co-channel). Жиілікті өзгерту FSPL-ді қайта есептейді; ішінара спектрлік қабаттасу модельденбейді.</Note>
      </Accordion>
      <Accordion title="Радио параметрлері">
        <NumberField label="L_sys" unit="дБ" value={scenario.radio.systemLoss_dB} min={0} max={10} step={0.5} digits={1} def={DEFAULTS.radio.systemLoss_dB} onChange={v => setRadio({ systemLoss_dB: v })} />
        <NumberField label="NF UE" unit="дБ" value={scenario.radio.ueNoiseFigure_dB} min={0} max={15} step={0.5} digits={1} def={DEFAULTS.radio.ueNoiseFigure_dB} onChange={v => setRadio({ ueNoiseFigure_dB: v })} />
        <NumberField label="NF BS (UL)" unit="дБ" value={scenario.radio.bsNoiseFigure_dB} min={0} max={15} step={0.5} digits={1} def={DEFAULTS.radio.bsNoiseFigure_dB} onChange={v => setRadio({ bsNoiseFigure_dB: v })} />
        <NumberField label="P_UE (UL)" unit="дБм" value={scenario.radio.ueUlPower_dBm} min={0} max={30} step={0.5} digits={1} def={DEFAULTS.radio.ueUlPower_dBm} onChange={v => setRadio({ ueUlPower_dBm: v })} />
        <NumberField label="Сәуле ені (көлденең)" unit="°" value={scenario.radio.beamwidthAz_deg} min={10} max={180} step={1} digits={0} def={65} onChange={v => setRadio({ beamwidthAz_deg: v })} />
        <NumberField label="Сәуле ені (тік)" unit="°" value={scenario.radio.beamwidthEl_deg} min={5} max={180} step={1} digits={0} def={65} onChange={v => setRadio({ beamwidthEl_deg: v })} />
        <NumberField label="A_max" unit="дБ" value={scenario.radio.maxAttenuation_dB} min={0} max={60} step={1} digits={0} def={30} onChange={v => setRadio({ maxAttenuation_dB: v })} />
      </Accordion>
      <Accordion title="Есептеу торы">
        <Segmented label="Тор қадамы" value={String(scenario.campus.gridStep_m) as '1' | '2' | '4'} onChange={v => update(s => ({ ...s, campus: { ...s.campus, gridStep_m: Number(v) } }))}
          options={[{ value: '1', label: '1 м' }, { value: '2', label: '2 м (эталон)' }, { value: '4', label: '4 м' }]} />
        {scenario.campus.gridStep_m < 2 && <Note tone="warn">{kk.fineGridWarning}</Note>}
      </Accordion>
      <GeometryEditor scenario={scenario} onApply={sc => replace(sc, { baseline: false })} />
    </div>
  );
}

function GeometryEditor({ scenario, onApply }: { scenario: Scenario; onApply: (s: Scenario) => void }) {
  const [draft, setDraft] = useState<Building[]>(() => scenario.campus.buildings.map(b => ({ ...b })));
  const [errors, setErrors] = useState<string[]>([]);
  const setB = (id: number, k: keyof Building, v: number | boolean) => setDraft(d => d.map(b => (b.id === id ? { ...b, [k]: v } : b)));
  const apply = () => {
    const buildings = draft.map(b => {
      const nb = { ...b };
      if (nb.basementRect) {
        // Ерекше жертөле (5-блок): негізгі нүкте блокпен бірге жылжиды
        const old = scenario.campus.buildings.find(x => x.id === b.id)!;
        nb.basementRect = { ...nb.basementRect, x: nb.basementRect.x + (b.x - old.x), y: nb.basementRect.y + (b.y - old.y) };
      }
      return nb;
    });
    // Жоқ қабаттардағы ұяшықтарды алып тастау, жаңа қабаттар 0/0
    const cells = scenario.cells.filter(c => {
      if (c.siteId) return true;
      const b = buildings.find(x => x.id === c.zoneId);
      if (!b) return false;
      return c.floor <= b.floors && (c.floor > 0 || b.basement);
    }).map(c => {
      if (c.siteId) return c;
      const b = buildings.find(x => x.id === c.zoneId)!;
      const old = scenario.campus.buildings.find(x => x.id === c.zoneId)!;
      const dz = b.heightFloor_m * (c.floor - 1) + scenario.campus.dotHeight_m;
      return { ...c, x: c.x + (b.x - old.x), y: c.y + (b.y - old.y), z: dz };
    });
    const sc: Scenario = { ...scenario, preset: 'custom', campus: { ...scenario.campus, buildings }, cells };
    const res = validateScenario(sc);
    if (!res.ok) { setErrors(res.errors); return; }
    setErrors([]);
    onApply(sc);
  };
  return (
    <Accordion title="Геометрия (блоктар)">
      <p className="muted small">Шартты геометрия, кадастрлық жоспар емес. Өзгерткенде шекаралар, қабаттасу және қабаттар тексеріледі; ашық аумақ торы дәл қиып алу әдісімен есептеледі.</p>
      <div className="geo-wrap">
        <table className="tbl small geo">
          <thead><tr><th>Блок</th><th>X</th><th>Y</th><th>W</th><th>H</th><th>Қабат</th><th>{kk.basement}</th></tr></thead>
          <tbody>{draft.map(b => (
            <tr key={b.id}>
              <td><span className="dotc" style={{ background: b.color }} />{b.id}</td>
              {(['x', 'y', 'w', 'h'] as const).map(k => (
                <td key={k}><input className="num" type="number" step={0.5} value={b[k]} aria-label={`${b.id} ${k}`} onChange={e => setB(b.id, k, parseFloat(e.target.value))} /></td>
              ))}
              <td><input className="num" type="number" min={1} max={30} step={1} value={b.floors} aria-label={`${b.id} floors`} onChange={e => setB(b.id, 'floors', parseInt(e.target.value, 10))} /></td>
              <td><input type="checkbox" checked={b.basement} aria-label={`${b.id} ${kk.basement}`} onChange={e => setB(b.id, 'basement', e.target.checked)} /></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {errors.length > 0 && <Note tone="warn">{errors.map((e, i) => <div key={i}>{e}</div>)}</Note>}
      <div className="row-btns">
        <button className="btn sm primary" onClick={apply}>Қолдану</button>
        <button className="btn sm" onClick={() => { setDraft(DEFAULTS.campus.buildings.map(b => ({ ...b }))); setErrors([]); }}>{kk.reset}</button>
      </div>
      <p className="muted small">Жаңа қабаттарда ұяшық болмайды (0/0) — оларды қабат жоспарында қосыңыз.</p>
    </Accordion>
  );
}

interface Snap { name: string; row: CompareRow }

function ComparePanel() {
  const { scenario, compare, results } = useApp();
  const [qMode, setQMode] = useState<'own' | '1' | '0.5' | '0.25' | '0.1'>('own');
  const [rows, setRows] = useState<Snap[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [snaps, setSnaps] = useState<Snap[]>([]);
  const run = async () => {
    setBusy(true); setErr(null);
    const names: PresetName[] = ['initial', 'expanded', 'optimizedCandidate'];
    const scs = names.map(n => {
      const p = buildPreset(n);
      return { ...p, load: scenario.load, q: qMode === 'own' ? p.q : Number(qMode) };
    });
    try {
      const cur = { ...scenario, q: qMode === 'own' ? scenario.q : Number(qMode) };
      const r = await compare([...scs, cur]);
      setRows(r.map((row, i) => ({ name: i < names.length ? kk.presets[names[i]] : `${kk.current} (${scenario.preset === 'custom' ? kk.presets.custom : kk.presets[scenario.preset]})`, row })));
    } catch (e) { setErr(String(e)); }
    setBusy(false);
  };
  const snapshot = () => {
    if (!results || !results.capacity.balanced) return;
    const b = results.capacity.balanced;
    setSnaps(s => [...s, {
      name: `Сурет ${s.length + 1}`,
      row: {
        coverage: { outdoor: results.coverage.outdoor, indoor: results.coverage.indoor }, capacity: results.capacity.byTech,
        balanced: { LTE: b.byTech.LTE, NR: b.byTech.NR, problemFloors: b.problemFloors, problemPairs: b.problemPairs },
        overloadedMax: (results.capacity.maxRsrp?.cells ?? []).filter(c => c.overloaded).length,
        cells: scenario.cells.filter(c => c.enabled && c.power_W > 0).length, sites: scenario.sites.length,
        q: scenario.q, beta: scenario.beta, deficits: results.capacity.deficits.length,
      },
    }]);
  };
  const all = [...(rows ?? []), ...snaps];
  return (
    <div className="panel-body">
      <p className="muted small">Әр конфигурация бөлек толық есептеледі (радио + жүктемені теңестіру). Суреттер ағымдағы өзгерістерден тәуелсіз сақталады. Мәндер кестеден алынбайды.</p>
      <Segmented label="q" value={qMode} onChange={setQMode} options={[{ value: 'own', label: 'өз q' }, { value: '1', label: '1' }, { value: '0.5', label: '0,5' }, { value: '0.25', label: '0,25' }, { value: '0.1', label: '0,1' }]} />
      <div className="row-btns">
        <button className="btn sm primary" onClick={run} disabled={busy}>{busy ? kk.recalculating : 'Сценарийлерді есептеу'}</button>
        <button className="btn sm" onClick={snapshot} disabled={!results}>Ағымдағы күйді сақтау</button>
      </div>
      {err && <Note tone="warn">{kk.calcError}: {err}</Note>}
      {all.length > 0 && (
        <div className="geo-wrap">
          <table className="tbl small cmp">
            <thead>
              <tr><th>Конфигурация</th>{all.map((s, i) => <th key={i}>{s.name}</th>)}</tr>
            </thead>
            <tbody>
              {([
                ['q / β', (r: CompareRow) => `${fmt(r.q, 2)} / ${fmt(r.beta, 2)}`],
                ['Алаңдар / ұяшықтар', (r: CompareRow) => `${r.sites} / ${r.cells}`],
                [`${kk.outdoor}: LTE / NR`, (r: CompareRow) => `${fmt(r.coverage.outdoor.dl.LTE, 2)} / ${fmt(r.coverage.outdoor.dl.NR, 2)}`],
                [`${kk.outdoor}: ортақ, %`, (r: CompareRow) => fmt(r.coverage.outdoor.dl.any, 2)],
                [`${kk.indoor}: LTE / NR`, (r: CompareRow) => `${fmt(r.coverage.indoor.dl.LTE, 2)} / ${fmt(r.coverage.indoor.dl.NR, 2)}`],
                [`${kk.indoor}: ортақ, %`, (r: CompareRow) => fmt(r.coverage.indoor.dl.any, 2)],
                ['Номиналды C, Мбит/с', (r: CompareRow) => fmt(r.capacity.LTE.nominal_Mbps + r.capacity.NR.nominal_Mbps, 0)],
                ['Өтелген / сұраныс', (r: CompareRow) => `${fmt(r.balanced.LTE.served_Mbps + r.balanced.NR.served_Mbps, 0)} / ${fmt(r.balanced.LTE.demand_Mbps + r.balanced.NR.demand_Mbps, 0)}`],
                [kk.unserved, (r: CompareRow) => fmt(r.balanced.LTE.unserved_Mbps + r.balanced.NR.unserved_Mbps, 0)],
                [kk.uncoveredDemand, (r: CompareRow) => fmt(r.balanced.LTE.uncovered_Mbps + r.balanced.NR.uncovered_Mbps, 1)],
                ['Мәселелі қабаттар (жұптар)', (r: CompareRow) => `${r.balanced.problemFloors} (${r.balanced.problemPairs})`],
                ['Артық жүктелген (ең күшті RSRP)', (r: CompareRow) => String(r.overloadedMax)],
              ] as [string, (r: CompareRow) => string][]).map(([label, f]) => (
                <tr key={label}><th>{label}</th>{all.map((s, i) => <td key={i}>{f(s.row)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Note><b>Қорытынды:</b> станциялар көп болған сайын әрдайым жақсы емес; қамтуды, кедергілерді және өткізу қабілетін бір мезгілде тексеру керек. {kk.notReady}</Note>
      <Note tone="warn">{kk.qLimitation}</Note>
    </div>
  );
}

function LearnPanel() {
  const [open, setOpen] = useState<string>('db');
  return (
    <div className="panel-body">
      <p className="muted small">Негізгі ұғымдар қысқаша. Әр нысан бетінде «?» белгісі осы түсіндірмелерді нақты мәндермен көрсетеді.</p>
      {TERM_ORDER.map(id => {
        const t = TERMS[id];
        return (
          <details key={id} className="acc" open={open === id} onToggle={e => { if ((e.target as HTMLDetailsElement).open) setOpen(id); }}>
            <summary>{t.title}</summary>
            <div className="acc-body">
              <p>{t.text}</p>
              {t.example && <p className="muted">Мысал: {t.example}</p>}
              {id === 'db' && <DbDemo />}
            </div>
          </details>
        );
      })}
    </div>
  );
}

/** дБм ↔ мВт ↔ Вт интерактивті аударма. */
function DbDemo() {
  const [dbm, setDbm] = useState(30);
  const mw = Math.pow(10, dbm / 10);
  return (
    <div>
      <NumberField label="P" unit="дБм" value={dbm} min={-130} max={60} step={1} digits={1} onChange={setDbm} />
      <div className="kv"><span>мВт</span><b>{mw >= 0.001 ? fmt(mw, 3) : mw.toExponential(2).replace('.', ',')}</b></div>
      <div className="kv"><span>Вт</span><b>{mw / 1000 >= 0.001 ? fmt(mw / 1000, 3) : (mw / 1000).toExponential(2).replace('.', ',')}</b></div>
      <p className="muted small">Әр +10 дБ қуатты 10 есе, әр +3 дБ шамамен 2 есе арттырады.</p>
    </div>
  );
}

function AboutPanel() {
  return (
    <div className="panel-body prose">
      <p><b>{kk.title}</b> — {kk.subtitle}. Желі қалай жобаланатынын, әртүрлі жиіліктер, сыртқы және ішкі радиотүйіндер не үшін қажет екенін, жабдық пен жүктеме өзгергенде сигнал, қамту және жылдамдық қалай өзгеретінін көрсететін оқу симуляторы. Бұл желіні басқарудың кәсіби жүйесі немесе ALT желісінің цифрлық егізі емес.</p>
      <Note tone="warn">{kk.educationalNote}</Note>
      <h4>Деректер мәртебесі</h4>
      <ul>
        <li><b>Расталған:</b> кампустың болуы, ашық дереккөздердегі тарихи мәліметтер, стандарттардың жалпы сипаттамалары, жабдықтың төлқұжат деректерінің бір бөлігі.</li>
        <li><b>Жобалық:</b> геометрия, қабаттар саны, орнату орындары, пайдаланушыларды бөлу, кедергі шығындары, анықтамалық сигнал қуаты, спектрлік тиімділік және сапа критерийлері — өзгертілетін параметрлер, зерттеу нәтижесі емес.</li>
        <li><b>Есептелген:</b> барлық пайыздар мен сыйымдылықтар осы браузерде нақты уақытта есептеледі.</li>
      </ul>
      <h4>{kk.limitations}</h4>
      <ul>
        <li>FSPL + айқын кедергілер: шағылу, дифракция, көп сәулелілік, жақын өріс және кездейсоқ көлеңкелену модельденбейді; FSPL нақты құрылыста қашықтықты асыра бағалайды.</li>
        <li>Қабат жоспары шартты: орталық дәліз 4 м, көлденең қабырғалар 20/40/60/80%. Есіктер, терезелер, баспалдақтар, жер қабаты ескерілмейді.</li>
        <li>Ғимараттар арасындағы өтпелер айқын модельденбейді. Геометрия кадастрлық жоспар емес.</li>
        <li>{kk.ulApprox} Толық UL, power control, TDD шектеулері модельденбейді.</li>
        <li>{kk.qLimitation} {kk.capacityLimitation}</li>
        <li>β және көлік желісі (backhaul) расталмаған; η SINR-ге байланыстырылмаған.</li>
        <li>83 логикалық ұяшық — 83 физикалық базалық станция емес. Dot, IRU, baseband саны анықталмаған; смета жасалмайды.</li>
        <li>BS-1…BS-3 — жобалық мачта орындары, бар мұнаралар немесе рұқсат етілген монтаж нүктелері емес. 3600–3700 МГц — 2022 жылғы аукцион лоттарының бірі; университеттің жиілікке құқығы емес.</li>
        <li>{kk.hardwareUnverified} (Radio Dot 4442, 4479 B78L)</li>
        <li>Кіріктірілмеген кеңейтулер: конфигурацияны автоматты іздеу, RSRQ, жүктемені теңестіру, backhaul шектеуі.</li>
      </ul>
      <h4>Модель</h4>
      <ul>
        <li>LTE B3: DL 1850 МГц, 20 МГц, FDD, SCS 15 кГц. NR n78: 3650 МГц, 100 МГц, TDD, SCS 30 кГц, DL уақыт үлесі 0,75.</li>
        <li>Тор: 2 м, 10 226 нүкте (ашық 3275, ішкі 6951). Критерий: RSRP ≥ −100 дБм және SINR ≥ 5 дБ. Мақсат: ашық ≥ 99%, ішкі ≥ 95%.</li>
        <li>{kk.explanation}</li>
      </ul>
      <h4>Дереккөздер</h4>
      <ol className="small">{SOURCES.map(s => <li key={s.id}>{s.text}. <a href={s.url} target="_blank" rel="noreferrer noopener">{s.url.replace(/^https?:\/\//, '').slice(0, 48)}…</a></li>)}</ol>
      <h4>Пернетақта</h4>
      <ul className="small"><li>Tab — нысандарды таңдау, Enter — ашу, Esc — артқа.</li><li>Тышқан дөңгелегі / +/− — масштаб, бос аумақты сүйреу — картаны жылжыту.</li></ul>
      <p className="muted small">ALT University ресми логотипі бұл нұсқада енгізілмеген: ресми файлды <code>public/alt-logo.svg</code> ретінде қосуға болады.</p>
    </div>
  );
}

