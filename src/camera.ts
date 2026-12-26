export type RiderStance = 'supertuck' | 'standing' | 'draft' | 'seated';

export interface SpringState {
  value: number;
  velocity: number;
}

/**
 * Exact analytical critically damped spring (damping ratio zeta = 1.0).
 * Unconditionally stable for any positive dt, with zero overshoot and smooth velocity continuity.
 */
export function stepCriticallyDampedSpring(
  state: SpringState,
  target: number,
  omega: number,
  dt: number,
): void {
  if (dt <= 0) return;
  const w = Math.max(0.01, omega);
  const d = state.value - target;
  const v = state.velocity;
  const exp = Math.exp(-w * dt);
  const c = v + w * d;
  state.value = target + (d + c * dt) * exp;
  state.velocity = (v - w * c * dt) * exp;
}

import type { CharacterId } from './types';

export interface CameraRigInput {
  dt: number;
  playerX: number;
  steerAngularVel: number; // rad/s equivalent from lateral carving + input
  roadCurve: number;
  roadGrade: number;
  speedKmh: number;
  standingBlend: number;   // 0..1 when power > 105% FTP
  sprinting: boolean;
  boostActive: boolean;
  ultimateActive: boolean;
  ultimateCharId?: CharacterId;
  ultimateElapsedSec?: number;
  hitFlashTimer: number;
  shakeTimer: number;
  cadencePhase: number;
  wPrimeFrac: number;      // 0..1
  isPlaying: boolean;
  isParade: boolean;
}

export interface CameraSnapshot {
  camX: number;
  camYaw: number;
  camPitch: number;
  camRoll: number;
  fovDeg: number;
  shakeX: number;
  shakeY: number;
  speedFxIntensity: number;
  vignetteIntensity: number;
  redZoneIntensity: number;
}

export class DynamicCameraRig {
  private xSpring: SpringState = { value: 0, velocity: 0 };
  private yawSpring: SpringState = { value: 0, velocity: 0 };
  private pitchSpring: SpringState = { value: 0, velocity: 0 };
  private rollSpring: SpringState = { value: 0, velocity: 0 };
  private fovSpring: SpringState = { value: 64, velocity: 0 };

  private shakeTime = 0;
  private shakeX = 0;
  private shakeY = 0;
  private speedFxIntensity = 0;
  private vignetteIntensity = 0;
  private redZoneIntensity = 0;

  public reset(playerX = 0, initialFovDeg = 64): void {
    this.xSpring = { value: playerX, velocity: 0 };
    this.yawSpring = { value: 0, velocity: 0 };
    this.pitchSpring = { value: 0, velocity: 0 };
    this.rollSpring = { value: 0, velocity: 0 };
    this.fovSpring = { value: Math.max(58, Math.min(76, initialFovDeg)), velocity: 0 };
    this.shakeTime = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.speedFxIntensity = 0;
    this.vignetteIntensity = 0;
    this.redZoneIntensity = 0;
  }

