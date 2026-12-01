// Оқу калькуляторлары (ТЗ 11.4). Жобаның картасына әсер етпейді.
import React, { useMemo, useState } from 'react';
import { useApp } from './store';
import { Accordion, Formula, Note, NumberField, Segmented } from './common';
import { TECH_COLOR, sinrColor, rsrpColor } from './colors';
import { fmt, kk, mbps } from '../data/kk';
import { cellCapacity_Mbps, dbmToMw, directionalLoss, eirpAtPower_dBm, fspl_dB, maxRange_m, noise_dBm, sinr_dB, wToDbm, wavelength_m } from '../model/radio';
import type { Tech } from '../model/types';

export function FormulaPanel() {
  return (
    <div className="panel-body">
      <Note>{kk.demos.manual}</Note>
      <Accordion title={kk.demos.fspl} open><FsplDemo /></Accordion>
      <Accordion title={kk.demos.link}><LinkDemo /></Accordion>
      <Accordion title={kk.demos.sinr}><SinrDemo /></Accordion>
      <Accordion title={kk.demos.antenna}><AntennaDemo /></Accordion>
      <Accordion title={kk.demos.capacity}><CapDemo /></Accordion>
    </div>
  );
}

function TechSwitch({ v, set }: { v: Tech; set: (t: Tech) => void }) {
  return <Segmented label={kk.technology} small value={v} onChange={set} options={[{ value: 'LTE', label: '4G B3' }, { value: 'NR', label: '5G n78' }]} />;
}

function FsplDemo() {
  const { scenario } = useApp();
  const [t, setT] = useState<Tech>('LTE');
  const [d, setD] = useState(100);
  const [n, setN] = useState([1, 1, 0, 0]);
  const f = scenario.profiles[t === 'LTE' ? 'LTE-out' : 'NR-out'].fDL_MHz;
  const w = scenario.radio.wallLoss_dB[t];
  const fs = fspl_dB(f, d);
  const losses = [w.exterior, w.interior, w.slab, w.basement];
  const obs = n.reduce((s, k, i) => s + k * losses[i], 0);
  const names = [kk.extWall, kk.intWall, kk.slab, kk.basementWall];
  const f4 = scenario.profiles['LTE-out'].fDL_MHz, f5 = scenario.profiles['NR-out'].fDL_MHz;
  return (
    <div>
      <TechSwitch v={t} set={setT} />
      <NumberField label={kk.distance} unit="м" value={d} min={1} max={300} step={1} digits={1} onChange={setD} />
      {names.map((nm, i) => (
        <NumberField key={nm} label={`${nm} (${losses[i]} дБ)`} value={n[i]} min={0} max={10} step={1} digits={0} onChange={v => setN(n.map((x, j) => (j === i ? Math.round(v) : x)))} />
      ))}
      <Formula lhs="λ" expr="c/f" subst={`299 792 458 / ${fmt(f * 1e6, 0)}`} result={`${fmt(wavelength_m(f), 4)} м`} />
      <Formula lhs="L_FSPL" expr="32,44 + 20·lg f_МГц + 20·lg d_км" subst={`32,44 + 20·lg ${fmt(f, 0)} + 20·lg ${fmt(d / 1000, 4)}`} result={`${fmt(fs, 2)} дБ`} />
      <Formula lhs="L_obs" subst={n.map((k, i) => `${k}·${losses[i]}`).join(' + ')} result={`${fmt(obs, 0)} дБ`} />
      <Formula lhs="L_total" expr="L_FSPL + L_obs" result={`${fmt(fs + obs, 2)} дБ`} />
      <p className="muted small">ΔL = 20·lg(f5/f4) = 20·lg({fmt(f5, 0)}/{fmt(f4, 0)}) = {fmt(20 * Math.log10(f5 / f4), 2)} дБ (бірдей қашықтықта). Қашықтықты екі есе арттыру: +{fmt(20 * Math.log10(2), 2)} дБ. Жертөле қабырғасы бір қиылыста қарапайым сыртқы қабырға ретінде қайта саналмайды.</p>
    </div>
  );
}

