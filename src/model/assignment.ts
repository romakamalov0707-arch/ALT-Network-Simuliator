// Жүктемені ұяшықтарға бөлу (ТЗ 7.2, serving-cell режимі + сыйымдылық шектеуі).
//
// Екі режим:
//  • maxRsrp  — әр қамтылған нүкте ең күшті RSRP ұяшығына бекітіледі; ұяшық сыйымдылығынан асқан бөлік
//               қызмет көрсетілмеген болып саналады (артық жүктеме көрінеді).
//  • balanced — сыйымдылығы шектелген бөлу: нүкте тек RSRP және SINR талаптарынан өтетін ұяшықтарға ғана
//               бекітілуі мүмкін. Алдымен RSRP бойынша ашкөз бөлу жасалады, содан кейін Dinic алгоритмімен
//               максимал ағын табылады: қызмет көрсетілген сұраныс максималды, ұяшықтардың сыйымдылығы
//               ешқашан асып кетпейді, пайдаланушылар екі рет саналмайды. Нәтиже детерминистік.
import type {
  AssignFloor, AssignMode, AssignTech, AssignmentResult, Candidates, CellLoad, Grid, ResolvedCell, Scenario, Tech, TechPointResults,
} from './types';
import { TECHS } from './types';
import { cellCapacity_Mbps } from './radio';

export const EPS_MBPS = 1e-9;
export const PROBLEM_TOL_MBPS = 0.01;
/** Қабат «мәселелі»: қызмет көрсетілмеген сұраныс > max(0,5 Мбит/с; қабат сұранысының 1%). */
export const isProblemFloor = (f: { unserved_Mbps: number; demand_Mbps: number }) => f.unserved_Mbps > Math.max(0.5, 0.01 * f.demand_Mbps);

export interface TechInput { cells: ResolvedCell[]; cand: Candidates }

interface Ctx {
  sc: Scenario;
  grid: Grid;
  users: Float64Array; // әр нүктедегі белсенді пайдаланушылар (берілген технология үшін)
}

/** Ұяшықтың тиімді сыйымдылығы C = B·η·k_DL·β (Мбит/с). */
export function resolvedCapacity(sc: Scenario, c: ResolvedCell, beta = sc.beta): number {
  const cell = sc.cells.find(x => x.id === c.id);
  const eta = cell?.etaOverride ?? c.profile.eta;
  return cellCapacity_Mbps(c.profile.bandwidth_MHz, eta, c.profile.kDL, beta);
}

// ---------------- Максимал ағын (Dinic) ----------------

class Flow {
  to: number[] = []; cap: number[] = []; head: number[]; next: number[] = [];
  level: Int32Array; it: Int32Array;
  constructor(public n: number) { this.head = new Array(n).fill(-1); this.level = new Int32Array(n); this.it = new Int32Array(n); }
  add(u: number, v: number, c: number, init = 0): number {
    const e = this.to.length;
    this.to.push(v); this.cap.push(c - init); this.next.push(this.head[u]); this.head[u] = e;
    this.to.push(u); this.cap.push(init); this.next.push(this.head[v]); this.head[v] = e + 1;
    return e;
  }
  private bfs(s: number, t: number): boolean {
    this.level.fill(-1);
    const q = [s]; this.level[s] = 0;
    for (let k = 0; k < q.length; k++) {
      const u = q[k];
      for (let e = this.head[u]; e !== -1; e = this.next[e]) {
        if (this.cap[e] > EPS_MBPS && this.level[this.to[e]] < 0) { this.level[this.to[e]] = this.level[u] + 1; q.push(this.to[e]); }
      }
    }
    return this.level[t] >= 0;
  }
  private dfs(u: number, t: number, f: number): number {
    if (u === t) return f;
    for (; this.it[u] !== -1; this.it[u] = this.next[this.it[u]]) {
      const e = this.it[u], v = this.to[e];
      if (this.cap[e] > EPS_MBPS && this.level[v] === this.level[u] + 1) {
        const d = this.dfs(v, t, Math.min(f, this.cap[e]));
        if (d > EPS_MBPS) { this.cap[e] -= d; this.cap[e ^ 1] += d; return d; }
      }
    }
    return 0;
  }
  maxflow(s: number, t: number): number {
    let total = 0, guard = 0;
    while (this.bfs(s, t) && guard++ < 10000) {
      for (let i = 0; i < this.n; i++) this.it[i] = this.head[i];
      let f: number;
      while ((f = this.dfs(s, t, Infinity)) > EPS_MBPS) total += f;
    }
    return total;
  }
}

interface Group { cands: number[]; demand: number; points: number[] }

