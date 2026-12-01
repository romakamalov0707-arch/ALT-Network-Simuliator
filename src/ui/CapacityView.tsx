// Жүктеме және өткізу қабілеті панелі (ТЗ 7, 8, 11.4; доработка 10–11).
import React, { useMemo, useState } from 'react';
import { useApp } from './store';
import { Accordion, Badge, Formula, Note, NumberField, Segmented, Stat } from './common';
import { TECH_COLOR } from './colors';
import { floorName, fmt, kk, mbps, techLabel, zoneName } from '../data/kk';
import { computeCapacity, demandSummary, threeTowerCapacity, zoneShares } from '../model/capacity';
import { buildPreset, DEFAULTS } from '../model/scenarios';
import { TECHS, type AssignmentResult, type Scenario, type Tech } from '../model/types';
import type { SensRow } from '../model/optimize';
import { Hint } from './Equipment';

export function CapacityView() {
  const { scenario, update, results, ui, setUi, pushFocus } = useApp();
  const L = scenario.load;
  const setLoad = (p: Partial<Scenario['load']>) => update(s => ({ ...s, load: { ...s.load, ...p } }));
  const cap = results?.capacity ?? computeCapacity(scenario, null, null, null);
  const d = demandSummary(scenario);
  const [vMax, setVMax] = useState(30);
  const shares = zoneShares(scenario);
  const rawSum = L.outdoorShare + scenario.campus.buildings.reduce((s, b) => s + b.share, 0);
  const A: AssignmentResult | null = ui.assignMode === 'balanced' ? cap.balanced : cap.maxRsrp;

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

  const openCell = (id: string) => {
    const c = scenario.cells.find(x => x.id === id);
    if (!c) return;
    setUi({ drawer: null });
    if (c.siteId) pushFocus({ kind: 'station', siteId: c.siteId, tech: c.tech });
    else pushFocus({ kind: 'dot', cellId: c.id, block: c.zoneId, floor: c.floor });
  };
  const openFloor = (z: number, f: number | null) => { if (z > 0 && f !== null) { setUi({ drawer: null }); pushFocus({ kind: 'building', block: z, floor: f }); } };

  return (
    <div className="panel-body">
      <Note>{kk.educationalNote} 4000 адам, 30% және 5 Мбит/с — демонстрациялық сценарий, ALT статистикасы емес.</Note>
      <h4>{kk.load}</h4>
      <NumberField label={`${kk.users} (бір мезгілде) N`} value={L.people} min={0} max={10000} step={50} digits={0} def={DEFAULTS.load.people} onChange={v => setLoad({ people: Math.round(v) })} />
      <NumberField label="Белсенділер үлесі a" unit="%" value={L.activeFraction} scale={100} min={0} max={1} step={1} digits={1} def={DEFAULTS.load.activeFraction} onChange={v => setLoad({ activeFraction: v })} />
      <NumberField label={`${kk.targetSpeed} v`} unit="Мбит/с" value={L.targetMbps} min={1} max={vMax} step={0.5} digits={1} def={DEFAULTS.load.targetMbps} onChange={v => setLoad({ targetMbps: v })} />
      <label className="check small"><input type="checkbox" checked={vMax === 100} onChange={e => setVMax(e.target.checked ? 100 : 30)} /> 100 Мбит/с-қа дейін кеңейту</label>
      <NumberField label={`${kk.reserve} r`} unit="%" value={L.reserve} scale={100} min={0} max={0.5} step={1} digits={1} def={DEFAULTS.load.reserve} onChange={v => setLoad({ reserve: v })} />
      <NumberField label="LTE үлесі p4 (NR = 100% − p4)" unit="%" value={L.lteFraction} scale={100} min={0} max={1} step={1} digits={1} def={DEFAULTS.load.lteFraction} onChange={v => setLoad({ lteFraction: v })} />

      <div className="stats3">
        <Stat label={kk.activeUsers} value={fmt(d.active, 1)} />
        <Stat label="C_demand (v)" value={mbps(d.demand, 1)} />
        <Stat label="C_plan (1+r)" value={mbps(d.plan, 1)} />
      </div>
      <Formula lhs="C_plan" expr="N·a·v·(1+r)" subst={`${fmt(L.people, 0)}·${fmt(L.activeFraction, 3)}·${fmt(L.targetMbps, 2)}·${fmt(1 + L.reserve, 3)}`} result={mbps(d.plan, 2)} />

      <h4>Нақты бөлу <Hint term="covcap" /></h4>
      <Segmented label="Бөлу режимі" value={ui.assignMode} onChange={v => setUi({ assignMode: v })}
        options={[{ value: 'balanced', label: kk.modeBalanced }, { value: 'maxRsrp', label: kk.modeMax }]} />
      <p className="muted small">
        {ui.assignMode === 'balanced'
          ? 'Әр нүкте тек RSRP және SINR талаптарынан өтетін ұяшықтарға бекітіледі. Ұяшықтардың сыйымдылығы асырылмайды (максимал ағын алгоритмі); сыйымдылық жетпесе — сұраныс «өтелмеді» деп саналады.'
          : 'Әр нүкте ең күшті RSRP ұяшығына бекітіледі; сыйымдылықтан асқан бөлік өтелмейді. Бұл режим артық жүктелген ұяшықтарды көрсетеді.'}
      </p>
      {A && (
        <div className="geo-wrap">
          <table className="tbl">
            <thead><tr><th></th><th>{kk.required}</th><th>{kk.served}</th><th>{kk.unserved}</th><th>{kk.uncoveredDemand}</th><th>Қор жетпейді</th></tr></thead>
            <tbody>
              {TECHS.map(t => {
                const b = A.byTech[t];
                return (
                  <tr key={t}>
                    <td><span className="dotc" style={{ background: TECH_COLOR[t] }} />{techLabel(t)}</td>
                    <td>{fmt(b.demand_Mbps, 1)}</td>
                    <td className="txt-ok">{fmt(b.served_Mbps, 1)}</td>
                    <td className={b.unserved_Mbps > 0.5 ? 'txt-bad' : ''}>{fmt(b.unserved_Mbps, 1)}<div className="muted small">{fmt(b.unservedUsers, 1)} пайд.</div></td>
                    <td className={b.uncovered_Mbps > 0.5 ? 'txt-bad' : ''}>{fmt(b.uncovered_Mbps, 1)}<div className="muted small">{fmt(b.uncoveredUsers, 1)} пайд.</div></td>
                    <td>{fmt(b.planShortfall_Mbps, 1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="muted small">Мбит/с. Өтелген + сыйымдылық жетпеген + қамтусыз = сұраныс (пайдаланушылар екі рет саналмайды).</p>
        </div>
      )}

      <h4>{kk.capacity}: номиналды, қолжетімді, жоғалған</h4>
      <table className="tbl">
        <thead><tr><th></th><th>{kk.nominalCap}</th><th>β-мен</th><th>{kk.capLoss}</th><th>Пайдаланылмаған</th><th>{kk.cells}</th></tr></thead>
        <tbody>
          {TECHS.map(t => {
            const b = cap.byTech[t];
            const served = cap.balanced?.byTech[t].served_Mbps ?? 0;
            return (
              <tr key={t}>
                <td><span className="dotc" style={{ background: TECH_COLOR[t] }} />{t}</td>
                <td>{fmt(b.nominal_Mbps, 1)}</td><td>{fmt(b.available_Mbps, 2)}</td>
                <td>{fmt(b.nominal_Mbps - b.available_Mbps, 2)}</td>
                <td>{fmt(Math.max(0, b.available_Mbps - served), 1)}</td>
                <td>{b.cells}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="muted small">Сыйымдылықтың қосындысы сұраныстан көп болса да, ол жеткілікті дегенді білдірмейді: пайдаланушылар тек сапа талаптарына сай ұяшықтармен ғана қызмет ала алады. «Пайдаланылмаған» — пайдаланушыларға қолжетімсіз жерде тұрған немесе бос сыйымдылық.</p>
      {scenario.q < 1 && scenario.beta === 1 && <Note tone="warn">{kk.qBetaWarning}</Note>}

      {A && (
        <Accordion title={`Ұяшықтар жүктемесі (${A.cells.filter(c => c.overloaded).length} артық жүктелген)`} open={ui.assignMode === 'maxRsrp'}>
          <table className="tbl small">
            <thead><tr><th>{kk.cell}</th><th>{kk.users}</th><th>Бекітілген, Мбит/с</th><th>C</th><th>{kk.load}</th><th>(1+r)</th></tr></thead>
            <tbody>{[...A.cells].sort((a, b) => (b.loadPercent ?? 0) - (a.loadPercent ?? 0)).slice(0, 16).map(l => (
              <tr key={l.cellId} className="clickable" onClick={() => openCell(l.cellId)}>
                <td>{l.cellId}</td><td>{fmt(l.users, 1)}</td><td>{fmt(l.demand_Mbps, 1)}</td><td>{fmt(l.capacity_Mbps, 0)}</td>
                <td className={l.overloaded ? 'txt-bad' : ''}>{l.users > 0 ? `${fmt(l.loadPercent, 0)}%` : kk.noLoad}</td>
                <td className={(l.planLoadPercent ?? 0) > 100 ? 'txt-bad' : ''}>{l.users > 0 ? `${fmt(l.planLoadPercent, 0)}%` : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </Accordion>
      )}

      {A && (
        <Accordion title={`Мәселелі қабаттар: ${kk.problemFloors(A.problemFloors, A.problemPairs)}`} open>
          {A.problemPairs === 0 ? <p className="txt-ok">Барлық қабаттарда сұраныс өтеледі.</p> : (
            <table className="tbl small">
              <thead><tr><th>Аймақ</th><th>{kk.floor}</th><th>Техн.</th><th>{kk.required}</th><th>{kk.unserved}</th><th>Қамтусыз</th></tr></thead>
              <tbody>{A.floors.filter(f => f.unserved_Mbps > Math.max(0.5, 0.01 * f.demand_Mbps)).sort((a, b) => b.unserved_Mbps - a.unserved_Mbps).map((f, i) => (
                <tr key={i} className="clickable" onClick={() => openFloor(f.zoneId, f.floor)}>
                  <td>{zoneName(f.zoneId)}</td><td>{f.floor === null ? '—' : floorName(f.floor)}</td><td>{f.tech}</td>
                  <td>{fmt(f.demand_Mbps, 1)}</td><td className="txt-bad">{fmt(f.unserved_Mbps, 1)}</td><td>{fmt(f.uncovered_Mbps, 1)}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
          <p className="muted small">Қабат «мәселелі»: өтелмеген сұраныс &gt; max(0,5 Мбит/с; қабат сұранысының 1%).</p>
        </Accordion>
      )}

      <Accordion title={`Жоспарлау әдісі (әр қабат тек өз ұяшықтарымен): ${cap.planningDeficits.length} тапшылық`}>
        <p className="muted small">ТЗ 7.2 бойынша қарапайым тексеру: қабаттың жоспарлық сұранысы (1+r қорымен) тек сол қабаттағы ұяшықтардың сыйымдылығымен салыстырылады. Нақты пайдаланушыларды бөлуді ескермейді.</p>
        {cap.planningDeficits.length === 0 ? <p className="txt-ok">{kk.sufficient}</p> : (
          <table className="tbl small">
            <thead><tr><th>Аймақ</th><th>{kk.floor}</th><th>Техн.</th><th>{kk.required}</th><th>{kk.available}</th></tr></thead>
            <tbody>{cap.planningDeficits.map((f, i) => (
              <tr key={i}><td>{zoneName(f.zoneId)}</td><td>{f.floor === null ? '—' : floorName(f.floor)}</td><td>{f.tech}</td><td className="txt-bad">{fmt(f.demand_Mbps, 2)}</td><td>{fmt(f.available_Mbps, 0)}</td></tr>
            ))}</tbody>
          </table>
        )}
      </Accordion>

      <Accordion title="Аймақтар бойынша үлестер">
        <p className="muted small">Үлестер қосындысы әрқашан 100%-ға нормаланады. Енгізілген қосынды: {fmt(rawSum * 100, 1)}%.</p>
        <NumberField label={kk.outdoor} unit="%" value={L.outdoorShare} scale={100} min={0} max={1} step={1} digits={1} def={DEFAULTS.load.outdoorShare} onChange={v => setLoad({ outdoorShare: v })} />
        {scenario.campus.buildings.map(b => (
          <NumberField key={b.id} label={`${b.id}-блок`} unit="%" value={b.share} scale={100} min={0} max={1} step={1} digits={1}
            def={DEFAULTS.campus.buildings.find(x => x.id === b.id)?.share}
            onChange={v => update(s => ({ ...s, campus: { ...s.campus, buildings: s.campus.buildings.map(x => (x.id === b.id ? { ...x, share: v } : x)) } }))} />
        ))}
        {Math.abs(rawSum - 1) > 1e-9 && <Note tone="warn">Қосынды 100% емес — нормаланған үлестер қолданылады: {[...shares.entries()].map(([z, v]) => `${zoneName(z)} ${fmt(v * 100, 1)}%`).join(', ')}</Note>}
      </Accordion>

      <SensitivityBlock />

      <h4>Конфигурацияларды салыстыру (номиналды сыйымдылық)</h4>
      <CapChart rows={chart} demand={{ LTE: cap.byTech.LTE.demand_Mbps, NR: cap.byTech.NR.demand_Mbps }} />
      <p className="muted small">Ағымдағы жүктеме, η, k_DL және β бойынша. Тек қосынды сыйымдылық — пайдаланушыларды нақты бөлуді ескермейді.</p>
      <Badge ok={cap.deficits.length === 0} yes={kk.sufficient} no={`${kk.deficit}: ${cap.deficits.length} «қабат—технология» жұбы`} />
    </div>
  );
}

function SensitivityBlock() {
  const { scenario, sensitivity } = useApp();
  const [rows, setRows] = useState<SensRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const qs = [1, 0.5, 0.25, 0.1], betas = [1, 0.9, 0.75, 0.5];
  const run = async () => {
    setBusy(true); setErr(null);
    try { setRows(await sensitivity(scenario, qs, betas)); } catch (e) { setErr(String(e)); }
    setBusy(false);
  };
  const oT = scenario.thresholds.outdoorCoverage * 100, iT = scenario.thresholds.indoorCoverage * 100;
  return (
    <Accordion title={`${kk.sensitivity} (q × β)`}>
      <p className="muted small">Әр комбинация толық қайта есептеледі. q қамту мен SINR-ге, β тек сыйымдылыққа әсер етеді; олардың арасында автоматты байланыс жоқ. Ұяшықта: ашық/ішкі қамту, % және өтелген сұраныс үлесі.</p>
      <button className="btn sm primary" onClick={run} disabled={busy}>{busy ? kk.recalculating : kk.sensRun}</button>
      {err && <Note tone="warn">{kk.calcError}: {err}</Note>}
      {rows && (
        <div className="geo-wrap">
          <table className="tbl small sens">
            <thead><tr><th>q \ β</th>{betas.map(b => <th key={b}>β = {fmt(b, 2)}</th>)}</tr></thead>
            <tbody>{qs.map(q => (
              <tr key={q}>
                <th>q = {fmt(q, 2)}</th>
                {betas.map(b => {
                  const r = rows.find(x => x.q === q && x.beta === b)!;
                  const covOk = (r.outdoor ?? 0) >= oT && (r.indoor ?? 0) >= iT;
                  const sv = r.demand > 0 ? (100 * r.served) / r.demand : null;
                  return (
                    <td key={b} className={covOk && (sv ?? 0) >= 99.9 ? 'cell-ok' : covOk ? 'cell-mid' : 'cell-bad'}>
                      {fmt(r.outdoor, 1)} / {fmt(r.indoor, 1)}
                      <div>{sv === null ? kk.noLoad : `өтелді ${fmt(sv, 1)}%`}</div>
                    </td>
                  );
                })}
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </Accordion>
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
