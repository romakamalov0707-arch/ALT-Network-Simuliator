// Радио формулалары (ТЗ 2, 4.2, 5). Таза функциялар, бірліктер атауда.
import type { EquipmentProfile, RadioParams, Tech, WallLoss } from './types';

export const C_LIGHT_mps = 299_792_458;
export const THERMAL_NOISE_dBmHz = -174;

export const wToDbm = (p_W: number) => 10 * Math.log10(p_W * 1000);
export const dbmToMw = (p_dBm: number) => Math.pow(10, p_dBm / 10);
export const dbmToW = (p_dBm: number) => Math.pow(10, (p_dBm - 30) / 10);
export const mwToDbm = (p_mW: number) => 10 * Math.log10(p_mW);
export const wavelength_m = (f_MHz: number) => C_LIGHT_mps / (f_MHz * 1e6);
export const scsNr_kHz = (mu: number) => 15 * Math.pow(2, mu);

/** FSPL, ITU-R P.525: 32,44 + 20lg f(МГц) + 20lg d(км). */
export function fspl_dB(f_MHz: number, d_m: number, minDistance_m = 1): number {
  const d = Math.max(d_m, minDistance_m);
  return 32.44 + 20 * Math.log10(f_MHz) + 20 * Math.log10(d / 1000);
}

export function obstacleLoss_dB(counts: ArrayLike<number>, w: WallLoss, off = 0): number {
  return counts[off] * w.exterior + counts[off + 1] * w.interior + counts[off + 2] * w.slab + counts[off + 3] * w.basement;
}

/** EIRP_RS(P) = EIRP_RS0 + 10lg(P/P0). P≤0 → null (сота есептен шығарылады). */
export function eirpAtPower_dBm(baseEirp_dBm: number, power_W: number, basePower_W: number): number | null {
  if (!(power_W > 0) || !(basePower_W > 0)) return null;
  return baseEirp_dBm + 10 * Math.log10(power_W / basePower_W);
}

export function wrapAngle_deg(a: number): number {
  return ((((a + 180) % 360) + 360) % 360) - 180;
}

export interface DirLoss { angleAz_deg: number; dAz_deg: number; angleDown_deg: number; dEl_deg: number; aH_dB: number; aDir_dB: number }

/** Сыртқы антенна диаграммасы (3GPP TR 38.901 элемент пішінінің жеңілдетілген түрі). */
export function directionalLoss(
  dx: number, dy: number, dz: number, azimuth_deg: number, tilt_deg: number,
  bwAz_deg = 65, bwEl_deg = 65, maxAtt_dB = 30,
): DirLoss {
  const angleAz = Math.atan2(dx, dy) * 180 / Math.PI;
  const dAz = wrapAngle_deg(angleAz - azimuth_deg);
  const angleDown = Math.atan2(-dz, Math.hypot(dx, dy)) * 180 / Math.PI;
  const dEl = angleDown - tilt_deg;
  const aH = Math.min(maxAtt_dB, 12 * (dAz / bwAz_deg) ** 2);
  const aDir = Math.min(maxAtt_dB, 12 * (dAz / bwAz_deg) ** 2 + 12 * (dEl / bwEl_deg) ** 2);
  return { angleAz_deg: angleAz, dAz_deg: dAz, angleDown_deg: angleDown, dEl_deg: dEl, aH_dB: aH, aDir_dB: aDir };
}

export function noise_dBm(bandwidth_Hz: number, nf_dB: number): number {
  return THERMAL_NOISE_dBmHz + 10 * Math.log10(bandwidth_Hz) + nf_dB;
}

export function dlNoise_dBm(p: EquipmentProfile, r: RadioParams): number {
  return noise_dBm(p.scs_Hz, r.ueNoiseFigure_dB);
}
export function ulNoise_dBm(p: EquipmentProfile, r: RadioParams): number {
  return noise_dBm(12 * p.scs_Hz, r.bsNoiseFigure_dB);
}

/** SINR = S / (q·I + N), барлығы мВт-та. I теріс болмайды. */
export function sinr_dB(s_mW: number, i_mW: number, q: number, n_mW: number): number {
  return 10 * Math.log10(s_mW / (Math.max(0, i_mW) * q + n_mW));
}

export function rsrp_dBm(eirp_dBm: number, ueGain_dBi: number, lTotal_dB: number, lSys_dB: number, aDir_dB: number): number {
  return eirp_dBm + ueGain_dBi - lTotal_dB - lSys_dB - aDir_dB;
}

/** UL шулық жуық бағалау (ТЗ 5.5). */
export function ulSnr_dB(lTotalDl_dB: number, p: EquipmentProfile, r: RadioParams, aDir_dB: number): { lUl_dB: number; prx_dBm: number; noise_dBm: number; snr_dB: number } {
  const lUl = lTotalDl_dB + 20 * Math.log10(p.fUL_MHz / p.fDL_MHz);
  const prx = r.ueUlPower_dBm + p.rxGain_dBi - lUl - aDir_dB - r.systemLoss_dB;
  const n = ulNoise_dBm(p, r);
  return { lUl_dB: lUl, prx_dBm: prx, noise_dBm: n, snr_dB: prx - n };
}

/** Аналитикалық максимал қашықтық (ТЗ 6.1). */
export function maxRange_m(eirp_dBm: number, ueGain_dBi: number, lSys_dB: number, rsrpMin_dBm: number, lObs_dB: number, aDir_dB: number, f_MHz: number) {
  const lMax = eirp_dBm + ueGain_dBi - lSys_dB - rsrpMin_dBm;
  const dKm = Math.pow(10, (lMax - lObs_dB - aDir_dB - 32.44 - 20 * Math.log10(f_MHz)) / 20);
  return { lMax_dB: lMax, d_m: dKm * 1000 };
}

/** Соты өткізу қабілеті C = B·η·k_DL·β (Мбит/с). */
export function cellCapacity_Mbps(bandwidth_MHz: number, eta: number, kDL: number, beta = 1): number {
  return bandwidth_MHz * eta * kDL * beta;
}

export function wallLossFor(r: RadioParams, t: Tech): WallLoss { return r.wallLoss_dB[t]; }
