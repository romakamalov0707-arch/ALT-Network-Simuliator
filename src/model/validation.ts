// Сценарийді тексеру (ТЗ 12.5). Хабарламалар қазақ тілінде.
import { kk } from '../data/kk';
import { EQUIPMENT } from '../data/equipment';
import type { Scenario } from './types';
import { buildPreset } from './scenarios';

export const EXPORT_APP = 'alt-network-simulator';

export interface ValidationResult { ok: boolean; errors: string[]; warnings: string[]; scenario?: Scenario }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export function validateScenario(input: unknown): ValidationResult {
  try {
    return validateInner(input);
  } catch {
    // Күтпеген құрылым ешқашан қолданбаны құлатпауы керек
    return { ok: false, errors: [kk.validation.badJson], warnings: [] };
  }
}

const PROFILE_IDS = ['LTE-out', 'NR-out', 'LTE-in', 'NR-in'];
const PRESET_IDS = ['initial', 'expanded', 'optimizedCandidate', 'custom'];

function validateInner(input: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const V = kk.validation;
  if (!isObj(input)) return { ok: false, errors: [V.notObject], warnings };
  const s = input as unknown as Scenario;
  const num = (v: unknown, name: string, lo = -Infinity, hi = Infinity) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) { errors.push(V.finite(name)); return; }
    if (v < lo || v > hi) errors.push(V.range(name, lo, hi));
  };
  const pos = (v: unknown, name: string) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) { errors.push(V.finite(name)); return; }
    if (v <= 0) errors.push(V.positive(name));
  };
  for (const f of ['campus', 'load', 'radio', 'thresholds', 'profiles', 'sites', 'cells'] as const) {
    if (!(f in s)) errors.push(V.missing(f));
  }
  if (errors.length) return { ok: false, errors, warnings };
  if (s.version !== 1) return { ok: false, errors: [V.version], warnings };
  for (const f of ['campus', 'load', 'radio', 'thresholds', 'profiles'] as const) if (!isObj((s as any)[f])) errors.push(V.notObjectField(f));
  if (!Array.isArray(s.sites)) errors.push(V.notArray('sites'));
  if (!Array.isArray(s.cells)) errors.push(V.notArray('cells'));
  if (errors.length) return { ok: false, errors, warnings };
  if (s.preset !== undefined && !PRESET_IDS.includes(s.preset as string)) errors.push(V.badValue('preset'));
  if (s.cells.length > 2000) errors.push(V.range('cells.length', 0, 2000));
  if (!isObj(s.campus.buildings as unknown) && !Array.isArray(s.campus.buildings)) errors.push(V.notArray('campus.buildings'));
  if (Array.isArray(s.campus.buildings) && (s.campus.buildings.length > 20 || s.campus.buildings.some(b => !isObj(b)))) errors.push(V.badValue('campus.buildings'));
  if (s.sites.some(x => !isObj(x) || typeof (x as any).id !== 'string')) errors.push(V.badValue('sites'));
  if (s.cells.some(x => !isObj(x) || typeof (x as any).id !== 'string' || !(x as any).id)) errors.push(V.badValue('cells'));
  if (errors.length) return { ok: false, errors, warnings };
  const siteIds = new Set<string>();
  for (const st of s.sites) { if (siteIds.has(st.id)) errors.push(V.duplicate(st.id)); siteIds.add(st.id); }

  const c = s.campus;
  pos(c.width_m, 'campus.width_m'); pos(c.height_m, 'campus.height_m');
  num(c.gridStep_m, 'campus.gridStep_m', 0.5, 10);
  num(c.ueHeight_m, 'campus.ueHeight_m', 0, 3.5); num(c.dotHeight_m, 'campus.dotHeight_m', 0, 3.5);
  num(c.corridorWidth_m, 'campus.corridorWidth_m', 0, 20);
  if (!Array.isArray(c.partitionFractions)) errors.push(V.missing('partitionFractions'));
  else c.partitionFractions.forEach((f, i) => num(f, `partitionFractions[${i}]`, 0, 1));
  if (!Array.isArray(c.buildings) || c.buildings.length === 0) errors.push(V.missing('campus.buildings'));
  else {
    const ids = new Set<number>();
    c.buildings.forEach(b => {
      const n = `${kk.block} ${b.id}`;
      if (ids.has(b.id)) errors.push(V.duplicate(String(b.id))); ids.add(b.id);
      num(b.x, `${n}.x`, 0, c.width_m); num(b.y, `${n}.y`, 0, c.height_m);
      pos(b.w, `${n}.w`); pos(b.h, `${n}.h`); pos(b.heightFloor_m, `${n}.heightFloor_m`);
      num(b.floors, `${n}.floors`, 1, 30); num(b.share, `${n}.share`, 0, 1);
      if (!Number.isInteger(b.floors)) errors.push(V.finite(`${n}.floors`));
      if (b.x + b.w > c.width_m + 1e-9 || b.y + b.h > c.height_m + 1e-9) errors.push(V.outside(n));
      if (b.basementRect) {
        const r = b.basementRect;
        pos(r.w, `${n}.basementRect.w`); pos(r.h, `${n}.basementRect.h`);
        if (r.x < 0 || r.y < 0 || r.x + r.w > c.width_m + 1e-9 || r.y + r.h > c.height_m + 1e-9) errors.push(V.outside(`${n} (${kk.basement})`));
      }
    });
    for (let i = 0; i < c.buildings.length; i++) for (let j = i + 1; j < c.buildings.length; j++) {
      const a = c.buildings[i], b = c.buildings[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 1e-9 && oy > 1e-9) errors.push(V.overlap(a.id, b.id));
    }
  }
  const L = s.load;
  num(L.people, 'load.people', 0, 100000); num(L.activeFraction, 'load.activeFraction', 0, 1);
  num(L.targetMbps, 'load.targetMbps', 0, 1000); num(L.reserve, 'load.reserve', 0, 5);
  num(L.lteFraction, 'load.lteFraction', 0, 1); num(L.outdoorShare, 'load.outdoorShare', 0, 1);
  const R = s.radio;
  for (const k of ['minDistance_m', 'systemLoss_dB', 'ueGain_dBi', 'ueNoiseFigure_dB', 'bsNoiseFigure_dB', 'ueUlPower_dBm', 'maxAttenuation_dB'] as const) num(R[k], `radio.${k}`);
  pos(R.beamwidthAz_deg, 'radio.beamwidthAz_deg'); pos(R.beamwidthEl_deg, 'radio.beamwidthEl_deg');
  for (const t of ['LTE', 'NR'] as const) {
    const w = R.wallLoss_dB?.[t];
    if (!w) { errors.push(V.missing(`wallLoss_dB.${t}`)); continue; }
    for (const k of ['exterior', 'interior', 'slab', 'basement'] as const) num(w[k], `wallLoss_dB.${t}.${k}`, 0, 200);
  }
  const T = s.thresholds;
  num(T.rsrp_dBm, 'thresholds.rsrp_dBm', -160, 0); num(T.sinr_dB, 'thresholds.sinr_dB', -30, 60); num(T.ulSnr_dB, 'thresholds.ulSnr_dB', -30, 60);
  num(T.outdoorCoverage, 'thresholds.outdoorCoverage', 0, 1); num(T.indoorCoverage, 'thresholds.indoorCoverage', 0, 1);
  for (const id of ['LTE-out', 'NR-out', 'LTE-in', 'NR-in'] as const) {
    const p = s.profiles?.[id];
    if (!p) { errors.push(V.missing(`profiles.${id}`)); continue; }
    pos(p.fDL_MHz, `${id}.fDL_MHz`); pos(p.fUL_MHz, `${id}.fUL_MHz`); pos(p.bandwidth_MHz, `${id}.bandwidth_MHz`);
    pos(p.scs_Hz, `${id}.scs_Hz`); num(p.kDL, `${id}.kDL`, 0, 1); num(p.eta, `${id}.eta`, 0, 30);
    pos(p.nominalPower_W, `${id}.nominalPower_W`); num(p.referenceEirp_dBm, `${id}.referenceEirp_dBm`, -60, 90); num(p.rxGain_dBi, `${id}.rxGain_dBi`, -20, 40);
  }
  num(s.q, 'q', 0, 1); num(s.beta, 'β', 0, 1);
  if (!Array.isArray(s.sites)) errors.push(V.missing('sites'));
  else s.sites.forEach(st => {
    num(st.x, `${st.id}.x`, 0, c.width_m); num(st.y, `${st.id}.y`, 0, c.height_m); num(st.z, `${st.id}.z`, 0, 200);
    num(st.azimuth_deg, `${st.id}.azimuth`, -360, 360); num(st.tilt_deg, `${st.id}.tilt`, -30, 30);
  });
  if (!Array.isArray(s.cells)) errors.push(V.missing('cells'));
  else {
    const ids = new Set<string>();
    s.cells.forEach(cl => {
      if (ids.has(cl.id)) errors.push(V.duplicate(cl.id)); ids.add(cl.id);
      if (cl.tech !== 'LTE' && cl.tech !== 'NR') errors.push(V.missing(`${cl.id}.tech`));
      if (!PROFILE_IDS.includes(cl.profileId)) errors.push(V.badValue(`${cl.id}.profileId`));
      else if (s.profiles?.[cl.profileId]?.tech !== cl.tech) errors.push(V.badValue(`${cl.id}.tech/profileId`));
      if (!Number.isInteger(cl.floor) || !Number.isInteger(cl.zoneId)) errors.push(V.badValue(`${cl.id}.floor`));
      if (cl.etaOverride !== undefined) num(cl.etaOverride, `${cl.id}.etaOverride`, 0, 30);
      if (cl.manual !== undefined && typeof cl.manual !== 'boolean') errors.push(V.badValue(`${cl.id}.manual`));
      if (!s.profiles?.[cl.profileId]) errors.push(V.missing(`${cl.id}.profileId`));
      num(cl.power_W, `${cl.id}.power_W`, 0, 1000);
      num(cl.x, `${cl.id}.x`, 0, c.width_m); num(cl.y, `${cl.id}.y`, 0, c.height_m); num(cl.z, `${cl.id}.z`, -10, 200);
      if (cl.siteId && !s.sites.some(x => x.id === cl.siteId)) errors.push(V.missing(`${cl.id}.siteId`));
      if (!cl.siteId) {
        const b = c.buildings?.find(x => x.id === cl.zoneId);
        if (!b) errors.push(V.missing(`${cl.id}.zoneId`));
        else if (cl.floor === 0 && !b.basement) errors.push(V.basementFloor(cl.id));
        else if (cl.floor > b.floors || cl.floor < 0) errors.push(V.floorMissing(cl.id));
      }
      const max = EQUIPMENT[cl.profileId]?.maxPower_W;
      if (max !== undefined && cl.power_W > max + 1e-12) errors.push(V.powerMax(cl.id));
      if (typeof cl.enabled !== 'boolean') errors.push(V.missing(`${cl.id}.enabled`));
    });
  }
  if (errors.length) return { ok: false, errors, warnings };
  // Қалыпқа келтіру: жетіспейтін өрістерді әдепкі мәнмен толтыру
  const base = buildPreset('initial');
  const scenario: Scenario = { ...base, ...s, preset: (s.preset ?? 'custom') as Scenario['preset'] };
  return { ok: true, errors, warnings, scenario };
}

export function exportPayload(sc: Scenario) {
  return { app: EXPORT_APP, version: 1, savedAt: new Date().toISOString(), scenario: sc };
}

export function parseImport(text: string): ValidationResult {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { ok: false, errors: [kk.validation.badJson], warnings: [] }; }
  if (!isObj(data)) return { ok: false, errors: [kk.validation.notObject], warnings: [] };
  if (data.app !== EXPORT_APP) return { ok: false, errors: [kk.validation.wrongApp], warnings: [] };
  if (data.version !== 1) return { ok: false, errors: [kk.validation.version], warnings: [] };
  return validateScenario(data.scenario);
}
