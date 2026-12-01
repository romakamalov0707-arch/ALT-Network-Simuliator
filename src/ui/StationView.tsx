// Сыртқы станция фокусы (ТЗ 11.3).
import React from 'react';
import { useApp } from './store';
import { ViewHeader } from './ViewHeader';
import { Accordion, Badge, Formula, Note, NumberField, Segmented, Stat, Toggle } from './common';
import { TECH_COLOR, ACCENT } from './colors';
import { EQUIPMENT } from '../data/equipment';
import { fmt, kk, mbps, techLabel } from '../data/kk';
import { cellCapacity_Mbps, eirpAtPower_dBm, wToDbm, wavelength_m } from '../model/radio';
import type { Cell, Site, Tech } from '../model/types';
import { siteWedgePath } from './CampusMap';
import { cellEta } from '../model/scenarios';
import { ArchDiagram, EquipmentFacts, EquipmentVisual, Hint } from './Equipment';

export function StationView({ siteId, tech, active }: { siteId: string; tech: Tech; active: boolean }) {
  const { scenario, update, replaceTop, results } = useApp();
  const site = scenario.sites.find(s => s.id === siteId);
  if (!site) return null;
  const cell = scenario.cells.find(c => c.siteId === siteId && c.tech === tech);
  const prof = cell ? scenario.profiles[cell.profileId] : scenario.profiles[tech === 'LTE' ? 'LTE-out' : 'NR-out'];
  const info = EQUIPMENT[tech === 'LTE' ? 'LTE-out' : 'NR-out'];
  const setSite = (p: Partial<Site>) => update(s => ({ ...s, sites: s.sites.map(x => (x.id === siteId ? { ...x, ...p } : x)) }));
  const setCell = (p: Partial<Cell>) => cell && update(s => ({ ...s, cells: s.cells.map(c => (c.id === cell.id ? { ...c, ...p } : c)) }));
  const on = !!cell && cell.enabled && cell.power_W > 0;
  const eirp = cell && on ? eirpAtPower_dBm(prof.referenceEirp_dBm, cell.power_W, prof.nominalPower_W) : null;
  const eta = cell ? cellEta(scenario, cell) : prof.eta;
  const cap = on ? cellCapacity_Mbps(prof.bandwidth_MHz, eta, prof.kDL, scenario.beta) : 0;
  const load = results?.capacity.balanced?.cells.find(l => l.cellId === cell?.id);
  const loadMax = results?.capacity.maxRsrp?.cells.find(l => l.cellId === cell?.id);
  const H = scenario.campus.height_m;

  return (
    <div className="focus-view" aria-hidden={!active}>
      <ViewHeader title={`${site.id} · ${kk.baseStation}`} subtitle={`${info.radio}${info.antenna.startsWith('Kathrein') ? ' + ' + info.antenna : ''}`}>
        <Segmented label={kk.technology} small value={tech} onChange={t => replaceTop({ kind: 'station', siteId, tech: t })}
          options={[{ value: 'LTE', label: '4G LTE' }, { value: 'NR', label: '5G NR' }]} />
      </ViewHeader>
      <div className="sv-body">
        <div className="sv-visual">
          <div className="card span2">
            <div className="card-title">{info.name}</div>
            <div className="sv-hero">
              <EquipmentVisual info={info} tech={tech} active={on} />
              <EquipmentFacts info={info} />
            </div>
          </div>
          <div className="card">
            <div className="card-title">{kk.antenna} · {kk.scheme}</div>
            <MastSide site={site} tech={tech} />
          </div>
          <div className="card">
            <div className="card-title">{kk.schematicBeam} · {kk.azimuth} {fmt(site.azimuth_deg, 1)}°</div>
            <svg viewBox={`-6 -6 ${scenario.campus.width_m + 12} ${H + 12}`} className="mini-map" role="img" aria-label={kk.schematicBeam}>
              <rect x={0} y={0} width={scenario.campus.width_m} height={H} fill="var(--surface-2)" stroke="var(--border-strong)" strokeWidth={0.4} />
              {scenario.campus.buildings.map(b => <rect key={b.id} x={b.x} y={H - b.y - b.h} width={b.w} height={b.h} fill={b.color} opacity={0.75} />)}
              <path d={siteWedgePath(site, H, 90)} fill={TECH_COLOR[tech]} fillOpacity={0.15} stroke={TECH_COLOR[tech]} strokeWidth={0.4} />
              <path d={siteWedgePath(site, H, 90, 2)} fill={TECH_COLOR[tech]} fillOpacity={0.5} />
              <circle cx={site.x} cy={H - site.y} r={2.4} fill="#fff" stroke={ACCENT} strokeWidth={0.8} />
              <text x={site.x} y={H - site.y - 4} className="site-label" fontSize={4}>{site.id}</text>
            </svg>
            <div className="muted small">65° {kk.schematicBeam.toLowerCase()}; сигнал сызылған аймақтан тыс та есептеледі (A_dir ≤ 30 дБ).</div>
          </div>
          <div className="card">
            <div className="card-title">{kk.tilt}: {fmt(site.tilt_deg, 1)}° · бүйірден көрініс</div>
            <TiltSide site={site} tech={tech} />
          </div>
          <div className="card span2">
            <div className="card-title">{kk.architecture}</div>
            <ArchDiagram tech={tech} kind="outdoor" />
          </div>
        </div>
        <aside className="side">
          {!cell ? <Note tone="warn">{kk.lteOffWarning}</Note> : (
            <>
              <div className="row-between">
                <Toggle checked={cell.enabled} onChange={v => setCell({ enabled: v })} label={`${techLabel(tech)}: ${cell.enabled ? kk.enabled : kk.disabled}`} />
                <span className="chip-static" style={{ background: TECH_COLOR[tech] }}>{tech}</span>
              </div>
              <div className="stats2">
                <Stat label={<>EIRP_RS <Hint term="eirp" /></>} value={eirp === null ? kk.disabled : `${fmt(eirp, 2)} дБм`} />
                <Stat label={kk.capacity} value={mbps(cap, 1)} sub={on ? 'C = B·η·k_DL·β' : 'өшірулі → 0'} />
                <Stat label={`${kk.servedUsers} (${kk.modeBalanced.toLowerCase()})`} value={load ? fmt(load.users, 1) : '0'} sub={load && load.users > 0 ? `${kk.load}: ${fmt(load.loadPercent, 1)}%` : kk.noLoad} />
                <Stat label={kk.modeMax} value={loadMax && loadMax.users > 0 ? `${fmt(loadMax.loadPercent, 0)}%` : kk.noLoad} sub={loadMax ? `${fmt(loadMax.users, 1)} пайд.` : undefined} tone={loadMax?.overloaded ? 'bad' : undefined} />
              </div>
              {loadMax?.overloaded && <Note tone="warn">Ең күшті RSRP бойынша қосылғанда бұл ұяшық {fmt(loadMax.loadPercent, 0)}% жүктеледі: оның сигналы ғимараттардың сыртқы бөлігінде ішкі Dot-тардан күштірек. Қуатты азайту немесе еңкеюді арттыру пайдаланушыларды ішкі ұяшықтарға ауыстыруы мүмкін.</Note>}
              <NumberField label={`${kk.txPower} (RF)`} unit="Вт" value={cell.power_W} min={0} max={info.maxPower_W} step={1} digits={1}
                def={prof.nominalPower_W} onChange={v => setCell({ power_W: v })}
                hint={`${cell.enabled ? '' : 'Ұяшық өшірулі — берілген мән қолданылмайды · '}${fmt(cell.power_W, 1)} Вт = ${cell.power_W > 0 ? fmt(wToDbm(cell.power_W), 2) + ' дБм' : '0 Вт — ұяшық есептен шығарылады'} · ${info.maxPowerNote}`} />
            </>
          )}
          <NumberField label={kk.azimuth} unit="°" value={site.azimuth_deg} min={0} max={360} step={0.5} digits={1}
            def={defaultSite(siteId)?.azimuth_deg} onChange={v => setSite({ azimuth_deg: v })} hint="0° — солтүстік, 90° — шығыс (сағат тілімен)" />
          <NumberField label={kk.tilt} unit="°" value={site.tilt_deg} min={0} max={12} step={0.5} digits={1}
            def={defaultSite(siteId)?.tilt_deg} onChange={v => setSite({ tilt_deg: v })} hint="Kathrein 80010682: электрлік еңкею 0–12°" />
          <NumberField label={`${kk.height} (жерден)`} unit="м" value={site.z} min={3} max={45} step={0.5} digits={1}
            def={defaultSite(siteId)?.z} onChange={v => setSite({ z: v })} />
          <Accordion title={`${kk.coordinates} (${kk.editPosition.toLowerCase()})`}>
            <NumberField label="X (шығыс)" unit="м" value={site.x} min={0} max={scenario.campus.width_m} step={0.5} digits={1} def={defaultSite(siteId)?.x} onChange={v => setSite({ x: v })} />
            <NumberField label="Y (солтүстік)" unit="м" value={site.y} min={0} max={scenario.campus.height_m} step={0.5} digits={1} def={defaultSite(siteId)?.y} onChange={v => setSite({ y: v })} />
          </Accordion>
          {cell && (
            <Accordion title={`${kk.efficiency} (${kk.advanced.toLowerCase()})`}>
              <NumberField label="η" unit="бит/с/Гц" value={eta} min={0} max={10} step={0.1} digits={2} def={prof.eta} onChange={v => setCell({ etaOverride: v })} />
            </Accordion>
          )}
          <div className="kv-list">
            <div className="kv"><span>{kk.frequency} DL / UL</span><b>{fmt(prof.fDL_MHz, 0)} / {fmt(prof.fUL_MHz, 0)} МГц</b></div>
            <div className="kv"><span>{kk.bandwidth}</span><b>{fmt(prof.bandwidth_MHz, 0)} МГц · {info.duplex}</b></div>
            <div className="kv"><span>λ</span><b>{fmt(wavelength_m(prof.fDL_MHz), 3)} м</b></div>
            <div className="kv"><span>k_DL</span><b>{fmt(prof.kDL, 2)}</b></div>
          </div>
          <Accordion title={`${kk.passport} және формулалар`}>
            <div className="kv"><span>{kk.radioUnit}</span><b>{info.radio}</b></div>
            <div className="kv"><span>{kk.antenna}</span><b>{info.antenna}</b></div>
            <div className="kv"><span>Тракттар</span><b>{info.paths}</b></div>
            <div className="kv"><span>Диапазон</span><b>{info.band}</b></div>
            <p className="small">{info.passport}</p>
            <Formula lhs="EIRP_RS(P)" expr="EIRP_RS0 + 10·lg(P/P0)" subst={cell ? `${fmt(prof.referenceEirp_dBm, 1)} + 10·lg(${fmt(cell.power_W, 2)}/${fmt(prof.nominalPower_W, 2)})` : undefined} result={eirp === null ? kk.disabled : `${fmt(eirp, 2)} дБм`} />
            <Formula lhs="A_dir" expr="min(30; 12·(Δaz/65)² + 12·(Δel/65)²)" result="0…30 дБ" />
            <Formula lhs="C_cell" expr="B·η·k_DL·β" subst={on ? `${fmt(prof.bandwidth_MHz, 0)}·${fmt(eta, 2)}·${fmt(prof.kDL, 2)}·${fmt(scenario.beta, 2)}` : 'өшірулі'} result={mbps(cap, 2)} />
            <p className="muted small">EIRP_RS — бір салыстырмалы анықтамалық ресурстағы модельдік мән; 80 Вт тікелей RSRP-ке айналдырылмайды. Дереккөздер: {info.sources.join('; ')}.</p>
          </Accordion>
          <Badge ok={!!cell && cell.enabled && cell.power_W > 0} yes={kk.enabled} no={kk.disabled} />
        </aside>
      </div>
    </div>
  );
}

