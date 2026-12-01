// Мәзір: карта, жабдықтар, пайдаланушылар, есептеу, модель туралы.
import React from 'react';
import { useApp, type Panel } from './store';
import { Accordion, Formula, Icon, Note, NumberField, Segmented, Stat, Toggle } from './common';
import { FormulaPanel } from './FormulaPanel';
import { TECH_COLOR } from './colors';
import { floorName, fmt, kk, mbps, pct, techLabel } from '../data/kk';
import { SOURCES } from '../data/equipment';
import { TERMS, TERM_ORDER } from '../data/glossary';
import { DEFAULTS, indoorOn, setIndoor } from '../model/scenarios';
import { floorList } from '../model/geometry';
import { TECHS } from '../model/types';

const NAV: { id: Panel; icon: string; label: string }[] = [
  { id: 'map', icon: 'map', label: kk.map },
  { id: 'equipment', icon: 'antenna', label: kk.equipment },
  { id: 'load', icon: 'users', label: kk.users },
  { id: 'calc', icon: 'calc', label: 'Есептеу' },
  { id: 'about', icon: 'info', label: 'Модель туралы' },
];

export function Drawer() {
  const { ui, setUi } = useApp();
  if (!ui.drawer) return null;
  const cur = NAV.find(n => n.id === ui.drawer) ?? NAV[0];
  return (
    <aside className="drawer" aria-label={kk.menu}>
      <div className="drawer-head">
        <h2>{cur.label}</h2>
        <button className="icon-btn" onClick={() => setUi({ drawer: null })} aria-label={kk.close}><Icon name="close" /></button>
      </div>
      <nav className="drawer-nav" aria-label={kk.menu}>
        {NAV.map(n => (
          <button key={n.id} className={n.id === cur.id ? 'on' : ''} aria-current={n.id === cur.id} onClick={() => setUi({ drawer: n.id })}>
            <Icon name={n.icon} /><span>{n.label}</span>
          </button>
        ))}
      </nav>
      <div className="drawer-body">
        {cur.id === 'map' && <MapPanel />}
        {cur.id === 'equipment' && <EquipmentPanel />}
        {cur.id === 'load' && <LoadPanel />}
        {cur.id === 'calc' && <FormulaPanel />}
        {cur.id === 'about' && <AboutPanel />}
      </div>
    </aside>
  );
}

