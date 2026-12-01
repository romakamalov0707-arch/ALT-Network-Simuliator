// Корпус: қабаттар, ішкі радиомодульдердің орны және қамту.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from './store';
import { clientToSvg, useElementSize, useViewBox, type VB } from './useViewBox';
import { renderHeat } from './heat';
import { TECH_COLOR } from './colors';
import { Accordion, Note, Segmented, Stat } from './common';
import { LayerLegend } from './Legend';
import { floorName, fmt, kk, pct, techLabel } from '../data/kk';
import { findPointIndex, floorList, floorRect } from '../model/geometry';
import { autoPlaceFloor, setFloorCount } from '../model/scenarios';
import type { Building, Cell, Tech } from '../model/types';
import { ViewHeader } from './ViewHeader';

export function floorPlanVB(b: Building, floor: number, H: number): VB {
  const r = floorRect(b, floor);
  const pad = Math.max(r.w, r.h) * 0.08 + 2;
  return { x: r.x - pad, y: H - r.y - r.h - pad, w: r.w + 2 * pad, h: r.h + 2 * pad };
}

/** Шартты қабырғалар: дәліз және көлденең қабырғалар (есептеудегімен бірдей). */
export function FloorWalls({ b, floor, H, corridor, fractions, u }: { b: Building; floor: number; H: number; corridor: number; fractions: number[]; u: number }) {
  const r = floorRect(b, floor);
  const half = corridor / 2;
  const lines: [number, number, number, number][] = [];
  if (r.w >= r.h) {
    const mid = r.y + r.h / 2;
    for (const Y of [mid - half, mid + half]) lines.push([r.x, Y, r.x + r.w, Y]);
    for (const f of fractions) for (const [l, rr] of [[r.y, mid - half], [mid + half, r.y + r.h]]) lines.push([r.x + r.w * f, l, r.x + r.w * f, rr]);
  } else {
    const mid = r.x + r.w / 2;
    for (const X of [mid - half, mid + half]) lines.push([X, r.y, X, r.y + r.h]);
    for (const f of fractions) for (const [l, rr] of [[r.x, mid - half], [mid + half, r.x + r.w]]) lines.push([l, r.y + r.h * f, rr, r.y + r.h * f]);
  }
  return (
    <g pointerEvents="none">
      {lines.map((l, i) => <line key={i} x1={l[0]} y1={H - l[1]} x2={l[2]} y2={H - l[3]} stroke="#3B4A5C" strokeOpacity={0.55} strokeWidth={2 * u} />)}
      <rect x={r.x} y={H - r.y - r.h} width={r.w} height={r.h} fill="none" stroke={b.color} strokeWidth={5 * u} />
    </g>
  );
}

interface DotGroup { key: string; x: number; y: number; cells: Cell[] }
export function groupDots(cells: Cell[]): DotGroup[] {
  const m = new Map<string, DotGroup>();
  for (const c of cells) {
    const k = `${c.x.toFixed(3)},${c.y.toFixed(3)}`;
    const g = m.get(k) ?? { key: k, x: c.x, y: c.y, cells: [] };
    g.cells.push(c); m.set(k, g);
  }
  return [...m.values()];
}

