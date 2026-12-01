// Ішкі радиомодуль (Radio Dot): сурет/сызба, сипаттама, қуат пен орын, жергілікті қамту.
import React, { useMemo } from 'react';
import { useApp } from './store';
import { ViewHeader } from './ViewHeader';
import { Accordion, Formula, Note, NumberField, Segmented, Stat, Toggle } from './common';
import { TECH_COLOR } from './colors';
import { EQUIPMENT } from '../data/equipment';
import { floorName, fmt, kk, mbps, techLabel } from '../data/kk';
import { cellCapacity_Mbps, eirpAtPower_dBm, wToDbm } from '../model/radio';
import { floorRect } from '../model/geometry';
import { cellEta } from '../model/scenarios';
import type { Cell } from '../model/types';
import { renderHeat } from './heat';
import { FloorWalls, groupDots } from './BuildingView';
import { EquipmentFacts, EquipmentVisual, Hint } from './Equipment';

export function DotView({ cellId, block, floor, active }: { cellId: string; block: number; floor: number; active: boolean }) {
  const { scenario, update, results, grid, replaceTop } = useApp();
  const cell = scenario.cells.find(c => c.id === cellId);
  const b = scenario.campus.buildings.find(x => x.id === block);
  const H = scenario.campus.height_m;
  const r = b ? floorRect(b, floor) : { x: 0, y: 0, w: 1, h: 1 };

  // Бұл радиомодуль ең күшті сигнал беретін аймақ (осы қабатта)
  const zone = useMemo(() => {
    if (!cell || !results || !grid || grid.n !== results.points.LTE.rsrp.length) return null;
    const idx = results.cells.filter(c => c.tech === cell.tech).findIndex(c => c.id === cell.id);
    if (idx < 0) return { area: 0, img: '' };
    const S = results.points[cell.tech].serving;
    let area = 0;
    for (let i = 0; i < grid.n; i++) if (S[i] === idx && grid.zone[i] === block && grid.floor[i] === floor) area += grid.area[i];
    const img = renderHeat(grid, results, cell.tech, 'rsrp', scenario.thresholds.rsrp_dBm, block, floor, r, 8, { tech: cell.tech, cell: idx });
    return { area, img };
  }, [cell, results, grid, block, floor, r.x, r.y, r.w, r.h, scenario.thresholds.rsrp_dBm]); // eslint-disable-line

  if (!cell || !b) return null;
  const prof = scenario.profiles[cell.profileId];
  const info = EQUIPMENT[cell.profileId];
  const siblings = scenario.cells.filter(c => !c.siteId && c.zoneId === block && c.floor === floor && Math.abs(c.x - cell.x) < 1e-6 && Math.abs(c.y - cell.y) < 1e-6);
  const set = (p: Partial<Cell>) => update(s => ({ ...s, cells: s.cells.map(c => (c.id === cellId ? { ...c, ...p } : c)) }));
  const on = cell.enabled && cell.power_W > 0;
  const eirp = on ? eirpAtPower_dBm(prof.referenceEirp_dBm, cell.power_W, prof.nominalPower_W) : null;
  const eta = cellEta(scenario, cell);
  const cap = on ? cellCapacity_Mbps(prof.bandwidth_MHz, eta, prof.kDL, 1) : 0;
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
              {info.unverified && <Note tone="warn">{kk.hardwareUnverified}</Note>}
            </div>
          </div>
          <div className="card">
            <div className="card-title">Байланыс қалай жүреді</div>
            <LinkDemo tech={cell.tech} on={on} />
          </div>
          <EquipmentFacts info={info} />
        </section>

        <section className="dv-plan card">
          <div className="card-title">Қабат жоспары: осы модуль ең күшті сигнал беретін аймақ</div>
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
          <div className="muted small">Түсті аймақ — RSRP түсімен көрсетілген қызмет аймағы ({fmt(zone?.area ?? 0, 0)} м²). Қуатты немесе орынды өзгерткенде қайта есептеледі. {kk.schematicPlan}.</div>
        </section>

        <aside className="side dv-side">
          <Toggle checked={cell.enabled} onChange={v => set({ enabled: v })} label={`${techLabel(cell.tech)}: ${cell.enabled ? kk.enabled : kk.disabled}`} />
          <div className="stats2">
            <Stat label={<>EIRP_RS <Hint term="eirp" /></>} value={eirp === null ? kk.disabled : `${fmt(eirp, 1)} дБм`} />
            <Stat label="Ұяшық сыйымдылығы" value={`≈ ${mbps(cap, 0)}`} />
          </div>
          <NumberField label={`${kk.txPower} (RF)`} unit="Вт" value={cell.power_W} min={0} max={info.maxPower_W} step={info.maxPower_W / 100} digits={3}
            def={prof.nominalPower_W} onChange={v => set({ power_W: v })}
            hint={`${cell.power_W > 0 ? fmt(wToDbm(cell.power_W), 2) + ' дБм' : '0 Вт — модуль өшірулі деп саналады'}${cell.enabled ? '' : ' · модуль өшірулі'}`} />
          <NumberField label="X" unit="м" value={cell.x} min={r.x} max={r.x + r.w} step={0.5} digits={1} onChange={v => set({ x: v, manual: true })} />
          <NumberField label="Y" unit="м" value={cell.y} min={r.y} max={r.y + r.h} step={0.5} digits={1} onChange={v => set({ y: v, manual: true })} />
          <div className="kv"><span>Биіктік (төбеде)</span><b>{fmt(cell.z, 1)} м</b></div>
          <Accordion title="Есептеу">
            <Formula lhs="EIRP_RS" expr="EIRP_RS0 + 10·lg(P / P0)" subst={on ? `${fmt(prof.referenceEirp_dBm, 0)} + 10·lg(${fmt(cell.power_W, 3)} / ${fmt(prof.nominalPower_W, 2)})` : undefined} result={eirp === null ? kk.disabled : `${fmt(eirp, 2)} дБм`} />
            <Formula lhs="C" expr="B · η · k_DL" subst={`${fmt(prof.bandwidth_MHz, 0)} МГц · ${fmt(eta, 1)} · ${fmt(prof.kDL, 2)}`} result={`≈ ${mbps(cap, 0)}`} />
          </Accordion>
        </aside>
      </div>
    </div>
  );
}