function LinkDemo() {
  const { scenario } = useApp();
  const [t, setT] = useState<Tech>('LTE');
  const [kind, setKind] = useState<'out' | 'in'>('out');
  const pid = `${t}-${kind}` as const;
  const prof = scenario.profiles[pid];
  const [p, setP] = useState(prof.nominalPower_W);
  const [L, setL] = useState(94.78);
  const [g, setG] = useState(scenario.radio.ueGain_dBi);
  const [ls, setLs] = useState(scenario.radio.systemLoss_dB);
  const [a, setA] = useState(0);
  const useCurrent = () => { setP(prof.nominalPower_W); setG(scenario.radio.ueGain_dBi); setLs(scenario.radio.systemLoss_dB); };
  const eirp = eirpAtPower_dBm(prof.referenceEirp_dBm, p, prof.nominalPower_W);
  const rsrp = eirp === null ? null : eirp + g - L - ls - a;
  const range = eirp === null ? null : maxRange_m(eirp, g, ls, scenario.thresholds.rsrp_dBm, 0, 0, prof.fDL_MHz);
  return (
    <div>
      <div className="row-btns">
        <TechSwitch v={t} set={v => { setT(v); setP(scenario.profiles[`${v}-${kind}`].nominalPower_W); }} />
        <Segmented label="Түрі" small value={kind} onChange={v => { setKind(v); setP(scenario.profiles[`${t}-${v}`].nominalPower_W); }} options={[{ value: 'out', label: 'Сыртқы' }, { value: 'in', label: 'Ішкі' }]} />
        <button className="btn sm" onClick={useCurrent}>{kk.demos.useCurrent}</button>
      </div>
      <NumberField label={`${kk.txPower} (RF)`} unit="Вт" value={p} min={0} max={prof.nominalPower_W * 4} step={prof.nominalPower_W / 40} digits={3} onChange={setP} />
      <NumberField label="L_total" unit="дБ" value={L} min={30} max={200} step={0.1} digits={2} onChange={setL} />
      <NumberField label="G_RX" unit="dBi" value={g} min={-5} max={10} step={0.5} digits={1} onChange={setG} />
      <NumberField label="L_sys" unit="дБ" value={ls} min={0} max={10} step={0.5} digits={1} onChange={setLs} />
      <NumberField label="A_dir" unit="дБ" value={a} min={0} max={30} step={0.5} digits={1} onChange={setA} />
      <Formula lhs="P" expr="10·lg(P_W·1000)" subst={`10·lg(${fmt(p, 3)}·1000)`} result={p > 0 ? `${fmt(wToDbm(p), 2)} дБм` : '—'} />
      <Formula lhs="EIRP_RS" expr="EIRP_RS0 + 10·lg(P/P0)" subst={`${fmt(prof.referenceEirp_dBm, 1)} + 10·lg(${fmt(p, 3)}/${fmt(prof.nominalPower_W, 2)})`} result={eirp === null ? kk.disabled : `${fmt(eirp, 2)} дБм`} />
      <Formula lhs="RSRP" expr="EIRP_RS + G_RX − L_total − L_sys − A_dir" subst={eirp === null ? undefined : `${fmt(eirp, 2)} + ${fmt(g, 1)} − ${fmt(L, 2)} − ${fmt(ls, 1)} − ${fmt(a, 1)}`}
        result={rsrp === null ? kk.noCoverage : `${fmt(rsrp, 2)} дБм`} />
      {rsrp !== null && <div className="bar-level" style={{ background: rsrpColor(rsrp) }}>{fmt(rsrp, 1)} дБм</div>}
      {range && <Formula lhs="L_max" expr="EIRP_RS + G_RX − L_sys − RSRP_min" result={`${fmt(range.lMax_dB, 2)} дБ`} />}
      <p className="muted small">EIRP_RS — бір анықтамалық ресурстағы модельдік мән; ол тарату усилениесін қамтиды, сондықтан G_TX қайта қосылмайды. 0 дБм = 1 мВт, 30 дБм = 1 Вт; −80 дБм −100 дБм-ден 100 есе күшті.</p>
    </div>
  );
}

