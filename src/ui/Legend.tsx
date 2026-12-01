import React, { useState } from 'react';
import { useApp } from './store';
import { LEVEL_COLORS, NO_COVERAGE, TECH_COLOR, ACCENT } from './colors';
import { kk } from '../data/kk';

const ICONS = ['●', '◉', '◐', '○', '✕'];

export function LayerLegend({ compact, collapsible }: { compact?: boolean; collapsible?: boolean }) {
  const { ui, scenario } = useApp();
  // Биіктігі аз экрандарда легенда әдепкі бойынша жиналған — карта басқару түймелерін жаппайды
  const [open, setOpen] = useState(() => typeof window === 'undefined' || window.innerHeight >= 860);
  let rows: { c: string; t: string; i: string }[];
  let title: string;
  if (ui.layer === 'rsrp') {
    title = `${kk.rsrp}, дБм`;
    const r = ['≥ −80', '−90…−80', '−100…−90', '−110…−100', '< −110'];
    rows = r.map((x, i) => ({ c: LEVEL_COLORS[i], t: `${x} · ${kk.rsrpClasses[i]}`, i: ICONS[i] }));
  } else if (ui.layer === 'sinr') {
    title = `${kk.sinr}, дБ`;
    const r = ['≥ 20', '13…20', '5…13', '0…5', '< 0'];
    rows = r.map((x, i) => ({ c: LEVEL_COLORS[i], t: `${x} · ${kk.sinrClasses[i]}`, i: ICONS[i] }));
  } else if (ui.layer === 'load') {
    title = kk.loadLegendTitle;
    rows = [0, 2, 3, 4].map(i => ({ c: LEVEL_COLORS[i], t: kk.loadClasses[i], i: ICONS[i] }));
  } else if (ui.layer === 'pass') {
    title = `RSRP ≥ ${scenario.thresholds.rsrp_dBm} дБм және SINR ≥ ${scenario.thresholds.sinr_dB} дБ`;
    rows = [{ c: LEVEL_COLORS[0], t: kk.passYes, i: '✓' }, { c: LEVEL_COLORS[4], t: kk.passNo, i: '✕' }];
  } else {
    title = kk.layerOffHint;
    rows = [];
  }
  if (ui.layer !== 'off') rows.push({ c: NO_COVERAGE, t: kk.noCoverage, i: '–' });
  return (
    <div className={`legend ${compact ? 'compact' : ''}`} aria-label={kk.legend}>
      {collapsible ? (
        <button className="legend-title legend-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span>{title}</span><span aria-hidden>{open ? '▾' : '▸'}</span>
        </button>
      ) : <div className="legend-title">{title}</div>}
      {(!collapsible || open) && (
        <>
          {rows.map(r => (
            <div key={r.t} className="legend-row"><span className="sw" style={{ background: r.c }}>{r.i}</span><span>{r.t}</span></div>
          ))}
          {!compact && (
            <div className="legend-sym">
              <span><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden><rect x="2" y="2" width="20" height="20" rx="6" fill="#fff" stroke={ACCENT} strokeWidth="2.5" /><path d="M12 8v10M9 18h6M8 8l4-3 4 3" stroke={ACCENT} strokeWidth="2" fill="none" /></svg> {kk.baseStation}</span>
              <span><i style={{ background: TECH_COLOR.LTE }} />LTE <i style={{ background: TECH_COLOR.NR }} />NR · {kk.schematicBeam.toLowerCase()}</span>
            </div>
          )}
          {ui.tech === 'both' && !compact && ui.layer !== 'off' && <div className="legend-note">{kk.legendBest}</div>}
        </>
      )}
    </div>
  );
}
