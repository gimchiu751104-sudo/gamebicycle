export type GameScreen = 'title' | 'playing' | 'paused' | 'victory' | 'podium';
export type ModalKind = 'none' | 'mode' | 'characters' | 'routes' | 'garage' | 'medals' | 'training';
export type GameMode = 'career' | 'race';

export interface CharacterTrainingBoost {
  ftpBonus: number;
  wPrimeBonusKj: number;
  sprintBonus: number;
  sessionsCompleted: number;
}

export type CharacterId = 'zhan' | 'qiu' | 'jiji' | 'kun' | 'qi' | 'lin' | 'su';

export interface CharacterVisualProfile {
  jerseyPrimary: string;
  jerseySecondary: string;
  helmetPrimary: string;
  helmetSecondary: string;
  framePrimary: string;
  frameAccent: string;
  hairColor: string;
  hairStyle: 'short' | 'ponytail' | 'twintails';
  eyewear: 'round_glasses' | 'sunglasses' | 'rect_glasses' | 'tinted_visor' | 'none';
  bodyScaleX: number;
  bodyScaleY: number;
  signatureTag: string;
}

export interface CharacterStats {
  speed: number;    // 平路極速 (0-100)
  burst: number;    // 重踩爆發 (0-100)
  climb: number;    // 爬坡效率 (0-100)
  stamina: number;  // 體力恢復與補給 (0-100)
  aero: number;     // 抗風阻 (0-100)
}

export interface CharacterPhysicsSpec {
  ftpWatts: number;         // Exact FTP (W)
  wPrimeKj: number;         // Exact W' anaerobic battery (kJ)
  weightKg: number;         // Exact rider body weight (kg)
  cda: number;              // Exact aerodynamic drag area (m²)
  sprintMultiplier: number; // Exact sprint power multiplier (x FTP)
  supplyEfficiency: number; // Exact supply/refuel efficiency multiplier
}

export type UltimateVfxStyle =
  | 'flame_afterimage'
  | 'sonic_arrow'
  | 'thunder_burst'
  | 'mountain_wings'
  | 'holy_sanctuary';

export interface UltimateSkillSpec {
  name: string;
  shortName: string;
  sub: string;
  effectSummary: string;
  quote: string;
  sfxTag: string;
  voiceLine: string;
  vfxStyle: UltimateVfxStyle;
  primaryColor: string;
  secondaryColor: string;
  durationSec: number;
  powerBonusWatts: number;
  powerMultiplier: number;
  lockedMinWatts?: number;
  cdaMultiplier: number;
  uphillGravityScale: number;
  speedCapBonusMs: number;
  instantSpeedBoostMs: number;
  minCadenceRpmFloor?: number;
  hypoxiaImmune?: boolean;
  instantGreenHeal: number;
  instantWPrimePct: number;
  fatigueCeilingBoost: number;
  greenRegenPerSec: number;
  wPrimeRegenJPerSec: number;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  title: string;
  description: string;
  portraitPath: string;
  accentColor: string;
  spriteFilter: string;
  useClimberSprite?: boolean;
  riderBaseSpriteKey?: string;
  riderSprintSpriteKey?: string;
  visualProfile: CharacterVisualProfile;
  stats: CharacterStats;
  physics: CharacterPhysicsSpec;
  ultimateName: string;
  ultimateSub: string;
  ultimateQuote: string;
  ultimate: UltimateSkillSpec;
}

export type RouteCategory = 'north' | 'central' | 'south' | 'alpine' | 'annual';
export type TrackCategory = 'training' | 'annual_race';
export type BgTheme = 'mountains' | 'coast' | 'night';
export type HighwayType = 'provincial' | 'county';
export type SceneryStyle =
  | 'route_139'
  | 'sun_moon_lake'
  | 'wuling'
  | 'fengguizui'
  | 'coast_west'
  | 'coast_north'
  | 'zhongliao'
  | 'tour_620';