function SinrDemo() {
  const { scenario, results } = useApp();
  const [t, setT] = useState<Tech>('LTE');
  const [s, setS] = useState(-80);
  const [i1, setI1] = useState(-95);
  const [i2, setI2] = useState(-110);
  const [q, setQ] = useState(1);
  // Ағымдағы сценарий: q және ең күшті сыртқы ұяшықтың орташа мәндері емес — тек q және шу параметрлері ауыстырылады
  const useCurrentSinr = () => {
    setQ(scenario.q);
    const P = results?.points[t];
    if (P) {
      // Ашық аумақтағы медиана RSRP пайдалы сигнал ретінде
      const v = Array.from(P.rsrp).filter(Number.isFinite).sort((x, y) => x - y);
      if (v.length) setS(Math.round(v[Math.floor(v.length / 2)] * 2) / 2);
    }
  };
  const N = noise_dBm(t === 'LTE' ? 15000 : 30000, 10);
  const I = dbmToMw(i1) + dbmToMw(i2);
  const v = sinr_dB(dbmToMw(s), I, q, dbmToMw(N));
  const th = (x: number) => Math.max(1, Math.min(10, (x + 130) / 6));
  return (
    <div>
      <div className="row-btns"><TechSwitch v={t} set={setT} /><button className="btn sm" onClick={useCurrentSinr}>{kk.demos.useCurrent}</button></div>
      <svg viewBox="0 0 300 110" className="demo-svg" role="img" aria-label="SINR">
        <g><path d="M30 90 L40 30 L50 90 M32 80h16" stroke="#239A72" strokeWidth={2} fill="none" /><text x={40} y={104} fontSize={10} textAnchor="middle">Пайдалы</text></g>
        <g><path d="M250 90 L260 30 L270 90 M252 80h16" stroke="#C65B59" strokeWidth={2} fill="none" /><text x={260} y={104} fontSize={10} textAnchor="middle">Кедергі 1</text></g>
        <g><path d="M200 30 L208 10 L216 30" stroke="#E19A57" strokeWidth={2} fill="none" /><text x={208} y={44} fontSize={9} textAnchor="middle">Кедергі 2</text></g>
        <rect x={140} y={55} width={20} height={34} rx={4} fill="#10243A" /><text x={150} y={104} fontSize={10} textAnchor="middle">UE</text>
        <line x1={45} y1={40} x2={140} y2={65} stroke="#239A72" strokeWidth={th(s)} strokeOpacity={0.8} />
        <line x1={255} y1={40} x2={160} y2={65} stroke="#C65B59" strokeWidth={th(i1)} strokeOpacity={0.7 * q + 0.1} />
        <line x1={208} y1={28} x2={158} y2={58} stroke="#E19A57" strokeWidth={th(i2)} strokeOpacity={0.7 * q + 0.1} />
      </svg>
      <NumberField label="S (пайдалы RSRP)" unit="дБм" value={s} min={-130} max={-40} step={0.5} digits={1} onChange={setS} />
      <NumberField label="I₁" unit="дБм" value={i1} min={-140} max={-40} step={0.5} digits={1} onChange={setI1} />
      <NumberField label="I₂" unit="дБм" value={i2} min={-140} max={-40} step={0.5} digits={1} onChange={setI2} />
      <NumberField label="q" value={q} min={0} max={1} step={0.05} digits={2} onChange={setQ} hint={kk.qHint} />
      <Formula lhs="N" expr="−174 + 10·lg SCS + NF" result={`${fmt(N, 2)} дБм`} />
      <Formula lhs="SINR" expr="10·lg(S/(q·I + N))" result={`${fmt(v, 2)} дБ`} />
      <div className="bar-level" style={{ background: sinrColor(v) }}>{fmt(v, 1)} дБ</div>
      <p className="muted small">{kk.sinrHint}. Пайдалы сигнал өзгермесе, кедергі күшейген сайын SINR төмендейді.</p>
    </div>
  );
}

