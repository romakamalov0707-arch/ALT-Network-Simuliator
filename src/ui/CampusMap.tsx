// Негізгі 2D карта: SVG нысандар + Canvas жылу қабаты (ТЗ 11.2).
import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useApp } from './store';
import { clientToSvg, useElementSize, useViewBox, type VB } from './useViewBox';
import { renderHeat } from './heat';
import { TECH_COLOR, ACCENT } from './colors';
import { fmt, kk, pct, zoneName } from '../data/kk';
import { findPointIndex, insideFootprint } from '../model/geometry';
import type { Site } from '../model/types';

export interface MapHandle {
  zoomTo: (vb: VB, done?: () => void) => void;
  getView: () => VB;
  setView: (vb: VB) => void;
  animateTo: (vb: VB, done?: () => void) => void;
  fit: () => void;
}

interface Props {
  dimmed: boolean;        // фокусқа өту кезінде басқа нысандар көмескіленеді
  focusKey: string | null; // қай нысан үлкейтілуде
  onOpenBuilding: (block: number) => void;
  onOpenStation: (siteId: string) => void;
  onPickPoint: (p: { x: number; y: number; z: number; zoneId: number; floor: number }) => void;
}

export function siteWedgePath(s: Site, H: number, r: number, half = 32.5): string {
  const a0 = (s.azimuth_deg - half) * Math.PI / 180, a1 = (s.azimuth_deg + half) * Math.PI / 180;
  const cx = s.x, cy = H - s.y;
  const p = (a: number) => `${cx + r * Math.sin(a)},${cy - r * Math.cos(a)}`;
  return `M${cx},${cy} L${p(a0)} A${r},${r} 0 0 1 ${p(a1)} Z`;
}