export type TrackSegmentEvent =
  | 'tutorial_cadence'
  | 'gear_shift_hint'
  | 'finish_sprint'
  | 'draft_train'
  | 'crosswind_gust'
  | 'aid_station'
  | 'chainring_check'
  | 'peloton_surge'
  | 'landmark_arch'
  | 'scenic_recovery'
  | 'w_prime_drain'
  | 'apex_line'
  | 'interval_climb'
  | 'kom_gate'
  | 'aero_cruise'
  | 'sprint_finish'
  | 'pacing_start'
  | 'last_aid_station'
  | 'hypoxia_ftp_drop'
  | 'cold_headwind_boss'
  | 'mass_start_peloton'
  | 'aid_station_1_2'
  | 'cutoff_timer_check'
  | 'aid_station_3_4'
  | 'monsoon_tailwind'
  | 'truck_turbulence'
  | 'bonk_risk_zone'
  | 'night_headlight_mode'
  | 'wet_asphalt_day_1'
  | 'night_cycle_fatigue'
  | 'downslope_gust'
  | 'ultra_endurance_finish';

export interface TrackSegmentSpec {
  order: number;
  label: string;
  distance_km: number;
  slope_pct: number;
  curve: number;
  wind_mps: number;
  event: TrackSegmentEvent;
}

export interface TrackSegmentSpan {
  spec: TrackSegmentSpec;
  lapIndex: number;
  startIndex: number;
  endIndex: number;
  startZ: number;
  endZ: number;
  startPct: number;
  endPct: number;
}

export interface RouteDef {
  id: string;
  name: string;
  region: string;
  trackCategory: TrackCategory;
  highwayCode: string;
  highwayType: HighwayType;
  sceneryStyle: SceneryStyle;
  baseElevationM: number;
  summitElevationM: number;
  elevationStartM: number;
  elevationPeakM: number;
  regionLabel: string;
  category: RouteCategory;
  description: string;
  targetDurationMin: number;
  distanceKm: number;
  realDistanceKm: number;
  compressionRatio: string;
  segmentCount: number;
  segments: TrackSegmentSpec[];
  difficulty: number; // 1-5
  bgTheme: BgTheme;
  isNight: boolean;
  hasDynamicNight?: boolean;
  hasRainStorm: boolean;
  hasHypoxia?: boolean;
  cutOffTimeSec?: number;
  supplyStationPcts?: number[];
  landmarks: string[];
  featureBadges: string[];
  mapX: number; // 0..100 SVG X coordinate on Taiwan map
  mapY: number; // 0..100 SVG Y coordinate on Taiwan map
  windStrength: number; // 0 to 1
  steepness: number;    // 0.3 to 1.8
  curviness: number;    // 0.4 to 1.4
  rewardCoins: number;
  medalName: string;
  propStyle: 'palm' | 'pine' | 'mixed';
  proSpawnChance: number;
  isLapMode?: boolean;
  defaultLaps?: number;
}

export type BikeBrandId = 'jiefeng' | 'meili' | 'gongxue' | 'legend';
export type WheelBrandId = 'shiman' | 'dtsw' | 'campa';
export type PaintFinishId = 'glossy' | 'matte' | 'chameleon';
export type PaintPatternId =
  | 'solid'
  | 'racing_stripes'
  | 'aero_gradient'
  | 'mountain_contour'
  | 'ocean_wave';
export type PaintColorId =
  | 'aurora_white'
  | 'racing_red'
  | 'sky_celeste'
  | 'obsidian_black'
  | 'sunset_volt';
export type StickerSlotId = 'top_tube' | 'down_tube' | 'seat_tube';
export type StickerId =
  | 'none'
  | 'tw_bear'
  | 'boba_tea'
  | 'slippers'
  | 'tw_island'
  | 'route_139'
  | 'mango_ice'
  | 'pingan_charm'
  | 'wuling_badge';
export type StickerScaleId = 'sm' | 'md' | 'lg';
export type RiderMood = 'normal' | 'sprint' | 'draft' | 'bonk';

export interface PaintPatternDef {
  id: PaintPatternId;
  name: string;
  enLabel: string;
  description: string;
  cost: number;
}

export interface StickerDef {
  id: Exclude<StickerId, 'none'>;
  name: string;
  tag: string;
  cost: number;
  accentHex: string;
}