function defaultSite(id: string) {
  // Бастапқы мәндер (каталогтан)
  return SITE_DEFAULTS.find(s => s.id === id);
}
import { sitesCatalog } from '../model/scenarios';
const SITE_DEFAULTS = sitesCatalog();

function MastSide({ site, tech }: { site: Site; tech: Tech }) {
  const h = site.z;
  const scale = 7;
  const top = 10, ground = top + h * scale;
  return (
    <svg viewBox={`0 0 220 ${ground + 26}`} className="mast-svg" role="img" aria-label={`${kk.height} ${fmt(h, 1)} м`}>
      <line x1={10} y1={ground} x2={210} y2={ground} stroke="#8A97A6" strokeWidth={2} />
      <path d={`M100 ${ground} L108 ${top + 6} L116 ${ground}`} fill="none" stroke="#536579" strokeWidth={2} />
      {Array.from({ length: Math.floor(h / 3) }, (_, i) => {
        const y = ground - (i + 1) * 3 * scale;
        const w = 8 * (y - top) / (ground - top);
        return <line key={i} x1={108 - w} y1={y} x2={108 + w} y2={y + 3 * scale * 0.6} stroke="#9AA7B5" strokeWidth={1} />;
      })}
      <rect x={113} y={top} width={9} height={30} rx={2} fill={TECH_COLOR[tech]} />
      <rect x={94} y={top + 2} width={8} height={24} rx={2} fill={TECH_COLOR[tech === 'LTE' ? 'NR' : 'LTE']} opacity={0.5} />
      <line x1={140} y1={top + 15} x2={140} y2={ground} stroke="#155BB8" strokeDasharray="3 3" />
      <text x={146} y={(top + ground) / 2} fontSize={12} fill="#10243A">{fmt(h, 1)} м</text>
      <text x={110} y={ground + 18} fontSize={11} fill="#536579" textAnchor="middle">{kk.scheme}</text>
    </svg>
  );
}

