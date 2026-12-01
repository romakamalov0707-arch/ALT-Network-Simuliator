// Корпус фокусы: шартты қабат жоспары, этаж таңдау, Dot түйіндері (ТЗ 11.3).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from './store';
import { clientToSvg, useElementSize, useViewBox, type VB } from './useViewBox';
import { renderHeat } from './heat';
import { TECH_COLOR } from './colors';
import { Accordion, Badge, Note, Segmented, Stat } from './common';
import { LayerLegend } from './Legend';
import { floorName, fmt, kk, mbps, pct, techLabel } from '../data/kk';
import { findPointIndex, floorList, floorRect } from '../model/geometry';
import { autoPlaceFloor, setFloorCount } from '../model/scenarios';
import type { Building, Cell, Tech } from '../model/types';
import { ViewHeader } from './ViewHeader';

export function floorPlanVB(b: Building, floor: number, H: number): VB {
  const r = floorRect(b, floor);
  const pad = Math.max(r.w, r.h) * 0.08 + 2;
  return { x: r.x - pad, y: H - r.y - r.h - pad, w: r.w + 2 * pad, h: r.h + 2 * pad };
}

/** Қабырғалар сызбасы (ТЗ 1.3 бойынша, obstacles.ts-пен бірдей). */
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
  const [askAuto, setAskAuto] = useState<Tech | null>(null);
  const wasActive = useRef(active);

  useEffect(() => {
    setVb(home);
    document.querySelector<HTMLElement>('.layer.active .floor-btn.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [block, floor]); // eslint-disable-line
  // Dot фокусынан қайтқанда — кері анимация
  useEffect(() => {
    if (active && !wasActive.current) animateTo(home);
    wasActive.current = active;
  }, [active]); // eslint-disable-line

  const ppu = Math.min(size.w / vb.w, size.h / vb.h) || 1;
  const u = 1 / ppu;
  const r = floorRect(b, floor);
  const heat = useMemo(() => (grid && results ? renderHeat(grid, results, ui.tech, ui.layer, block, floor, r, 8) : ''),
    [grid, results, ui.tech, ui.layer, block, floor, r.x, r.y, r.w, r.h]); // eslint-disable-line

  const floorCells = scenario.cells.filter(c => !c.siteId && c.zoneId === block && c.floor === floor);
  const groups = groupDots(drag ? floorCells.map(c => (c.id === drag.id ? { ...c, x: drag.x, y: drag.y } : c)) : floorCells);
  const fm = results?.coverage.floors.find(f => f.zoneId === block && f.floor === floor);
  const cap = (t: Tech) => results?.capacity.floors.find(f => f.zoneId === block && f.floor === floor && f.tech === t);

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
    update(s => ({ ...s, cells: s.cells.map(c => ids.has(c.id) ? { ...c, x: d.x, y: d.y, manual: true } : c) }));
  };

  const changeCount = (t: Tech, delta: number) => {
    const n = floorCells.filter(c => c.tech === t).length + delta;
    if (n < 0 || n > 8) return;
    update(s => setFloorCount(s, block, floor, t, n));
    setAskAuto(t);
  };

  return (
    <div className="focus-view" aria-hidden={!active}>
      <ViewHeader title={`${block}-${kk.block.toLowerCase()}`} subtitle={`${b.floors} ${kk.floor.toLowerCase()}${b.basement ? ' + ' + kk.basement.toLowerCase() : ''} · ${floorName(floor)}`}>
        <Segmented label={kk.technology} small value={ui.tech} onChange={v => setUi({ tech: v })} options={[{ value: 'LTE', label: '4G' }, { value: 'NR', label: '5G' }, { value: 'both', label: kk.both }]} />
        <Segmented label={kk.coverage} small value={ui.layer} onChange={v => setUi({ layer: v })} options={[{ value: 'rsrp', label: 'RSRP' }, { value: 'sinr', label: 'SINR' }, { value: 'pass', label: kk.coverage }]} />
      </ViewHeader>
      <div className="bv-body">
        <nav className="floor-sel" aria-label={kk.floor}>
          {[...floors].reverse().map(k => {
            const m = results?.coverage.floors.find(f => f.zoneId === block && f.floor === k);
            const v = m ? (ui.tech === 'both' ? m.dl.any : m.dl[ui.tech]) : null;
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
            onClick={onPlanClick} onPointerMove={onMove} onPointerUp={onUp} role="img" aria-label={`${kk.schematicPlan}: ${block}-${kk.block.toLowerCase()}, ${floorName(floor)}`}>
            <rect x={r.x} y={H - r.y - r.h} width={r.w} height={r.h} fill="var(--surface-2)" />
            {heat && <image href={heat} x={r.x} y={H - r.y - r.h} width={r.w} height={r.h} preserveAspectRatio="none" opacity={0.85} style={{ imageRendering: 'pixelated' }} />}
            <FloorWalls b={b} floor={floor} H={H} corridor={scenario.campus.corridorWidth_m} fractions={scenario.campus.partitionFractions} u={u} />
            {groups.map(g => {
              const rr = Math.max(13 * u, 0.6);
              const techs = g.cells.map(c => c.tech);
              const both = techs.includes('LTE') && techs.includes('NR');
              const primary = g.cells.find(c => ui.tech !== 'both' && c.tech === ui.tech) ?? g.cells[0];
              const off = g.cells.every(c => !c.enabled || c.power_W <= 0);
              const cx = g.x, cy = H - g.y;
              return (
                <g key={g.key} className={`dot ${off ? 'off' : ''}`} role="button" tabIndex={0}
                  aria-label={`${g.cells.map(c => c.id).join(', ')}`}
                  onPointerDown={e => { e.stopPropagation(); if (ui.editMode) { (e.target as Element).setPointerCapture?.(e.pointerId); setDrag({ id: primary.id, x: g.x, y: g.y }); } }}
                  onClick={e => { e.stopPropagation(); if (!ui.editMode) openDot(primary); }}
                  onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDot(primary); } }}>
                  <circle cx={cx} cy={cy} r={Math.max(22 * u, rr)} fill="transparent" />
                  {both ? (
                    <>
                      <path d={`M${cx},${cy - rr} A${rr},${rr} 0 0 0 ${cx},${cy + rr} Z`} fill={TECH_COLOR.LTE} opacity={ui.tech === 'NR' ? 0.35 : 1} />
                      <path d={`M${cx},${cy - rr} A${rr},${rr} 0 0 1 ${cx},${cy + rr} Z`} fill={TECH_COLOR.NR} opacity={ui.tech === 'LTE' ? 0.35 : 1} />
                    </>
                  ) : (
                    <circle cx={cx} cy={cy} r={rr} fill={TECH_COLOR[techs[0]]} opacity={ui.tech !== 'both' && ui.tech !== techs[0] ? 0.35 : 1} />
                  )}
                  <circle cx={cx} cy={cy} r={rr} fill="none" stroke="#fff" strokeWidth={2.5 * u} />
                  <circle cx={cx} cy={cy} r={rr * 0.32} fill="#fff" />
                  {g.cells.some(c => c.manual) && <circle cx={cx + rr} cy={cy - rr} r={3.5 * u} fill="#E19A57" />}
                </g>
              );
            })}
          </svg>
          <div className="plan-tag">{kk.schematicPlan}</div>
          {ui.pointMode && <div className="mode-hint">{kk.pointHint}</div>}
          <div className="plan-tools">
            <button className={`chip ${ui.pointMode ? 'on' : ''}`} aria-pressed={ui.pointMode} onClick={() => setUi({ pointMode: !ui.pointMode, editMode: false })}>{kk.inspectPoint}</button>
            <button className={`chip ${ui.editMode ? 'on' : ''}`} aria-pressed={ui.editMode} onClick={() => setUi({ editMode: !ui.editMode, pointMode: false })}>{kk.editPosition}</button>
          </div>
          <div className="plan-legend"><LayerLegend compact /></div>
        </div>
        <aside className="side">
          <h3>{floorName(floor)}</h3>
          <FloorDiagnosis block={block} floor={floor} onAdd={t => { changeCount(t, +1); update(s => autoPlaceFloor(s, block, floor, t)); setAskAuto(null); }} />
          <div className="stats3">
            <Stat label="4G LTE" value={pct(fm?.dl.LTE)} tone={tone(fm?.dl.LTE, scenario.thresholds.indoorCoverage)} />
            <Stat label="5G NR" value={pct(fm?.dl.NR)} tone={tone(fm?.dl.NR, scenario.thresholds.indoorCoverage)} />
            <Stat label={kk.both} value={pct(fm?.dl.any)} tone={tone(fm?.dl.any, scenario.thresholds.indoorCoverage)} />
          </div>
          <div className="muted small">{kk.coverage}: RSRP ≥ {scenario.thresholds.rsrp_dBm} дБм және SINR ≥ {scenario.thresholds.sinr_dB} дБ · {fmt(fm?.area_m2, 0)} м²</div>
          {(['LTE', 'NR'] as Tech[]).map(t => {
            const c = cap(t);
            const n = floorCells.filter(x => x.tech === t).length;
            return (
              <div key={t} className="tech-card" style={{ borderLeftColor: TECH_COLOR[t] }}>
                <div className="tc-head">
                  <b>{techLabel(t)}</b>
                  <span className="counter">
                    <button className="icon-btn sm" onClick={() => changeCount(t, -1)} aria-label={`${kk.removeCell} ${t}`} disabled={n === 0}>−</button>
                    <span aria-live="polite">{n} {kk.cell.toLowerCase()}</span>
                    <button className="icon-btn sm" onClick={() => changeCount(t, +1)} aria-label={`${kk.addCell} ${t}`} disabled={n >= 8}>+</button>
                  </span>
                </div>
                <div className="kv"><span>{kk.required}</span><b>{mbps(c?.demand_Mbps, 2)}</b></div>
                <div className="kv"><span>{kk.available}</span><b>{mbps(c?.available_Mbps, 2)}</b></div>
                <div className="kv"><span>{kk.activeUsers}</span><b>{fmt(c?.activeUsers, 1)}</b></div>
                <div className="kv"><span>{kk.load}</span><b>{c?.loadPercent == null ? (c && c.demand_Mbps > 0 ? kk.deficit : kk.noLoad) : `${fmt(c.loadPercent, 1)}%`}</b></div>
                <Badge ok={c ? !c.deficit : null} yes={kk.sufficient} no={kk.deficit} />
              </div>
            );
          })}
          {askAuto && (
            <Note>
              {kk.autoPlaceHint}
              <div className="row-btns">
                <button className="btn sm primary" onClick={() => { update(s => autoPlaceFloor(s, block, floor, askAuto)); setAskAuto(null); }}>{kk.autoPlace}</button>
                <button className="btn sm" onClick={() => setAskAuto(null)}>{kk.cancel}</button>
              </div>
            </Note>
          )}
          {floor === 0 && <Note tone="warn">{kk.soilWarning}</Note>}
          <Accordion title={kk.floorTable}>
            <table className="tbl">
              <thead><tr><th>{kk.floor}</th><th>LTE</th><th>NR</th><th>{kk.both}</th><th>{kk.cells}</th><th>{kk.capacity}</th></tr></thead>
              <tbody>
                {[...floors].reverse().map(k => {
                  const m = results?.coverage.floors.find(f => f.zoneId === block && f.floor === k);
                  const cl = scenario.cells.filter(c => !c.siteId && c.zoneId === block && c.floor === k && c.enabled && c.power_W > 0);
                  const def = results?.capacity.floors.filter(f => f.zoneId === block && f.floor === k && f.deficit).map(f => f.tech) ?? [];
                  return (
                    <tr key={k} className={k === floor ? 'cur' : ''} onClick={() => replaceTop({ kind: 'building', block, floor: k })}>
                      <td>{k === 0 ? kk.basement : k}</td><td>{pct(m?.dl.LTE)}</td><td>{pct(m?.dl.NR)}</td><td>{pct(m?.dl.any)}</td>
                      <td>{cl.filter(c => c.tech === 'LTE').length}/{cl.filter(c => c.tech === 'NR').length}</td>
                      <td>{def.length ? <span className="txt-bad">{kk.deficit}: {def.join(', ')}</span> : <span className="txt-ok">{kk.sufficient}</span>}</td>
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
  return v >= target * 100 - 1e-9 ? 'ok' : 'bad';
}

/** Қабаттың ағымдағы мәселесі және ықтимал шешімі (нақты есептеу нәтижелерінен). */
function FloorDiagnosis({ block, floor, onAdd }: { block: number; floor: number; onAdd: (t: Tech) => void }) {
  const { results, scenario } = useApp();
  if (!results) return null;
  const fm = results.coverage.floors.find(f => f.zoneId === block && f.floor === floor);
  const target = scenario.thresholds.indoorCoverage * 100;
  const items: { tone: 'bad' | 'warn'; text: string; fix?: string; tech?: Tech }[] = [];
  if (fm && (fm.dl.any ?? 0) < target) {
    items.push({ tone: 'bad', text: `Қамту ${pct(fm.dl.any)} < ${fmt(target, 0)}% (LTE ${pct(fm.dl.LTE)}, NR ${pct(fm.dl.NR)}).`, fix: 'Шешім: Dot-тарды әлсіз аймаққа жылжыту, ұяшық қосу немесе сыртқы станциялардың кедергісін азайту (қуат/еңкею).' });
  }
  for (const t of ['LTE', 'NR'] as Tech[]) {
    const f = results.capacity.balanced?.floors.find(x => x.zoneId === block && x.floor === floor && x.tech === t);
    if (!f) continue;
    if (f.unserved_Mbps > Math.max(0.5, 0.01 * f.demand_Mbps)) {
      items.push({ tone: 'bad', tech: t, text: `${t}: ${fmt(f.unserved_Mbps, 1)} / ${fmt(f.demand_Mbps, 1)} Мбит/с өтелмеді — ұяшықтардың сыйымдылығы жетпейді.`, fix: `Шешім: тағы бір ${t} ұяшығын қосу немесе пайдаланушыларды «ұрлайтын» сыртқы ұяшықтың қуатын азайту.` });
    } else if (f.planShortfall_Mbps > 0.5) {
      items.push({ tone: 'warn', text: `${t}: сұраныс өтеледі, бірақ (1+r) қоры үшін ${fmt(f.planShortfall_Mbps, 1)} Мбит/с жетпейді.` });
    }
  }
  if (items.length === 0) return <div className="diag ok">✓ Бұл қабатта қамту мен сыйымдылық талапқа сай.</div>;
  return (
    <div className="diag">
      {items.map((it, i) => (
        <div key={i} className={`diag-item ${it.tone}`}>
          <b>{it.tone === 'bad' ? 'Мәселе' : 'Ескерту'}:</b> {it.text}
          {it.fix && <div className="muted small">{it.fix}</div>}
          {it.tech && <button className="btn sm" onClick={() => onAdd(it.tech!)}>+ {it.tech} ұяшығын қосу және орналастыру</button>}
        </div>
      ))}
    </div>
  );
}