export interface BikeStickerSlotConfig {
  stickerId: StickerId;
  scale: StickerScaleId;
  flipX: boolean;
}

export type BikeStickersConfig = Record<StickerSlotId, BikeStickerSlotConfig>;

export type FrameTubeProfile = 'alloy_round' | 'carbon_semi' | 'climb_sl' | 'aero_pro';
export type RotorStyle = 'steel' | 'cooling' | 'pro_dark';

export interface BikeCatalogItem {
  id: string;
  brandId: BikeBrandId;
  brandName: string;
  modelCode: string;
  tier: 1 | 2 | 3 | 4;
  tierLabel: string;
  specialty: 'balanced' | 'climb' | 'aero' | 'legend';
  tubeProfile: FrameTubeProfile;
  routingLabel: string;
  recommendedRouteLabel: string;
  name: string;
  brandNote: string;
  cost: number;
  bikeWeightKg: number;      // Exact bike weight: ~9.6-9.9 (T1), ~7.9-8.1 (T2), ~6.8-7.1 (T3)
  aeroDragReduction: number; // Fractional CdA reduction e.g. 0.08 = -8%
  climbBonus: number;
  burstBonus: number;
  staminaEfficiency: number;
  crosswindStability: number; // 0-100 stability rating
  isAeroLegend?: boolean;
  previewImage?: string;
  previewFilter?: string;
  drivetrainLabel?: string;
  accentColor: string;
}

export interface WheelCatalogItem {
  id: string;
  brandId: WheelBrandId;
  brandName: string;
  tier: 1 | 2 | 3;
  tierLabel: string;
  specialty: 'balanced' | 'climb' | 'aero';
  rimDepthMm: number;        // e.g. 24-28 shallow alloy, 33-36 climb carbon, 50-62 deep aero carbon
  rotorStyle: RotorStyle;
  cassetteRange: string;
  crosswindStability: number; // 0-100 (shallow = higher stability, deep aero = lower stability)
  recommendedRouteLabel: string;
  name: string;
  brandNote: string;
  cost: number;
  wheelWeightKg: number;     // ~1.8kg starter -> 1.5kg -> 1.31/1.45kg
  weightReductionKg: number; // 0, 0.3, 0.48/0.35
  aeroDragReduction: number; // 0, 0.03, 0.035/0.06
  sprintBurstBonus: number;  // +0.15 (+15%) for climbing lightweight tier 3
  ratchetTier: 1 | 2 | 3;    // Freehub ratchet crispness & loudness tier
  ratchetPitchHz: number;
  previewImage?: string;
  previewFilter?: string;
  accentColor: string;
}

export interface PaintFinishDef {
  id: PaintFinishId;
  name: string;
  enLabel: string;
  description: string;
  cost: number;
}

export interface PaintColorDef {
  id: PaintColorId;
  name: string;
  primaryHex: string;
  secondaryHex: string;
  highlightHex: string;
  rimHex: string;
  tag: string;
}

export interface UpgradeTier {
  level: number;
  name: string;
  brandNote: string;
  cost: number;
  weightReductionKg: number; // Frame upgrade reduces bike weight (kg)
  cdaReduction: number;      // Wheelset upgrade reduces CdA (m²)
  speedBonus: number;   // multiplier e.g. 0.05
  burstBonus: number;
  climbBonus: number;
  aeroBonus: number;
  staminaEfficiency: number; // reduces stamina drain
  isAeroLegend?: boolean;
  previewImage?: string;
}

export interface MedalRecord {
  routeId: string;
  medalName: string;
  bestRank: number;
  bestTimeSec: number;
  earnedAt: number;
}

export interface SprintLeaderboardEntry {
  id: string;
  name: string;
  characterId?: CharacterId;
  isPlayer: boolean;
  timeSec: number;
  peakSpeedKmh: number;
  avgSpeedKmh: number;
  recordedAt: number;
}

export interface SprintChallengeSummary {
  segmentName: string;
  timeSec: number;
  targetTimeSec: number;
  peakSpeedKmh: number;
  avgSpeedKmh: number;
  rank: number;
  totalEntries: number;
  beatTarget: boolean;
  isNewRecord: boolean;
  bonusCoins: number;
  badgeTitle: string;
}

