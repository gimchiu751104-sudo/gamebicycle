export interface TuningConfig {
  // Fixed timestep loop
  fixedDt: number;
  maxFrameDeltaSec: number;

  // World scale (160 world units/s = 1 km/h => 576 world units/s = 1 m/s)
  worldUnitsPerKmh: number;
  worldUnitsPerMeter: number;

  // Simplified Martin (1998) cycling physics parameters
  totalMassKg: number;
  cda: number;
  crr: number;
  drivetrainEfficiency: number;
  gravity: number;
  rhoSeaLevel: number;
  rhoWuling: number;
  wulingAltitudeM: number;
  baseCruiseWatts: number;
  sprintPowerWatts: number;
  gelBonusWatts: number;
  ultimateBonusWatts: number;
  headwindMaxMs: number;
  gradePhysicsScale: number;
  accelResponseScale: number;
  minSpeedMs: number;
  maxSpeedMs: number;
  offRoadDragN: number;

  // Compact 50/34T x 11-34T drivetrain & 700x28c wheel
  wheelCircumferenceM: number;
  chainrings: [number, number];
  cassette: number[];
  inputBufferMs: number;
  shiftCooldownMs: number;

  // Cadence (RPM) efficiency zones
  sweetSpotMinRpm: number;
  sweetSpotMaxRpm: number;
  lowCadenceRpm: number;
  lowCadenceFatiguePenalty: number; // +0.30 (+30%) extra drain
  sprintZoneRpm: number;

  // Handling, centrifugal force & stamina
  steerSpeed: number;
  centrifugalStrength: number;
  rainGripMultiplier: number;
  crosswindScale: number;
  staminaDrainRate: number;
  staminaRecoveryRate: number;

  // Stage 2: Physiology, Supply Cooldowns, Drafting & Supertuck
  playerBaseFtpWatts: number;
  playerBaseWPrimeJ: number;
  waterCooldownSec: number;
  gelCooldownSec: number;
  supertuckCdaMultiplier: number;
}

export const DEFAULT_TUNING_CONFIG: Readonly<TuningConfig> = {
  fixedDt: 1 / 60,
  maxFrameDeltaSec: 0.05,

  worldUnitsPerKmh: 160,
  worldUnitsPerMeter: 576,

  totalMassKg: 78,
  cda: 0.32,
  crr: 0.0045,
  drivetrainEfficiency: 0.97,
  gravity: 9.80665,
  rhoSeaLevel: 1.225,
  rhoWuling: 0.884,
  wulingAltitudeM: 3275,
  baseCruiseWatts: 245,
  sprintPowerWatts: 485,
  gelBonusWatts: 115,
  ultimateBonusWatts: 340,
  headwindMaxMs: 7.2,
  gradePhysicsScale: 0.48,
  accelResponseScale: 2.35,
  minSpeedMs: 3.0,
  maxSpeedMs: 25.0, // 90 km/h cap so steep descents + Supertuck feel authentic
  offRoadDragN: 42,

  wheelCircumferenceM: 2.136, // 700x28c
  chainrings: [34, 50],
  cassette: [34, 30, 27, 24, 21, 19, 17, 15, 13, 12, 11], // 11-34T (0 = lightest 34T, 10 = heaviest 11T)
  inputBufferMs: 120,
  shiftCooldownMs: 85,

  sweetSpotMinRpm: 85,
  sweetSpotMaxRpm: 95,
  lowCadenceRpm: 60,
  lowCadenceFatiguePenalty: 0.18,
  sprintZoneRpm: 110,

  steerSpeed: 1.95,
  centrifugalStrength: 0.26,
  rainGripMultiplier: 0.78,
  crosswindScale: 0.24,
  staminaDrainRate: 21,
  staminaRecoveryRate: 13.5,

  playerBaseFtpWatts: 270,
  playerBaseWPrimeJ: 20000, // 20.0 kJ
  waterCooldownSec: 12,
  gelCooldownSec: 18,
  supertuckCdaMultiplier: 0.76,
};

export const TUNING_CONFIG: TuningConfig = {
  ...DEFAULT_TUNING_CONFIG,
  chainrings: [...DEFAULT_TUNING_CONFIG.chainrings] as [number, number],
  cassette: [...DEFAULT_TUNING_CONFIG.cassette],
};

export function resetTuningConfig(): void {
  Object.assign(TUNING_CONFIG, {
    ...DEFAULT_TUNING_CONFIG,
    chainrings: [...DEFAULT_TUNING_CONFIG.chainrings] as [number, number],
    cassette: [...DEFAULT_TUNING_CONFIG.cassette],
  });
}