/** Топтар бойынша сыйымдылығы шектелген бөлу. Қайтарады: flow[g][k] — g тобынан k-кандидатқа. */
function balancedFlow(groups: Group[], caps: number[], scale: number): number[][] {
  const G = groups.length, C = caps.length;
  const S = 0, T = G + C + 1;
  const fl = new Flow(G + C + 2);
  // 1) RSRP-ке басымдық беретін ашкөз бастапқы бөлу (ең шектеулі топтар бірінші)
  const remCap = caps.slice();
  const init: number[][] = groups.map(g => g.cands.map(() => 0));
  const order = groups.map((_, i) => i).sort((a, b) => groups[a].cands.length - groups[b].cands.length || a - b);
  for (const gi of order) {
    let rem = groups[gi].demand * scale;
    groups[gi].cands.forEach((c, k) => {
      if (rem <= EPS_MBPS) return;
      const x = Math.min(rem, remCap[c]);
      if (x > 0) { init[gi][k] = x; remCap[c] -= x; rem -= x; }
    });
  }
  // 2) Қалдық желіде максимал ағынға дейін жақсарту
  const edges: number[][] = [];
  groups.forEach((g, gi) => {
    const used = init[gi].reduce((s, v) => s + v, 0);
    fl.add(S, 1 + gi, g.demand * scale, used);
    edges.push(g.cands.map((c, k) => fl.add(1 + gi, 1 + G + c, Infinity, init[gi][k])));
  });
  for (let c = 0; c < C; c++) fl.add(1 + G + c, T, caps[c], caps[c] - remCap[c]);
  fl.maxflow(S, T);
  return edges.map(es => es.map(e => Math.max(0, fl.cap[e ^ 1])));
}

// ---------------- Технология бойынша бөлу ----------------

interface TechAssign {
  tech: AssignTech;
  cells: CellLoad[];
  floors: Map<string, AssignFloor>;
  servedFrac: Float64Array;
  assigned: Int32Array;
}

function floorKey(zone: number, floor: number | null) { return `${zone}|${floor}`; }

