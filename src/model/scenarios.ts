// Сценарийлер және соталар генераторы (ТЗ 8, 9, 12.4).
import defaults from '../data/defaultScenario.json';
import type { Building, Cell, PresetName, ProfileId, ResolvedCell, Scenario, Site, Tech } from './types';
import { dotZ_m, floorList, floorRect } from './geometry';
import { eirpAtPower_dBm } from './radio';

export const STORAGE_KEY = 'alt-network-simulator:v2';
export const PRESETS: PresetName[] = ['initial', 'expanded', 'optimizedCandidate'];

type FloorCounts = Record<string, Record<string, [number, number]>>;
export const DEFAULTS = defaults as unknown as {
  version: number;
  campus: Scenario['campus'];
  load: Scenario['load'];
  radio: Scenario['radio'];
  thresholds: Scenario['thresholds'];
  profiles: Scenario['profiles'];
  sites: Site[];
  floorCounts: Record<string, FloorCounts>;
  scenarios: Record<PresetName, { siteIds: string[]; floorCounts: string; q: number; beta: number }>;
  defaultScenario: PresetName;
};

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const pad2 = (n: number) => String(n).padStart(2, '0');

export function floorTag(floor: number): string {
  return floor === 0 ? 'B1' : `F${pad2(floor)}`;
}

export function indoorCellId(block: number, floor: number, tech: Tech, n: number): string {
  return `B${block}-${floorTag(floor)}-${tech}-${pad2(n)}`;
}

/** m түйіннің бастапқы орны: f_j=(j+0,5)/m ұзын қабырға бойымен. */
export function autoPositions(b: Building, floor: number, m: number, dotHeight_m: number): { x: number; y: number; z: number }[] {
  const r = floorRect(b, floor);
  const z = b.heightFloor_m * (floor - 1) + dotHeight_m;
  const out = [];
  for (let j = 0; j < m; j++) {
    const f = (j + 0.5) / m;
    if (r.w >= r.h) out.push({ x: r.x + r.w * f, y: r.y + r.h / 2, z });
    else out.push({ x: r.x + r.w / 2, y: r.y + r.h * f, z });
  }
  return out;
}

export function makeIndoorCells(sc: Pick<Scenario, 'campus' | 'profiles'>, b: Building, floor: number, tech: Tech, m: number): Cell[] {
  const profileId: ProfileId = tech === 'LTE' ? 'LTE-in' : 'NR-in';
  return autoPositions(b, floor, m, sc.campus.dotHeight_m).map((p, j) => ({
    id: indoorCellId(b.id, floor, tech, j + 1),
    zoneId: b.id, floor, tech, profileId,
    x: p.x, y: p.y, z: p.z,
    enabled: true,
    power_W: sc.profiles[profileId].nominalPower_W,
  }));
}

export function makeSiteCells(sc: Pick<Scenario, 'profiles'>, s: Site): Cell[] {
  return (['LTE', 'NR'] as Tech[]).map(tech => {
    const profileId: ProfileId = tech === 'LTE' ? 'LTE-out' : 'NR-out';
    return {
      id: `${s.id}-${tech}`, siteId: s.id, zoneId: 0, floor: 0, tech, profileId,
      x: s.x, y: s.y, z: s.z, enabled: true, power_W: sc.profiles[profileId].nominalPower_W,
    };
  });
}

export function buildPreset(name: PresetName): Scenario {
  const def = DEFAULTS.scenarios[name];
  const base = {
    campus: clone(DEFAULTS.campus),
    profiles: clone(DEFAULTS.profiles),
  };
  const sites = DEFAULTS.sites.filter(s => def.siteIds.includes(s.id)).map(clone);
  const cells: Cell[] = [];
  for (const s of sites) cells.push(...makeSiteCells(base, s));
  const fc = DEFAULTS.floorCounts[def.floorCounts];
  for (const b of base.campus.buildings) {
    for (const k of floorList(b)) {
      const pair = fc[String(b.id)]?.[String(k)] ?? [0, 0];
      cells.push(...makeIndoorCells(base, b, k, 'LTE', pair[0]));
      cells.push(...makeIndoorCells(base, b, k, 'NR', pair[1]));
    }
  }
  return {
    version: DEFAULTS.version,
    preset: name,
    campus: base.campus,
    load: clone(DEFAULTS.load),
    radio: clone(DEFAULTS.radio),
    thresholds: clone(DEFAULTS.thresholds),
    profiles: base.profiles,
    sites,
    cells,
    q: def.q,
    beta: def.beta,
  };
}