function MapPanel() {
  const { ui, setUi, results, scenario, pushFocus } = useApp();
  return (
    <div className="panel-body">
      <Segmented label={kk.technology} value={ui.tech} onChange={v => setUi({ tech: v })} options={[{ value: 'LTE', label: '4G' }, { value: 'NR', label: '5G' }, { value: 'both', label: kk.both }]} />
      <Segmented label="Карта қабаты" value={ui.layer} onChange={v => setUi({ layer: v })} options={[{ value: 'rsrp', label: 'Сигнал қуаты' }, { value: 'pass', label: kk.coverage }, { value: 'off', label: kk.layerOff }]} />
      <Toggle checked={ui.showBeams} onChange={v => setUi({ showBeams: v })} label={kk.showBeams} />
      <Toggle checked={ui.pointMode} onChange={v => setUi({ pointMode: v, editMode: false })} label={`${kk.inspectPoint} (картаны басыңыз)`} />
      <Toggle checked={ui.editMode} onChange={v => setUi({ editMode: v, pointMode: false })} label={`${kk.editPosition} (станцияны сүйреңіз)`} />
      <h4>Аймақтар бойынша қамту (RSRP ≥ {fmt(scenario.thresholds.rsrp_dBm, 0)} дБм)</h4>
      <table className="tbl">
        <thead><tr><th>Аймақ</th><th>4G</th><th>5G</th><th>{kk.both}</th></tr></thead>
        <tbody>
          {results?.coverage.zones.map(z => (
            <tr key={z.key} className={z.zoneId > 0 ? 'clickable' : ''} onClick={() => z.zoneId > 0 && pushFocus({ kind: 'building', block: z.zoneId, floor: 1 })}>
              <td>{z.zoneId === 0 ? kk.outdoor : `${z.zoneId}-блок`}</td><td>{pct(z.rsrpOnly.LTE)}</td><td>{pct(z.rsrpOnly.NR)}</td><td><b>{pct(z.rsrpOnly.any)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">Блокты басыңыз — оның қабаттары ашылады.</p>
    </div>
  );
}

function EquipmentPanel() {
  const { scenario, update, pushFocus } = useApp();
  const setCell = (id: string, enabled: boolean) => update(s => ({ ...s, cells: s.cells.map(c => (c.id === id ? { ...c, enabled } : c)) }));
  return (
    <div className="panel-body">
      <h4>Сыртқы базалық станциялар (4G + 5G)</h4>
      {scenario.sites.map(site => (
        <div key={site.id} className="eq-site">
          <div className="row-between">
            <b>{site.id}</b>
            <span className="row-btns">
              <button className="btn sm" onClick={() => pushFocus({ kind: 'station', siteId: site.id, tech: 'LTE' })}>4G ашу</button>
              <button className="btn sm" onClick={() => pushFocus({ kind: 'station', siteId: site.id, tech: 'NR' })}>5G ашу</button>
            </span>
          </div>
          <div className="eq-cells">
            {scenario.cells.filter(c => c.siteId === site.id).map(c => (
              <label key={c.id} className="check"><input type="checkbox" checked={c.enabled} onChange={e => setCell(c.id, e.target.checked)} />
                <span className="dotc" style={{ background: TECH_COLOR[c.tech] }} />{c.id} · {fmt(c.power_W, 0)} Вт</label>
            ))}
          </div>
        </div>
      ))}
      <h4>Ішкі радиомодульдер (Radio Dot)</h4>
      <Toggle checked={indoorOn(scenario)} onChange={v => update(s => setIndoor(s, v))} label="Барлық ішкі радиомодульдер" />
      <p className="muted small">Өшіріп-қосып көріңіз: ғимарат ішіндегі және жертөледегі қамту қалай өзгереді.</p>
      {scenario.campus.buildings.map(b => {
        const list = scenario.cells.filter(c => !c.siteId && c.zoneId === b.id);
        return (
          <Accordion key={b.id} title={<span><span className="dotc" style={{ background: b.color }} />{b.id}-блок · 4G {list.filter(c => c.tech === 'LTE').length} / 5G {list.filter(c => c.tech === 'NR').length}</span>}>
            {floorList(b).reverse().map(k => (
              <div key={k} className="eq-floor">
                <button className="link-btn" onClick={() => pushFocus({ kind: 'building', block: b.id, floor: k })}>{floorName(k)}</button>
                <div className="eq-cells">
                  {list.filter(c => c.floor === k).map(c => (
                    <button key={c.id} className="link-btn" style={{ color: TECH_COLOR[c.tech] }} onClick={() => pushFocus({ kind: 'dot', cellId: c.id, block: b.id, floor: k })}>{c.id}{c.enabled ? '' : ' (өшірулі)'}</button>
                  ))}
                </div>
              </div>
            ))}
          </Accordion>
        );
      })}
    </div>
  );
}

function LoadPanel() {
  const { scenario, update, results } = useApp();
  const L = scenario.load;
  const setLoad = (p: Partial<typeof L>) => update(s => ({ ...s, load: { ...s.load, ...p } }));
  const cap = results?.capacity;
  const active = L.people * L.activeFraction;
  const demand = active * L.targetMbps;
  return (
    <div className="panel-body">
      <p className="small">Пайдаланушылар санын өзгертіп, желінің болжамды өткізу қабілеті жететінін тексеріңіз. Сигнал картасы пайдаланушылар санына байланысты емес.</p>
      <NumberField label="Кампустағы адамдар саны N" value={L.people} min={0} max={10000} step={50} digits={0} def={DEFAULTS.load.people} onChange={v => setLoad({ people: Math.round(v) })} />
      <NumberField label="Бір уақытта интернетті белсенді қолданатындар a" unit="%" value={L.activeFraction} scale={100} min={0} max={1} step={1} digits={0} def={DEFAULTS.load.activeFraction} onChange={v => setLoad({ activeFraction: v })} />
      <NumberField label="Бір адамға қажетті жылдамдық v" unit="Мбит/с" value={L.targetMbps} min={1} max={30} step={0.5} digits={1} def={DEFAULTS.load.targetMbps} onChange={v => setLoad({ targetMbps: v })} />
      <NumberField label="4G қолданатындар үлесі (қалғаны — 5G)" unit="%" value={L.lteFraction} scale={100} min={0} max={1} step={1} digits={0} def={DEFAULTS.load.lteFraction} onChange={v => setLoad({ lteFraction: v })} />
      <div className="stats2">
        <Stat label="Белсенді пайдаланушылар" value={fmt(active, 0)} />
        <Stat label="Қажетті жалпы жылдамдық" value={mbps(demand, 0)} />
      </div>
      {cap && (
        <table className="tbl">
          <thead><tr><th></th><th>Қажет</th><th>Болжамды сыйымдылық</th><th>Ұяшықтар</th></tr></thead>
          <tbody>{TECHS.map(t => {
            const b = cap.byTech[t];
            const ok = b.available_Mbps >= b.demandNoReserve_Mbps;
            return (
              <tr key={t}>
                <td><span className="dotc" style={{ background: TECH_COLOR[t] }} />{techLabel(t)}</td>
                <td>{mbps(b.demandNoReserve_Mbps, 0)}</td>
                <td className={ok ? 'txt-ok' : 'txt-bad'}>{mbps(b.available_Mbps, 0)} {ok ? '✓' : '✕'}</td>
                <td>{b.cells}</td>
              </tr>
            );
          })}</tbody>
        </table>
      )}
      <Accordion title="Есептеу">
        <Formula lhs="N_белсенді" expr="N · a" subst={`${fmt(L.people, 0)} · ${fmt(L.activeFraction, 2)}`} result={fmt(active, 0)} />
        <Formula lhs="Сұраныс" expr="N_белсенді · v" subst={`${fmt(active, 0)} · ${fmt(L.targetMbps, 1)}`} result={mbps(demand, 0)} />
        {cap && TECHS.map(t => {
          const p = scenario.profiles[t === 'LTE' ? 'LTE-in' : 'NR-in'];
          return <Formula key={t} lhs={`C_${t}`} expr="Σ (B · η · k_DL) барлық қосулы ұяшықтар" subst={`${cap.byTech[t].cells} ұяшық, мыс. ішкі: ${fmt(p.bandwidth_MHz, 0)}·${fmt(p.eta, 0)}·${fmt(p.kDL, 2)} = ${fmt(p.bandwidth_MHz * p.eta * p.kDL, 0)} Мбит/с`} result={mbps(cap.byTech[t].available_Mbps, 0)} />;
        })}
        <p className="muted small">Бұл жалпы баға: пайдаланушылар барлық ұяшықтарға біркелкі тарайды деп саналады. Нақты желіде кейбір ұяшықтар артық жүктелуі мүмкін (толығырақ — «Модель туралы»).</p>
      </Accordion>
    </div>
  );
}

function AboutPanel() {
  const { results, scenario } = useApp();
  const c = results?.coverage;
  return (
    <div className="panel-body prose">
      <p><b>{kk.title}</b> — ALT University кампусында 4G/5G мобильді желісі қалай жобаланатынын көрсететін оқу сайты. Үш сыртқы базалық станция ашық аумақты қамтиды, ал ішкі радиомодульдер бөлмелер мен жертөлелердегі сигналды жақсартады.</p>
      <Note tone="warn">{kk.educationalNote} Карта — жеңілдетілген оқу бағасы, мобильді байланыстың кепілі емес.</Note>

      <h4>Сайт қалай есептейді (5 қадам)</h4>
      <ol>
        <li><b>Қашықтық</b> антеннадан телефонға дейін: d = √(Δx² + Δy² + Δz²).</li>
        <li><b>FSPL</b> — еркін кеңістіктегі әлсіреу: 32,44 + 20·lg f + 20·lg d.</li>
        <li><b>Қабырғалар мен жабындар</b> әр қиылысқа шартты шығын қосады (мыс. 4G: сыртқы қабырға 12 дБ, жабын 15 дБ).</li>
        <li><b>RSRP</b> — қабылданатын сигнал қуаты: EIRP − барлық шығындар. RSRP ≥ −100 дБм болса, нүкте «қамтылған».</li>
        <li><b>Өткізу қабілеті</b>: C = B·η·k_DL әр ұяшыққа, барлық ұяшықтардың қосындысы сұраныспен (N·a·v) салыстырылады.</li>
      </ol>

      <h4>{kk.limitations}</h4>
      <ul>
        <li><b>Кедергілер ескерілмейді.</b> Карта тек сигнал қуатын (RSRP) көрсетеді. Нақты желіде көрші станциялардың сигналдары бір-біріне кедергі жасайды (SINR). Сол модель бойынша, кедергіні ескерсек (SINR ≥ 5 дБ), қамту төменірек: ашық аумақ {pct(c?.outdoor.dl.any)}, ғимарат іші {pct(c?.indoor.dl.any)} (қазір картада: {pct(c?.outdoor.rsrpOnly.any)} және {pct(c?.indoor.rsrpOnly.any)}).</li>
        <li><b>Сыйымдылық — жалпы баға.</b> Пайдаланушылар барлық ұяшықтарға біркелкі бөлінеді деп саналады. Шын мәнінде сыртқы станциялар ғимараттардың сыртқы бөлігіндегі пайдаланушыларды да «тартып алады» және артық жүктелуі мүмкін.</li>
        <li>FSPL моделі шағылуды, дифракцияны және көп жолды таралуды ескермейді; ол нақты құрылыста қашықтықты асыра бағалайды.</li>
        <li>Қабат жоспарлары шартты (дәліз + көлденең қабырғалар), ALT-тың нақты сызбалары емес. Жер қабаты есептелмейді.</li>
        <li>Тек жүктеу бағыты (DL) бағаланады; телефоннан станцияға (UL) тексерілмеген.</li>
        <li>Станция орындары — жобалық, бар мұнаралар емес. Radio Dot 4442/4479 нақты нұсқасы мен төлқұжат мәндері расталмаған.</li>
        <li>Қабырға шығындары, EIRP және η — шартты мәндер, өлшеулер емес. Нақты жоба үшін далалық өлшеулер қажет.</li>
      </ul>

      <h4>Негізгі ұғымдар</h4>
      {TERM_ORDER.filter(id => !['q', 'beta', 'mimo', 'fddtdd'].includes(id)).map(id => (
        <Accordion key={id} title={TERMS[id].title}>
          <p>{TERMS[id].text}</p>
          {TERMS[id].example && <p className="muted">Мысал: {TERMS[id].example}</p>}
        </Accordion>
      ))}

      <h4>Қорғауға арналған қысқа жоспар (5–10 мин)</h4>
      <ol className="small">
        <li>Картаны көрсету: 5 блок, 3 сыртқы станция, «Сигнал қуаты» қабаты.</li>
        <li>Станцияны басу: жабдық, неге таңдалды; қуатты азайтып, картаның өзгерісін көрсету.</li>
        <li>«Ішкі радиомодульдер» ауыстырғышын өшіріп-қосу: ғимарат ішіндегі қамтудың айырмасы.</li>
        <li>Блокты ашу: қабаттар, жертөле, радиомодульдер.</li>
        <li>Нүктені тексеру: «Есептеу» бөлімінде 5 қадам.</li>
        <li>Пайдаланушылар санын арттыру: сыйымдылық жетпейтін сәт.</li>
        <li>Шектеулерді атап өту.</li>
      </ol>

      <h4>Дереккөздер</h4>
      <ol className="small">{SOURCES.map(s => <li key={s.id}>{s.text}. <a href={s.url} target="_blank" rel="noreferrer noopener">{s.url.replace(/^https?:\/\//, '').slice(0, 48)}…</a></li>)}</ol>
      <p className="muted small">Табалдырық: RSRP ≥ {fmt(scenario.thresholds.rsrp_dBm, 0)} дБм; мақсаттар: ашық аумақ {fmt(scenario.thresholds.outdoorCoverage * 100, 0)}%, ғимарат іші {fmt(scenario.thresholds.indoorCoverage * 100, 0)}%.</p>
    </div>
  );
}