function assignTech(ctx: Ctx, t: Tech, inp: TechInput, mode: AssignMode): TechAssign {
  const { sc, grid, users } = ctx;
  const v = sc.load.targetMbps, r = sc.load.reserve;
  const n = grid.n, C = inp.cells.length;
  const caps = inp.cells.map(c => resolvedCapacity(sc, c));
  const nominal = inp.cells.reduce((s, c) => s + resolvedCapacity(sc, c, 1), 0);
  const servedFrac = new Float64Array(n);
  const assigned = new Int32Array(n).fill(-1);
  const planShortPt = new Float64Array(n);
  const cellDemand = new Float64Array(C);
  const cellServed = new Float64Array(C);
  const { off, cell } = inp.cand;

  if (mode === 'maxRsrp') {
    for (let i = 0; i < n; i++) if (off[i + 1] > off[i]) { const c = cell[off[i]]; assigned[i] = c; cellDemand[c] += users[i] * v; }
    for (let c = 0; c < C; c++) cellServed[c] = Math.min(cellDemand[c], caps[c]);
    for (let i = 0; i < n; i++) {
      const c = assigned[i];
      if (c < 0) continue;
      servedFrac[i] = cellDemand[c] > EPS_MBPS ? cellServed[c] / cellDemand[c] : 1;
      const planLoad = cellDemand[c] * (1 + r);
      planShortPt[i] = planLoad > caps[c] + EPS_MBPS ? users[i] * v * (1 + r) * (1 - caps[c] / planLoad) : 0;
    }
  } else {
    const map = new Map<string, number>();
    const groups: Group[] = [];
    for (let i = 0; i < n; i++) {
      const a = off[i], b = off[i + 1];
      if (b === a) continue;
      // Топ кілті — кандидаттар жиыны (ретсіз), бағыт тәртібі — бірінші нүктенің RSRP реті
      const ids = Array.from(cell.subarray(a, b));
      const key = ids.slice().sort((x, y) => x - y).join(',');
      let g = map.get(key);
      if (g === undefined) { g = groups.length; map.set(key, g); groups.push({ cands: ids, demand: 0, points: [] }); }
      groups[g].demand += users[i] * v;
      groups[g].points.push(i);
    }
    const flow = balancedFlow(groups, caps, 1);
    const planFlow = (1 + r) > 1 ? balancedFlow(groups, caps, 1 + r) : flow;
    groups.forEach((g, gi) => {
      const f = flow[gi];
      const served = f.reduce((s, x) => s + x, 0);
      const frac = g.demand > EPS_MBPS ? Math.min(1, served / g.demand) : 1;
      let best = 0;
      f.forEach((x, k) => { cellDemand[g.cands[k]] += x; cellServed[g.cands[k]] += x; if (x > f[best]) best = k; });
      const planServed = planFlow[gi].reduce((s, x) => s + x, 0);
      const planDemand = g.demand * (1 + r);
      const planShort = Math.max(0, planDemand - planServed);
      for (const i of g.points) {
        servedFrac[i] = frac;
        assigned[i] = served > EPS_MBPS ? g.cands[best] : g.cands[0];
        planShortPt[i] = planDemand > EPS_MBPS ? planShort * (users[i] * v * (1 + r)) / planDemand : 0;
      }
    });
  }

  // Қабаттар бойынша жинақтау
  const floors = new Map<string, AssignFloor>();
  const tech: AssignTech = {
    users: 0, demand_Mbps: 0, plan_Mbps: 0, uncovered_Mbps: 0, uncoveredUsers: 0, served_Mbps: 0, unserved_Mbps: 0,
    unservedUsers: 0, planShortfall_Mbps: 0, capacity_Mbps: caps.reduce((s, x) => s + x, 0), nominal_Mbps: nominal, overloadedCells: 0,
  };
  for (let i = 0; i < n; i++) {
    const z = grid.zone[i];
    const fk = floorKey(z, z === 0 ? null : grid.floor[i]);
    let f = floors.get(fk);
    if (!f) { f = { zoneId: z, floor: z === 0 ? null : grid.floor[i], tech: t, users: 0, demand_Mbps: 0, uncovered_Mbps: 0, served_Mbps: 0, unserved_Mbps: 0, planShortfall_Mbps: 0 }; floors.set(fk, f); }
    const u = users[i], d = u * v;
    const covered = off[i + 1] > off[i];
    f.users += u; f.demand_Mbps += d; tech.users += u; tech.demand_Mbps += d; tech.plan_Mbps += d * (1 + r);
    if (!covered) { f.uncovered_Mbps += d; tech.uncovered_Mbps += d; tech.uncoveredUsers += u; continue; }
    const s = d * servedFrac[i];
    f.served_Mbps += s; f.unserved_Mbps += d - s; f.planShortfall_Mbps += planShortPt[i];
    tech.served_Mbps += s; tech.unserved_Mbps += d - s; tech.unservedUsers += u * (1 - servedFrac[i]); tech.planShortfall_Mbps += planShortPt[i];
  }

  const cells: CellLoad[] = inp.cells.map((c, k) => {
    const dem = cellDemand[k], cap = caps[k];
    const over = dem > cap + PROBLEM_TOL_MBPS;
    if (over) tech.overloadedCells++;
    const u = v > 0 ? dem / v : 0;
    return {
      cellId: c.id, tech: t, zoneId: c.zoneId, floor: c.floor, outdoor: c.outdoor, users: u, demand_Mbps: dem,
      served_Mbps: cellServed[k], capacity_Mbps: cap,
      loadPercent: cap > 0 ? 100 * dem / cap : (dem > 0 ? null : null),
      planLoadPercent: cap > 0 ? 100 * dem * (1 + r) / cap : null,
      perUser_Mbps: u > 1e-9 ? Math.min(v, cellServed[k] / u) : null,
      overloaded: over,
    };
  });
  return { tech, cells, floors, servedFrac, assigned };
}

/** Белсенді пайдаланушыларды нүктелерге бөлу: аймақ үлесі × технология үлесі × аудан үлесі. */
export function pointUsers(sc: Scenario, grid: Grid, t: Tech, shares: Map<number, number>, zoneArea: Map<number, number>, ts: number): Float64Array {
  const L = sc.load;
  const Nact = L.people * L.activeFraction;
  const u = new Float64Array(grid.n);
  for (let i = 0; i < grid.n; i++) {
    const z = grid.zone[i];
    const za = zoneArea.get(z) ?? 0;
    u[i] = za > 0 ? Nact * (shares.get(z) ?? 0) * ts * grid.area[i] / za : 0;
  }
  return u;
}

export function computeAssignment(
  sc: Scenario, grid: Grid, inputs: Record<Tech, TechInput>, mode: AssignMode,
  shares: Map<number, number>, zoneArea: Map<number, number>, techShares: Record<Tech, number>,
  pts?: Record<Tech, TechPointResults>,
): AssignmentResult {
  const byTech = {} as Record<Tech, AssignTech>;
  const cells: CellLoad[] = [];
  const floors: AssignFloor[] = [];
  for (const t of TECHS) {
    const users = pointUsers(sc, grid, t, shares, zoneArea, techShares[t]);
    const a = assignTech({ sc, grid, users }, t, inputs[t], mode);
    byTech[t] = a.tech;
    cells.push(...a.cells);
    floors.push(...a.floors.values());
    if (pts) { pts[t].servedFrac = a.servedFrac; pts[t].assigned = a.assigned; }
  }
  const bad = floors.filter(isProblemFloor);
  const keys = new Set(bad.map(f => floorKey(f.zoneId, f.floor)));
  return { mode, byTech, cells, floors, problemFloors: keys.size, problemPairs: bad.length };
}
