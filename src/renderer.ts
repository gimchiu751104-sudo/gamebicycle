import { getCharacterById } from './data';
import { PodiumRenderer } from './podium';
import { ROAD_WIDTH, RUMBLE_LENGTH, SEGMENT_LENGTH } from './road';
import type {
  AnimeCutInState,
  BanterExpr,
  BgTheme,
  CharacterDef,
  FloatingCallout,
  HighwayType,
  MinimapPoint,
  NpcEntity,
  PaintColorDef,
  PaintFinishId,
  RaceResult,
  RiderMood,
  RoadItem,
  RoadSegment,
  RouteDef,
  SceneryStyle,
  SmashedDebris,
  WeatherState,
} from './types';

export interface RenderContextState {
  route: RouteDef;
  character: CharacterDef;
  frameLevel: number;
  isAeroLegend: boolean;
  paintColor: PaintColorDef;
  paintFinish: PaintFinishId;
  riderMood: RiderMood;
  pickupSparkleTimer: number;
  pickupSparkleColor: string;
  segments: RoadSegment[];
  items: RoadItem[];
  npcs: NpcEntity[];
  minimapPoints: MinimapPoint[];
  trackLength: number;
  isLapLoop: boolean;
  lapLength: number;
  currentLap: number;
  totalLaps: number;
  isPlaying: boolean;
  playerZ: number;
  playerX: number; // -1.3 to +1.3
  speed: number;
  maxSpeed: number;
  grade: number;
  stamina: number;
  steerInput: number; // -1, 0, +1
  sprinting: boolean;
  coasting: boolean;
  supertuckActive: boolean;
  bonking: boolean;
  draftingPct: number;
  draftTargetNpcId: number | null;
  draftPosition: number;
  boostActive: boolean;
  ultimateActive: boolean;
  ultimateTimer: number;
  ultimateDurationSec: number;
  ultimateElapsedSec: number;
  cadencePhase: number;
  hitFlashTimer: number;
  shakeTimer: number;
  weather: WeatherState;
  skyOffset: number;
  cameraPitch: number; // smoothed pitch offset for climbs/descents
  cameraRoll: number;  // subtle dynamic arcade banking roll
  // Stage 3: Critically damped camera & decoupled visual rider kinematics
  cameraX: number;           // spring-lagged camera world X (decoupled from physics playerX)
  cameraYaw: number;         // cornering yaw lag (-1..+1)
  cameraFovDeg: number;      // dynamic FOV (58° climb -> 76° high-speed sprint)
  cameraShakeX: number;      // smooth procedural shake X (px)
  cameraShakeY: number;      // smooth procedural shake Y (px)
  speedFxIntensity: number;  // 0..1 smooth speed-lines intensity
  vignetteIntensity: number; // 0..1 subtle edge vignette intensity
  redZoneIntensity: number;  // 0..1 W' < 25% peripheral pulse
  riderLeanRad: number;      // smooth steering-angular-velocity lean
  riderStandingBlend: number;// 0..1 out-of-saddle standing rocking (>105% FTP)
  riderDraftStanceBlend: number; // 0..1 slightly raised energy-saving draft stance
  riderSupertuckBlend: number;   // 0..1 Supertuck aerodynamic crouch
  progress: number;    // 0..1 route completion
  callouts: FloatingCallout[];
  smashedDebris: SmashedDebris[];
  playerBubble: string | null;
  playerBubbleExpr: BanterExpr;
  animeCutIn: AnimeCutInState | null;
  isParade: boolean;
  paradeTime: number;
  isPodium: boolean;
  podiumTime: number;
  raceResult: RaceResult | null;
}

interface ProjectedPoint {
  screenX: number;
  screenY: number;
  screenW: number;
  scale: number;
}

const CAMERA_HEIGHT = 1080;
const DRAW_DISTANCE = 155;
const FOV = 100;
const CAMERA_DEPTH = 1 / Math.tan(((FOV / 2) * Math.PI) / 180);
const NEUTRAL_FOV_DEG = 66;
const NEUTRAL_FOV_DEPTH = 1 / Math.tan(((NEUTRAL_FOV_DEG / 2) * Math.PI) / 180);

