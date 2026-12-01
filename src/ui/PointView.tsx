// Таңдалған қабылдағыш нүктесі және «Есептеу жолы» (ТЗ 11.3).
import React, { useMemo, useState } from 'react';
import { useApp } from './store';
import { ViewHeader } from './ViewHeader';
import { Accordion, Badge, Formula, Note, Segmented, Stat } from './common';
import { TECH_COLOR, rsrpColor, sinrColor } from './colors';
import { floorName, fmt, kk, techLabel, zoneName } from '../data/kk';
import { FloorWalls } from './BuildingView';
import type { Tech } from '../model/types';
import type { CellDetail } from '../model/coverage';
import { findPointIndex } from '../model/geometry';
import { dbmToMw, sinr_dB } from '../model/radio';
import { Hint } from './Equipment';

const OBS_NAMES = [kk.extWall, kk.intWall, kk.slab, kk.basementWall];
const OBS_COLORS = ['#10243A', '#536579', '#155BB8', '#8A5A2B'];

export function PointView({ tech, point, active }: { tech: Tech; point: { x: number; y: number; z: number; zoneId: number; floor: number }; active: boolean }) {
  const { scenario, engine, replaceTop, pushFocus, results, grid } = useApp();
  const ins = useMemo(() => engine.inspect(scenario, tech, point), [engine, scenario, tech, point]);
  const [showAll, setShowAll] = useState(false);
  const s = ins.serving;
  const H = scenario.campus.height_m;
  const r = scenario.radio;
  const w = r.wallLoss_dB[tech];
  // Тор нүктесі: теңестірілген бөлудің нақты нәтижесі (бекітілген ұяшық, өтелген үлес)
  const gi = grid && results && grid.n === results.points.LTE.rsrp.length ? findPointIndex(grid, point.zoneId, point.floor, point.x, point.y) : -1;
  const P = results?.points[tech];
  const frac = gi >= 0 && P?.servedFrac ? P.servedFrac[gi] : null;
  const assignedId = gi >= 0 && P?.assigned && P.assigned[gi] >= 0 ? results!.cells.filter(c => c.tech === tech)[P.assigned[gi]]?.id : undefined;
  const v = scenario.load.targetMbps;
  const speed = !s || !ins.dlPass ? 0 : frac === null ? null : v * frac;
  // Сапа талаптарынан өтетін барлық кандидат ұяшықтар (әрқайсысы үшін жеке SINR)
  const totalMw = ins.details.reduce((acc, d) => acc + d.rsrp_mW, 0);
  const nMw = dbmToMw(ins.noise_dBm);
  const cands = ins.details.map(d => ({ d, sinr: sinr_dB(d.rsrp_mW, totalMw - d.rsrp_mW, scenario.q, nMw) }))
    .filter(x => x.d.rsrp_dBm >= scenario.thresholds.rsrp_dBm && x.sinr >= scenario.thresholds.sinr_dB);

  const openServing = () => {
    if (!s) return;
    const c = s.cell;
    const cell = scenario.cells.find(x => x.id === c.id);
    if (cell?.siteId) pushFocus({ kind: 'station', siteId: cell.siteId, tech });
    else if (cell) pushFocus({ kind: 'dot', cellId: cell.id, block: cell.zoneId, floor: cell.floor });
  };

  const interferers = ins.details.filter(d => d !== s);
  const shownI = showAll ? interferers : interferers.slice(0, 8);
  const linear = (v: number) => (v === 0 ? '0' : v.toExponential(3).replace('.', ',').replace('e', '·10^').replace(/-/g, '−'));
  const sq = (v: number) => (v < 0 ? `(${fmt(v, 2)})²` : `${fmt(v, 2)}²`);

  return (
    <div className="focus-view" aria-hidden={!active}>
      <ViewHeader title={`${kk.inspectPoint}: (${fmt(point.x, 1)}; ${fmt(point.y, 1)}) м`}
        subtitle={`${zoneName(point.zoneId)}${point.zoneId ? ' · ' + floorName(point.floor) : ''} · z = ${fmt(point.z, 2)} м`}>
        <Segmented label={kk.technology} small value={tech} onChange={t => replaceTop({ kind: 'point', tech: t, point })}
          options={[{ value: 'LTE', label: '4G LTE' }, { value: 'NR', label: '5G NR' }]} />
      </ViewHeader>
      <div className="sv-body">
        <div className="sv-visual">
          <div className="card">
            <div className="card-title">{kk.planProjection}: {kk.servingCell.toLowerCase()} → нүкте</div>
            {s ? <PlanProjection d={s} point={point} /> : <Note tone="warn">{kk.noCoverage}</Note>}
          </div>
          {s && (
            <div className="card">
              <div className="card-title">{kk.verticalScheme}</div>
              <VerticalScheme d={s} point={point} />
            </div>
          )}
        </div>
        <aside className="side">
          <div className="stats3">
            <Stat label={<>RSRP <Hint term="rsrp" /></>} value={s ? <span style={{ color: rsrpColor(s.rsrp_dBm) }}>{fmt(s.rsrp_dBm, 2)} дБм</span> : kk.noCoverage} />
            <Stat label={<>SINR <Hint term="sinr" /></>} value={ins.sinr_dB === null ? kk.na : <span style={{ color: sinrColor(ins.sinr_dB) }}>{fmt(ins.sinr_dB, 2)} дБ</span>} />
            <Stat label={kk.coverage} value={<Badge ok={s ? ins.dlPass : false} yes={kk.covered} no={kk.notCovered} />} />
          </div>
          {s && (
            <>
              <div className="kv"><span>{kk.servingCell}</span><button className="link-btn" onClick={openServing}>{s.cell.id} →</button></div>
              <div className="kv"><span>{kk.distance} d2D / d3D</span><b>{fmt(s.d2D_m, 2)} / {fmt(s.d3D_m, 2)} м</b></div>
              <div className="kv"><span>{kk.obstacles}</span><b>{s.counts.map((n, i) => (n ? `${OBS_NAMES[i]} ×${n}` : '')).filter(Boolean).join(', ') || 'жоқ'}</b></div>
              <div className="kv"><span>Қолжетімді жылдамдық (бір пайдаланушыға)</span><b>{speed === null ? kk.na : `${fmt(speed, 2)} / ${fmt(v, 1)} Мбит/с`}</b></div>
              {frac !== null && ins.dlPass && <div className="kv"><span>Сұраныстың өтелген үлесі</span><b className={frac < 0.999 ? 'txt-bad' : 'txt-ok'}>{fmt(frac * 100, 1)}%</b></div>}
              {assignedId && assignedId !== s.cell.id && <div className="kv"><span>Теңестіру бойынша бекітілген ұяшық</span><b>{assignedId}</b></div>}
              <p className="muted small">Жылдамдық = v · өтелген үлес; жүктемені теңестіру нәтижесінен алынады. Бұл DL бағалауы.</p>
              <div className="kv"><span>{kk.ulCheck}: SNR_UL</span><b>{fmt(s.ul.snr_dB, 2)} дБ</b></div>
              <Badge ok={ins.ulPass} yes="UL ≥ 5 дБ" no="UL < 5 дБ" />
              <Note>{kk.ulApprox}</Note>
            </>
          )}
          <Accordion title={kk.calculation} open>
            {!s ? <p>{kk.noCoverage}: {techLabel(tech)} белсенді ұяшықтары жоқ. RSRP = null, SINR = null, жылдамдық = 0.</p> : (
              <div className="steps">
                <Formula lhs="d3D" expr="max(1; √(Δx²+Δy²+Δz²))"
                  subst={`√(${sq(point.x - s.cell.x)} + ${sq(point.y - s.cell.y)} + ${sq(point.z - s.cell.z)})`} result={`${fmt(s.d3D_m, 3)} м`} />
                <Formula lhs="L_FSPL" expr="32,44 + 20·lg f + 20·lg d_km"
                  subst={`32,44 + 20·lg ${fmt(s.cell.profile.fDL_MHz, 0)} + 20·lg ${fmt(s.d3D_m / 1000, 5)}`} result={`${fmt(s.fspl_dB, 2)} дБ`} />
                <Formula lhs="L_obs" expr="n_ext·L_ext + n_int·L_int + n_slab·L_slab + n_bsm·L_bsm"
                  subst={`${s.counts[0]}·${w.exterior} + ${s.counts[1]}·${w.interior} + ${s.counts[2]}·${w.slab} + ${s.counts[3]}·${w.basement}`} result={`${fmt(s.obsLoss_dB, 0)} дБ`} />
                {s.dir ? (
                  <Formula lhs="A_dir" expr="min(30; 12(Δaz/65)² + 12(Δel/65)²)"
                    subst={`Δaz = ${fmt(s.dir.dAz_deg, 2)}°, Δel = ${fmt(s.dir.dEl_deg, 2)}°`} result={`${fmt(s.aDir_dB, 2)} дБ`} />
                ) : <Formula lhs="A_dir" subst="ішкі түйін, шартты бағытсыз" result="0 дБ" />}
                <Formula lhs="L_total" expr="L_FSPL + L_obs" result={`${fmt(s.lTotal_dB, 2)} дБ`} />
                <Formula lhs="RSRP" expr="EIRP_RS + G_RX − L_total − L_sys − A_dir"
                  subst={`${fmt(s.cell.eirp_dBm, 2)} + ${fmt(r.ueGain_dBi, 1)} − ${fmt(s.lTotal_dB, 2)} − ${fmt(r.systemLoss_dB, 1)} − ${fmt(s.aDir_dB, 2)}`} result={`${fmt(s.rsrp_dBm, 2)} дБм`} />
                <Formula lhs="N" expr="−174 + 10·lg(SCS) + NF" subst={`−174 + 10·lg ${fmt(s.cell.profile.scs_Hz, 0)} + ${fmt(r.ueNoiseFigure_dB, 1)}`} result={`${fmt(ins.noise_dBm, 2)} дБм`} />
                <Formula lhs="I" expr="Σ 10^(RSRP_i/10), i ≠ serving" subst={`${interferers.length} ұяшық`} result={`${linear(ins.interference_mW)} мВт${ins.interference_dBm !== null ? ` (${fmt(ins.interference_dBm, 2)} дБм)` : ''}`} />
                <Formula lhs="SINR" expr="10·lg(S / (q·I + N))"
                  subst={`10·lg(${linear(s.rsrp_mW)} / (${fmt(scenario.q, 2)}·${linear(ins.interference_mW)} + ${linear(Math.pow(10, ins.noise_dBm / 10))}))`} result={`${fmt(ins.sinr_dB, 2)} дБ`} />
                <Formula lhs="DL" expr={`RSRP ≥ ${fmt(scenario.thresholds.rsrp_dBm, 1)} дБм және SINR ≥ ${fmt(scenario.thresholds.sinr_dB, 1)} дБ`} result={ins.dlPass ? kk.meets : kk.fails} />
                <Formula lhs="v_нүкте" expr="v · өтелген үлес" subst={frac !== null && ins.dlPass ? `${fmt(v, 2)} · ${fmt(frac, 3)}` : 'қамту жоқ'} result={speed === null ? kk.na : `${fmt(speed, 2)} Мбит/с`} />
                <p className="muted small">Төмендегі UL — тек шуды ескеретін жуық бағалау, DL қамтуынан бөлек.</p>
                <Formula lhs="L_UL" expr="L_total + 20·lg(f_UL/f_DL)" result={`${fmt(s.ul.lUl_dB, 2)} дБ`} />
                <Formula lhs="P_RX_UL" expr="23 + G_RX_BS − L_UL − A_dir − 2" subst={`23 + ${fmt(s.cell.profile.rxGain_dBi, 1)} − ${fmt(s.ul.lUl_dB, 2)} − ${fmt(s.aDir_dB, 2)} − ${fmt(r.systemLoss_dB, 1)}`} result={`${fmt(s.ul.prx_dBm, 2)} дБм`} />
                <Formula lhs="SNR_UL" expr="P_RX_UL − N_UL" subst={`${fmt(s.ul.prx_dBm, 2)} − (${fmt(s.ul.noise_dBm, 2)})`} result={`${fmt(s.ul.snr_dB, 2)} дБ`} />
                <p className="muted small"><b>{kk.rationale}:</b> FSPL (ITU-R P.525) + айқын кедергі шығындары — шағын шартты аумақта интерактивті қайта есептеуге және қорғауда қадамдап түсіндіруге ыңғайлы. Модель шағылуды, дифракцияны және көп сәулелілікті ескермейді; бірдей қабырғаларға қосымша эмпирикалық NLOS шығыны қосылмайды.</p>
                {s.hits.length > 0 && (
                  <table className="tbl small">
                    <thead><tr><th>#</th><th>{kk.obstacles}</th><th>t</th><th>x; y; z, м</th><th>дБ</th></tr></thead>
                    <tbody>{s.hits.map((h, i) => (
                      <tr key={i}><td>{i + 1}</td><td>{OBS_NAMES[h.type]}</td><td>{fmt(h.u, 3)}</td><td>{fmt(h.x, 1)}; {fmt(h.y, 1)}; {fmt(h.z, 1)}</td><td>{[w.exterior, w.interior, w.slab, w.basement][h.type]}</td></tr>
                    ))}</tbody>
                  </table>
                )}
              </div>
            )}
          </Accordion>
          <Accordion title={`Қызмет көрсете алатын ұяшықтар (${cands.length})`}>
            <p className="muted small">Жүктемені теңестіру тек осы тізімдегі ұяшықтарды қолданады: әрқайсысы үшін RSRP ≥ {fmt(scenario.thresholds.rsrp_dBm, 0)} дБм және өз SINR ≥ {fmt(scenario.thresholds.sinr_dB, 0)} дБ.</p>
            {cands.length === 0 ? <p>{kk.noCoverage}</p> : (
              <table className="tbl small">
                <thead><tr><th>{kk.cell}</th><th>RSRP, дБм</th><th>SINR, дБ</th><th></th></tr></thead>
                <tbody>{cands.map(x => (
                  <tr key={x.d.cell.id} className={x.d.cell.id === assignedId ? 'cur' : ''}>
                    <td>{x.d.cell.id}</td><td>{fmt(x.d.rsrp_dBm, 2)}</td><td>{fmt(x.sinr, 2)}</td>
                    <td>{x.d.cell.id === assignedId ? 'бекітілген' : x.d === s ? 'ең күшті' : ''}</td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </Accordion>
          <Accordion title={`${kk.topInterferers} (q = ${fmt(scenario.q, 2)})`}>
            {interferers.length === 0 ? <p className="muted">—</p> : (
              <>
                <table className="tbl small">
                  <thead><tr><th>{kk.cell}</th><th>RSRP_i, дБм</th><th>{kk.distance}, м</th></tr></thead>
                  <tbody>{shownI.map(d => <tr key={d.cell.id}><td>{d.cell.id}</td><td>{fmt(d.rsrp_dBm, 2)}</td><td>{fmt(d.d3D_m, 1)}</td></tr>)}</tbody>
                </table>
                {interferers.length > 8 && <button className="link-btn" onClick={() => setShowAll(!showAll)}>{showAll ? '−' : `+${interferers.length - 8}`}</button>}
              </>
            )}
          </Accordion>
        </aside>
      </div>
    </div>
  );

  function PlanProjection({ d, point: p }: { d: CellDetail; point: typeof point }) {
    const minX = Math.min(d.cell.x, p.x), maxX = Math.max(d.cell.x, p.x);
    const minY = Math.min(d.cell.y, p.y), maxY = Math.max(d.cell.y, p.y);
    const pad = Math.max(8, (maxX - minX + maxY - minY) * 0.12);
    const vb = { x: minX - pad, y: H - maxY - pad, w: maxX - minX + 2 * pad, h: maxY - minY + 2 * pad };
    const side = Math.max(vb.w, vb.h);
    const v2 = { x: vb.x - (side - vb.w) / 2, y: vb.y - (side - vb.h) / 2, w: side, h: side };
    const u = side / 420;
    const b = scenario.campus.buildings.find(x => x.id === p.zoneId);
    return (
      <svg viewBox={`${v2.x} ${v2.y} ${v2.w} ${v2.h}`} className="proj-svg" role="img" aria-label={kk.planProjection}>
        <rect x={0} y={0} width={scenario.campus.width_m} height={H} fill="var(--surface-2)" />
        {scenario.campus.buildings.map(bb => <rect key={bb.id} x={bb.x} y={H - bb.y - bb.h} width={bb.w} height={bb.h} fill={bb.color} opacity={bb.id === p.zoneId ? 0.18 : 0.55} />)}
        {b && <FloorWalls b={b} floor={p.floor} H={H} corridor={scenario.campus.corridorWidth_m} fractions={scenario.campus.partitionFractions} u={u * 0.7} />}
        <line x1={d.cell.x} y1={H - d.cell.y} x2={p.x} y2={H - p.y} stroke={TECH_COLOR[tech]} strokeWidth={3 * u} className="ray" />
        {d.hits.map((h, i) => (
          <g key={i}>
            <circle cx={h.x} cy={H - h.y} r={5 * u} fill="#fff" stroke={OBS_COLORS[h.type]} strokeWidth={2 * u} />
            <text x={h.x} y={H - h.y - 8 * u} fontSize={10 * u} textAnchor="middle" fill={OBS_COLORS[h.type]}>{i + 1}</text>
          </g>
        ))}
        <circle cx={d.cell.x} cy={H - d.cell.y} r={8 * u} fill={TECH_COLOR[tech]} stroke="#fff" strokeWidth={2 * u} />
        <text x={d.cell.x} y={H - d.cell.y - 12 * u} fontSize={12 * u} textAnchor="middle" fill="#10243A">{d.cell.id}</text>
        <rect x={p.x - 6 * u} y={H - p.y - 6 * u} width={12 * u} height={12 * u} fill="#10243A" stroke="#fff" strokeWidth={2 * u} />
        <text x={p.x} y={H - p.y + 20 * u} fontSize={12 * u} textAnchor="middle" fill="#10243A">UE</text>
      </svg>
    );
  }

  function VerticalScheme({ d, point: p }: { d: CellDetail; point: typeof point }) {
    const total = Math.max(1, d.d2D_m);
    const zs = [d.cell.z, p.z, 0, ...d.hits.map(h => h.z)];
    const zMin = Math.min(...zs) - 2, zMax = Math.max(...zs) + 3;
    const Wd = 460, Hd = 200, padL = 36, padB = 20;
    const X = (dist: number) => padL + (dist / total) * (Wd - padL - 20);
    const Z = (z: number) => Hd - padB - ((z - zMin) / (zMax - zMin)) * (Hd - padB - 10);
    const along = (h: { x: number; y: number }) => Math.hypot(h.x - d.cell.x, h.y - d.cell.y);
    return (
      <svg viewBox={`0 0 ${Wd} ${Hd}`} className="vert-svg" role="img" aria-label={kk.verticalScheme}>
        <rect x={padL} y={Z(0)} width={Wd - padL - 20} height={Hd - padB - Z(0)} fill="#EFE7DC" />
        <line x1={padL} y1={Z(0)} x2={Wd - 20} y2={Z(0)} stroke="#8A97A6" strokeWidth={1.5} />
        {[zMin, 0, zMax].map(z => <text key={z} x={padL - 4} y={Z(z) + 4} fontSize={10} textAnchor="end" fill="#536579">{fmt(z, 1)}</text>)}
        <text x={Wd - 20} y={Hd - 4} fontSize={10} textAnchor="end" fill="#536579">d2D = {fmt(total, 1)} м</text>
        <line x1={X(0)} y1={Z(d.cell.z)} x2={X(d.d2D_m)} y2={Z(p.z)} stroke={TECH_COLOR[tech]} strokeWidth={2.5} />
        {d.hits.map((h, i) => {
          const xx = X(along(h));
          return h.axis === 2
            ? <g key={i}><line x1={xx - 14} y1={Z(h.z)} x2={xx + 14} y2={Z(h.z)} stroke={OBS_COLORS[h.type]} strokeWidth={4} /><text x={xx} y={Z(h.z) - 6} fontSize={10} textAnchor="middle" fill={OBS_COLORS[h.type]}>{i + 1}</text></g>
            : <g key={i}><line x1={xx} y1={Z(h.z) - 10} x2={xx} y2={Z(h.z) + 10} stroke={OBS_COLORS[h.type]} strokeWidth={4} /><text x={xx + 6} y={Z(h.z) - 8} fontSize={10} fill={OBS_COLORS[h.type]}>{i + 1}</text></g>;
        })}
        <circle cx={X(0)} cy={Z(d.cell.z)} r={6} fill={TECH_COLOR[tech]} />
        <rect x={X(d.d2D_m) - 5} y={Z(p.z) - 5} width={10} height={10} fill="#10243A" />
        <g transform={`translate(${padL + 4}, 6)`}>
          {OBS_NAMES.map((n, i) => <g key={n} transform={`translate(${i * 104},0)`}><rect width={10} height={4} y={4} fill={OBS_COLORS[i]} /><text x={14} y={10} fontSize={9.5} fill="#536579">{n}</text></g>)}
        </g>
      </svg>
    );
  }
}