export const CampusMap = forwardRef<MapHandle, Props>(function CampusMap({ dimmed, focusKey, onOpenBuilding, onOpenStation, onPickPoint }, ref) {
  const { scenario, results, grid, ui, update } = useApp();
  const W = scenario.campus.width_m, H = scenario.campus.height_m;
  const full: VB = useMemo(() => ({ x: -5, y: -5, w: W + 15, h: H + 15 }), [W, H]);
  const { vb, setVb, animateTo, current } = useViewBox(full);
  const { ref: boxRef, size } = useElementSize<HTMLDivElement>();
  const svgRef = useRef<SVGSVGElement>(null);
  const [tip, setTip] = useState<{ x: number; y: number; lines: string[] } | null>(null);
  const [drag, setDrag] = useState<{ siteId: string; x: number; y: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const panStart = useRef<{ cx: number; cy: number; vb: VB; moved: boolean; pinch?: { d: number; vb: VB; mid: { x: number; y: number } } } | null>(null);

  useImperativeHandle(ref, () => ({
    zoomTo: (to, done) => animateTo(to, done),
    getView: () => current.current,
    setView: v => setVb(v),
    animateTo: (to, done) => animateTo(to, done),
    fit: () => animateTo(full),
  }), [animateTo, current, setVb, full]);

  // Масштаб: бір пиксельдегі метр
  const ppu = Math.min(size.w / vb.w, size.h / vb.h) || 1;
  const u = 1 / ppu;

  const heat = useMemo(() => {
    if (!grid || !results) return '';
    return renderHeat(grid, results, ui.tech, ui.layer, scenario.thresholds.rsrp_dBm, 0, 0, { x: 0, y: 0, w: W, h: H }, 6);
  }, [grid, results, ui.tech, ui.layer, W, H, scenario.thresholds.rsrp_dBm]);

  const zoomAt = (factor: number, cx?: number, cy?: number) => {
    const v = current.current;
    const nw = Math.min(420, Math.max(12, v.w * factor));
    const k = nw / v.w;
    const px = cx ?? v.x + v.w / 2, py = cy ?? v.y + v.h / 2;
    setVb({ x: px - (px - v.x) * k, y: py - (py - v.y) * k, w: nw, h: v.h * k });
  };

  const onWheel = (e: React.WheelEvent) => {
    if (!svgRef.current) return;
    const p = clientToSvg(svgRef.current, e.clientX, e.clientY);
    zoomAt(e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y);
  };
  // Беттің айналуын болдырмау
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const h = (e: WheelEvent) => e.preventDefault();
    el.addEventListener('wheel', h, { passive: false });
    return () => el.removeEventListener('wheel', h);
  }, []);

  const onBgDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      panStart.current = { cx: 0, cy: 0, vb: current.current, moved: true, pinch: { d: Math.hypot(a.x - b.x, a.y - b.y), vb: current.current, mid: clientToSvg(svgRef.current!, (a.x + b.x) / 2, (a.y + b.y) / 2) } };
    } else {
      panStart.current = { cx: e.clientX, cy: e.clientY, vb: current.current, moved: false };
    }
  };
  const onBgMove = (e: React.PointerEvent) => {
    if (drag && svgRef.current) {
      const p = clientToSvg(svgRef.current, e.clientX, e.clientY);
      const x = Math.min(W, Math.max(0, Math.round(p.x * 2) / 2)), y = Math.min(H, Math.max(0, Math.round((H - p.y) * 2) / 2));
      setDrag({ ...drag, x, y });
      setTip({ x: e.clientX - (boxRef.current?.getBoundingClientRect().left ?? 0) + 14, y: e.clientY - (boxRef.current?.getBoundingClientRect().top ?? 0) + 14, lines: [drag.siteId, `X ${fmt(x, 1)} м · Y ${fmt(y, 1)} м`] });
      return;
    }
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const st = panStart.current;
    if (!st) return;
    if (st.pinch && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const k = st.pinch.d / Math.max(1, d);
      const v = st.pinch.vb, m = st.pinch.mid;
      const nw = Math.min(420, Math.max(12, v.w * k)), kk2 = nw / v.w;
      setVb({ x: m.x - (m.x - v.x) * kk2, y: m.y - (m.y - v.y) * kk2, w: nw, h: v.h * kk2 });
      return;
    }
    const dx = e.clientX - st.cx, dy = e.clientY - st.cy;
    if (Math.abs(dx) + Math.abs(dy) > 4) st.moved = true;
    if (st.moved) setVb({ ...st.vb, x: st.vb.x - dx * u, y: st.vb.y - dy * u });
  };
  const onBgUp = (e: React.PointerEvent) => {
    if (drag) {
      const d = drag;
      setDrag(null); setTip(null);
      update(s => ({ ...s, sites: s.sites.map(x => x.id === d.siteId ? { ...x, x: d.x, y: d.y } : x) }));
      return;
    }
    const st = panStart.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) panStart.current = null;
    if (st && !st.moved && !st.pinch && ui.pointMode && svgRef.current && grid) {
      const p = clientToSvg(svgRef.current, e.clientX, e.clientY);
      const x = p.x, y = H - p.y;
      if (x < 0 || y < 0 || x > W || y > H) return;
      const b = scenario.campus.buildings.find(bb => insideFootprint(bb, x, y));
      if (b) { onOpenBuilding(b.id); return; }
      const i = findPointIndex(grid, 0, 0, x, y);
      if (i >= 0) onPickPoint({ x: grid.x[i], y: grid.y[i], z: grid.z[i], zoneId: 0, floor: 0 });
    }
  };

  const showTip = (e: React.PointerEvent | React.MouseEvent, lines: string[]) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r) return;
    setTip({ x: Math.min(e.clientX - r.left + 14, r.width - 220), y: e.clientY - r.top + 14, lines });
  };

  const covKey: 'LTE' | 'NR' | 'any' = ui.tech === 'both' ? 'any' : ui.tech;
  const scaleBar = useMemo(() => {
    const target = 90 * u;
    const nice = [2, 5, 10, 20, 25, 50, 100, 200].find(n => n >= target * 0.6) ?? 200;
    return { m: nice, px: nice * ppu };
  }, [u, ppu]);

  const onKey = (e: React.KeyboardEvent, fn: () => void) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };
  const dim = (key: string) => (dimmed && focusKey !== key ? 'obj dim' : 'obj');

  return (
    <div className={`map-box${ui.pointMode ? ' mode-point' : ''}${ui.editMode ? ' mode-edit' : ''}`} ref={boxRef}>
      <svg ref={svgRef} className="map-svg" viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet"
        onWheel={onWheel} onPointerDown={onBgDown} onPointerMove={onBgMove} onPointerUp={onBgUp} onPointerCancel={onBgUp}
        onPointerLeave={() => !drag && setTip(null)} role="application" aria-label={kk.map}>
        <rect x={-200} y={-200} width={W + 400} height={H + 400} fill="var(--bg)" />
        {/* Көшелер */}
        <g className={dimmed ? 'obj dim' : 'obj'}>
          <rect x={-10} y={H + 2} width={W + 20} height={7} fill="#EDF1F6" />
          <text x={W / 2} y={H + 6.8} className="street-label" fontSize={2.6}>{kk.shevchenko}</text>
          <rect x={W + 2} y={-8} width={7} height={H + 17} fill="#EDF1F6" />
          <text x={W + 6.6} y={H / 2} className="street-label" fontSize={2.6} transform={`rotate(-90 ${W + 6.6} ${H / 2})`}>{kk.masanchi}</text>
        </g>
        <rect x={0} y={0} width={W} height={H} fill="var(--surface-2)" stroke="var(--border-strong)" strokeWidth={0.4} />
        {heat && <image href={heat} x={0} y={0} width={W} height={H} preserveAspectRatio="none" className={`heat ${dimmed ? 'dim-heat' : ''}`} style={{ imageRendering: 'pixelated' }} />}
        {/* Блоктар */}
        {scenario.campus.buildings.map(b => {
          const zm = results?.coverage.zones.find(z => z.zoneId === b.id);
          const cv = zm ? zm.rsrpOnly[covKey] : null;
          const label = `${zoneName(b.id)}: ${b.floors} ${kk.floor.toLowerCase()}${b.basement ? ' + ' + kk.basement.toLowerCase() : ''}`;
          const fs = Math.min(b.w, b.h) * 0.32;
          return (
            <g key={b.id} className={`${dim('b' + b.id)} bld`} role="button" tabIndex={0} aria-label={`${label}. ${kk.indoorCoverage}: ${pct(cv)}`}
              onPointerDown={e => e.stopPropagation()}
              onClick={() => onOpenBuilding(b.id)} onKeyDown={e => onKey(e, () => onOpenBuilding(b.id))}
              onPointerMove={e => showTip(e, [label, `${kk.indoorCoverage}: ${pct(cv)}`])} onPointerLeave={() => setTip(null)}>
              {b.basementRect && (b.basementRect.w !== b.w || b.basementRect.h !== b.h) && (
                <rect x={b.basementRect.x} y={H - b.basementRect.y - b.basementRect.h} width={b.basementRect.w} height={b.basementRect.h}
                  fill="none" stroke={b.color} strokeDasharray="1.2 1" strokeWidth={0.35} opacity={0.8} />
              )}
              <rect x={b.x} y={H - b.y - b.h} width={b.w} height={b.h} fill={b.color} fillOpacity={0.9} stroke="#fff" strokeWidth={0.5} rx={0.6} className="bld-rect" />
              <text x={b.x + b.w / 2} y={H - b.y - b.h / 2 + fs * 0.1} className="bld-num" fontSize={fs}>{b.id}</text>
              <text x={b.x + b.w / 2} y={H - b.y - b.h / 2 + fs * 0.75} className="bld-sub" fontSize={Math.max(1.8, fs * 0.28)}>{results ? pct(cv, 0) : ''}</text>
            </g>
          );
        })}
        {/* Сыртқы станциялар */}
        {scenario.sites.map(s0 => {
          const s = drag?.siteId === s0.id ? { ...s0, x: drag.x, y: drag.y } : s0;
          const cells = scenario.cells.filter(c => c.siteId === s.id);
          const on = cells.filter(c => c.enabled && c.power_W > 0).map(c => c.tech);
          const r = Math.max(13 * u, 1.1);
          const az = s.azimuth_deg * Math.PI / 180;
          // Қолтаңба сәулеге қарсы жаққа қойылады — сәуле мен жазу қабаттаспайды
          const lx = s.x - Math.sin(az) * (r + 14 * u), ly = H - s.y + Math.cos(az) * (r + 14 * u);
          const wedges = (['LTE', 'NR'] as const).filter(t => on.includes(t) && (ui.tech === 'both' || ui.tech === t));
          return (
            <g key={s.id} className={`${dim('s' + s.id)} site`}>
              {ui.showBeams && wedges.map((t, k) => (
                <g key={t} pointerEvents="none">
                  <path d={siteWedgePath(s, H, 40 - k * 6)} fill={TECH_COLOR[t]} fillOpacity={0.1} stroke={TECH_COLOR[t]} strokeOpacity={0.6} strokeWidth={0.3} strokeDasharray="1 0.8" />
                </g>
              ))}
              {ui.showBeams && wedges.length > 0 && <line x1={s.x} y1={H - s.y} x2={s.x + 40 * Math.sin(az)} y2={H - s.y - 40 * Math.cos(az)} stroke={ACCENT} strokeWidth={0.3} strokeOpacity={0.6} pointerEvents="none" />}
              <g role="button" tabIndex={0} aria-label={`${s.id}, ${kk.baseStation}`} className="site-hit"
                onPointerDown={e => {
                  e.stopPropagation();
                  if (ui.editMode) { (e.target as Element).setPointerCapture?.(e.pointerId); setDrag({ siteId: s.id, x: s.x, y: s.y }); }
                }}
                onPointerMove={e => { if (drag) onBgMove(e); else showTip(e, [`${s.id} · ${kk.baseStation}`, `${on.join(' + ') || kk.disabled} · ${kk.azimuth} ${fmt(s.azimuth_deg, 1)}° · ${kk.tilt.toLowerCase()} ${fmt(s.tilt_deg, 1)}°`]); }}
                onPointerUp={e => { if (drag) onBgUp(e); }}
                onPointerLeave={() => !drag && setTip(null)}
                onClick={() => { if (!ui.editMode) onOpenStation(s.id); }} onKeyDown={e => onKey(e, () => onOpenStation(s.id))}>
                <circle cx={s.x} cy={H - s.y} r={Math.max(22 * u, r)} fill="transparent" />
                <rect x={s.x - r} y={H - s.y - r} width={2 * r} height={2 * r} rx={r * 0.45} fill="#fff" stroke={on.length ? ACCENT : '#9AA7B5'} strokeWidth={2.2 * u} />
                <g transform={`translate(${s.x - r * 0.7},${H - s.y - r * 0.7}) scale(${r * 1.4 / 24})`} fill="none" stroke={on.length ? ACCENT : '#9AA7B5'} strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 9v12M8.5 21h7M12 9l-3.5 12M12 9l3.5 12" />
                  <rect x="10" y="3" width="4" height="6" rx="1" fill={on.length ? ACCENT : '#9AA7B5'} />
                  <path d="M6.5 4.5a6 6 0 0 0 0 4M17.5 4.5a6 6 0 0 1 0 4" />
                </g>
                <text x={lx} y={ly + 4 * u} className="site-label" fontSize={11 * u}>{s.id}</text>
              </g>
            </g>
          );
        })}
      </svg>
      <div className="north" aria-hidden><span>▲</span>{kk.north}</div>
      <div className="scalebar" aria-label={`${kk.scale}: ${scaleBar.m} м`}>
        <div className="scalebar-line" style={{ width: scaleBar.px }} />
        <span>{scaleBar.m} м</span>
      </div>
      {tip && <div className="tip" style={{ left: tip.x, top: tip.y }}>{tip.lines.map((l, i) => <div key={i} className={i === 0 ? 'tip-title' : ''}>{l}</div>)}</div>}
      {ui.pointMode && !dimmed && <div className="mode-hint">{kk.pointHint}</div>}
      {ui.editMode && !dimmed && <div className="mode-hint">{kk.editHint}</div>}
      <MapButtons onZoom={f => zoomAt(f)} onFit={() => animateTo(full)} hidden={dimmed} />
    </div>
  );
});