function AntennaDemo() {
  const [dAz, setDAz] = useState(32.5);
  const [dEl, setDEl] = useState(0);
  const [user, setUser] = useState(30);
  const dl = directionalLoss(Math.sin(dAz * Math.PI / 180), Math.cos(dAz * Math.PI / 180), 0, 0, 0);
  const aDir = Math.min(30, 12 * (dAz / 65) ** 2 + 12 * (dEl / 65) ** 2);
  const pattern = useMemo(() => {
    const pts: string[] = [];
    for (let a = -180; a <= 180; a += 2) {
      const att = Math.min(30, 12 * (a / 65) ** 2);
      const r = 70 * (1 - att / 34);
      pts.push(`${100 + r * Math.sin(a * Math.PI / 180)},${100 - r * Math.cos(a * Math.PI / 180)}`);
    }
    return pts.join(' ');
  }, []);
  return (
    <div>
      <div className="demo-two">
        <svg viewBox="0 0 200 200" className="demo-svg" role="img" aria-label="Диаграмма">
          {[70, 47, 23].map(r => <circle key={r} cx={100} cy={100} r={r} fill="none" stroke="#DFE7EF" />)}
          <polygon points={pattern} fill="#155BB8" fillOpacity={0.15} stroke="#155BB8" />
          <line x1={100} y1={100} x2={100 + 80 * Math.sin(dAz * Math.PI / 180)} y2={100 - 80 * Math.cos(dAz * Math.PI / 180)} stroke="#C65B59" strokeWidth={2} />
          <text x={100} y={14} fontSize={10} textAnchor="middle">0° (негізгі бағыт)</text>
          <text x={100} y={196} fontSize={9} textAnchor="middle" fill="#536579">шеңберлер: 0 / −10 / −20 дБ</text>
        </svg>
        <svg viewBox="0 0 200 200" className="demo-svg" role="img" aria-label="Beamforming">
          <rect x={92} y={160} width={16} height={24} fill="#239A72" rx={3} />
          <g style={{ transform: `rotate(${user}deg)`, transformOrigin: '100px 165px', transition: 'transform 400ms cubic-bezier(.4,0,.2,1)' }}>
            <ellipse cx={100} cy={95} rx={18} ry={70} fill="#239A72" fillOpacity={0.25} stroke="#239A72" />
          </g>
          <rect x={100 + 120 * Math.sin(user * Math.PI / 180) - 6} y={165 - 120 * Math.cos(user * Math.PI / 180) - 9} width={12} height={18} rx={2} fill="#10243A" />
          <text x={100} y={196} fontSize={9} textAnchor="middle" fill="#536579">схемалық анимация</text>
        </svg>
      </div>
      <NumberField label="Δaz" unit="°" value={dAz} min={-180} max={180} step={0.5} digits={1} onChange={setDAz} />
      <NumberField label="Δel" unit="°" value={dEl} min={-90} max={90} step={0.5} digits={1} onChange={setDEl} />
      <Formula lhs="A_H" expr="min(30; 12·(Δaz/65)²)" result={`${fmt(dl.aH_dB, 2)} дБ`} />
      <Formula lhs="A_dir" expr="min(30; 12(Δaz/65)² + 12(Δel/65)²)" result={`${fmt(aDir, 2)} дБ`} />
      <NumberField label="Beamforming: пайдаланушы бұрышы" unit="°" value={user} min={-60} max={60} step={1} digits={0} onChange={setUser} />
      <Note>Beamforming жеке элементтер бойынша модельденбейді: анимация есептелген RSRP-ті өзгертпейді. 65° және 30 дБ — 3GPP TR 38.901 пішінінің жеңілдетілген параметрлері, Kathrein/AIR өлшенген диаграммасы емес.</Note>
    </div>
  );
}

