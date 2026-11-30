/// <reference lib="webworker" />
// Есептеу ядросы бөлек ағында: интерфейс үзіліссіз жұмыс істейді.
import { Engine } from './engine';
import type { Scenario } from './types';

const engine = new Engine();
const compareEngine = new Engine();
let lastGeom = '';
let pending: { revision: number; scenario: Scenario } | null = null;
let scheduled = false;

function run() {
  scheduled = false;
  if (!pending) return;
  const { revision, scenario } = pending;
  pending = null;
  try {
    const res = engine.compute(scenario, revision);
    if (res.geomKey !== lastGeom) { res.grid = engine.geometry(scenario).grid; lastGeom = res.geomKey; }
    const transfer: Transferable[] = [];
    for (const t of ['LTE', 'NR'] as const) {
      const p = res.points[t];
      transfer.push(p.rsrp.buffer, p.sinr.buffer, p.ulSnr.buffer, p.serving.buffer, p.pass.buffer, p.ulPass.buffer);
    }
    (self as unknown as Worker).postMessage({ type: 'result', result: res }, transfer);
  } catch (err) {
    (self as unknown as Worker).postMessage({ type: 'error', revision, message: String(err) });
  }
}

self.onmessage = (e: MessageEvent) => {
  const msg = e.data;
  if (msg.type === 'compute') {
    // Тек ең соңғы сұранысты өңдейміз — ескі нұсқалар тасталады.
    pending = { revision: msg.revision, scenario: msg.scenario };
    if (!scheduled) { scheduled = true; setTimeout(run, 0); }
  } else if (msg.type === 'compare') {
    const rows = (msg.scenarios as Scenario[]).map((sc) => {
      const r = compareEngine.compute(sc);
      return { coverage: { outdoor: r.coverage.outdoor, indoor: r.coverage.indoor }, capacity: r.capacity.byTech, deficits: r.capacity.deficits.length };
    });
    (self as unknown as Worker).postMessage({ type: 'compare', id: msg.id, rows });
  }
};
