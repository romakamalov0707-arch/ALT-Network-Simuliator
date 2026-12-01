// Сыртқы базалық станция: үлкен сурет, сипаттама және қарапайым басқару.
import React from 'react';
import { useApp } from './store';
import { ViewHeader } from './ViewHeader';
import { Accordion, Formula, NumberField, Segmented, Stat, Toggle } from './common';
import { TECH_COLOR, ACCENT } from './colors';
import { EQUIPMENT } from '../data/equipment';
import { fmt, kk, mbps, techLabel } from '../data/kk';
import { cellCapacity_Mbps, eirpAtPower_dBm, wToDbm } from '../model/radio';
import type { Cell, Site, Tech } from '../model/types';
import { siteWedgePath } from './CampusMap';
import { cellEta, sitesCatalog } from '../model/scenarios';
import { EquipmentFacts, EquipmentVisual, Hint } from './Equipment';

const SITE_DEFAULTS = sitesCatalog();

export function StationView({ siteId, tech, active }: { siteId: string; tech: Tech; active: boolean }) {
  const { scenario, update, replaceTop } = useApp();
  const site = scenario.sites.find(s => s.id === siteId);
  if (!site) return null;
  const cell = scenario.cells.find(c => c.siteId === siteId && c.tech === tech);
  const prof = scenario.profiles[tech === 'LTE' ? 'LTE-out' : 'NR-out'];
  const info = EQUIPMENT[tech === 'LTE' ? 'LTE-out' : 'NR-out'];
  const def = SITE_DEFAULTS.find(s => s.id === siteId);
  const setSite = (p: Partial<Site>) => update(s => ({ ...s, sites: s.sites.map(x => (x.id === siteId ? { ...x, ...p } : x)) }));
  const setCell = (p: Partial<Cell>) => cell && update(s => ({ ...s, cells: s.cells.map(c => (c.id === cell.id ? { ...c, ...p } : c)) }));
  const on = !!cell && cell.enabled && cell.power_W > 0;
  const eirp = cell && on ? eirpAtPower_dBm(prof.referenceEirp_dBm, cell.power_W, prof.nominalPower_W) : null;
  const eta = cell ? cellEta(scenario, cell) : prof.eta;
  const cap = on ? cellCapacity_Mbps(prof.bandwidth_MHz, eta, prof.kDL, 1) : 0;
  const H = scenario.campus.height_m;

  return (
    <div className="focus-view" aria-hidden={!active}>
      <ViewHeader title={`${site.id} · ${kk.baseStation}`} subtitle={info.name}>
        <Segmented label={kk.technology} small value={tech} onChange={t => replaceTop({ kind: 'station', siteId, tech: t })}
          options={[{ value: 'LTE', label: '4G LTE' }, { value: 'NR', label: '5G NR' }]} />
      </ViewHeader>
      <div className="sv-body">
        <div className="sv-visual">
          <div className="card span2">
            <div className="sv-hero">
              <div>
                <span className="chip-static" style={{ background: TECH_COLOR[tech] }}>{techLabel(tech)}</span>
                <h3 className="eq-title">{info.name}</h3>
                <EquipmentVisual info={info} tech={tech} active={on} />
              </div>
              <EquipmentFacts info={info} />
            </div>
          </div>
          <div className="card">
            <div className="card-title">Бағыты: азимут {fmt(site.azimuth_deg, 1)}° (сызба)</div>
            <svg viewBox={`-6 -6 ${scenario.campus.width_m + 12} ${H + 12}`} className="mini-map" role="img" aria-label="Антенна бағыты">
              <rect x={0} y={0} width={scenario.campus.width_m} height={H} fill="var(--surface-2)" stroke="var(--border-strong)" strokeWidth={0.4} />
              {scenario.campus.buildings.map(b => <rect key={b.id} x={b.x} y={H - b.y - b.h} width={b.w} height={b.h} fill={b.color} opacity={0.75} />)}
              <path d={siteWedgePath(site, H, 90)} fill={TECH_COLOR[tech]} fillOpacity={0.15} stroke={TECH_COLOR[tech]} strokeWidth={0.4} />
              <circle cx={site.x} cy={H - site.y} r={2.4} fill="#fff" stroke={ACCENT} strokeWidth={0.8} />
              <text x={site.x} y={H - site.y - 4} className="site-label" fontSize={4}>{site.id}</text>
            </svg>
            <div className="muted small">Сызылған сектор тек бағытты көрсетеді: сигнал оның сыртында да есептеледі, бірақ әлсірейді.</div>
          </div>
        </div>
        <aside className="side">
          {cell && (
            <>
              <Toggle checked={cell.enabled} onChange={v => setCell({ enabled: v })} label={`${techLabel(tech)}: ${cell.enabled ? kk.enabled : kk.disabled}`} />
              <div className="stats2">
                <Stat label={<>EIRP_RS <Hint term="eirp" /></>} value={eirp === null ? kk.disabled : `${fmt(eirp, 1)} дБм`} />
                <Stat label="Ұяшық сыйымдылығы" value={`≈ ${mbps(cap, 0)}`} />
              </div>
              <NumberField label={`${kk.txPower} (RF)`} unit="Вт" value={cell.power_W} min={0} max={info.maxPower_W} step={1} digits={1}
                def={prof.nominalPower_W} onChange={v => setCell({ power_W: v })}
                hint={`${cell.power_W > 0 ? fmt(wToDbm(cell.power_W), 2) + ' дБм' : '0 Вт — ұяшық өшірулі деп саналады'}${cell.enabled ? '' : ' · ұяшық өшірулі'}`} />
            </>
          )}
          <NumberField label={kk.azimuth} unit="°" value={site.azimuth_deg} min={0} max={360} step={1} digits={1} def={def?.azimuth_deg}
            onChange={v => setSite({ azimuth_deg: v })} hint="0° — солтүстік, 90° — шығыс" />
          <NumberField label={kk.tilt} unit="°" value={site.tilt_deg} min={0} max={12} step={0.5} digits={1} def={def?.tilt_deg} onChange={v => setSite({ tilt_deg: v })} />
          <NumberField label={`${kk.height} (жерден)`} unit="м" value={site.z} min={3} max={45} step={0.5} digits={1} def={def?.z} onChange={v => setSite({ z: v })} />
          <NumberField label="X (шығысқа қарай)" unit="м" value={site.x} min={0} max={scenario.campus.width_m} step={0.5} digits={1} def={def?.x} onChange={v => setSite({ x: v })} />
          <NumberField label="Y (солтүстікке қарай)" unit="м" value={site.y} min={0} max={scenario.campus.height_m} step={0.5} digits={1} def={def?.y} onChange={v => setSite({ y: v })} />
          <p className="muted small">Өзгерістер картадағы қамтуды бірден қайта есептейді. Станцияны картада сүйреп те жылжытуға болады («{kk.editPosition}»).</p>
          <Accordion title="Есептеу">
            <Formula lhs="P, дБм" expr="10·lg(P_Вт · 1000)" subst={cell ? `10·lg(${fmt(cell.power_W, 1)} · 1000)` : undefined} result={cell && cell.power_W > 0 ? `${fmt(wToDbm(cell.power_W), 2)} дБм` : '—'} />
            <Formula lhs="EIRP_RS" expr="EIRP_RS0 + 10·lg(P / P0)" subst={cell && on ? `${fmt(prof.referenceEirp_dBm, 0)} + 10·lg(${fmt(cell.power_W, 1)} / ${fmt(prof.nominalPower_W, 0)})` : undefined} result={eirp === null ? kk.disabled : `${fmt(eirp, 2)} дБм`} />
            <Formula lhs="C" expr="B · η · k_DL" subst={`${fmt(prof.bandwidth_MHz, 0)} МГц · ${fmt(eta, 1)} · ${fmt(prof.kDL, 2)}`} result={`≈ ${mbps(cap, 0)}`} />
            <p className="muted small">EIRP_RS — бір анықтамалық ресурстың шартты қуаты; ол толық RF-қуаттан әлдеқайда аз. B — арна ені, η — спектрлік тиімділік, k_DL — жүктеуге берілетін уақыт үлесі.</p>
          </Accordion>
        </aside>
      </div>
    </div>
  );
}
