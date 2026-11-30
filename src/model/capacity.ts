// Жүктеме және өткізу қабілеті (ТЗ 1.4, 7, 8).
import type { CapacityResults, CellLoad, FloorCapacity, Grid, Scenario, Tech, TechPointResults } from './types';
import { TECHS } from './types';
import { cellCapacity_Mbps } from './radio';
import { cellEta } from './scenarios';

export function techShare(sc: Scenario, t: Tech): number {
  const p4 = Math.min(1, Math.max(0, sc.load.lteFraction));
  return t === 'LTE' ? p4 : 1 - p4;
}

/** Аймақ үлестері (0 = ашық аумақ), қосындысы 1-ге нормаланған. */
export function zoneShares(sc: Scenario): Map<number, number> {
  const raw = new Map<number, number>();
  raw.set(0, Math.max(0, sc.load.outdoorShare));
  for (const b of sc.campus.buildings) raw.set(b.id, Math.max(0, b.share));
  const sum = [...raw.values()].reduce((s, v) => s + v, 0);
  const out = new Map<number, number>();
  for (const [k, v] of raw) out.set(k, sum > 0 ? v / sum : 0);
  return out;
}

export function demandSummary(sc: Scenario) {
  const L = sc.load;
  const active = L.people * L.activeFraction;
  const demand = active * L.targetMbps;
  const plan = demand * (1 + L.reserve);
  return { active, demand, plan };
}

export function cellCapacityFor(sc: Scenario, c: Scenario['cells'][number], beta = sc.beta): number {
  const p = sc.profiles[c.profileId];
  return cellCapacity_Mbps(p.bandwidth_MHz, cellEta(sc, c), p.kDL, beta);
}

const active = (c: Scenario['cells'][number]) => c.enabled && c.power_W > 0;

