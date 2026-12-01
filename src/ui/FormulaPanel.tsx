// «Есептеу» бөлімі: бес негізгі есептеу, формула → сандарды қою → нәтиже.
import React, { useState } from 'react';
import { useApp } from './store';
import { Accordion, Formula, Note, NumberField, Segmented } from './common';
import { rsrpColor } from './colors';
import { fmt, kk, mbps } from '../data/kk';
import { cellCapacity_Mbps, eirpAtPower_dBm, fspl_dB, wToDbm } from '../model/radio';
import type { Tech } from '../model/types';

export function FormulaPanel() {
  const [d, setD] = useState(100);
  const [t, setT] = useState<Tech>('LTE');
  const [walls, setWalls] = useState(17);
  return (
    <div className="panel-body">
      <Note>Бұл калькуляторлар формулаларды түсіндіруге арналған. «Ағымдағы мәндер» түймесі жобадағы нақты параметрлерді қояды. Нәтижелер келесі қадамға беріледі: қашықтық → FSPL → қабырғалар → RSRP.</Note>
      <Segmented label={kk.technology} value={t} onChange={setT} options={[{ value: 'LTE', label: '4G (1850 МГц)' }, { value: 'NR', label: '5G (3650 МГц)' }]} />
      <Accordion title="1. Антенна мен пайдаланушы арасындағы қашықтық" open><DistanceCalc onResult={setD} /></Accordion>
      <Accordion title="2. Еркін кеңістіктегі әлсіреу (FSPL)"><FsplCalc t={t} d={d} setD={setD} /></Accordion>
      <Accordion title="3. Қабырғалар мен жабындардан шығын"><WallsCalc t={t} onResult={setWalls} /></Accordion>
      <Accordion title="4. Қабылданатын сигнал қуаты (RSRP)"><RsrpCalc t={t} d={d} walls={walls} /></Accordion>
      <Accordion title="5. Желінің болжамды өткізу қабілеті"><CapacityCalc /></Accordion>
    </div>
  );
}

function DistanceCalc({ onResult }: { onResult: (d: number) => void }) {
  const { scenario } = useApp();
  const [a, setA] = useState({ x: 5, y: 10, z: 15 });
  const [p, setP] = useState({ x: 75, y: 55, z: 1.5 });
  const d2 = Math.hypot(p.x - a.x, p.y - a.y);
  const d3 = Math.max(1, Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z));
  const useCurrent = () => {
    const s = scenario.sites[0];
    const b = scenario.campus.buildings.find(x => x.id === 2) ?? scenario.campus.buildings[0];
    if (s) setA({ x: s.x, y: s.y, z: s.z });
    setP({ x: b.x + b.w / 2, y: b.y + b.h / 2, z: scenario.campus.ueHeight_m });
  };
  const sq = (v: number) => (v < 0 ? `(${fmt(v, 1)})²` : `${fmt(v, 1)}²`);
  return (
    <div>
      <button className="btn sm" onClick={useCurrent}>{kk.demos.useCurrent} (BS-1 → 2-блок орталығы)</button>
      <div className="xyz">
        <b>Антенна</b>
        {(['x', 'y', 'z'] as const).map(k => <NumberField key={k} label={k.toUpperCase()} unit="м" value={a[k]} min={0} max={k === 'z' ? 50 : 150} step={0.5} digits={1} onChange={v => setA({ ...a, [k]: v })} />)}
        <b>Телефон</b>
        {(['x', 'y', 'z'] as const).map(k => <NumberField key={k} label={k.toUpperCase()} unit="м" value={p[k]} min={k === 'z' ? -3 : 0} max={k === 'z' ? 30 : 150} step={0.5} digits={1} onChange={v => setP({ ...p, [k]: v })} />)}
      </div>
      <Formula lhs="d" expr="√(Δx² + Δy² + Δz²)" subst={`√(${sq(p.x - a.x)} + ${sq(p.y - a.y)} + ${sq(p.z - a.z)})`} result={`${fmt(d3, 2)} м`} />
      <p className="muted small">Көлденең қашықтық {fmt(d2, 1)} м. Биіктік айырмасы да ескеріледі.</p>
      <button className="btn sm" onClick={() => onResult(+d3.toFixed(2))}>Келесі қадамға беру →</button>
    </div>
  );
}

