import React from 'react';
import { useApp } from './store';
import { LEVEL_COLORS, NO_COVERAGE } from './colors';
import { kk } from '../data/kk';

const ICONS = ['●', '◉', '◐', '○', '✕'];

export function LayerLegend({ compact }: { compact?: boolean }) {
  const { ui, scenario } = useApp();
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
  } else {
    title = `RSRP ≥ ${scenario.thresholds.rsrp_dBm} дБм · SINR ≥ ${scenario.thresholds.sinr_dB} дБ`;
    rows = [{ c: LEVEL_COLORS[0], t: kk.passYes, i: '✓' }, { c: LEVEL_COLORS[4], t: kk.passNo, i: '✕' }];
  }
  rows.push({ c: NO_COVERAGE, t: kk.noCoverage, i: '–' });
  return (
    <div className={`legend ${compact ? 'compact' : ''}`} aria-label={kk.legend}>
      <div className="legend-title">{title}</div>
      {rows.map(r => (
        <div key={r.t} className="legend-row"><span className="sw" style={{ background: r.c }}>{r.i}</span><span>{r.t}</span></div>
      ))}
      {ui.tech === 'both' && !compact && <div className="legend-note">{kk.legendBest}</div>}
    </div>
  );
}