  public step(input: CameraRigInput): void {
    const {
      dt,
      playerX,
      steerAngularVel,
      roadCurve,
      roadGrade,
      speedKmh,
      standingBlend,
      sprinting,
      boostActive,
      ultimateActive,
      ultimateCharId,
      ultimateElapsedSec = 0,
      hitFlashTimer,
      shakeTimer,
      cadencePhase,
      wPrimeFrac,
      isPlaying,
      isParade,
    } = input;

    // 1. Critically damped lateral camera tracking (zeta = 1.0) - does NOT rigidly lock to rear wheel
    stepCriticallyDampedSpring(this.xSpring, playerX, isParade ? 4.5 : 7.2, dt);

    // 2. Critically damped cornering yaw lag (zeta = 1.0)
    // Swings smoothly behind road curvature and steering angular velocity
    const targetYaw =
      isPlaying && !isParade
        ? Math.max(-1.0, Math.min(1.0, roadCurve * 0.14 + steerAngularVel * 0.16))
        : 0;
    stepCriticallyDampedSpring(this.yawSpring, targetYaw, 4.2, dt);

    // 3. Critically damped pitch for climbs & descents (zeta = 1.0)
    // Kun's mountain wings ultimate lifts camera pitch slightly for a weightless soaring feel
    const ultPitchLift = ultimateActive && ultimateCharId === 'kun' ? -0.022 : 0;
    const targetPitch = isParade
      ? 0
      : Math.max(-0.075, Math.min(0.14, roadGrade * 0.0095 + ultPitchLift));
    stepCriticallyDampedSpring(this.pitchSpring, targetPitch, 5.2, dt);

    // 4. Critically damped subtle banking roll (zeta = 1.0)
    const targetRoll =
      isPlaying && !isParade
        ? Math.max(-0.032, Math.min(0.032, steerAngularVel * 0.011 + roadCurve * 0.0024))
        : 0;
    stepCriticallyDampedSpring(this.rollSpring, targetRoll, 6.2, dt);

    // 5. Critically damped dynamic FOV (climbing low speed 58° -> high-speed sprint 76° -> sonic ultimate 78°)
    const speedT = Math.max(0, Math.min(1, (speedKmh - 14) / 48));
    let targetFov = 58 + speedT * 18;
    const ultPunch = ultimateActive && ultimateElapsedSec < 0.35 ? (1 - ultimateElapsedSec / 0.35) * 4.5 : 0;
    if (isPlaying && !isParade) {
      targetFov += standingBlend * 2.4;
      if (boostActive) targetFov += 1.4;
      if (ultimateActive) {
        const charFovBonus =
          ultimateCharId === 'qiu'
            ? 5.5
            : ultimateCharId === 'jiji'
              ? 4.2
              : ultimateCharId === 'zhan'
                ? 3.8
                : ultimateCharId === 'kun'
                  ? 3.2
                  : 2.6;
        targetFov += charFovBonus + ultPunch;
      }
    } else {
      targetFov = 64;
    }
    const maxFov = ultimateActive ? 79 : 76;
    targetFov = Math.max(58, Math.min(maxFov, targetFov));
    stepCriticallyDampedSpring(this.fovSpring, targetFov, ultimateActive ? 6.8 : 4.6, dt);

    // 6. Smooth speed-lines & edge-vignette intensity (high speed & out-of-saddle sprinting)
    const highSpeedFactor = Math.max(0, Math.min(1, (speedKmh - 40) / 28));
    const targetSpeedFx =
      isPlaying && !isParade
        ? Math.min(
            1,
            Math.max(
              highSpeedFactor * 0.85,
              standingBlend * 0.72,
              sprinting ? 0.65 : 0,
              boostActive ? 0.78 : 0,
              ultimateActive ? 1.0 : 0,
            ),
          )
        : 0;
    this.speedFxIntensity += (targetSpeedFx - this.speedFxIntensity) * Math.min(1, dt * 6.5);

    const targetVignette =
      isPlaying && !isParade
        ? Math.min(
            1,
            highSpeedFactor * 0.58 + standingBlend * 0.36 + (ultimateActive ? 0.3 : 0),
          )
        : 0;
    this.vignetteIntensity += (targetVignette - this.vignetteIntensity) * Math.min(1, dt * 5.5);

    const targetRedZone =
      isPlaying && !isParade && wPrimeFrac < 0.25
        ? Math.max(0, Math.min(1, (0.25 - wPrimeFrac) / 0.25))
        : 0;
    this.redZoneIntensity += (targetRedZone - this.redZoneIntensity) * Math.min(1, dt * 5.0);

    // 7. Mild procedural camera shake (high speed road vibration + out-of-saddle torque + ultimate impulse)
    this.shakeTime += dt;
    let magX = 0;
    let magY = 0;
    if (isPlaying && !isParade) {
      // Subtle road-buzz vibration at high speed (>44 km/h)
      const roadVib = Math.max(0, (speedKmh - 44) / 36) * 1.45;
      // Subtle out-of-saddle rocking torque micro-shake synced slightly to cadence
      const standVib = standingBlend * 1.35;
      const continuousMag = roadVib + standVib;
      if (continuousMag > 0.05) {
        magX +=
          Math.sin(this.shakeTime * 37.0) * continuousMag * 0.7 +
          Math.sin(cadencePhase * 0.5) * standingBlend * 1.1;
        magY +=
          Math.cos(this.shakeTime * 43.0) * continuousMag * 0.55 +
          Math.abs(Math.sin(cadencePhase)) * standingBlend * 0.8;
      }

      // Character-specific ultimate camera rhythm
      if (ultimateActive) {
        if (ultimateCharId === 'jiji') {
          // Thunder stomp cadence shockwave
          const stomp = Math.pow(Math.abs(Math.sin(cadencePhase)), 3) * 3.6;
          magX += Math.sin(this.shakeTime * 68.0) * 1.8;
          magY += stomp + Math.cos(this.shakeTime * 59.0) * 1.4;
        } else if (ultimateCharId === 'qiu' && ultimateElapsedSec < 0.45) {
          // Sonic boom launch punch
          const boom = (1 - ultimateElapsedSec / 0.45) * 6.5;
          magX += Math.sin(this.shakeTime * 95.0) * boom;
          magY += Math.cos(this.shakeTime * 87.0) * boom * 0.75;
        } else if (ultimateCharId === 'zhan') {
          magX += Math.sin(this.shakeTime * 52.0) * 1.3;
          magY += Math.cos(this.shakeTime * 47.0) * 1.1;
        }
      }

      if (shakeTimer > 0) {
        const impulseMag = hitFlashTimer > 0 ? 6.5 : ultimateActive ? 3.4 : 1.6;
        magX += Math.sin(this.shakeTime * 71.0) * impulseMag;
        magY += Math.cos(this.shakeTime * 63.0) * impulseMag;
      }
    }
    this.shakeX = magX;
    this.shakeY = magY;
  }

  public snapshot(): CameraSnapshot {
    return {
      camX: this.xSpring.value,
      camYaw: this.yawSpring.value,
      camPitch: this.pitchSpring.value,
      camRoll: this.rollSpring.value,
      fovDeg: this.fovSpring.value,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      speedFxIntensity: this.speedFxIntensity,
      vignetteIntensity: this.vignetteIntensity,
      redZoneIntensity: this.redZoneIntensity,
    };
  }
}