function CapDemo() {
  const { scenario } = useApp();
  const [N, setN] = useState(4000);
  const [a, setA] = useState(0.3);
  const [v, setV] = useState(5);
  const [r, setR] = useState(0.2);
  const [p4, setP4] = useState(0.2);
  const [nl, setNl] = useState(38);
  const [nn, setNn] = useState(29);
  const useCurrent = () => {
    const L = scenario.load;
    setN(L.people); setA(L.activeFraction); setV(L.targetMbps); setR(L.reserve); setP4(L.lteFraction);
    setNl(scenario.cells.filter(c => c.tech === 'LTE' && c.enabled && c.power_W > 0).length);
    setNn(scenario.cells.filter(c => c.tech === 'NR' && c.enabled && c.power_W > 0).length);
  };
  const plan = N * a * v * (1 + r);
  const cL = cellCapacity_Mbps(scenario.profiles['LTE-in'].bandwidth_MHz, scenario.profiles['LTE-in'].eta, scenario.profiles['LTE-in'].kDL, scenario.beta);
  const cN = cellCapacity_Mbps(scenario.profiles['NR-in'].bandwidth_MHz, scenario.profiles['NR-in'].eta, scenario.profiles['NR-in'].kDL, scenario.beta);
  const rows: [Tech, number, number, number][] = [['LTE', plan * p4, nl, cL], ['NR', plan * (1 - p4), nn, cN]];
  return (
    <div>
      <button className="btn sm" onClick={useCurrent}>{kk.demos.useCurrent}</button>
      <NumberField label="N" value={N} min={0} max={10000} step={50} digits={0} onChange={setN} />
      <NumberField label="a" unit="%" value={a} scale={100} min={0} max={1} step={1} digits={1} onChange={setA} />
      <NumberField label="v" unit="Мбит/с" value={v} min={1} max={100} step={0.5} digits={1} onChange={setV} />
      <NumberField label="r" unit="%" value={r} scale={100} min={0} max={0.5} step={1} digits={1} onChange={setR} />
      <NumberField label="p4 (LTE)" unit="%" value={p4} scale={100} min={0} max={1} step={1} digits={1} onChange={setP4} />
      <NumberField label="LTE ұяшықтары" value={nl} min={0} max={120} step={1} digits={0} onChange={x => setNl(Math.round(x))} />
      <NumberField label="NR ұяшықтары" value={nn} min={0} max={120} step={1} digits={0} onChange={x => setNn(Math.round(x))} />
      <Formula lhs="C_plan" expr="N·a·v·(1+r)" result={mbps(plan, 1)} />
      {rows.map(([t, d, n, c]) => {
        const av = n * c;
        return (
          <div key={t} className="tech-card" style={{ borderLeftColor: TECH_COLOR[t] }}>
            <Formula lhs={`C_${t}`} expr={`${n}·${fmt(c, 1)}`} result={mbps(av, 1)} />
            <div className="kv"><span>{kk.required}</span><b>{mbps(d, 1)}</b></div>
            <div className={`kv ${av >= d ? 'txt-ok' : 'txt-bad'}`}><span>{av >= d ? kk.sufficient : kk.deficit}</span><b>{fmt(av - d, 1, { sign: true })} Мбит/с</b></div>
          </div>
        );
      })}
      <p className="muted small">Қарапайым мысал: барлық ұяшықтар ішкі ұяшық сыйымдылығымен саналады. Жоба есебі қабаттар мен аймақтар бойынша жүргізіледі.</p>
    </div>
  );
}
