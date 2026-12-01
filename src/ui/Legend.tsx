import React, { useState } from 'react';
import { useApp } from './store';
import { LEVEL_COLORS, NO_COVERAGE, TECH_COLOR, ACCENT } from './colors';
import { kk } from '../data/kk';

export function LayerLegend({ compact, collapsible }: { compact?: boolean; collapsible?: boolean }) {
  const { ui, scenario } = useApp();
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerHeight >= 860);
  const th = scenario.thresholds.rsrp_dBm;
  let rows: { c: string; t: string }[] = [];
  let title: string;
  if (ui.layer === 'rsrp') {
    title = 'Сигнал қуаты (RSRP), дБм';
    rows = ['≥ −80', '−90…−80', '−100…−90', '−110…−100', '< −110'].map((x, i) => ({ c: LEVEL_COLORS[i], t: `${x} · ${kk.rsrpClasses[i]}` }));
  } else if (ui.layer === 'pass') {
    title = `Қамту: RSRP ≥ ${String(th).replace("-", "−")} дБм`;
    rows = [{ c: LEVEL_COLORS[0], t: 'Сигнал жеткілікті' }, { c: LEVEL_COLORS[4], t: 'Сигнал әлсіз' }];
  } else {
    title = kk.layerOffHint;
  }
  if (ui.layer !== 'off') rows.push({ c: NO_COVERAGE, t: kk.noCoverage });
  const body = (
    <>
      {rows.map(r => <div key={r.t} className="legend-row"><span className="sw" style={{ background: r.c }} /><span>{r.t}</span></div>)}
      {!compact && (
        <div className="legend-sym">
          <span><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden><rect x="2" y="2" width="20" height="20" rx="6" fill="#fff" stroke={ACCENT} strokeWidth="2.5" /><path d="M12 8v10M9 18h6" stroke={ACCENT} strokeWidth="2" /></svg> {kk.baseStation}</span>
          <span><i style={{ background: TECH_COLOR.LTE }} />4G <i style={{ background: TECH_COLOR.NR }} />5G · бағыттың сызбасы</span>
          <span className="muted">Жеңілдетілген оқу бағасы — байланыстың кепілі емес.</span>
        </div>
      )}
    </>
  );
  return (
    <div className={`legend ${compact ? 'compact' : ''}`} aria-label={kk.legend}>
      {collapsible ? (
        <button className="legend-title legend-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span>{title}</span><span aria-hidden>{open ? '▾' : '▸'}</span>
        </button>
      ) : <div className="legend-title">{title}</div>}
      {(!collapsible || open) && body}
    </div>
  );
}
