// Ішкі ұяшық (Radio Dot) фокусы: жабдық — экранның негізгі нысаны (ТЗ 11.3, доработка 7).
import React, { useMemo } from 'react';
import { useApp } from './store';
import { ViewHeader } from './ViewHeader';
import { Accordion, Badge, Formula, Note, NumberField, Segmented, Stat, Toggle } from './common';
import { TECH_COLOR } from './colors';
import { EQUIPMENT, IRU_IMAGE } from '../data/equipment';
import { floorName, fmt, kk, mbps, techLabel } from '../data/kk';
import { cellCapacity_Mbps, eirpAtPower_dBm, wToDbm } from '../model/radio';
import { floorRect } from '../model/geometry';
import { cellEta } from '../model/scenarios';
import type { Cell } from '../model/types';
import { renderHeat } from './heat';
import { FloorWalls, groupDots } from './BuildingView';
import { ArchDiagram, EquipmentFacts, EquipmentVisual, Hint, Photo } from './Equipment';

export function DotView({ cellId, block, floor, active }: { cellId: string; block: number; floor: number; active: boolean }) {
  const { scenario, update, results, grid, replaceTop, ui } = useApp();
  const cell = scenario.cells.find(c => c.id === cellId);
  const b = scenario.campus.buildings.find(x => x.id === block);
  const H = scenario.campus.height_m;
  const r = b ? floorRect(b, floor) : { x: 0, y: 0, w: 1, h: 1 };

  // Осы ұяшықтың есептік қызмет аймағы: теңестірілген бөлуде оған бекітілген нүктелер
  const zone = useMemo(() => {
    if (!cell || !results || !grid || grid.n !== results.points.LTE.rsrp.length) return null;
    const list = results.cells.filter(c => c.tech === cell.tech);
    const idx = list.findIndex(c => c.id === cell.id);
    if (idx < 0) return { idx, area: 0, areaAll: 0, img: '' };
    const a = results.points[cell.tech].assigned;
    let area = 0, areaAll = 0;
    if (a) for (let i = 0; i < grid.n; i++) if (a[i] === idx) { areaAll += grid.area[i]; if (grid.zone[i] === block && grid.floor[i] === floor) area += grid.area[i]; }
    const img = renderHeat(grid, results, cell.tech, 'pass', block, floor, r, 8, { tech: cell.tech, cell: idx });
    return { idx, area, areaAll, img };
  }, [cell, results, grid, block, floor, r.x, r.y, r.w, r.h]); // eslint-disable-line

  if (!cell || !b) return null;
  const prof = scenario.profiles[cell.profileId];
  const info = EQUIPMENT[cell.profileId];
  const siblings = scenario.cells.filter(c => !c.siteId && c.zoneId === block && c.floor === floor && Math.abs(c.x - cell.x) < 1e-6 && Math.abs(c.y - cell.y) < 1e-6);
  const set = (p: Partial<Cell>) => update(s => ({ ...s, cells: s.cells.map(c => (c.id === cellId ? { ...c, ...p } : c)) }));
  const on = cell.enabled && cell.power_W > 0;
  const eirp = on ? eirpAtPower_dBm(prof.referenceEirp_dBm, cell.power_W, prof.nominalPower_W) : null;
  const eta = cellEta(scenario, cell);
  const cap = on ? cellCapacity_Mbps(prof.bandwidth_MHz, eta, prof.kDL, scenario.beta) : 0;
  const load = results?.capacity.balanced?.cells.find(l => l.cellId === cellId);
  const loadMax = results?.capacity.maxRsrp?.cells.find(l => l.cellId === cellId);
  const floorCells = scenario.cells.filter(c => !c.siteId && c.zoneId === block && c.floor === floor);
  const pad = Math.max(r.w, r.h) * 0.06 + 1.5;
  const vb = `${r.x - pad} ${H - r.y - r.h - pad} ${r.w + 2 * pad} ${r.h + 2 * pad}`;
  const u = (r.w + 2 * pad) / 520;

  return (
    <div className="focus-view" aria-hidden={!active}>
      <ViewHeader title={cell.id} subtitle={`${info.name} · ${block}-блок · ${floorName(floor)}`}>
        {siblings.length > 1 && (
          <Segmented label={kk.technology} small value={cell.id} onChange={id => replaceTop({ kind: 'dot', cellId: id, block, floor })}
            options={siblings.map(s => ({ value: s.id, label: s.tech === 'LTE' ? '4G LTE' : '5G NR' }))} />
        )}
      </ViewHeader>
      <div className="dv-body">
        <section className="dv-hero">
          <div className="dv-equip">
            <EquipmentVisual info={info} tech={cell.tech} active={on} />
            <div className="dv-lead">
              <span className="chip-static" style={{ background: TECH_COLOR[cell.tech] }}>{techLabel(cell.tech)}</span>
              <h3>{info.name}</h3>
              <p>{info.purpose}</p>
              {info.unverified && <Note tone="warn">{kk.hardwareUnverified} Төлқұжаттағы мәндер расталмаған.</Note>}
            </div>
          </div>
          <div className="card">
            <div className="card-title">Байланыс қалай жүреді</div>
            <LinkDemo tech={cell.tech} on={on} />
            <p className="small">{info.principle}</p>
          </div>
        </section>

        <section className="dv-plan card">
          <div className="card-title">Жергілікті жоспар және есептік қызмет аймағы</div>
          <svg viewBox={vb} className="dv-plan-svg" role="img" aria-label={`${kk.schematicPlan}, ${cell.id}`}>
            <rect x={r.x} y={H - r.y - r.h} width={r.w} height={r.h} fill="var(--surface-2)" />
            {zone?.img && <image href={zone.img} x={r.x} y={H - r.y - r.h} width={r.w} height={r.h} preserveAspectRatio="none" opacity={0.8} style={{ imageRendering: 'pixelated' }} />}
            <FloorWalls b={b} floor={floor} H={H} corridor={scenario.campus.corridorWidth_m} fractions={scenario.campus.partitionFractions} u={u} />
            {groupDots(floorCells).map(g => {
              const me = g.cells.some(c => c.id === cellId);
              return (
                <g key={g.key}>
                  {me && <circle cx={g.x} cy={H - g.y} r={26 * u} fill="none" stroke={TECH_COLOR[cell.tech]} strokeWidth={2.5 * u} className="sel-ring" />}
                  <circle cx={g.x} cy={H - g.y} r={(me ? 11 : 8) * u} fill={me ? TECH_COLOR[cell.tech] : '#9AA7B5'} stroke="#fff" strokeWidth={2.5 * u} />
                </g>
              );
            })}
          </svg>
          <div className="legend-inline small">
            <span><i style={{ background: '#237A51' }} />осы ұяшыққа бекітілген, талапқа сай</span>
            <span><i style={{ background: '#E9EEF4', border: '1px solid #C9D5E2' }} />басқа ұяшықтар</span>
          </div>
          <div className="muted small">Аймақ ағымдағы қуат пен координаттар бойынша қайта есептеледі (жүктемені теңестіру режимі). {kk.schematicPlan}, ALT-тың нақты сызбасы емес.</div>
        </section>

        <aside className="side dv-side">
          <div className="row-between">
            <Toggle checked={cell.enabled} onChange={v => set({ enabled: v })} label={`${techLabel(cell.tech)}: ${cell.enabled ? kk.enabled : kk.disabled}`} />
            {cell.manual && <span className="muted small">{kk.manualMoved}</span>}
          </div>
          <div className="stats2">
            <Stat label={<>EIRP_RS <Hint term="eirp" /></>} value={eirp === null ? kk.disabled : `${fmt(eirp, 2)} дБм`} />
            <Stat label={kk.capacity} value={mbps(cap, 1)} sub={on ? 'C = B·η·k_DL·β' : 'өшірулі → 0'} />
            <Stat label={kk.servedUsers} value={load && on ? fmt(load.users, 1) : '0'} sub={load && on && load.users > 0 ? `${kk.load}: ${fmt(load.loadPercent, 1)}%` : kk.noLoad}
              tone={load && (load.planLoadPercent ?? 0) > 100 ? 'warn' : undefined} />
            <Stat label="Қызмет аймағы" value={`${fmt(zone?.area ?? 0, 0)} м²`} sub={zone && zone.areaAll > zone.area ? `барлығы ${fmt(zone.areaAll, 0)} м²` : 'осы қабатта'} />
          </div>
          {load && on && load.users > 0 && (
            <div className="kv"><span>{kk.speedEst} (тең бөлу)</span><b>{fmt(load.perUser_Mbps, 2)} Мбит/с</b></div>
          )}
          {loadMax && on && (
            <div className="kv"><span>{kk.modeMax}: {kk.load.toLowerCase()}</span><b className={loadMax.overloaded ? 'txt-bad' : ''}>{loadMax.users > 0 ? `${fmt(loadMax.loadPercent, 1)}%` : kk.noLoad}</b></div>
          )}
          <NumberField label={`${kk.txPower} (RF)`} unit="Вт" value={cell.power_W} min={0} max={info.maxPower_W} step={info.maxPower_W / 100} digits={3}
            def={prof.nominalPower_W} onChange={v => set({ power_W: v })}
            hint={`${cell.power_W > 0 ? fmt(wToDbm(cell.power_W), 2) + ' дБм' : '0 Вт — ұяшық есептен шығарылады'}${!cell.enabled ? ' · ұяшық өшірулі, қуат берілмейді' : ''} · ${info.maxPowerNote}`} />
          <NumberField label="X" unit="м" value={cell.x} min={r.x} max={r.x + r.w} step={0.5} digits={2} onChange={v => set({ x: v, manual: true })} />
          <NumberField label="Y" unit="м" value={cell.y} min={r.y} max={r.y + r.h} step={0.5} digits={2} onChange={v => set({ y: v, manual: true })} />
          <div className="kv"><span>Z ({kk.height})</span><b>{fmt(cell.z, 2)} м</b></div>
          <Accordion title="Жабдық туралы толығырақ">
            <EquipmentFacts info={info} />
          </Accordion>
          <Accordion title={kk.architecture}>
            <ArchDiagram tech={cell.tech} kind="indoor" />
            <Photo img={IRU_IMAGE} />
          </Accordion>
          <Accordion title={`${kk.efficiency} және формулалар`}>
            <NumberField label="η" unit="бит/с/Гц" value={eta} min={0} max={10} step={0.1} digits={2} def={prof.eta} onChange={v => set({ etaOverride: v })} />
            <Formula lhs="EIRP_RS(P)" expr="EIRP_RS0 + 10·lg(P/P0)" subst={on ? `${fmt(prof.referenceEirp_dBm, 1)} + 10·lg(${fmt(cell.power_W, 3)}/${fmt(prof.nominalPower_W, 2)})` : undefined} result={eirp === null ? kk.disabled : `${fmt(eirp, 2)} дБм`} />
            <Formula lhs="C_cell" expr="B·η·k_DL·β" subst={on ? `${fmt(prof.bandwidth_MHz, 0)}·${fmt(eta, 2)}·${fmt(prof.kDL, 2)}·${fmt(scenario.beta, 2)}` : 'өшірулі'} result={mbps(cap, 2)} />
            <p className="small"><b>{kk.passport}:</b> {info.passport}</p>
          </Accordion>
          <Badge ok={on} yes={kk.enabled} no={kk.disabled} />
          {ui.tech === 'both' && <p className="muted small">Көрсеткіштер {techLabel(cell.tech)} технологиясына жатады.</p>}
        </aside>
      </div>
    </div>
  );
}

