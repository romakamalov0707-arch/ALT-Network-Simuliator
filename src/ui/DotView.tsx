// Ішкі ұяшық (Radio Dot) фокусы (ТЗ 11.3).
import React from 'react';
import { useApp } from './store';
import { ViewHeader } from './ViewHeader';
import { Accordion, Badge, Formula, Note, NumberField, Segmented, Stat, Toggle } from './common';
import { TECH_COLOR } from './colors';
import { EQUIPMENT } from '../data/equipment';
import { floorName, fmt, kk, mbps, techLabel } from '../data/kk';
import { cellCapacity_Mbps, eirpAtPower_dBm, wToDbm } from '../model/radio';
import { floorRect } from '../model/geometry';
import { cellEta } from '../model/scenarios';
import type { Cell } from '../model/types';

export function DotView({ cellId, block, floor, active }: { cellId: string; block: number; floor: number; active: boolean }) {
  const { scenario, update, results, replaceTop } = useApp();
  const cell = scenario.cells.find(c => c.id === cellId);
  if (!cell) return null;
  const prof = scenario.profiles[cell.profileId];
  const info = EQUIPMENT[cell.profileId];
  const b = scenario.campus.buildings.find(x => x.id === block)!;
  const r = floorRect(b, floor);
  const siblings = scenario.cells.filter(c => !c.siteId && c.zoneId === block && c.floor === floor && Math.abs(c.x - cell.x) < 1e-6 && Math.abs(c.y - cell.y) < 1e-6);
  const set = (p: Partial<Cell>) => update(s => ({ ...s, cells: s.cells.map(c => (c.id === cellId ? { ...c, ...p } : c)) }));
  const eirp = eirpAtPower_dBm(prof.referenceEirp_dBm, cell.power_W, prof.nominalPower_W);
  const eta = cellEta(scenario, cell);
  const cap = cellCapacity_Mbps(prof.bandwidth_MHz, eta, prof.kDL, scenario.beta);
  const load = results?.capacity.cellLoads.find(l => l.cellId === cellId);
  const active2 = cell.enabled && cell.power_W > 0;

  return (
    <div className="focus-view" aria-hidden={!active}>
      <ViewHeader title={cell.id} subtitle={`${info.radio} · ${block}-${kk.block.toLowerCase()} · ${floorName(floor)}`}>
        {siblings.length > 1 && (
          <Segmented label={kk.technology} small value={cell.id} onChange={id => replaceTop({ kind: 'dot', cellId: id, block, floor })}
            options={siblings.map(s => ({ value: s.id, label: s.tech === 'LTE' ? '4G LTE' : '5G NR' }))} />
        )}
      </ViewHeader>
      <div className="sv-body">
        <div className="sv-visual">
          <div className="card center">
            <svg viewBox="0 0 200 160" className="dot-svg" role="img" aria-label={`${info.radio}, ${kk.scheme}`}>
              <circle cx={100} cy={70} r={52} fill="#F4F7FB" stroke="#DFE7EF" strokeWidth={2} />
              <circle cx={100} cy={70} r={34} fill="#fff" stroke={TECH_COLOR[cell.tech]} strokeWidth={6} />
              <circle cx={100} cy={70} r={6} fill={active2 ? TECH_COLOR[cell.tech] : '#B7C1CC'} />
              {active2 && [46, 60].map(rr => <circle key={rr} cx={100} cy={70} r={rr} fill="none" stroke={TECH_COLOR[cell.tech]} strokeOpacity={0.25} className="pulse" />)}
              <text x={100} y={146} textAnchor="middle" fontSize={12} fill="#536579">{kk.scheme}</text>
            </svg>
            {info.unverified && <Note tone="warn">{kk.hardwareUnverified}</Note>}
          </div>
          <div className="card">
            <div className="card-title">{kk.architecture}</div>
            <ArchDiagram tech={cell.tech} />
            <p className="muted small">Бір Dot-тың IRU және baseband-ке шартты қосылуы. Нақты Dot, IRU, baseband саны мен кабель трассасы анықталмаған.</p>
          </div>
        </div>
        <aside className="side">
          <div className="row-between">
            <Toggle checked={cell.enabled} onChange={v => set({ enabled: v })} label={`${techLabel(cell.tech)}: ${cell.enabled ? kk.enabled : kk.disabled}`} />
            {cell.manual && <span className="muted small">{kk.manualMoved}</span>}
          </div>
          <div className="stats3">
            <Stat label={kk.eirpRs} value={eirp === null ? kk.disabled : `${fmt(eirp, 2)} дБм`} />
            <Stat label={kk.capacity} value={mbps(cap, 1)} />
            <Stat label={kk.servedUsers} value={load && active2 ? fmt(load.users, 1) : kk.na}
              sub={load && active2 ? (load.users > 0 ? `${kk.load}: ${fmt(load.loadPercent, 1)}%` : kk.noLoad) : undefined}
              tone={load && load.loadPercent !== null && load.loadPercent > 100 ? 'bad' : undefined} />
          </div>
          {load && active2 && load.users > 0 && (
            <div className="kv"><span>{kk.speedEst} (тең бөлу)</span><b>{fmt(load.perUser_Mbps, 2)} Мбит/с</b></div>
          )}
          <NumberField label={`${kk.txPower} (RF)`} unit="Вт" value={cell.power_W} min={0} max={info.maxPower_W} step={0.01} digits={3}
            def={prof.nominalPower_W} onChange={v => set({ power_W: v })}
            hint={`${cell.power_W > 0 ? fmt(wToDbm(cell.power_W), 2) + ' дБм' : '—'} · ${info.maxPowerNote}`} />
          <NumberField label="X" unit="м" value={cell.x} min={r.x} max={r.x + r.w} step={0.5} digits={2} onChange={v => set({ x: v, manual: true })} />
          <NumberField label="Y" unit="м" value={cell.y} min={r.y} max={r.y + r.h} step={0.5} digits={2} onChange={v => set({ y: v, manual: true })} />
          <div className="kv"><span>Z ({kk.height})</span><b>{fmt(cell.z, 2)} м</b></div>
          <Accordion title={`${kk.efficiency} (${kk.advanced.toLowerCase()})`}>
            <NumberField label="η" unit="бит/с/Гц" value={eta} min={0} max={10} step={0.1} digits={2} def={prof.eta} onChange={v => set({ etaOverride: v })} />
          </Accordion>
          <Accordion title={kk.passport}>
            <div className="kv"><span>{kk.radioUnit}</span><b>{info.radio}</b></div>
            <div className="kv"><span>Тракттар</span><b>{info.paths}</b></div>
            <div className="kv"><span>Диапазон</span><b>{info.band}</b></div>
            <p className="small">{info.passport}</p>
            <Formula lhs="C_cell" expr="B·η·k_DL·β" subst={`${fmt(prof.bandwidth_MHz, 0)}·${fmt(eta, 2)}·${fmt(prof.kDL, 2)}·${fmt(scenario.beta, 2)}`} result={mbps(cap, 2)} />
          </Accordion>
          <Accordion title={kk.why}>
            <p>{info.why}</p>
            <p className="muted"><b>{kk.alternative}</b> {info.alternative}</p>
          </Accordion>
          <Badge ok={active2} yes={kk.enabled} no={kk.disabled} />
        </aside>
      </div>
    </div>
  );
}

function ArchDiagram({ tech }: { tech: 'LTE' | 'NR' }) {
  const items = ['UE', 'Radio Dot', 'IRU', tech === 'LTE' ? 'eNB baseband' : 'gNB DU/CU', 'Көлік желісі', tech === 'LTE' ? 'EPC' : '5GC', 'Интернет'];
  return (
    <svg viewBox={`0 0 ${items.length * 92} 56`} className="arch-svg" role="img" aria-label={items.join(' ⇄ ')}>
      {items.map((t, i) => (
        <g key={t}>
          <rect x={i * 92 + 2} y={10} width={76} height={34} rx={8} fill={i === 1 ? '#DCEBFA' : '#fff'} stroke={i === 1 ? '#155BB8' : '#DFE7EF'} strokeWidth={1.5} />
          <text x={i * 92 + 40} y={31} textAnchor="middle" fontSize={10.5} fill="#10243A">{t}</text>
          {i < items.length - 1 && <text x={i * 92 + 85} y={31} textAnchor="middle" fontSize={12} fill="#536579">⇄</text>}
        </g>
      ))}
    </svg>
  );
}