export type CadenceZone = 'low' | 'normal' | 'sweet' | 'sprint' | 'overspin' | 'coast';
export type ShiftRecommendation = 'none' | 'up' | 'down' | 'front_up' | 'front_down';
export type BufferedActionKind =
  | 'rear_up'
  | 'rear_down'
  | 'front_up'
  | 'front_down'
  | 'smart_up'
  | 'smart_down'
  | 'ultimate';

export interface BufferedAction {
  kind: BufferedActionKind;
  remainingMs: number;
}

export class InputBuffer {
  private queue: BufferedAction[] = [];

  public push(kind: BufferedActionKind, bufferMs = TUNING_CONFIG.inputBufferMs): void {
    if (this.queue.length >= 6) {
      this.queue.shift();
    }
    this.queue.push({ kind, remainingMs: Math.max(16, bufferMs) });
  }

  public tick(dtSec: number): void {
    const dtMs = dtSec * 1000;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      this.queue[i].remainingMs -= dtMs;
      if (this.queue[i].remainingMs <= 0) {
        this.queue.splice(i, 1);
      }
    }
  }

  public consumeFirst(predicate: (kind: BufferedActionKind) => boolean): BufferedActionKind | null {
    const idx = this.queue.findIndex((item) => predicate(item.kind));
    if (idx === -1) return null;
    const [found] = this.queue.splice(idx, 1);
    return found.kind;
  }

  public clear(): void {
    this.queue.length = 0;
  }

  public size(): number {
    return this.queue.length;
  }
}

export interface DrivetrainState {
  frontIndex: 0 | 1; // 0 = 34T, 1 = 50T
  rearIndex: number; // 0 = 34T (lightest) .. 10 = 11T (heaviest)
  shiftCooldownSec: number;
}

/**
 * Three-Layer Physiological Energy State (shared identically by Player & all 8 NPCs)
 * - Green: Stamina (有氧耐力, 0-100%) -> <65% accelerates Yellow & Red decay; 0% triggers Bonking (55% FTP cap)
 * - Yellow: Resistance (高強度抗阻, 0-100%) -> capped by Blue Fatigue Ceiling (藍色疲勞上限)
 * - Red: W' Anaerobic Battery (無氧電池, Joules -> displayed in kJ) -> Skiba exponential recovery when P < CP
 */
export interface PhysiologyState {
  ftpWatts: number;         // Critical Power (CP / FTP) in Watts
  staminaGreen: number;     // 0..100 (%)
  resistanceYellow: number; // 0..100 (%)
  fatigueCeiling: number;   // 0..100 (%, Blue Fatigue Ceiling)
  wPrimeJ: number;          // Current anaerobic battery in Joules
  wPrimeMaxJ: number;       // Max anaerobic battery in Joules
  bonking: boolean;         // True when staminaGreen hit 0% and hasn't refueled yet
  skibaTauSec: number;      // Current Skiba recovery time constant τ (seconds)
  lowStaminaPenalty: number;// 1.0 normally; >1.0 when staminaGreen < 65%
}

export function createPhysiologyState(ftpWatts: number, wPrimeMaxJ: number): PhysiologyState {
  return {
    ftpWatts,
    staminaGreen: 100,
    resistanceYellow: 100,
    fatigueCeiling: 100,
    wPrimeJ: wPrimeMaxJ,
    wPrimeMaxJ,
    bonking: false,
    skibaTauSec: 546 + 316,
    lowStaminaPenalty: 1.0,
  };
}

/**
 * Skiba (2012) exponential W' recovery time constant:
 * tau = 546 * exp(-0.01 * (CP - P)) + 316 seconds (for P < CP)
 */
export function computeSkibaTau(cpWatts: number, powerWatts: number): number {
  const dcp = Math.max(0, cpWatts - powerWatts);
  return 546 * Math.exp(-0.01 * dcp) + 316;
}

export interface StepPhysiologyInput {
  dt: number;
  powerWatts: number;
  fatigueMultiplier: number; // e.g. 1.30 when <60 RPM heavy pedaling
  staminaEfficiency: number; // 0.6..1.0 lower means less drain (garage upgrades + character)
  supertuckActive: boolean;
  ultimateActive: boolean;
  ultimateGreenRegenPerSec?: number;
  ultimateWPrimeRegenJPerSec?: number;
}