export interface SaveData {
  schemaVersion: number;
  coins: number;
  frameLevel: number;
  wheelLevel: number;
  selectedBikeId: string;
  ownedBikeIds: string[];
  selectedWheelId: string;
  ownedWheelIds: string[];
  paintColorId: PaintColorId;
  paintFinishId: PaintFinishId;
  ownedFinishes: PaintFinishId[];
  paintPatternId: PaintPatternId;
  ownedPatterns: PaintPatternId[];
  bikeStickers: BikeStickersConfig;
  ownedStickers: Array<Exclude<StickerId, 'none'>>;
  selectedCharId: CharacterId;
  selectedRouteId: string;
  medals: Record<string, MedalRecord>;
  shuisheSprintLeaderboard: SprintLeaderboardEntry[];
  shuisheSprintBestSec: number | null;
  shuisheSprintBadgeEarned: boolean;
  muted: boolean;
  totalRaces: number;
  discoveredLandmarks: string[];
  trainingBoosts?: Partial<Record<CharacterId, CharacterTrainingBoost>>;
}

export type NpcTier = 'beginner' | 'club' | 'climber' | 'pro';
export type NpcPersonality = 'breakaway' | 'domestique' | 'climber' | 'sprinter';
export type BanterExpr = 'smug' | 'fire' | 'sweat' | 'laugh' | 'cool' | 'shock';

export interface BanterLine {
  expr: BanterExpr;
  text: string;
}

export interface NpcEntity {
  id: number;
  tier: NpcTier;
  personality: NpcPersonality;
  name: string;
  characterId?: CharacterId;
  accentColor?: string;
  z: number;
  offsetX: number; // -0.85 to +0.85
  targetOffsetX: number;
  speed: number; // world units / sec
  speedMs: number;
  baseSpeed: number;
  cadencePhase: number;
  // Shared Martin (1998) physics & Physiology (NO rubber-banding)
  massKg: number;
  cda: number;
  crr: number;
  climbFactor: number;
  aeroFactor: number;
  drivetrain: DrivetrainState;
  physiology: PhysiologyState;
  powerWatts: number;
  cadenceRpm: number;
  sprinting: boolean;
  coasting: boolean;
  supertuckActive: boolean;
  draftingPct: number;
  draftPosition: number;
  draftDragReduction: number;
  // Race & banter state
  overtaken: boolean;
  wasAheadOfPlayer: boolean;
  banterCooldown: number;
  bubbleText: string | null;
  bubbleExpr: BanterExpr;
  bubbleTimer: number;
}

export type PickupKind = 'water' | 'gel' | 'banana' | 'cone';

export interface RoadItem {
  id: number;
  kind: PickupKind;
  z: number;
  offsetX: number;
  collected: boolean;
}

export type PhotoLandmarkKind =
  | 'photo_wuling_deck'
  | 'photo_fengguizui_deck'
  | 'photo_baguashan_deck'
  | 'photo_coastal_lighthouse'
  | 'photo_sunmoon_deck'
  | 'photo_mushroom_pavilion';

export interface PhotoSpotInstance {
  id: string;
  routeId: string;
  kind: PhotoLandmarkKind;
  name: string;
  subLabel: string;
  segmentIndex: number;
  z: number;
  side: -1 | 1;
  coinReward: number;
  checkedIn: boolean;
}

export interface PhotoCheckInFx {
  spotId: string;
  name: string;
  subLabel: string;
  coinReward: number;
  isNewDiscovery: boolean;
  side: -1 | 1;
  timer: number;
  maxTimer: number;
}