/** Телефон ↔ Radio Dot ↔ IRU: шартты анимация (есептеуге әсер етпейді). */
function LinkDemo({ tech, on }: { tech: 'LTE' | 'NR'; on: boolean }) {
  const c = TECH_COLOR[tech];
  return (
    <svg viewBox="0 0 420 150" className="link-demo" role="img" aria-label="Телефон ↔ Radio Dot ↔ IRU">
      <line x1={20} y1={18} x2={400} y2={18} stroke="#9AA7B5" strokeWidth={3} />
      <ellipse cx={200} cy={30} rx={34} ry={10} fill="#fff" stroke="#9AA7B5" strokeWidth={2} />
      <circle cx={200} cy={33} r={3} fill={on ? c : '#B7C1CC'} />
      <text x={200} y={56} fontSize={11} textAnchor="middle" fill="#10243A">Radio Dot</text>
      <rect x={40} y={78} width={34} height={58} rx={7} fill="#10243A" />
      <rect x={45} y={85} width={24} height={40} rx={2} fill="#DCEBFA" />
      <text x={57} y={148} fontSize={11} textAnchor="middle" fill="#10243A">Телефон</text>
      <rect x={330} y={92} width={70} height={30} rx={5} fill="#F4F7FB" stroke="#9AA7B5" strokeWidth={2} />
      <text x={365} y={111} fontSize={11} textAnchor="middle" fill="#10243A">IRU → желі</text>
      <path d="M234 30 L300 30 Q320 30 320 50 L320 100 Q320 107 330 107" fill="none" stroke="#536579" strokeWidth={2} strokeDasharray="5 4" />
      {on && (
        <>
          <path d="M74 92 Q120 50 168 38" fill="none" stroke={c} strokeOpacity={0.35} strokeWidth={2} />
          {[0, 1].map(k => (
            <circle key={k} r={4.5} fill={c}><animateMotion dur="1.8s" begin={`${k * 0.9}s`} repeatCount="indefinite" path="M168 38 Q120 50 74 92" /></circle>
          ))}
          <circle r={3.5} fill="#536579"><animateMotion dur="2.2s" repeatCount="indefinite" path="M234 30 L300 30 Q320 30 320 50 L320 100 Q320 107 330 107" /></circle>
        </>
      )}
      <text x={112} y={44} fontSize={10} fill={c} transform="rotate(-24 112 44)">радиоарна</text>
      <text x={250} y={72} fontSize={10} fill="#536579">кабель (деректер + қуат)</text>
      {!on && <text x={210} y={86} fontSize={12} textAnchor="middle" fill="#B4423F">Модуль өшірулі — байланыс жоқ</text>}
    </svg>
  );
}