export function stepPhysiology(phys: PhysiologyState, input: StepPhysiologyInput): void {
  const { dt, powerWatts, fatigueMultiplier, staminaEfficiency, supertuckActive, ultimateActive } = input;
  const cp = Math.max(100, phys.ftpWatts);
  const intensity = powerWatts / cp;

  // 1) Green Bar: Stamina (0-100%)
  // Slowly decreases with riding time & mechanical work; Supertuck / Ultimate recovers
  if (ultimateActive) {
    const greenRegen = input.ultimateGreenRegenPerSec ?? 2.5;
    phys.staminaGreen = Math.min(100, phys.staminaGreen + greenRegen * dt);
    phys.bonking = false;
  } else if (supertuckActive) {
    // Supertuck recovers stamina & eases fatigue
    phys.staminaGreen = Math.min(100, phys.staminaGreen + 1.8 * dt);
  } else {
    const baseTimeDrain = 0.16; // % per sec riding time cost
    const workDrain = (powerWatts / cp) * 0.52; // % per sec proportional to mechanical work
    const totalGreenDrain = (baseTimeDrain + workDrain) * staminaEfficiency * Math.max(1, fatigueMultiplier * 0.9);
    phys.staminaGreen = Math.max(0, phys.staminaGreen - totalGreenDrain * dt);
  }

  // Trigger Bonking if Green Stamina reaches 0% without refueling
  if (phys.staminaGreen <= 0.01) {
    phys.staminaGreen = 0;
    phys.bonking = true;
  } else if (phys.bonking && phys.staminaGreen >= 6) {
    phys.bonking = false;
  }

  // Low-stamina (<55%) moderately accelerates decay of Yellow (Resistance) & Red (W') bars
  const lowStamPenalty =
    phys.staminaGreen < 55 ? 1 + ((55 - phys.staminaGreen) / 55) * 0.55 : 1.0;
  phys.lowStaminaPenalty = lowStamPenalty;

  // Blue Fatigue Ceiling (藍色疲勞上限): gradually drops with sustained high-intensity work & low green stamina
  if (!ultimateActive) {
    const ceilingFloor = 45;
    const workCeilingDrain = intensity > 0.82 ? (intensity - 0.82) * 0.35 : 0.03;
    const greenCeilingDrag = phys.staminaGreen < 55 ? ((55 - phys.staminaGreen) / 55) * 0.28 : 0;
    phys.fatigueCeiling = Math.max(
      ceilingFloor,
      phys.fatigueCeiling - (workCeilingDrain + greenCeilingDrag) * staminaEfficiency * dt,
    );
    if (supertuckActive) {
      phys.fatigueCeiling = Math.min(100, phys.fatigueCeiling + 0.8 * dt);
    }
  }

  // 2) Yellow Bar: Resistance (高強度抗阻, 0-100%, capped by Blue Fatigue Ceiling)
  if (ultimateActive) {
    phys.resistanceYellow = Math.min(phys.fatigueCeiling, phys.resistanceYellow + 18 * dt);
  } else if (intensity > 0.85) {
    // Sustained high intensity (> 85% FTP) consumes Yellow Resistance
    const excess = intensity - 0.85;
    const yellowDrain =
      (1.4 + excess * 11.5) * lowStamPenalty * fatigueMultiplier * staminaEfficiency;
    phys.resistanceYellow = Math.max(0, phys.resistanceYellow - yellowDrain * dt);
  } else {
    // Low/moderate intensity riding (<= 85% FTP, coasting, or Supertuck) recovers Yellow up to Blue Ceiling
    const recovRate = supertuckActive ? 15.0 : powerWatts <= 10 ? 12.0 : 8.5 * (1 - intensity * 0.7);
    phys.resistanceYellow = Math.min(phys.fatigueCeiling, phys.resistanceYellow + recovRate * dt);
  }
  phys.resistanceYellow = Math.min(phys.resistanceYellow, phys.fatigueCeiling);

  // 3) Red Bar: Skiba W' Anaerobic Battery (Joules)
  if (ultimateActive) {
    phys.skibaTauSec = computeSkibaTau(cp, 0);
    const wRegen = input.ultimateWPrimeRegenJPerSec ?? 1200;
    phys.wPrimeJ = Math.min(phys.wPrimeMaxJ, phys.wPrimeJ + wRegen * dt);
  } else if (powerWatts > cp) {
    // Above CP: deduct (P - CP) Joules per second (fairly scaled for repeated climb attacks)
    const drainJPerSec = (powerWatts - cp) * 0.82 * lowStamPenalty * fatigueMultiplier;
    phys.wPrimeJ = Math.max(0, phys.wPrimeJ - drainJPerSec * dt);
    phys.skibaTauSec = 546 + 316;
  } else {
    // Below CP: Skiba exponential recovery formula (slightly boosted for responsive arcade pacing)
    // tau = 546 * exp(-0.01 * (CP - P)) + 316 seconds
    const tau = computeSkibaTau(cp, powerWatts);
    phys.skibaTauSec = tau;
    const deficit = Math.max(0, phys.wPrimeMaxJ - phys.wPrimeJ);
    const recoverJPerSec = (deficit / Math.max(1, tau)) * 1.45;
    phys.wPrimeJ = Math.min(phys.wPrimeMaxJ, phys.wPrimeJ + recoverJPerSec * dt);
  }
}

