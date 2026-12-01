// Модельдің типтері (ТЗ 12.2). Барлық шамалардың атауында бірлігі көрсетілген.

export type Tech = 'LTE' | 'NR';
export const TECHS: Tech[] = ['LTE', 'NR'];
export type ZoneId = 0 | 1 | 2 | 3 | 4 | 5; // 0 = ашық аумақ
export type ObstacleType = 0 | 1 | 2 | 3; // 0 сыртқы қабырға, 1 ішкі қабырға, 2 жабын, 3 жертөле қабырғасы

export interface Rect { x: number; y: number; w: number; h: number }

export interface Building {
  id: number;
  color: string;
  x: number; y: number; w: number; h: number;
  floors: number;
  basement: boolean;
  heightFloor_m: number;
  share: number;
  basementRect?: Rect;
}

export interface Campus {
  width_m: number;
  height_m: number;
  gridStep_m: number;
  ueHeight_m: number;
  dotHeight_m: number;
  corridorWidth_m: number;
  partitionFractions: number[];
  buildings: Building[];
}

export interface Load {
  people: number;
  activeFraction: number;
  targetMbps: number;
  reserve: number;
  lteFraction: number;
  outdoorShare: number;
}

export interface WallLoss { exterior: number; interior: number; slab: number; basement: number }

export interface RadioParams {
  minDistance_m: number;
  systemLoss_dB: number;
  ueGain_dBi: number;
  ueNoiseFigure_dB: number;
  bsNoiseFigure_dB: number;
  ueUlPower_dBm: number;
  beamwidthAz_deg: number;
  beamwidthEl_deg: number;
  maxAttenuation_dB: number;
  wallLoss_dB: Record<Tech, WallLoss>;
}

export interface Thresholds {
  rsrp_dBm: number;
  sinr_dB: number;
  ulSnr_dB: number;
  outdoorCoverage: number;
  indoorCoverage: number;
}

export type ProfileId = 'LTE-out' | 'NR-out' | 'LTE-in' | 'NR-in';

export interface EquipmentProfile {
  model: string;
  tech: Tech;
  kind: 'outdoor' | 'indoor';
  fDL_MHz: number;
  fUL_MHz: number;
  bandwidth_MHz: number;
  scs_Hz: number;
  kDL: number;
  eta: number;
  nominalPower_W: number;
  referenceEirp_dBm: number;
  rxGain_dBi: number;
  verifiedStatus: string;
}

export interface Site {
  id: string;
  x: number; y: number; z: number;
  azimuth_deg: number;
  tilt_deg: number;
}

export interface Cell {
  id: string;
  siteId?: string;
  zoneId: number;
  floor: number;
  tech: Tech;
  profileId: ProfileId;
  x: number; y: number; z: number; // сыртқы соталар үшін алаңнан алынады
  enabled: boolean;
  power_W: number;
  etaOverride?: number;
  manual?: boolean;
}

export type PresetName = 'initial' | 'expanded' | 'optimizedCandidate';

export interface Scenario {
  version: number;
  preset: PresetName | 'custom';
  campus: Campus;
  load: Load;
  radio: RadioParams;
  thresholds: Thresholds;
  profiles: Record<ProfileId, EquipmentProfile>;
  sites: Site[];
  cells: Cell[];
  q: number;
  beta: number;
}

/** Есептеуге дайын сота: орны, бағыты, профилі анықталған. */
export interface ResolvedCell {
  idx: number;
  id: string;
  tech: Tech;
  outdoor: boolean;
  zoneId: number;
  floor: number;
  x: number; y: number; z: number;
  azimuth_deg: number;
  tilt_deg: number;
  eirp_dBm: number;
  profile: EquipmentProfile;
}

export interface Plane {
  axis: 0 | 1 | 2;
  value: number;
  lo1: number; hi1: number;
  lo2: number; hi2: number;
  type: ObstacleType;
}

export interface FloorGridInfo {
  zoneId: number;
  floor: number;
  rect: Rect;
  start: number; // нүктелер индексі
  count: number;
  nx: number;
  ny: number;
  area_m2: number;
}

export interface Grid {
  n: number;
  x: Float64Array;
  y: Float64Array;
  z: Float64Array;
  dx: Float64Array;
  dy: Float64Array;
  area: Float64Array;
  zone: Int8Array;
  floor: Int8Array;
  floors: FloorGridInfo[];
  outdoorMethod: 'center' | 'clip';
}

export interface TechPointResults {
  rsrp: Float64Array; // NaN = қамту жоқ (белсенді сота жоқ)
  sinr: Float64Array;
  ulSnr: Float64Array;
  serving: Int32Array; // -1 = жоқ (ең күшті RSRP ұяшығы)
  pass: Uint8Array;
  ulPass: Uint8Array;
  /** Теңестірілген бөлудегі негізгі ұяшық (-1 = бекітілмеген). */
  assigned?: Int32Array;
  /** Нүкте сұранысының қызмет көрсетілген үлесі [0..1]; қамту жоқ → 0. */
  servedFrac?: Float64Array;
}

