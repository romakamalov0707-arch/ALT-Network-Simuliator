// Жүктеме және өткізу қабілеті панелі (ТЗ 7, 8, 11.4).
import React, { useMemo, useState } from 'react';
import { useApp } from './store';
import { Accordion, Badge, Formula, Note, NumberField, Stat } from './common';
import { TECH_COLOR } from './colors';
import { floorName, fmt, kk, mbps, techLabel, zoneName } from '../data/kk';
import { computeCapacity, demandSummary, threeTowerCapacity, zoneShares } from '../model/capacity';
import { buildPreset, DEFAULTS } from '../model/scenarios';
import { TECHS, type Scenario, type Tech } from '../model/types';

export function CapacityView() {
  const { scenario, update, results } = useApp();
  const L = scenario.load;
  const setLoad = (p: Partial<Scenario['load']>) => update(s => ({ ...s, load: { ...s.load, ...p } }));
  const cap = results?.capacity ?? computeCapacity(scenario, null, null, null);
  const d = demandSummary(scenario);
  const [vMax, setVMax] = useState(30);
  const shares = zoneShares(scenario);
  const rawSum = L.outdoorShare + scenario.campus.buildings.reduce((s, b) => s + b.share, 0);
  const anyDeficit = cap.deficits.length > 0 || TECHS.some(t => cap.byTech[t].headroom_Mbps < 0);

  const chart = useMemo(() => {
    const withCurrent = (p: Scenario): Scenario => ({ ...p, load: scenario.load, beta: scenario.beta, profiles: scenario.profiles });
    const rows: { name: string; LTE: number; NR: number }[] = [];
    const t3 = threeTowerCapacity(scenario);
    rows.push({ name: '3×3 сектор', LTE: t3.LTE, NR: t3.NR });
    for (const [n, label] of [['initial', '67 ұяшық'], ['expanded', '81 ұяшық'], ['optimizedCandidate', '83 ұяшық']] as const) {
      const c = computeCapacity(withCurrent(buildPreset(n)), null, null, null);
      rows.push({ name: label, LTE: c.byTech.LTE.available_Mbps, NR: c.byTech.NR.available_Mbps });
    }
    rows.push({ name: 'Ағымдағы', LTE: cap.byTech.LTE.available_Mbps, NR: cap.byTech.NR.available_Mbps });
    return rows;
  }, [scenario, cap]);

  return (
    <div className="panel-body">
      <Note>{kk.educationalNote} Таңдалған 4000, 30% және 5 Мбит/с — демонстрациялық сценарий, ALT статистикасы емес.</Note>
      <h4>{kk.load}</h4>
      <NumberField label={`${kk.users} (бір мезгілде) N`} value={L.people} min={0} max={10000} step={50} digits={0} def={DEFAULTS.load.people} onChange={v => setLoad({ people: Math.round(v) })} />
      <NumberField label={`Белсенділер үлесі a`} unit="%" value={L.activeFraction} scale={100} min={0} max={1} step={1} digits={1} def={DEFAULTS.load.activeFraction} onChange={v => setLoad({ activeFraction: v })} />
      <NumberField label={`${kk.targetSpeed} v`} unit="Мбит/с" value={L.targetMbps} min={1} max={vMax} step={0.5} digits={1} def={DEFAULTS.load.targetMbps} onChange={v => setLoad({ targetMbps: v })} />
      <label className="check small"><input type="checkbox" checked={vMax === 100} onChange={e => setVMax(e.target.checked ? 100 : 30)} /> 100 Мбит/с-қа дейін кеңейту</label>
      <NumberField label={`${kk.reserve} r`} unit="%" value={L.reserve} scale={100} min={0} max={0.5} step={1} digits={1} def={DEFAULTS.load.reserve} onChange={v => setLoad({ reserve: v })} />
      <NumberField label="LTE үлесі p4 (NR = 100% − p4)" unit="%" value={L.lteFraction} scale={100} min={0} max={1} step={1} digits={1} def={DEFAULTS.load.lteFraction} onChange={v => setLoad({ lteFraction: v })} />

      <div className="stats3">
        <Stat label={kk.activeUsers} value={fmt(d.active, 1)} />
        <Stat label="C_demand" value={mbps(d.demand, 1)} />
        <Stat label="C_plan (қормен)" value={mbps(d.plan, 1)} />
      </div>
      <Formula lhs="N_active" expr="N·a" subst={`${fmt(L.people, 0)}·${fmt(L.activeFraction, 3)}`} result={fmt(d.active, 2)} />
      <Formula lhs="C_plan" expr="N_active·v·(1+r)" subst={`${fmt(d.active, 2)}·${fmt(L.targetMbps, 2)}·${fmt(1 + L.reserve, 3)}`} result={mbps(d.plan, 2)} />

      <h4>{kk.required} / {kk.available}</h4>
      <table className="tbl">
        <thead><tr><th></th><th>{kk.users}</th><th>{kk.required}</th><th>{kk.available}</th><th>Қор</th><th>{kk.load}</th><th>Қажетті ұяшық</th></tr></thead>
        <tbody>
          {TECHS.map(t => {
            const b = cap.byTech[t];
            return (
              <tr key={t}>
                <td><span className="dotc" style={{ background: TECH_COLOR[t] }} />{techLabel(t)}</td>
                <td>{fmt(b.users, 1)}</td>
                <td>{mbps(b.demandNoReserve_Mbps, 1)} / <b>{mbps(b.demand_Mbps, 1)}</b></td>
                <td>{mbps(b.available_Mbps, 2)}<div className="muted small">{b.cells} {kk.cell.toLowerCase()}</div></td>
                <td className={b.headroom_Mbps < 0 ? 'txt-bad' : 'txt-ok'}>{fmt(b.headroom_Mbps, 2, { sign: true })}</td>
                <td>{b.loadPercent === null ? (b.demand_Mbps > 0 ? kk.deficit : kk.noLoad) : `${fmt(b.loadPercent, 2)}%`}</td>
                <td>{Number.isFinite(b.requiredCells) ? b.requiredCells : '∞'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Badge ok={!anyDeficit} yes={`${kk.sufficient} (технологиялар мен қабаттар бойынша)`} no={anyDeficit && cap.deficits.length ? `${kk.deficit}: ${cap.deficits.length} қабат/аймақ` : kk.insufficient} />
      {scenario.q < 1 && scenario.beta === 1 && <Note tone="warn">{kk.qBetaWarning}</Note>}
      <Note>{kk.capacityLimitation}</Note>

      <Accordion title={`${kk.deficit} / ${kk.overload} (${cap.deficits.length})`} open={cap.deficits.length > 0}>
        {cap.deficits.length === 0 ? <p className="txt-ok">{kk.sufficient}: барлық қабаттарда номиналды өткізу қабілеті жеткілікті.</p> : (
          <table className="tbl small">
            <thead><tr><th>Аймақ</th><th>{kk.floor}</th><th>Техн.</th><th>{kk.required}</th><th>{kk.available}</th></tr></thead>
            <tbody>{cap.deficits.map((f, i) => (
              <tr key={i}><td>{zoneName(f.zoneId)}</td><td>{f.floor === null ? '—' : floorName(f.floor)}</td><td>{f.tech}</td><td className="txt-bad">{fmt(f.demand_Mbps, 2)}</td><td>{fmt(f.available_Mbps, 0)}</td></tr>
            ))}</tbody>
          </table>
        )}
      </Accordion>

      <Accordion title="Аймақтар бойынша үлестер және жүктеме">
        <p className="muted small">Үлестер қосындысы әрқашан 100%-ға нормаланады. Ағымдағы енгізілген қосынды: {fmt(rawSum * 100, 1)}%.</p>
        <NumberField label={`${kk.outdoor}`} unit="%" value={L.outdoorShare} scale={100} min={0} max={1} step={1} digits={1} def={DEFAULTS.load.outdoorShare} onChange={v => setLoad({ outdoorShare: v })} />
        {scenario.campus.buildings.map(b => (
          <NumberField key={b.id} label={`${b.id}-блок`} unit="%" value={b.share} scale={100} min={0} max={1} step={1} digits={1}
            def={DEFAULTS.campus.buildings.find(x => x.id === b.id)?.share}
            onChange={v => update(s => ({ ...s, campus: { ...s.campus, buildings: s.campus.buildings.map(x => (x.id === b.id ? { ...x, share: v } : x)) } }))} />
        ))}
        {Math.abs(rawSum - 1) > 1e-9 && <Note tone="warn">Қосынды 100% емес — есептеуде нормаланған үлестер қолданылады: {[...shares.entries()].map(([z, v]) => `${zoneName(z)} ${fmt(v * 100, 1)}%`).join(', ')}</Note>}
        <table className="tbl small">
          <thead><tr><th>Аймақ</th><th>Үлес</th>{TECHS.map(t => <th key={t}>{t}: қажет / бар</th>)}</tr></thead>
          <tbody>
            {[0, ...scenario.campus.buildings.map(b => b.id)].map(z => (
              <tr key={z}>
                <td>{zoneName(z)}</td><td>{fmt((shares.get(z) ?? 0) * 100, 1)}%</td>
                {TECHS.map(t => {
                  const zc = cap.zones.find(x => x.zoneId === z && x.tech === t);
                  return <td key={t} className={zc?.deficit ? 'txt-bad' : ''}>{fmt(zc?.demand_Mbps, 1)} / {fmt(zc?.available_Mbps, 0)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Accordion>

      <Accordion title="Қызмет көрсететін ұяшық режимі (қосымша)">
        <p className="muted small">Сұраныс тор аудандары бойынша бөлінеді, әр қамтылған нүкте таңдалған ұяшыққа бекітіледі. Қамтылмаған пайдаланушылар жалпы сұраныстан алынбайды.</p>
        {TECHS.map(t => (
          <div key={t} className="kv"><span>{techLabel(t)}: қамтылмаған</span><b>{fmt(cap.uncovered[t].users, 1)} пайд. · {mbps(cap.uncovered[t].demand_Mbps, 1)}</b></div>
        ))}
        <table className="tbl small">
          <thead><tr><th>{kk.cell}</th><th>{kk.users}</th><th>{kk.required}</th><th>C</th><th>{kk.load}</th></tr></thead>
          <tbody>{[...cap.cellLoads].sort((a, b) => (b.loadPercent ?? 0) - (a.loadPercent ?? 0)).slice(0, 12).map(l => (
            <tr key={l.cellId}><td>{l.cellId}</td><td>{fmt(l.users, 1)}</td><td>{fmt(l.demand_Mbps, 1)}</td><td>{fmt(l.capacity_Mbps, 0)}</td>
              <td className={(l.loadPercent ?? 0) > 100 ? 'txt-bad' : ''}>{l.users > 0 ? `${fmt(l.loadPercent, 1)}%` : kk.noLoad}</td></tr>
          ))}</tbody>
        </table>
      </Accordion>

      <h4>Конфигурацияларды салыстыру</h4>
      <CapChart rows={chart} demand={{ LTE: cap.byTech.LTE.demand_Mbps, NR: cap.byTech.NR.demand_Mbps }} />
      <p className="muted small">Ағымдағы жүктеме, η, k_DL және β бойынша есептелген. Бұл салыстыру тек нақты конфигурацияларға қатысты; кез келген үш алаңды шешім жеткіліксіз екенін дәлелдемейді.</p>
    </div>
  );
}

function CapChart({ rows, demand }: { rows: { name: string; LTE: number; NR: number }[]; demand: Record<Tech, number> }) {
  return (
    <div className="capchart">
      {TECHS.map(t => {
        const max = Math.max(demand[t], ...rows.map(r => r[t])) * 1.08 || 1;
        return (
          <div key={t} className="cc-block">
            <div className="cc-title"><span className="dotc" style={{ background: TECH_COLOR[t] }} />{techLabel(t)} · {kk.required}: {mbps(demand[t], 0)}</div>
            {rows.map(r => {
              const ok = r[t] >= demand[t] - 1e-9;
              return (
                <div key={r.name} className="cc-row">
                  <span className="cc-name">{r.name}</span>
                  <span className="cc-bar-wrap">
                    <span className="cc-bar" style={{ width: `${(r[t] / max) * 100}%`, background: TECH_COLOR[t], opacity: ok ? 1 : 0.55 }} />
                    <span className="cc-req" style={{ left: `${(demand[t] / max) * 100}%` }} title={kk.required} />
                  </span>
                  <span className={`cc-val ${ok ? '' : 'txt-bad'}`}>{fmt(r[t], 0)} {ok ? '✓' : '✕'}</span>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