export function applySupplyRefuel(
  phys: PhysiologyState,
  kind: 'water' | 'gel' | 'banana',
  multiplier = 1.0,
): { greenGain: number; yellowGain: number; wPrimeGainKj: number } {
  let greenGain = 0;
  let yellowGain = 0;
  let wPrimeGainJ = 0;

  if (kind === 'water') {
    greenGain = Math.round(24 * multiplier);
    yellowGain = Math.round(18 * multiplier);
    phys.fatigueCeiling = Math.min(100, phys.fatigueCeiling + 6 * multiplier);
  } else if (kind === 'banana') {
    greenGain = Math.round(22 * multiplier);
    yellowGain = Math.round(15 * multiplier);
    wPrimeGainJ = Math.round(1600 * multiplier);
    phys.fatigueCeiling = Math.min(100, phys.fatigueCeiling + 4 * multiplier);
  } else {
    // gel
    greenGain = Math.round(18 * multiplier);
    yellowGain = Math.round(14 * multiplier);
    wPrimeGainJ = Math.round(3000 * multiplier);
    phys.fatigueCeiling = Math.min(100, phys.fatigueCeiling + 3 * multiplier);
  }

  phys.staminaGreen = Math.min(100, phys.staminaGreen + greenGain);
  phys.resistanceYellow = Math.min(phys.fatigueCeiling, phys.resistanceYellow + yellowGain);
  phys.wPrimeJ = Math.min(phys.wPrimeMaxJ, phys.wPrimeJ + wPrimeGainJ);
  if (phys.staminaGreen >= 6) {
    phys.bonking = false;
  }

  return {
    greenGain,
    yellowGain,
    wPrimeGainKj: Number((wPrimeGainJ / 1000).toFixed(1)),
  };
}

/**
 * Blocken (2018) Peloton Drafting Drag Reduction Model
 * - Slipstream zone: 0.5m – 3.5m behind front rider, laterally aligned
 * - 2nd position: -27% drag
 * - 3rd position: -33% drag
 * - 4th position: -35.5% drag
 * - 5th–6th+ position: up to -38% drag
 * - Leader (with rider(s) drafting behind): -3% micro-push drag reduction
 */
export interface PelotonRiderSample {
  id: number; // 0 = player, >0 = NPC id
  z: number;
  offsetX: number;
}

export interface RiderDraftingResult {
  isDrafting: boolean;
  isLeaderWithDrafter: boolean;
  positionInLine: number; // 1 = leader, 2 = 2nd wheel, ...
  maxDragReduction: number; // 0.03, 0.27, 0.33, 0.355, 0.38
  effectiveDragReduction: number; // scaled by alignment quality
  draftingPct: number; // 0..100 for HUD meter
  frontRiderId: number | null;
  frontDistM: number;
}

export function blockenDragReductionForPosition(position: number, hasFollower: boolean): number {
  if (position <= 1) return hasFollower ? 0.03 : 0;
  if (position === 2) return 0.27;
  if (position === 3) return 0.33;
  if (position === 4) return 0.355;
  return 0.38; // 5th–6th+ position max -38%
}