function MapButtons({ onZoom, onFit, hidden }: { onZoom: (f: number) => void; onFit: () => void; hidden: boolean }) {
  const { ui, setUi } = useApp();
  return (
    <div className={`map-ctrl ${hidden ? 'hide' : ''}`}>
      <button className="icon-btn" onClick={() => onZoom(1 / 1.3)} title={kk.zoomIn} aria-label={kk.zoomIn}>+</button>
      <button className="icon-btn" onClick={() => onZoom(1.3)} title={kk.zoomOut} aria-label={kk.zoomOut}>−</button>
      <button className="icon-btn" onClick={onFit} title={kk.fitView} aria-label={kk.fitView}><Fit /></button>
      <hr />
      <button className={`icon-btn ${ui.showBeams ? 'on' : ''}`} aria-pressed={ui.showBeams} onClick={() => setUi({ showBeams: !ui.showBeams })} title={kk.showBeams} aria-label={kk.showBeams}><Beam /></button>
      <button className={`icon-btn ${ui.pointMode ? 'on' : ''}`} aria-pressed={ui.pointMode} onClick={() => setUi({ pointMode: !ui.pointMode, editMode: false })} title={kk.inspectPoint} aria-label={kk.inspectPoint}><Cross /></button>
      <button className={`icon-btn ${ui.editMode ? 'on' : ''}`} aria-pressed={ui.editMode} onClick={() => setUi({ editMode: !ui.editMode, pointMode: false })} title={kk.editPosition} aria-label={kk.editPosition}><Move /></button>
    </div>
  );
}
const sv = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const };
const Fit = () => <svg {...sv}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>;
const Beam = () => <svg {...sv}><path d="M12 20l-7-14a12 12 0 0 1 14 0z" /></svg>;
const Cross = () => <svg {...sv}><circle cx="12" cy="12" r="3" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" /></svg>;
const Move = () => <svg {...sv}><path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" /></svg>;