function FsplCalc({ t, d, setD }: { t: Tech; d: number; setD: (v: number) => void }) {
  const { scenario } = useApp();
  const f = scenario.profiles[t === 'LTE' ? 'LTE-out' : 'NR-out'].fDL_MHz;
  const L = fspl_dB(f, d);
  return (
    <div>
      <NumberField label={kk.distance} unit="м" value={d} min={1} max={400} step={1} digits={2} onChange={setD} />
      <Formula lhs="FSPL" expr="32,44 + 20·lg f + 20·lg d" subst={`32,44 + 20·lg ${fmt(f, 0)} + 20·lg ${fmt(d / 1000, 4)}`} result={`${fmt(L, 2)} дБ`} />
      <p className="muted small">f — МГц, d — км. Қашықтық екі есе өссе, шығын {fmt(20 * Math.log10(2), 2)} дБ-ға артады. 5G жиілігі жоғары болғандықтан, сол қашықтықта шығын {fmt(20 * Math.log10(3650 / 1850), 2)} дБ көп.</p>
    </div>
  );
}

function WallsCalc({ t, onResult }: { t: Tech; onResult: (v: number) => void }) {
  const { scenario } = useApp();
  const w = scenario.radio.wallLoss_dB[t];
  const [n, setN] = useState([1, 1, 0, 0]);
  const losses = [w.exterior, w.interior, w.slab, w.basement];
  const names = [kk.extWall, kk.intWall, kk.slab, kk.basementWall];
  const total = n.reduce((s, k, i) => s + k * losses[i], 0);
  return (
    <div>
      {names.map((nm, i) => (
        <NumberField key={nm} label={`${nm} — ${losses[i]} дБ`} value={n[i]} min={0} max={10} step={1} digits={0} onChange={v => setN(n.map((x, j) => (j === i ? Math.round(v) : x)))} />
      ))}
      <Formula lhs="L_қабырға" expr="Σ (саны × шығын)" subst={n.map((k, i) => `${k}·${losses[i]}`).join(' + ')} result={`${fmt(total, 0)} дБ`} />
      <p className="muted small">Шығындар — шартты мәндер (өлшеу емес). 5G-де олар үлкенірек, өйткені жоғары жиілік кедергілерден нашар өтеді.</p>
      <button className="btn sm" onClick={() => onResult(total)}>Келесі қадамға беру →</button>
    </div>
  );
}

function RsrpCalc({ t, d, walls }: { t: Tech; d: number; walls: number }) {
  const { scenario } = useApp();
  const [kind, setKind] = useState<'out' | 'in'>('out');
  const prof = scenario.profiles[`${t}-${kind}`];
  const [p, setP] = useState(prof.nominalPower_W);
  const eirp = eirpAtPower_dBm(prof.referenceEirp_dBm, p, prof.nominalPower_W);
  const L = fspl_dB(prof.fDL_MHz, d);
  const ls = scenario.radio.systemLoss_dB;
  const rsrp = eirp === null ? null : eirp - L - walls - ls;
  const th = scenario.thresholds.rsrp_dBm;
  return (
    <div>
      <Segmented label="Антенна түрі" small value={kind} onChange={v => { setKind(v); setP(scenario.profiles[`${t}-${v}`].nominalPower_W); }}
        options={[{ value: 'out', label: 'Сыртқы станция' }, { value: 'in', label: 'Ішкі радиомодуль' }]} />
      <NumberField label={`${kk.txPower}`} unit="Вт" value={p} min={0} max={prof.nominalPower_W * 4} step={prof.nominalPower_W / 40} digits={3} onChange={setP} />
      <Formula lhs="P" expr="10·lg(P_Вт · 1000)" subst={`10·lg(${fmt(p, 3)} · 1000)`} result={p > 0 ? `${fmt(wToDbm(p), 2)} дБм` : '—'} />
      <Formula lhs="EIRP" expr="EIRP0 + 10·lg(P / P0)" subst={`${fmt(prof.referenceEirp_dBm, 0)} + 10·lg(${fmt(p, 3)} / ${fmt(prof.nominalPower_W, 2)})`} result={eirp === null ? kk.disabled : `${fmt(eirp, 2)} дБм`} />
      <Formula lhs="RSRP" expr="EIRP − FSPL − L_қабырға − L_жүйе"
        subst={eirp === null ? undefined : `${fmt(eirp, 2)} − ${fmt(L, 2)} − ${fmt(walls, 0)} − ${fmt(ls, 0)}`} result={rsrp === null ? kk.noCoverage : `${fmt(rsrp, 2)} дБм`} />
      {rsrp !== null && <div className="bar-level" style={{ background: rsrpColor(rsrp) }}>{fmt(rsrp, 1)} дБм · {rsrp >= th ? 'жеткілікті' : 'әлсіз'} (табалдырық {fmt(th, 0)} дБм)</div>}
      <p className="muted small">Қашықтық {fmt(d, 1)} м және қабырға шығыны {fmt(walls, 0)} дБ алдыңғы қадамдардан алынды. EIRP — бір анықтамалық ресурстың шартты қуаты (толық RF-қуаттан аз). Сыртқы антеннаның бағыты мұнда ескерілмеген (негізгі бағыт).</p>
    </div>
  );
}