/** Телефон ↔ Radio Dot ↔ IRU: шартты анимация (есептеуге әсер етпейді). */
function LinkDemo({ tech, on }: { tech: 'LTE' | 'NR'; on: boolean }) {
  const c = TECH_COLOR[tech];
  return (
    <svg viewBox="0 0 420 150" className="link-demo" role="img" aria-label="UE ↔ Radio Dot ↔ IRU">
      <line x1={20} y1={18} x2={400} y2={18} stroke="#9AA7B5" strokeWidth={3} />
      <ellipse cx={200} cy={30} rx={34} ry={10} fill="#fff" stroke="#9AA7B5" strokeWidth={2} />
      <circle cx={200} cy={33} r={3} fill={on ? c : '#B7C1CC'} />
      <text x={200} y={56} fontSize={11} textAnchor="middle" fill="#10243A">Radio Dot</text>
      <rect x={40} y={78} width={34} height={58} rx={7} fill="#10243A" />
      <rect x={45} y={85} width={24} height={40} rx={2} fill="#DCEBFA" />
      <text x={57} y={148} fontSize={11} textAnchor="middle" fill="#10243A">UE</text>
      <rect x={330} y={92} width={70} height={30} rx={5} fill="#F4F7FB" stroke="#9AA7B5" strokeWidth={2} />
      <text x={365} y={111} fontSize={11} textAnchor="middle" fill="#10243A">IRU</text>
      <path d="M234 30 L300 30 Q320 30 320 50 L320 100 Q320 107 330 107" fill="none" stroke="#536579" strokeWidth={2} strokeDasharray="5 4" />
      {on && (
        <>
          <path id="ue-dot" d="M74 92 Q120 50 168 38" fill="none" stroke={c} strokeOpacity={0.35} strokeWidth={2} />
          {[0, 1].map(k => (
            <circle key={k} r={4.5} fill={c}>
              <animateMotion dur="1.8s" begin={`${k * 0.9}s`} repeatCount="indefinite" path="M168 38 Q120 50 74 92" />
            </circle>
          ))}
          <circle r={4} fill="#E19A57">
            <animateMotion dur="1.8s" begin="0.45s" repeatCount="indefinite" path="M74 92 Q120 50 168 38" />
          </circle>
          <circle r={3.5} fill="#536579">
            <animateMotion dur="2.2s" repeatCount="indefinite" path="M234 30 L300 30 Q320 30 320 50 L320 100 Q320 107 330 107" />
          </circle>
        </>
      )}
      <text x={112} y={44} fontSize={10} fill={c} transform="rotate(-24 112 44)">радиоарна</text>
      <text x={250} y={72} fontSize={10} fill="#536579">кабель (деректер + қуат)</text>
      <g transform="translate(150 132)">
        <circle r={4} cx={0} cy={-3} fill={c} /><text x={8} y={0} fontSize={10} fill="#536579">DL: Dot → телефон</text>
        <circle r={4} cx={120} cy={-3} fill="#E19A57" /><text x={128} y={0} fontSize={10} fill="#536579">UL: телефон → Dot</text>
      </g>
      {!on && <text x={210} y={86} fontSize={12} textAnchor="middle" fill="#B4423F">Ұяшық өшірулі — байланыс жоқ</text>}
    </svg>
  );
}