export function computePelotonDrafting(
  riders: PelotonRiderSample[],
  worldUnitsPerMeter = TUNING_CONFIG.worldUnitsPerMeter,
): Map<number, RiderDraftingResult> {
  const results = new Map<number, RiderDraftingResult>();
  const sorted = [...riders].sort((a, b) => b.z - a.z); // front-most first

  // Map each rider to their immediate front slipstream partner (0.5m - 3.5m ahead, laterally aligned)
  const frontLink = new Map<number, { frontId: number; distM: number; quality: number }>();
  const hasFollowerSet = new Set<number>();

  for (let i = 0; i < sorted.length; i++) {
    const rider = sorted[i];
    let bestFront: { frontId: number; distM: number; quality: number } | null = null;

    for (let j = i - 1; j >= 0; j--) {
      const ahead = sorted[j];
      const distM = (ahead.z - rider.z) / worldUnitsPerMeter;
      if (distM > 3.5) break; // sorted by z descending, further ones are even farther
      if (distM < 0.5) continue;

      const latDiff = Math.abs(ahead.offsetX - rider.offsetX);
      if (latDiff > 0.36) continue;

      // Alignment quality: 1.0 when well-centered & 0.8m-2.4m behind; smoothly tapers at edges
      const latQuality = Math.max(0, Math.min(1, 1 - Math.max(0, latDiff - 0.1) / 0.26));
      const distQuality =
        distM <= 2.3
          ? Math.max(0.7, Math.min(1, (distM - 0.35) / 0.6))
          : Math.max(0.45, 1 - ((distM - 2.3) / 1.2) * 0.55);
      const quality = Math.max(0.15, Math.min(1, latQuality * distQuality));

      if (!bestFront || quality > bestFront.quality) {
        bestFront = { frontId: ahead.id, distM, quality };
      }
    }

    if (bestFront) {
      frontLink.set(rider.id, bestFront);
      hasFollowerSet.add(bestFront.frontId);
    }
  }

  // Compute paceline depth (position in line) for each rider
  const posMemo = new Map<number, number>();
  const getPos = (id: number, depth = 0): number => {
    if (depth > 12) return 6;
    const cached = posMemo.get(id);
    if (cached !== undefined) return cached;
    const link = frontLink.get(id);
    const pos = link ? getPos(link.frontId, depth + 1) + 1 : 1;
    posMemo.set(id, pos);
    return pos;
  };

  for (const r of sorted) {
    const link = frontLink.get(r.id);
    const pos = getPos(r.id);
    const hasFollower = hasFollowerSet.has(r.id);
    const maxRed = blockenDragReductionForPosition(pos, hasFollower);

    if (link && pos >= 2) {
      const effRed = maxRed * link.quality;
      const pct = Math.round(Math.min(100, (effRed / 0.38) * 100));
      results.set(r.id, {
        isDrafting: true,
        isLeaderWithDrafter: false,
        positionInLine: pos,
        maxDragReduction: maxRed,
        effectiveDragReduction: effRed,
        draftingPct: Math.max(10, pct),
        frontRiderId: link.frontId,
        frontDistM: link.distM,
      });
    } else if (hasFollower) {
      // Leader with drafter behind receives Blocken (2018) -3% micro-push
      results.set(r.id, {
        isDrafting: false,
        isLeaderWithDrafter: true,
        positionInLine: 1,
        maxDragReduction: 0.03,
        effectiveDragReduction: 0.03,
        draftingPct: 8, // 3% / 38% ~= 8%
        frontRiderId: null,
        frontDistM: 0,
      });
    } else {
      results.set(r.id, {
        isDrafting: false,
        isLeaderWithDrafter: false,
        positionInLine: 1,
        maxDragReduction: 0,
        effectiveDragReduction: 0,
        draftingPct: 0,
        frontRiderId: null,
        frontDistM: 0,
      });
    }
  }

  return results;
}

export interface PhysicsTelemetry {
  speedMs: number;
  speedKmh: number;
  powerWatts: number;
  cadenceRpm: number;
  cadenceZone: CadenceZone;
  cadenceZoneLabel: string;
  cadenceEfficiency: number;
  fatigueMultiplier: number;
  airDensityRho: number;
  altitudeM: number;
  realGradePct: number;
  aeroPowerW: number;
  rollingPowerW: number;
  gravityPowerW: number;
  draftSavedWatts: number;
  supertuckActive: boolean;
  frontTeeth: number;
  rearTeeth: number;
  gearRatio: number;
  gearLabel: string;
  shiftRecommendation: ShiftRecommendation;
  shiftHintText: string;
}

/**
 * Exponential barometric air density curve calibrated exactly to:
 * - Sea level (0 m): 1.225 kg/m³
 * - Wuling summit (3275 m): 0.884 kg/m³
 */
export function computeAirDensity(altitudeM: number, cfg: TuningConfig = TUNING_CONFIG): number {
  const clampedAlt = Math.max(0, altitudeM);
  const ratio = Math.max(0.1, cfg.rhoWuling / Math.max(0.1, cfg.rhoSeaLevel));
  const scaleHeightM = -cfg.wulingAltitudeM / Math.log(ratio);
  return cfg.rhoSeaLevel * Math.exp(-clampedAlt / scaleHeightM);
}

/**
 * High-altitude hypoxia FTP attenuation for 西進武嶺:
 * - <= 2300 m: 100% effective FTP (1.0)
 * - 2300 m -> 3275 m: smoothly drops down to 82.9% effective FTP (0.829)
 */
export function computeHypoxiaFtpFactor(altitudeM: number): number {
  if (altitudeM <= 2300) return 1.0;
  const t = Math.max(0, Math.min(1, (altitudeM - 2300) / (3275 - 2300)));
  return 1.0 - t * (1.0 - 0.829);
}

/**
 * Ambient alpine temperature curve (~0.6°C drop per 100m elevation):
 * - Base (~450m Puli): ~20.0°C
 * - 2000m (翠峰): ~10.7°C
 * - 2756m (鳶峰): ~6.2°C
 * - 3070m (昆陽): ~4.3°C
 * - 3275m (武嶺): ~3.0°C (drops ~1.2°C further during rainstorm, clamped >= 2.0°C)
 */