function CapacityCalc() {
  const { scenario } = useApp();
  const [N, setN] = useState(scenario.load.people);
  const [a, setA] = useState(scenario.load.activeFraction);
  const [v, setV] = useState(scenario.load.targetMbps);
  const active = (c: { enabled: boolean; power_W: number }) => c.enabled && c.power_W > 0;
  const groups = (['LTE-out', 'NR-out', 'LTE-in', 'NR-in'] as const).map(id => {
    const p = scenario.profiles[id];
    const n = scenario.cells.filter(c => c.profileId === id && active(c)).length;
    const c1 = cellCapacity_Mbps(p.bandwidth_MHz, p.eta, p.kDL, 1);
    return { id, n, c1, p };
  });
  const total = groups.reduce((s, g) => s + g.n * g.c1, 0);
  const demand = N * a * v;
  const label: Record<string, string> = { 'LTE-out': '4G сыртқы', 'NR-out': '5G сыртқы', 'LTE-in': '4G ішкі', 'NR-in': '5G ішкі' };
  return (
    <div>
      <NumberField label="Адамдар саны N" value={N} min={0} max={10000} step={50} digits={0} onChange={x => setN(Math.round(x))} />
      <NumberField label="Белсенділер үлесі a" unit="%" value={a} scale={100} min={0} max={1} step={1} digits={0} onChange={setA} />
      <NumberField label="Бір адамға жылдамдық v" unit="Мбит/с" value={v} min={1} max={30} step={0.5} digits={1} onChange={setV} />
      {groups.map(g => (
        <Formula key={g.id} lhs={label[g.id]} expr="n · B · η · k_DL" subst={`${g.n} · ${fmt(g.p.bandwidth_MHz, 0)} · ${fmt(g.p.eta, 0)} · ${fmt(g.p.kDL, 2)}`} result={mbps(g.n * g.c1, 0)} />
      ))}
      <Formula lhs="C_жалпы" expr="қосынды" result={mbps(total, 0)} />
      <Formula lhs="Сұраныс" expr="N · a · v" subst={`${fmt(N, 0)} · ${fmt(a, 2)} · ${fmt(v, 1)}`} result={mbps(demand, 0)} />
      <div className={`bar-level ${total >= demand ? '' : 'bad'}`} style={{ background: total >= demand ? '#237A51' : '#C65B59' }}>{total >= demand ? `Жеткілікті: қор ${mbps(total - demand, 0)}` : `Жетіспейді: ${mbps(demand - total, 0)}`}</div>
      <p className="muted small">B — арна ені (МГц), η — спектрлік тиімділік (бит/с/Гц), k_DL — жүктеуге берілетін уақыт үлесі (5G TDD үшін 0,75). Технологиялар бойынша бөлек тексеру «Пайдаланушылар» бөлімінде.</p>
    </div>
  );
}