export interface RoadsideProp {
  kind:
    | 'palm'
    | 'pine'
    | 'milepost'
    | 'arch_start'
    | 'arch_finish'
    | 'sprint_gate_start'
    | 'sprint_gate_finish'
    | 'wuling_summit'
    | 'fengguizui_pavilion'
    | 'wind_turbine'
    | 'curve_sign'
    | 'green_tunnel'
    | 'betel_palm'
    | 'banana_tree'
    | 'lighthouse'
    | 'supply_station'
    | 'landmark_sign'
    | 'geo_center_monument'
    | 'fengshan_temple'
    | 'cycling_cafe'
    | 'convenience_store'
    | 'temple_archway'
    | 'roadside_shops'
    | 'taiwan_temple'
    | 'mountain_cafe'
    | 'utility_pole'
    | 'convex_mirror'
    | 'tetrapod'
    | 'shuishe_pier'
    | 'lake_boat'
    | 'xiangshan_center'
    | 'xuanguang_temple'
    | 'itathao_pier'
    | 'nine_frogs'
    | 'wenwu_temple'
    | 'lakeside_lantern'
    | 'taiwan_hemlock'
    | 'yushan_bamboo'
    | 'alpine_rhododendron'
    | 'elevation_sign'
    | PhotoLandmarkKind;
  side: -1 | 1 | 0; // 0 for centered arch/tunnel
  offset: number;   // road width multiple e.g. 1.35
  scale?: number;   // deterministic size variation multiplier (e.g. 0.85..1.18)
  label?: string;
  subLabel?: string;
  photoSpotId?: string;
  highwayType?: HighwayType;
  highwayCode?: string;
}

export type BoardwalkZone =
  | 'none'
  | 'shuishe_pier'
  | 'boardwalk'
  | 'itathao_pier'
  | 'nine_frogs_deck';

export interface RoadSegment {
  index: number;
  z1: number;
  z2: number;
  y1: number;
  y2: number;
  curve: number;
  grade: number; // slope percentage approx
  props: RoadsideProp[];
  isCheckered?: boolean;
  isBridge?: boolean;
  isGreenTunnel?: boolean;
  boardwalkZone?: BoardwalkZone;
  boardwalkBlend?: number; // 0..1 smooth transition width for lakeside wooden boardwalk / pier
  asphaltMark?: 'slow' | 'bike';
  trackSegmentOrder?: number;
  trackSegmentEvent?: TrackSegmentEvent;
}

export interface WeatherState {
  isRaining: boolean;
  rainIntensity: number; // 0..1
  windForce: number;     // -1..1 crosswind push
  headwind: number;      // -1..1 normalized (negative = tailwind)
  windMs: number;        // signed m/s (negative = tailwind, e.g. -8 m/s)
  nightFactor: number;   // 0 = full day, 1 = full night (smooth transitions)
  timeOfDay: number;     // 0..1 (0.0-0.18 dawn, 0.18-0.58 noon, 0.58-0.80 golden sunset, 0.80-1.0 indigo night)
  headlightOn: boolean;  // high-lumen bike headlight active
  phaseLabel?: string;   // active route segment/event label
  stormBannerShown: boolean;
}

