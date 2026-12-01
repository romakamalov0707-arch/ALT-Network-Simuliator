/// <reference lib="webworker" />
// Есептеу ядросы бөлек ағында: интерфейс үзіліссіз жұмыс істейді.
import { Engine } from './engine';
import { optimize, sensitivity } from './optimize';
import type { Scenario } from './types';

const engine = new Engine();
const sideEngine = new Engine(); // салыстыру, сезімталдық, оңтайландыру — негізгі кэшті бұзбау үшін
let pending: { revision: number; scenario: Scenario } | null = null;
let scheduled = false;
const sentGeom = new Set<string>();

const post = (msg: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(msg, transfer);

function run() {
  scheduled = false;
  if (!pending) return;
  const { revision, scenario } = pending;
  pending = null;
  try {
    const res = engine.compute(scenario, revision);
    // Тор геометрия кілтімен бірге жіберіледі; негізгі ағын оны кілт бойынша сақтайды.
    if (!sentGeom.has(res.geomKey)) { res.grid = engine.geometry(scenario).grid; sentGeom.add(res.geomKey); }
    const transfer: Transferable[] = [];
    for (const t of ['LTE', 'NR'] as const) {
      const p = res.points[t];
      transfer.push(p.rsrp.buffer, p.sinr.buffer, p.ulSnr.buffer, p.serving.buffer, p.pass.buffer, p.ulPass.buffer);
      if (p.servedFrac) transfer.push(p.servedFrac.buffer);
      if (p.assigned) transfer.push(p.assigned.buffer);
    }
    post({ type: 'result', result: res }, transfer);
  } catch (err) {
    post({ type: 'error', revision, message: err instanceof Error ? err.message : String(err) });
  }
}

self.onmessage = (e: MessageEvent) => {
  const msg = e.data ?? {};
  try {
    if (msg.type === 'compute') {
      // Тек ең соңғы сұранысты өңдейміз — ескі нұсқалар тасталады.
      pending = { revision: msg.revision, scenario: msg.scenario };
      if (msg.resetGeom) sentGeom.clear();
      if (!scheduled) { scheduled = true; setTimeout(run, 0); }
    } else if (msg.type === 'compare') {
      const rows = (msg.scenarios as Scenario[]).map(sc => {
        const r = sideEngine.compute(sc);
        const b = r.capacity.balanced!;
        return {
          coverage: { outdoor: r.coverage.outdoor, indoor: r.coverage.indoor },
          capacity: r.capacity.byTech,
          balanced: { LTE: b.byTech.LTE, NR: b.byTech.NR, problemFloors: b.problemFloors, problemPairs: b.problemPairs },
          overloadedMax: (r.capacity.maxRsrp?.cells ?? []).filter(c => c.overloaded).length,
          cells: sc.cells.filter(c => c.enabled && c.power_W > 0).length,
          sites: sc.sites.length,
          q: sc.q, beta: sc.beta,
          deficits: r.capacity.deficits.length,
        };
      });
      post({ type: 'compare', id: msg.id, rows });
    } else if (msg.type === 'optimize') {
      const res = optimize(msg.scenario, { rounds: msg.rounds ?? 3, engine: sideEngine, onProgress: (d, t) => post({ type: 'progress', id: msg.id, done: d, total: t }) });
      post({ type: 'optimize', id: msg.id, result: res });
    } else if (msg.type === 'sensitivity') {
      post({ type: 'sensitivity', id: msg.id, rows: sensitivity(msg.scenario, msg.qs, msg.betas, sideEngine) });
    }
  } catch (err) {
    post({ type: 'error', id: msg.id, revision: msg.revision, message: err instanceof Error ? err.message : String(err) });
  }
};