export function BuildingView({ block, floor, active }: { block: number; floor: number; active: boolean }) {
  const { scenario, results, grid, ui, setUi, update, replaceTop, pushFocus } = useApp();
  const H = scenario.campus.height_m;
  const b = scenario.campus.buildings.find(x => x.id === block)!;
  const floors = floorList(b);
  const home = useMemo(() => floorPlanVB(b, floor, H), [b, floor, H]);
  const { vb, setVb, animateTo } = useViewBox(home);
  const { ref: boxRef, size } = useElementSize<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const wasActive = useRef(active);
  const th = scenario.thresholds.rsrp_dBm;

  useEffect(() => {
    setVb(home);
    document.querySelector<HTMLElement>('.layer.active .floor-btn.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [block, floor]); // eslint-disable-line
  // Радиомодуль бетінен қайтқанда — кері анимация
  useEffect(() => {
    if (active && !wasActive.current) animateTo(home);
    wasActive.current = active;
  }, [active]); // eslint-disable-line

  const ppu = Math.min(size.w / vb.w, size.h / vb.h) || 1;
  const u = 1 / ppu;
  const r = floorRect(b, floor);
  const heat = useMemo(() => (grid && results ? renderHeat(grid, results, ui.tech, ui.layer, th, block, floor, r, 8) : ''),
    [grid, results, ui.tech, ui.layer, th, block, floor, r.x, r.y, r.w, r.h]); // eslint-disable-line

  const floorCells = scenario.cells.filter(c => !c.siteId && c.zoneId === block && c.floor === floor);
  const groups = groupDots(drag ? floorCells.map(c => (c.id === drag.id ? { ...c, x: drag.x, y: drag.y } : c)) : floorCells);
  const fm = results?.coverage.floors.find(f => f.zoneId === block && f.floor === floor);
  const zm = results?.coverage.zones.find(z => z.zoneId === block);
  const target = scenario.thresholds.indoorCoverage * 100;

  const openDot = (c: Cell) => {
    const pad = 6;
    animateTo({ x: c.x - pad, y: H - c.y - pad, w: 2 * pad, h: 2 * pad }, () => pushFocus({ kind: 'dot', cellId: c.id, block, floor }));
  };
  const onPlanClick = (e: React.MouseEvent) => {
    if (!ui.pointMode || !svgRef.current || !grid) return;
    const p = clientToSvg(svgRef.current, e.clientX, e.clientY);
    const x = p.x, y = H - p.y;
    if (x < r.x || x > r.x + r.w || y < r.y || y > r.y + r.h) return;
    const i = findPointIndex(grid, block, floor, x, y);
    if (i >= 0) pushFocus({ kind: 'point', tech: ui.tech === 'NR' ? 'NR' : 'LTE', point: { x: grid.x[i], y: grid.y[i], z: grid.z[i], zoneId: block, floor } });
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag || !svgRef.current) return;
    const p = clientToSvg(svgRef.current, e.clientX, e.clientY);
    setDrag({ ...drag, x: Math.min(r.x + r.w, Math.max(r.x, Math.round(p.x * 2) / 2)), y: Math.min(r.y + r.h, Math.max(r.y, Math.round((H - p.y) * 2) / 2)) });
  };
  const onUp = () => {
    if (!drag) return;
    const d = drag; setDrag(null);
    const g = groups.find(gg => gg.cells.some(c => c.id === d.id));
    const ids = new Set(g ? g.cells.map(c => c.id) : [d.id]);
    update(s => ({ ...s, cells: s.cells.map(c => (ids.has(c.id) ? { ...c, x: d.x, y: d.y, manual: true } : c)) }));
  };
  const changeCount = (t: Tech, delta: number) => {
    const n = floorCells.filter(c => c.tech === t).length + delta;
    if (n < 0 || n > 6) return;
    update(s => autoPlaceFloor(setFloorCount(s, block, floor, t, n), block, floor, t));
  };
  const cov = (m?: typeof fm) => (m ? (ui.tech === 'both' ? m.rsrpOnly.any : m.rsrpOnly[ui.tech]) : null);

  return (
    <div className="focus-view" aria-hidden={!active}>
      <ViewHeader title={`${block}-${kk.block.toLowerCase()}`} subtitle={`${b.floors} ${kk.floor.toLowerCase()}${b.basement ? ' + ' + kk.basement.toLowerCase() : ''} · ${floorName(floor)}`}>
        <Segmented label={kk.technology} small value={ui.tech} onChange={v => setUi({ tech: v })} options={[{ value: 'LTE', label: '4G' }, { value: 'NR', label: '5G' }, { value: 'both', label: kk.both }]} />
        <Segmented label="Карта қабаты" small value={ui.layer} onChange={v => setUi({ layer: v })} options={[{ value: 'rsrp', label: 'Сигнал қуаты' }, { value: 'pass', label: kk.coverage }, { value: 'off', label: kk.layerOff }]} />
      </ViewHeader>
      <div className="bv-body">
        <nav className="floor-sel" aria-label={kk.floor}>
          {[...floors].reverse().map(k => {
            const v = cov(results?.coverage.floors.find(f => f.zoneId === block && f.floor === k));
            return (
              <button key={k} className={`floor-btn ${k === floor ? 'on' : ''} ${k === 0 ? 'bsm' : ''}`} aria-current={k === floor}
                onClick={() => replaceTop({ kind: 'building', block, floor: k })}>
                <span className="fb-n">{k === 0 ? kk.basement : k}</span>
                <span className="fb-v">{pct(v, 0)}</span>
              </button>
            );
          })}
        </nav>
        <div className={`plan-box ${ui.pointMode ? 'mode-point' : ''}`} ref={boxRef}>
          <svg ref={svgRef} className="plan-svg" viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet"
            onClick={onPlanClick} onPointerMove={onMove} onPointerUp={onUp} role="img" aria-label={`${kk.schematicPlan}: ${block}-блок, ${floorName(floor)}`}>
            <rect x={r.x} y={H - r.y - r.h} width={r.w} height={r.h} fill="var(--surface-2)" />
            {heat && <image href={heat} x={r.x} y={H - r.y - r.h} width={r.w} height={r.h} preserveAspectRatio="none" opacity={0.75} style={{ imageRendering: 'pixelated' }} />}
            <FloorWalls b={b} floor={floor} H={H} corridor={scenario.campus.corridorWidth_m} fractions={scenario.campus.partitionFractions} u={u} />
            {groups.map(g => {
              const rr = Math.max(13 * u, 0.6);
              const techs = g.cells.map(c => c.tech);
              const both = techs.includes('LTE') && techs.includes('NR');
              const primary = g.cells.find(c => ui.tech !== 'both' && c.tech === ui.tech) ?? g.cells[0];
              const off = g.cells.every(c => !c.enabled || c.power_W <= 0);
              const cx = g.x, cy = H - g.y;
              return (
                <g key={g.key} className={`dot ${off ? 'off' : ''}`} role="button" tabIndex={0} aria-label={g.cells.map(c => c.id).join(', ')}
                  onPointerDown={e => { e.stopPropagation(); if (ui.editMode) { (e.target as Element).setPointerCapture?.(e.pointerId); setDrag({ id: primary.id, x: g.x, y: g.y }); } }}
                  onClick={e => { e.stopPropagation(); if (!ui.editMode) openDot(primary); }}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDot(primary); } }}>
                  <circle cx={cx} cy={cy} r={Math.max(22 * u, rr)} fill="transparent" />
                  {both ? (
                    <>
                      <path d={`M${cx},${cy - rr} A${rr},${rr} 0 0 0 ${cx},${cy + rr} Z`} fill={TECH_COLOR.LTE} />
                      <path d={`M${cx},${cy - rr} A${rr},${rr} 0 0 1 ${cx},${cy + rr} Z`} fill={TECH_COLOR.NR} />
                    </>
                  ) : <circle cx={cx} cy={cy} r={rr} fill={TECH_COLOR[techs[0]]} />}
                  <circle cx={cx} cy={cy} r={rr} fill="none" stroke="#fff" strokeWidth={2.5 * u} />
                  <circle cx={cx} cy={cy} r={rr * 0.32} fill="#fff" />
                </g>
              );
            })}
          </svg>
          <div className="plan-tag">{kk.schematicPlan} — ALT-тың нақты сызбасы емес</div>
          {ui.pointMode && <div className="mode-hint">{kk.pointHint}</div>}
          <div className="plan-tools">
            <button className={`chip ${ui.pointMode ? 'on' : ''}`} aria-pressed={ui.pointMode} onClick={() => setUi({ pointMode: !ui.pointMode, editMode: false })}>{kk.inspectPoint}</button>
            <button className={`chip ${ui.editMode ? 'on' : ''}`} aria-pressed={ui.editMode} onClick={() => setUi({ editMode: !ui.editMode, pointMode: false })}>{kk.editPosition}</button>
          </div>
          <div className="plan-legend"><LayerLegend compact /></div>
        </div>
        <aside className="side">
          <h3>{floorName(floor)}</h3>
          <div className="stats3">
            <Stat label="4G" value={pct(fm?.rsrpOnly.LTE)} tone={tone(fm?.rsrpOnly.LTE, target)} />
            <Stat label="5G" value={pct(fm?.rsrpOnly.NR)} tone={tone(fm?.rsrpOnly.NR, target)} />
            <Stat label={kk.both} value={pct(fm?.rsrpOnly.any)} tone={tone(fm?.rsrpOnly.any, target)} />
          </div>
          <p className="muted small">Қамту: RSRP ≥ {fmt(th, 0)} дБм болатын қабат ауданының үлесі ({fmt(fm?.area_m2, 0)} м²). Бүкіл блок бойынша: {pct(cov(zm))}.</p>
          <h4>Ішкі радиомодульдер</h4>
          {(['LTE', 'NR'] as Tech[]).map(t => {
            const list = floorCells.filter(x => x.tech === t);
            return (
              <div key={t} className="tech-card" style={{ borderLeftColor: TECH_COLOR[t] }}>
                <div className="tc-head">
                  <b>{techLabel(t)}</b>
                  <span className="counter">
                    <button className="icon-btn sm" onClick={() => changeCount(t, -1)} aria-label={`${kk.removeCell} ${t}`} disabled={list.length === 0}>−</button>
                    <span aria-live="polite">{list.length}</span>
                    <button className="icon-btn sm" onClick={() => changeCount(t, +1)} aria-label={`${kk.addCell} ${t}`} disabled={list.length >= 6}>+</button>
                  </span>
                </div>
                <div className="eq-cells">
                  {list.map(c => (
                    <button key={c.id} className="link-btn" onClick={() => openDot(c)}>{c.id}{c.enabled ? '' : ` (${kk.disabled.toLowerCase()})`}</button>
                  ))}
                  {list.length === 0 && <span className="muted small">жоқ</span>}
                </div>
              </div>
            );
          })}
          <p className="muted small">Радиомодульді басу — оның беті ашылады. «{kk.editPosition}» режимінде оны жоспарда сүйреп жылжытуға болады.</p>
          {floor === 0 && <Note tone="warn">{kk.soilWarning}</Note>}
          <Accordion title="Барлық қабаттар бойынша қамту">
            <table className="tbl">
              <thead><tr><th>{kk.floor}</th><th>4G</th><th>5G</th><th>{kk.both}</th><th>Модульдер</th></tr></thead>
              <tbody>
                {[...floors].reverse().map(k => {
                  const m = results?.coverage.floors.find(f => f.zoneId === block && f.floor === k);
                  const cl = scenario.cells.filter(c => !c.siteId && c.zoneId === block && c.floor === k && c.enabled);
                  return (
                    <tr key={k} className={`clickable ${k === floor ? 'cur' : ''}`} onClick={() => replaceTop({ kind: 'building', block, floor: k })}>
                      <td>{k === 0 ? kk.basement : k}</td><td>{pct(m?.rsrpOnly.LTE)}</td><td>{pct(m?.rsrpOnly.NR)}</td><td>{pct(m?.rsrpOnly.any)}</td>
                      <td>{cl.filter(c => c.tech === 'LTE').length}/{cl.filter(c => c.tech === 'NR').length}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Accordion>
        </aside>
      </div>
    </div>
  );
}

export function tone(v: number | null | undefined, target: number): 'ok' | 'bad' | 'none' {
  if (v === null || v === undefined) return 'none';
  return v >= target - 1e-9 ? 'ok' : 'bad';
}