export interface RiderVisualInput {
  dt: number;
  steerAngularVel: number; // lateral velocity + steering rate
  powerWatts: number;
  ftpWatts: number;
  isDrafting: boolean;
  coasting: boolean;
  supertuckActive: boolean;
  ultimateActive: boolean;
  isParade: boolean;
}

export interface RiderVisualSnapshot {
  leanRad: number;
  standingBlend: number;
  draftStanceBlend: number;
  supertuckBlend: number;
  stance: RiderStance;
}

/**
 * Decoupled visual rider kinematics (independent of physics collision box).
 * - Smoothly banks/leans with steering angular velocity via critically damped spring.
 * - Automatically switches to standing out-of-saddle rocking animation when power > 105% FTP.
 * - Automatically raises slightly into an energy-saving draft posture inside the drafting zone.
 */
export class RiderVisualRig {
  private leanSpring: SpringState = { value: 0, velocity: 0 };
  private standingBlend = 0;
  private draftStanceBlend = 0;
  private supertuckBlend = 0;
  private stance: RiderStance = 'seated';

  public reset(): void {
    this.leanSpring = { value: 0, velocity: 0 };
    this.standingBlend = 0;
    this.draftStanceBlend = 0;
    this.supertuckBlend = 0;
    this.stance = 'seated';
  }

  public step(input: RiderVisualInput): void {
    const {
      dt,
      steerAngularVel,
      powerWatts,
      ftpWatts,
      isDrafting,
      coasting,
      supertuckActive,
      ultimateActive,
      isParade,
    } = input;

    // 1. Smoothly lean/bank visual rider model based on steering angular velocity
    const targetLeanRad = isParade
      ? 0
      : Math.max(-0.34, Math.min(0.34, steerAngularVel * 0.145));
    stepCriticallyDampedSpring(this.leanSpring, targetLeanRad, 11.5, dt);

    // 2. Posture state machine & smooth blending
    const powerRatio = powerWatts / Math.max(1, ftpWatts);
    const wantsStanding =
      !isParade && !coasting && !supertuckActive && (powerRatio > 1.05 || ultimateActive);
    const wantsDraftStance =
      !isParade && !supertuckActive && !wantsStanding && isDrafting;
    const wantsSupertuck = !isParade && supertuckActive;

    const blendRate = Math.min(1, dt * 6.5);
    this.standingBlend += ((wantsStanding ? 1 : 0) - this.standingBlend) * blendRate;
    this.draftStanceBlend += ((wantsDraftStance ? 1 : 0) - this.draftStanceBlend) * blendRate;
    this.supertuckBlend += ((wantsSupertuck ? 1 : 0) - this.supertuckBlend) * blendRate;

    if (wantsSupertuck) {
      this.stance = 'supertuck';
    } else if (wantsStanding) {
      this.stance = 'standing';
    } else if (wantsDraftStance) {
      this.stance = 'draft';
    } else {
      this.stance = 'seated';
    }
  }

  public snapshot(): RiderVisualSnapshot {
    return {
      leanRad: this.leanSpring.value,
      standingBlend: this.standingBlend,
      draftStanceBlend: this.draftStanceBlend,
      supertuckBlend: this.supertuckBlend,
      stance: this.stance,
    };
  }
}

export function lerpCameraSnapshot(
  prev: CameraSnapshot,
  curr: CameraSnapshot,
  alpha: number,
): CameraSnapshot {
  const a = Math.max(0, Math.min(1, alpha));
  const lerp = (p: number, c: number) => p + (c - p) * a;
  return {
    camX: lerp(prev.camX, curr.camX),
    camYaw: lerp(prev.camYaw, curr.camYaw),
    camPitch: lerp(prev.camPitch, curr.camPitch),
    camRoll: lerp(prev.camRoll, curr.camRoll),
    fovDeg: lerp(prev.fovDeg, curr.fovDeg),
    shakeX: lerp(prev.shakeX, curr.shakeX),
    shakeY: lerp(prev.shakeY, curr.shakeY),
    speedFxIntensity: lerp(prev.speedFxIntensity, curr.speedFxIntensity),
    vignetteIntensity: lerp(prev.vignetteIntensity, curr.vignetteIntensity),
    redZoneIntensity: lerp(prev.redZoneIntensity, curr.redZoneIntensity),
  };
}

export function lerpRiderVisualSnapshot(
  prev: RiderVisualSnapshot,
  curr: RiderVisualSnapshot,
  alpha: number,
): RiderVisualSnapshot {
  const a = Math.max(0, Math.min(1, alpha));
  const lerp = (p: number, c: number) => p + (c - p) * a;
  return {
    leanRad: lerp(prev.leanRad, curr.leanRad),
    standingBlend: lerp(prev.standingBlend, curr.standingBlend),
    draftStanceBlend: lerp(prev.draftStanceBlend, curr.draftStanceBlend),
    supertuckBlend: lerp(prev.supertuckBlend, curr.supertuckBlend),
    stance: curr.stance,
  };
}