/** Әр нүкте үшін сапа талаптарынан өтетін ұяшықтар (RSRP бойынша кему ретімен), CSR пішімі. */
export interface Candidates { off: Int32Array; cell: Int32Array }

export interface CoverageTriple { LTE: number | null; NR: number | null; any: number | null }

export interface ZoneMetric {
  key: string;
  zoneId: number;
  floor: number | null;
  area_m2: number;
  dl: CoverageTriple;
  rsrpOnly: { LTE: number | null; NR: number | null };
  ul: { LTE: number | null; NR: number | null };
}

export interface CoverageMetrics {
  outdoor: ZoneMetric;
  indoor: ZoneMetric;
  zones: ZoneMetric[]; // 0..5
  floors: ZoneMetric[];
}

export interface FloorCapacity {
  zoneId: number;
  floor: number | null; // ашық аумақ үшін null
  area_m2: number;
  tech: Tech;
  activeUsers: number;
  demandNoReserve_Mbps: number;
  demand_Mbps: number;
  cells: number;
  available_Mbps: number;
  headroom_Mbps: number;
  loadPercent: number | null;
  vEst_Mbps: number | null;
  deficit: boolean;
}

export interface CellLoad {
  cellId: string;
  tech: Tech;
  zoneId: number;
  floor: number;
  outdoor: boolean;
  users: number;             // осы ұяшыққа бекітілген пайдаланушылар (бөлшек)
  demand_Mbps: number;       // бекітілген сұраныс v жылдамдығымен (қорсыз)
  served_Mbps: number;       // нақты қызмет көрсетілген (≤ сыйымдылық)
  capacity_Mbps: number;     // C·β (өшірулі немесе 0 Вт → 0)
  loadPercent: number | null;      // demand / C
  planLoadPercent: number | null;  // demand·(1+r) / C
  perUser_Mbps: number | null;
  overloaded: boolean;
}

export type AssignMode = 'maxRsrp' | 'balanced';

export interface AssignFloor {
  zoneId: number;
  floor: number | null;
  tech: Tech;
  users: number;
  demand_Mbps: number;       // v бойынша
  uncovered_Mbps: number;    // қамту жоқ
  served_Mbps: number;
  unserved_Mbps: number;     // қамту бар, бірақ сыйымдылық жетпеді
  planShortfall_Mbps: number; // (1+r) қорымен жоспарлағанда жетіспейтін
}

export interface AssignTech {
  users: number;
  demand_Mbps: number;
  plan_Mbps: number;
  uncovered_Mbps: number;
  uncoveredUsers: number;
  served_Mbps: number;
  unserved_Mbps: number;
  unservedUsers: number;
  planShortfall_Mbps: number;
  capacity_Mbps: number;
  nominal_Mbps: number;
  overloadedCells: number;
}

export interface AssignmentResult {
  mode: AssignMode;
  byTech: Record<Tech, AssignTech>;
  cells: CellLoad[];
  floors: AssignFloor[];
  problemFloors: number;   // кемінде бір технологиясы бар қабаттар/аймақтар
  problemPairs: number;    // «қабат — технология» жұптары
}

export interface CapacityResults {
  activeUsers: number;
  demandNoReserve_Mbps: number;
  demand_Mbps: number;
  byTech: Record<Tech, {
    users: number;
    demandNoReserve_Mbps: number;
    demand_Mbps: number;
    available_Mbps: number;
    nominal_Mbps: number;
    cells: number;
    headroom_Mbps: number;
    loadPercent: number | null;
    requiredCells: number;
  }>;
  zones: FloorCapacity[];
  floors: FloorCapacity[];
  /** Жоспарлау әдісі (ТЗ 7.2): әр қабат тек өз ұяшықтарымен. */
  planningDeficits: FloorCapacity[];
  /** Нақты бөлу (жүктемені теңестіру) бойынша тапшылығы бар «қабат—технология» жұптары. */
  deficits: AssignFloor[];
  balanced: AssignmentResult | null;
  maxRsrp: AssignmentResult | null;
}

export interface Results {
  revision: number;
  grid?: Grid; // тек геометрия өзгергенде жіберіледі
  geomKey: string;
  points: Record<Tech, TechPointResults>;
  coverage: CoverageMetrics;
  capacity: CapacityResults;
  cells: ResolvedCell[];
  warnings: Warning[];
  /** q = 1 кезіндегі біріктірілген қамту (q < 1 болғанда салыстыру үшін). */
  coverageAtQ1: { outdoor: number | null; indoor: number | null } | null;
  timing_ms: number;
}

export type WarningCode =
  | 'qBeta' | 'q0' | 'lowQOnly' | 'allOff' | 'lteOff' | 'nrOff' | 'clipGrid' | 'powerAbove'
  | 'outdoorTarget' | 'indoorTarget' | 'unserved' | 'uncovered' | 'reserve' | 'overloadMaxRsrp' | 'planningDeficit' | 'fineGrid';

export interface Warning {
  code: WarningCode;
  count?: number;
  value?: number;
  block?: number;
  floor?: number;
  cellId?: string;
  siteId?: string;
  tech?: Tech;
  panel?: 'settings' | 'load' | 'map' | 'equipment' | 'compare';
}
