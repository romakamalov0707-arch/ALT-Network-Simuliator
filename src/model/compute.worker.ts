/// <reference lib="webworker" />
// Есептеу бөлек ағында жүреді: интерфейс қатып қалмайды.
import { Engine } from './engine';
import type { Scenario } from './types';

const engine = new Engine();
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
    // Тор бір рет жіберіледі (геометрия кілтімен)
    if (!sentGeom.has(res.geomKey)) { res.grid = engine.geometry(scenario).grid; sentGeom.add(res.geomKey); }
    const transfer: Transferable[] = [];
    for (const t of ['LTE', 'NR'] as const) {
      const p = res.points[t];
      transfer.push(p.rsrp.buffer, p.sinr.buffer, p.ulSnr.buffer, p.serving.buffer, p.pass.buffer, p.ulPass.buffer);
    }
    post({ type: 'result', result: res }, transfer);
  } catch (err) {
    post({ type: 'error', revision, message: err instanceof Error ? err.message : String(err) });
  }
}

self.onmessage = (e: MessageEvent) => {
  const msg = e.data ?? {};
  if (msg.type !== 'compute') return;
  // Тек ең соңғы сұраныс есептеледі — ескі нұсқалар тасталады.
  pending = { revision: msg.revision, scenario: msg.scenario };
  if (msg.resetGeom) sentGeom.clear();
  if (!scheduled) { scheduled = true; setTimeout(run, 0); }
};