export function computeCapacity(sc: Scenario, grid: Grid | null, pts: Record<Tech, TechPointResults> | null, cellIndex: Record<Tech, string[]> | null): CapacityResults {
  const { active: Nact, demand, plan } = demandSummary(sc);
  const shares = zoneShares(sc);
  const L = sc.load;

  // Этаж аудандары: тордан, тор жоқ болса — геометриядан.
  const floorAreas: { zoneId: number; floor: number | null; area: number }[] = [];
  if (grid) {
    for (const f of grid.floors) floorAreas.push({ zoneId: f.zoneId, floor: f.zoneId === 0 ? null : f.floor, area: f.area_m2 });
  } else {
    floorAreas.push({ zoneId: 0, floor: null, area: sc.campus.width_m * sc.campus.height_m - sc.campus.buildings.reduce((s, b) => s + b.w * b.h, 0) });
    for (const b of sc.campus.buildings) for (let k = b.basement ? 0 : 1; k <= b.floors; k++) {
      const r = k === 0 && b.basementRect ? b.basementRect : b;
      floorAreas.push({ zoneId: b.id, floor: k, area: r.w * r.h });
    }
  }
  const zoneArea = new Map<number, number>();
  for (const f of floorAreas) zoneArea.set(f.zoneId, (zoneArea.get(f.zoneId) ?? 0) + f.area);

  const floors: FloorCapacity[] = [];
  const zones: FloorCapacity[] = [];
  const deficits: FloorCapacity[] = [];
  const byTech = {} as CapacityResults['byTech'];

  for (const t of TECHS) {
    const ts = techShare(sc, t);
    const cellsT = sc.cells.filter(c => c.tech === t && active(c));
    let techAvail = 0, techNominal = 0, required = 0;
    for (const c of cellsT) { techAvail += cellCapacityFor(sc, c); techNominal += cellCapacityFor(sc, c, 1); }
    const zoneAgg = new Map<number, FloorCapacity>();
    for (const f of floorAreas) {
      const zs = shares.get(f.zoneId) ?? 0;
      const za = zoneArea.get(f.zoneId) ?? 0;
      const frac = za > 0 ? f.area / za : 0;
      const users = Nact * zs * ts * frac;
      const dNo = demand * zs * ts * frac;
      const d = plan * zs * ts * frac;
      const own = cellsT.filter(c => c.zoneId === f.zoneId && (f.zoneId === 0 || c.floor === f.floor));
      const avail = own.reduce((s, c) => s + cellCapacityFor(sc, c), 0);
      const fc: FloorCapacity = {
        zoneId: f.zoneId, floor: f.floor, area_m2: f.area, tech: t, activeUsers: users,
        demandNoReserve_Mbps: dNo, demand_Mbps: d, cells: own.length, available_Mbps: avail,
        headroom_Mbps: avail - d,
        loadPercent: avail > 0 ? 100 * d / avail : (d > 0 ? null : null),
        vEst_Mbps: users > 0 ? Math.min(L.targetMbps, avail / users) : null,
        deficit: d > avail + 1e-9,
      };
      floors.push(fc);
      if (fc.deficit) deficits.push(fc);
      const z = zoneAgg.get(f.zoneId) ?? {
        zoneId: f.zoneId, floor: null, area_m2: 0, tech: t, activeUsers: 0, demandNoReserve_Mbps: 0, demand_Mbps: 0,
        cells: 0, available_Mbps: 0, headroom_Mbps: 0, loadPercent: null, vEst_Mbps: null, deficit: false,
      };
      z.area_m2 += f.area; z.activeUsers += users; z.demandNoReserve_Mbps += dNo; z.demand_Mbps += d;
      z.cells += own.length; z.available_Mbps += avail; z.deficit = z.deficit || fc.deficit;
      zoneAgg.set(f.zoneId, z);
    }
    for (const z of zoneAgg.values()) {
      z.headroom_Mbps = z.available_Mbps - z.demand_Mbps;
      z.loadPercent = z.available_Mbps > 0 ? 100 * z.demand_Mbps / z.available_Mbps : null;
      z.vEst_Mbps = z.activeUsers > 0 ? Math.min(L.targetMbps, z.available_Mbps / z.activeUsers) : null;
      zones.push(z);
      // Қажетті соталар саны: аймақ бойынша, жоғары қарай дөңгелектеу (ТЗ 8)
      const prof = sc.profiles[z.zoneId === 0 ? (t === 'LTE' ? 'LTE-out' : 'NR-out') : (t === 'LTE' ? 'LTE-in' : 'NR-in')];
      const cc = cellCapacity_Mbps(prof.bandwidth_MHz, prof.eta, prof.kDL, sc.beta);
      required += z.demand_Mbps > 0 ? (cc > 0 ? Math.ceil(z.demand_Mbps / cc - 1e-9) : Infinity) : 0;
    }
    byTech[t] = {
      users: Nact * ts, demandNoReserve_Mbps: demand * ts, demand_Mbps: plan * ts,
      available_Mbps: techAvail, nominal_Mbps: techNominal, cells: cellsT.length,
      headroom_Mbps: techAvail - plan * ts,
      loadPercent: techAvail > 0 ? 100 * plan * ts / techAvail : null,
      requiredCells: required,
    };
  }

  // Қосымша режим: қызмет көрсететін сота бойынша жүктеме
  const cellLoads: CellLoad[] = [];
  const uncovered = { LTE: { users: 0, demand_Mbps: 0 }, NR: { users: 0, demand_Mbps: 0 } } as CapacityResults['uncovered'];
  if (grid && pts && cellIndex) {
    for (const t of TECHS) {
      const ts = techShare(sc, t);
      const ids = cellIndex[t];
      const users = new Float64Array(ids.length);
      const P = pts[t];
      for (let i = 0; i < grid.n; i++) {
        const z = grid.zone[i];
        const za = zoneArea.get(z) ?? 0;
        if (za <= 0) continue;
        const u = Nact * (shares.get(z) ?? 0) * ts * grid.area[i] / za;
        if (P.pass[i] && P.serving[i] >= 0) users[P.serving[i]] += u;
        else uncovered[t].users += u;
      }
      uncovered[t].demand_Mbps = uncovered[t].users * L.targetMbps * (1 + L.reserve);
      ids.forEach((id, k) => {
        const c = sc.cells.find(x => x.id === id)!;
        const cap = cellCapacityFor(sc, c);
        const d = users[k] * L.targetMbps * (1 + L.reserve);
        cellLoads.push({
          cellId: id, tech: t, users: users[k], demand_Mbps: d, capacity_Mbps: cap,
          loadPercent: cap > 0 ? 100 * d / cap : null,
          perUser_Mbps: users[k] > 0 ? Math.min(L.targetMbps, cap / users[k]) : null,
        });
      });
    }
  }

  return { activeUsers: Nact, demandNoReserve_Mbps: demand, demand_Mbps: plan, byTech, zones, floors, deficits, cellLoads, uncovered };
}

/** Салыстыру: 3 үш секторлы алаң (9 тәуелсіз сектор әр технологияда). */
export function threeTowerCapacity(sc: Scenario): Record<Tech, number> {
  const lte = sc.profiles['LTE-out'], nr = sc.profiles['NR-out'];
  return {
    LTE: 9 * cellCapacity_Mbps(lte.bandwidth_MHz, lte.eta, lte.kDL, sc.beta),
    NR: 9 * cellCapacity_Mbps(nr.bandwidth_MHz, nr.eta, nr.kDL, sc.beta),
  };
}