/** Есептеуге қатысатын соталар (қосулы, P>0). */
export function resolveCells(sc: Scenario, tech?: Tech): ResolvedCell[] {
  const out: ResolvedCell[] = [];
  for (const c of sc.cells) {
    if (tech && c.tech !== tech) continue;
    if (!c.enabled) continue;
    const prof = sc.profiles[c.profileId];
    const eirp = eirpAtPower_dBm(prof.referenceEirp_dBm, c.power_W, prof.nominalPower_W);
    if (eirp === null) continue;
    const site = c.siteId ? sc.sites.find(s => s.id === c.siteId) : undefined;
    if (c.siteId && !site) continue;
    out.push({
      idx: out.length,
      id: c.id,
      tech: c.tech,
      outdoor: prof.kind === 'outdoor',
      zoneId: c.zoneId,
      floor: c.floor,
      x: site ? site.x : c.x,
      y: site ? site.y : c.y,
      z: site ? site.z : c.z,
      azimuth_deg: site ? site.azimuth_deg : 0,
      tilt_deg: site ? site.tilt_deg : 0,
      eirp_dBm: eirp,
      profile: prof,
    });
  }
  return out;
}

export function cellEta(sc: Scenario, c: Cell): number {
  return c.etaOverride ?? sc.profiles[c.profileId].eta;
}

export function countCells(sc: Scenario): { LTE: number; NR: number; total: number; sites: number; indoorLTE: number; indoorNR: number } {
  const act = sc.cells.filter(c => c.enabled && c.power_W > 0);
  const LTE = act.filter(c => c.tech === 'LTE').length;
  const NR = act.filter(c => c.tech === 'NR').length;
  return {
    LTE, NR, total: LTE + NR, sites: sc.sites.length,
    indoorLTE: act.filter(c => c.tech === 'LTE' && !c.siteId).length,
    indoorNR: act.filter(c => c.tech === 'NR' && !c.siteId).length,
  };
}

/** Этаждағы соталарды автоматты қайта орналастыру. */
export function autoPlaceFloor(sc: Scenario, block: number, floor: number, tech: Tech): Scenario {
  const b = sc.campus.buildings.find(x => x.id === block);
  if (!b) return sc;
  const list = sc.cells.filter(c => c.zoneId === block && c.floor === floor && c.tech === tech && !c.siteId);
  const pos = autoPositions(b, floor, list.length, sc.campus.dotHeight_m);
  const map = new Map(list.map((c, i) => [c.id, pos[i]]));
  return { ...sc, cells: sc.cells.map(c => map.has(c.id) ? { ...c, ...map.get(c.id)!, manual: false } : c) };
}

export function setFloorCount(sc: Scenario, block: number, floor: number, tech: Tech, m: number): Scenario {
  const b = sc.campus.buildings.find(x => x.id === block);
  if (!b) return sc;
  const existing = sc.cells.filter(c => c.zoneId === block && c.floor === floor && c.tech === tech && !c.siteId);
  let cells = sc.cells;
  if (m < existing.length) {
    const remove = new Set(existing.slice(m).map(c => c.id));
    cells = cells.filter(c => !remove.has(c.id));
  } else if (m > existing.length) {
    const used = new Set(sc.cells.map(c => c.id));
    const profileId: ProfileId = tech === 'LTE' ? 'LTE-in' : 'NR-in';
    const pos = autoPositions(b, floor, m, sc.campus.dotHeight_m);
    const add: Cell[] = [];
    let n = 1;
    for (let j = existing.length; j < m; j++) {
      while (used.has(indoorCellId(block, floor, tech, n))) n++;
      const id = indoorCellId(block, floor, tech, n); used.add(id);
      add.push({ id, zoneId: block, floor, tech, profileId, ...pos[j], enabled: true, power_W: sc.profiles[profileId].nominalPower_W });
    }
    // Тұрақты реттілік: блок → этаж → технология
    const lastIdx = cells.reduce((acc, c, i) => (c.zoneId === block && c.floor === floor && !c.siteId ? i : acc), -1);
    cells = lastIdx >= 0 ? [...cells.slice(0, lastIdx + 1), ...add, ...cells.slice(lastIdx + 1)] : [...cells, ...add];
  }
  return { ...sc, cells, preset: 'custom' };
}

export function sitesCatalog(): Site[] {
  return DEFAULTS.sites.map(clone);
}

/**
 * Оқу сайтының негізгі сценарийі: үш сыртқы станция (BS-1…BS-3, әрқайсысында LTE + NR)
 * және ішкі радиомодульдер. Кедергі коэффициенті q = 1, β = 1 (жеңілдетілген интерфейсте өзгертілмейді).
 */
export function buildDemo(): Scenario {
  return { ...buildPreset('optimizedCandidate'), q: 1, beta: 1 };
}

/** Ішкі радиомодульдерді бірге қосу/өшіру (бөлмелер мен жертөлелердегі әсерін көрсету үшін). */
export function setIndoor(sc: Scenario, on: boolean): Scenario {
  return { ...sc, cells: sc.cells.map(c => (c.siteId ? c : { ...c, enabled: on })) };
}

export function indoorOn(sc: Scenario): boolean {
  return sc.cells.some(c => !c.siteId && c.enabled);
}