function TiltSide({ site, tech }: { site: Site; tech: Tech }) {
  const W = 300, Hh = 120, sx = 2.4, sz = 3;
  const x0 = 20, g = Hh - 14, y0 = g - site.z * sz;
  const ray = (deg: number, len = 260) => [x0 + len * Math.cos(deg * Math.PI / 180), y0 + len * Math.sin(deg * Math.PI / 180) * (sz / sx)];
  const [mx, my] = ray(site.tilt_deg), [ax, ay] = ray(site.tilt_deg - 32.5), [bx, by] = ray(site.tilt_deg + 32.5);
  return (
    <svg viewBox={`0 0 ${W} ${Hh}`} className="tilt-svg" role="img" aria-label={`${kk.tilt} ${site.tilt_deg}°`}>
      <defs><clipPath id="clipG"><rect x={0} y={0} width={W} height={g} /></clipPath></defs>
      <line x1={0} y1={g} x2={W} y2={g} stroke="#8A97A6" strokeWidth={2} />
      <g clipPath="url(#clipG)">
        <path d={`M${x0},${y0} L${ax},${ay} L${bx},${by} Z`} fill={TECH_COLOR[tech]} opacity={0.12} />
        <line x1={x0} y1={y0} x2={mx} y2={my} stroke={TECH_COLOR[tech]} strokeWidth={2} />
        <line x1={x0} y1={y0} x2={W} y2={y0} stroke="#9AA7B5" strokeDasharray="4 3" />
      </g>
      <line x1={x0} y1={g} x2={x0} y2={y0} stroke="#536579" strokeWidth={3} />
      <circle cx={x0} cy={y0} r={4} fill={TECH_COLOR[tech]} />
      <text x={x0 + 40} y={y0 - 6} fontSize={11} fill="#10243A">{kk.tilt} {fmt(site.tilt_deg, 1)}° ({kk.schematicBeam.toLowerCase()})</text>
      <text x={W - 6} y={g + 11} fontSize={9} fill="#536579" textAnchor="end">Тік масштаб үлкейтілген · {kk.scheme}</text>
    </svg>
  );
}