export class RoadRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private width = 1280;
  private height = 720;
  private dpr = 1;
  private currentPitch = 0;
  private currentYawPx = 0;
  private currentCameraDepth = CAMERA_DEPTH;

  private images: Record<string, HTMLImageElement> = {};
  private nightSpriteCache: Map<string, HTMLCanvasElement> = new Map();
  private ready = false;
  private podiumRenderer = new PodiumRenderer();

  // Confetti particles for victory parade
  private confetti: Array<{ x: number; y: number; vx: number; vy: number; color: string; size: number; rot: number }> = [];
  // Crisp comic cornering dust puffs (capped for smooth 60fps)
  private cornerDust: Array<{ x: number; y: number; vx: number; vy: number; r: number; life: number; maxLife: number }> = [];
  private dustSpawnCooldown = 0;
  private lastRenderMs = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not acquire 2D canvas context');
    }
    this.ctx = context;
    this.initConfetti();
    this.preloadAssets();
  }

  public resetPodium(): void {
    this.podiumRenderer.reset();
  }

  public stepPodium(dt: number): void {
    this.podiumRenderer.step(dt);
  }

  public triggerChampagnePop(result: RaceResult, clickX?: number, clickY?: number): void {
    if (typeof clickX === 'number' && typeof clickY === 'number' && this.width > 0 && this.height > 0) {
      this.podiumRenderer.triggerChampagnePop(clickX / this.width, clickY / this.height);
    } else {
      const nozzle = this.podiumRenderer.getPlayerNozzleFrac(result, this.width, this.height);
      this.podiumRenderer.triggerChampagnePop(nozzle.x, nozzle.y);
    }
  }

  private initConfetti(): void {
    const colors = ['#ffd426', '#ef4444', '#22c55e', '#3b82f6', '#ec4899', '#ffffff'];
    for (let i = 0; i < 65; i++) {
      this.confetti.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.14,
        vy: 0.12 + Math.random() * 0.22,
        color: colors[i % colors.length],
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
      });
    }
  }

  private preloadAssets(): void {
    const manifest: Record<string, string> = {
      bg_mountains: 'assets/backgrounds/bg_day_mountains.png',
      bg_coast: 'assets/backgrounds/bg_coast.png',
      bg_night: 'assets/backgrounds/bg_night_city.png',
      rider_base: 'assets/sprites/rider_base.png',
      rider_sprint: 'assets/sprites/rider_sprint.png',
      npc_beginner: 'assets/sprites/npc_beginner.png',
      npc_club: 'assets/sprites/npc_club.png',
      npc_climber: 'assets/sprites/npc_climber.png',
      npc_pro: 'assets/sprites/npc_pro.png',
      pickup_water: 'assets/sprites/pickup_water.png',
      pickup_gel: 'assets/sprites/pickup_gel.png',
      pickup_banana: 'assets/sprites/pickup_banana.png',
      obstacle_cone: 'assets/sprites/obstacle_cone.png',
      prop_palm: 'assets/sprites/prop_palm.png',
      prop_pine: 'assets/sprites/prop_pine.png',
      tree_camphor: 'assets/sprites/tree_camphor_1.png',
      tree_banyan: 'assets/sprites/tree_banyan_1.png',
      tree_mountain: 'assets/sprites/tree_mountain_1.png',
      foliage_wildflowers: 'assets/sprites/foliage_grass_wildflowers.png',
      foliage_ferns: 'assets/sprites/foliage_fern_bush.png',
      canopy_overhang: 'assets/sprites/canopy_overhang.png',
      prop_convex_mirror: 'assets/sprites/prop_convex_mirror.png',
      prop_convenience_store: 'assets/sprites/prop_convenience_store.png',
      portrait_zhan: 'assets/sprites/portrait_zhan.png',
      portrait_qiu: 'assets/sprites/portrait_qiu.png',
      portrait_jiji: 'assets/sprites/portrait_jiji.png',
      portrait_kun: 'assets/sprites/portrait_kun.png',
      portrait_qi: 'assets/sprites/portrait_qi.png',
      portrait_lin: 'assets/sprites/portrait_lin.png',
      portrait_su: 'assets/sprites/portrait_su.png',
    };

    let loadedCount = 0;
    const keys = Object.keys(manifest);
    for (const key of keys) {
      const img = new Image();
      img.onload = () => {
        loadedCount++;
        if (loadedCount === keys.length) {
          this.ready = true;
        }
      };
      img.src = manifest[key];
      this.images[key] = img;
    }
  }

  public isReady(): boolean {
    return this.ready;
  }

  public resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  private project(
    worldX: number,
    worldY: number,
    worldZ: number,
    camX: number,
    camY: number,
    camZ: number,
  ): ProjectedPoint {
    const dz = Math.max(1, worldZ - camZ);
    const scale = this.currentCameraDepth / dz;
    const screenX = this.width / 2 + this.currentYawPx + scale * (worldX - camX) * (this.width / 2);
    const screenY = this.height * (0.48 + this.currentPitch) - scale * (worldY - camY) * (this.height / 2);
    const screenW = scale * ROAD_WIDTH * (this.width / 2);
    return { screenX, screenY, screenW, scale };
  }

  private drawPolygon(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    x4: number,
    y4: number,
    color: string,
  ): void {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1 + 1);
    ctx.lineTo(x2, y2 + 1);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  private drawBackdrop(
    theme: BgTheme,
    sceneryStyle: SceneryStyle,
    skyOffset: number,
    nightFactor: number,
    timeOfDay: number,
    rainIntensity: number,
    progress: number,
  ): void {
    const ctx = this.ctx;
    const horizonY = Math.floor(this.height * (0.54 + this.currentPitch));
    const nowSec = performance.now() * 0.001;
    const tod = Math.max(0, Math.min(1, timeOfDay));
    const isNight = nightFactor >= 0.55 || tod >= 0.82;
    const isSunset = !isNight && ((tod >= 0.58 && tod < 0.82) || (nightFactor > 0.16 && nightFactor < 0.55));
    const isDawn = !isNight && !isSunset && tod < 0.18;
    const sunsetStrength = isSunset
      ? Math.max(
          Math.sin(((Math.min(0.82, Math.max(0.58, tod)) - 0.58) / 0.24) * Math.PI),
          nightFactor > 0.16 ? Math.min(1, (nightFactor - 0.16) * 2.6) : 0,
        )
      : 0;
    const dawnStrength = isDawn ? Math.max(0, 1 - tod / 0.18) : 0;

    // Makoto Shinkai-inspired crystal-clear high-saturation anime sky gradient
    // Misty Dawn Blue -> Sunny Noon Azure -> Warm Golden-Orange Sunset -> Deep Indigo Night
    const skyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(80, horizonY + 24));
    if (isNight) {
      skyGrad.addColorStop(0, '#0b1437');
      skyGrad.addColorStop(0.52, '#1d2d6f');
      skyGrad.addColorStop(1, '#3b3c96');
    } else if (isSunset) {
      skyGrad.addColorStop(0, '#1e40af');
      skyGrad.addColorStop(0.42, '#ea580c');
      skyGrad.addColorStop(0.76, '#fb923c');
      skyGrad.addColorStop(1, '#fef08a');
    } else if (isDawn) {
      skyGrad.addColorStop(0, '#1d7be0');
      skyGrad.addColorStop(0.48, '#67c8ff');
      skyGrad.addColorStop(0.82, '#c8f0ff');
      skyGrad.addColorStop(1, '#ffe4d6');
    } else if (sceneryStyle === 'wuling' && progress > 0.45) {
      skyGrad.addColorStop(0, '#0068e1');
      skyGrad.addColorStop(0.52, '#22b8ff');
      skyGrad.addColorStop(1, '#e8fbff');
    } else if (theme === 'coast' || sceneryStyle === 'sun_moon_lake') {
      skyGrad.addColorStop(0, '#0082f0');
      skyGrad.addColorStop(0.52, '#1ec8ff');
      skyGrad.addColorStop(1, '#d8fcff');
    } else {
      skyGrad.addColorStop(0, '#0088f8');
      skyGrad.addColorStop(0.52, '#2ec8ff');
      skyGrad.addColorStop(1, '#e4fcff');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-40, -40, this.width + 80, Math.max(0, horizonY + 95));

    // Twinkling anime stars in deep indigo night sky
    if (isNight || nightFactor > 0.45) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.9, Math.max(nightFactor, isNight ? 0.85 : 0));
      for (let s = 0; s < 26; s++) {
        const sx = ((s * 137.5 + skyOffset * 90) % this.width + this.width) % this.width;
        const sy = 14 + ((s * 53.7) % Math.max(40, horizonY * 0.62));
        const tw = 0.5 + 0.5 * Math.sin(nowSec * 3.2 + s * 1.7);
        ctx.fillStyle = s % 3 === 0 ? '#fef08a' : '#e0f2fe';
        ctx.beginPath();
        ctx.arc(sx, sy, 1.2 + tw * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Parallax tiling Makoto Shinkai anime backdrop image
    const bgKey = isNight ? 'bg_night' : theme === 'coast' ? 'bg_coast' : 'bg_mountains';
    const bgImg = this.images[bgKey];
    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
      const targetH = Math.max(horizonY + 46, this.height * 0.58);
      const scale = targetH / bgImg.naturalHeight;
      const tileW = bgImg.naturalWidth * scale;
      let offsetX = ((-skyOffset * 480) % tileW + tileW) % tileW;
      if (offsetX > 0) offsetX -= tileW;
      const drawY = Math.min(0, horizonY + 46 - targetH);
      ctx.save();
      ctx.globalAlpha = isNight ? 0.88 : isSunset ? 0.72 : 0.9;
      for (let x = offsetX - tileW; x < this.width + tileW; x += tileW) {
        ctx.drawImage(bgImg, x, drawY, tileW + 1, targetH);
      }
      ctx.restore();
    }

    // Warm golden-orange sunset atmospheric glaze or misty dawn blue veil
    if (sunsetStrength > 0.05) {
      const sunGlaze = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
      sunGlaze.addColorStop(0, `rgba(234, 88, 12, ${(0.18 * sunsetStrength).toFixed(3)})`);
      sunGlaze.addColorStop(0.6, `rgba(251, 146, 60, ${(0.34 * sunsetStrength).toFixed(3)})`);
      sunGlaze.addColorStop(1, `rgba(254, 240, 138, ${(0.42 * sunsetStrength).toFixed(3)})`);
      ctx.fillStyle = sunGlaze;
      ctx.fillRect(-40, -40, this.width + 80, Math.max(0, horizonY + 80));
    } else if (dawnStrength > 0.05) {
      const dawnGlaze = ctx.createLinearGradient(0, 0, 0, horizonY + 40);
      dawnGlaze.addColorStop(0, `rgba(125, 211, 252, ${(0.16 * dawnStrength).toFixed(3)})`);
      dawnGlaze.addColorStop(1, `rgba(224, 242, 254, ${(0.36 * dawnStrength).toFixed(3)})`);
      ctx.fillStyle = dawnGlaze;
      ctx.fillRect(-40, -40, this.width + 80, Math.max(0, horizonY + 80));
    }

    // Bright glossy sunlit sky bloom, fluffy layered anime clouds, and crisp lens flares (day/dawn/sunset)
    if (!isNight && rainIntensity < 0.45) {
      const clearAlpha = (1 - rainIntensity * 1.9) * (1 - nightFactor * 1.5);
      ctx.save();
      ctx.globalAlpha = Math.max(0, clearAlpha);

      // Fluffy layered Makoto Shinkai cumulus clouds drifting smoothly
      const cloudShift = ((-skyOffset * 180 + nowSec * 9) % (this.width + 320) + (this.width + 320)) % (this.width + 320);
      const cloudSeeds = [
        { bx: 0.14, by: 0.15, s: 1.05 },
        { bx: 0.44, by: 0.11, s: 0.85 },
        { bx: 0.78, by: 0.17, s: 1.15 },
      ];
      for (const c of cloudSeeds) {
        const cx = ((c.bx * this.width + cloudShift) % (this.width + 260)) - 130;
        const cy = Math.max(26, horizonY * c.by * 1.45);
        const r = 24 * c.s;
        ctx.fillStyle = isSunset ? 'rgba(251, 146, 60, 0.72)' : 'rgba(147, 197, 253, 0.72)';
        ctx.beginPath();
        ctx.arc(cx - r * 0.85, cy + r * 0.22, r * 0.72, 0, Math.PI * 2);
        ctx.arc(cx, cy + r * 0.15, r * 0.96, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.95, cy + r * 0.22, r * 0.68, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isSunset ? 'rgba(255, 247, 214, 0.94)' : 'rgba(255, 255, 255, 0.95)';
        ctx.beginPath();
        ctx.arc(cx - r * 0.85, cy + r * 0.05, r * 0.72, 0, Math.PI * 2);
        ctx.arc(cx - r * 0.15, cy - r * 0.25, r * 0.86, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.55, cy - r * 0.08, r * 0.75, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.98, cy + r * 0.08, r * 0.58, 0, Math.PI * 2);
        ctx.fill();
      }

      // Radiant anime sun glow (lowers toward horizon during golden sunset!)
      const sunX = this.width * 0.58 + Math.sin(skyOffset * 1.2) * 45;
      const sunY = Math.max(24, horizonY * (isSunset ? 0.62 : 0.22));
      const sunBloom = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, Math.min(this.width, this.height) * 0.42);
      sunBloom.addColorStop(0, isSunset ? 'rgba(255, 251, 200, 0.96)' : 'rgba(255, 255, 250, 0.94)');
      sunBloom.addColorStop(0.2, isSunset ? 'rgba(253, 186, 116, 0.62)' : 'rgba(255, 247, 194, 0.54)');
      sunBloom.addColorStop(0.55, isSunset ? 'rgba(251, 146, 60, 0.22)' : 'rgba(186, 230, 253, 0.2)');
      sunBloom.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sunBloom;
      ctx.beginPath();
      ctx.arc(sunX, sunY, Math.min(this.width, this.height) * 0.42, 0, Math.PI * 2);
      ctx.fill();

      // Subtle volumetric sunbeams fanning down toward the horizon
      ctx.save();
      for (let b = 0; b < 4; b++) {
        const angle = 0.42 + b * 0.34 + Math.sin(nowSec * 0.35 + b) * 0.04;
        const beamLen = horizonY * 1.25;
        const rayGrad = ctx.createLinearGradient(sunX, sunY, sunX + Math.cos(angle) * beamLen, sunY + Math.sin(angle) * beamLen);
        rayGrad.addColorStop(0, isSunset ? 'rgba(254, 215, 170, 0.24)' : 'rgba(255, 253, 224, 0.2)');
        rayGrad.addColorStop(1, 'rgba(255, 251, 214, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(sunX, sunY);
        ctx.lineTo(sunX + Math.cos(angle - 0.06) * beamLen, sunY + Math.sin(angle - 0.06) * beamLen);
        ctx.lineTo(sunX + Math.cos(angle + 0.06) * beamLen, sunY + Math.sin(angle + 0.06) * beamLen);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Crisp anime bokeh/lens-flare orbs & chromatic ring
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.beginPath();
      ctx.arc(sunX - this.width * 0.18, sunY + horizonY * 0.24, 14, 0, Math.PI * 2);
      ctx.arc(sunX + this.width * 0.22, sunY + horizonY * 0.16, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 248, 196, 0.32)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sunX - this.width * 0.09, sunY + horizonY * 0.12, 22, 0, Math.PI * 2);
      ctx.stroke();

      // Atmospheric horizon bloom
      const hBloom = ctx.createLinearGradient(0, horizonY - 76, 0, horizonY + 28);
      hBloom.addColorStop(0, 'rgba(255, 253, 235, 0)');
      hBloom.addColorStop(0.75, isSunset ? 'rgba(254, 215, 170, 0.52)' : 'rgba(255, 253, 244, 0.46)');
      hBloom.addColorStop(1, 'rgba(255, 253, 240, 0)');
      ctx.fillStyle = hBloom;
      ctx.fillRect(-40, Math.max(0, horizonY - 76), this.width + 80, 106);
      ctx.restore();
    }

    // High-altitude alpine sea of clouds (高山雲海) on Wuling upper slopes
    if (sceneryStyle === 'wuling' && progress > 0.42) {
      const seaAlpha = Math.min(0.88, (progress - 0.42) * 1.65);
      ctx.save();
      ctx.globalAlpha = seaAlpha;
      const seaShift = ((-skyOffset * 140 + nowSec * 12) % (this.width + 240) + (this.width + 240)) % (this.width + 240);
      ctx.fillStyle = 'rgba(240, 249, 255, 0.88)';
      ctx.beginPath();
      ctx.moveTo(-40, horizonY + 26);
      for (let cxCloud = -80; cxCloud <= this.width + 120; cxCloud += 48) {
        const puff = Math.sin((cxCloud + seaShift) * 0.022) * 12 + Math.cos((cxCloud - seaShift * 0.5) * 0.045) * 6;
        ctx.arc(cxCloud, horizonY - 2 - Math.abs(puff), 32, Math.PI, 0);
      }
      ctx.lineTo(this.width + 120, horizonY + 28);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Deep indigo night veil (never muddy brown/grey — crisp luminous indigo!)
    if (nightFactor > 0.12) {
      ctx.fillStyle = `rgba(15, 23, 68, ${Math.min(0.52, nightFactor * 0.46)})`;
      ctx.fillRect(-40, -40, this.width + 80, Math.max(0, horizonY + 95));
    }

    // Rainstorm cool blue-slate atmospheric tint over sky
    if (rainIntensity > 0.01) {
      ctx.fillStyle = `rgba(18, 42, 76, ${0.42 * rainIntensity})`;
      ctx.fillRect(-40, -40, this.width + 80, Math.max(0, horizonY + 95));
    }

    // Ground fill below horizon (bright high-saturation anime greens & crisp night indigo-green)
    let baseGround = '#4ade5a';
    if (isNight) baseGround = '#14302a';
    else if (isSunset) baseGround = '#65a30d';
    else if (sceneryStyle === 'wuling' && progress > 0.45) baseGround = '#84cc16';
    else if (sceneryStyle === 'sun_moon_lake') baseGround = '#22c55e';
    else if (theme === 'coast') baseGround = '#2dd48f';
    ctx.fillStyle = baseGround;
    ctx.fillRect(-40, Math.max(0, horizonY), this.width + 80, this.height - Math.max(0, horizonY) + 60);
  }

  public render(state: RenderContextState): void {
    const ctx = this.ctx;
    if (state.isPodium && state.raceResult) {
      this.podiumRenderer.render(
        ctx,
        this.width,
        this.height,
        state.podiumTime,
        state.raceResult,
        state.character,
        this.images,
      );
      return;
    }

    const { segments, route, weather } = state;
    if (segments.length === 0) return;

    const nowMs = performance.now();
    const renderDt = this.lastRenderMs > 0 ? Math.min(0.05, Math.max(0.001, (nowMs - this.lastRenderMs) / 1000)) : 0.016;
    this.lastRenderMs = nowMs;
    this.stepCornerDust(renderDt, state);

    const nightFactor = Math.max(route.isNight ? 1 : 0, weather.nightFactor ?? 0);
    const timeOfDay = weather.timeOfDay ?? (nightFactor >= 0.55 ? 0.9 : 0.35);
    const isNightView = nightFactor >= 0.55 || timeOfDay >= 0.82;

    this.currentPitch = state.cameraPitch;
    // Stage 3: Smooth dynamic FOV (climbing low speed 58° -> high-speed sprint 76°)
    const clampedFov = Math.max(58, Math.min(76, state.cameraFovDeg || NEUTRAL_FOV_DEG));
    const fovDepth = 1 / Math.tan(((clampedFov / 2) * Math.PI) / 180);
    this.currentCameraDepth = CAMERA_DEPTH * (fovDepth / NEUTRAL_FOV_DEPTH);
    // Cornering yaw lag shifts vanishing point horizontally while camera catches up
    this.currentYawPx = -state.cameraYaw * this.width * 0.068;

    ctx.save();
    // World-space dynamic camera shake + subtle banking camera roll
    ctx.save();
    if (Math.abs(state.cameraShakeX) > 0.02 || Math.abs(state.cameraShakeY) > 0.02) {
      ctx.translate(state.cameraShakeX, state.cameraShakeY);
    }
    if (Math.abs(state.cameraRoll) > 0.0005 && state.isPlaying && !state.isParade) {
      ctx.translate(this.width / 2, this.height * 0.6);
      ctx.rotate(state.cameraRoll);
      ctx.translate(-this.width / 2, -this.height * 0.6);
    }

    this.drawBackdrop(
      route.bgTheme,
      route.sceneryStyle,
      state.skyOffset + state.cameraYaw * 0.14,
      nightFactor,
      timeOfDay,
      weather.rainIntensity,
      state.progress,
    );

    const totalSegs = segments.length;
    const baseIndex = Math.max(0, Math.min(totalSegs - 1, Math.floor(state.playerZ / SEGMENT_LENGTH)));
    const basePercent = (state.playerZ % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    const baseSeg = segments[baseIndex];
    const playerY = baseSeg.y1 + (baseSeg.y2 - baseSeg.y1) * basePercent;
    const camWorldX = state.cameraX * ROAD_WIDTH;

    let x = 0;
    let dx = -(baseSeg.curve * basePercent);
    let maxY = this.height;
    const nowSec = performance.now() * 0.001;

    const projectedList: Array<{
      seg: RoadSegment;
      p1: ProjectedPoint;
      p2: ProjectedPoint;
      clipY: number;
      leftWater: boolean;
      rightWater: boolean;
      segPct: number;
    }> = [];

    const finishIndex = Math.max(1, totalSegs - 22);

    for (let n = 0; n < DRAW_DISTANCE; n++) {
      const segIdx = baseIndex + n;
      if (segIdx >= totalSegs) break;
      const seg = segments[segIdx];

      const p1 = this.project(
        x,
        seg.y1,
        seg.z1,
        camWorldX,
        playerY + CAMERA_HEIGHT,
        state.playerZ,
      );
      const p2 = this.project(
        x + dx,
        seg.y2,
        seg.z2,
        camWorldX,
        playerY + CAMERA_HEIGHT,
        state.playerZ,
      );

      x += dx;
      dx += seg.curve;

      if (p2.screenY >= maxY || p1.screenY <= p2.screenY) {
        continue;
      }

      const alt = Math.floor(seg.index / RUMBLE_LENGTH) % 2 === 0;
      const isWet = weather.rainIntensity > 0.25;
      const segPct = Math.min(1, seg.index / finishIndex);
      const style = route.sceneryStyle;

      // 1. Fresh Japanese anime cel-shaded roadside terrain & sunlit asphalt colors
      let leftGround = alt ? '#56b84e' : '#49a643';
      let rightGround = leftGround;
      let roadColor = alt ? '#8c929b' : '#818891';
      let shoulderColor = alt ? '#cbd2da' : '#bcc4ce'; // sunlit concrete curb / gutter
      let leftWater = false;
      let rightWater = false;
      let waterColor = '#0284c7';
      let waterHighlight = '#7dd3fc';
      let leftGuardrail: 'none' | 'steel' | 'red_white' | 'lake' | 'seawall' | 'bridge' = 'none';
      let rightGuardrail: 'none' | 'steel' | 'red_white' | 'lake' | 'seawall' | 'bridge' = 'none';

      if (isNightView) {
        leftGround = alt ? '#183226' : '#12261d';
        rightGround = leftGround;
        roadColor = alt ? '#2e384d' : '#262f42';
        shoulderColor = alt ? '#475569' : '#3d4a5c';
      } else if (isWet) {
        roadColor = alt ? '#505b6e' : '#455062';
        shoulderColor = alt ? '#94a3b8' : '#7c8ca3';
      }

      if (state.isParade) {
        leftGround = alt ? '#e6c697' : '#d6b280';
        rightGround = leftGround;
        shoulderColor = alt ? '#ffd426' : '#ef4444';
      } else if (seg.isBridge) {
        leftWater = true;
        rightWater = true;
        waterColor = alt ? '#38bdf8' : '#0ea5e9';
        waterHighlight = '#e0f2fe';
        roadColor = alt ? '#718096' : '#64748b';
        shoulderColor = '#f1f5f9';
        leftGuardrail = 'bridge';
        rightGuardrail = 'bridge';
      } else if (style === 'route_139') {
        leftGuardrail = 'red_white';
        if (seg.isGreenTunnel) {
          leftGround = alt ? '#3f8c44' : '#367c3b';
          rightGround = leftGround;
        } else {
          const stripe = Math.floor(seg.index / 2) % 3;
          leftGround = stripe === 0 ? '#57ad4c' : stripe === 1 ? '#64b84d' : '#4ea146';
          rightGround = stripe === 0 ? '#62b34c' : stripe === 1 ? '#4fa346' : '#5cb04a';
        }
      } else if (style === 'sun_moon_lake') {
        leftGround = alt ? '#3cb350' : '#319e44';
        rightWater = true;
        waterColor = alt ? '#0ea5e9' : '#0284c7';
        waterHighlight = '#e0f2fe';
        rightGuardrail = 'lake';
      } else if (style === 'wuling') {
        if (segPct < 0.38) {
          leftGround = alt ? '#409e4b' : '#358c3f';
          rightGround = leftGround;
          rightGuardrail = 'red_white';
        } else if (segPct < 0.72) {
          leftGround = alt ? '#828b99' : '#707987';
          rightGround = alt ? '#a2b849' : '#90a63f';
          rightGuardrail = 'steel';
        } else {
          leftGround = alt ? '#9098a6' : '#7f8794';
          rightGround = alt ? '#b3c25b' : '#9fae4b';
          leftGuardrail = 'steel';
          rightGuardrail = 'steel';
        }
      } else if (style === 'fengguizui') {
        leftGround = alt ? '#3c9e4b' : '#328c40';
        rightGround = alt ? '#46a854' : '#3a9447';
        rightGuardrail = 'red_white';
      } else if (style === 'coast_west' || style === 'coast_north') {
        const oceanOnLeft = style === 'coast_west';
        if (oceanOnLeft) {
          leftWater = true;
          leftGuardrail = 'seawall';
          rightGround = isNightView ? (alt ? '#1a2f26' : '#14261f') : alt ? '#e8d084' : '#d9bf73';
        } else {
          rightWater = true;
          rightGuardrail = 'seawall';
          leftGround = isNightView ? (alt ? '#1a2f26' : '#14261f') : alt ? '#52ba57' : '#44a649';
        }
        waterColor = isNightView ? (alt ? '#0c2747' : '#081e38') : alt ? '#0ea5e9' : '#0284c7';
        waterHighlight = isNightView ? '#38bdf8' : '#f0f9ff';
      } else if (style === 'zhongliao') {
        leftGround = alt ? '#66b049' : '#75a346';
        rightGround = alt ? '#6fb047' : '#5ca343';
        leftGuardrail = 'red_white';
      } else if (style === 'tour_620') {
        if (segPct < 0.36 || (segPct >= 0.55 && segPct < 0.8)) {
          leftWater = true;
          leftGuardrail = 'seawall';
          waterColor = isNightView ? (alt ? '#0c2747' : '#081e38') : alt ? '#0ea5e9' : '#0284c7';
          waterHighlight = isNightView ? '#38bdf8' : '#f0f9ff';
          rightGround = isNightView ? (alt ? '#1a2f26' : '#14261f') : alt ? '#60c452' : '#50b045';
        } else if (segPct < 0.55) {
          leftGround = isNightView ? (alt ? '#183226' : '#12261d') : alt ? '#42b04b' : '#369c3f';
          rightGround = leftGround;
        } else {
          leftGround = isNightView ? (alt ? '#1e293b' : '#0f172a') : alt ? '#848d9b' : '#727b88';
          rightGround = isNightView ? (alt ? '#1e293b' : '#14261f') : alt ? '#a4b84e' : '#92a642';
          rightGuardrail = 'steel';
        }
      }

      projectedList.push({ seg, p1, p2, clipY: maxY, leftWater, rightWater, segPct });

      // 2. Fill left & right background strips (extend slightly beyond viewport for camera roll)
      const bandH = p1.screenY - p2.screenY + 1;
      const splitX = p1.screenX;
      ctx.fillStyle = leftWater ? waterColor : leftGround;
      ctx.fillRect(-40, p2.screenY, Math.max(0, splitX + 42), bandH);
      ctx.fillStyle = rightWater ? waterColor : rightGround;
      ctx.fillRect(Math.max(-40, splitX - 1), p2.screenY, Math.max(0, this.width - splitX + 44), bandH);

      // Natural earthy-green verge transition strip along grassy road shoulders
      if (!state.isParade && !seg.isBridge) {
        const vergeCol = isNightView
          ? alt ? '#10261b' : '#0d2016'
          : alt ? '#3c8539' : '#337532';
        if (!leftWater) {
          this.drawPolygon(
            p1.screenX - p1.screenW * 1.28, p1.screenY,
            p1.screenX - p1.screenW * 1.14, p1.screenY,
            p2.screenX - p2.screenW * 1.14, p2.screenY,
            p2.screenX - p2.screenW * 1.28, p2.screenY,
            vergeCol,
          );
        }
        if (!rightWater) {
          this.drawPolygon(
            p1.screenX + p1.screenW * 1.14, p1.screenY,
            p1.screenX + p1.screenW * 1.28, p1.screenY,
            p2.screenX + p2.screenW * 1.28, p2.screenY,
            p2.screenX + p2.screenW * 1.14, p2.screenY,
            vergeCol,
          );
        }
      }

      // Animated shimmering waves / foam on lake & ocean sides
      if ((leftWater || rightWater) && bandH > 0.6 && seg.index % 2 === 0) {
        const waveShift = Math.sin(nowSec * 3.2 + seg.index * 0.55) * p1.screenW * 0.12;
        ctx.fillStyle = waterHighlight;
        ctx.globalAlpha = isNightView ? 0.24 : 0.55;
        if (leftWater) {
          const foamX = p1.screenX - p1.screenW * 1.32 + waveShift;
          ctx.fillRect(Math.max(-40, foamX - p1.screenW * 0.45), p2.screenY, p1.screenW * 0.4, Math.max(1, bandH * 0.45));
        }
        if (rightWater) {
          const foamX = p1.screenX + p1.screenW * 1.28 + waveShift;
          ctx.fillRect(foamX, p2.screenY, p1.screenW * 0.4, Math.max(1, bandH * 0.45));
        }
        ctx.globalAlpha = 1;
      }

      // 3. Crisp 3D-beveled concrete road shoulder / gutter with dark outer curb
      const outerRim1 = p1.screenW * 1.15;
      const outerRim2 = p2.screenW * 1.15;
      this.drawPolygon(
        p1.screenX - outerRim1, p1.screenY,
        p1.screenX + outerRim1, p1.screenY,
        p2.screenX + outerRim2, p2.screenY,
        p2.screenX - outerRim2, p2.screenY,
        '#334155',
      );

      const r1 = p1.screenW * 1.12;
      const r2 = p2.screenW * 1.12;
      this.drawPolygon(
        p1.screenX - r1, p1.screenY,
        p1.screenX + r1, p1.screenY,
        p2.screenX + r2, p2.screenY,
        p2.screenX - r2, p2.screenY,
        shoulderColor,
      );

      // 4. Asphalt surface
      this.drawPolygon(
        p1.screenX - p1.screenW, p1.screenY,
        p1.screenX + p1.screenW, p1.screenY,
        p2.screenX + p2.screenW, p2.screenY,
        p2.screenX - p2.screenW, p2.screenY,
        roadColor,
      );

      // 4a. Subtle curb inner shadow along road edges
      const edgeShad = isNightView ? 'rgba(2, 6, 23, 0.35)' : 'rgba(30, 41, 59, 0.16)';
      for (const side of [-1, 1]) {
        const a = side * 0.94;
        const b = side * 1.0;
        this.drawPolygon(
          p1.screenX + p1.screenW * Math.min(a, b), p1.screenY,
          p1.screenX + p1.screenW * Math.max(a, b), p1.screenY,
          p2.screenX + p2.screenW * Math.max(a, b), p2.screenY,
          p2.screenX + p2.screenW * Math.min(a, b), p2.screenY,
          edgeShad,
        );
      }

      // 4b. Warm sunlit glossy sheen & subtle asphalt grain / cracks
      if (!isNightView && !seg.isCheckered) {
        const sheenCol = isWet ? 'rgba(186, 230, 253, 0.22)' : 'rgba(255, 252, 235, 0.13)';
        this.drawPolygon(
          p1.screenX - p1.screenW * 0.56, p1.screenY,
          p1.screenX + p1.screenW * 0.56, p1.screenY,
          p2.screenX + p2.screenW * 0.56, p2.screenY,
          p2.screenX - p2.screenW * 0.56, p2.screenY,
          sheenCol,
        );
        // Subtle asphalt seam cracks on near segments for tactile road realism
        if (n < 38 && bandH > 1.8 && seg.index % 7 === 2) {
          ctx.save();
          ctx.strokeStyle = 'rgba(30, 41, 59, 0.22)';
          ctx.lineWidth = Math.max(1, p1.screenW * 0.003);
          const crackSide = (seg.index % 2 === 0 ? 1 : -1) * 0.42;
          const cx1 = p1.screenX + p1.screenW * crackSide;
          const cx2 = p2.screenX + p2.screenW * (crackSide + 0.14);
          ctx.beginPath();
          ctx.moveTo(cx1, p1.screenY);
          ctx.lineTo((cx1 + cx2) * 0.5 + p1.screenW * 0.03, (p1.screenY + p2.screenY) * 0.5);
          ctx.lineTo(cx2, p2.screenY);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 4c. Dappled Tree-Canopy Shadows (斑駁樹影) across sunlit asphalt on tree-lined routes!
      const isTreeLined =
        !isNightView &&
        !isWet &&
        !seg.isBridge &&
        !seg.isCheckered &&
        (style === 'route_139' || style === 'fengguizui' || style === 'sun_moon_lake' || style === 'zhongliao' || seg.isGreenTunnel);
      if (isTreeLined && bandH > 0.7) {
        const wave = Math.sin(seg.index * 0.62) + Math.cos(seg.index * 0.27) * 0.65;
        if (wave > -0.15) {
          const shadAlpha = seg.isGreenTunnel ? 0.28 : 0.17 + Math.min(0.11, wave * 0.07);
          const shadCol = `rgba(34, 48, 68, ${shadAlpha.toFixed(3)})`;
          // Left canopy shadow reaching diagonally across left/center asphalt
          const lReach = 0.22 + 0.46 * (0.5 + 0.5 * Math.sin(seg.index * 0.41));
          this.drawPolygon(
            p1.screenX - p1.screenW * 1.04, p1.screenY,
            p1.screenX - p1.screenW * (1 - lReach), p1.screenY,
            p2.screenX - p2.screenW * (1 - lReach * 0.92), p2.screenY,
            p2.screenX - p2.screenW * 1.04, p2.screenY,
            shadCol,
          );
          // Right canopy dappled shadow patch reaching inward from right trees
          const rReach = 0.28 + 0.52 * (0.5 + 0.5 * Math.cos(seg.index * 0.53 + 1.1));
          this.drawPolygon(
            p1.screenX + p1.screenW * (1 - rReach), p1.screenY,
            p1.screenX + p1.screenW * 1.04, p1.screenY,
            p2.screenX + p2.screenW * 1.04, p2.screenY,
            p2.screenX + p2.screenW * (1 - rReach * 0.92), p2.screenY,
            shadCol,
          );
          // Extra leafy dappled spots on near segments
          if (n < 32 && bandH > 2.2) {
            const spotX = p1.screenX + Math.sin(seg.index * 1.9) * p1.screenW * 0.42;
            const spotY = (p1.screenY + p2.screenY) * 0.5;
            ctx.fillStyle = `rgba(28, 42, 62, ${(shadAlpha * 0.85).toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(spotX, spotY, p1.screenW * 0.16, Math.max(1.5, bandH * 0.48), 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 4d. Right-shoulder Taiwanese Metal Drainage Grates (路肩鐵製水溝蓋)
      if (!seg.isBridge && !state.isParade && seg.index % 9 === 3 && n < 56 && bandH > 1.4) {
        const gInner = 0.99;
        const gOuter = 1.1;
        this.drawPolygon(
          p1.screenX + p1.screenW * gInner, p1.screenY,
          p1.screenX + p1.screenW * gOuter, p1.screenY,
          p2.screenX + p2.screenW * gOuter, p2.screenY,
          p2.screenX + p2.screenW * gInner, p2.screenY,
          '#334155',
        );
        // Inner dark drainage bars on close grates
        if (n < 26 && bandH > 3) {
          ctx.save();
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = Math.max(1, bandH * 0.12);
          const gy = (p1.screenY + p2.screenY) * 0.5;
          const gx0 = (p1.screenX + p2.screenX) * 0.5 + (p1.screenW + p2.screenW) * 0.5 * (gInner + 0.015);
          const gx1 = (p1.screenX + p2.screenX) * 0.5 + (p1.screenW + p2.screenW) * 0.5 * (gOuter - 0.015);
          ctx.beginPath();
          ctx.moveTo(gx0, gy);
          ctx.lineTo(gx1, gy);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 5. Authentic Taiwan Road Markings
      if (seg.isCheckered) {
        const checks = 10;
        for (let c = 0; c < checks; c++) {
          const t0 = -1 + (2 * c) / checks;
          const t1 = -1 + (2 * (c + 1)) / checks;
          const col = (c + seg.index) % 2 === 0 ? '#ffffff' : '#111827';
          this.drawPolygon(
            p1.screenX + p1.screenW * t0, p1.screenY,
            p1.screenX + p1.screenW * t1, p1.screenY,
            p2.screenX + p2.screenW * t1, p2.screenY,
            p2.screenX + p2.screenW * t0, p2.screenY,
            col,
          );
        }
      } else {
        // Continuous WHITE SOLID EDGE LINES (白實線) along both sides
        const edgeOuter = 0.955;
        const edgeInner = 0.915;
        const edgeColor = isNightView ? 'rgba(241, 245, 249, 0.85)' : 'rgba(255, 255, 255, 0.94)';
        for (const side of [-1, 1]) {
          const a = side * edgeInner;
          const b = side * edgeOuter;
          const minF = Math.min(a, b);
          const maxF = Math.max(a, b);
          this.drawPolygon(
            p1.screenX + p1.screenW * minF, p1.screenY,
            p1.screenX + p1.screenW * maxF, p1.screenY,
            p2.screenX + p2.screenW * maxF, p2.screenY,
            p2.screenX + p2.screenW * minF, p2.screenY,
            edgeColor,
          );
        }

        // Center Yellow Double Line (雙黃線) — iconic Taiwan highway marking!
        const isMultiLane = style === 'coast_west' || style === 'coast_north' || style === 'tour_620';
        const showDoubleYellow =
          style === 'route_139' ||
          Math.abs(seg.curve) > 0.6 ||
          seg.grade > 2.5 ||
          isMultiLane ||
          style === 'wuling' ||
          style === 'fengguizui' ||
          style === 'sun_moon_lake';
        const yellowCol = isNightView ? '#fde047' : '#f5c542';

        if (showDoubleYellow) {
          const yGap = 0.016;
          const yThick = 0.022;
          for (const s of [-1, 1]) {
            const f0 = s * yGap;
            const f1 = s * (yGap + yThick);
            const lo = Math.min(f0, f1);
            const hi = Math.max(f0, f1);
            this.drawPolygon(
              p1.screenX + p1.screenW * lo, p1.screenY,
              p1.screenX + p1.screenW * hi, p1.screenY,
              p2.screenX + p2.screenW * hi, p2.screenY,
              p2.screenX + p2.screenW * lo, p2.screenY,
              yellowCol,
            );
          }
        } else if (alt) {
          // Single dashed yellow center line on flat countryside straights
          const lw1 = Math.max(1.5, p1.screenW * 0.022);
          const lw2 = Math.max(1, p2.screenW * 0.022);
          this.drawPolygon(
            p1.screenX - lw1, p1.screenY,
            p1.screenX + lw1, p1.screenY,
            p2.screenX + lw2, p2.screenY,
            p2.screenX - lw2, p2.screenY,
            yellowCol,
          );
        }

        // Dashed white lane dividers on multi-lane provincial highways (台2 / 台17 / 台61 / 環島)
        if (isMultiLane && alt) {
          const lw1 = Math.max(1.2, p1.screenW * 0.018);
          const lw2 = Math.max(0.8, p2.screenW * 0.018);
          for (const laneFrac of [-0.47, 0.47]) {
            const lx1 = p1.screenX + p1.screenW * laneFrac;
            const lx2 = p2.screenX + p2.screenW * laneFrac;
            this.drawPolygon(
              lx1 - lw1, p1.screenY,
              lx1 + lw1, p1.screenY,
              lx2 + lw2, p2.screenY,
              lx2 - lw2, p2.screenY,
              'rgba(255, 255, 255, 0.84)',
            );
          }
        }

        // Painted asphalt "慢" or Bike Lane emblem
        if (seg.asphaltMark && p1.screenW > 55 && bandH > 2) {
          this.drawAsphaltMarking(p1, p2, seg.asphaltMark, isNightView);
        }
      }

      // 7. Continuous Roadside Guardrails / Seawalls / Bridge Railings
      if (leftGuardrail !== 'none') {
        this.drawRoadsideRail(p1, p2, -1, leftGuardrail, alt, seg.index);
      }
      if (rightGuardrail !== 'none') {
        this.drawRoadsideRail(p1, p2, 1, rightGuardrail, alt, seg.index);
      }

      maxY = p2.screenY;
    }

    // Group items and NPCs by segment index for back-to-front painter's rendering
    const itemsBySeg = new Map<number, RoadItem[]>();
    for (const item of state.items) {
      if (item.collected) continue;
      const idx = Math.floor(item.z / SEGMENT_LENGTH);
      if (idx >= baseIndex && idx < baseIndex + DRAW_DISTANCE) {
        const arr = itemsBySeg.get(idx);
        if (arr) arr.push(item);
        else itemsBySeg.set(idx, [item]);
      }
    }

    const npcsBySeg = new Map<number, NpcEntity[]>();
    for (const npc of state.npcs) {
      const idx = Math.floor(npc.z / SEGMENT_LENGTH);
      if (idx >= baseIndex && idx < baseIndex + DRAW_DISTANCE) {
        const arr = npcsBySeg.get(idx);
        if (arr) arr.push(npc);
        else npcsBySeg.set(idx, [npc]);
      }
    }

    // Track projected screen position of the front rider when player is drafting
    let draftLeaderScreen: { x: number; y: number; h: number } | null = null;
    // Track previous projected utility pole per side to string sagging overhead power lines!
    const prevPoleAnchor: Record<number, { x: number; y: number; scale: number } | null> = { '-1': null, '1': null };

    // Painter's algorithm back-to-front for props, spectators (in parade), items, and NPCs
    for (let i = projectedList.length - 1; i >= 0; i--) {
      const { seg, p1, clipY, leftWater, rightWater, segPct } = projectedList[i];
      const roadScale = p1.screenW; // half-road width in pixels

      // 1. Roadside scenery props & Taiwan landmarks
      for (const prop of seg.props) {
        if (prop.kind === 'arch_start' || prop.kind === 'arch_finish') {
          this.drawGantryArch(p1.screenX, p1.screenY, roadScale, prop.label ?? '', prop.kind === 'arch_finish', clipY);
        } else if (prop.kind === 'wuling_summit') {
          this.drawWulingSummit(p1.screenX, p1.screenY, roadScale, prop.label ?? '武嶺 3275m', prop.subLabel ?? '', clipY);
        } else if (prop.kind === 'fengguizui_pavilion') {
          this.drawFengguizuiPavilion(p1.screenX, p1.screenY, roadScale, prop.label ?? '風櫃嘴涼亭', clipY);
        } else if (prop.kind === 'lighthouse') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          this.drawLighthouse(px, p1.screenY, roadScale, prop.label ?? '燈塔', prop.subLabel ?? '', nowSec, clipY);
        } else if (prop.kind === 'supply_station') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          this.drawSupplyStation(px, p1.screenY, roadScale, prop.label ?? '補給站', prop.subLabel ?? '', clipY);
        } else if (prop.kind === 'landmark_sign') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          this.drawLandmarkSign(px, p1.screenY, roadScale, prop.label ?? '', prop.subLabel ?? '', clipY);
        } else if (prop.kind === 'geo_center_monument') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          this.drawGeoCenterMonument(px, p1.screenY, roadScale, prop.label ?? '台灣地理中心碑', clipY);
        } else if (prop.kind === 'fengshan_temple') {
          this.drawFengshanTemple(p1.screenX, p1.screenY, roadScale, prop.label ?? '鳳山寺', clipY);
        } else if (prop.kind === 'cycling_cafe') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          this.drawCyclingCafe(px, p1.screenY, roadScale, prop.label ?? '139 單車咖啡', prop.subLabel ?? '', clipY);
        } else if (prop.kind === 'convenience_store') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          const storeSide: -1 | 1 = prop.side === 1 ? 1 : -1;
          this.drawConvenienceStoreSign(px, p1.screenY, roadScale, storeSide, prop.label ?? '24H 超商', isNightView, clipY);
        } else if (prop.kind === 'utility_pole') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          const poleSide: -1 | 1 = prop.side === -1 ? -1 : 1;
          const poleH = roadScale * 1.65;
          const wireY = p1.screenY - poleH * 0.88;
          const prev = prevPoleAnchor[poleSide];
          if (prev && poleH > 16 && wireY < clipY) {
            this.drawPowerLines(prev.x, prev.y, px, wireY, Math.min(prev.scale, roadScale), clipY);
          }
          prevPoleAnchor[poleSide] = { x: px, y: wireY, scale: roadScale };
          this.drawUtilityPole(px, p1.screenY, roadScale, poleSide, isNightView || timeOfDay >= 0.62, clipY);
        } else if (prop.kind === 'convex_mirror') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          const mirrorSide: -1 | 1 = prop.side === 1 ? 1 : -1;
          this.drawConvexMirror(px, p1.screenY, roadScale, mirrorSide, isNightView, clipY);
        } else if (prop.kind === 'tetrapod') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          this.drawTetrapodCluster(px, p1.screenY, roadScale, isNightView, clipY);
        } else if (prop.kind === 'milepost') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          this.drawTaiwanMilepost(
            px,
            p1.screenY,
            roadScale,
            prop.highwayType ?? route.highwayType,
            prop.highwayCode ?? route.highwayCode,
            prop.label ?? '',
            prop.subLabel,
            clipY,
          );
        } else if (prop.kind === 'curve_sign') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          this.drawCurveWarningSign(px, p1.screenY, roadScale, prop.label === 'R', clipY);
        } else if (prop.kind === 'green_tunnel') {
          this.drawGreenTunnelArch(p1.screenX, p1.screenY, roadScale, seg.index, isNightView, clipY);
        } else if (prop.kind === 'wind_turbine') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          this.drawWindTurbine(px, p1.screenY, roadScale, nowSec + seg.index * 0.3, clipY);
        } else if (prop.kind === 'betel_palm') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          this.drawBetelPalm(px, p1.screenY, roadScale, clipY);
        } else if (prop.kind === 'banana_tree') {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          this.drawBananaTree(px, p1.screenY, roadScale, clipY);
        } else {
          const px = p1.screenX + prop.side * prop.offset * roadScale;
          const usePalm = prop.kind === 'palm' && route.sceneryStyle !== 'route_139';
          if (usePalm) {
            const src = this.getFoliageSource('prop_palm', isNightView);
            if (src) {
              const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
              const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
              const spriteH = roadScale * 1.5;
              const spriteW = spriteH * (sw / Math.max(1, sh));
              this.drawClippedSprite(src, px - spriteW / 2, p1.screenY - spriteH + spriteH * 0.02, spriteW, spriteH, clipY, (seg.index + (prop.side > 0 ? 1 : 0)) % 2 === 0);
            }
          } else {
            this.drawAnimeTree(
              px,
              p1.screenY,
              roadScale,
              prop.side === -1 ? -1 : 1,
              seg.index,
              isNightView,
              clipY,
              route.sceneryStyle,
            );
          }
        }
      }

      // 1a. Lush roadside wild grass tufts, ferns, and Taiwanese wildflowers along road verges
      //     (cleared on the store side right around convenience stores so bushes never poke through the concrete apron)
      if (!state.isParade && !seg.isBridge && roadScale >= 12) {
        let suppressLeftFoliage = leftWater;
        let suppressRightFoliage = rightWater;
        const minCheck = Math.max(0, seg.index - 5);
        const maxCheck = Math.min(segments.length - 1, seg.index + 5);
        for (let k = minCheck; k <= maxCheck; k++) {
          const sProps = segments[k].props;
          for (let p = 0; p < sProps.length; p++) {
            if (sProps[p].kind === 'convenience_store') {
              if (sProps[p].side === -1) suppressLeftFoliage = true;
              else suppressRightFoliage = true;
            }
          }
        }
        this.drawRoadsideFoliage(
          seg.index,
          p1.screenX,
          p1.screenY,
          roadScale,
          clipY,
          suppressLeftFoliage,
          suppressRightFoliage,
          segPct,
          route.sceneryStyle,
          isNightView,
        );
      }

      // 1b. Cheering town spectators during Victory Parade!
      if (state.isParade && seg.index % 3 === 0) {
        this.drawParadeSpectators(p1.screenX, p1.screenY, roadScale, seg.index, state.paradeTime, clipY);
      }

      // 2. Road items (Pickups & Cones)
      const segItems = itemsBySeg.get(seg.index);
      if (segItems && !state.isParade) {
        for (const item of segItems) {
          const ix = p1.screenX + item.offsetX * roadScale;
          const imgKey =
            item.kind === 'water'
              ? 'pickup_water'
              : item.kind === 'gel'
                ? 'pickup_gel'
                : item.kind === 'banana'
                  ? 'pickup_banana'
                  : 'obstacle_cone';
          const img = this.images[imgKey];
          const size = roadScale * (item.kind === 'cone' ? 0.26 : 0.23);
          const bob = item.kind === 'cone' ? 0 : Math.sin(performance.now() * 0.007 + item.id) * size * 0.12;
          if (img && img.complete && img.naturalWidth > 0) {
            const w = size * (img.naturalWidth / img.naturalHeight);
            if (p1.screenY < clipY) {
              ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
              ctx.beginPath();
              ctx.ellipse(ix, p1.screenY + 1, w * 0.48, size * 0.14, 0, 0, Math.PI * 2);
              ctx.fill();

              if (item.kind !== 'cone') {
                ctx.fillStyle =
                  item.kind === 'gel'
                    ? 'rgba(250, 204, 21, 0.5)'
                    : item.kind === 'water'
                      ? 'rgba(56, 189, 248, 0.5)'
                      : 'rgba(253, 224, 71, 0.48)';
                ctx.beginPath();
                ctx.ellipse(ix, p1.screenY, w * 0.58, size * 0.18, 0, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            this.drawClippedImage(img, ix - w / 2, p1.screenY - size - bob, w, size, clipY);
          }
        }
      }

      // 3. NPC Cyclists
      const segNpcs = npcsBySeg.get(seg.index);
      if (segNpcs && !state.isParade) {
        for (const npc of segNpcs) {
          this.drawNpc(npc, p1.screenX, p1.screenY, roadScale, clipY, seg.grade);
          if (state.draftTargetNpcId !== null && npc.id === state.draftTargetNpcId) {
            draftLeaderScreen = {
              x: p1.screenX + npc.offsetX * roadScale,
              y: p1.screenY,
              h: this.getNpcTargetOpaqueH(roadScale),
            };
          }
        }
      }
    }

    // Decoupled visual rider screen X (lags slightly relative to critically damped cameraX)
    const riderVisualOffsetPx = Math.max(
      -this.width * 0.14,
      Math.min(this.width * 0.14, (state.playerX - state.cameraX) * this.width * 0.34),
    );
    const riderScreenX = this.width / 2 + riderVisualOffsetPx;

    // Glowing translucent cyan aerodynamic airflow shield & sweeping wind ribbons when drafting!
    if (state.isPlaying && !state.isParade && state.draftingPct > 5 && draftLeaderScreen) {
      this.drawDraftingAirflowLines(
        draftLeaderScreen.x,
        draftLeaderScreen.y,
        draftLeaderScreen.h,
        riderScreenX,
        state.draftingPct,
        state.draftPosition,
        nowSec,
      );
    }

    // Drifting high-altitude mountain mist / clouds & Kunyang->Wuling cold alpine atmosphere
    if (
      !state.isParade &&
      ((route.sceneryStyle === 'wuling' && state.progress > 0.42) ||
        (route.sceneryStyle === 'tour_620' && state.progress > 0.78))
    ) {
      const mistStrength = route.sceneryStyle === 'wuling'
        ? Math.min(1, (state.progress - 0.42) / 0.45)
        : Math.min(0.65, (state.progress - 0.78) / 0.22);
      this.drawAlpineMist(nowSec, mistStrength);

      // Cold alpine blue atmospheric chill on Kunyang -> Wuling (>78% progress)
      if (route.sceneryStyle === 'wuling' && state.progress > 0.78) {
        const chill = Math.min(1, (state.progress - 0.78) / 0.18);
        const chillGrad = ctx.createRadialGradient(
          this.width * 0.5,
          this.height * 0.5,
          this.width * 0.22,
          this.width * 0.5,
          this.height * 0.5,
          this.width * 0.7,
        );
        chillGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
        chillGrad.addColorStop(1, `rgba(125, 211, 252, ${0.22 * chill})`);
        ctx.fillStyle = chillGrad;
        ctx.fillRect(0, 0, this.width, this.height);
      }
    }

    // High-lumen bike headlight beam cone (auto-activates at 七股 nightfall on 一日北高 360 & 四極點 620 night cycles!)
    if (weather.headlightOn || isNightView) {
      const beamAlpha = weather.headlightOn ? Math.max(0.45, nightFactor) : nightFactor * 0.6;
      // Wide soft road illumination
      const grad = ctx.createRadialGradient(
        riderScreenX,
        this.height * 0.85,
        14,
        riderScreenX,
        this.height * 0.52,
        this.width * 0.44,
      );
      grad.addColorStop(0, `rgba(255, 253, 224, ${0.52 * beamAlpha})`);
      grad.addColorStop(0.45, `rgba(254, 240, 138, ${0.22 * beamAlpha})`);
      grad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, this.height * 0.36, this.width, this.height * 0.64);

      // Focused high-lumen forward beam trapezoid
      ctx.save();
      const beamGrad = ctx.createLinearGradient(riderScreenX, this.height * 0.86, riderScreenX, this.height * 0.48);
      beamGrad.addColorStop(0, `rgba(255, 255, 240, ${0.42 * beamAlpha})`);
      beamGrad.addColorStop(1, 'rgba(255, 252, 200, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(riderScreenX - 18, this.height * 0.86);
      ctx.lineTo(riderScreenX + 18, this.height * 0.86);
      ctx.lineTo(riderScreenX + this.width * 0.22, this.height * 0.48);
      ctx.lineTo(riderScreenX - this.width * 0.22, this.height * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (weather.rainIntensity < 0.25 && nightFactor < 0.3) {
      ctx.save();
      ctx.globalAlpha = 0.08 * (1 - nightFactor * 3);
      ctx.fillStyle = '#fffef0';
      for (let r = 0; r < 3; r++) {
        const rx = this.width * (0.16 + r * 0.28);
        ctx.beginPath();
        ctx.moveTo(rx, 0);
        ctx.lineTo(rx + this.width * 0.1, 0);
        ctx.lineTo(rx - this.width * 0.07, this.height * 0.62);
        ctx.lineTo(rx - this.width * 0.14, this.height * 0.62);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Lush Japanese anime cel-shaded overhanging tree canopy framing upper corners on tree-lined routes
    if (
      !state.isParade &&
      (route.sceneryStyle === 'route_139' || route.sceneryStyle === 'fengguizui' || route.sceneryStyle === 'zhongliao')
    ) {
      this.drawOverhangCanopy(state.playerZ, isNightView);
    }

    // Floating sunlit light motes & sweeping anime airflow ribbons (飄落光斑／氣流絲帶)
    if (!isNightView && weather.rainIntensity < 0.35 && !state.isParade) {
      this.drawFloatingMotesAndRibbons(nowSec, !state.isPlaying, state.speed / 160);
    }

    // End world-space camera roll transform before player & screen-space overlays
    ctx.restore();

    // Draw Player Cyclist (decoupled visual model: smooth banking, >105% FTP standing rock, draft stance, Supertuck)
    this.drawPlayer(state, riderScreenX);

    // Flying knocked-away obstacles during Ultimate Skill!
    if (state.smashedDebris.length > 0) {
      this.drawSmashedDebris(state.smashedDebris);
    }

    // Weather effects (Rain & Crosswind streaks)
    if (weather.rainIntensity > 0.05) {
      this.drawRain(weather.rainIntensity, weather.windForce);
    } else if (Math.abs(weather.windForce) > 0.25 || weather.headwind > 0.45) {
      this.drawWindLines(weather.windForce, weather.headwind);
    }

    // Stage 3: Smooth speed lines & subtle edge vignette during high speed, standing sprint, or W' Red Zone
    if (
      !state.isParade &&
      (state.speedFxIntensity > 0.04 || state.vignetteIntensity > 0.04 || state.redZoneIntensity > 0.04)
    ) {
      this.drawSpeedLines(state);
    }

    // Floating callouts (+體力, 加速!, 必殺撞飛交通錐!)
    this.drawCallouts(state.callouts);

    // Semi-transparent route minimap with player avatar marker on the right side
    if (state.isPlaying && !state.isParade) {
      this.drawMinimap(state);
    }

    // Anime portrait cut-in panel on sprint burst / Ultimate Skill / pro overtake
    if (state.isPlaying && !state.isParade && state.animeCutIn) {
      this.drawAnimeCutIn(state);
    }

    // Victory parade confetti
    if (state.isParade) {
      this.drawConfetti();
    }

    ctx.restore();
  }

  /**
   * Glowing Translucent Cyan Aerodynamic Airflow Shield & Sweeping Wind Ribbons
   * Surrounds the lead rider with a luminous cyan slipstream bubble and sweeps organic wind streamlines back toward the player.
   */
  private drawDraftingAirflowLines(
    leaderX: number,
    leaderGroundY: number,
    leaderH: number,
    playerCx: number,
    draftingPct: number,
    _draftPosition: number,
    nowSec: number,
  ): void {
    const ctx = this.ctx;
    const strength = Math.max(0.28, Math.min(1, draftingPct / 85));
    const playerY = this.height * 0.87;
    const playerShoulderW = Math.min(this.width * 0.13, 102);
    const leaderShoulderW = Math.max(20, leaderH * 0.34);
    const leaderMidY = leaderGroundY - leaderH * 0.46;

    ctx.save();

    // 1. Glowing translucent cyan aerodynamic bubble/shield tightly hugging the lead rider
    const clampedH = Math.min(180, Math.max(44, leaderH));
    const clampedShoulderW = Math.min(58, Math.max(18, leaderShoulderW));
    const bubbleRx = Math.min(74, Math.max(24, clampedShoulderW * 1.18));
    const bubbleRy = Math.min(90, Math.max(30, clampedH * 0.48));
    const pulse = 1 + Math.sin(nowSec * 6.5) * 0.025;
    const rx = bubbleRx * pulse;
    const ry = bubbleRy * pulse;

    // Soft outer atmospheric cyan halo
    const outerGlow = ctx.createRadialGradient(
      leaderX,
      leaderMidY,
      rx * 0.45,
      leaderX,
      leaderMidY,
      rx * 1.35,
    );
    outerGlow.addColorStop(0, `rgba(186, 250, 255, ${(0.06 * strength).toFixed(3)})`);
    outerGlow.addColorStop(0.55, `rgba(56, 224, 248, ${(0.2 * strength).toFixed(3)})`);
    outerGlow.addColorStop(0.82, `rgba(34, 211, 238, ${(0.28 * strength).toFixed(3)})`);
    outerGlow.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = outerGlow;
    ctx.beginPath();
    ctx.ellipse(leaderX, leaderMidY, rx * 1.28, ry * 1.18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp luminous cyan aerodynamic dome shell
    const shellGrad = ctx.createRadialGradient(
      leaderX - rx * 0.18,
      leaderMidY - ry * 0.22,
      rx * 0.15,
      leaderX,
      leaderMidY,
      Math.max(rx, ry),
    );
    shellGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.04 * strength).toFixed(3)})`);
    shellGrad.addColorStop(0.68, `rgba(103, 232, 249, ${(0.16 * strength).toFixed(3)})`);
    shellGrad.addColorStop(0.92, `rgba(165, 243, 252, ${(0.44 * strength).toFixed(3)})`);
    shellGrad.addColorStop(1, `rgba(224, 252, 255, ${(0.64 * strength).toFixed(3)})`);
    ctx.fillStyle = shellGrad;
    ctx.beginPath();
    ctx.ellipse(leaderX, leaderMidY, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Luminous rim ring around bubble
    ctx.strokeStyle = `rgba(207, 250, 254, ${(0.86 * strength).toFixed(3)})`;
    ctx.lineWidth = Math.min(3.5, Math.max(1.8, rx * 0.055));
    ctx.shadowColor = 'rgba(34, 211, 238, 0.85)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.ellipse(leaderX, leaderMidY, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Anime glass-bubble specular crescent highlight at upper arch
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.76 * strength).toFixed(3)})`;
    ctx.lineWidth = Math.min(3.0, Math.max(1.6, rx * 0.048));
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(leaderX, leaderMidY, rx * 0.88, ry * 0.88, 0, -Math.PI * 0.78, -Math.PI * 0.24);
    ctx.stroke();

    // 2. Sweeping translucent cyan wind ribbons / streamlines flowing back toward the player
    const ribbons = [
      { f: -0.95, w: 14, yOff: 0.14, curveBias: -28 },
      { f: -0.52, w: 10, yOff: 0.28, curveBias: -14 },
      { f: 0.0, w: 8, yOff: 0.36, curveBias: 0 },
      { f: 0.52, w: 10, yOff: 0.26, curveBias: 16 },
      { f: 0.95, w: 13, yOff: 0.14, curveBias: 28 },
    ];

    for (let i = 0; i < ribbons.length; i++) {
      const rb = ribbons[i];
      const wave1 = Math.sin(nowSec * 6.2 + i * 1.45) * 7;
      const wave2 = Math.cos(nowSec * 5.4 + i * 1.9) * 9;

      const sx = leaderX + rb.f * rx * 0.86;
      const sy = leaderMidY + rb.yOff * ry;
      const ex = playerCx + rb.f * playerShoulderW * 1.18 + wave2 * 0.45;
      const ey = playerY - (1 - Math.abs(rb.f)) * 32 + Math.abs(rb.f) * 24;
      const c1x = sx + rb.curveBias * 0.4 + wave1;
      const c1y = sy + (ey - sy) * 0.34;
      const c2x = (sx + ex) * 0.52 + rb.curveBias + wave2;
      const c2y = sy + (ey - sy) * 0.7;

      // Soft translucent cyan ribbon body
      const rGrad = ctx.createLinearGradient(sx, sy, ex, ey);
      rGrad.addColorStop(0, `rgba(165, 243, 252, ${(0.56 * strength).toFixed(3)})`);
      rGrad.addColorStop(0.55, `rgba(56, 224, 248, ${(0.36 * strength).toFixed(3)})`);
      rGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.strokeStyle = rGrad;
      ctx.lineWidth = rb.w * (0.75 + strength * 0.35);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
      ctx.stroke();

      // Animated bright white-aqua core streamline gliding backward along the ribbon
      const coreGrad = ctx.createLinearGradient(sx, sy, ex, ey);
      coreGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.88 * strength).toFixed(3)})`);
      coreGrad.addColorStop(0.65, `rgba(165, 243, 252, ${(0.64 * strength).toFixed(3)})`);
      coreGrad.addColorStop(1, 'rgba(224, 242, 254, 0)');
      ctx.strokeStyle = coreGrad;
      ctx.lineWidth = Math.max(2, rb.w * 0.24);
      ctx.setLineDash([42, 28]);
      ctx.lineDashOffset = -(nowSec * 240 + i * 31);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
      ctx.stroke();
    }

    // 3. Crisp translucent cyan diegetic badge above the slipstream dome
    if (draftingPct >= 18) {
      const savePct = Math.round(Math.min(35, draftingPct * 0.36));
      const tag = `💨 破風尾流 -${savePct}%`;
      ctx.setLineDash([]);
      ctx.font = '900 12px "Noto Sans TC", sans-serif';
      const tw = ctx.measureText(tag).width + 18;
      const th = 22;
      const bx = Math.max(12, Math.min(this.width - tw - 12, leaderX - tw / 2));
      const by = Math.max(76, leaderMidY - ry - 30);
      ctx.fillStyle = 'rgba(8, 51, 68, 0.76)';
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.92)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, th, 999);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, bx + tw / 2, by + th / 2 + 0.5);
    }

    ctx.restore();
  }

  /**
   * Floating Sunlit Light Motes & Sweeping Anime Airflow Ribbons (飄落光斑／氣流絲帶)
   * Enhances the fresh Makoto Shinkai / Yowamushi Pedal sunlit outdoor cycling atmosphere.
   */
  private drawFloatingMotesAndRibbons(nowSec: number, isTitle: boolean, speedKmh: number): void {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.save();

    // 1. Drifting translucent sunlit bokeh motes (飄落光斑)
    const moteCount = isTitle ? 18 : 12;
    for (let i = 0; i < moteCount; i++) {
      const seed = i * 37.3;
      const speedX = 18 + (i % 4) * 9 + speedKmh * 0.35;
      const speedY = 12 + (i % 3) * 6;
      const mx = ((seed * 41 + nowSec * speedX) % (w + 60)) - 30;
      const my = ((seed * 23 + nowSec * speedY + Math.sin(nowSec * 1.4 + i) * 16) % (h * 0.78));
      const r = (isTitle ? 5.5 : 4.0) + (i % 4) * 2.4;
      const pulse = 0.45 + 0.55 * Math.sin(nowSec * 2.3 + i * 1.9);

      const grad = ctx.createRadialGradient(mx, my, 0, mx, my, r);
      grad.addColorStop(0, `rgba(255, 253, 230, ${(0.72 * pulse).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(254, 240, 138, ${(0.32 * pulse).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(mx, my, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Sweeping airy translucent cyan-white airflow ribbons (氣流絲帶)
    const ribbonCount = isTitle ? 4 : 3;
    ctx.lineCap = 'round';
    for (let r = 0; r < ribbonCount; r++) {
      const cycle = ((nowSec * (isTitle ? 0.24 : 0.36) + r * 0.31) % 1);
      const startX = -w * 0.2 + cycle * (w * 1.35);
      const baseY = h * (0.16 + r * 0.14) + Math.sin(nowSec * 1.8 + r * 2.1) * 18;
      const len = w * (0.22 + (r % 2) * 0.1);
      const alpha = Math.sin(cycle * Math.PI) * (isTitle ? 0.42 : 0.28);

      const rGrad = ctx.createLinearGradient(startX - len, baseY, startX, baseY);
      rGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      rGrad.addColorStop(0.5, `rgba(224, 247, 255, ${alpha.toFixed(3)})`);
      rGrad.addColorStop(0.85, `rgba(255, 255, 255, ${(alpha * 1.25).toFixed(3)})`);
      rGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

      ctx.strokeStyle = rGrad;
      ctx.lineWidth = isTitle ? 3.2 - r * 0.3 : 2.2;
      ctx.beginPath();
      ctx.moveTo(startX - len, baseY + Math.sin(nowSec * 3 + r) * 10);
      ctx.bezierCurveTo(
        startX - len * 0.66,
        baseY - 16,
        startX - len * 0.33,
        baseY + 16,
        startX,
        baseY - 6,
      );
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawSmashedDebris(debris: SmashedDebris[]): void {
    const img = this.images['obstacle_cone'];
    if (!img || !img.complete || img.naturalWidth === 0) return;
    const ctx = this.ctx;
    ctx.save();
    for (const d of debris) {
      const px = d.x * this.width;
      const py = d.y * this.height;
      const size = Math.min(this.width, this.height) * 0.11 * d.scale;
      const w = size * (img.naturalWidth / img.naturalHeight);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, d.life / d.maxLife));
      ctx.translate(px, py);
      ctx.rotate(d.rot);
      // Impact golden star burst behind flying cone
      ctx.fillStyle = 'rgba(255, 224, 77, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(img, -w / 2, -size / 2, w, size);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawAsphaltMarking(
    p1: ProjectedPoint,
    p2: ProjectedPoint,
    kind: 'slow' | 'bike',
    isNight: boolean,
  ): void {
    const ctx = this.ctx;
    const midY = (p1.screenY + p2.screenY) * 0.5;
    const midX = (p1.screenX + p2.screenX) * 0.5 + (p1.screenW + p2.screenW) * 0.26;
    const h = Math.max(4, p1.screenY - p2.screenY);
    const w = p1.screenW * 0.28;
    if (w < 14 || h < 2.5) return;

    ctx.save();
    ctx.translate(midX, midY);
    ctx.scale(1, Math.min(0.65, (h / w) * 1.8));
    ctx.fillStyle = kind === 'slow'
      ? isNight ? 'rgba(253, 224, 71, 0.72)' : 'rgba(255, 255, 255, 0.84)'
      : 'rgba(255, 255, 255, 0.86)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (kind === 'slow') {
      ctx.font = `900 ${Math.round(w * 0.92)}px "Noto Sans TC", sans-serif`;
      ctx.fillText('慢', 0, 0);
    } else {
      ctx.font = `900 ${Math.round(w * 0.62)}px "Noto Sans TC", sans-serif`;
      ctx.fillText('▲ 單車', 0, 0);
    }
    ctx.restore();
  }

  private drawRoadsideRail(
    p1: ProjectedPoint,
    p2: ProjectedPoint,
    side: -1 | 1,
    railType: 'steel' | 'red_white' | 'lake' | 'seawall' | 'bridge',
    alt: boolean,
    segIdx: number,
  ): void {
    const ctx = this.ctx;
    const offset = railType === 'bridge' ? 1.05 : 1.1;
    const x1 = p1.screenX + side * p1.screenW * offset;
    const x2 = p2.screenX + side * p2.screenW * offset;
    const h1 = p1.screenW * (railType === 'seawall' ? 0.15 : railType === 'bridge' ? 0.22 : railType === 'red_white' ? 0.175 : 0.14);
    const h2 = p2.screenW * (railType === 'seawall' ? 0.15 : railType === 'bridge' ? 0.22 : railType === 'red_white' ? 0.175 : 0.14);
    if (h1 < 1.5) return;

    // Supporting vertical posts every 2 segments
    if (segIdx % 2 === 0 && h1 > 3) {
      const pw = Math.max(2, p1.screenW * 0.032);
      ctx.fillStyle = railType === 'lake' ? '#78350f' : railType === 'red_white' ? '#cbd5e1' : railType === 'bridge' ? '#1e293b' : '#475569';
      ctx.fillRect(x1 - pw / 2, p1.screenY - h1 * 0.92, pw, h1 * 0.92);
      if (railType === 'red_white' && h1 > 8) {
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1;
        ctx.strokeRect(x1 - pw / 2, p1.screenY - h1 * 0.92, pw, h1 * 0.92);
      }
    }

    // Dark lower corrugated rail shadow band for crisp 3D depth
    this.drawPolygon(
      x1, p1.screenY - h1 * 0.42,
      x1, p1.screenY - h1 * 0.66,
      x2, p2.screenY - h2 * 0.66,
      x2, p2.screenY - h2 * 0.42,
      railType === 'red_white' ? '#475569' : '#334155',
    );

    // Glossy sunlit top rail band (Taiwanese red-and-white striped guardrail!)
    let railCol = '#f8fafc';
    if (railType === 'red_white') {
      const redStripe = Math.floor(segIdx / 2) % 2 === 0;
      railCol = redStripe ? '#dc2626' : '#f8fafc';
    } else if (railType === 'lake') railCol = alt ? '#ffffff' : '#e2e8f0';
    else if (railType === 'seawall') railCol = alt ? '#e2e8f0' : '#cbd5e1';
    else if (railType === 'bridge') railCol = alt ? '#ef4444' : '#ffffff';
    else railCol = alt ? '#f8fafc' : '#cbd5e1';

    this.drawPolygon(
      x1, p1.screenY - h1 * 0.62,
      x1, p1.screenY - h1,
      x2, p2.screenY - h2,
      x2, p2.screenY - h2 * 0.62,
      railCol,
    );

    // Subtle crisp top highlight edge on red-white guardrail
    if (railType === 'red_white' && h1 > 5) {
      this.drawPolygon(
        x1, p1.screenY - h1 * 0.94,
        x1, p1.screenY - h1,
        x2, p2.screenY - h2,
        x2, p2.screenY - h2 * 0.94,
        'rgba(255, 255, 255, 0.45)',
      );
    }
  }

  private drawClippedImage(
    img: HTMLImageElement,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    clipY: number,
  ): void {
    if (dy >= clipY || dh <= 1 || dw <= 1) return;
    const visibleH = Math.min(dh, clipY - dy);
    const srcH = img.naturalHeight * (visibleH / dh);
    this.ctx.drawImage(img, 0, 0, img.naturalWidth, srcH, dx, dy, dw, visibleH);
  }

  private getFoliageSource(key: string, isNight: boolean): HTMLImageElement | HTMLCanvasElement | null {
    const img = this.images[key];
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    if (!isNight) return img;
    let cached = this.nightSpriteCache.get(key);
    if (!cached) {
      cached = document.createElement('canvas');
      cached.width = img.naturalWidth;
      cached.height = img.naturalHeight;
      const cctx = cached.getContext('2d');
      if (cctx) {
        cctx.drawImage(img, 0, 0);
        cctx.globalCompositeOperation = 'source-atop';
        cctx.fillStyle = 'rgba(10, 26, 52, 0.56)';
        cctx.fillRect(0, 0, cached.width, cached.height);
        cctx.globalCompositeOperation = 'source-over';
      }
      this.nightSpriteCache.set(key, cached);
    }
    return cached;
  }

  private drawClippedSprite(
    src: HTMLImageElement | HTMLCanvasElement,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    clipY: number,
    flipX = false,
  ): void {
    if (dy >= clipY || dh <= 1 || dw <= 1) return;
    const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
    const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
    if (sw <= 0 || sh <= 0) return;
    const visibleH = Math.min(dh, clipY - dy);
    const srcH = sh * (visibleH / dh);
    if (!flipX) {
      this.ctx.drawImage(src, 0, 0, sw, srcH, dx, dy, dw, visibleH);
    } else {
      this.ctx.save();
      this.ctx.translate(dx + dw, dy);
      this.ctx.scale(-1, 1);
      this.ctx.drawImage(src, 0, 0, sw, srcH, 0, 0, dw, visibleH);
      this.ctx.restore();
    }
  }

  private drawGantryArch(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    isFinish: boolean,
    clipY: number,
  ): void {
    if (groundY <= 0 || roadScale < 16) return;
    const ctx = this.ctx;
    const archH = roadScale * 1.18;
    const topY = groundY - archH;
    if (topY >= clipY) return;

    const pillarW = Math.max(5, roadScale * 0.15);
    const leftX = cx - roadScale * 1.14;
    const rightX = cx + roadScale * 1.14 - pillarW;
    const bottomY = Math.min(groundY, clipY);

    ctx.save();
    // Glossy 3D arcade pillars with sunlit inner highlight
    const pillarBase = isFinish ? '#dc2626' : '#2563eb';
    const pillarHi = isFinish ? '#f87171' : '#60a5fa';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.8, roadScale * 0.018);

    for (const px of [leftX, rightX]) {
      ctx.fillStyle = pillarBase;
      ctx.fillRect(px, topY, pillarW, bottomY - topY);
      ctx.fillStyle = pillarHi;
      ctx.fillRect(px + pillarW * 0.18, topY, pillarW * 0.28, bottomY - topY);
      ctx.strokeRect(px, topY, pillarW, bottomY - topY);
    }

    const bannerH = roadScale * 0.3;
    const bx = leftX - pillarW * 0.25;
    const bw = rightX - leftX + pillarW * 1.5;
    if (topY + bannerH < clipY) {
      // Glossy sunlit banner plate
      const bGrad = ctx.createLinearGradient(bx, topY, bx, topY + bannerH);
      if (isFinish) {
        bGrad.addColorStop(0, '#fff380');
        bGrad.addColorStop(0.5, '#ffd426');
        bGrad.addColorStop(1, '#f59e0b');
      } else {
        bGrad.addColorStop(0, '#4ade80');
        bGrad.addColorStop(0.5, '#16a34a');
        bGrad.addColorStop(1, '#15803d');
      }
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.roundRect(bx, topY, bw, bannerH, Math.max(3, bannerH * 0.18));
      ctx.fill();
      ctx.stroke();

      // Glossy top specular strip
      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.fillRect(bx + 3, topY + 2, bw - 6, bannerH * 0.32);

      if (bannerH > 14 && label) {
        ctx.fillStyle = isFinish ? '#0f172a' : '#ffffff';
        ctx.font = `900 ${Math.round(bannerH * 0.54)}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (!isFinish) {
          ctx.lineWidth = Math.max(2, bannerH * 0.08);
          ctx.strokeStyle = '#0f172a';
          ctx.strokeText(label, cx, topY + bannerH * 0.53);
        }
        ctx.fillText(label, cx, topY + bannerH * 0.53);
      }
    }
    ctx.restore();
  }

  // Iconic 武嶺 標高3275公尺 Traditional Upturned-Eaves Marble Archway (傳統飛簷大理石牌樓)
  private drawWulingSummit(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    subLabel: string,
    clipY: number,
  ): void {
    if (groundY <= 0 || roadScale < 14) return;
    const ctx = this.ctx;
    const archH = roadScale * 1.44;
    const topY = groundY - archH;
    if (topY >= clipY) return;

    const pillarW = Math.max(6, roadScale * 0.16);
    const leftX = cx - roadScale * 1.18;
    const rightX = cx + roadScale * 1.18 - pillarW;
    const bottomY = Math.min(groundY, clipY);

    ctx.save();
    // 1. White-grey veined marble pillars with carved stone base plinths
    const marbleGrad = ctx.createLinearGradient(leftX, topY, leftX + pillarW, topY);
    marbleGrad.addColorStop(0, '#f8fafc');
    marbleGrad.addColorStop(0.5, '#e2e8f0');
    marbleGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = marbleGrad;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.5, roadScale * 0.018);

    for (const px of [leftX, rightX]) {
      // Main marble column
      ctx.fillRect(px, topY + archH * 0.2, pillarW, Math.max(0, bottomY - (topY + archH * 0.2)));
      ctx.strokeRect(px, topY + archH * 0.2, pillarW, Math.max(0, bottomY - (topY + archH * 0.2)));
      // Carved stone plinth at base
      const plinthH = Math.min(roadScale * 0.22, Math.max(0, bottomY - (groundY - roadScale * 0.22)));
      if (plinthH > 2) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(px - pillarW * 0.16, groundY - plinthH, pillarW * 1.32, plinthH);
        ctx.strokeRect(px - pillarW * 0.16, groundY - plinthH, pillarW * 1.32, plinthH);
        ctx.fillStyle = marbleGrad;
      }
    }

    // 2. Double-tiered traditional curved upturned-eaves roof (傳統飛簷屋頂)
    const spanW = rightX - leftX + pillarW * 1.5;
    const roofH = roadScale * 0.28;
    const boardH = roadScale * 0.36;
    if (topY + roofH + boardH < clipY) {
      // Lower wide upturned eaves
      ctx.fillStyle = '#991b1b';
      ctx.strokeStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.62, topY + roofH * 0.82); // upturned left tip
      ctx.quadraticCurveTo(cx - spanW * 0.3, topY + roofH * 1.04, cx, topY + roofH * 0.28);
      ctx.quadraticCurveTo(cx + spanW * 0.3, topY + roofH * 1.04, cx + spanW * 0.62, topY + roofH * 0.82); // upturned right tip
      ctx.lineTo(cx + spanW * 0.54, topY + roofH * 1.08);
      ctx.lineTo(cx - spanW * 0.54, topY + roofH * 1.08);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Upper central ridge cap with golden roof trim
      ctx.fillStyle = '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.36, topY + roofH * 0.42);
      ctx.quadraticCurveTo(cx, topY - roofH * 0.24, cx + spanW * 0.36, topY + roofH * 0.42);
      ctx.lineTo(cx + spanW * 0.3, topY + roofH * 0.62);
      ctx.lineTo(cx - spanW * 0.3, topY + roofH * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(1.4, roadScale * 0.016);
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.34, topY + roofH * 0.42);
      ctx.quadraticCurveTo(cx, topY - roofH * 0.22, cx + spanW * 0.34, topY + roofH * 0.42);
      ctx.stroke();

      // 3. Marble & dark-stone 武嶺 標高3275公尺 central plaque
      const boardY = topY + roofH * 1.08;
      ctx.fillStyle = '#f1f5f9';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1.5, roadScale * 0.018);
      ctx.fillRect(cx - spanW * 0.48, boardY, spanW * 0.96, boardH);
      ctx.strokeRect(cx - spanW * 0.48, boardY, spanW * 0.96, boardH);

      // Inner framed dark marble nameplate
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(cx - spanW * 0.43, boardY + boardH * 0.1, spanW * 0.86, boardH * 0.8);
      ctx.strokeStyle = '#facc15';
      ctx.strokeRect(cx - spanW * 0.43, boardY + boardH * 0.1, spanW * 0.86, boardH * 0.8);

      if (boardH > 14) {
        ctx.fillStyle = '#fef08a';
        ctx.font = `900 ${Math.round(boardH * 0.44)}px "DFKai-SB", "BiauKai", "Noto Serif TC", "Noto Sans TC", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx, boardY + boardH * 0.37);
        if (subLabel && boardH > 22) {
          ctx.fillStyle = '#ffffff';
          ctx.font = `800 ${Math.round(boardH * 0.24)}px "Noto Sans TC", sans-serif`;
          ctx.fillText(subLabel, cx, boardY + boardH * 0.74);
        }
      }
    }
    ctx.restore();
  }

  // Iconic 埔里「台灣地理中心碑」Stone Monument with Vertical Red Calligraphy Characters
  private drawGeoCenterMonument(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    clipY: number,
  ): void {
    const h = roadScale * 1.18;
    if (h < 14 || groundY - h >= clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const baseW = h * 0.42;
    const topW = h * 0.22;
    // Stepped stone pedestal
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.2, h * 0.018);
    ctx.fillRect(cx - baseW * 0.72, groundY - h * 0.14, baseW * 1.44, h * 0.14);
    ctx.strokeRect(cx - baseW * 0.72, groundY - h * 0.14, baseW * 1.44, h * 0.14);

    // Tapered pale-grey granite monument stele
    const steleGrad = ctx.createLinearGradient(cx - baseW / 2, groundY - h, cx + baseW / 2, groundY - h);
    steleGrad.addColorStop(0, '#f8fafc');
    steleGrad.addColorStop(0.55, '#e2e8f0');
    steleGrad.addColorStop(1, '#cbd5e1');
    ctx.fillStyle = steleGrad;
    ctx.beginPath();
    ctx.moveTo(cx - baseW / 2, groundY - h * 0.14);
    ctx.lineTo(cx + baseW / 2, groundY - h * 0.14);
    ctx.lineTo(cx + topW / 2, groundY - h * 0.94);
    ctx.lineTo(cx, groundY - h);
    ctx.lineTo(cx - topW / 2, groundY - h * 0.94);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Vertical red calligraphy characters: 台灣地理中心碑
    if (h > 36) {
      const chars = label.split('');
      const fontSize = Math.max(8, Math.min(16, Math.round((h * 0.68) / Math.max(1, chars.length))));
      ctx.font = `900 ${fontSize}px "DFKai-SB", "BiauKai", "Noto Serif TC", "Noto Sans TC", serif`;
      ctx.fillStyle = '#dc2626';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const startY = groundY - h * 0.84;
      const stepY = (h * 0.64) / Math.max(1, chars.length);
      chars.forEach((ch, idx) => {
        ctx.fillText(ch, cx, startY + idx * stepY);
      });
    }
    ctx.restore();
  }

  // Iconic 139縣道 鳳山寺 Traditional Temple Finish (傳統紅瓦飛簷・剪黏龍鳳・鳳山寺匾額)
  private drawFengshanTemple(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    clipY: number,
  ): void {
    if (groundY <= 0 || roadScale < 14) return;
    const ctx = this.ctx;
    const archH = roadScale * 1.5;
    const topY = groundY - archH;
    if (topY >= clipY) return;

    const pillarW = Math.max(6, roadScale * 0.16);
    const leftX = cx - roadScale * 1.2;
    const rightX = cx + roadScale * 1.2 - pillarW;
    const bottomY = Math.min(groundY, clipY);

    ctx.save();
    // 1. Vermilion red temple pillars with stone drum bases & hanging red lanterns
    ctx.fillStyle = '#b91c1c';
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = Math.max(1.5, roadScale * 0.018);
    for (const px of [leftX, rightX]) {
      ctx.fillRect(px, topY + archH * 0.25, pillarW, Math.max(0, bottomY - (topY + archH * 0.25)));
      ctx.strokeRect(px, topY + archH * 0.25, pillarW, Math.max(0, bottomY - (topY + archH * 0.25)));
      // Gold decorative trim band
      ctx.fillStyle = '#facc15';
      ctx.fillRect(px, topY + archH * 0.34, pillarW, Math.max(2, roadScale * 0.04));
      ctx.fillStyle = '#b91c1c';
    }

    const spanW = rightX - leftX + pillarW * 1.5;
    const roofH = roadScale * 0.34;
    const boardH = roadScale * 0.32;
    if (topY + roofH + boardH < clipY) {
      // 2. Traditional upturned orange-red ceramic tile roof (傳統紅瓦飛簷)
      const roofGrad = ctx.createLinearGradient(cx, topY, cx, topY + roofH);
      roofGrad.addColorStop(0, '#ea580c');
      roofGrad.addColorStop(0.55, '#dc2626');
      roofGrad.addColorStop(1, '#991b1b');
      ctx.fillStyle = roofGrad;
      ctx.strokeStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.62, topY + roofH * 0.72); // upturned swallowtail eave left
      ctx.quadraticCurveTo(cx - spanW * 0.28, topY + roofH * 0.98, cx, topY + roofH * 0.22);
      ctx.quadraticCurveTo(cx + spanW * 0.28, topY + roofH * 0.98, cx + spanW * 0.62, topY + roofH * 0.72); // upturned swallowtail eave right
      ctx.lineTo(cx + spanW * 0.54, topY + roofH * 1.06);
      ctx.lineTo(cx - spanW * 0.54, topY + roofH * 1.06);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Colorful Jiannian Dragon-Phoenix ceramic ridge crest (剪黏龍鳳脊飾)
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(2, roadScale * 0.032);
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.34, topY + roofH * 0.42);
      ctx.quadraticCurveTo(cx, topY + roofH * 0.05, cx + spanW * 0.34, topY + roofH * 0.42);
      ctx.stroke();
      // Flaming pearl + twin dragon/phoenix color accents on ridge
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cx, topY + roofH * 0.14, Math.max(3, roadScale * 0.06), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(cx - spanW * 0.18, topY + roofH * 0.28, Math.max(2.5, roadScale * 0.045), 0, Math.PI * 2);
      ctx.arc(cx + spanW * 0.18, topY + roofH * 0.28, Math.max(2.5, roadScale * 0.045), 0, Math.PI * 2);
      ctx.fill();

      // Hanging glowing red temple lanterns under eaves
      for (const side of [-1, 1]) {
        const lx = cx + side * spanW * 0.38;
        const ly = topY + roofH * 1.24;
        const lr = Math.max(3, roadScale * 0.075);
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(lx, ly, lr, lr * 1.15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 3. Ornate gold-framed 「鳳山寺」 calligraphy plaque
      const boardY = topY + roofH * 1.04;
      ctx.fillStyle = '#450a0a';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(2, roadScale * 0.025);
      ctx.fillRect(cx - spanW * 0.34, boardY, spanW * 0.68, boardH);
      ctx.strokeRect(cx - spanW * 0.34, boardY, spanW * 0.68, boardH);

      if (boardH > 12) {
        ctx.fillStyle = '#fef08a';
        ctx.font = `900 ${Math.round(boardH * 0.62)}px "DFKai-SB", "BiauKai", "Noto Serif TC", "Noto Sans TC", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx, boardY + boardH * 0.54);
      }
    }
    ctx.restore();
  }

  // 139縣道 Roadside Specialty Cycling Cafe with Wooden Awning & Patio Umbrella Tables
  private drawCyclingCafe(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    subLabel: string,
    clipY: number,
  ): void {
    const h = roadScale * 1.02;
    if (h < 14 || groundY - h >= clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const w = h * 1.48;
    const bx = cx - w / 2;
    const by = groundY - h;

    // Warm timber-and-cream modern cafe cabin
    ctx.fillStyle = '#fffbeb';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = Math.max(1.4, h * 0.022);
    ctx.fillRect(bx, by + h * 0.28, w, h * 0.72);
    ctx.strokeRect(bx, by + h * 0.28, w, h * 0.72);

    // Warm glass window glow
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(bx + w * 0.1, by + h * 0.48, w * 0.46, h * 0.34);
    ctx.strokeRect(bx + w * 0.1, by + h * 0.48, w * 0.46, h * 0.34);

    // Slanted dark-wood cafe roof awning
    ctx.fillStyle = '#78350f';
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.08, by + h * 0.32);
    ctx.lineTo(bx + w * 0.06, by + h * 0.14);
    ctx.lineTo(bx + w * 0.94, by + h * 0.14);
    ctx.lineTo(bx + w * 1.08, by + h * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Outdoor patio umbrella & table on the right side of the cafe
    const umbX = bx + w * 0.78;
    const umbTopY = groundY - h * 0.48;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(1.5, h * 0.03);
    ctx.beginPath();
    ctx.moveTo(umbX, groundY);
    ctx.lineTo(umbX, umbTopY);
    ctx.stroke();
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(umbX, umbTopY + h * 0.04, h * 0.22, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cafe wooden signboard on roof
    if (h > 26) {
      const signW = w * 0.88;
      const signH = h * 0.24;
      const sy = by + h * 0.02;
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = Math.max(1.4, h * 0.02);
      ctx.beginPath();
      ctx.roundRect(cx - signW / 2, sy, signW, signH, 5);
      ctx.fill();
      ctx.stroke();

      const fontSize = Math.max(8, Math.min(14, Math.round(signH * 0.56)));
      ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`☕ ${label}`, cx, sy + signH * 0.52);
      if (subLabel && h > 56) {
        ctx.font = `800 ${Math.max(8, fontSize - 2)}px "Noto Sans TC", sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.strokeText(subLabel, cx, sy - 8);
        ctx.fillText(subLabel, cx, sy - 8);
      }
    }
    ctx.restore();
  }

  // Iconic 風櫃嘴涼亭 Summit Pavilion
  private drawFengguizuiPavilion(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    clipY: number,
  ): void {
    if (groundY <= 0 || roadScale < 14) return;
    const ctx = this.ctx;
    const archH = roadScale * 1.24;
    const topY = groundY - archH;
    if (topY >= clipY) return;

    const pillarW = Math.max(4, roadScale * 0.13);
    const leftX = cx - roadScale * 1.15;
    const rightX = cx + roadScale * 1.15 - pillarW;
    const bottomY = Math.min(groundY, clipY);

    ctx.save();
    // Red pavilion pillars
    ctx.fillStyle = '#b91c1c';
    ctx.strokeStyle = '#162238';
    ctx.lineWidth = Math.max(1.5, roadScale * 0.015);
    ctx.fillRect(leftX, topY + archH * 0.2, pillarW, bottomY - (topY + archH * 0.2));
    ctx.strokeRect(leftX, topY + archH * 0.2, pillarW, bottomY - (topY + archH * 0.2));
    ctx.fillRect(rightX, topY + archH * 0.2, pillarW, bottomY - (topY + archH * 0.2));
    ctx.strokeRect(rightX, topY + archH * 0.2, pillarW, bottomY - (topY + archH * 0.2));

    // Curved traditional orange-red pavilion roof
    const spanW = rightX - leftX + pillarW * 1.5;
    const roofH = roadScale * 0.24;
    const boardH = roadScale * 0.28;
    if (topY + roofH + boardH < clipY) {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(cx - spanW * 0.58, topY + roofH);
      ctx.quadraticCurveTo(cx, topY - roofH * 0.35, cx + spanW * 0.58, topY + roofH);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cream & emerald signboard
      ctx.fillStyle = '#14532d';
      ctx.fillRect(cx - spanW * 0.46, topY + roofH, spanW * 0.92, boardH);
      ctx.strokeStyle = '#ffd426';
      ctx.strokeRect(cx - spanW * 0.46, topY + roofH, spanW * 0.92, boardH);

      if (boardH > 14) {
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.round(boardH * 0.54)}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, cx, topY + roofH + boardH * 0.52);
      }
    }
    ctx.restore();
  }

  // Authentic Taiwan Highway Milepost Sign (藍底省道盾牌 or 白底黑框縣道牌 + 綠底里程牌)
  private drawTaiwanMilepost(
    cx: number,
    groundY: number,
    roadScale: number,
    highwayType: HighwayType,
    highwayCode: string,
    kmLabel: string,
    elevLabel: string | undefined,
    clipY: number,
  ): void {
    const h = roadScale * 0.58;
    const w = roadScale * 0.3;
    const topY = groundY - h;
    if (topY >= clipY || h < 10) return;

    const ctx = this.ctx;
    ctx.save();

    // Galvanized steel post
    const postW = Math.max(2, w * 0.18);
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1;
    const postTop = topY + h * 0.42;
    const postH = Math.min(h * 0.58, clipY - postTop);
    if (postH > 0) {
      ctx.fillRect(cx - postW / 2, postTop, postW, postH);
    }

    const shieldH = h * 0.38;
    const shieldW = w * 0.96;

    if (highwayType === 'provincial') {
      // Classic Taiwan Provincial Highway (省道) inverted blue shield
      ctx.fillStyle = '#1d4ed8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, w * 0.06);
      ctx.beginPath();
      ctx.moveTo(cx - shieldW * 0.48, topY);
      ctx.lineTo(cx + shieldW * 0.48, topY);
      ctx.lineTo(cx + shieldW * 0.44, topY + shieldH * 0.62);
      ctx.lineTo(cx, topY + shieldH);
      ctx.lineTo(cx - shieldW * 0.44, topY + shieldH * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (w > 20) {
        ctx.fillStyle = '#ffffff';
        const fontSize = Math.max(8, Math.round(shieldH * (highwayCode.length >= 3 ? 0.36 : 0.46)));
        ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(highwayCode, cx, topY + shieldH * 0.44);
      }
    } else {
      // Classic Taiwan County/Township Road (縣道) white square sign with black border
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(1.4, w * 0.07);
      ctx.beginPath();
      ctx.roundRect(cx - shieldW * 0.48, topY, shieldW * 0.96, shieldH * 0.92, Math.max(2, w * 0.1));
      ctx.fill();
      ctx.stroke();

      if (w > 20) {
        ctx.fillStyle = '#0f172a';
        const fontSize = Math.max(8, Math.round(shieldH * 0.46));
        ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(highwayCode, cx, topY + shieldH * 0.47);
      }
    }

    // Kilometer / Route marker plate directly below shield
    const kmTop = topY + shieldH + Math.max(1, h * 0.03);
    const kmH = h * (highwayType === 'county' ? 0.3 : 0.24);
    if (kmTop + kmH < clipY) {
      if (highwayType === 'county') {
        // Authentic Taiwanese county road stacked white square sign (e.g. 139 / 39)
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1.2, w * 0.06);
        ctx.beginPath();
        ctx.roundRect(cx - shieldW * 0.48, kmTop, shieldW * 0.96, kmH, Math.max(2, w * 0.08));
        ctx.fill();
        ctx.stroke();

        if (w > 20) {
          ctx.fillStyle = '#0f172a';
          ctx.font = `900 ${Math.max(8, Math.round(kmH * 0.56))}px "ArcadeDisplay", "Noto Sans TC", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(kmLabel.replace(/\.0K$/, ''), cx, kmTop + kmH * 0.54);
        }
      } else {
        ctx.fillStyle = '#15803d';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(1, w * 0.05);
        ctx.fillRect(cx - shieldW * 0.46, kmTop, shieldW * 0.92, kmH);
        ctx.strokeRect(cx - shieldW * 0.46, kmTop, shieldW * 0.92, kmH);

        if (w > 22) {
          ctx.fillStyle = '#ffffff';
          ctx.font = `900 ${Math.max(8, Math.round(kmH * 0.62))}px "ArcadeDisplay", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(kmLabel, cx, kmTop + kmH * 0.54);
        }
      }
    }

    // Optional altitude badge for mountain routes (武嶺 / 風櫃嘴)
    if (elevLabel && w > 28) {
      const elTop = kmTop + kmH + Math.max(1, h * 0.02);
      const elH = h * 0.18;
      if (elTop + elH < clipY) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx - shieldW * 0.44, elTop, shieldW * 0.88, elH);
        ctx.fillStyle = '#fde047';
        ctx.font = `800 ${Math.max(7, Math.round(elH * 0.68))}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(elevLabel, cx, elTop + elH * 0.54);
      }
    }

    ctx.restore();
  }

  // Taiwan yellow diamond curve warning sign (彎道警告標誌)
  private drawCurveWarningSign(cx: number, groundY: number, roadScale: number, turnRight: boolean, clipY: number): void {
    const h = roadScale * 0.46;
    const topY = groundY - h;
    if (topY >= clipY || h < 10) return;

    const ctx = this.ctx;
    const r = h * 0.25;
    const cy = topY + r;
    ctx.save();

    // Post
    ctx.fillStyle = '#94a3b8';
    const postH = Math.min(h - r, clipY - cy);
    if (postH > 0) ctx.fillRect(cx - r * 0.14, cy, r * 0.28, postH);

    // Yellow diamond
    if (cy + r < clipY) {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(1.2, r * 0.14);
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Bent arrow
      if (r > 7) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1.5, r * 0.2);
        ctx.beginPath();
        ctx.moveTo(cx, cy + r * 0.45);
        ctx.lineTo(cx, cy - r * 0.05);
        ctx.lineTo(cx + (turnRight ? r * 0.42 : -r * 0.42), cy - r * 0.35);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 139縣道 Lush Green Tunnel (綠色隧道) overhead tree canopy
  private drawGreenTunnelArch(
    cx: number,
    groundY: number,
    roadScale: number,
    segIdx: number,
    isNight: boolean,
    clipY: number,
  ): void {
    if (groundY <= 0 || roadScale < 14) return;
    const archH = roadScale * 1.92;
    const topY = groundY - archH;
    if (topY >= clipY) return;

    const leftX = cx - roadScale * 1.38;
    const rightX = cx + roadScale * 1.38;

    const leftTreeKey = segIdx % 2 === 0 ? 'tree_camphor' : 'tree_banyan';
    const rightTreeKey = segIdx % 2 === 0 ? 'tree_banyan' : 'tree_camphor';
    const leftTree = this.getFoliageSource(leftTreeKey, isNight);
    const rightTree = this.getFoliageSource(rightTreeKey, isNight);
    const canopy = this.getFoliageSource('canopy_overhang', isNight);

    if (leftTree && rightTree) {
      const ctx = this.ctx;
      // Soft grounded shadows at both tunnel tree bases
      if (groundY < clipY) {
        ctx.fillStyle = isNight ? 'rgba(6, 18, 14, 0.42)' : 'rgba(20, 52, 26, 0.28)';
        ctx.beginPath();
        ctx.ellipse(leftX, groundY + roadScale * 0.015, roadScale * 0.42, Math.max(2, roadScale * 0.06), 0, 0, Math.PI * 2);
        ctx.ellipse(rightX, groundY + roadScale * 0.015, roadScale * 0.42, Math.max(2, roadScale * 0.06), 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const lsw = leftTree instanceof HTMLImageElement ? leftTree.naturalWidth : leftTree.width;
      const lsh = leftTree instanceof HTMLImageElement ? leftTree.naturalHeight : leftTree.height;
      const lh = archH * 1.04;
      const lw = lh * (lsw / Math.max(1, lsh));
      this.drawClippedSprite(leftTree, leftX - lw * 0.48, groundY - lh + lh * 0.025, lw, lh, clipY, false);

      const rsw = rightTree instanceof HTMLImageElement ? rightTree.naturalWidth : rightTree.width;
      const rsh = rightTree instanceof HTMLImageElement ? rightTree.naturalHeight : rightTree.height;
      const rh = archH * 1.02;
      const rw = rh * (rsw / Math.max(1, rsh));
      this.drawClippedSprite(rightTree, rightX - rw * 0.52, groundY - rh + rh * 0.025, rw, rh, clipY, true);

      // Arching sunlit leafy branches meeting overhead across the road
      if (canopy && topY + archH * 0.45 < clipY) {
        const bw = roadScale * 1.65;
        const bh = roadScale * 1.15;
        const by = groundY - archH * 1.02;
        this.drawClippedSprite(canopy, leftX - roadScale * 0.12, by, bw, bh, clipY, false);
        this.drawClippedSprite(canopy, rightX + roadScale * 0.12 - bw, by + roadScale * 0.04, bw, bh, clipY, true);
      }
      return;
    }

    // Fallback before images finish loading
    const ctx = this.ctx;
    const trunkW = Math.max(3, roadScale * 0.12);
    const bottomY = Math.min(groundY, clipY);
    ctx.save();
    ctx.fillStyle = isNight ? '#332419' : '#65462b';
    ctx.fillRect(leftX - trunkW / 2, topY + archH * 0.34, trunkW, Math.max(0, bottomY - (topY + archH * 0.34)));
    ctx.fillRect(rightX - trunkW / 2, topY + archH * 0.34, trunkW, Math.max(0, bottomY - (topY + archH * 0.34)));
    ctx.restore();
  }

  // Coastal Wind Turbine (風力發電風車) with spinning blades
  private drawWindTurbine(cx: number, groundY: number, roadScale: number, phase: number, clipY: number): void {
    const towerH = roadScale * 2.1;
    const topY = groundY - towerH;
    if (topY >= clipY || towerH < 18) return;

    const ctx = this.ctx;
    const baseW = Math.max(3, roadScale * 0.09);
    const topW = Math.max(1.5, roadScale * 0.035);
    const bottomY = Math.min(groundY, clipY);

    ctx.save();
    // White tapered tower
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = Math.max(1, roadScale * 0.01);
    ctx.beginPath();
    ctx.moveTo(cx - baseW / 2, bottomY);
    ctx.lineTo(cx - topW / 2, topY);
    ctx.lineTo(cx + topW / 2, topY);
    ctx.lineTo(cx + baseW / 2, bottomY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Spinning 3-blade rotor
    if (topY < clipY) {
      const bladeLen = roadScale * 0.68;
      ctx.translate(cx, topY);
      ctx.rotate(phase * 1.45);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#475569';
      for (let b = 0; b < 3; b++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.beginPath();
        ctx.moveTo(0, -topW * 0.6);
        ctx.lineTo(bladeLen, -topW * 0.25);
        ctx.lineTo(bladeLen, topW * 0.25);
        ctx.lineTo(0, topW * 0.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Red/white hub nose
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, topW * 0.9), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Tall slender Taiwan Betel-Nut Palm (檳榔樹) for 中寮山
  private drawBetelPalm(cx: number, groundY: number, roadScale: number, clipY: number): void {
    const h = roadScale * 1.65;
    const topY = groundY - h;
    if (topY >= clipY || h < 14) return;
    const ctx = this.ctx;
    const bottomY = Math.min(groundY, clipY);
    const trunkW = Math.max(2, roadScale * 0.045);

    ctx.save();
    ctx.fillStyle = '#a89f91';
    ctx.fillRect(cx - trunkW / 2, topY + h * 0.14, trunkW, Math.max(0, bottomY - (topY + h * 0.14)));

    if (topY + h * 0.2 < clipY) {
      const frondLen = roadScale * 0.34;
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = Math.max(2, roadScale * 0.045);
      ctx.lineCap = 'round';
      for (let a = -2; a <= 2; a++) {
        const ang = -Math.PI / 2 + a * 0.55;
        ctx.beginPath();
        ctx.moveTo(cx, topY + h * 0.15);
        ctx.quadraticCurveTo(
          cx + Math.cos(ang) * frondLen * 0.7,
          topY + h * 0.08,
          cx + Math.cos(ang) * frondLen,
          topY + h * 0.2 + Math.abs(a) * frondLen * 0.22,
        );
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Broad-leafed Taiwan Banana Tree (香蕉樹) for 中寮山
  private drawBananaTree(cx: number, groundY: number, roadScale: number, clipY: number): void {
    const h = roadScale * 1.05;
    const topY = groundY - h;
    if (topY >= clipY || h < 12) return;
    const ctx = this.ctx;
    const bottomY = Math.min(groundY, clipY);
    const trunkW = Math.max(3, roadScale * 0.09);

    ctx.save();
    ctx.fillStyle = '#4d7c0f';
    ctx.fillRect(cx - trunkW / 2, topY + h * 0.3, trunkW, Math.max(0, bottomY - (topY + h * 0.3)));

    if (topY + h * 0.4 < clipY) {
      const leafW = roadScale * 0.38;
      const leafH = roadScale * 0.13;
      const cy = topY + h * 0.32;
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.ellipse(cx + side * leafW * 0.55, cy - leafH * 0.3, leafW * 0.65, leafH, side * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.ellipse(cx + side * leafW * 0.45, cy - leafH * 1.1, leafW * 0.55, leafH * 0.85, -side * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Tiny golden banana bunch!
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx + trunkW * 0.6, cy + leafH * 0.7, Math.max(2, roadScale * 0.055), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Drifting Alpine Mountain Mist / Cloud Ribbons (武嶺雲海)
  private drawAlpineMist(nowSec: number, strength: number): void {
    const ctx = this.ctx;
    ctx.save();
    const horizonY = this.height * (0.5 + this.currentPitch);
    for (let i = 0; i < 6; i++) {
      const speed = 28 + i * 11;
      const w = this.width * (0.34 + (i % 3) * 0.12);
      const h = 34 + (i % 2) * 22;
      const x = ((i * 290 + nowSec * speed) % (this.width + w * 2)) - w;
      const y = horizonY - 24 + (i % 3) * 32;
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.18 + (i % 2) * 0.08) * strength})`;
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawParadeSpectators(
    cx: number,
    groundY: number,
    roadScale: number,
    segIdx: number,
    t: number,
    clipY: number,
  ): void {
    if (groundY >= clipY || roadScale < 18) return;
    const ctx = this.ctx;
    const colors = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#ec4899', '#8b5cf6'];
    const h = roadScale * 0.38;
    const w = h * 0.55;
    for (const side of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const px = cx + side * roadScale * (1.24 + k * 0.28);
        const hop = Math.abs(Math.sin(t * 7 + segIdx + k * 1.7 + side)) * h * 0.22;
        const py = groundY - hop;
        const shirt = colors[(segIdx + k + (side > 0 ? 3 : 0)) % colors.length];
        ctx.save();
        ctx.fillStyle = shirt;
        ctx.strokeStyle = '#162238';
        ctx.lineWidth = Math.max(1, w * 0.08);
        ctx.beginPath();
        ctx.roundRect(px - w * 0.42, py - h * 0.58, w * 0.84, h * 0.55, w * 0.25);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fed7aa';
        ctx.beginPath();
        ctx.arc(px, py - h * 0.78, w * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#ffd426';
        ctx.lineWidth = Math.max(1.5, w * 0.12);
        ctx.beginPath();
        ctx.moveTo(px + side * w * 0.3, py - h * 0.45);
        ctx.lineTo(px + side * w * 0.6, py - h * 0.98);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawPedalLegExertion(
    cx: number,
    groundY: number,
    opaqueH: number,
    phase: number,
    effort: 0 | 1 | 2,
    accentColor: string,
    clipY: number,
  ): void {
    if (opaqueH < 28 || groundY - opaqueH * 0.15 >= clipY) return;
    const ctx = this.ctx;
    const crankY = groundY - opaqueH * 0.21;
    const strideX = opaqueH * (effort === 2 ? 0.092 : effort === 1 ? 0.078 : 0.068);
    const strokeY = opaqueH * (effort === 2 ? 0.082 : effort === 1 ? 0.056 : 0.032);

    const leftSin = Math.sin(phase);
    const rightSin = Math.sin(phase + Math.PI);
    const lx = cx - strideX;
    const ly = crankY + leftSin * strokeY;
    const rx = cx + strideX;
    const ry = crankY + rightSin * strokeY;

    ctx.save();
    if (clipY < this.height) {
      ctx.beginPath();
      ctx.rect(0, 0, this.width, clipY);
      ctx.clip();
    }

    ctx.lineCap = 'round';
    if (effort === 0) {
      // Gentle subtle pedal motion ticks during relaxed cruise
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.lineWidth = Math.max(1.5, opaqueH * 0.012);
      ctx.beginPath();
      ctx.moveTo(lx, ly - Math.cos(phase) * strokeY * 0.7);
      ctx.lineTo(lx, ly);
      ctx.moveTo(rx, ry - Math.cos(phase + Math.PI) * strokeY * 0.7);
      ctx.lineTo(rx, ry);
      ctx.stroke();
    } else {
      // Dynamic anime leg-pumping power streaks synced to alternating crank strokes
      ctx.strokeStyle = effort === 2 ? accentColor : 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = Math.max(2, opaqueH * (effort === 2 ? 0.026 : 0.017));
      ctx.globalAlpha = effort === 2 ? 0.82 : 0.55;
      ctx.beginPath();
      ctx.moveTo(lx, ly - Math.cos(phase) * strokeY * 1.25);
      ctx.lineTo(lx, ly);
      ctx.moveTo(rx, ry - Math.cos(phase + Math.PI) * strokeY * 1.25);
      ctx.lineTo(rx, ry);
      ctx.stroke();

      // White speed highlight core inside power stroke
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.2, opaqueH * 0.01);
      ctx.globalAlpha = effort === 2 ? 0.85 : 0.45;
      ctx.beginPath();
      ctx.moveTo(lx, ly - Math.cos(phase) * strokeY * 0.9);
      ctx.lineTo(lx, ly);
      ctx.moveTo(rx, ry - Math.cos(phase + Math.PI) * strokeY * 0.9);
      ctx.lineTo(rx, ry);
      ctx.stroke();

      if (effort === 2) {
        // High-cadence spinning crank wind-arcs around the bottom bracket
        ctx.strokeStyle = '#ffd426';
        ctx.lineWidth = Math.max(1.8, opaqueH * 0.015);
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.arc(cx, crankY, strideX * 1.15, phase, phase + Math.PI * 0.65);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, crankY, strideX * 1.15, phase + Math.PI, phase + Math.PI * 1.65);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawExertionSweat(
    cx: number,
    headY: number,
    opaqueH: number,
    phase: number,
    intense: boolean,
    accentColor: string,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    const dropCount = intense ? 5 : 3;
    for (let i = 0; i < dropCount; i++) {
      const cycle = ((phase * 0.28 + i * 0.27) % 1);
      const side = i % 2 === 0 ? -1 : 1;
      const distX = opaqueH * (0.18 + cycle * (intense ? 0.34 : 0.22));
      const distY = -opaqueH * 0.05 + cycle * opaqueH * 0.24 - Math.sin(cycle * Math.PI) * opaqueH * 0.14;
      const dx = cx + side * distX;
      const dy = headY + opaqueH * 0.16 + distY;
      const alpha = Math.sin(cycle * Math.PI);
      const r = Math.max(2.5, opaqueH * (intense ? 0.026 : 0.02));

      ctx.globalAlpha = alpha * 0.92;
      ctx.fillStyle = '#e0f2fe';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(dx, dy - r * 1.5);
      ctx.quadraticCurveTo(dx + r * 1.1, dy + r * 0.4, dx, dy + r);
      ctx.quadraticCurveTo(dx - r * 1.1, dy + r * 0.4, dx, dy - r * 1.5);
      ctx.fill();
      ctx.stroke();
    }

    if (intense) {
      // Fiery shonen determination sparks rising off shoulders
      for (let s = 0; s < 4; s++) {
        const sc = ((phase * 0.36 + s * 0.25) % 1);
        const side = s % 2 === 0 ? -1 : 1;
        const sx = cx + side * opaqueH * (0.24 + (s * 0.07));
        const sy = headY + opaqueH * (0.45 - sc * 0.55);
        ctx.globalAlpha = Math.sin(sc * Math.PI) * 0.9;
        ctx.strokeStyle = s % 2 === 0 ? accentColor : '#ffd426';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + side * 8, sy - 14);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private getPlayerBaseOpaqueH(): number {
    return Math.min(this.height * 0.28, this.width * 0.34, 210);
  }

  private getNpcTargetOpaqueH(roadScale: number): number {
    const playerBaseH = this.getPlayerBaseOpaqueH();
    // At the player's ground line (groundY = 0.92 * height, neutral horizon = 0.48 * height):
    // 0.92 - 0.48 = scale * (CAMERA_HEIGHT / 2) => roadScale = ((0.92 - 0.48) * ROAD_WIDTH / CAMERA_HEIGHT) * width
    const playerRoadScale = (((0.92 - 0.48) * ROAD_WIDTH) / CAMERA_HEIGHT) * this.width;
    const calibratedH = playerBaseH * (roadScale / Math.max(1, playerRoadScale));
    // Cap gently when an NPC passes slightly closer than the player's ground line
    return Math.min(calibratedH, playerBaseH * 1.16);
  }

  private drawNpc(
    npc: NpcEntity,
    roadCx: number,
    groundY: number,
    roadScale: number,
    clipY: number,
    segGrade: number,
  ): void {
    // 3-tier NPC pedaling exertion: 0 = cruise, 1 = fast seated, 2 = standing/dancing out of saddle
    const npcEffort: 0 | 1 | 2 = npc.coasting
      ? 0
      : npc.sprinting || segGrade > 5.2 || (npc.personality === 'climber' && segGrade > 2.5)
        ? 2
        : npc.tier === 'club' || npc.tier === 'pro' || segGrade > 2.0
          ? 1
          : 0;

    const npcChar = npc.characterId ? getCharacterById(npc.characterId) : null;
    const imgKey = npcChar
      ? npcChar.useClimberSprite
        ? 'npc_climber'
        : npcEffort === 2
          ? 'rider_sprint'
          : 'rider_base'
      : npc.tier === 'pro'
        ? 'npc_pro'
        : npc.tier === 'climber'
          ? 'npc_climber'
          : npc.tier === 'club'
            ? 'npc_club'
            : 'npc_beginner';
    const img = this.images[imgKey];
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const nx = roadCx + npc.offsetX * roadScale;
    const targetOpaqueH = this.getNpcTargetOpaqueH(roadScale);
    if (targetOpaqueH < 4) return;
    const drawH = targetOpaqueH * (512 / 315);
    const drawW = drawH * (img.naturalWidth / img.naturalHeight);

    const cadenceSin = npc.coasting ? 0 : Math.sin(npc.cadencePhase);
    const cadenceHalf = npc.coasting ? 0 : Math.sin(npc.cadencePhase * 0.5);
    const bob = Math.abs(cadenceSin) * targetOpaqueH * (npcEffort === 2 ? 0.048 : npcEffort === 1 ? 0.028 : 0.015);
    const liftY = npc.supertuckActive ? -targetOpaqueH * 0.08 : npcEffort === 2 ? targetOpaqueH * 0.04 : 0;
    const swayX = cadenceHalf * targetOpaqueH * (npcEffort === 2 ? 0.055 : npcEffort === 1 ? 0.024 : 0.008);
    const rockRad = cadenceHalf * (npcEffort === 2 ? 0.095 : npcEffort === 1 ? 0.038 : 0.012);
    const torsoSkew = -cadenceHalf * (npcEffort === 2 ? 0.075 : npcEffort === 1 ? 0.032 : 0.008);
    const crouchScaleY = npc.supertuckActive ? 0.78 : npcEffort === 1 ? 0.95 : npcEffort === 2 ? 1.03 : 1.0;

    const ctx = this.ctx;
    if (groundY < clipY) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(nx + swayX * 0.4, groundY, targetOpaqueH * 0.24, targetOpaqueH * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (npc.tier === 'pro' && groundY < clipY && targetOpaqueH > 22) {
      ctx.save();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.26)';
      ctx.beginPath();
      ctx.ellipse(nx + swayX, groundY - targetOpaqueH * 0.5, targetOpaqueH * 0.44, targetOpaqueH * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw NPC sprite with dynamic posture, bike-rocking, and upper-body heave
    const npcScaleX = npcChar?.visualProfile.bodyScaleX ?? 1.0;
    const npcScaleY = npcChar?.visualProfile.bodyScaleY ?? 1.0;

    ctx.save();
    if (clipY < this.height) {
      ctx.beginPath();
      ctx.rect(0, 0, this.width, clipY);
      ctx.clip();
    }
    ctx.translate(nx + swayX, groundY - bob - liftY);
    ctx.rotate(rockRad);
    ctx.transform(npcScaleX, 0, torsoSkew, crouchScaleY * npcScaleY, 0, 0);
    if (npcChar && npcChar.spriteFilter && npcChar.spriteFilter !== 'none') {
      ctx.filter = npcChar.spriteFilter;
    }
    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
    ctx.filter = 'none';
    if (npcChar) {
      this.drawCharacterBackDetails(targetOpaqueH, npc.cadencePhase, npcChar);
      if (targetOpaqueH > 32) {
        this.drawBikeMetallicHighlight(
          targetOpaqueH,
          npc.cadencePhase,
          npcChar.visualProfile.framePrimary,
          npcChar.visualProfile.frameAccent,
        );
      }
    }
    ctx.restore();

    // Animated leg-pumping & pedal stroke cue scaled to NPC exertion (hidden when coasting/Supertuck)
    const npcAccent =
      npcChar?.accentColor ??
      (npc.tier === 'pro'
        ? '#facc15'
        : npc.tier === 'climber'
          ? '#ec4899'
          : npc.tier === 'club'
            ? '#f97316'
            : '#4ade80');
    if (!npc.coasting) {
      this.drawPedalLegExertion(nx + swayX, groundY - liftY * 0.4, targetOpaqueH, npc.cadencePhase, npcEffort, npcAccent, clipY);
    }

    const headY = groundY - targetOpaqueH * crouchScaleY * npcScaleY - bob - liftY;
    if (targetOpaqueH > 24 && headY < clipY) {
      ctx.save();
      const tagColor =
        npcChar?.accentColor ??
        (npc.tier === 'pro'
          ? '#eab308'
          : npc.tier === 'climber'
            ? '#ec4899'
            : npc.tier === 'club'
              ? '#f97316'
              : '#10b981');
      const pIcon =
        npc.personality === 'breakaway'
          ? '🐰'
          : npc.personality === 'domestique'
            ? '🛡️'
            : npc.personality === 'climber'
              ? '⛰️'
              : '⚡';
      const labelStr = `${pIcon} ${npc.name}${npc.physiology.bonking ? ' 😵' : ''}`;
      const fontSize = Math.max(10, Math.min(14, Math.round(targetOpaqueH * 0.16)));
      ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
      const tw = ctx.measureText(labelStr).width + 12;
      const th = Math.max(16, fontSize + 6);
      ctx.fillStyle = tagColor;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(nx - tw / 2, headY - th - 4, tw, th, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = !npcChar && npc.tier === 'pro' ? '#0f172a' : '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelStr, nx, headY - th / 2 - 4);

      if (npc.bubbleText && npc.bubbleTimer > 0) {
        this.drawSpeechBubble(
          nx,
          headY - th - 10,
          npc.bubbleText,
          npc.tier === 'pro' ? '#fef08a' : '#fffdf5',
          npc.bubbleExpr,
          false,
        );
      }
      ctx.restore();
    }
  }

  private drawQFaceBadge(cx: number, cy: number, r: number, expr: BanterExpr): void {
    const ctx = this.ctx;
    ctx.save();
    // Chibi face circle
    ctx.fillStyle = expr === 'fire' ? '#fde68a' : '#ffedd5';
    ctx.strokeStyle = '#162238';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rosy cheeks
    ctx.fillStyle = expr === 'fire' ? 'rgba(239, 68, 68, 0.55)' : 'rgba(251, 113, 133, 0.45)';
    ctx.beginPath();
    ctx.arc(cx - r * 0.48, cy + r * 0.16, r * 0.22, 0, Math.PI * 2);
    ctx.arc(cx + r * 0.48, cy + r * 0.16, r * 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#162238';
    ctx.fillStyle = '#162238';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';

    if (expr === 'cool') {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(cx - r * 0.65, cy - r * 0.34, r * 1.3, r * 0.42, 3);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(cx - r * 0.52, cy - r * 0.26, r * 0.42, r * 0.14);
      ctx.fillRect(cx + r * 0.12, cy - r * 0.26, r * 0.42, r * 0.14);
      ctx.beginPath();
      ctx.arc(cx + r * 0.06, cy + r * 0.28, r * 0.26, 0.15, Math.PI * 0.78);
      ctx.stroke();
    } else if (expr === 'smug') {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.5, cy - r * 0.12);
      ctx.lineTo(cx - r * 0.15, cy - r * 0.04);
      ctx.moveTo(cx + r * 0.5, cy - r * 0.12);
      ctx.lineTo(cx + r * 0.15, cy - r * 0.04);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.22, r * 0.32, 0.1, Math.PI * 0.85);
      ctx.stroke();
    } else if (expr === 'fire') {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.52, cy - r * 0.34);
      ctx.lineTo(cx - r * 0.14, cy - r * 0.14);
      ctx.moveTo(cx + r * 0.52, cy - r * 0.34);
      ctx.lineTo(cx + r * 0.14, cy - r * 0.14);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - r * 0.3, cy - r * 0.04, 1.8, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.3, cy - r * 0.04, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.38, r * 0.28, r * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (expr === 'laugh') {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.48, cy - r * 0.06);
      ctx.lineTo(cx - r * 0.3, cy - r * 0.26);
      ctx.lineTo(cx - r * 0.12, cy - r * 0.06);
      ctx.moveTo(cx + r * 0.12, cy - r * 0.06);
      ctx.lineTo(cx + r * 0.3, cy - r * 0.26);
      ctx.lineTo(cx + r * 0.48, cy - r * 0.06);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.18, r * 0.34, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (expr === 'shock') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - r * 0.3, cy - r * 0.12, r * 0.22, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.3, cy - r * 0.12, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#162238';
      ctx.beginPath();
      ctx.arc(cx - r * 0.3, cy - r * 0.12, 1.5, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.3, cy - r * 0.12, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(cx, cy + r * 0.36, r * 0.2, r * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx - r * 0.3, cy - r * 0.08, 1.8, 0, Math.PI * 2);
      ctx.arc(cx + r * 0.3, cy - r * 0.08, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.42, r * 0.24, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(cx + r * 0.68, cy - r * 0.55);
      ctx.quadraticCurveTo(cx + r * 0.92, cy - r * 0.12, cx + r * 0.68, cy - r * 0.04);
      ctx.quadraticCurveTo(cx + r * 0.44, cy - r * 0.12, cx + r * 0.68, cy - r * 0.55);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSpeechBubble(
    cx: number,
    bottomY: number,
    text: string,
    bg: string,
    expr: BanterExpr,
    isPlayer: boolean,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = '900 13px "Noto Sans TC", sans-serif';
    const faceR = 12;
    const textW = ctx.measureText(text).width;
    const bw = Math.min(this.width * 0.62, textW + faceR * 2 + 28);
    const bh = 33;

    // Keep player bubble tucked beside/just above player in lower screen so road view ahead & minimap stay unobstructed
    const targetX = isPlayer ? cx - (this.width > 560 ? 128 : 0) : cx;
    const bx = Math.max(10, Math.min(this.width - bw - 120, targetX - bw / 2));
    const minTop = isPlayer ? Math.max(84, this.height * 0.64) : 78;
    const by = Math.max(minTop, bottomY - bh);

    // Hard manga drop shadow
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(bx + 3, by + 3, bw, bh, expr === 'fire' || expr === 'shock' ? 6 : 12);
    ctx.fill();

    // Comic speech bubble box
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, expr === 'fire' || expr === 'shock' ? 6 : 12);
    ctx.fill();
    ctx.stroke();

    // Spiky manga accent ticks on high-energy bubbles
    if (expr === 'fire' || expr === 'shock') {
      ctx.strokeStyle = expr === 'fire' ? '#ef4444' : '#f59e0b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(bx - 6, by + 4);
      ctx.lineTo(bx - 1, by + 8);
      ctx.moveTo(bx + bw + 6, by + 4);
      ctx.lineTo(bx + bw + 1, by + 8);
      ctx.stroke();
    }

    // Small comic pointer tail
    const tailX = Math.max(bx + 18, Math.min(bx + bw - 18, cx));
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(tailX - 5, by + bh - 1);
    ctx.lineTo(tailX, by + bh + 7);
    ctx.lineTo(tailX + 5, by + bh - 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    this.drawQFaceBadge(bx + 16, by + bh / 2, faceR, expr);

    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + 33, by + bh / 2 + 1);
    ctx.restore();
  }

  private drawPlayer(state: RenderContextState, riderScreenX = this.width / 2): void {
    const ctx = this.ctx;
    const {
      character,
      sprinting,
      coasting,
      supertuckActive,
      bonking,
      boostActive,
      ultimateActive,
      cadencePhase,
      hitFlashTimer,
      isParade,
      speed,
      grade,
      stamina,
      riderLeanRad,
      riderStandingBlend,
      riderDraftStanceBlend,
      riderSupertuckBlend,
    } = state;

    const speedKmh = speed / 160;
    const isStanding = riderStandingBlend > 0.45;
    const effort: 0 | 1 | 2 =
      isParade || coasting || supertuckActive
        ? 0
        : isStanding || ultimateActive || boostActive
          ? 2
          : sprinting || speedKmh > 35 || grade > 2.5
            ? 1
            : 0;

    // Automatically switch to out-of-saddle sprite when power > 105% FTP (riderStandingBlend > 0.45)
    const useSpriteKey = character.useClimberSprite
      ? 'npc_climber'
      : isStanding || effort === 2
        ? 'rider_sprint'
        : 'rider_base';
    const img = this.images[useSpriteKey];
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const baseOpaqueH = this.getPlayerBaseOpaqueH();
    const drawH = baseOpaqueH * (512 / 315);
    const drawW = drawH * (img.naturalWidth / img.naturalHeight);

    const cx = riderScreenX;
    const groundY = this.height * 0.92;

    const cadenceSin = coasting || supertuckActive ? 0 : Math.sin(cadencePhase);
    const cadenceHalf = coasting || supertuckActive ? 0 : Math.sin(cadencePhase * 0.5);
    const draftRelax = 1 - riderDraftStanceBlend * 0.42;

    // Smoothly blended vertical bounce & stance height:
    // - Standing (>105% FTP): elevated out-of-saddle lift + rhythmic pedal heave
    // - Drafting zone: slightly raised, relaxed energy-saving posture
    // - Supertuck: crouched low over top tube
    const seatedBounce =
      (effort === 1 ? Math.abs(cadenceSin) * 4.0 : Math.sin(cadencePhase) * 2.0) * draftRelax;
    const standingBounce = Math.abs(cadenceSin) * 9.5;
    const supertuckBounce = Math.sin(performance.now() * 0.015) * 1.4;
    const bounce =
      supertuckBounce * riderSupertuckBlend +
      (seatedBounce * (1 - riderStandingBlend) + standingBounce * riderStandingBlend) *
        (1 - riderSupertuckBlend);

    const standLiftY =
      -18 * riderSupertuckBlend +
      (13 * riderStandingBlend + 6.5 * riderDraftStanceBlend) * (1 - riderSupertuckBlend);

    const bonkWobble = bonking ? Math.sin(performance.now() * 0.008) * 5.5 : 0;
    const seatedSway = (effort === 1 ? cadenceHalf * 3.8 : cadenceHalf * 1.5) * draftRelax;
    const standingSway = cadenceHalf * 13.5;
    const sway =
      bonkWobble +
      (seatedSway * (1 - riderStandingBlend) + standingSway * riderStandingBlend) *
        (1 - riderSupertuckBlend);

    // Out-of-saddle bike rocking (>105% FTP) combined with smooth steering-angular-velocity bank lean
    const seatedRock = (effort === 1 ? cadenceHalf * 0.032 : cadenceHalf * 0.009) * draftRelax;
    const standingRock = cadenceHalf * 0.125;
    const bikeRockRad =
      (seatedRock * (1 - riderStandingBlend) + standingRock * riderStandingBlend) *
      (1 - riderSupertuckBlend);
    const leanRad =
      riderLeanRad +
      bikeRockRad +
      (bonking ? Math.sin(performance.now() * 0.007) * 0.04 : 0);

    // Posture proportions:
    // - Supertuck: crouched low (0.76 Y, 1.07 X)
    // - Standing (>105% FTP): stretched tall out of saddle (1.055 Y)
    // - Drafting: slightly raised relaxed torso (1.045 Y, 0.975 X)
    const baseScaleY = effort === 1 ? 0.95 : 1.0;
    const baseScaleX = effort === 1 ? 1.025 : 1.0;
    const uprightScaleY =
      baseScaleY * (1 - riderStandingBlend) +
      1.055 * riderStandingBlend +
      0.045 * riderDraftStanceBlend;
    const uprightScaleX =
      baseScaleX * (1 - riderStandingBlend) +
      1.0 * riderStandingBlend -
      0.025 * riderDraftStanceBlend;
    const scaleY = uprightScaleY * (1 - riderSupertuckBlend) + 0.76 * riderSupertuckBlend;
    const scaleX = uprightScaleX * (1 - riderSupertuckBlend) + 1.07 * riderSupertuckBlend;

    // Counter-rocking upper-body torso shear during standing out-of-saddle sprinting
    const seatedSkew = (effort === 1 ? -cadenceHalf * 0.028 : 0) * draftRelax;
    const standingSkew = -cadenceHalf * 0.105;
    const torsoSkew =
      (seatedSkew * (1 - riderStandingBlend) + standingSkew * riderStandingBlend) *
      (1 - riderSupertuckBlend);

    ctx.save();
    const ultSpec = character.ultimate;
    const ultPrimary = ultSpec.primaryColor;
    const ultSecondary = ultSpec.secondaryColor;

    // 1. Directional sunlit ground shadow + crisp ambient-occlusion tire contact shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.beginPath();
    ctx.ellipse(cx + sway * 0.45 - baseOpaqueH * 0.12, groundY + 2, baseOpaqueH * 0.42, baseOpaqueH * 0.095, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
    ctx.beginPath();
    ctx.ellipse(cx + sway * 0.45, groundY - 3, baseOpaqueH * 0.28, baseOpaqueH * 0.072, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Bespoke Ultimate Ground / Back VFX Layer (behind rider sprite)
    if (ultimateActive && !isParade) {
      this.drawUltimateBackVfx(
        cx + sway,
        groundY - bounce - standLiftY,
        groundY,
        baseOpaqueH,
        cadencePhase,
        state.ultimateElapsedSec,
        ultSpec.vfxStyle,
        ultPrimary,
        ultSecondary,
      );
    }

    // Bright golden/warm arcade speed-boost ground glow & sparkling trail behind rear tire!
    if ((sprinting || boostActive || ultimateActive) && !isParade) {
      const now = performance.now() * 0.001;
      const glowW = baseOpaqueH * (ultimateActive ? 1.15 : 0.72);
      const glowH = baseOpaqueH * (ultimateActive ? 0.58 : 0.38);
      const glowGrad = ctx.createRadialGradient(
        cx + sway * 0.5,
        groundY - 8,
        6,
        cx + sway * 0.5,
        groundY + 6,
        glowW,
      );
      glowGrad.addColorStop(0, state.isAeroLegend ? 'rgba(224, 252, 255, 0.94)' : 'rgba(255, 255, 230, 0.92)');
      glowGrad.addColorStop(
        0.32,
        ultimateActive
          ? `${ultSecondary}d8`
          : state.isAeroLegend
            ? 'rgba(34, 211, 238, 0.72)'
            : 'rgba(255, 218, 85, 0.65)',
      );
      glowGrad.addColorStop(
        0.68,
        ultimateActive
          ? `${ultPrimary}66`
          : state.isAeroLegend
            ? 'rgba(255, 212, 38, 0.32)'
            : 'rgba(255, 160, 30, 0.25)',
      );
      glowGrad.addColorStop(1, 'rgba(255, 200, 50, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.ellipse(cx + sway * 0.5, groundY, glowW, glowH, 0, 0, Math.PI * 2);
      ctx.fill();

      // Trailing boost sparks shooting back from rear tire (tinted to active ultimate)
      const sparkCount = ultimateActive ? 16 : state.isAeroLegend ? 11 : 8;
      for (let i = 0; i < sparkCount; i++) {
        const life = (now * (ultimateActive ? 3.4 : 2.5) + i / sparkCount) % 1;
        const spread = Math.sin(i * 4.7 + now * 8) * baseOpaqueH * (0.28 + life * 0.44);
        const sx = cx + sway * 0.4 + spread;
        const sy = groundY - 12 + life * 50;
        const rad = (1 - life) * (ultimateActive ? 5.8 : 3.8);
        ctx.fillStyle = ultimateActive
          ? i % 3 === 0
            ? '#ffffff'
            : i % 3 === 1
              ? ultSecondary
              : ultPrimary
          : state.isAeroLegend
            ? i % 3 === 0
              ? '#ffffff'
              : i % 3 === 1
                ? '#22d3ee'
                : '#ffd426'
            : i % 2 === 0
              ? '#fffbeb'
              : '#ffd426';
        ctx.globalAlpha = (1 - life) * 0.92;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1, rad), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Exclusive 台灣碳纖傳說車架 aerodynamic slipstream ribbons when sprinting or riding fast!
    if (state.isAeroLegend && !isParade && (sprinting || boostActive || ultimateActive || speedKmh > 38)) {
      this.drawAeroLegendSlipstream(
        cx + sway,
        groundY - bounce - standLiftY,
        baseOpaqueH,
        cadencePhase,
        sprinting || boostActive || ultimateActive,
      );
    }

    // Standard high-effort sprint aura (when not overriding with bespoke Ultimate aura)
    if (effort === 2 && !ultimateActive && !isParade) {
      const auraCy = groundY - baseOpaqueH * 0.48;
      const pulse = 1 + Math.sin(cadencePhase * 1.4) * 0.09;
      const grad = ctx.createRadialGradient(
        cx + sway,
        auraCy,
        12,
        cx + sway,
        auraCy,
        baseOpaqueH * 0.78 * pulse,
      );
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      grad.addColorStop(0.35, `${character.accentColor}88`);
      grad.addColorStop(0.7, `${character.accentColor}44`);
      grad.addColorStop(1, `${character.accentColor}00`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx + sway, auraCy, baseOpaqueH * 0.78 * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.strokeStyle = state.isAeroLegend ? '#22d3ee' : character.accentColor;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      for (let f = 0; f < 6; f++) {
        const ang = -Math.PI * 0.88 + (f / 5) * Math.PI * 0.76;
        const len = baseOpaqueH * (0.42 + ((f * 19 + cadencePhase * 3) % 10) * 0.032);
        const fx = cx + sway + Math.cos(ang) * baseOpaqueH * 0.28;
        const fy = groundY - baseOpaqueH * 0.25;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.quadraticCurveTo(
          fx + Math.cos(ang) * len * 0.5,
          fy - len * 0.55,
          fx + Math.cos(ang) * len * 0.9,
          fy - len,
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Speed Afterimage Ghosts behind the rider during Heavy Pedaling/Sprint (subtle golden afterimage!) & Ultimate
    if (!isParade && (ultimateActive || (sprinting && effort >= 1))) {
      const isUltGhost =
        ultimateActive &&
        (ultSpec.vfxStyle === 'flame_afterimage' ||
          ultSpec.vfxStyle === 'sonic_arrow' ||
          ultSpec.vfxStyle === 'thunder_burst');
      const ghostCount = isUltGhost ? (ultSpec.vfxStyle === 'flame_afterimage' ? 3 : 2) : 2;
      for (let g = ghostCount; g >= 1; g--) {
        ctx.save();
        const gScale = 1 + g * (isUltGhost ? 0.045 : 0.028);
        const gx = cx + sway - state.steerInput * g * (isUltGhost ? 12 : 8) + Math.sin(cadencePhase + g) * 3;
        const gy = groundY - bounce - standLiftY + g * (isUltGhost ? 7 : 4.5);
        ctx.translate(gx, gy);
        ctx.rotate(leanRad * (1 - g * 0.12));
        ctx.transform(scaleX * gScale, 0, torsoSkew, scaleY * gScale, 0, 0);
        ctx.globalAlpha = (isUltGhost ? 0.34 : 0.22) / g;
        ctx.shadowColor = isUltGhost ? (g % 2 === 1 ? ultPrimary : ultSecondary) : '#ffd426';
        ctx.shadowBlur = isUltGhost ? 16 : 10;
        ctx.filter = isUltGhost
          ? ultSpec.vfxStyle === 'flame_afterimage'
            ? 'sepia(1) saturate(4) hue-rotate(-15deg) brightness(1.25)'
            : ultSpec.vfxStyle === 'sonic_arrow'
              ? 'sepia(1) saturate(4) hue-rotate(155deg) brightness(1.3)'
              : 'sepia(1) saturate(4) hue-rotate(240deg) brightness(1.25)'
          : 'sepia(1) saturate(3.2) hue-rotate(8deg) brightness(1.28)';
        ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
        ctx.restore();
      }
    }

    // 3b. Crisp comic cornering dust puffs behind rear tire
    if (!isParade && this.cornerDust.length > 0) {
      this.drawCornerDust();
    }

    // 4. Draw player cyclist with dynamic posture, rocking, torso heave, and 3D cel-shaded rim-light
    const charScaleX = character.visualProfile?.bodyScaleX ?? 1.0;
    const charScaleY = character.visualProfile?.bodyScaleY ?? 1.0;
    ctx.save();
    ctx.translate(cx + sway, groundY - bounce - standLiftY);
    ctx.rotate(leanRad);
    ctx.transform(scaleX * charScaleX, 0, torsoSkew, scaleY * charScaleY, 0, 0);

    if (hitFlashTimer > 0 && Math.floor(hitFlashTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    const todNow = state.weather.timeOfDay ?? 0.35;
    const isSunsetLight = !state.weather.isRaining && todNow >= 0.58 && todNow < 0.82;
    const isNightLight = state.weather.nightFactor >= 0.45 || todNow >= 0.82;

    if (ultimateActive) {
      ctx.shadowColor = ultSecondary;
      ctx.shadowBlur = 22;
    } else if (state.isAeroLegend && (sprinting || boostActive)) {
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 12;
    } else if (isSunsetLight) {
      ctx.shadowColor = 'rgba(251, 146, 60, 0.65)';
      ctx.shadowBlur = 10;
    } else if (isNightLight) {
      ctx.shadowColor = 'rgba(254, 240, 138, 0.52)';
      ctx.shadowBlur = 10;
    } else if (!state.weather.isRaining) {
      // Crisp sunlit anime cel-shaded rim glow on daytime rides
      ctx.shadowColor = 'rgba(255, 250, 210, 0.58)';
      ctx.shadowBlur = 8;
    }

    if (character.spriteFilter && character.spriteFilter !== 'none') {
      ctx.filter = character.spriteFilter;
    }

    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
    ctx.filter = 'none';
    ctx.shadowBlur = 0;

    // 7-Character Rear Signature Details (ponytail / twin-tails / helmet & jersey accent)
    this.drawCharacterBackDetails(baseOpaqueH, cadencePhase, character);

    // Real-time Custom Bike Frame Paint & Surface Finish (Glossy / Matte / Chameleon reacting to lean & time-of-day!)
    const effectivePaint: PaintColorDef =
      state.paintColor.id === 'aurora_white' && character.visualProfile
        ? {
            ...state.paintColor,
            primaryHex: character.visualProfile.framePrimary,
            highlightHex: character.visualProfile.frameAccent,
            rimHex: character.visualProfile.frameAccent,
          }
        : state.paintColor;
    this.drawBikePaintAndFinishOverlay(
      baseOpaqueH,
      cadencePhase,
      effectivePaint,
      state.paintFinish,
      riderLeanRad,
      todNow,
      isNightLight,
      isSunsetLight,
    );

    // Dimensional 3D metallic/carbon rear-wheel rim glint & frame specular highlight
    if (state.isAeroLegend) {
      this.drawAeroLegendBikeOverlay(baseOpaqueH, sprinting || boostActive || ultimateActive, cadencePhase);
    } else {
      this.drawBikeMetallicHighlight(baseOpaqueH, cadencePhase, effectivePaint.rimHex, ultimateActive ? ultSecondary : '#ffffff');
    }

    ctx.restore();

    // 4b. Cute Anime Pickup Sparkle Bursts (+Energy / Nice!)
    if (!isParade && state.pickupSparkleTimer > 0) {
      this.drawPickupSparkles(cx + sway, groundY - baseOpaqueH * 0.52, baseOpaqueH, state.pickupSparkleTimer, state.pickupSparkleColor);
    }

    // 5. Bespoke Ultimate Foreground VFX Layer (in front of rider: Mach cone, lightning arcs, feathers, holy motes)
    if (ultimateActive && !isParade) {
      this.drawUltimateFrontVfx(
        cx + sway,
        groundY - bounce - standLiftY,
        groundY,
        baseOpaqueH,
        cadencePhase,
        state.ultimateElapsedSec,
        ultSpec.vfxStyle,
        ultPrimary,
        ultSecondary,
      );
    }

    // Dynamic leg-pumping & pedal crank visual synced to cadencePhase (paused when coasting / Supertuck)
    if (!coasting && !supertuckActive) {
      this.drawPedalLegExertion(
        cx + sway,
        groundY - standLiftY * 0.4,
        baseOpaqueH,
        cadencePhase,
        effort,
        ultimateActive ? ultSecondary : character.accentColor,
        this.height,
      );
    }

    // Supertuck aerodynamic shell & slipstream arcs over the rider
    if (supertuckActive && !isParade) {
      const now = performance.now() * 0.001;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.setLineDash([16, 12]);
      ctx.lineDashOffset = -now * 180;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + side * baseOpaqueH * 0.14, groundY - baseOpaqueH * 0.82);
        ctx.quadraticCurveTo(
          cx + side * baseOpaqueH * 0.44,
          groundY - baseOpaqueH * 0.56,
          cx + side * baseOpaqueH * 0.38,
          groundY - baseOpaqueH * 0.12,
        );
        ctx.stroke();
      }
      ctx.setLineDash([]);
      const badgeY = groundY - baseOpaqueH * 0.88;
      ctx.font = 'italic 900 14px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#0f172a';
      ctx.strokeText('🦅 SUPERTUCK 降風阻回體', cx, badgeY);
      ctx.fillStyle = '#38bdf8';
      ctx.fillText('🦅 SUPERTUCK 降風阻回體', cx, badgeY);
      ctx.restore();
    }

    // Flying sweat drops & determination sparks when climbing hard, sprinting, low stamina, or Bonking
    if (!isParade && (effort === 2 || grade > 3.8 || stamina < 35 || bonking)) {
      this.drawExertionSweat(
        cx + sway,
        groundY - baseOpaqueH * scaleY - standLiftY,
        baseOpaqueH,
        cadencePhase + (bonking ? performance.now() * 0.006 : 0),
        effort === 2,
        bonking ? '#ef4444' : ultimateActive ? ultSecondary : character.accentColor,
      );
    }

    // Bold slanted action SFX beside rear wheel during sprint/boost/ultimate
    if (effort === 2 && !isParade && this.width > 420) {
      const sfxText = ultimateActive ? ultSpec.sfxTag : boostActive ? '爆衝!!' : sprinting ? '轟!!' : '踏!!';
      const sfxX = cx + sway - baseOpaqueH * 0.58;
      const sfxY = groundY - baseOpaqueH * 0.28 + Math.sin(cadencePhase * 1.5) * 4;
      ctx.save();
      ctx.translate(sfxX, sfxY);
      ctx.rotate(-0.22);
      ctx.font = 'italic 900 22px "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 5.5;
      ctx.strokeStyle = '#0f172a';
      ctx.strokeText(sfxText, 0, 0);
      ctx.fillStyle = ultimateActive ? ultSecondary : '#ffd426';
      ctx.fillText(sfxText, 0, 0);
      ctx.restore();
    }

    ctx.restore();

    if (state.playerBubble) {
      this.drawSpeechBubble(cx, groundY - baseOpaqueH * 0.72, state.playerBubble, '#fef08a', state.playerBubbleExpr, true);
    }
  }

  // 7-Character Rear-View Signature Accents (ponytail for 林晴嵐, twin-tails for 蘇沐橙, helmet color vent accent)
  private drawCharacterBackDetails(
    baseH: number,
    cadencePhase: number,
    character: CharacterDef,
  ): void {
    const vp = character.visualProfile;
    if (!vp || baseH < 24) return;
    const ctx = this.ctx;
    const sway = Math.sin(cadencePhase * 0.5) * baseH * 0.032;
    const bounce = Math.abs(Math.sin(cadencePhase)) * baseH * 0.018;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Helmet rear signature color trim
    ctx.strokeStyle = vp.helmetPrimary;
    ctx.lineWidth = Math.max(2.2, baseH * 0.022);
    ctx.beginPath();
    ctx.arc(0, -baseH * 0.85, baseH * 0.125, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    if (vp.hairStyle === 'ponytail') {
      // #6 林晴嵐: sleek dark ponytail swaying behind helmet
      ctx.fillStyle = vp.hairColor;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(1.4, baseH * 0.012);
      ctx.beginPath();
      ctx.moveTo(0, -baseH * 0.78);
      ctx.quadraticCurveTo(baseH * 0.08 + sway, -baseH * 0.72, baseH * 0.04 + sway * 1.5, -baseH * 0.56 - bounce);
      ctx.quadraticCurveTo(-baseH * 0.04 + sway, -baseH * 0.66, -baseH * 0.02, -baseH * 0.77);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Blue hair tie
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, -baseH * 0.77, Math.max(2, baseH * 0.02), 0, Math.PI * 2);
      ctx.fill();
    } else if (vp.hairStyle === 'twintails') {
      // #7 蘇沐橙: lively twin-tails bouncing on both sides of helmet
      ctx.fillStyle = vp.hairColor;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(1.4, baseH * 0.012);
      for (const side of [-1, 1]) {
        const tx = side * baseH * 0.11;
        const ty = -baseH * 0.76;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(
          tx + side * baseH * 0.09 + sway * 0.7,
          ty + baseH * 0.05,
          tx + side * baseH * 0.07 + sway,
          ty + baseH * 0.16 - bounce,
        );
        ctx.quadraticCurveTo(tx + side * baseH * 0.01, ty + baseH * 0.1, tx - side * baseH * 0.01, ty + baseH * 0.02);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Coral hair band
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(tx, ty + baseH * 0.01, Math.max(1.8, baseH * 0.018), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = vp.hairColor;
      }
    }

    ctx.restore();
  }

  // Subtle 3D metallic rim-glint & spinning rear-wheel highlight for dimensional bike quality
  private drawBikeMetallicHighlight(
    baseH: number,
    cadencePhase: number,
    accentColor: string,
    glintColor: string,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    const wheelTopY = -baseH * 0.3;
    const wheelBotY = -baseH * 0.02;
    const wheelH = wheelBotY - wheelTopY;
    const spin = ((cadencePhase * 0.32) % 1 + 1) % 1;
    // Subtle metallic rim specular streak spinning down rear tire
    ctx.fillStyle = glintColor;
    ctx.globalAlpha = 0.55;
    ctx.fillRect(-2.2, wheelTopY + spin * wheelH * 0.78, 4.4, Math.max(4, wheelH * 0.14));
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(-1.8, wheelTopY + ((spin + 0.5) % 1) * wheelH * 0.78, 3.6, Math.max(3, wheelH * 0.1));
    // Crisp top-tube / seatstay metallic specular ticks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-baseH * 0.055, -baseH * 0.34);
    ctx.lineTo(-baseH * 0.08, -baseH * 0.16);
    ctx.moveTo(baseH * 0.055, -baseH * 0.34);
    ctx.lineTo(baseH * 0.08, -baseH * 0.16);
    ctx.stroke();
    ctx.restore();
  }

  // Bespoke 5-Rider Ultimate Back-Layer VFX (Aura, Wings, Sanctuary Circle, Shockwaves)
  private drawUltimateBackVfx(
    cx: number,
    riderY: number,
    groundY: number,
    baseH: number,
    cadencePhase: number,
    elapsedSec: number,
    style: import('./types').UltimateVfxStyle,
    primary: string,
    secondary: string,
  ): void {
    const ctx = this.ctx;
    const now = performance.now() * 0.001;
    const auraCy = riderY - baseH * 0.46;
    ctx.save();

    // Shared activation expanding shockwave ring (first 0.7s)
    if (elapsedSec < 0.75) {
      const t = elapsedSec / 0.75;
      ctx.save();
      ctx.strokeStyle = t < 0.4 ? '#ffffff' : secondary;
      ctx.lineWidth = Math.max(2, (1 - t) * 14);
      ctx.globalAlpha = (1 - t) * 0.9;
      ctx.beginPath();
      ctx.ellipse(cx, auraCy, baseH * (0.35 + t * 2.2), baseH * (0.28 + t * 1.55), 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (style === 'flame_afterimage') {
      // 詹先生：金紅雙色烈焰氣場與螺旋火焰柱
      const pulse = 1 + Math.sin(now * 16) * 0.1;
      const grad = ctx.createRadialGradient(cx, auraCy, 10, cx, auraCy, baseH * 1.2 * pulse);
      grad.addColorStop(0, 'rgba(255, 255, 230, 0.85)');
      grad.addColorStop(0.32, 'rgba(255, 212, 38, 0.78)');
      grad.addColorStop(0.68, 'rgba(239, 68, 68, 0.45)');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, auraCy, baseH * 1.2 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Rising dual-tone gold/red flame tongues
      for (let f = 0; f < 10; f++) {
        const ang = -Math.PI * 0.92 + (f / 9) * Math.PI * 0.84;
        const len = baseH * (0.58 + ((f * 17 + now * 18) % 10) * 0.045);
        const fx = cx + Math.cos(ang) * baseH * 0.3;
        const fy = groundY - baseH * 0.16;
        ctx.strokeStyle = f % 2 === 0 ? primary : secondary;
        ctx.lineWidth = f % 2 === 0 ? 6 : 4;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.quadraticCurveTo(fx + Math.cos(ang) * len * 0.45 + Math.sin(now * 20 + f) * 10, fy - len * 0.55, fx + Math.cos(ang) * len * 0.82, fy - len);
        ctx.stroke();
      }
    } else if (style === 'sonic_arrow') {
      // 邱小傑：青藍色音速光暈與流線破風尾跡
      const grad = ctx.createRadialGradient(cx, auraCy, 8, cx, auraCy, baseH * 1.15);
      grad.addColorStop(0, 'rgba(224, 252, 255, 0.88)');
      grad.addColorStop(0.38, 'rgba(56, 189, 248, 0.65)');
      grad.addColorStop(0.75, 'rgba(6, 182, 212, 0.25)');
      grad.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx, auraCy, baseH * 1.2, baseH * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();

      // Streamlined cyan electric-blue arrow trails shooting back along both sides
      for (const side of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          const offset = k * 0.14;
          const startX = cx + side * baseH * (0.12 + offset);
          const startY = riderY - baseH * (0.78 - k * 0.18);
          const endX = cx + side * baseH * (0.85 + k * 0.2);
          const endY = groundY + 18 + k * 8;
          const lGrad = ctx.createLinearGradient(startX, startY, endX, endY);
          lGrad.addColorStop(0, '#ffffff');
          lGrad.addColorStop(0.45, k % 2 === 0 ? secondary : primary);
          lGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');
          ctx.strokeStyle = lGrad;
          ctx.lineWidth = 4.5 - k;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(startX, startY);
          ctx.lineTo(endX, endY);
          ctx.stroke();
        }
      }
    } else if (style === 'thunder_burst') {
      // 雞雞哥：紫金色雷霆氣場與地面震動衝擊環
      const pulse = 1 + Math.abs(Math.sin(cadencePhase)) * 0.16;
      const grad = ctx.createRadialGradient(cx, auraCy, 10, cx, auraCy, baseH * 1.25 * pulse);
      grad.addColorStop(0, 'rgba(255, 255, 220, 0.85)');
      grad.addColorStop(0.35, 'rgba(168, 85, 247, 0.72)');
      grad.addColorStop(0.7, 'rgba(250, 204, 21, 0.35)');
      grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, auraCy, baseH * 1.25 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Pulsing seismic ground shockwaves synced to rapid pedaling
      const ringT = (now * 3.4) % 1;
      ctx.strokeStyle = ringT < 0.5 ? secondary : primary;
      ctx.lineWidth = (1 - ringT) * 6 + 1.5;
      ctx.globalAlpha = (1 - ringT) * 0.9;
      ctx.beginPath();
      ctx.ellipse(cx, groundY - 4, baseH * (0.35 + ringT * 1.35), baseH * (0.12 + ringT * 0.35), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (style === 'mountain_wings') {
      // 困困難：翠綠與金色山神羽翼 + 上升氣流光柱
      // Rising updraft light pillars behind the rider
      for (let p = -2; p <= 2; p++) {
        const px = cx + p * baseH * 0.24 + Math.sin(now * 6 + p) * 6;
        const pH = baseH * (1.25 + (Math.abs(p) % 2) * 0.25);
        const colGrad = ctx.createLinearGradient(px, groundY, px, groundY - pH);
        colGrad.addColorStop(0, 'rgba(16, 185, 129, 0)');
        colGrad.addColorStop(0.35, p % 2 === 0 ? 'rgba(52, 211, 153, 0.42)' : 'rgba(253, 224, 71, 0.38)');
        colGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = colGrad;
        ctx.fillRect(px - 8, groundY - pH, 16, pH);
      }

      // Luminous emerald & gold mountain-god wings fanning out on both sides!
      const flap = Math.sin(now * 9) * 0.14;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx + side * baseH * 0.14, riderY - baseH * 0.52);
        ctx.scale(side, 1);
        ctx.rotate(-0.22 + flap);
        for (let f = 0; f < 4; f++) {
          const wLen = baseH * (0.95 - f * 0.14);
          const wAngle = -0.35 + f * 0.26;
          ctx.save();
          ctx.rotate(wAngle);
          const wingGrad = ctx.createLinearGradient(0, 0, wLen, -wLen * 0.25);
          wingGrad.addColorStop(0, 'rgba(255, 255, 240, 0.92)');
          wingGrad.addColorStop(0.45, f % 2 === 0 ? 'rgba(16, 185, 129, 0.82)' : 'rgba(253, 224, 71, 0.85)');
          wingGrad.addColorStop(1, 'rgba(16, 185, 129, 0.08)');
          ctx.fillStyle = wingGrad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(wLen * 0.55, -baseH * 0.22, wLen, -baseH * 0.06);
          ctx.quadraticCurveTo(wLen * 0.52, baseH * 0.12, 0, baseH * 0.08);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      }
    } else if (style === 'holy_sanctuary') {
      // 奇大大：腳下旋轉金色神聖補給陣 + 背後金色神聖光環
      ctx.save();
      ctx.translate(cx, groundY - 4);
      ctx.scale(1, 0.32);
      ctx.rotate(now * 2.2);
      const rOuter = baseH * 0.95;
      const rInner = baseH * 0.68;
      // Glowing sanctuary floor fill
      const floorGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, rOuter);
      floorGrad.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
      floorGrad.addColorStop(0.55, 'rgba(251, 191, 36, 0.42)');
      floorGrad.addColorStop(0.85, 'rgba(74, 222, 128, 0.28)');
      floorGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
      ctx.fill();

      // Concentric sacred rune rings & 6-point sanctuary star
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, rOuter * 0.88, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, rInner, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2.5;
      for (let tri = 0; tri < 2; tri++) {
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI * 2) / 3 + (tri * Math.PI) / 3;
          const x = Math.cos(a) * rInner;
          const y = Math.sin(a) * rInner;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();

      // Radiant golden sacred halo ring behind rider
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4.5;
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 16;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(cx, auraCy - baseH * 0.08, baseH * 0.56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // Bespoke 5-Rider Ultimate Front-Layer VFX (Mach Cone, Jagged Lightning, Feathers, Holy Orbs)
  private drawUltimateFrontVfx(
    cx: number,
    riderY: number,
    groundY: number,
    baseH: number,
    _cadencePhase: number,
    elapsedSec: number,
    style: import('./types').UltimateVfxStyle,
    primary: string,
    secondary: string,
  ): void {
    const ctx = this.ctx;
    const now = performance.now() * 0.001;
    const centerY = riderY - baseH * 0.45;
    ctx.save();

    if (style === 'flame_afterimage') {
      // Rising fiery embers swirling in front of Zhan
      for (let i = 0; i < 12; i++) {
        const life = (now * 2.2 + i * 0.13) % 1;
        const angle = now * 5 + i * 1.9;
        const ex = cx + Math.cos(angle) * baseH * (0.28 + life * 0.35);
        const ey = groundY - life * baseH * 1.15;
        ctx.fillStyle = i % 2 === 0 ? secondary : primary;
        ctx.globalAlpha = (1 - life) * 0.9;
        ctx.beginPath();
        ctx.arc(ex, ey, (1 - life) * 4.5 + 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (style === 'sonic_arrow') {
      // 邱小傑：青藍色音速錐 (Mach Vapor Cone) wrapping around the cyclist!
      const coneTopY = riderY - baseH * 0.96;
      const coneBotY = riderY - baseH * 0.18;
      const coneHalfW = baseH * (0.72 + Math.sin(now * 24) * 0.04);
      const coneGrad = ctx.createLinearGradient(cx, coneTopY, cx, coneBotY);
      coneGrad.addColorStop(0, 'rgba(255, 255, 255, 0.82)');
      coneGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.38)');
      coneGrad.addColorStop(1, 'rgba(6, 182, 212, 0.04)');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(cx, coneTopY);
      ctx.lineTo(cx + coneHalfW, coneBotY);
      ctx.quadraticCurveTo(cx, coneBotY - baseH * 0.18, cx - coneHalfW, coneBotY);
      ctx.closePath();
      ctx.fill();

      // Sharp glowing cyan sonic cone shock-edge
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - coneHalfW, coneBotY);
      ctx.lineTo(cx, coneTopY);
      ctx.lineTo(cx + coneHalfW, coneBotY);
      ctx.stroke();

      // Repeating Mach pressure rings peeling back from cone
      const ringT = (now * 4.2 + elapsedSec) % 1;
      ctx.strokeStyle = secondary;
      ctx.lineWidth = 3 * (1 - ringT) + 1;
      ctx.globalAlpha = (1 - ringT) * 0.85;
      ctx.beginPath();
      ctx.ellipse(cx, coneTopY + ringT * baseH * 0.85, baseH * (0.18 + ringT * 0.65), baseH * (0.06 + ringT * 0.16), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (style === 'thunder_burst') {
      // 雞雞哥：紫金色鋸齒高壓閃電弧 crackling around the rider!
      const boltSeed = Math.floor(now * 24);
      for (let b = 0; b < 5; b++) {
        const side = b % 2 === 0 ? 1 : -1;
        let bx = cx + side * baseH * (0.14 + ((boltSeed + b * 7) % 5) * 0.06);
        let by = riderY - baseH * (0.85 - (b % 3) * 0.18);
        ctx.strokeStyle = b % 2 === 0 ? secondary : primary;
        ctx.lineWidth = b % 2 === 0 ? 3.5 : 2.5;
        ctx.shadowColor = b % 2 === 0 ? secondary : primary;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        for (let s = 1; s <= 4; s++) {
          const jx = Math.sin(boltSeed * 13.7 + b * 5.3 + s * 9.1) * baseH * 0.22;
          bx += side * baseH * 0.09 + jx;
          by += baseH * 0.16;
          ctx.lineTo(bx, by);
        }
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
    } else if (style === 'mountain_wings') {
      // 困困難：翠綠與金色發光羽毛光粒飄浮升騰
      for (let i = 0; i < 12; i++) {
        const life = (now * 1.35 + i * 0.17) % 1;
        const fx = cx + Math.sin(now * 3.5 + i * 2.1) * baseH * (0.45 + life * 0.45);
        const fy = groundY - baseH * 0.1 - life * baseH * 1.15;
        const rot = Math.sin(now * 5 + i) * 0.7;
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(rot);
        ctx.globalAlpha = Math.sin(life * Math.PI) * 0.92;
        ctx.fillStyle = i % 2 === 0 ? secondary : primary;
        ctx.beginPath();
        ctx.ellipse(0, 0, 9, 3.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-5, -0.7, 10, 1.4);
        ctx.restore();
      }
    } else if (style === 'holy_sanctuary') {
      // 奇大大：飄浮的金色與翠綠神聖能量光球與治癒十字星輝
      for (let i = 0; i < 12; i++) {
        const life = (now * 1.1 + i * 0.19) % 1;
        const angle = now * 2.4 + i * ((Math.PI * 2) / 12);
        const rx = cx + Math.cos(angle) * baseH * 0.52;
        const ry = groundY - baseH * 0.08 - life * baseH * 1.05;
        const alpha = Math.sin(life * Math.PI) * 0.92;
        ctx.save();
        ctx.globalAlpha = alpha;
        if (i % 3 === 0) {
          // Healing golden-green "+" sparkle
          ctx.strokeStyle = i % 2 === 0 ? '#fef08a' : '#4ade80';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(rx - 5, ry);
          ctx.lineTo(rx + 5, ry);
          ctx.moveTo(rx, ry - 5);
          ctx.lineTo(rx, ry + 5);
          ctx.stroke();
        } else {
          // Floating luminous golden energy orb
          ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#4ade80';
          ctx.shadowColor = '#fbbf24';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    ctx.restore();
  }

  // Exclusive 台灣碳纖傳說車架 behind-the-rider 2.5D matte carbon-black & gold/cyan aero frame overlay
  private drawAeroLegendBikeOverlay(baseH: number, intense: boolean, cadencePhase: number): void {
    const ctx = this.ctx;
    const now = performance.now() * 0.001;
    const stayTopY = -baseH * 0.37;
    const stayBotY = -baseH * 0.075;
    const stayTopW = baseH * 0.044;
    const stayBotW = baseH * 0.074;

    ctx.save();
    // 1. Matte stealth carbon-black bladed aero seatstays & rear triangle
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0b1120';
    ctx.lineWidth = Math.max(4.5, baseH * 0.036);
    ctx.beginPath();
    ctx.moveTo(-stayTopW, stayTopY);
    ctx.lineTo(-stayBotW, stayBotY);
    ctx.moveTo(stayTopW, stayTopY);
    ctx.lineTo(stayBotW, stayBotY);
    // Aero seatpost blade
    ctx.moveTo(0, -baseH * 0.43);
    ctx.lineTo(0, -baseH * 0.31);
    ctx.stroke();

    // 2. Electric cyan Taiwan-aero inner pinstripe along stays
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = Math.max(1.8, baseH * 0.013);
    ctx.beginPath();
    ctx.moveTo(-stayTopW * 0.92, stayTopY + baseH * 0.015);
    ctx.lineTo(-stayBotW * 0.92, stayBotY - baseH * 0.02);
    ctx.moveTo(stayTopW * 0.92, stayTopY + baseH * 0.015);
    ctx.lineTo(stayBotW * 0.92, stayBotY - baseH * 0.02);
    ctx.stroke();

    // 3. Metallic gold aero crown & dropout accents
    ctx.strokeStyle = '#ffd426';
    ctx.lineWidth = Math.max(2.2, baseH * 0.015);
    ctx.beginPath();
    ctx.moveTo(-stayTopW * 1.15, stayTopY);
    ctx.lineTo(stayTopW * 1.15, stayTopY);
    ctx.stroke();

    // Gold aero rear derailleur & dropout glint
    ctx.fillStyle = '#ffd426';
    ctx.beginPath();
    ctx.arc(stayBotW * 0.95, stayBotY, Math.max(2.4, baseH * 0.016), 0, Math.PI * 2);
    ctx.arc(-stayBotW * 0.95, stayBotY, Math.max(2.2, baseH * 0.014), 0, Math.PI * 2);
    ctx.fill();

    // 4. Deep-section carbon aero rear wheel rim with spinning cyan/gold glint
    const wheelTopY = -baseH * 0.31;
    const wheelBotY = -baseH * 0.015;
    const wheelH = wheelBotY - wheelTopY;
    const rimW = Math.max(4.5, baseH * 0.032);
    ctx.fillStyle = '#090d16';
    ctx.beginPath();
    ctx.roundRect(-rimW * 0.5, wheelTopY, rimW, wheelH, rimW * 0.5);
    ctx.fill();

    // Spinning cyan & gold rim decals on the deep carbon wheel
    const spinFrac = ((cadencePhase * 0.28) % 1 + 1) % 1;
    const glintY1 = wheelTopY + spinFrac * wheelH * 0.85;
    const glintY2 = wheelTopY + ((spinFrac + 0.5) % 1) * wheelH * 0.85;
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(-rimW * 0.45, glintY1, rimW * 0.9, Math.max(4, wheelH * 0.14));
    ctx.fillStyle = '#ffd426';
    ctx.fillRect(-rimW * 0.45, glintY2, rimW * 0.9, Math.max(3, wheelH * 0.1));

    // 5. Integrated aero carbon cockpit bar-end tips peeking out left & right
    const barX = baseH * 0.255;
    const barY = -baseH * 0.46;
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(side * barX - baseH * 0.022, barY, baseH * 0.044, baseH * 0.062, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffd426';
      ctx.fillRect(side * barX - baseH * 0.014, barY + baseH * 0.012, baseH * 0.028, baseH * 0.014);
    }

    // 6. Subtle metallic aero sheen sweeping across the carbon frame when sprinting
    if (intense) {
      const sheenT = (now * 2.4) % 1;
      const sy = stayTopY + sheenT * (stayBotY - stayTopY);
      ctx.strokeStyle = 'rgba(224, 252, 255, 0.88)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-stayBotW, sy);
      ctx.lineTo(stayBotW, sy - 4);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Sleek cyan & metallic-gold aerodynamic slipstream ribbons peeling off the Carbon Legend bike
  private drawAeroLegendSlipstream(
    cx: number,
    groundY: number,
    baseH: number,
    cadencePhase: number,
    intense: boolean,
  ): void {
    const ctx = this.ctx;
    const now = performance.now() * 0.001;
    const alphaBase = intense ? 0.82 : 0.42;

    ctx.save();
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const startX = cx + side * baseH * 0.24;
      const startY = groundY - baseH * 0.44;
      const wave = Math.sin(now * 14 + side * 1.4 + cadencePhase * 0.5) * 6;
      const endX = cx + side * baseH * (intense ? 0.58 : 0.42);
      const endY = groundY - baseH * 0.02 + wave;

      const grad = ctx.createLinearGradient(startX, startY, endX, endY);
      grad.addColorStop(0, `rgba(34, 211, 238, ${alphaBase})`);
      grad.addColorStop(0.55, `rgba(255, 212, 38, ${alphaBase * 0.85})`);
      grad.addColorStop(1, 'rgba(34, 211, 238, 0)');

      ctx.strokeStyle = grad;
      ctx.lineWidth = intense ? 4.2 : 2.6;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(
        cx + side * baseH * 0.36,
        groundY - baseH * 0.24 + wave * 0.6,
        endX,
        endY,
      );
      ctx.stroke();

      // Secondary crisp inner white-cyan aero filament during sprint
      if (intense) {
        ctx.strokeStyle = `rgba(224, 252, 255, ${alphaBase * 0.78})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cx + side * baseH * 0.14, groundY - baseH * 0.32);
        ctx.quadraticCurveTo(
          cx + side * baseH * 0.28,
          groundY - baseH * 0.16 - wave * 0.5,
          cx + side * baseH * 0.44,
          groundY + 12,
        );
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawRain(intensity: number, windForce: number): void {
    const ctx = this.ctx;
    const count = Math.floor(110 * intensity);
    const t = performance.now() * 0.001;
    ctx.save();
    ctx.strokeStyle = `rgba(210, 235, 255, ${0.45 * intensity})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const rx = ((i * 97.3 + t * (280 + windForce * 360)) % (this.width + 100)) - 50;
      const ry = ((i * 53.7 + t * 920) % (this.height + 60)) - 30;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + windForce * 14 - 4, ry + 24);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawWindLines(windForce: number, headwind: number): void {
    const ctx = this.ctx;
    const t = performance.now() * 0.001;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const count = 14 + Math.floor(headwind * 14);
    for (let i = 0; i < count; i++) {
      const y = ((i * 71.9) % (this.height * 0.72)) + this.height * 0.14;
      const dir = windForce >= 0 ? 1 : -1;
      const x = ((i * 193 + t * 680 * dir) % (this.width + 180) + (this.width + 180)) % (this.width + 180) - 90;
      ctx.moveTo(x, y);
      ctx.lineTo(x + dir * (52 + headwind * 42), y + 4);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Radial speed lines, subtle high-speed/sprint edge vignette & W' Red Zone pulse
  private drawSpeedLines(state: RenderContextState): void {
    const ctx = this.ctx;
    const cx = this.width / 2;
    const cy = this.height * 0.5;
    const nowSec = performance.now() * 0.001;
    const t = nowSec * 18;
    const ult = state.ultimateActive;
    const fx = Math.max(0, Math.min(1, state.speedFxIntensity));
    const vigAmt = Math.max(0, Math.min(1, state.vignetteIntensity));
    const redAmt = Math.max(0, Math.min(1, state.redZoneIntensity));
    const intense = ult || state.riderStandingBlend > 0.35 || state.sprinting || state.boostActive;
    const minDim = Math.min(this.width, this.height);
    const outerR = Math.hypot(this.width, this.height) * 0.68;

    ctx.save();
    if (fx > 0.04) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.25 + fx * 0.75);
      const count = ult ? 44 : Math.max(12, Math.round(12 + fx * 22));
      for (let i = 0; i < count; i++) {
        const baseAngle = (i / count) * Math.PI * 2;
        const jitter = Math.sin(t * 1.4 + i * 2.3) * 0.032;
        const angle = baseAngle + jitter;
        const innerFrac = ult
          ? 0.36 + ((i * 11 + Math.floor(t * 9)) % 8) * 0.022
          : intense
            ? 0.44 + ((i * 13 + Math.floor(t * 7)) % 9) * 0.022
            : 0.54 + ((i * 17 + Math.floor(t * 4)) % 8) * 0.024;
        const innerR = minDim * innerFrac;

        if (intense && i % 3 === 0) {
          const halfSpread = 0.013 + (i % 2) * 0.008;
          ctx.fillStyle = ult
            ? i % 6 === 0
              ? `${state.character.ultimate.secondaryColor}77`
              : `${state.character.ultimate.primaryColor}66`
            : i % 6 === 0
              ? `${state.character.accentColor}55`
              : 'rgba(15, 23, 42, 0.22)';
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
          ctx.lineTo(cx + Math.cos(angle - halfSpread) * outerR, cy + Math.sin(angle - halfSpread) * outerR);
          ctx.lineTo(cx + Math.cos(angle + halfSpread) * outerR, cy + Math.sin(angle + halfSpread) * outerR);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.strokeStyle = ult
            ? i % 2 === 0
              ? `${state.character.ultimate.secondaryColor}dd`
              : 'rgba(255, 255, 255, 0.85)'
            : intense
              ? i % 4 === 1
                ? 'rgba(255, 244, 179, 0.72)'
                : 'rgba(255, 255, 255, 0.62)'
              : 'rgba(255, 255, 255, 0.32)';
          ctx.lineWidth = ult ? 3.8 : 1.5 + fx * 1.2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
          ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Subtle edge vignette during high speed, out-of-saddle sprinting, or Ultimate
    if (ult) {
      const vig = ctx.createRadialGradient(cx, cy, minDim * 0.34, cx, cy, outerR * 0.96);
      vig.addColorStop(0, 'rgba(255, 212, 38, 0)');
      vig.addColorStop(1, `${state.character.ultimate.primaryColor}55`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, this.width, this.height);
    } else if (vigAmt > 0.03) {
      const vig = ctx.createRadialGradient(cx, cy, minDim * 0.36, cx, cy, outerR * 0.96);
      vig.addColorStop(0, 'rgba(15, 23, 42, 0)');
      vig.addColorStop(1, `rgba(15, 23, 42, ${(0.06 + vigAmt * 0.22).toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Subtle crimson heartbeat vignette pulse when W' < 25% (paired with Track 3 heartbeat audio)
    if (redAmt > 0.03) {
      const beatHz = 1.55 + redAmt * 0.85;
      const pulse = 0.55 + 0.45 * Math.pow(Math.max(0, Math.sin(nowSec * Math.PI * beatHz)), 3);
      const redVig = ctx.createRadialGradient(cx, cy, minDim * 0.38, cx, cy, outerR * 0.98);
      redVig.addColorStop(0, 'rgba(239, 68, 68, 0)');
      redVig.addColorStop(1, `rgba(220, 38, 38, ${(redAmt * pulse * 0.28).toFixed(3)})`);
      ctx.fillStyle = redVig;
      ctx.fillRect(0, 0, this.width, this.height);
    }
    ctx.restore();
  }

  // Dramatic Anime Portrait Cut-In Banner (with Hero Japanese Hot-Blooded Calligraphy Cut-In for Ultimate Skills!)
  private drawAnimeCutIn(state: RenderContextState): void {
    const cut = state.animeCutIn;
    if (!cut || cut.timer <= 0) return;

    const ctx = this.ctx;
    const elapsed = cut.maxTimer - cut.timer;
    const slideIn = Math.min(1, elapsed / 0.14);
    const slideOut = Math.min(1, cut.timer / 0.22);
    const vis = Math.min(slideIn, slideOut);
    const portraitKey = `portrait_${cut.charId ?? state.character.id}`;
    const pImg = this.images[portraitKey];

    // HERO ULTIMATE SKILL JAPANESE HOT-BLOODED ANIME CUT-IN!
    if (cut.isUltimate) {
      const compact = this.width < 560 || this.height < 460;
      const secColor = cut.secondaryColor ?? '#ffd426';
      const bandH = compact ? 98 : 134;
      const bandY = Math.max(84, this.height * 0.29 - bandH / 2);
      const slideX = (1 - slideIn) * this.width * 0.72 - (1 - slideOut) * this.width * 0.45;
      const microShakeX = elapsed < 0.35 ? Math.sin(elapsed * 95) * (1 - elapsed / 0.35) * 6 : 0;
      const microShakeY = elapsed < 0.35 ? Math.cos(elapsed * 82) * (1 - elapsed / 0.35) * 4 : 0;

      ctx.save();
      ctx.globalAlpha = Math.min(1, vis * 1.25);

      // 1. Brief dramatic impact flash + subtle dark cinematic contrast wash
      ctx.fillStyle = `rgba(8, 15, 32, ${(vis * 0.32).toFixed(3)})`;
      ctx.fillRect(0, 0, this.width, this.height);
      if (elapsed < 0.24) {
        const fA = (1 - elapsed / 0.24) * 0.58;
        ctx.fillStyle = `rgba(255, 252, 224, ${fA.toFixed(3)})`;
        ctx.fillRect(0, 0, this.width, this.height);
      }

      // 2. Angled full-width cinema strip with dual-color energy gradient & dynamic speed slashes
      ctx.translate(slideX + microShakeX, microShakeY);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-40, bandY + 14);
      ctx.lineTo(this.width + 40, bandY - 18);
      ctx.lineTo(this.width + 40, bandY + bandH - 18);
      ctx.lineTo(-40, bandY + bandH + 14);
      ctx.closePath();

      const stripGrad = ctx.createLinearGradient(0, bandY, this.width, bandY + bandH);
      stripGrad.addColorStop(0, '#090d16');
      stripGrad.addColorStop(0.24, cut.color);
      stripGrad.addColorStop(0.58, secColor);
      stripGrad.addColorStop(0.82, cut.color);
      stripGrad.addColorStop(1, '#090d16');
      ctx.fillStyle = stripGrad;
      ctx.fill();

      ctx.save();
      ctx.clip();
      // High-energy diagonal manga action slashes & halftone glow inside strip
      const streakShift = (elapsed * 1150) % 110;
      for (let i = -3; i < 18; i++) {
        const sx = i * 86 + streakShift;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.34)' : 'rgba(15, 23, 42, 0.26)';
        ctx.beginPath();
        ctx.moveTo(sx, bandY - 26);
        ctx.lineTo(sx + (i % 3 === 0 ? 18 : 8), bandY - 26);
        ctx.lineTo(sx - 62, bandY + bandH + 26);
        ctx.lineTo(sx - 74, bandY + bandH + 26);
        ctx.closePath();
        ctx.fill();
      }
      // Subtle calligraphy ink-brush dark ribbon behind the ultimate title for crisp contrast
      ctx.fillStyle = 'rgba(9, 13, 22, 0.52)';
      ctx.beginPath();
      ctx.moveTo(this.width * 0.16, bandY + bandH * 0.22);
      ctx.lineTo(this.width * 0.94, bandY + bandH * 0.14);
      ctx.lineTo(this.width * 0.91, bandY + bandH * 0.78);
      ctx.lineTo(this.width * 0.14, bandY + bandH * 0.86);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Bold triple anime frame borders
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = secColor;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // 3. Kinetic Hero Portrait bursting out of the angled frame with radial aura!
      const pSize = bandH * 1.28;
      const px = compact ? 14 : Math.max(44, this.width * 0.1);
      const py = bandY + bandH / 2 - pSize / 2;
      const zoomPunch = elapsed < 0.22 ? 1 + (1 - elapsed / 0.22) * 0.22 : 1.0;

      if (pImg && pImg.complete && pImg.naturalWidth > 0) {
        ctx.save();
        ctx.translate(px + pSize / 2, py + pSize / 2);
        ctx.scale(zoomPunch, zoomPunch);
        ctx.rotate(-0.04);

        // Radiant glow ring behind portrait
        const pGlow = ctx.createRadialGradient(0, 0, pSize * 0.2, 0, 0, pSize * 0.72);
        pGlow.addColorStop(0, `${secColor}ee`);
        pGlow.addColorStop(0.6, `${cut.color}88`);
        pGlow.addColorStop(1, `${cut.color}00`);
        ctx.fillStyle = pGlow;
        ctx.beginPath();
        ctx.arc(0, 0, pSize * 0.72, 0, Math.PI * 2);
        ctx.fill();

        // Slanted manga portrait frame
        ctx.beginPath();
        ctx.roundRect(-pSize / 2, -pSize / 2, pSize, pSize, 18);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.drawImage(pImg, -pSize / 2, -pSize / 2, pSize, pSize);
        ctx.restore();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = secColor;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }

      // 4. Hot-blooded Badge + Calligraphy Brush Ultimate Skill Name + Effect Tag
      const tx = px + pSize + (compact ? 14 : 28);
      const maxTextW = Math.max(160, this.width - tx - 24);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';

      // "⚡ 極限爆發・奧義發動!!" badge
      ctx.font = `900 ${compact ? 11 : 13}px "Noto Sans TC", sans-serif`;
      const badgeW = compact ? 114 : 148;
      const badgeH = compact ? 18 : 23;
      ctx.fillStyle = '#090d16';
      ctx.strokeStyle = secColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(tx, bandY + (compact ? 8 : 11), badgeW, badgeH, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = secColor;
      ctx.fillText('⚡ 極限爆發・奧義發動', tx + 8, bandY + (compact ? 17 : 22.5));

      // Main Ultimate Name in bold calligraphy-style serif with kinetic slam scale
      const textSlam = elapsed < 0.18 ? 1.28 - (elapsed / 0.18) * 0.28 : 1.0;
      const mainFontSize = compact ? 22 : 38;
      ctx.save();
      ctx.translate(tx, bandY + bandH * 0.52);
      ctx.scale(textSlam, textSlam);
      ctx.font = `italic 900 ${mainFontSize}px "DFKai-SB", "BiauKai", "Kaiti TC", "Noto Serif TC", "Noto Sans TC", serif`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = compact ? 6 : 9;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText(`「${cut.text}」`, 0, 0, maxTextW);

      const textGrad = ctx.createLinearGradient(0, -mainFontSize * 0.6, 0, mainFontSize * 0.6);
      textGrad.addColorStop(0, '#ffffff');
      textGrad.addColorStop(0.55, secColor);
      textGrad.addColorStop(1, '#ffffff');
      ctx.fillStyle = textGrad;
      ctx.fillText(`「${cut.text}」`, 0, 0, maxTextW);
      ctx.restore();

      // Subtitle / Effect Tag
      const subDisplay = cut.effectTag ? `${cut.subText}｜${cut.effectTag}` : cut.subText;
      ctx.font = `900 ${compact ? 11 : 14}px "Noto Sans TC", sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#090d16';
      ctx.strokeText(subDisplay, tx + 4, bandY + bandH * 0.84, maxTextW);
      ctx.fillStyle = '#fef9c3';
      ctx.fillText(subDisplay, tx + 4, bandY + bandH * 0.84, maxTextW);

      // Corner energy burst star flash on entrance
      if (elapsed < 0.45) {
        const sT = 1 - elapsed / 0.45;
        ctx.save();
        ctx.translate(px + pSize * 0.92, bandY + 6);
        ctx.rotate(elapsed * 6);
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = sT;
        const rOuter = 26 * sT + 6;
        const rInner = rOuter * 0.28;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          const r = k % 2 === 0 ? rOuter : rInner;
          if (k === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();
      return;
    }

    // Standard compact sprint / pro overtake cut-in
    const compact = this.width < 560 || this.height < 460;
    const panelW = compact ? Math.min(220, this.width * 0.58) : 276;
    const panelH = compact ? 50 : 60;
    const x = -panelW * (1 - vis) + 14;
    const y = this.width <= 640 ? 132 : Math.max(102, this.height * 0.19);
    const slant = 14;

    ctx.save();
    ctx.globalAlpha = Math.min(1, vis * 1.15);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.moveTo(x + slant + 4, y + 4);
    ctx.lineTo(x + panelW + 4, y + 4);
    ctx.lineTo(x + panelW - slant + 4, y + panelH + 4);
    ctx.lineTo(x + 4, y + panelH + 4);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + slant, y);
    ctx.lineTo(x + panelW, y);
    ctx.lineTo(x + panelW - slant, y + panelH);
    ctx.lineTo(x, y + panelH);
    ctx.closePath();
    ctx.save();
    ctx.clip();

    const grad = ctx.createLinearGradient(x, y, x + panelW, y + panelH);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, cut.color);
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, panelW, panelH);

    const pSize = panelH;
    if (pImg && pImg.complete && pImg.naturalWidth > 0) {
      ctx.drawImage(pImg, x + 4, y, pSize, pSize);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + pSize + 8, y);
      ctx.lineTo(x + pSize - 2, y + panelH);
      ctx.stroke();
    }

    const tx = x + pSize + 12;
    ctx.font = `italic 900 ${compact ? 14 : 17}px "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0f172a';
    ctx.strokeText(cut.text, tx, y + panelH * 0.38);
    ctx.fillStyle = '#ffd426';
    ctx.fillText(cut.text, tx, y + panelH * 0.38);

    ctx.font = `800 ${compact ? 10 : 11}px "Noto Sans TC", sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(cut.subText, tx, y + panelH * 0.74);

    ctx.restore();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();
  }

  // Clean, Semi-Transparent Arcade-Racer Minimap on Right Side (uncluttered floating style)
  private drawMinimap(state: RenderContextState): void {
    const pts = state.minimapPoints;
    if (pts.length < 2) return;

    const ctx = this.ctx;
    const isShortLandscape = this.height <= 460;
    const isNarrowPortrait = this.width <= 540;

    const mapW = isShortLandscape ? 94 : isNarrowPortrait ? 96 : 118;
    const mapH = isShortLandscape ? 144 : isNarrowPortrait ? 168 : 204;
    const marginRight = 14;
    const x0 = this.width - mapW - marginRight;
    // Clear of top-right rank + utility buttons AND bottom-right touch controls
    const topSafe = isNarrowPortrait ? 156 : isShortLandscape ? 104 : 152;
    const bottomSafe = this.height - (isShortLandscape ? 92 : 114);
    const availH = Math.max(112, bottomSafe - topSafe);
    const clampedMapH = Math.min(mapH, availH);
    const y0 = Math.max(topSafe, Math.min(bottomSafe - clampedMapH, topSafe + (availH - clampedMapH) * 0.42));

    const headerH = 22;
    const plotPadX = 16;
    const plotPadTop = headerH + 15;
    const plotPadBottom = 18;
    const plotX = x0 + plotPadX;
    const plotY = y0 + plotPadTop;
    const plotW = mapW - plotPadX * 2;
    const plotH = Math.max(44, clampedMapH - plotPadTop - plotPadBottom);

    const samplePoint = (frac: number): { sx: number; sy: number; angle: number } => {
      const clamped = Math.max(0, Math.min(1, frac));
      const fIdx = clamped * (pts.length - 1);
      const i0 = Math.floor(fIdx);
      const i1 = Math.min(pts.length - 1, i0 + 1);
      const t = fIdx - i0;
      const px = pts[i0].x + (pts[i1].x - pts[i0].x) * t;
      const py = pts[i0].y + (pts[i1].y - pts[i0].y) * t;
      const dx = pts[i1].x - pts[Math.max(0, i0 - 1)].x;
      const dy = pts[i1].y - pts[Math.max(0, i0 - 1)].y;
      return {
        sx: plotX + px * plotW,
        sy: plotY + py * plotH,
        angle: Math.atan2(dy, dx),
      };
    };

    const lapLen = Math.max(1, state.lapLength || state.trackLength);
    const displayProgress = state.isLapLoop
      ? (((state.playerZ % lapLen) + lapLen) % lapLen) / lapLen
      : state.progress;
    const totalRouteKm = state.isLapLoop ? state.route.distanceKm * state.totalLaps : state.route.distanceKm;
    const remainingKm = Math.max(0, (1 - state.progress) * totalRouteKm);
    const remainLabel = state.isLapLoop
      ? `第 ${state.currentLap}/${state.totalLaps} 圈`
      : remainingKm < 1
        ? `剩 ${Math.round(remainingKm * 1000)}m`
        : `剩 ${remainingKm.toFixed(1)}km`;

    const nowSec = performance.now() * 0.001;

    ctx.save();
    // Subtle, clean semi-transparent floating glass backdrop (no heavy opaque box!)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(x0, y0, mapW, clampedMapH, 16);
    ctx.fill();
    ctx.stroke();

    // Compact remaining distance / lap pill at top of minimap
    ctx.fillStyle = state.isLapLoop ? 'rgba(2, 132, 199, 0.82)' : 'rgba(15, 23, 42, 0.68)';
    ctx.beginPath();
    ctx.roundRect(x0 + 8, y0 + 5, mapW - 16, 18, 999);
    ctx.fill();
    ctx.font = `900 ${isShortLandscape ? 10 : 11}px "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fffbeb';
    ctx.fillText(remainLabel, x0 + mapW / 2, y0 + 14.5);

    // Optional turquoise lake interior tint for Sun Moon Lake closed-loop minimap
    if (state.isLapLoop) {
      ctx.fillStyle = 'rgba(14, 165, 233, 0.28)';
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const sx = plotX + pts[i].x * plotW;
        const sy = plotY + pts[i].y * plotH;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.closePath();
      ctx.fill();
    }

    // 1. Soft dark outer casing for high legibility over bright sky/scenery
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.62)';
    ctx.lineWidth = 9.5;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const sx = plotX + pts[i].x * plotW;
      const sy = plotY + pts[i].y * plotH;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();

    // 2. Clean translucent arcade route ribbon (cyan progress, white flat, amber moderate climb, red steep >6%)
    ctx.lineWidth = 5;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const segFrac = i / (pts.length - 1);
      ctx.strokeStyle =
        segFrac <= displayProgress
          ? 'rgba(56, 189, 248, 0.96)'
          : p0.grade > 6.2
            ? 'rgba(251, 113, 133, 0.88)'
            : p0.grade > 3.2
              ? 'rgba(253, 224, 71, 0.88)'
              : 'rgba(241, 245, 249, 0.86)';
      ctx.beginPath();
      ctx.moveTo(plotX + p0.x * plotW, plotY + p0.y * plotH);
      ctx.lineTo(plotX + p1.x * plotW, plotY + p1.y * plotH);
      ctx.stroke();
    }

    // 2b. Start marker & segment checkpoint pips along the route
    if (!state.isLapLoop) {
      const startPt = samplePoint(0);
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(startPt.sx, startPt.sy, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (state.route.segments && state.route.segments.length > 1) {
      const totalSpecKm = state.route.segments.reduce((acc, s) => acc + s.distance_km, 0);
      if (totalSpecKm > 0) {
        let accumKm = 0;
        for (let s = 0; s < state.route.segments.length - 1; s++) {
          accumKm += state.route.segments[s].distance_km;
          const cpPt = samplePoint(accumKm / totalSpecKm);
          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(cpPt.sx, cpPt.sy, 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    // 3. Finish / Start-Lap checkered flag marker
    const finPt = samplePoint(state.isLapLoop ? 0 : 1);
    const poleX = Math.min(x0 + mapW - 18, finPt.sx + 4);
    const poleTopY = Math.max(y0 + headerH + 4, finPt.sy - 11);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(poleX, finPt.sy + 2);
    ctx.lineTo(poleX, poleTopY);
    ctx.stroke();

    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
        ctx.fillRect(poleX + 1 + c * 3, poleTopY + r * 4, 3, 4);
      }
    }

    // 4. Clean circular rival dots with crisp white rings (like arcade kart minimap!)
    const trackLen = Math.max(1, state.trackLength);
    for (const npc of state.npcs) {
      const npcFrac = state.isLapLoop
        ? (((npc.z % lapLen) + lapLen) % lapLen) / lapLen
        : Math.max(0, Math.min(1, npc.z / trackLen));
      const rp = samplePoint(npcFrac);

      if (npc.tier === 'pro') {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rp.sx, rp.sy, 5.0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const col =
          npc.tier === 'climber'
            ? '#f472b6'
            : npc.tier === 'club'
              ? '#fb923c'
              : '#4ade80';
        ctx.fillStyle = col;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rp.sx, rp.sy, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 5. Prominent glowing circular player avatar portrait marker on the minimap
    const pl = samplePoint(displayProgress);
    const avatarR = isShortLandscape ? 10.5 : 12.0;
    const pulseR = avatarR + 4.0 + Math.sin(nowSec * 6.5) * 2.0;

    // Pulsing golden outer glow halo
    const haloGrad = ctx.createRadialGradient(pl.sx, pl.sy, avatarR * 0.7, pl.sx, pl.sy, pulseR + 3);
    haloGrad.addColorStop(0, 'rgba(250, 204, 21, 0.72)');
    haloGrad.addColorStop(0.6, 'rgba(250, 204, 21, 0.28)');
    haloGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(pl.sx, pl.sy, pulseR + 3, 0, Math.PI * 2);
    ctx.fill();

    // Solid circular badge backing
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(pl.sx, pl.sy, avatarR, 0, Math.PI * 2);
    ctx.fill();

    // Clipped player portrait inside circle
    const portraitImg = this.images[`portrait_${state.character.id}`];
    if (portraitImg && portraitImg.complete && portraitImg.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(pl.sx, pl.sy, avatarR - 1, 0, Math.PI * 2);
      ctx.clip();
      const pw = portraitImg.naturalWidth;
      const ph = portraitImg.naturalHeight;
      const cropSize = Math.min(pw, ph);
      const sx = (pw - cropSize) * 0.5;
      const sy = Math.max(0, (ph - cropSize) * 0.15);
      ctx.drawImage(
        portraitImg,
        sx,
        sy,
        cropSize,
        cropSize,
        pl.sx - avatarR,
        pl.sy - avatarR,
        avatarR * 2,
        avatarR * 2,
      );
      ctx.restore();
    } else {
      ctx.fillStyle = state.character.accentColor;
      ctx.beginPath();
      ctx.arc(pl.sx, pl.sy, avatarR - 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp double glowing border (accent inner + luminous white outer ring)
    ctx.strokeStyle = state.character.accentColor;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(pl.sx, pl.sy, avatarR + 0.3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(pl.sx, pl.sy, avatarR + 2.0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  private drawCallouts(callouts: FloatingCallout[]): void {
    if (callouts.length === 0) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.font = 'italic 900 22px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    for (const c of callouts) {
      const alpha = Math.max(0, Math.min(1, c.life / c.maxLife));
      ctx.globalAlpha = alpha;
      const px = this.width * c.x;
      const py = this.height * c.y;
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#0f172a';
      ctx.strokeText(c.text, px, py);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, px, py);
    }
    ctx.restore();
  }

  private drawLighthouse(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    subLabel: string,
    nowSec: number,
    clipY: number,
  ): void {
    const h = roadScale * 2.15;
    if (h < 12 || groundY - h > clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const baseW = h * 0.28;
    const topW = h * 0.16;

    // Rotating beacon light sweep
    const sweep = Math.sin(nowSec * 2.8);
    const beamLen = h * 1.4;
    const lanternY = groundY - h * 0.86;
    const beamGrad = ctx.createRadialGradient(cx, lanternY, 2, cx + sweep * beamLen * 0.45, lanternY, beamLen);
    beamGrad.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
    beamGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(cx, lanternY);
    ctx.lineTo(cx + sweep * beamLen - beamLen * 0.22, lanternY - h * 0.16);
    ctx.lineTo(cx + sweep * beamLen + beamLen * 0.22, lanternY + h * 0.16);
    ctx.closePath();
    ctx.fill();

    // Striped tower body (classic Taiwan lighthouse white/black or white/red bands)
    const isStriped = label.includes('富貴角') || label.includes('國聖');
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.2, h * 0.018);
    ctx.beginPath();
    ctx.moveTo(cx - baseW / 2, groundY);
    ctx.lineTo(cx + baseW / 2, groundY);
    ctx.lineTo(cx + topW / 2, groundY - h * 0.78);
    ctx.lineTo(cx - topW / 2, groundY - h * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (isStriped) {
      ctx.fillStyle = '#1e293b';
      for (let b = 0; b < 3; b++) {
        const yBot = groundY - h * (0.14 + b * 0.22);
        const yTop = yBot - h * 0.1;
        const t1 = (groundY - yBot) / (h * 0.78);
        const t2 = (groundY - yTop) / (h * 0.78);
        const w1 = baseW + (topW - baseW) * t1;
        const w2 = baseW + (topW - baseW) * t2;
        ctx.beginPath();
        ctx.moveTo(cx - w1 / 2, yBot);
        ctx.lineTo(cx + w1 / 2, yBot);
        ctx.lineTo(cx + w2 / 2, yTop);
        ctx.lineTo(cx - w2 / 2, yTop);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Lantern room + dome cap
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(cx - topW * 0.45, groundY - h * 0.9, topW * 0.9, h * 0.12);
    ctx.strokeRect(cx - topW * 0.45, groundY - h * 0.9, topW * 0.9, h * 0.12);

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(cx, groundY - h * 0.9, topW * 0.48, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Nameplate when close enough to read
    if (h > 48) {
      const fontSize = Math.max(10, Math.min(16, Math.round(h * 0.11)));
      ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
      const tw = ctx.measureText(label).width + 14;
      const th = fontSize + 10;
      const by = groundY - h - th - 4;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = '#ffd426';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, by, tw, th, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd426';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, by + th / 2);
      if (subLabel && h > 85) {
        ctx.font = `800 ${Math.max(9, fontSize - 3)}px "Noto Sans TC", sans-serif`;
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText(subLabel, cx, by - 9);
      }
    }
    ctx.restore();
  }

  private drawSupplyStation(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    subLabel: string,
    clipY: number,
  ): void {
    const h = roadScale * 0.85;
    if (h < 10 || groundY - h > clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const w = h * 1.45;
    // Tent legs
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1.5, h * 0.05);
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.44, groundY);
    ctx.lineTo(cx - w * 0.44, groundY - h * 0.62);
    ctx.moveTo(cx + w * 0.44, groundY);
    ctx.lineTo(cx + w * 0.44, groundY - h * 0.62);
    ctx.stroke();

    // Supply table inside tent
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(cx - w * 0.36, groundY - h * 0.28, w * 0.72, h * 0.14);

    // Vibrant blue/yellow canopy roof
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.2, h * 0.03);
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.52, groundY - h * 0.58);
    ctx.lineTo(cx, groundY - h * 0.96);
    ctx.lineTo(cx + w * 0.52, groundY - h * 0.58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Banner fascia
    ctx.fillStyle = '#ffd426';
    ctx.fillRect(cx - w * 0.48, groundY - h * 0.62, w * 0.96, h * 0.22);
    ctx.strokeRect(cx - w * 0.48, groundY - h * 0.62, w * 0.96, h * 0.22);

    if (h > 28) {
      const fontSize = Math.max(9, Math.min(15, Math.round(h * 0.17)));
      ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, groundY - h * 0.51);
      if (subLabel && h > 54) {
        ctx.font = `800 ${Math.max(9, fontSize - 2)}px "Noto Sans TC", sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.strokeText(subLabel, cx, groundY - h - 6);
        ctx.fillText(subLabel, cx, groundY - h - 6);
      }
    }
    ctx.restore();
  }

  private drawLandmarkSign(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    subLabel: string,
    clipY: number,
  ): void {
    const h = roadScale * 0.72;
    if (h < 10 || groundY - h > clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    // Sign pole
    const poleW = Math.max(2, h * 0.06);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(cx - poleW / 2, groundY - h * 0.75, poleW, h * 0.75);

    // Classic Taiwan brown/green scenic landmark board
    const boardW = Math.max(h * 1.15, 58);
    const boardH = h * 0.44;
    const bx = cx - boardW / 2;
    const by = groundY - h;
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = Math.max(1.5, h * 0.035);
    ctx.beginPath();
    ctx.roundRect(bx, by, boardW, boardH, 6);
    ctx.fill();
    ctx.stroke();

    if (h > 24) {
      const fontSize = Math.max(9, Math.min(15, Math.round(h * 0.19)));
      ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, by + boardH * (subLabel ? 0.36 : 0.5));
      if (subLabel && h > 42) {
        ctx.font = `800 ${Math.max(8, fontSize - 3)}px "Noto Sans TC", sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(subLabel, cx, by + boardH * 0.74);
      }
    }
    ctx.restore();
  }

  private drawConfetti(): void {
    const ctx = this.ctx;
    ctx.save();
    for (const p of this.confetti) {
      p.x = (p.x + p.vx * 0.016 + 1) % 1;
      p.y = (p.y + p.vy * 0.016) % 1;
      p.rot += 0.08;
      ctx.save();
      ctx.translate(p.x * this.width, p.y * this.height);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
      ctx.restore();
    }
    ctx.restore();
  }

  private stepCornerDust(dt: number, state: RenderContextState): void {
    this.dustSpawnCooldown = Math.max(0, this.dustSpawnCooldown - dt);
    const speedKmh = state.speed / 160;
    if (
      state.isPlaying &&
      !state.isParade &&
      speedKmh > 18 &&
      Math.abs(state.riderLeanRad) > 0.12 &&
      this.dustSpawnCooldown <= 0
    ) {
      this.dustSpawnCooldown = 0.045;
      const riderVisualOffsetPx = Math.max(
        -this.width * 0.14,
        Math.min(this.width * 0.14, (state.playerX - state.cameraX) * this.width * 0.34),
      );
      const rx = this.width / 2 + riderVisualOffsetPx;
      const ry = this.height * 0.915;
      const leanSign = state.riderLeanRad >= 0 ? 1 : -1;
      if (this.cornerDust.length >= 22) this.cornerDust.shift();
      this.cornerDust.push({
        x: rx - leanSign * (8 + Math.random() * 10),
        y: ry - 4 + (Math.random() - 0.5) * 6,
        vx: -leanSign * (42 + Math.random() * 58),
        vy: -(16 + Math.random() * 26),
        r: 7 + Math.random() * 7,
        life: 0.42,
        maxLife: 0.42,
      });
    }
    for (let i = this.cornerDust.length - 1; i >= 0; i--) {
      const p = this.cornerDust[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.cornerDust.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += 16 * dt;
    }
  }

  private drawCornerDust(): void {
    const ctx = this.ctx;
    ctx.save();
    for (const p of this.cornerDust) {
      const t = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = t * 0.82;
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.arc(p.x + p.r * 0.48, p.y - p.r * 0.2, p.r * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPickupSparkles(
    cx: number,
    cy: number,
    baseH: number,
    timer: number,
    color: string,
  ): void {
    const ctx = this.ctx;
    const progress = 1 - Math.max(0, Math.min(1, timer / 0.75));
    const alpha = Math.max(0, 1 - progress);
    ctx.save();
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + progress * 1.4;
      const dist = baseH * (0.24 + progress * 0.52);
      const sx = cx + Math.cos(ang) * dist;
      const sy = cy + Math.sin(ang) * dist * 0.72 - progress * 24;
      const r = (i % 2 === 0 ? 11 : 7) * (1 - progress * 0.5);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang + progress * 3);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : color;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const rad = k % 2 === 0 ? r : r * 0.34;
        if (k === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawBikePaintAndFinishOverlay(
    baseH: number,
    cadencePhase: number,
    paintColor: PaintColorDef,
    paintFinish: PaintFinishId,
    leanRad: number,
    timeOfDay: number,
    isNight: boolean,
    isSunset: boolean,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    const nowSec = performance.now() * 0.001;
    // Determine live frame stroke color (Chameleon refracts iridescence with cornering lean angle!)
    let frameStroke: string | CanvasGradient = paintColor.primaryHex;
    let rimAccent = paintColor.rimHex;

    if (paintFinish === 'chameleon') {
      const leanShiftDeg = leanRad * 260;
      const timeShiftDeg = timeOfDay * 90 + Math.sin(nowSec * 1.8) * 18;
      const h1 = (195 + leanShiftDeg + timeShiftDeg + 720) % 360;
      const h2 = (h1 + 65) % 360;
      const h3 = (h1 + 135) % 360;
      const grad = ctx.createLinearGradient(-baseH * 0.14, -baseH * 0.38, baseH * 0.14, -baseH * 0.04);
      grad.addColorStop(0, `hsl(${h1.toFixed(0)}, 92%, 62%)`);
      grad.addColorStop(0.5, `hsl(${h2.toFixed(0)}, 95%, 66%)`);
      grad.addColorStop(1, `hsl(${h3.toFixed(0)}, 90%, 58%)`);
      frameStroke = grad;
      rimAccent = `hsl(${h2.toFixed(0)}, 96%, 68%)`;
    }

    // Rear stays, seatpost & fork accents rendered crisply over the rear-view frame
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Dark anime ink outer stroke so bright paint pops cleanly on the seatstays
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(3.4, baseH * 0.026);
    ctx.beginPath();
    ctx.moveTo(-baseH * 0.015, -baseH * 0.34);
    ctx.lineTo(-baseH * 0.068, -baseH * 0.14);
    ctx.moveTo(baseH * 0.015, -baseH * 0.34);
    ctx.lineTo(baseH * 0.068, -baseH * 0.14);
    ctx.stroke();

    // Custom painted frame stays
    ctx.strokeStyle = frameStroke;
    ctx.lineWidth = Math.max(2.0, baseH * 0.016);
    ctx.beginPath();
    ctx.moveTo(-baseH * 0.015, -baseH * 0.34);
    ctx.lineTo(-baseH * 0.068, -baseH * 0.14);
    ctx.moveTo(baseH * 0.015, -baseH * 0.34);
    ctx.lineTo(baseH * 0.068, -baseH * 0.14);
    ctx.stroke();

    // Surface Finish lighting reaction (Glossy specular / Matte velvet / Chameleon iridescent gleam)
    if (paintFinish === 'glossy' || paintFinish === 'chameleon') {
      const shimmer = 0.55 + 0.45 * Math.sin(cadencePhase * 0.8 + leanRad * 6);
      const specColor = isNight
        ? `rgba(254, 240, 138, ${(0.72 * shimmer).toFixed(2)})`
        : isSunset
          ? `rgba(255, 226, 165, ${(0.78 * shimmer).toFixed(2)})`
          : `rgba(255, 255, 255, ${(0.85 * shimmer).toFixed(2)})`;
      ctx.strokeStyle = specColor;
      ctx.lineWidth = paintFinish === 'chameleon' ? 1.8 : 1.4;
      ctx.beginPath();
      ctx.moveTo(-baseH * 0.015, -baseH * 0.33);
      ctx.lineTo(-baseH * 0.056, -baseH * 0.18);
      ctx.moveTo(baseH * 0.015, -baseH * 0.33);
      ctx.lineTo(baseH * 0.056, -baseH * 0.18);
      ctx.stroke();
    } else {
      // Matte subtle satin soft rim highlight
      ctx.strokeStyle = isSunset ? 'rgba(253, 186, 116, 0.25)' : 'rgba(226, 232, 240, 0.2)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-baseH * 0.016, -baseH * 0.32);
      ctx.lineTo(-baseH * 0.052, -baseH * 0.2);
      ctx.stroke();
    }

    // Subtle colored rear wheel rim stripe matching paint/chameleon finish
    const spin = ((cadencePhase * 0.36) % 1 + 1) % 1;
    ctx.fillStyle = rimAccent;
    ctx.globalAlpha = paintFinish === 'matte' ? 0.42 : 0.76;
    ctx.fillRect(-1.8, -baseH * 0.28 + spin * baseH * 0.22, 3.6, Math.max(4, baseH * 0.045));
    ctx.restore();
  }

  // Taiwanese 24H Convenience Store 3D/2.5D Street Scene (宮崎駿手繪風立體街景超商 + 騎樓休憩區 + 招牌)
  private drawConvenienceStoreSign(
    cx: number,
    groundY: number,
    roadScale: number,
    side: -1 | 1,
    label: string,
    isNight: boolean,
    clipY: number,
  ): void {
    const h = roadScale * 1.24;
    if (h < 14 || groundY - h * 1.45 > clipY) return;
    const ctx = this.ctx;

    const src = this.getFoliageSource('prop_convenience_store', isNight);
    if (src) {
      const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
      const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
      if (sw > 0 && sh > 0) {
        const dir = side === -1 ? -1 : 1;
        const spriteH = roadScale * 1.62;
        const spriteW = spriteH * (sw / sh);
        // cx is the outer road curb edge (offset 1.16 * roadScale from road center).
        // Anchor the store's road-facing front sidewalk corner (0.604*W on left, 0.396*W when flipped on right)
        // directly flush against the road curb, and apply a subtle vertical-preserving shear so the
        // front sidewalk sits completely flat on groundY (never floating) while vertical walls stay upright.
        const pivotFracX = side === -1 ? 0.604 : 0.396;
        const pivotX = cx + dir * roadScale * 0.1;
        const pivotY = groundY;
        const drawX = pivotX - spriteW * pivotFracX;
        const drawY = pivotY - spriteH * 0.96;
        const shearY = side === -1 ? -0.11 : 0.11;

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, this.width, clipY);
        ctx.clip();

        // Soft grounded contact shadow right along the store's road-facing sidewalk base
        if (groundY < clipY) {
          const shadowX = pivotX + dir * spriteW * 0.18;
          ctx.fillStyle = isNight ? 'rgba(6, 14, 30, 0.44)' : 'rgba(18, 38, 22, 0.24)';
          ctx.beginPath();
          ctx.ellipse(shadowX, groundY + 1, spriteW * 0.31, Math.max(2, spriteH * 0.032), 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Apply vertical-preserving perspective shear around the road-curb contact corner (pivotX, pivotY)
        ctx.save();
        ctx.translate(pivotX, pivotY);
        ctx.transform(1, shearY, 0, 1, 0, 0);
        ctx.translate(-pivotX, -pivotY);

        // Draw the hand-painted 2.5D convenience store sprite
        this.drawClippedSprite(src, drawX, drawY, spriteW, spriteH, clipY, side === 1);

        // Warm glowing interior storefront & pylon light spill at night
        if (isNight && roadScale >= 18) {
          const glowX = drawX + spriteW * 0.5;
          const glowY = drawY + spriteH * 0.62;
          const spill = ctx.createRadialGradient(glowX, glowY, spriteW * 0.04, glowX, glowY, spriteW * 0.34);
          spill.addColorStop(0, 'rgba(255, 247, 180, 0.36)');
          spill.addColorStop(0.55, 'rgba(254, 240, 138, 0.14)');
          spill.addColorStop(1, 'rgba(254, 240, 138, 0)');
          ctx.fillStyle = spill;
          ctx.beginPath();
          ctx.ellipse(glowX, glowY, spriteW * 0.34, spriteH * 0.24, 0, 0, Math.PI * 2);
          ctx.fill();

          // Pylon sign warm halo
          const pylonX = pivotX - dir * spriteW * 0.02;
          const pylonY = drawY + spriteH * 0.78;
          const pylonGlow = ctx.createRadialGradient(pylonX, pylonY, spriteW * 0.01, pylonX, pylonY, spriteW * 0.14);
          pylonGlow.addColorStop(0, 'rgba(255, 251, 235, 0.5)');
          pylonGlow.addColorStop(0.5, 'rgba(74, 222, 128, 0.18)');
          pylonGlow.addColorStop(1, 'rgba(255, 251, 235, 0)');
          ctx.fillStyle = pylonGlow;
          ctx.beginPath();
          ctx.arc(pylonX, pylonY, spriteW * 0.14, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
        ctx.restore();
        return;
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    // dir = -1 when store is on LEFT of road, +1 when on RIGHT of road.
    // -dir always points TOWARD the road center / vanishing point!
    const dir = side === -1 ? -1 : 1;
    const inkW = Math.max(1.1, Math.min(2.6, h * 0.015));

    // Building front-face dimensions
    const bW = h * 1.5;
    const bH = h * 0.78;
    const nearInnerX = cx + dir * h * 0.06; // corner closest to road, cleanly behind shoulder
    const nearOuterX = nearInnerX + dir * bW; // outer corner away from road
    const frontLeftX = Math.min(nearInnerX, nearOuterX);
    const by = groundY - bH;

    // 3D perspective extrusion receding toward road vanishing point (-dir, upward)
    const depthX = bW * 0.4;
    const depthY = bH * 0.28;
    const farInnerX = nearInnerX - dir * depthX;
    const farGroundY = groundY - depthY;
    const farH = bH * 0.78;
    const farRoofY = farGroundY - farH;
    const farOuterX = nearOuterX - dir * (depthX * 0.86);
    const farOuterRoofY = farRoofY;

    // Helper: linearly interpolate on the 3D receding side wall (u: 0=near..1=far, v: 0=roof..1=ground)
    const sidePt = (u: number, v: number): [number, number] => {
      const x = nearInnerX + (farInnerX - nearInnerX) * u;
      const topY = by + (farRoofY - by) * u;
      const botY = groundY + (farGroundY - groundY) * u;
      return [x, topY + (botY - topY) * v];
    };

    // 1. 3D Paved Concrete Forecourt & Curb (騎樓水泥地磚前庭 + 路緣石)
    const padNearOuter = nearOuterX + dir * h * 0.16;
    const padNearRoad = nearInnerX - dir * h * 0.34;
    const padFarRoad = farInnerX - dir * h * 0.22;
    const padFarOuter = farOuterX + dir * h * 0.06;
    const padFrontY = groundY + h * 0.035;

    ctx.fillStyle = isNight ? '#334155' : '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(padNearOuter, padFrontY);
    ctx.lineTo(padNearRoad, padFrontY);
    ctx.lineTo(padFarRoad, farGroundY + h * 0.02);
    ctx.lineTo(padFarOuter, farGroundY + h * 0.02);
    ctx.closePath();
    ctx.fill();

    // Raised curb edge & red/yellow roadside parking line
    ctx.strokeStyle = isNight ? '#475569' : '#94a3b8';
    ctx.lineWidth = Math.max(1.2, h * 0.018);
    ctx.beginPath();
    ctx.moveTo(padNearRoad, padFrontY);
    ctx.lineTo(padFarRoad, farGroundY + h * 0.02);
    ctx.stroke();

    ctx.strokeStyle = isNight ? '#b45309' : '#f59e0b';
    ctx.lineWidth = Math.max(1, h * 0.014);
    ctx.beginPath();
    ctx.moveTo(padNearRoad - dir * h * 0.04, padFrontY - h * 0.01);
    ctx.lineTo(padFarRoad - dir * h * 0.02, farGroundY + h * 0.01);
    ctx.stroke();

    // Subtle perspective tile lines on forecourt
    if (h > 44) {
      ctx.strokeStyle = isNight ? 'rgba(15, 23, 42, 0.35)' : 'rgba(100, 116, 139, 0.28)';
      ctx.lineWidth = 1;
      for (let t = 1; t <= 4; t++) {
        const f = t / 5;
        const x0 = padNearOuter + (padNearRoad - padNearOuter) * f;
        const x1 = padFarOuter + (padFarRoad - padFarOuter) * f;
        ctx.beginPath();
        ctx.moveTo(x0, padFrontY);
        ctx.lineTo(x1, farGroundY + h * 0.02);
        ctx.stroke();
      }
    }

    // Soft cast shadow under the building & awning
    ctx.fillStyle = isNight ? 'rgba(2, 6, 23, 0.52)' : 'rgba(15, 23, 42, 0.22)';
    ctx.beginPath();
    ctx.moveTo(nearOuterX - dir * h * 0.02, groundY + h * 0.05);
    ctx.lineTo(nearInnerX - dir * h * 0.14, groundY + h * 0.05);
    ctx.lineTo(farInnerX - dir * h * 0.08, farGroundY + h * 0.015);
    ctx.lineTo(nearInnerX, groundY);
    ctx.lineTo(nearOuterX, groundY);
    ctx.closePath();
    ctx.fill();

    // 2. 3D Roof Deck & Parapet Slab (立體屋頂女兒牆)
    ctx.fillStyle = isNight ? '#475569' : '#cbd5e1';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = inkW;
    ctx.beginPath();
    ctx.moveTo(nearOuterX, by);
    ctx.lineTo(nearInnerX, by);
    ctx.lineTo(farInnerX, farRoofY);
    ctx.lineTo(farOuterX, farOuterRoofY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rooftop 3D AC Chiller Units (屋頂立體冷氣主機)
    if (h > 36) {
      const drawRoofBox = (fracX: number, boxW: number, boxH: number) => {
        const rx = nearOuterX + (nearInnerX - nearOuterX) * fracX - dir * boxW * 0.35;
        const ry = by - depthY * 0.34;
        const rxLeft = Math.min(rx, rx + dir * boxW);
        const rxNear = dir === -1 ? rxLeft + boxW : rxLeft;
        const bdX = boxW * 0.32;
        const bdY = boxH * 0.3;
        // Side face
        ctx.fillStyle = isNight ? '#334155' : '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(rxNear, ry);
        ctx.lineTo(rxNear - dir * bdX, ry - bdY);
        ctx.lineTo(rxNear - dir * bdX, ry - boxH * 0.88 - bdY);
        ctx.lineTo(rxNear, ry - boxH);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Front face
        ctx.fillStyle = isNight ? '#64748b' : '#e2e8f0';
        ctx.fillRect(rxLeft, ry - boxH, boxW, boxH);
        ctx.strokeRect(rxLeft, ry - boxH, boxW, boxH);
        // Dark vent grille circle
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(rxLeft + boxW * 0.5, ry - boxH * 0.5, Math.min(boxW, boxH) * 0.28, 0, Math.PI * 2);
        ctx.fill();
      };
      drawRoofBox(0.28, bW * 0.14, bH * 0.16);
      drawRoofBox(0.54, bW * 0.11, bH * 0.13);
    }

    // 3. 3D Receding Side Wall (面向馬路的立體側牆)
    const sideWallGrad = ctx.createLinearGradient(nearInnerX, by, farInnerX, farGroundY);
    if (isNight) {
      sideWallGrad.addColorStop(0, '#94a3b8');
      sideWallGrad.addColorStop(1, '#64748b');
    } else {
      sideWallGrad.addColorStop(0, '#e2e8f0');
      sideWallGrad.addColorStop(1, '#cbd5e1');
    }
    ctx.fillStyle = sideWallGrad;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = inkW;
    ctx.beginPath();
    ctx.moveTo(nearInnerX, by);
    ctx.lineTo(farInnerX, farRoofY);
    ctx.lineTo(farInnerX, farGroundY);
    ctx.lineTo(nearInnerX, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Side Wall Recessed Perspective Window + Interior Warm Glow & Posters
    const [swTLx, swTLy] = sidePt(0.12, 0.34);
    const [swTRx, swTRy] = sidePt(0.74, 0.34);
    const [swBRx, swBRy] = sidePt(0.74, 0.88);
    const [swBLx, swBLy] = sidePt(0.12, 0.88);

    const sideWinGrad = ctx.createLinearGradient(swTLx, swTLy, swBLx, swBLy);
    if (isNight) {
      sideWinGrad.addColorStop(0, '#fef08a');
      sideWinGrad.addColorStop(0.6, '#fde68a');
      sideWinGrad.addColorStop(1, '#f59e0b');
    } else {
      sideWinGrad.addColorStop(0, '#fef9c3');
      sideWinGrad.addColorStop(0.55, '#dbeafe');
      sideWinGrad.addColorStop(1, '#93c5fd');
    }
    ctx.fillStyle = sideWinGrad;
    ctx.beginPath();
    ctx.moveTo(swTLx, swTLy);
    ctx.lineTo(swTRx, swTRy);
    ctx.lineTo(swBRx, swBRy);
    ctx.lineTo(swBLx, swBLy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1, inkW * 0.9);
    ctx.stroke();

    // Perspective interior shelf lines & colorful promo posters on side glass
    if (h > 40) {
      for (const shelfV of [0.54, 0.68, 0.8]) {
        const [sx0, sy0] = sidePt(0.15, shelfV);
        const [sx1, sy1] = sidePt(0.71, shelfV);
        ctx.strokeStyle = isNight ? 'rgba(180, 83, 9, 0.55)' : 'rgba(71, 85, 105, 0.35)';
        ctx.lineWidth = Math.max(1, h * 0.01);
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx1, sy1);
        ctx.stroke();
      }
      // Vertical window mullion
      const [mTx, mTy] = sidePt(0.43, 0.34);
      const [mBx, mBy] = sidePt(0.43, 0.88);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(1, inkW * 0.8);
      ctx.beginPath();
      ctx.moveTo(mTx, mTy);
      ctx.lineTo(mBx, mBy);
      ctx.stroke();

      // Colorful convenience store window posters (冰咖啡 / 茶葉蛋)
      const [p1x, p1y] = sidePt(0.2, 0.42);
      const [p2x, p2y] = sidePt(0.35, 0.42);
      const [p3x, p3y] = sidePt(0.35, 0.64);
      const [p4x, p4y] = sidePt(0.2, 0.64);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(p1x, p1y);
      ctx.lineTo(p2x, p2y);
      ctx.lineTo(p3x, p3y);
      ctx.lineTo(p4x, p4y);
      ctx.closePath();
      ctx.fill();

      // Side-wall outdoor AC unit near rear corner
      const [ac1x, ac1y] = sidePt(0.8, 0.68);
      const [ac2x, ac2y] = sidePt(0.95, 0.68);
      const [ac3x, ac3y] = sidePt(0.95, 0.92);
      const [ac4x, ac4y] = sidePt(0.8, 0.92);
      ctx.fillStyle = isNight ? '#475569' : '#cbd5e1';
      ctx.strokeStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(ac1x, ac1y);
      ctx.lineTo(ac2x, ac2y);
      ctx.lineTo(ac3x, ac3y);
      ctx.lineTo(ac4x, ac4y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 4. Main Front Facade Body (正面立體建築外牆)
    const wallTopY = by + bH * 0.25;
    const wallH = bH * 0.75;
    const frontWallGrad = ctx.createLinearGradient(frontLeftX, wallTopY, frontLeftX, groundY);
    if (isNight) {
      frontWallGrad.addColorStop(0, '#cbd5e1');
      frontWallGrad.addColorStop(1, '#94a3b8');
    } else {
      frontWallGrad.addColorStop(0, '#ffffff');
      frontWallGrad.addColorStop(1, '#f1f5f9');
    }
    ctx.fillStyle = frontWallGrad;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = inkW;
    ctx.fillRect(frontLeftX, wallTopY, bW, wallH);
    ctx.strokeRect(frontLeftX, wallTopY, bW, wallH);

    // Subtle dark-grey concrete base plinth along bottom of front wall
    ctx.fillStyle = isNight ? '#334155' : '#64748b';
    ctx.fillRect(frontLeftX, groundY - bH * 0.08, bW, bH * 0.08);

    // 5. Recessed 3D Glass Storefront with Warm Illuminated Interior & Shelves
    const winX = frontLeftX + bW * 0.07;
    const winY = by + bH * 0.34;
    const winW = bW * 0.86;
    const winH = bH * 0.58;
    const recessDepth = Math.max(2, h * 0.025);

    // Outer recessed dark aluminum jambs (top + side inner depth shadow)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(winX - recessDepth * 0.5, winY - recessDepth * 0.5, winW + recessDepth, winH + recessDepth * 0.5);

    // Warm glowing interior backdrop gradient
    const intGrad = ctx.createLinearGradient(winX, winY, winX, winY + winH);
    if (isNight) {
      intGrad.addColorStop(0, '#fffbeb');
      intGrad.addColorStop(0.4, '#fef08a');
      intGrad.addColorStop(1, '#fde047');
    } else {
      intGrad.addColorStop(0, '#fffbeb');
      intGrad.addColorStop(0.55, '#fef3c7');
      intGrad.addColorStop(1, '#e0f2fe');
    }
    ctx.fillStyle = intGrad;
    ctx.fillRect(winX, winY, winW, winH);

    // Interior details (ceiling light strips, stocked shelves, cool-blue drink chiller!)
    if (h > 34) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(winX, winY, winW, winH);
      ctx.clip();

      // Glowing interior ceiling fluorescent strips
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(winX + winW * 0.08, winY + winH * 0.05, winW * 0.32, Math.max(2, winH * 0.06));
      ctx.fillRect(winX + winW * 0.58, winY + winH * 0.05, winW * 0.32, Math.max(2, winH * 0.06));

      // Back refrigerated beverage cooler (cool cyan glow)
      ctx.fillStyle = isNight ? '#38bdf8' : '#7dd3fc';
      ctx.fillRect(winX + winW * 0.66, winY + winH * 0.22, winW * 0.28, winH * 0.58);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(winX + winW * 0.66, winY + winH * 0.22, winW * 0.28, winH * 0.58);

      // Left snack & bento shelf rows with colorful product blocks
      const shelfColors = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#ec4899'];
      for (let row = 0; row < 3; row++) {
        const sy = winY + winH * (0.38 + row * 0.19);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(winX + winW * 0.04, sy, winW * 0.28, Math.max(1.5, winH * 0.04));
        for (let item = 0; item < 4; item++) {
          ctx.fillStyle = shelfColors[(row * 3 + item) % shelfColors.length];
          ctx.fillRect(
            winX + winW * (0.055 + item * 0.065),
            sy - winH * 0.11,
            winW * 0.048,
            winH * 0.11,
          );
        }
      }

      // Subtle cool glass tint overlay & crisp anime diagonal specular reflections
      ctx.fillStyle = isNight ? 'rgba(255, 251, 235, 0.08)' : 'rgba(186, 230, 253, 0.26)';
      ctx.fillRect(winX, winY, winW, winH);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.beginPath();
      ctx.moveTo(winX + winW * 0.08, winY);
      ctx.lineTo(winX + winW * 0.2, winY);
      ctx.lineTo(winX + winW * 0.04, winY + winH);
      ctx.lineTo(winX - winW * 0.04, winY + winH);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(winX + winW * 0.72, winY);
      ctx.lineTo(winX + winW * 0.8, winY);
      ctx.lineTo(winX + winW * 0.64, winY + winH);
      ctx.lineTo(winX + winW * 0.58, winY + winH);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Automatic Sliding Glass Doors in Center (自動門 + 歡迎地墊)
    const doorX = winX + winW * 0.35;
    const doorW = winW * 0.3;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.2, inkW);
    ctx.strokeRect(winX, winY, winW, winH);
    ctx.strokeRect(doorX, winY, doorW, winH);
    // Center sliding door split line
    ctx.beginPath();
    ctx.moveTo(doorX + doorW * 0.5, winY);
    ctx.lineTo(doorX + doorW * 0.5, winY + winH);
    ctx.stroke();
    // Iconic horizontal safety decal stripe across automatic doors
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(doorX + 1, winY + winH * 0.48, doorW - 2, Math.max(1.5, winH * 0.055));
    ctx.fillStyle = '#f97316';
    ctx.fillRect(doorX + 1, winY + winH * 0.545, doorW - 2, Math.max(1.2, winH * 0.035));

    // Welcome mat on forecourt outside sliding doors
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(doorX + doorW * 0.1, groundY + h * 0.008);
    ctx.lineTo(doorX + doorW * 0.9, groundY + h * 0.008);
    ctx.lineTo(doorX + doorW * 0.96, groundY + h * 0.05);
    ctx.lineTo(doorX + doorW * 0.04, groundY + h * 0.05);
    ctx.closePath();
    ctx.fill();

    // 6. 3D Cantilevered Awning / Fascia Canopy (立體突出的超商招牌雨遮 + 騎樓崁燈)
    const awningPad = bW * 0.05;
    const roofH = bH * 0.27;
    const awnLeft = frontLeftX - awningPad;
    const awnRight = frontLeftX + bW + awningPad;
    const awnNearInner = dir === -1 ? awnRight : awnLeft;
    const awnFarInner = farInnerX - dir * (awningPad * 0.45);
    const awnFarRoofH = farH * 0.27;

    // 6a. Shaded underside soffit of cantilevered front awning + glowing recessed downlights
    const soffitDrop = bH * 0.055;
    ctx.fillStyle = isNight ? '#1e293b' : '#475569';
    ctx.beginPath();
    ctx.moveTo(awnLeft, by + roofH);
    ctx.lineTo(awnRight, by + roofH);
    ctx.lineTo(frontLeftX + bW, by + roofH + soffitDrop);
    ctx.lineTo(frontLeftX, by + roofH + soffitDrop);
    ctx.closePath();
    ctx.fill();

    if (h > 36) {
      for (let d = 0; d < 4; d++) {
        const lx = frontLeftX + bW * (0.14 + d * 0.24);
        const ly = by + roofH + soffitDrop * 0.5;
        ctx.fillStyle = isNight ? '#fef08a' : '#fffbeb';
        ctx.beginPath();
        ctx.ellipse(lx, ly, Math.max(2, bW * 0.025), Math.max(1.2, soffitDrop * 0.32), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6b. Side-wall 3D wrapping fascia stripes (reciding smoothly along the side roofline!)
    const drawSideFasciaBand = (v0: number, v1: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(awnNearInner, by + roofH * v0);
      ctx.lineTo(awnFarInner, farRoofY + awnFarRoofH * v0);
      ctx.lineTo(awnFarInner, farRoofY + awnFarRoofH * v1);
      ctx.lineTo(awnNearInner, by + roofH * v1);
      ctx.closePath();
      ctx.fill();
    };
    drawSideFasciaBand(0, 0.42, '#15803d'); // darker shaded green on receding side
    drawSideFasciaBand(0.42, 0.72, '#e2e8f0'); // shaded white
    drawSideFasciaBand(0.72, 1.0, '#ea580c'); // shaded orange-red
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = inkW;
    ctx.beginPath();
    ctx.moveTo(awnNearInner, by);
    ctx.lineTo(awnFarInner, farRoofY);
    ctx.lineTo(awnFarInner, farRoofY + awnFarRoofH);
    ctx.lineTo(awnNearInner, by + roofH);
    ctx.closePath();
    ctx.stroke();

    // 6c. Front fascia canopy (bright sunlit green / white / orange stripes)
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(awnLeft, by, awnRight - awnLeft, roofH);
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(awnLeft, by, awnRight - awnLeft, roofH * 0.42);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(awnLeft, by + roofH * 0.72, awnRight - awnLeft, roofH * 0.28);
    // Crisp top sunlight highlight bevel on fascia
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.fillRect(awnLeft + 1, by + 1, awnRight - awnLeft - 2, Math.max(1.5, roofH * 0.1));
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = inkW;
    ctx.strokeRect(awnLeft, by, awnRight - awnLeft, roofH);

    // Night warm light spill from storefront onto forecourt
    if (isNight) {
      const spill = ctx.createRadialGradient(
        frontLeftX + bW * 0.5,
        groundY,
        bW * 0.08,
        frontLeftX + bW * 0.5,
        groundY + h * 0.04,
        bW * 0.62,
      );
      spill.addColorStop(0, 'rgba(254, 240, 138, 0.32)');
      spill.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.ellipse(frontLeftX + bW * 0.5, groundY + h * 0.03, bW * 0.62, h * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Street-Scene Foreground Props: Outdoor Rest Table + Umbrella, Bike Rack & Trash Bin
    if (h > 40) {
      // 7a. Outdoor Patio Umbrella & Café Table (戶外休憩桌椅 + 遮陽傘)
      const umbX = nearOuterX - dir * bW * 0.14;
      const umbBaseY = groundY + h * 0.055;
      const umbH = h * 0.36;
      const umbR = h * 0.2;
      // Ground shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.beginPath();
      ctx.ellipse(umbX, umbBaseY + 2, umbR * 0.78, h * 0.035, 0, 0, Math.PI * 2);
      ctx.fill();
      // Table & two stools
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1.2, h * 0.016);
      ctx.beginPath();
      ctx.moveTo(umbX, umbBaseY);
      ctx.lineTo(umbX, umbBaseY - umbH);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(umbX - umbR * 0.55, umbBaseY - umbH * 0.38, umbR * 1.1, Math.max(2.5, h * 0.03));
      ctx.strokeRect(umbX - umbR * 0.55, umbBaseY - umbH * 0.38, umbR * 1.1, Math.max(2.5, h * 0.03));
      // Striped green-and-white 3D parasol dome
      const domeY = umbBaseY - umbH * 0.76;
      ctx.fillStyle = '#16a34a';
      ctx.beginPath();
      ctx.moveTo(umbX - umbR, domeY);
      ctx.quadraticCurveTo(umbX, domeY - umbR * 0.68, umbX + umbR, domeY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(umbX - umbR * 0.38, domeY);
      ctx.quadraticCurveTo(umbX, domeY - umbR * 0.66, umbX + umbR * 0.38, domeY);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1, inkW * 0.85);
      ctx.beginPath();
      ctx.moveTo(umbX - umbR, domeY);
      ctx.quadraticCurveTo(umbX, domeY - umbR * 0.68, umbX + umbR, domeY);
      ctx.closePath();
      ctx.stroke();

      // 7b. Cyclist Bike Rack (單車停車架) near the roadside corner
      const rackX = nearInnerX + dir * bW * 0.12;
      const rackY = groundY + h * 0.04;
      const rackW = bW * 0.2;
      const rackH = h * 0.14;
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = Math.max(1.4, h * 0.018);
      ctx.beginPath();
      ctx.moveTo(rackX - rackW * 0.5, rackY);
      ctx.lineTo(rackX - rackW * 0.5, rackY - rackH);
      ctx.lineTo(rackX + rackW * 0.5, rackY - rackH);
      ctx.lineTo(rackX + rackW * 0.5, rackY);
      ctx.stroke();
      // Cute parked road bike silhouette on rack
      const wr = rackH * 0.42;
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = Math.max(1.1, h * 0.013);
      ctx.beginPath();
      ctx.arc(rackX - rackW * 0.24, rackY - wr, wr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rackX + rackW * 0.24, rackY - wr, wr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rackX - rackW * 0.24, rackY - wr);
      ctx.lineTo(rackX, rackY - rackH * 0.95);
      ctx.lineTo(rackX + rackW * 0.24, rackY - wr);
      ctx.stroke();
    }

    // 8. 3D-Extruded Glowing Vertical Roadside Pylon Sign (立體發光超商招牌柱)
    const pylonX = nearInnerX - dir * h * 0.36;
    const pylonBaseY = groundY + h * 0.05;
    const poleW = Math.max(3, h * 0.055);
    const poleH = h * 1.12;

    // Concrete plinth at base of pylon
    ctx.fillStyle = isNight ? '#475569' : '#94a3b8';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = inkW;
    ctx.fillRect(pylonX - poleW * 1.15, pylonBaseY - h * 0.06, poleW * 2.3, h * 0.06);
    ctx.strokeRect(pylonX - poleW * 1.15, pylonBaseY - h * 0.06, poleW * 2.3, h * 0.06);

    // Cylindrical shaded steel pole (lit + shadow half)
    ctx.fillStyle = isNight ? '#64748b' : '#cbd5e1';
    ctx.fillRect(pylonX - poleW / 2, pylonBaseY - poleH, poleW, poleH - h * 0.06);
    ctx.fillStyle = isNight ? '#334155' : '#94a3b8';
    ctx.fillRect(pylonX, pylonBaseY - poleH, poleW / 2, poleH - h * 0.06);
    ctx.strokeRect(pylonX - poleW / 2, pylonBaseY - poleH, poleW, poleH - h * 0.06);

    const signW = h * 0.38;
    const signH = h * 0.36;
    const sx = pylonX - signW / 2;
    const sy = pylonBaseY - poleH - signH * 0.12;
    const signDepthX = signW * 0.24;
    const signDepthY = signH * 0.14;

    if (isNight) {
      const glow = ctx.createRadialGradient(
        pylonX,
        sy + signH * 0.5,
        signW * 0.12,
        pylonX,
        sy + signH * 0.5,
        signW * 2.1,
      );
      glow.addColorStop(0, 'rgba(255, 251, 235, 0.68)');
      glow.addColorStop(0.5, 'rgba(74, 222, 128, 0.26)');
      glow.addColorStop(1, 'rgba(255, 251, 235, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pylonX, sy + signH * 0.5, signW * 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3D Extruded Side Thickness Face of Pylon Light-Box
    const sEdgeX = dir === -1 ? sx + signW : sx;
    ctx.fillStyle = isNight ? '#475569' : '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(sEdgeX, sy + 2);
    ctx.lineTo(sEdgeX - dir * signDepthX, sy - signDepthY + 2);
    ctx.lineTo(sEdgeX - dir * signDepthX, sy + signH - signDepthY - 2);
    ctx.lineTo(sEdgeX, sy + signH - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3D Top Bevel Face of Pylon Light-Box
    ctx.fillStyle = isNight ? '#64748b' : '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(sx + 2, sy);
    ctx.lineTo(sx + signW - 2, sy);
    ctx.lineTo(sx + signW - 2 - dir * signDepthX, sy - signDepthY);
    ctx.lineTo(sx + 2 - dir * signDepthX, sy - signDepthY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Front Glowing Pylon Sign Face
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(sx, sy, signW, signH, Math.max(3, signH * 0.14));
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#16a34a';
    ctx.fillRect(sx + 2, sy + signH * 0.12, signW - 4, signH * 0.24);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(sx + 2, sy + signH * 0.72, signW - 4, signH * 0.18);

    // Small 3D "OPEN" sub-badge below main pylon box
    if (h > 42) {
      const subW = signW * 0.72;
      const subH = signH * 0.28;
      const subX = pylonX - subW / 2;
      const subY = sy + signH + h * 0.04;
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(subX, subY, subW, subH, 3);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = Math.max(1, inkW * 0.7);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = `900 ${Math.max(6, Math.min(10, Math.round(subH * 0.62)))}px "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('OPEN', pylonX, subY + subH * 0.54);
    }

    // Crisp signage typography on fascia & pylon
    if (bH > 26) {
      ctx.fillStyle = '#14532d';
      ctx.font = `900 ${Math.max(8, Math.min(14, Math.round(roofH * 0.52)))}px "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, frontLeftX + bW * 0.5, by + roofH * 0.57);

      ctx.fillStyle = '#14532d';
      ctx.font = `900 ${Math.max(7, Math.min(12, Math.round(signH * 0.28)))}px "Noto Sans TC", sans-serif`;
      ctx.fillText('24H', pylonX, sy + signH * 0.55);
    }
    ctx.restore();
  }

  // Sagging Overhead Black Power Lines connecting consecutive Taiwanese Utility Poles
  private drawPowerLines(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    minScale: number,
    clipY: number,
  ): void {
    if (minScale < 12) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const sag = Math.max(6, Math.abs(x2 - x1) * 0.08 + minScale * 0.08);
    ctx.strokeStyle = 'rgba(24, 34, 48, 0.72)';
    ctx.lineWidth = Math.max(1, Math.min(2.2, minScale * 0.008));

    for (const dy of [-minScale * 0.06, 0, minScale * 0.07]) {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 + sag + dy;
      ctx.beginPath();
      ctx.moveTo(x1, y1 + dy * 0.8);
      ctx.quadraticCurveTo(mx, my, x2, y2 + dy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Taiwanese Concrete Utility Pole (電線桿) with cross-arms, transformer, yellow/black hazard stripes & streetlamp
  private drawUtilityPole(
    cx: number,
    groundY: number,
    roadScale: number,
    side: -1 | 1,
    lampOn: boolean,
    clipY: number,
  ): void {
    const h = roadScale * 1.68;
    if (h < 18 || groundY - h > clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const pw = Math.max(2.5, h * 0.044);
    // Concrete pole body
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = Math.max(1, h * 0.012);
    ctx.fillRect(cx - pw / 2, groundY - h, pw, h);
    ctx.strokeRect(cx - pw / 2, groundY - h, pw, h);

    // Iconic Taiwanese yellow/black diagonal hazard band near base
    const bandH = h * 0.24;
    const bandY = groundY - bandH - h * 0.06;
    ctx.fillStyle = '#facc15';
    ctx.fillRect(cx - pw * 0.62, bandY, pw * 1.24, bandH);
    ctx.fillStyle = '#0f172a';
    for (let s = 0; s < 3; s++) {
      ctx.fillRect(cx - pw * 0.62, bandY + s * (bandH / 3), pw * 1.24, bandH * 0.14);
    }

    // Horizontal steel cross-arms with ceramic insulators
    const armW = h * 0.28;
    const armH = Math.max(1.8, pw * 0.55);
    ctx.fillStyle = '#64748b';
    for (const frac of [0.92, 0.84]) {
      const ay = groundY - h * frac;
      ctx.fillRect(cx - armW / 2, ay, armW, armH);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(cx - armW * 0.44, ay - armH * 0.7, armH * 0.7, armH * 0.7);
      ctx.fillRect(cx + armW * 0.44 - armH * 0.7, ay - armH * 0.7, armH * 0.7, armH * 0.7);
      ctx.fillStyle = '#64748b';
    }

    // Pole-mounted cylindrical transformer canister
    if (h > 48) {
      const trW = pw * 2.2;
      const trH = h * 0.12;
      const trX = cx + side * pw * 0.6;
      const trY = groundY - h * 0.76;
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(trX, trY, trW, trH);
      ctx.strokeRect(trX, trY, trW, trH);
    }

    // Curved streetlamp arm reaching toward the road
    const armDir = -side;
    const lampX = cx + armDir * h * 0.24;
    const lampY = groundY - h * 0.94;
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = Math.max(1.5, pw * 0.45);
    ctx.beginPath();
    ctx.moveTo(cx, groundY - h * 0.88);
    ctx.quadraticCurveTo(cx + armDir * h * 0.12, groundY - h * 1.0, lampX, lampY);
    ctx.stroke();

    // Warm yellow streetlight glow at sunset/night!
    if (lampOn) {
      const glowR = Math.max(12, h * 0.45);
      const glow = ctx.createRadialGradient(lampX, lampY, 2, lampX, lampY, glowR);
      glow.addColorStop(0, 'rgba(255, 250, 205, 0.92)');
      glow.addColorStop(0.35, 'rgba(253, 224, 71, 0.42)');
      glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lampX, lampY, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = lampOn ? '#fef9c3' : '#94a3b8';
    ctx.beginPath();
    ctx.ellipse(lampX, lampY, Math.max(2.5, pw * 0.9), Math.max(1.5, pw * 0.45), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Taiwanese Orange-Hooded Convex Road Mirror (宮崎駿手繪風轉彎反射鏡) on yellow/black striped pole
  private drawConvexMirror(
    cx: number,
    groundY: number,
    roadScale: number,
    side: -1 | 1,
    isNight: boolean,
    clipY: number,
  ): void {
    const h = roadScale * 0.96;
    if (h < 12 || groundY - h > clipY) return;
    const ctx = this.ctx;

    const src = this.getFoliageSource('prop_convex_mirror', isNight);
    if (src) {
      const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
      const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
      if (sw > 0 && sh > 0) {
        const w = h * (sw / sh);
        const drawX = cx - w * 0.5;
        const drawY = groundY - h + h * 0.015;

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, this.width, clipY);
        ctx.clip();

        // Grounded contact shadow beneath mirror base plate
        if (groundY < clipY) {
          ctx.fillStyle = isNight ? 'rgba(6, 14, 30, 0.42)' : 'rgba(18, 42, 22, 0.26)';
          ctx.beginPath();
          ctx.ellipse(cx, groundY + h * 0.01, w * 0.24, Math.max(1.8, h * 0.028), 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Draw hand-painted Miyazaki-style convex mirror (flip on right side so reflected road curves naturally)
        this.drawClippedSprite(src, drawX, drawY, w, h, clipY, side === 1);

        // Subtle live specular glass glint on the convex lens during daytime when close enough
        if (!isNight && h > 42) {
          const mirrorCenterY = drawY + h * 0.215;
          const glintX = cx + (side === 1 ? 1 : -1) * w * 0.14;
          const glintY = mirrorCenterY - h * 0.055;
          const glintR = Math.max(2, h * 0.045);
          if (glintY - glintR < clipY) {
            const glint = ctx.createRadialGradient(glintX, glintY, 0, glintX, glintY, glintR);
            glint.addColorStop(0, 'rgba(255, 255, 250, 0.55)');
            glint.addColorStop(0.45, 'rgba(255, 255, 240, 0.16)');
            glint.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = glint;
            ctx.beginPath();
            ctx.arc(glintX, glintY, glintR, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        ctx.restore();
        return;
      }
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    // Yellow/orange and black hazard-striped pole (matching Taiwanese mountain roads!)
    const pw = Math.max(2.4, h * 0.06);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = Math.max(1, h * 0.018);
    ctx.fillRect(cx - pw / 2, groundY - h * 0.78, pw, h * 0.78);
    ctx.fillStyle = '#1e293b';
    for (let s = 0; s < 4; s++) {
      ctx.fillRect(cx - pw / 2, groundY - h * (0.16 + s * 0.16), pw, h * 0.065);
    }
    ctx.strokeRect(cx - pw / 2, groundY - h * 0.78, pw, h * 0.78);

    // Orange convex hood + glossy cel-shaded sky-and-road mirror face
    const r = Math.max(4.5, h * 0.21);
    const my = groundY - h * 0.85;
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(cx, my, r * 1.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Convex reflection gradient (sky blue top -> soft green trees -> asphalt bottom)
    const mGrad = ctx.createLinearGradient(cx, my - r, cx, my + r);
    mGrad.addColorStop(0, '#e0f2fe');
    mGrad.addColorStop(0.45, '#93c5fd');
    mGrad.addColorStop(0.68, '#86efac');
    mGrad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = mGrad;
    ctx.beginPath();
    ctx.arc(cx, my, r * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glossy anime diagonal highlight streak on mirror lens
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = Math.max(1.4, r * 0.16);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, my, r * 0.62, -Math.PI * 0.82, -Math.PI * 0.35);
    ctx.stroke();
    ctx.restore();
  }

  // Realistic Lush Taiwanese Roadside Tree (Camphor / Banyan / Mountain Cypress)
  private drawAnimeTree(
    cx: number,
    groundY: number,
    roadScale: number,
    side: -1 | 1,
    segIdx: number,
    isNight: boolean,
    clipY: number,
    sceneryStyle: SceneryStyle = 'route_139',
  ): void {
    const seed = (Math.imul(segIdx + 17, 2654435761) ^ (side === -1 ? 0x517cc1b7 : 0x9e3779b9)) >>> 0;
    const h = roadScale * (1.74 + ((seed % 100) / 100) * 0.42);
    if (h < 14 || groundY - h > clipY) return;

    const speciesRoll = (seed >>> 8) % 100;
    let spriteKey: string;
    if (sceneryStyle === 'wuling') {
      spriteKey = speciesRoll < 72 ? 'tree_mountain' : 'prop_pine';
    } else if (sceneryStyle === 'route_139') {
      spriteKey = speciesRoll < 48 ? 'tree_camphor' : speciesRoll < 84 ? 'tree_banyan' : 'tree_mountain';
    } else {
      spriteKey = speciesRoll < 38 ? 'tree_camphor' : speciesRoll < 68 ? 'tree_banyan' : 'tree_mountain';
    }

    const src = this.getFoliageSource(spriteKey, isNight);
    if (src) {
      const ctx = this.ctx;
      const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
      const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
      const w = h * (sw / Math.max(1, sh));
      const flipX = ((seed >>> 16) & 1) === 1;

      // Grounded cast shadow under the tree canopy & roots
      if (groundY < clipY) {
        ctx.fillStyle = isNight ? 'rgba(6, 18, 14, 0.44)' : 'rgba(18, 48, 24, 0.28)';
        ctx.beginPath();
        ctx.ellipse(cx, groundY + h * 0.012, w * 0.34, Math.max(2, h * 0.032), 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const drawX = cx - w * 0.5;
      const drawY = groundY - h + h * 0.025;
      this.drawClippedSprite(src, drawX, drawY, w, h, clipY, flipX);

      // Tuck a small natural fern/grass clump around foreground tree roots for organic grounding
      if (roadScale >= 38 && groundY < clipY) {
        const rootTuftKey = (seed & 1) === 0 ? 'foliage_ferns' : 'foliage_wildflowers';
        const tuftSrc = this.getFoliageSource(rootTuftKey, isNight);
        if (tuftSrc) {
          const th = roadScale * 0.24;
          const tw = th * 2.0;
          this.drawClippedSprite(tuftSrc, cx - tw * 0.5, groundY - th + th * 0.14, tw, th, clipY, !flipX);
        }
      }
      return;
    }

    // Lightweight fallback while images are still loading
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();
    const trunkW = Math.max(3, h * 0.085);
    ctx.fillStyle = isNight ? '#332419' : '#65462b';
    ctx.fillRect(cx - trunkW * 0.5, groundY - h * 0.56, trunkW, h * 0.56);
    ctx.fillStyle = isNight ? '#164e32' : '#358542';
    ctx.beginPath();
    ctx.arc(cx, groundY - h * 0.68, h * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Lush Roadside Wild Grass Tufts, Ferns & Taiwanese Wildflowers Along Road Verges
  private drawRoadsideFoliage(
    segIdx: number,
    roadCenterX: number,
    groundY: number,
    roadScale: number,
    clipY: number,
    leftWater: boolean,
    rightWater: boolean,
    segPct: number,
    sceneryStyle: SceneryStyle,
    isNight: boolean,
  ): void {
    if (groundY - roadScale * 0.4 > clipY) return;
    const isHighAlpine = sceneryStyle === 'wuling' && segPct > 0.55;
    const drawVerge = isHighAlpine ? segIdx % 4 === 0 : segIdx % 2 === 0;
    const drawOuter = !isHighAlpine && roadScale >= 18 && segIdx % 3 === 1;
    if (!drawVerge && !drawOuter) return;

    const wildflowers = this.getFoliageSource('foliage_wildflowers', isNight);
    const ferns = this.getFoliageSource('foliage_ferns', isNight);
    if (!wildflowers && !ferns) return;

    const drawTuft = (side: -1 | 1, offsetMult: number, heightMult: number, hashSeed: number) => {
      const useFlowers = isHighAlpine ? true : (hashSeed % 100) < 56;
      const src = (useFlowers ? wildflowers : ferns) ?? wildflowers ?? ferns;
      if (!src) return;
      const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
      const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
      const th = roadScale * heightMult * (isHighAlpine ? 0.68 : 1.0);
      if (th < 4) return;
      const tw = th * (sw / Math.max(1, sh));
      const tx = roadCenterX + side * offsetMult * roadScale;
      const flipX = ((hashSeed >>> 7) & 1) === 1;
      // Slightly sink bottom edge so roots blend seamlessly into the grass ground
      this.drawClippedSprite(src, tx - tw * 0.5, groundY - th + th * 0.12, tw, th, clipY, flipX);
    };

    if (drawVerge) {
      if (!leftWater) {
        const hL = (Math.imul(segIdx + 31, 1597334677) ^ 0x27d4eb2d) >>> 0;
        const offL = 1.24 + ((hL % 100) / 100) * 0.24;
        const sclL = 0.24 + (((hL >>> 9) % 100) / 100) * 0.14;
        drawTuft(-1, offL, sclL, hL);
      }
      if (!rightWater) {
        const hR = (Math.imul(segIdx + 53, 2246822519) ^ 0x165667b1) >>> 0;
        const offR = 1.24 + ((hR % 100) / 100) * 0.24;
        const sclR = 0.24 + (((hR >>> 9) % 100) / 100) * 0.14;
        drawTuft(1, offR, sclR, hR);
      }
    }

    if (drawOuter) {
      if (!leftWater) {
        const hL2 = (Math.imul(segIdx + 79, 3266489917) ^ 0x85ebca6b) >>> 0;
        const offL2 = 1.88 + ((hL2 % 100) / 100) * 1.15;
        const sclL2 = 0.22 + (((hL2 >>> 10) % 100) / 100) * 0.13;
        drawTuft(-1, offL2, sclL2, hL2);
      }
      if (!rightWater) {
        const hR2 = (Math.imul(segIdx + 97, 668265263) ^ 0xc2b2ae35) >>> 0;
        const offR2 = 1.88 + ((hR2 % 100) / 100) * 1.15;
        const sclR2 = 0.22 + (((hR2 >>> 10) % 100) / 100) * 0.13;
        drawTuft(1, offR2, sclR2, hR2);
      }
    }
  }

  // Lush Realistic Overhanging Leafy Tree Canopy Framing the Upper Left & Right Corners
  private drawOverhangCanopy(playerZ: number, isNight: boolean): void {
    const ctx = this.ctx;
    const sway = Math.sin(playerZ * 0.00055) * 10;
    const w = this.width;
    const h = this.height;
    const scale = Math.min(w, h) / 720;

    const canopySrc = this.getFoliageSource('canopy_overhang', isNight);
    if (canopySrc) {
      // Crop tightly around the leafy branch bounds (x: 42..468, y: 198..508) in the 512x512 sprite
      const sx = 42;
      const sy = 198;
      const sw = 426;
      const sh = 310;
      const dw = 290 * scale;
      const dh = dw * (sh / sw);

      ctx.save();
      ctx.globalAlpha = isNight ? 0.9 : 0.96;

      // Upper-left overhanging camphor bough
      ctx.drawImage(canopySrc, sx, sy, sw, sh, -22 * scale + sway * 0.35, -24 * scale, dw, dh);

      // Upper-right mirrored overhanging camphor bough
      ctx.save();
      ctx.translate(w + 22 * scale - sway * 0.35, -22 * scale);
      ctx.scale(-1, 1);
      ctx.drawImage(canopySrc, sx, sy, sw, sh, 0, 0, dw * 1.04, dh * 1.04);
      ctx.restore();

      ctx.restore();
      return;
    }

    // Subtle fallback while sprite loads
    ctx.save();
    ctx.fillStyle = isNight ? 'rgba(15, 52, 32, 0.72)' : 'rgba(38, 108, 48, 0.72)';
    ctx.beginPath();
    ctx.arc(-10, 0, 88 * scale, 0, Math.PI * 2);
    ctx.arc(w + 10, 0, 92 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Coastal Concrete Tetrapods (消波塊) along Taiwan seawalls
  private drawTetrapodCluster(
    cx: number,
    groundY: number,
    roadScale: number,
    isNight: boolean,
    clipY: number,
  ): void {
    const s = roadScale * 0.28;
    if (s < 5 || groundY - s > clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const bodyCol = isNight ? '#475569' : '#cbd5e1';
    const hiCol = isNight ? '#64748b' : '#f1f5f9';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = Math.max(1, s * 0.06);

    for (const dx of [-s * 0.55, s * 0.42]) {
      const tx = cx + dx;
      const ty = groundY - s * 0.25;
      // Stylized 3-legged Q-version tetrapod silhouette
      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.moveTo(tx, ty - s * 0.65);
      ctx.lineTo(tx + s * 0.22, ty - s * 0.15);
      ctx.lineTo(tx + s * 0.62, ty + s * 0.28);
      ctx.lineTo(tx + s * 0.24, ty + s * 0.35);
      ctx.lineTo(tx, ty + s * 0.08);
      ctx.lineTo(tx - s * 0.24, ty + s * 0.35);
      ctx.lineTo(tx - s * 0.62, ty + s * 0.28);
      ctx.lineTo(tx - s * 0.22, ty - s * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crisp cel-shaded top highlight
      ctx.fillStyle = hiCol;
      ctx.beginPath();
      ctx.arc(tx, ty - s * 0.36, s * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
