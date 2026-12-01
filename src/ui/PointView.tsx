// Таңдалған нүкте: ең күшті сигнал беретін антенна және «Есептеу» (5 қадам).
import React, { useMemo } from 'react';
import { useApp } from './store';
import { ViewHeader } from './ViewHeader';
import { Accordion, Badge, Formula, Note, Segmented, Stat } from './common';
import { TECH_COLOR, rsrpColor } from './colors';
import { floorName, fmt, kk, mbps, zoneName } from '../data/kk';
import { FloorWalls } from './BuildingView';
import type { Tech } from '../model/types';
import type { CellDetail } from '../model/coverage';
import { cellCapacity_Mbps } from '../model/radio';
import { cellEta } from '../model/scenarios';
import { Hint } from './Equipment';

const OBS_NAMES = [kk.extWall, kk.intWall, kk.slab, kk.basementWall];
const OBS_COLORS = ['#10243A', '#536579', '#155BB8', '#8A5A2B'];

export function PointView({ tech, point, active }: { tech: Tech; point: { x: number; y: number; z: number; zoneId: number; floor: number }; active: boolean }) {
  const { scenario, engine, replaceTop, pushFocus } = useApp();
  const ins = useMemo(() => engine.inspect(scenario, tech, point), [engine, scenario, tech, point]);
  const s = ins.serving;
  const H = scenario.campus.height_m;
  const r = scenario.radio;
  const w = r.wallLoss_dB[tech];
  const th = scenario.thresholds.rsrp_dBm;
  const ok = !!s && s.rsrp_dBm >= th;
  const cell = s ? scenario.cells.find(x => x.id === s.cell.id) : undefined;
  const cap = s && cell ? cellCapacity_Mbps(s.cell.profile.bandwidth_MHz, cellEta(scenario, cell), s.cell.profile.kDL, 1) : 0;
  const sq = (v: number) => (v < 0 ? `(${fmt(v, 1)})²` : `${fmt(v, 1)}²`);

  const openServing = () => {
    if (!cell) return;
    if (cell.siteId) pushFocus({ kind: 'station', siteId: cell.siteId, tech });
    else pushFocus({ kind: 'dot', cellId: cell.id, block: cell.zoneId, floor: cell.floor });
  };

  return (
    <div className="focus-view" aria-hidden={!active}>
      <ViewHeader title={`${kk.inspectPoint}: (${fmt(point.x, 1)}; ${fmt(point.y, 1)}) м`}
        subtitle={`${zoneName(point.zoneId)}${point.zoneId ? ' · ' + floorName(point.floor) : ''} · телефон биіктігі ${fmt(point.z, 1)} м`}>
        <Segmented label={kk.technology} small value={tech} onChange={t => replaceTop({ kind: 'point', tech: t, point })}
          options={[{ value: 'LTE', label: '4G LTE' }, { value: 'NR', label: '5G NR' }]} />
      </ViewHeader>
      <div className="sv-body">
        <div className="sv-visual">
          <div className="card">
            <div className="card-title">Жоғарыдан көрініс: антенна → телефон</div>
            {s ? <PlanProjection d={s} /> : <Note tone="warn">{kk.noCoverage}</Note>}
          </div>
          {s && (
            <div className="card">
              <div className="card-title">Бүйірден көрініс: қабырғалар мен жабындар</div>
              <VerticalScheme d={s} />
            </div>
          )}
        </div>
        <aside className="side">
          <div className="stats2">
            <Stat label={<>RSRP <Hint term="rsrp" /></>} value={s ? <span style={{ color: rsrpColor(s.rsrp_dBm) }}>{fmt(s.rsrp_dBm, 1)} дБм</span> : kk.noCoverage} />
            <Stat label="Сигнал" value={<Badge ok={ok} yes="жеткілікті" no="әлсіз" />} sub={`табалдырық ${fmt(th, 0)} дБм`} />
          </div>
          {s && (
            <>
              <div className="kv"><span>Ең күшті сигнал</span><button className="link-btn" onClick={openServing}>{s.cell.id} →</button></div>
              <div className="kv"><span>{kk.distance}</span><b>{fmt(s.d3D_m, 1)} м</b></div>
              <div className="kv"><span>{kk.obstacles}</span><b>{s.counts.map((n, i) => (n ? `${OBS_NAMES[i]} ×${n}` : '')).filter(Boolean).join(', ') || 'жоқ'}</b></div>
            </>
          )}
          <Accordion title="Есептеу" open>
            {!s ? <p>{kk.noCoverage}: бұл технологияның қосулы антеннасы жоқ.</p> : (
              <div className="steps">
                <h5 className="step-h">1. Антенна мен пайдаланушы арасындағы қашықтық</h5>
                <Formula lhs="d" expr="√(Δx² + Δy² + Δz²)"
                  subst={`√(${sq(point.x - s.cell.x)} + ${sq(point.y - s.cell.y)} + ${sq(point.z - s.cell.z)})`} result={`${fmt(s.d3D_m, 2)} м`} />
                <p className="muted small">Антенна: ({fmt(s.cell.x, 1)}; {fmt(s.cell.y, 1)}; {fmt(s.cell.z, 1)}) м, телефон: ({fmt(point.x, 1)}; {fmt(point.y, 1)}; {fmt(point.z, 1)}) м.</p>

                <h5 className="step-h">2. Еркін кеңістіктегі әлсіреу (FSPL)</h5>
                <Formula lhs="FSPL" expr="32,44 + 20·lg f + 20·lg d" subst={`32,44 + 20·lg ${fmt(s.cell.profile.fDL_MHz, 0)} + 20·lg ${fmt(s.d3D_m / 1000, 4)}`} result={`${fmt(s.fspl_dB, 2)} дБ`} />
                <p className="muted small">f — жиілік (МГц), d — қашықтық (км). Жиілік пен қашықтық өскен сайын шығын артады.</p>

                <h5 className="step-h">3. Қабырғалар мен жабындардан қосымша шығын</h5>
                <Formula lhs="L_қабырға" subst={`${s.counts[0]}·${w.exterior} + ${s.counts[1]}·${w.interior} + ${s.counts[2]}·${w.slab} + ${s.counts[3]}·${w.basement}`} result={`${fmt(s.obsLoss_dB, 0)} дБ`} />
                <p className="muted small">Сыртқы қабырға {w.exterior} дБ, ішкі қабырға {w.interior} дБ, жабын {w.slab} дБ, жертөле қабырғасы {w.basement} дБ (шартты мәндер).</p>
                {s.dir && <p className="muted small">Сыртқы антенна бағыты бойынша қосымша әлсіреу: {fmt(s.aDir_dB, 1)} дБ (телефон сектордың шетінде немесе сыртында болса).</p>}

                <h5 className="step-h">4. Қабылданатын сигнал қуаты (RSRP)</h5>
                <Formula lhs="RSRP" expr="EIRP − FSPL − L_қабырға − L_бағыт − L_жүйе"
                  subst={`${fmt(s.cell.eirp_dBm, 1)} − ${fmt(s.fspl_dB, 1)} − ${fmt(s.obsLoss_dB, 0)} − ${fmt(s.aDir_dB, 1)} − ${fmt(r.systemLoss_dB, 0)}`} result={`${fmt(s.rsrp_dBm, 1)} дБм`} />
                <p className="muted small">{ok ? `≥ ${fmt(th, 0)} дБм — сигнал жеткілікті деп есептеледі.` : `< ${fmt(th, 0)} дБм — сигнал әлсіз.`}</p>

                <h5 className="step-h">5. Ұяшықтың болжамды өткізу қабілеті</h5>
                <Formula lhs="C" expr="B · η · k_DL" subst={`${fmt(s.cell.profile.bandwidth_MHz, 0)} МГц · ${fmt(cell ? cellEta(scenario, cell) : s.cell.profile.eta, 1)} бит/с/Гц · ${fmt(s.cell.profile.kDL, 2)}`} result={`≈ ${mbps(cap, 0)}`} />
                <p className="muted small">Бұл жылдамдық ұяшыққа қосылған барлық пайдаланушыларға бөлінеді.</p>
              </div>
            )}
          </Accordion>
        </aside>
      </div>
    </div>
  );

  function PlanProjection({ d }: { d: CellDetail }) {
    const minX = Math.min(d.cell.x, point.x), maxX = Math.max(d.cell.x, point.x);
    const minY = Math.min(d.cell.y, point.y), maxY = Math.max(d.cell.y, point.y);
    const pad = Math.max(8, (maxX - minX + maxY - minY) * 0.12);
    const side = Math.max(maxX - minX, maxY - minY) + 2 * pad;
    const cx = (minX + maxX) / 2, cy = H - (minY + maxY) / 2;
    const u = side / 420;
    const b = scenario.campus.buildings.find(x => x.id === point.zoneId);
    return (
      <svg viewBox={`${cx - side / 2} ${cy - side / 2} ${side} ${side}`} className="proj-svg" role="img" aria-label="Жоғарыдан көрініс">
        <rect x={0} y={0} width={scenario.campus.width_m} height={H} fill="var(--surface-2)" />
        {scenario.campus.buildings.map(bb => <rect key={bb.id} x={bb.x} y={H - bb.y - bb.h} width={bb.w} height={bb.h} fill={bb.color} opacity={bb.id === point.zoneId ? 0.18 : 0.55} />)}
        {b && <FloorWalls b={b} floor={point.floor} H={H} corridor={scenario.campus.corridorWidth_m} fractions={scenario.campus.partitionFractions} u={u * 0.7} />}
        <line x1={d.cell.x} y1={H - d.cell.y} x2={point.x} y2={H - point.y} stroke={TECH_COLOR[tech]} strokeWidth={3 * u} className="ray" />
        {d.hits.map((h, i) => <circle key={i} cx={h.x} cy={H - h.y} r={5 * u} fill="#fff" stroke={OBS_COLORS[h.type]} strokeWidth={2 * u} />)}
        <circle cx={d.cell.x} cy={H - d.cell.y} r={8 * u} fill={TECH_COLOR[tech]} stroke="#fff" strokeWidth={2 * u} />
        <text x={d.cell.x} y={H - d.cell.y - 12 * u} fontSize={12 * u} textAnchor="middle" fill="#10243A">{d.cell.id}</text>
        <rect x={point.x - 6 * u} y={H - point.y - 6 * u} width={12 * u} height={12 * u} fill="#10243A" stroke="#fff" strokeWidth={2 * u} />
        <text x={point.x} y={H - point.y + 20 * u} fontSize={12 * u} textAnchor="middle" fill="#10243A">телефон</text>
      </svg>
    );
  }

  function VerticalScheme({ d }: { d: CellDetail }) {
    const total = Math.max(1, d.d2D_m);
    const zs = [d.cell.z, point.z, 0, ...d.hits.map(h => h.z)];
    const zMin = Math.min(...zs) - 2, zMax = Math.max(...zs) + 3;
    const Wd = 460, Hd = 190, padL = 36, padB = 20;
    const X = (dist: number) => padL + (dist / total) * (Wd - padL - 20);
    const Z = (z: number) => Hd - padB - ((z - zMin) / (zMax - zMin)) * (Hd - padB - 24);
    const along = (h: { x: number; y: number }) => Math.hypot(h.x - d.cell.x, h.y - d.cell.y);
    return (
      <svg viewBox={`0 0 ${Wd} ${Hd}`} className="vert-svg" role="img" aria-label="Бүйірден көрініс">
        <rect x={padL} y={Z(0)} width={Wd - padL - 20} height={Math.max(0, Hd - padB - Z(0))} fill="#EFE7DC" />
        <line x1={padL} y1={Z(0)} x2={Wd - 20} y2={Z(0)} stroke="#8A97A6" strokeWidth={1.5} />
        {[0, zMax].map(z => <text key={z} x={padL - 4} y={Z(z) + 4} fontSize={10} textAnchor="end" fill="#536579">{fmt(z, 0)} м</text>)}
        <text x={Wd - 20} y={Hd - 4} fontSize={10} textAnchor="end" fill="#536579">көлденең қашықтық {fmt(total, 0)} м</text>
        <line x1={X(0)} y1={Z(d.cell.z)} x2={X(d.d2D_m)} y2={Z(point.z)} stroke={TECH_COLOR[tech]} strokeWidth={2.5} />
        {d.hits.map((h, i) => {
          const xx = X(along(h));
          return h.axis === 2
            ? <line key={i} x1={xx - 14} y1={Z(h.z)} x2={xx + 14} y2={Z(h.z)} stroke={OBS_COLORS[h.type]} strokeWidth={4} />
            : <line key={i} x1={xx} y1={Z(h.z) - 10} x2={xx} y2={Z(h.z) + 10} stroke={OBS_COLORS[h.type]} strokeWidth={4} />;
        })}
        <circle cx={X(0)} cy={Z(d.cell.z)} r={6} fill={TECH_COLOR[tech]} />
        <rect x={X(d.d2D_m) - 5} y={Z(point.z) - 5} width={10} height={10} fill="#10243A" />
        <g transform={`translate(${padL + 4}, 6)`}>
          {OBS_NAMES.map((n, i) => <g key={n} transform={`translate(${i * 104},0)`}><rect width={10} height={4} y={4} fill={OBS_COLORS[i]} /><text x={14} y={10} fontSize={9.5} fill="#536579">{n}</text></g>)}
        </g>
      </svg>
    );
  }
}