export function computeAmbientTempC(altitudeM: number, isRaining = false): number {
  const baseTemp = 22.7 - Math.max(0, altitudeM) * 0.006;
  const rainDrop = isRaining ? 1.2 : 0;
  return Number(Math.max(2.0, baseTemp - rainDrop).toFixed(1));
}

export function getGearMetrics(
  frontIndex: 0 | 1,
  rearIndex: number,
  cfg: TuningConfig = TUNING_CONFIG,
): { frontTeeth: number; rearTeeth: number; ratio: number; developmentM: number } {
  const fIdx: 0 | 1 = frontIndex === 1 ? 1 : 0;
  const rIdx = Math.max(0, Math.min(cfg.cassette.length - 1, rearIndex));
  const frontTeeth = cfg.chainrings[fIdx];
  const rearTeeth = cfg.cassette[rIdx];
  const ratio = frontTeeth / rearTeeth;
  const developmentM = ratio * cfg.wheelCircumferenceM;
  return { frontTeeth, rearTeeth, ratio, developmentM };
}

export function computeCadenceEfficiency(
  rpm: number,
  sprinting: boolean,
  coasting = false,
  cfg: TuningConfig = TUNING_CONFIG,
): {
  efficiency: number;
  zone: CadenceZone;
  zoneLabel: string;
  fatigueMultiplier: number;
} {
  if (coasting) {
    return {
      efficiency: 1.0,
      zone: 'coast',
      zoneLabel: '滑行回體',
      fatigueMultiplier: 0.5,
    };
  }

  if (rpm >= cfg.sweetSpotMinRpm && rpm <= cfg.sweetSpotMaxRpm) {
    return {
      efficiency: 1.0,
      zone: 'sweet',
      zoneLabel: '甜蜜點 100%',
      fatigueMultiplier: 1.0,
    };
  }

  if (rpm < cfg.lowCadenceRpm) {
    const deficit = Math.min(1, (cfg.lowCadenceRpm - rpm) / 35);
    const efficiency = Math.max(0.78, 0.92 - deficit * 0.14);
    return {
      efficiency,
      zone: 'low',
      zoneLabel: sprinting ? '重踩疲勞 +18%' : '低迴轉偏重',
      fatigueMultiplier: sprinting ? 1 + cfg.lowCadenceFatiguePenalty : 1.05,
    };
  }

  if (rpm < cfg.sweetSpotMinRpm) {
    const t = (rpm - cfg.lowCadenceRpm) / Math.max(1, cfg.sweetSpotMinRpm - cfg.lowCadenceRpm);
    return {
      efficiency: 0.92 + t * 0.08,
      zone: 'normal',
      zoneLabel: '穩定巡航',
      fatigueMultiplier: 1.0,
    };
  }

  if (rpm < cfg.sprintZoneRpm) {
    const t = (rpm - cfg.sweetSpotMaxRpm) / Math.max(1, cfg.sprintZoneRpm - cfg.sweetSpotMaxRpm);
    return {
      efficiency: sprinting ? 1.0 + t * 0.03 : 1.0 - t * 0.04,
      zone: 'normal',
      zoneLabel: '高轉輸出',
      fatigueMultiplier: 1.0,
    };
  }

  if (rpm <= 132) {
    return {
      efficiency: sprinting ? 1.05 : 0.94,
      zone: 'sprint',
      zoneLabel: '衝刺區',
      fatigueMultiplier: sprinting ? 1.05 : 1.0,
    };
  }

  const over = Math.min(1, (rpm - 132) / 35);
  return {
    efficiency: Math.max(0.76, 0.94 - over * 0.18),
    zone: 'overspin',
    zoneLabel: '空轉過高',
    fatigueMultiplier: 1.0,
  };
}

export function computeShiftRecommendation(
  rpm: number,
  frontIndex: 0 | 1,
  rearIndex: number,
  realGradePct: number,
  sprinting: boolean,
  coasting = false,
  cfg: TuningConfig = TUNING_CONFIG,
): { recommendation: ShiftRecommendation; hintText: string } {
  if (coasting) {
    return { recommendation: 'none', hintText: '' };
  }
  const maxRear = cfg.cassette.length - 1;
  const canRearLighter = rearIndex > 0;
  const canRearHeavier = rearIndex < maxRear;

  if (rpm < 76) {
    if (frontIndex === 1 && (realGradePct > 3.5 || rearIndex <= 2)) {
      return { recommendation: 'front_down', hintText: '建議切小盤 (F / -)' };
    }
    if (canRearLighter) {
      return { recommendation: 'down', hintText: '建議降檔 (Q / -)' };
    }
    if (frontIndex === 1) {
      return { recommendation: 'front_down', hintText: '建議切小盤 (F / -)' };
    }
  }

  const highThreshold = sprinting ? 116 : 102;
  if (rpm > highThreshold) {
    if (frontIndex === 0 && rearIndex >= maxRear - 2 && realGradePct < 2.5) {
      return { recommendation: 'front_up', hintText: '建議切大盤 (R / +)' };
    }
    if (canRearHeavier) {
      return { recommendation: 'up', hintText: '建議升檔 (E / +)' };
    }
    if (frontIndex === 0) {
      return { recommendation: 'front_up', hintText: '建議切大盤 (R / +)' };
    }
  }

  return { recommendation: 'none', hintText: '' };
}