export interface FloatingCallout {
  text: string;
  color: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

export interface MinimapPoint {
  x: number;     // normalized 0..1 inside minimap box
  y: number;     // normalized 0..1 inside minimap box
  grade: number; // approximate slope grade %
}

export interface AnimeCutInState {
  text: string;
  subText: string;
  timer: number;
  maxTimer: number;
  color: string;
  secondaryColor?: string;
  vfxStyle?: UltimateVfxStyle;
  charId?: CharacterId;
  effectTag?: string;
  isUltimate?: boolean;
}

export interface SmashedDebris {
  x: number;    // normalized screen x (0..1)
  y: number;    // normalized screen y (0..1)
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  scale: number;
  life: number;
  maxLife: number;
}

export interface PodiumEntry {
  rank: 1 | 2 | 3;
  name: string;
  isPlayer: boolean;
  characterId?: CharacterId;
  npcTier?: NpcTier;
  accentColor: string;
  title?: string;
  outfitVariant?: number;
}

export interface RaceResult {
  routeId: string;
  routeName: string;
  rank: number;
  totalRacers: number;
  timeSec: number;
  coinsEarned: number;
  medalName: string;
  isNewMedal: boolean;
  topSpeedKmh: number;
  podiumEntries: PodiumEntry[];
  dnf?: boolean;
  bikeName?: string;
  wheelName?: string;
  characterId?: CharacterId;
  characterName?: string;
  sprintSummary?: SprintChallengeSummary;
  photoSpotsChecked?: number;
  photoSpotsTotal?: number;
  photoSpotNames?: string[];
}

export interface InputState {
  left: boolean;
  right: boolean;
  sprint: boolean;
  coast: boolean;
  ultimate: boolean;
}

import type {
  CadenceZone,
  DrivetrainState,
  PhysiologyState,
  ShiftRecommendation,
  TuningConfig,
} from './physics';

export interface GameHandle {
  state: {
    screen: GameScreen;
    modal: ModalKind;
    score: number;
    coins: number;
    speedKmh: number;
    stamina: number;
    staminaGreen: number;
    resistanceYellow: number;
    fatigueCeilingBlue: number;
    wPrimeKj: number;
    wPrimeMaxKj: number;
    ftpWatts: number;
    effectiveFtpWatts: number;
    hypoxiaFactor: number;
    totalMassKg: number;
    effectiveCda: number;
    sprintMultiplier: number;
    supplyEfficiency: number;
    skibaTauSec: number;
    bonking: boolean;
    draftingPct: number;
    draftPosition: number;
    draftReductionPct: number;
    draftSavedWatts: number;
    supertuckActive: boolean;
    coasting: boolean;
    waterCooldownSec: number;
    gelCooldownSec: number;
    npcCount: number;
    ultimateGauge: number;
    ultimateActive: boolean;
    ultimateName: string;
    ultimateDurationSec: number;
    distanceKm: number;
    totalKm: number;
    realDistanceKm: number;
    realTotalKm: number;
    compressionRatio: string;
    currentSegmentOrder: number;
    currentSegmentLabel: string;
    currentSegmentEvent: TrackSegmentEvent | null;
    rank: number;
    isRaining: boolean;
    nightFactor: number;
    headlightOn: boolean;
    windMs: number;
    cutOffRemainingSec: number | null;
    phaseLabel: string;
    player: { x: number; z: number; sprinting: boolean; coasting: boolean; supertuck: boolean };
    selectedChar: CharacterId;
    selectedRoute: string;
    frameLevel: number;
    wheelLevel: number;
    selectedBikeId: string;
    selectedWheelId: string;
    paintColorId: PaintColorId;
    paintFinishId: PaintFinishId;
    paintPatternId: PaintPatternId;
    bikeStickers: BikeStickersConfig;
    sprintSegmentActive: boolean;
    sprintSegmentTimeSec: number;
    sprintBestSec: number | null;
    podiumPopCount: number;
    powerWatts: number;
    cadenceRpm: number;
    cadenceZone: CadenceZone;
    gear: string;
    frontTeeth: number;
    rearTeeth: number;
    airDensityRho: number;
    altitudeM: number;
    ambientTempC: number;
    coldStress: number;
    shiftRecommendation: ShiftRecommendation;
    debugOpen: boolean;
    // Stage 3: 3A Game Feel telemetry
    cameraFovDeg: number;
    cameraLagX: number;
    cameraYaw: number;
    riderStance: 'supertuck' | 'standing' | 'draft' | 'seated';
    riderLeanDeg: number;
    standingBlend: number;
    draftStanceBlend: number;
    redZoneAudioActive: boolean;
    photoSpotsChecked: number;
    photoSpotsTotal: number;
    discoveredLandmarksCount: number;
  };
  tuning: TuningConfig;
  resetTuning(): void;
  toggleDebug(open?: boolean): void;
  shiftGear(action: 'rear_up' | 'rear_down' | 'front_up' | 'front_down' | 'smart_up' | 'smart_down'): void;
  useWater(): boolean;
  useGel(): boolean;
  setCoasting(coasting: boolean): void;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  startRace(routeId?: string): void;
  openModal(modal: ModalKind): void;
  startVictoryParade(rank?: number): void;
  waveParade(): void;
  goToPodium(): void;
  popChampagne(): void;
  fillUltimate(): void;
  triggerUltimate(): void;
  selectCharacter(id: CharacterId): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