export interface StepPhysicsInput {
  dt: number;
  speedMs: number;
  altitudeM: number;
  rawSegmentGradePct: number;
  headwindNorm: number; // -1..1 (negative = tailwind)
  headwindMsOverride?: number; // exact wind speed in m/s (negative = tailwind, e.g. -8 m/s)
  sprinting: boolean;
  coasting?: boolean;
  boostActive: boolean;
  ultimateActive: boolean;
  offRoad: boolean;
  speedFactor: number;
  burstFactor: number;
  climbFactor: number;
  aeroFactor: number;
  drivetrain: DrivetrainState;
  // Stage 2 additions (shared by player & NPCs)
  massKg?: number;
  cdaOverride?: number;
  crrOverride?: number;
  overridePowerWatts?: number; // Explicit power (W) from NPC AI or Bonking/Physiology cap
  draftDragReduction?: number; // 0..0.38 (Blocken 2018)
  supertuckActive?: boolean;
  // Bespoke per-rider Ultimate physics modifiers
  ultimateCdaMultiplier?: number;
  ultimateUphillGravityScale?: number;
  ultimateSpeedCapBonusMs?: number;
  ultimateMinCadenceRpm?: number;
}

export function stepCyclingPhysics(
  input: StepPhysicsInput,
  cfg: TuningConfig = TUNING_CONFIG,
): PhysicsTelemetry {
  const { dt, altitudeM, drivetrain, sprinting, boostActive, ultimateActive } = input;
  const coasting = Boolean(input.coasting) && !ultimateActive;
  const supertuckActive = Boolean(input.supertuckActive) && !ultimateActive;
  const gear = getGearMetrics(drivetrain.frontIndex, drivetrain.rearIndex, cfg);

  const v = Math.max(cfg.minSpeedMs * 0.5, input.speedMs);
  const computedRpm = coasting ? 0 : (v * 60) / Math.max(0.5, gear.developmentM);
  const rawCadenceRpm =
    ultimateActive && typeof input.ultimateMinCadenceRpm === 'number'
      ? Math.max(computedRpm, input.ultimateMinCadenceRpm)
      : computedRpm;
  const cad = computeCadenceEfficiency(rawCadenceRpm, sprinting || ultimateActive, coasting, cfg);

  // Altitude-adjusted air density (1.225 kg/m³ at 0m -> 0.884 kg/m³ at 3275m)
  const rho = computeAirDensity(altitudeM, cfg);

  // Realistic road grade scaled from pseudo-3D visual slope
  const realGradePct = Math.max(-10, Math.min(14, input.rawSegmentGradePct * cfg.gradePhysicsScale));
  const gradeDec = realGradePct / 100;
  const theta = Math.atan(gradeDec);

  // Rider power output (W)
  let riderPowerW: number;
  if (coasting) {
    riderPowerW = 0;
  } else if (typeof input.overridePowerWatts === 'number') {
    riderPowerW = Math.max(0, input.overridePowerWatts);
  } else {
    const cruiseW = cfg.baseCruiseWatts * input.speedFactor;
    const sprintW = cfg.sprintPowerWatts * input.burstFactor;
    riderPowerW = sprinting ? sprintW : cruiseW;
    if (boostActive) riderPowerW += cfg.gelBonusWatts;
    if (ultimateActive) riderPowerW += cfg.ultimateBonusWatts;
  }

  const effectiveEff = ultimateActive
    ? Math.max(typeof input.ultimateMinCadenceRpm === 'number' ? 1.08 : 1.0, cad.efficiency)
    : cad.efficiency;
  const wheelPowerW = riderPowerW * cfg.drivetrainEfficiency * effectiveEff;

  const massKg = input.massKg ?? cfg.totalMassKg;
  const baseCda = input.cdaOverride ?? cfg.cda;
  const crr = input.crrOverride ?? cfg.crr;

  // Simplified Martin (1998) resistive forces:
  // 1) Aerodynamic drag proportional to relative wind speed squared (power ~ v_air^3)
  //    Incorporates Blocken (2018) drafting drag reduction, Supertuck CdA reduction & signed tailwinds (-8 m/s)
  const rawHeadwindMs =
    typeof input.headwindMsOverride === 'number'
      ? input.headwindMsOverride
      : input.headwindNorm * cfg.headwindMaxMs;
  const headwindMs = ultimateActive ? Math.min(0, rawHeadwindMs) : rawHeadwindMs;
  const vAir = v + headwindMs;
  const draftRed = Math.max(0, Math.min(0.38, input.draftDragReduction ?? 0));
  const supertuckMod = supertuckActive ? cfg.supertuckCdaMultiplier : 1.0;
  const ultCdaMod = ultimateActive ? (input.ultimateCdaMultiplier ?? 0.85) : 1.0;
  const cdaNoDraft = (baseCda / Math.max(0.55, input.aeroFactor)) * supertuckMod * ultCdaMod;
  const cdaEff = cdaNoDraft * (1 - draftRed);

  const fAeroNoDraft = 0.5 * rho * cdaNoDraft * vAir * Math.abs(vAir);
  const fAero = 0.5 * rho * cdaEff * vAir * Math.abs(vAir);

  // 2) Rolling resistance
  const fRoll = crr * massKg * cfg.gravity * Math.cos(theta);

  // 3) Grade gravity resistance (downhill gravity full 1.0 so steep descents reach >=58 km/h for Supertuck;
  //    uphill softly scaled to 0.78 for brisk, rewarding arcade climbing across all tracks)
  const uphillMod =
    gradeDec > 0
      ? ultimateActive
        ? (input.ultimateUphillGravityScale ?? 0)
        : 0.78 / Math.max(0.6, input.climbFactor)
      : 1.0;
  const fGrav = massKg * cfg.gravity * Math.sin(theta) * uphillMod;

  // 4) Off-road shoulder penalty
  const fOffRoad = !ultimateActive && input.offRoad ? cfg.offRoadDragN : 0;

  // Propulsive force at the rear wheel
  const fProp = wheelPowerW / Math.max(2.0, v);
  const fNet = fProp - fAero - fRoll - fGrav - fOffRoad;

  const accel = (fNet / Math.max(35, massKg)) * cfg.accelResponseScale;
  const maxSpeedMs = cfg.maxSpeedMs + (ultimateActive ? (input.ultimateSpeedCapBonusMs ?? 0) : 0);
  const nextSpeedMs = Math.max(cfg.minSpeedMs, Math.min(maxSpeedMs, v + accel * dt));
  const computedNextRpm = coasting ? 0 : (nextSpeedMs * 60) / Math.max(0.5, gear.developmentM);
  const nextRpm =
    ultimateActive && typeof input.ultimateMinCadenceRpm === 'number'
      ? Math.max(computedNextRpm, input.ultimateMinCadenceRpm)
      : computedNextRpm;
  const nextCad = computeCadenceEfficiency(nextRpm, sprinting || ultimateActive, coasting, cfg);
  const shiftRec = computeShiftRecommendation(
    nextRpm,
    drivetrain.frontIndex,
    drivetrain.rearIndex,
    realGradePct,
    sprinting || ultimateActive,
    coasting,
    cfg,
  );

  // Power breakdown (W) for live telemetry / Debug tuning panel
  const aeroPowerW = 0.5 * rho * cdaEff * Math.pow(Math.max(0, vAir), 3);
  const draftSavedWatts = Math.max(0, (fAeroNoDraft - fAero) * nextSpeedMs);
  const rollingPowerW = fRoll * nextSpeedMs;
  const gravityPowerW = fGrav * nextSpeedMs;

  return {
    speedMs: nextSpeedMs,
    speedKmh: nextSpeedMs * 3.6,
    powerWatts: Math.round(riderPowerW * effectiveEff),
    cadenceRpm: Math.round(nextRpm),
    cadenceZone: nextCad.zone,
    cadenceZoneLabel: nextCad.zoneLabel,
    cadenceEfficiency: nextCad.efficiency,
    fatigueMultiplier: nextCad.fatigueMultiplier,
    airDensityRho: rho,
    altitudeM: Math.round(altitudeM),
    realGradePct,
    aeroPowerW: Math.round(aeroPowerW),
    rollingPowerW: Math.round(rollingPowerW),
    gravityPowerW: Math.round(gravityPowerW),
    draftSavedWatts: Math.round(draftSavedWatts),
    supertuckActive,
    frontTeeth: gear.frontTeeth,
    rearTeeth: gear.rearTeeth,
    gearRatio: gear.ratio,
    gearLabel: `${gear.frontTeeth}x${gear.rearTeeth}T`,
    shiftRecommendation: shiftRec.recommendation,
    shiftHintText: shiftRec.hintText,
  };
}
