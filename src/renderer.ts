import { drawStickerCanvas } from './bikeCustom';
import { getCharacterById } from './data';
import { ParadeRenderer } from './parade';
import { PodiumRenderer } from './podium';
import { ROAD_WIDTH, RUMBLE_LENGTH, SEGMENT_LENGTH } from './road';
import type {
  AnimeCutInState,
  BanterExpr,
  BgTheme,
  BikeStickersConfig,
  CharacterDef,
  FloatingCallout,
  HighwayType,
  MinimapPoint,
  NpcEntity,
  PaintColorDef,
  PaintFinishId,
  PaintPatternId,
  PhotoCheckInFx,
  PhotoLandmarkKind,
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
  paintPattern?: PaintPatternId;
  bikeStickers?: BikeStickersConfig;
  wheelRimDepthMm?: number;
  wheelTier?: 1 | 2 | 3;
  wheelSpecialty?: 'balanced' | 'climb' | 'aero';
  rotorStyle?: 'steel' | 'cooling' | 'pro_dark';
  bikeTubeProfile?: import('./types').FrameTubeProfile;
  riderMood: RiderMood;
  pickupSparkleTimer: number;
  pickupSparkleColor: string;
  photoCheckInFx?: PhotoCheckInFx | null;
  checkedPhotoSpotIds?: ReadonlySet<string>;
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
  paradeZ: number;
  paradeWaveTimer: number;
  isPodium: boolean;
  podiumTime: number;
  raceResult: RaceResult | null;
  altitudeM?: number;
  ambientTempC?: number;
  coldIntensity?: number;      // 0..1 high-altitude chill intensity
  coldWarningActive?: boolean; // true when body heat drops (coasting/low energy in cold)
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

type LightingMode = 'noon' | 'dawn' | 'sunset' | 'night' | 'rain';

interface SceneryAtmosphere {
  mode: LightingMode;
  fogRgb: [number, number, number];
  tintRgb: [number, number, number];
  tintAlpha: number;
  fogStrength: number;
  isNight: boolean;
  isSunset: boolean;
  isDawn: boolean;
  lampsOn: boolean;
}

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
  private wulingRoadFreeCache: Map<number, HTMLCanvasElement> = new Map();
  private tintedSpriteCache: Map<string, HTMLCanvasElement> = new Map();
  private hexRgbCache: Map<string, [number, number, number]> = new Map();
  private ready = false;
  private podiumRenderer = new PodiumRenderer();
  private paradeRenderer = new ParadeRenderer();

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

  public resetParade(): void {
    this.paradeRenderer.reset();
  }

  public stepParade(dt: number, paradeZ: number): void {
    this.paradeRenderer.step(dt, paradeZ);
  }

  public triggerParadeBurst(count = 36): void {
    this.paradeRenderer.triggerPetalBurst(count, 0.5, 0.42);
  }

  public getParadeTrackLength(): number {
    return this.paradeRenderer.getTrackLength();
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
      wuling_stage_01: 'assets/backgrounds/wuling_stage_01.png',
      wuling_stage_02: 'assets/backgrounds/wuling_stage_02.png',
      wuling_stage_03: 'assets/backgrounds/wuling_stage_03.png',
      wuling_stage_04: 'assets/backgrounds/wuling_stage_04.png',
      wuling_stage_05: 'assets/backgrounds/wuling_stage_05.png',
      wuling_stage_06: 'assets/backgrounds/wuling_stage_06.png',
      wuling_stage_07: 'assets/backgrounds/wuling_stage_07.png',
      wuling_stage_08: 'assets/backgrounds/wuling_stage_08.png',
      wuling_stage_09: 'assets/backgrounds/wuling_stage_09.png',
      wuling_stage_10: 'assets/backgrounds/wuling_stage_10.png',
      rider_base: 'assets/sprites/rider_base.png',
      rider_sprint: 'assets/sprites/rider_sprint.png',
      rider_lin_base: 'assets/sprites/rider_lin_base.png',
      rider_lin_sprint: 'assets/sprites/rider_lin_sprint.png',
      rider_su_base: 'assets/sprites/rider_su_base.png',
      rider_su_sprint: 'assets/sprites/rider_su_sprint.png',
      wing_mountain_right: 'assets/sprites/wing_mountain_right.png',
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
      prop_utility_pole: 'assets/sprites/prop_utility_pole.png',
      prop_convenience_store: 'assets/sprites/prop_convenience_store.png',
      prop_convenience_store_v2: 'assets/sprites/prop_convenience_store_v2.png',
      prop_temple_archway: 'assets/sprites/prop_temple_archway.png',
      prop_roadside_shops: 'assets/sprites/prop_roadside_shops.png',
      prop_taiwan_temple: 'assets/sprites/prop_taiwan_temple.png',
      prop_mountain_cafe: 'assets/sprites/prop_mountain_cafe.png',
      landmark_wuling_deck: 'assets/sprites/landmark_wuling_deck.png',
      landmark_fengguizui_pavilion: 'assets/sprites/landmark_fengguizui_pavilion.png',
      landmark_baguashan_deck: 'assets/sprites/landmark_baguashan_deck.png',
      landmark_coastal_lighthouse: 'assets/sprites/landmark_coastal_lighthouse.png',
      landmark_sunmoon_viewpoint: 'assets/sprites/landmark_sunmoon_viewpoint.png',
      landmark_mushroom_pavilion: 'assets/sprites/landmark_mushroom_pavilion.png',
      portrait_zhan: 'assets/sprites/portrait_zhan.png',
      portrait_qiu: 'assets/sprites/portrait_qiu.png',
      portrait_jiji: 'assets/sprites/portrait_jiji.png',
      portrait_kun: 'assets/sprites/portrait_kun.png',
      portrait_qi: 'assets/sprites/portrait_qi.png',
      portrait_lin: 'assets/sprites/portrait_lin.png',
      portrait_su: 'assets/sprites/portrait_su.png',
      bg_parade_town: 'assets/backgrounds/bg_parade_town.png',
      parade_shop_1: 'assets/sprites/parade_shop_1.png',
      parade_shop_2: 'assets/sprites/parade_shop_2.png',
      parade_archway: 'assets/sprites/parade_archway.png',
      parade_fans_1: 'assets/sprites/parade_fans_1.png',
      parade_fans_2: 'assets/sprites/parade_fans_2.png',
      parade_lantern: 'assets/sprites/parade_lantern.png',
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

  private computeAtmosphere(
    theme: BgTheme,
    sceneryStyle: SceneryStyle,
    nightFactor: number,
    timeOfDay: number,
    rainIntensity: number,
  ): SceneryAtmosphere {
    const tod = Math.max(0, Math.min(1, timeOfDay));
    const isNight = nightFactor >= 0.55 || tod >= 0.82;
    const isSunset = !isNight && ((tod >= 0.58 && tod < 0.82) || (nightFactor > 0.16 && nightFactor < 0.55));
    const isDawn = !isNight && !isSunset && tod < 0.18;
    const isRain = !isNight && rainIntensity > 0.3;

    let mode: LightingMode = 'noon';
    let fogRgb: [number, number, number] =
      theme === 'coast' || sceneryStyle === 'sun_moon_lake' ? [206, 240, 255] : [214, 242, 255];
    let tintRgb: [number, number, number] = [255, 255, 255];
    let tintAlpha = 0;
    let fogStrength = 0.72;

    if (isNight) {
      mode = 'night';
      fogRgb = [28, 39, 86];
      tintRgb = [12, 24, 58];
      tintAlpha = 0.56;
      fogStrength = 0.82;
    } else if (isRain) {
      mode = 'rain';
      fogRgb = [118, 142, 168];
      tintRgb = [46, 72, 106];
      tintAlpha = 0.28;
      fogStrength = 0.92;
    } else if (isSunset) {
      mode = 'sunset';
      fogRgb = [248, 178, 108];
      tintRgb = [234, 96, 22];
      tintAlpha = 0.26;
      fogStrength = 0.82;
    } else if (isDawn) {
      mode = 'dawn';
      fogRgb = [212, 232, 248];
      tintRgb = [165, 206, 248];
      tintAlpha = 0.2;
      fogStrength = 0.88;
    }

    return {
      mode,
      fogRgb,
      tintRgb,
      tintAlpha,
      fogStrength,
      isNight,
      isSunset,
      isDawn,
      lampsOn: isNight || isSunset || tod >= 0.62,
    };
  }

  private parseHexRgb(hex: string): [number, number, number] {
    const cached = this.hexRgbCache.get(hex);
    if (cached) return cached;
    let r = 128;
    let g = 128;
    let b = 128;
    if (hex.startsWith('#') && hex.length === 7) {
      r = parseInt(hex.slice(1, 3), 16);
      g = parseInt(hex.slice(3, 5), 16);
      b = parseInt(hex.slice(5, 7), 16);
    }
    const rgb: [number, number, number] = [r, g, b];
    this.hexRgbCache.set(hex, rgb);
    return rgb;
  }

  private blendHexWithAtmosphere(hex: string, atmos: SceneryAtmosphere, fogFactor: number, applyTint = true): string {
    const f = Math.max(0, Math.min(0.9, fogFactor));
    const ta = applyTint && !atmos.isNight ? atmos.tintAlpha * 0.45 : 0;
    if (f < 0.01 && ta < 0.01) return hex;
    const [br, bg, bb] = this.parseHexRgb(hex);
    let r = br;
    let g = bg;
    let b = bb;
    if (ta > 0.01) {
      r += (atmos.tintRgb[0] - r) * ta;
      g += (atmos.tintRgb[1] - g) * ta;
      b += (atmos.tintRgb[2] - b) * ta;
    }
    if (f > 0.01) {
      r += (atmos.fogRgb[0] - r) * f;
      g += (atmos.fogRgb[1] - g) * f;
      b += (atmos.fogRgb[2] - b) * f;
    }
    return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
  }

  private drawPropContactShadow(
    cx: number,
    groundY: number,
    rx: number,
    ry: number,
    clipY: number,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    alphaScale = 1,
  ): void {
    if (groundY >= clipY || rx < 2 || ry < 1 || fogFactor > 0.84) return;
    const ctx = this.ctx;
    const baseAlpha = (atmos.isNight ? 0.46 : atmos.isSunset ? 0.32 : 0.3) * (1 - fogFactor * 0.85) * alphaScale;
    if (baseAlpha < 0.03) return;
    ctx.save();
    ctx.translate(cx, groundY + Math.max(0.8, ry * 0.14));
    ctx.scale(1, Math.max(0.14, ry / Math.max(1, rx)));
    const grad = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
    const col = atmos.isNight ? '4, 10, 26' : atmos.isSunset ? '28, 18, 16' : '14, 30, 18';
    grad.addColorStop(0, `rgba(${col}, ${baseAlpha.toFixed(3)})`);
    grad.addColorStop(0.62, `rgba(${col}, ${(baseAlpha * 0.52).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${col}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private getWulingStageImage(stageIdx: number): HTMLImageElement | null {
    const clamped = Math.max(0, Math.min(9, stageIdx));
    const key = `wuling_stage_${String(clamped + 1).padStart(2, '0')}`;
    const img = this.images[key];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  private hasWulingStageArt(): boolean {
    return this.getWulingStageImage(0) !== null;
  }

  private getWulingStageRoadGeom(stageIdx: number): {
    vpY: number;
    vpX: number;
    topHalfW: number;
    botLeft: number;
    botRight: number;
    curveExp: number;
    cloneMaxT: number;
    terrainKind: 'forest' | 'alpine_grass' | 'rock_cliff' | 'town_stone' | 'cloud_sea';
    leftCol: string;
    leftHi: string;
    leftLo: string;
    rightCol: string;
    rightHi: string;
    rightLo: string;
    horizonCol: string;
  } {
    const geoms: Array<{
      vpY: number;
      vpX: number;
      topHalfW: number;
      botLeft: number;
      botRight: number;
      curveExp: number;
      cloneMaxT: number;
      terrainKind: 'forest' | 'alpine_grass' | 'rock_cliff' | 'town_stone' | 'cloud_sea';
      leftCol: string;
      leftHi: string;
      leftLo: string;
      rightCol: string;
      rightHi: string;
      rightLo: string;
      horizonCol: string;
    }> = [
      // 01 Geographic Center — lush subtropical foothills & palms
      { vpY: 0.54, vpX: 0.5, topHalfW: 0.018, botLeft: -0.02, botRight: 1.02, curveExp: 1.0, cloneMaxT: 0.12, terrainKind: 'forest', leftCol: '#5d844c', leftHi: '#7da85c', leftLo: '#3e5e36', rightCol: '#587f49', rightHi: '#77a058', rightLo: '#3a5a32', horizonCol: '#9bc2b8' },
      // 02 Red Bridge — river valley & bamboo forest
      { vpY: 0.485, vpX: 0.5, topHalfW: 0.018, botLeft: 0.0, botRight: 1.0, curveExp: 1.0, cloneMaxT: 0.12, terrainKind: 'forest', leftCol: '#587c4b', leftHi: '#789e5a', leftLo: '#395734', rightCol: '#54784d', rightHi: '#72995d', rightLo: '#365436', horizonCol: '#96bebc' },
      // 03 Wushe Sakura Town — mountain town concrete verge & sakura petals
      { vpY: 0.55, vpX: 0.5, topHalfW: 0.02, botLeft: 0.0, botRight: 1.0, curveExp: 1.0, cloneMaxT: 0.1, terrainKind: 'town_stone', leftCol: '#8f8b82', leftHi: '#aba69c', leftLo: '#6b675f', rightCol: '#8b877e', rightHi: '#a7a298', rightLo: '#67635b', horizonCol: '#a6c2bc' },
      // 04 Cingjing Farm — sunlit rolling green highland meadows
      { vpY: 0.5, vpX: 0.5, topHalfW: 0.018, botLeft: 0.0, botRight: 1.0, curveExp: 1.0, cloneMaxT: 0.14, terrainKind: 'alpine_grass', leftCol: '#73984e', leftHi: '#9ec066', leftLo: '#4f6e34', rightCol: '#769a50', rightHi: '#a2c468', rightLo: '#517036', horizonCol: '#9abed0' },
      // 05 High-Altitude Store — mountain pass & paved concrete apron
      { vpY: 0.545, vpX: 0.5, topHalfW: 0.018, botLeft: 0.0, botRight: 0.96, curveExp: 1.0, cloneMaxT: 0.12, terrainKind: 'town_stone', leftCol: '#698366', leftHi: '#8aa47d', leftLo: '#475e48', rightCol: '#949088', rightHi: '#b0aca3', rightLo: '#706d66', horizonCol: '#a6cadc' },
      // 06 Cuifeng Cedar Forest — misty moss, ferns & cedar floor
      { vpY: 0.51, vpX: 0.5, topHalfW: 0.022, botLeft: 0.0, botRight: 1.0, curveExp: 1.0, cloneMaxT: 0.14, terrainKind: 'forest', leftCol: '#4c6648', leftHi: '#6b875b', leftLo: '#2f4430', rightCol: '#4a6446', rightHi: '#688459', rightLo: '#2d422e', horizonCol: '#9cbab8' },
      // 07 Yuanfeng Cliff & Clouds — left cloud valley, right rocky shale cliff
      { vpY: 0.505, vpX: 0.5, topHalfW: 0.02, botLeft: 0.0, botRight: 0.98, curveExp: 1.0, cloneMaxT: 0.14, terrainKind: 'rock_cliff', leftCol: '#7b8e84', leftHi: '#a2b2a4', leftLo: '#57675f', rightCol: '#7c7666', rightHi: '#9d9582', rightLo: '#575246', horizonCol: '#a4c0cc' },
      // 08 Kunyang Cloud Ridge — sunlit golden-green alpine arrow-bamboo ridge
      { vpY: 0.405, vpX: 0.5, topHalfW: 0.015, botLeft: 0.04, botRight: 0.96, curveExp: 1.1, cloneMaxT: 0.24, terrainKind: 'alpine_grass', leftCol: '#85964e', leftHi: '#b5c46a', leftLo: '#586933', rightCol: '#889850', rightHi: '#b8c76c', rightLo: '#5a6b35', horizonCol: '#bed6e4' },
      // 09 Wuling Heaven Road — rugged alpine shale cliff & bamboo grass
      { vpY: 0.295, vpX: 0.5, topHalfW: 0.021, botLeft: 0.01, botRight: 0.99, curveExp: 1.1, cloneMaxT: 0.22, terrainKind: 'rock_cliff', leftCol: '#7e816c', leftHi: '#a4a586', leftLo: '#555848', rightCol: '#80826d', rightHi: '#a6a687', rightLo: '#575a4a', horizonCol: '#a8cce2' },
      // 10 Wuling Summit — bright sunlit sea of clouds & summit plaza
      { vpY: 0.61, vpX: 0.5, topHalfW: 0.034, botLeft: 0.0, botRight: 1.0, curveExp: 1.0, cloneMaxT: 0.16, terrainKind: 'cloud_sea', leftCol: '#8d9ca8', leftHi: '#c8dce8', leftLo: '#677784', rightCol: '#8a98a4', rightHi: '#c4d8e4', rightLo: '#657480', horizonCol: '#c6dce8' },
    ];
    return geoms[Math.max(0, Math.min(geoms.length - 1, stageIdx))];
  }

  private getWulingStagePalette(progress: number): {
    horizonRgb: [number, number, number];
    leftVergeHex: string;
    rightVergeHex: string;
    gravelHex: string;
  } {
    const stageCount = 10;
    const scaled = Math.max(0, Math.min(0.9999, progress)) * stageCount;
    const stageIdx = Math.min(stageCount - 1, Math.floor(scaled));
    const stageFrac = scaled - stageIdx;
    const nextIdx = Math.min(stageCount - 1, stageIdx + 1);
    const blendStart = 0.78;
    const rawFade =
      stageIdx < stageCount - 1 && stageFrac > blendStart
        ? (stageFrac - blendStart) / (1 - blendStart)
        : 0;
    const cf = rawFade > 0 ? rawFade * rawFade * (3 - 2 * rawFade) : 0;

    const g1 = this.getWulingStageRoadGeom(stageIdx);
    const g2 = this.getWulingStageRoadGeom(nextIdx);
    const [r1, g1c, b1] = this.parseHexRgb(g1.horizonCol);
    const [r2, g2c, b2] = this.parseHexRgb(g2.horizonCol);
    const horizonRgb: [number, number, number] = [
      Math.round(r1 + (r2 - r1) * cf),
      Math.round(g1c + (g2c - g1c) * cf),
      Math.round(b1 + (b2 - b1) * cf),
    ];
    const activeGeom = cf > 0.5 ? g2 : g1;
    const gravelHex =
      activeGeom.terrainKind === 'rock_cliff'
        ? '#8f8b80'
        : activeGeom.terrainKind === 'town_stone'
          ? '#a3a098'
          : activeGeom.terrainKind === 'cloud_sea'
            ? '#9aa5b0'
            : '#8d8c82';
    return {
      horizonRgb,
      leftVergeHex: activeGeom.leftCol,
      rightVergeHex: activeGeom.rightCol,
      gravelHex,
    };
  }

  private getWulingRoadFreeCanvas(stageIdx: number): HTMLCanvasElement | null {
    const clamped = Math.max(0, Math.min(9, stageIdx));
    const cached = this.wulingRoadFreeCache.get(clamped);
    if (cached) return cached;

    const img = this.getWulingStageImage(clamped);
    if (!img) return null;

    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const g = off.getContext('2d');
    if (!g) return null;

    // 1. Draw untouched anime stage artwork
    g.drawImage(img, 0, 0, w, h);

    const geom = this.getWulingStageRoadGeom(clamped);
    const vpY = geom.vpY * h;
    const vpX = geom.vpX * w;
    const topHalfW = geom.topHalfW * w;
    const botLeftX = geom.botLeft * w;
    const botRightX = geom.botRight * w;
    const spanY = Math.max(1, h - vpY);

    const wedgeBounds = (y: number): { lx: number; rx: number; t: number } => {
      const t = Math.max(0, Math.min(1, (y - vpY) / spanY));
      const et = Math.pow(t, geom.curveExp);
      const lx = (vpX - topHalfW) + (botLeftX - (vpX - topHalfW)) * et;
      const rx = (vpX + topHalfW) + (botRightX - (vpX + topHalfW)) * et;
      return { lx, rx, t };
    };

    // Build curved road-wedge clip path
    const traceWedgePath = (padPx = 0) => {
      const steps = 28;
      g.beginPath();
      for (let i = 0; i <= steps; i++) {
        const y = vpY - 2 + ((h + 4 - (vpY - 2)) * i) / steps;
        const { lx } = wedgeBounds(y);
        if (i === 0) g.moveTo(lx - padPx, y);
        else g.lineTo(lx - padPx, y);
      }
      for (let i = steps; i >= 0; i--) {
        const y = vpY - 2 + ((h + 4 - (vpY - 2)) * i) / steps;
        const { rx } = wedgeBounds(y);
        g.lineTo(rx + padPx, y);
      }
      g.closePath();
    };

    // 2. Seamless flanking-artwork healing across the very top crest/horizon band only:
    //    Copies actual painted distant mountains/hills/clouds from outside the narrow road tip
    //    so the horizon crest heals invisibly without ever cloning foreground guardrails!
    const cloneEndY = Math.min(h, vpY + spanY * (geom.cloneMaxT + 0.08));
    g.save();
    traceWedgePath(2);
    g.clip();
    for (let y = Math.floor(vpY - 2); y < cloneEndY; y += 2) {
      const { lx, rx, t } = wedgeBounds(y);
      const halfRoadW = Math.max(4, (rx - lx) * 0.5);
      const midX = (lx + rx) * 0.5;
      const sampleW = Math.max(10, Math.min(halfRoadW * 1.15, w * 0.08));
      const srcY = Math.max(0, Math.min(h - 3, y));
      const leftSrcX = Math.max(0, lx - sampleW - 6);
      const leftSrcW = Math.max(4, Math.min(sampleW, lx - 4 - leftSrcX));
      const rightSrcX = Math.min(w - 6, rx + 6);
      const rightSrcW = Math.max(4, Math.min(sampleW, w - rightSrcX));

      g.save();
      g.translate(midX + 6, 0);
      g.scale(-1, 1);
      g.drawImage(img, leftSrcX, srcY, leftSrcW, 3, 0, y, halfRoadW + 10, 3);
      g.restore();

      g.save();
      g.globalAlpha = 0.85;
      g.translate(midX - 6, 0);
      g.drawImage(img, rightSrcX, srcY, rightSrcW, 3, 0, y, halfRoadW + 10, 3);
      g.restore();

      if (t < geom.cloneMaxT) {
        const seamW = Math.max(6, halfRoadW * 0.24);
        g.save();
        g.globalAlpha = 0.42;
        g.drawImage(img, leftSrcX, srcY, leftSrcW, 3, midX - seamW, y, seamW * 2, 3);
        g.restore();
      }
    }

    // 3. Textured painterly roadside terrain fill for the mid-to-lower wedge
    const fadeStartT = Math.max(0.04, geom.cloneMaxT * 0.45);
    const fullTerrainT = Math.min(0.45, geom.cloneMaxT + 0.14);

    const buildTerrainBaseGrad = (colHex: string, loHex: string) => {
      const [cr, cg, cb] = this.parseHexRgb(colHex);
      const [lr, lg, lb] = this.parseHexRgb(loHex);
      const [hr, hg, hb] = this.parseHexRgb(geom.horizonCol);
      const grad = g.createLinearGradient(0, vpY, 0, h);
      grad.addColorStop(0, `rgba(${hr}, ${hg}, ${hb}, 0)`);
      grad.addColorStop(fadeStartT, `rgba(${cr}, ${cg}, ${cb}, 0.18)`);
      grad.addColorStop(fullTerrainT, `rgba(${cr}, ${cg}, ${cb}, 0.96)`);
      grad.addColorStop(1, `rgba(${lr}, ${lg}, ${lb}, 1)`);
      return grad;
    };

    g.fillStyle = buildTerrainBaseGrad(geom.leftCol, geom.leftLo);
    g.fillRect(0, vpY, vpX + 12, spanY + 4);
    g.fillStyle = buildTerrainBaseGrad(geom.rightCol, geom.rightLo);
    g.fillRect(vpX - 12, vpY, w - vpX + 16, spanY + 4);

    // Deterministic seeded PRNG per stage so baked texture is 100% static & crisp
    let seed = (clamped + 1) * 2654435761;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    // 3a. Soft organic sunlit/shaded terrain contour washes (no rigid stripes)
    const washCount = 26;
    for (let b = 0; b < washCount; b++) {
      const bt = Math.pow((b + 0.5) / washCount, 1.45);
      if (bt < fadeStartT * 0.8) continue;
      const by = vpY + bt * spanY;
      const { lx, rx } = wedgeBounds(by);
      const bh = Math.max(3, (6 + bt * 24) * (h / 768));
      const bandAlpha = Math.min(0.28, Math.max(0, (bt - fadeStartT * 0.7) / 0.3) * 0.24);
      const isSunlit = b % 2 === 0;
      const leftHex = isSunlit ? geom.leftHi : geom.leftLo;
      const rightHex = isSunlit ? geom.rightHi : geom.rightLo;
      const [lr, lg, lb] = this.parseHexRgb(leftHex);
      const [rr, rg, rb] = this.parseHexRgb(rightHex);
      const midX = (lx + rx) * 0.5;
      g.fillStyle = `rgba(${lr}, ${lg}, ${lb}, ${bandAlpha.toFixed(3)})`;
      g.fillRect(lx - 4, by, Math.max(1, midX - lx + 8), bh);
      g.fillStyle = `rgba(${rr}, ${rg}, ${rb}, ${bandAlpha.toFixed(3)})`;
      g.fillRect(midX - 4, by, Math.max(1, rx - midX + 8), bh);
    }

    // 3b. Stage-specific anime painterly brushwork (fine grass blades, rocky facets, stone grain, clouds)
    const motifCount = geom.terrainKind === 'cloud_sea' ? 95 : 420;
    for (let m = 0; m < motifCount; m++) {
      const mt = Math.pow(rand(), 0.68);
      if (mt < fadeStartT) continue;
      const my = vpY + mt * spanY;
      const { lx, rx } = wedgeBounds(my);
      const mx = lx + rand() * (rx - lx);
      const isRight = mx > (lx + rx) * 0.5;
      const hiHex = isRight ? geom.rightHi : geom.leftHi;
      const loHex = isRight ? geom.rightLo : geom.leftLo;
      const scale = (0.3 + mt * 1.35) * (w / 1376);
      const alpha = Math.min(0.72, Math.max(0, (mt - fadeStartT) / 0.22) * (0.28 + rand() * 0.38));

      if (geom.terrainKind === 'alpine_grass' || geom.terrainKind === 'forest') {
        // Broad soft dappled turf shadow/highlight wash + crisp fine anime grass blades (no polka dots!)
        const [r, gr, b] = this.parseHexRgb(rand() > 0.42 ? hiHex : loHex);
        if (rand() > 0.55) {
          g.fillStyle = `rgba(${r}, ${gr}, ${b}, ${(alpha * 0.42).toFixed(3)})`;
          g.beginPath();
          g.ellipse(mx, my, (18 + rand() * 34) * scale, (2.2 + rand() * 4.5) * scale, (rand() - 0.5) * 0.14, 0, Math.PI * 2);
          g.fill();
        }
        // Fine tapered anime grass-blade strokes
        g.strokeStyle = `rgba(${r}, ${gr}, ${b}, ${Math.min(0.85, alpha * 1.1).toFixed(3)})`;
        g.lineWidth = Math.max(0.9, 1.35 * scale);
        const blades = mt > 0.35 ? 4 : 2;
        for (let bl = 0; bl < blades; bl++) {
          const bx = mx + (bl - (blades - 1) * 0.5) * 4.2 * scale;
          const lean = ((bl - 1.5) * 2.2 + (rand() - 0.5) * 3.5) * scale;
          const bhBlade = (5 + rand() * 9) * scale;
          g.beginPath();
          g.moveTo(bx, my + 2 * scale);
          g.lineTo(bx + lean, my - bhBlade);
          g.stroke();
        }
      } else if (geom.terrainKind === 'rock_cliff') {
        const isTuft = rand() > 0.74;
        if (isTuft) {
          g.strokeStyle = `rgba(178, 188, 96, ${(alpha * 0.9).toFixed(3)})`;
          g.lineWidth = Math.max(1, 1.3 * scale);
          for (let bl = -1; bl <= 1; bl++) {
            g.beginPath();
            g.moveTo(mx + bl * 3 * scale, my + 2 * scale);
            g.lineTo(mx + bl * 4.5 * scale, my - (5 + rand() * 6) * scale);
            g.stroke();
          }
        } else {
          const [r, gr, b] = this.parseHexRgb(rand() > 0.45 ? hiHex : loHex);
          g.fillStyle = `rgba(${r}, ${gr}, ${b}, ${(alpha * 0.72).toFixed(3)})`;
          const rw = (14 + rand() * 24) * scale;
          const rh = (3.5 + rand() * 7) * scale;
          g.beginPath();
          g.moveTo(mx - rw * 0.5, my + rh * 0.4);
          g.lineTo(mx - rw * 0.25, my - rh * 0.5);
          g.lineTo(mx + rw * 0.35, my - rh * 0.35);
          g.lineTo(mx + rw * 0.5, my + rh * 0.45);
          g.closePath();
          g.fill();
        }
      } else if (geom.terrainKind === 'town_stone') {
        const [r, gr, b] = this.parseHexRgb(rand() > 0.5 ? hiHex : loHex);
        g.fillStyle = `rgba(${r}, ${gr}, ${b}, ${(alpha * 0.55).toFixed(3)})`;
        g.fillRect(mx - 8 * scale, my - 1.5 * scale, (14 + rand() * 18) * scale, (1.8 + rand() * 3.5) * scale);
        if (clamped === 2 && rand() > 0.78) {
          g.fillStyle = `rgba(255, 198, 218, ${(alpha * 0.9).toFixed(3)})`;
          g.beginPath();
          g.ellipse(mx, my, 3.0 * scale, 1.5 * scale, rand() * Math.PI, 0, Math.PI * 2);
          g.fill();
        }
      } else {
        const isCrest = rand() > 0.35;
        g.fillStyle = isCrest
          ? `rgba(244, 250, 255, ${(alpha * 0.75).toFixed(3)})`
          : `rgba(176, 206, 228, ${(alpha * 0.6).toFixed(3)})`;
        g.beginPath();
        g.ellipse(mx, my, (22 + rand() * 34) * scale, (8 + rand() * 14) * scale, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    // 3c. Soft atmospheric horizon mist right at vpY so the healed crest melts into distant sky/clouds
    const [hr, hg, hb] = this.parseHexRgb(geom.horizonCol);
    const crestMistH = Math.max(16, spanY * 0.14);
    const crestGrad = g.createLinearGradient(0, vpY - 4, 0, vpY + crestMistH);
    crestGrad.addColorStop(0, `rgba(${hr}, ${hg}, ${hb}, 0)`);
    crestGrad.addColorStop(0.32, `rgba(${hr}, ${hg}, ${hb}, 0.24)`);
    crestGrad.addColorStop(1, `rgba(${hr}, ${hg}, ${hb}, 0)`);
    g.fillStyle = crestGrad;
    g.fillRect(0, vpY - 4, w, crestMistH + 4);

    g.restore();

    this.wulingRoadFreeCache.set(clamped, off);
    return off;
  }

  private drawWulingStageBackdropWarped(
    progress: number,
    topRoadY: number,
    farScreenX: number,
    _projectedSegs: Array<{
      p1: ProjectedPoint;
      p2: ProjectedPoint;
      clipY: number;
    }>,
    nightFactor: number,
    rainIntensity: number,
  ): boolean {
    const stageCount = 10;
    const scaled = Math.max(0, Math.min(0.9999, progress)) * stageCount;
    const stageIdx = Math.min(stageCount - 1, Math.floor(scaled));
    const stageFrac = scaled - stageIdx;
    const nextIdx = Math.min(stageCount - 1, stageIdx + 1);
    const blendStart = 0.78;
    const rawFade =
      stageIdx < stageCount - 1 && stageFrac > blendStart
        ? (stageFrac - blendStart) / (1 - blendStart)
        : 0;
    const crossfade = rawFade > 0 ? rawFade * rawFade * (3 - 2 * rawFade) : 0;

    const curSrc = this.getWulingRoadFreeCanvas(stageIdx) ?? this.getWulingStageImage(stageIdx) ?? this.getWulingStageImage(0);
    if (!curSrc) return false;
    const nextSrc = crossfade > 0.005 ? (this.getWulingRoadFreeCanvas(nextIdx) ?? this.getWulingStageImage(nextIdx)) : null;

    const ctx = this.ctx;
    const pad = 44;
    // Slight 1.14x cover margin gives smooth rigid horizontal curve pan while keeping all landmarks upright & sharp
    const coverW = (this.width + pad * 2) * 1.14;
    const coverH = (this.height + pad * 2) * 1.14;
    const safeTopY = Math.max(24, Math.min(this.height * 0.78, topRoadY));

    const drawRigidStage = (src: HTMLCanvasElement | HTMLImageElement, idx: number, alpha: number) => {
      const geom = this.getWulingStageRoadGeom(idx);
      const srcW = src instanceof HTMLCanvasElement ? src.width : src.naturalWidth;
      const srcH = src instanceof HTMLCanvasElement ? src.height : src.naturalHeight;
      const imgAspect = srcW / Math.max(1, srcH);
      const viewAspect = coverW / Math.max(1, coverH);
      let drawW = coverW;
      let drawH = coverH;
      if (viewAspect > imgAspect) {
        drawW = coverW;
        drawH = drawW / imgAspect;
      } else {
        drawH = coverH;
        drawW = drawH * imgAspect;
      }

      // Smooth rigid horizontal tracking toward the live road's far vanishing point (zero funhouse-mirror shearing)
      const maxShiftX = Math.max(0, (drawW - this.width) * 0.5 - pad * 0.6);
      const desiredShiftX = (farScreenX - this.width * 0.5) * 0.42 + this.currentYawPx * 0.25;
      const shiftX = Math.max(-maxShiftX, Math.min(maxShiftX, desiredShiftX));
      const drawX = (this.width - drawW) * 0.5 + shiftX;

      // Align painted stage horizon (geom.vpY) cleanly with live pseudo-3D road topRoadY
      const idealY = safeTopY - drawH * geom.vpY;
      const minY = this.height + pad - drawH;
      const maxYClamp = -pad;
      const drawY = Math.max(minY, Math.min(maxYClamp, idealY));

      ctx.save();
      if (alpha < 0.999) ctx.globalAlpha = alpha;
      ctx.drawImage(src, drawX, drawY, drawW, drawH);
      ctx.restore();
    };

    drawRigidStage(curSrc, stageIdx, 1);
    if (nextSrc && crossfade > 0.005) {
      drawRigidStage(nextSrc, nextIdx, crossfade);
    }

    // Subtle elevation-responsive atmospheric glaze (rainstorm / dusk) preserving artwork clarity
    if (nightFactor > 0.12) {
      ctx.fillStyle = `rgba(15, 23, 68, ${Math.min(0.48, nightFactor * 0.42)})`;
      ctx.fillRect(-pad, -pad, this.width + pad * 2, this.height + pad * 2);
    }
    if (rainIntensity > 0.01) {
      ctx.fillStyle = `rgba(18, 42, 76, ${(0.34 * rainIntensity).toFixed(3)})`;
      ctx.fillRect(-pad, -pad, this.width + pad * 2, this.height + pad * 2);
    }
    return true;
  }

  private drawBackdrop(
    theme: BgTheme,
    sceneryStyle: SceneryStyle,
    skyOffset: number,
    nightFactor: number,
    timeOfDay: number,
    rainIntensity: number,
    progress: number,
    atmos: SceneryAtmosphere,
  ): void {
    const ctx = this.ctx;
    const horizonY = Math.floor(this.height * (0.54 + this.currentPitch));
    const nowSec = performance.now() * 0.001;
    const tod = Math.max(0, Math.min(1, timeOfDay));
    const isNight = atmos.isNight;
    const isSunset = atmos.isSunset;
    const isDawn = atmos.isDawn;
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

    // Twinkling anime stars in deep indigo night sky (0.18x curve parallax)
    if (isNight || nightFactor > 0.45) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.9, Math.max(nightFactor, isNight ? 0.85 : 0));
      for (let s = 0; s < 26; s++) {
        const sx = ((s * 137.5 - skyOffset * 110) % this.width + this.width) % this.width;
        const sy = 14 + ((s * 53.7) % Math.max(40, horizonY * 0.62));
        const tw = 0.5 + 0.5 * Math.sin(nowSec * 3.2 + s * 1.7);
        ctx.fillStyle = s % 3 === 0 ? '#fef08a' : '#e0f2fe';
        ctx.beginPath();
        ctx.arc(sx, sy, 1.2 + tw * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Parallax tiling Makoto Shinkai anime backdrop image (0.65x curve parallax)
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

    // Curve-synced multi-layer parallax mountain ridges OR coastal horizon & headlands
    const isCoastalView =
      theme === 'coast' ||
      sceneryStyle === 'coast_north' ||
      sceneryStyle === 'coast_west' ||
      (sceneryStyle === 'tour_620' && (progress < 0.36 || (progress >= 0.55 && progress < 0.8)));

    if (isCoastalView) {
      // Distant coastal headland silhouettes (0.85x curve parallax)
      const headShift = skyOffset * 580;
      const headCol = isNight
        ? 'rgba(18, 34, 68, 0.72)'
        : isSunset
          ? 'rgba(154, 72, 56, 0.52)'
          : isDawn
            ? 'rgba(116, 152, 188, 0.48)'
            : 'rgba(72, 134, 168, 0.42)';
      ctx.save();
      ctx.fillStyle = headCol;
      ctx.beginPath();
      ctx.moveTo(-40, horizonY + 8);
      for (let hx = -40; hx <= this.width + 60; hx += 28) {
        const wx = hx + headShift;
        const ridge =
          Math.max(0, Math.sin(wx * 0.0042) * 24 + Math.cos(wx * 0.011) * 11 - 6) *
          (sceneryStyle === 'coast_north' ? 1.35 : 0.75);
        ctx.lineTo(hx, horizonY - ridge);
      }
      ctx.lineTo(this.width + 60, horizonY + 8);
      ctx.closePath();
      ctx.fill();

      // Sparkling horizon ocean shimmer band synced to curvature
      const seaShimmerCol = isNight
        ? 'rgba(56, 189, 248, 0.16)'
        : isSunset
          ? 'rgba(254, 215, 170, 0.48)'
          : 'rgba(224, 247, 255, 0.45)';
      ctx.fillStyle = seaShimmerCol;
      for (let wIdx = 0; wIdx < 12; wIdx++) {
        const wx = (((wIdx * 145 - skyOffset * 680 + nowSec * 14) % (this.width + 120)) + (this.width + 120)) % (this.width + 120) - 60;
        const wy = horizonY + 3 + (wIdx % 3) * 4;
        ctx.fillRect(wx, wy, 28 + (wIdx % 4) * 12, 2);
      }
      ctx.restore();
    } else {
      // Two-tier curve-synced mountain silhouettes (far misty ridge 0.78x + mid ridge 1.05x)
      const drawRidgeLayer = (parallaxPx: number, amp: number, freq: number, color: string, baseOffset: number) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-40, horizonY + 14);
        for (let rx = -40; rx <= this.width + 60; rx += 24) {
          const wx = rx + parallaxPx;
          const h =
            baseOffset +
            Math.sin(wx * freq) * amp * 0.58 +
            Math.sin(wx * freq * 2.13 + 1.4) * amp * 0.28 +
            Math.cos(wx * freq * 0.53 - 0.7) * amp * 0.22;
          ctx.lineTo(rx, horizonY - Math.max(2, h));
        }
        ctx.lineTo(this.width + 60, horizonY + 14);
        ctx.closePath();
        ctx.fill();
      };

      const farColor = isNight
        ? 'rgba(22, 36, 78, 0.62)'
        : isSunset
          ? 'rgba(180, 92, 68, 0.46)'
          : isDawn
            ? 'rgba(136, 176, 214, 0.48)'
            : 'rgba(98, 158, 188, 0.42)';
      const midColor = isNight
        ? 'rgba(15, 34, 48, 0.72)'
        : isSunset
          ? 'rgba(122, 74, 58, 0.52)'
          : isDawn
            ? 'rgba(84, 134, 146, 0.48)'
            : 'rgba(54, 128, 96, 0.48)';
      const ridgeScale = sceneryStyle === 'wuling' ? 1.35 : sceneryStyle === 'route_139' ? 0.92 : sceneryStyle === 'sun_moon_lake' ? 1.12 : 1.05;
      ctx.save();
      drawRidgeLayer(skyOffset * 560, 42 * ridgeScale, 0.0045, farColor, 22 * ridgeScale);
      drawRidgeLayer(skyOffset * 760, 26 * ridgeScale, 0.0072, midColor, 10 * ridgeScale);

      // Authentic Sun Moon Lake backdrop: Shuishe Mountain (水社大山) distant mist veil + Lalu Island (拉魯島) on lake horizon
      if (sceneryStyle === 'sun_moon_lake') {
        // Soft morning mist / sunlit lake haze hugging the base of Shuishe Mountain
        const mistAlpha = isDawn ? 0.56 : isSunset ? 0.34 : isNight ? 0.14 : 0.28;
        const mistGrad = ctx.createLinearGradient(0, horizonY - 36, 0, horizonY + 8);
        mistGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        mistGrad.addColorStop(
          0.7,
          isSunset
            ? `rgba(254, 215, 170, ${mistAlpha.toFixed(2)})`
            : `rgba(224, 247, 255, ${mistAlpha.toFixed(2)})`,
        );
        mistGrad.addColorStop(1, 'rgba(224, 247, 255, 0)');
        ctx.fillStyle = mistGrad;
        ctx.fillRect(-40, horizonY - 36, this.width + 80, 44);

        // Iconic Lalu Island (拉魯島) — small lush wooded island silhouette sitting calmly on the lake horizon
        const laluCycle = this.width + 360;
        const laluX = (((this.width * 0.72 - skyOffset * 680) % laluCycle) + laluCycle) % laluCycle - 120;
        if (laluX > this.width * 0.36 && laluX < this.width + 80) {
          const laluW = Math.max(46, this.width * 0.075);
          const laluH = Math.max(14, laluW * 0.28);
          ctx.fillStyle = isNight
            ? 'rgba(15, 42, 46, 0.82)'
            : isSunset
              ? 'rgba(92, 72, 48, 0.76)'
              : isDawn
                ? 'rgba(46, 118, 112, 0.72)'
                : 'rgba(22, 128, 88, 0.78)';
          ctx.beginPath();
          ctx.moveTo(laluX - laluW * 0.55, horizonY + 2);
          ctx.quadraticCurveTo(laluX - laluW * 0.22, horizonY - laluH * 1.05, laluX, horizonY - laluH * 0.88);
          ctx.quadraticCurveTo(laluX + laluW * 0.28, horizonY - laluH * 1.12, laluX + laluW * 0.55, horizonY + 2);
          ctx.closePath();
          ctx.fill();
          // Subtle inverted reflection of Lalu Island on the calm lake horizon
          ctx.fillStyle = isSunset ? 'rgba(92, 72, 48, 0.24)' : 'rgba(13, 148, 136, 0.28)';
          ctx.beginPath();
          ctx.ellipse(laluX, horizonY + 4, laluW * 0.48, 3.2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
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

      // Soft painterly volumetric anime cloud wisps drifting subtly over the painted sky
      const wispSeeds = [
        { bx: 0.14, by: 0.13, rx: 145, ry: 28, p: 165, a: 0.28 },
        { bx: 0.48, by: 0.09, rx: 175, ry: 32, p: 130, a: 0.24 },
        { bx: 0.82, by: 0.17, rx: 160, ry: 30, p: 195, a: 0.26 },
      ];
      for (const w of wispSeeds) {
        const span = this.width + w.rx * 3;
        const shift = ((-skyOffset * w.p + nowSec * 6.5) % span + span) % span;
        const cx = ((w.bx * this.width + shift) % span) - w.rx * 1.4;
        const cy = Math.max(22, horizonY * w.by * 1.35);

        // Soft cool-periwinkle/amber underside shadow wisp
        ctx.save();
        ctx.translate(cx + w.rx * 0.06, cy + w.ry * 0.28);
        ctx.scale(1, (w.ry * 0.72) / w.rx);
        const bellyGrad = ctx.createRadialGradient(0, 0, w.rx * 0.08, 0, 0, w.rx);
        const bellyRgb = isSunset ? '234, 152, 108' : isDawn ? '176, 206, 238' : '158, 198, 238';
        bellyGrad.addColorStop(0, `rgba(${bellyRgb}, ${(w.a * 0.65).toFixed(3)})`);
        bellyGrad.addColorStop(0.55, `rgba(${bellyRgb}, ${(w.a * 0.25).toFixed(3)})`);
        bellyGrad.addColorStop(1, `rgba(${bellyRgb}, 0)`);
        ctx.fillStyle = bellyGrad;
        ctx.beginPath();
        ctx.arc(0, 0, w.rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Layered feathered sunlit cumulus puffs (no hard vector edges)
        const puffOffsets = [
          { ox: -0.34, oy: 0.08, s: 0.64 },
          { ox: -0.06, oy: -0.16, s: 0.82 },
          { ox: 0.28, oy: -0.02, s: 0.68 },
        ];
        const crestRgb = isSunset ? '255, 240, 208' : '252, 253, 255';
        for (const puff of puffOffsets) {
          const px = cx + w.rx * puff.ox;
          const py = cy + w.ry * puff.oy;
          const prx = w.rx * 0.58 * puff.s;
          const pry = w.ry * 0.92 * puff.s;
          ctx.save();
          ctx.translate(px, py);
          ctx.scale(1, pry / Math.max(1, prx));
          const pGrad = ctx.createRadialGradient(0, -prx * 0.14, prx * 0.05, 0, 0, prx);
          pGrad.addColorStop(0, `rgba(${crestRgb}, ${(w.a * 1.15).toFixed(3)})`);
          pGrad.addColorStop(0.52, `rgba(${crestRgb}, ${(w.a * 0.48).toFixed(3)})`);
          pGrad.addColorStop(1, `rgba(${crestRgb}, 0)`);
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.arc(0, 0, prx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Radiant anime sun glow (lowers toward horizon during golden sunset!)
      const sunX = this.width * 0.58 + Math.sin(skyOffset * 1.2) * 58;
      const sunY = Math.max(24, horizonY * (isSunset ? 0.62 : isDawn ? 0.44 : 0.22));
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

      // Atmospheric horizon bloom seamlessly bridging sky and distant terrain
      const [fr, fg, fb] = atmos.fogRgb;
      const hBloom = ctx.createLinearGradient(0, horizonY - 82, 0, horizonY + 32);
      hBloom.addColorStop(0, `rgba(${fr}, ${fg}, ${fb}, 0)`);
      hBloom.addColorStop(0.76, `rgba(${fr}, ${fg}, ${fb}, 0.62)`);
      hBloom.addColorStop(1, `rgba(${fr}, ${fg}, ${fb}, 0)`);
      ctx.fillStyle = hBloom;
      ctx.fillRect(-40, Math.max(0, horizonY - 82), this.width + 80, 114);
      ctx.restore();
    }

    // High-altitude alpine sea of clouds (高山雲海) on Wuling upper slopes (>~1900m)
    if (sceneryStyle === 'wuling' && progress > 0.44) {
      const seaStrength = Math.min(1, (progress - 0.44) / 0.34);
      ctx.save();

      // Layer 1: Distant luminous periwinkle-blue & sunlit-white billowing cloud ocean
      const farShift = ((-skyOffset * 165 + nowSec * 9) % (this.width + 320) + (this.width + 320)) % (this.width + 320);
      ctx.globalAlpha = 0.78 * seaStrength;
      ctx.fillStyle = isSunset ? 'rgba(253, 186, 116, 0.72)' : 'rgba(186, 230, 253, 0.85)';
      ctx.beginPath();
      ctx.moveTo(-60, horizonY + 38);
      for (let cxCloud = -80; cxCloud <= this.width + 120; cxCloud += 56) {
        const wave = Math.sin((cxCloud + farShift) * 0.017) * 16 + Math.cos((cxCloud - farShift * 0.45) * 0.036) * 8;
        ctx.arc(cxCloud, horizonY - 10 - Math.abs(wave), 38, Math.PI, 0);
      }
      ctx.lineTo(this.width + 140, horizonY + 42);
      ctx.closePath();
      ctx.fill();

      // Layer 2: Mid-distance crisp anime cel-shaded white cumulus blanket with sky-blue underside
      const midShift = ((-skyOffset * 240 + nowSec * 15) % (this.width + 360) + (this.width + 360)) % (this.width + 360);
      ctx.globalAlpha = 0.92 * seaStrength;
      // Soft blue cel-shadow underside
      ctx.fillStyle = isSunset ? 'rgba(251, 146, 60, 0.65)' : 'rgba(125, 211, 252, 0.78)';
      ctx.beginPath();
      ctx.moveTo(-60, horizonY + 40);
      for (let cxCloud = -70; cxCloud <= this.width + 130; cxCloud += 46) {
        const puff = Math.sin((cxCloud + midShift) * 0.023 + 1.1) * 13 + Math.cos((cxCloud - midShift * 0.5) * 0.048) * 6;
        ctx.arc(cxCloud, horizonY + 2 - Math.abs(puff), 31, Math.PI, 0);
      }
      ctx.lineTo(this.width + 140, horizonY + 42);
      ctx.closePath();
      ctx.fill();

      // Bright sunlit pure-white cloud crests
      ctx.fillStyle = isSunset ? 'rgba(255, 247, 237, 0.95)' : 'rgba(248, 252, 255, 0.96)';
      ctx.beginPath();
      ctx.moveTo(-60, horizonY + 34);
      for (let cxCloud = -70; cxCloud <= this.width + 130; cxCloud += 46) {
        const puff = Math.sin((cxCloud + midShift) * 0.023 + 1.1) * 13 + Math.cos((cxCloud - midShift * 0.5) * 0.048) * 6;
        ctx.arc(cxCloud, horizonY - 4 - Math.abs(puff), 28, Math.PI, 0);
      }
      ctx.lineTo(this.width + 140, horizonY + 36);
      ctx.closePath();
      ctx.fill();

      // Layer 3: Soft translucent horizon mist veil blending sea of clouds into the alpine valley
      const veilGrad = ctx.createLinearGradient(0, horizonY - 26, 0, horizonY + 38);
      veilGrad.addColorStop(0, 'rgba(240, 249, 255, 0)');
      veilGrad.addColorStop(0.55, `rgba(224, 242, 254, ${(0.58 * seaStrength).toFixed(3)})`);
      veilGrad.addColorStop(1, 'rgba(240, 249, 255, 0)');
      ctx.fillStyle = veilGrad;
      ctx.fillRect(-40, horizonY - 26, this.width + 80, 64);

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

    // Ground fill below horizon — smoothly blended from horizon haze into terrain color
    let baseGround = '#4ade5a';
    if (isNight) baseGround = '#14302a';
    else if (isSunset) baseGround = '#65a30d';
    else if (sceneryStyle === 'wuling' && progress > 0.45) baseGround = '#84cc16';
    else if (sceneryStyle === 'sun_moon_lake') baseGround = '#2da44e';
    else if (theme === 'coast') baseGround = '#2dd48f';
    const [fr, fg, fb] = atmos.fogRgb;
    const groundGrad = ctx.createLinearGradient(0, Math.max(0, horizonY), 0, Math.max(horizonY + 80, this.height));
    groundGrad.addColorStop(0, `rgb(${fr},${fg},${fb})`);
    groundGrad.addColorStop(0.18, this.blendHexWithAtmosphere(baseGround, atmos, 0.25));
    groundGrad.addColorStop(1, this.blendHexWithAtmosphere(baseGround, atmos, 0));
    ctx.fillStyle = groundGrad;
    ctx.fillRect(-40, Math.max(0, horizonY), this.width + 80, this.height - Math.max(0, horizonY) + 60);

    // Sun Moon Lake right-side horizon water fill so no green grass ever peeks on the lake side behind crests
    if (sceneryStyle === 'sun_moon_lake') {
      const lakeBaseHex = isNight ? '#0c2747' : isSunset ? '#0e7490' : isDawn ? '#0d9488' : '#0891b2';
      const lakeGrad = ctx.createLinearGradient(0, Math.max(0, horizonY), 0, Math.max(horizonY + 90, this.height));
      lakeGrad.addColorStop(0, `rgb(${fr},${fg},${fb})`);
      lakeGrad.addColorStop(0.14, this.blendHexWithAtmosphere(lakeBaseHex, atmos, 0.28));
      lakeGrad.addColorStop(1, this.blendHexWithAtmosphere(lakeBaseHex, atmos, 0));
      ctx.fillStyle = lakeGrad;
      const horizonSplit = this.width * 0.48 + this.currentYawPx;
      ctx.fillRect(horizonSplit, Math.max(0, horizonY), this.width - horizonSplit + 80, this.height - Math.max(0, horizonY) + 60);

      // Distant shimmering sunlight band along the lake horizon synced to sunX
      if (!isNight && rainIntensity < 0.45) {
        const sunX = this.width * 0.58 + Math.sin(skyOffset * 1.2) * 58;
        const glitterAlpha = (1 - rainIntensity * 1.8) * (isSunset ? 0.55 : isDawn ? 0.42 : 0.46);
        ctx.save();
        ctx.fillStyle = isSunset
          ? `rgba(254, 240, 138, ${glitterAlpha.toFixed(3)})`
          : `rgba(240, 253, 255, ${glitterAlpha.toFixed(3)})`;
        for (let wIdx = 0; wIdx < 10; wIdx++) {
          const spread = (wIdx - 4.5) * 26 + Math.sin(nowSec * 2.4 + wIdx * 1.7) * 10;
          const gx = Math.max(horizonSplit + 8, sunX + spread);
          const gy = Math.max(0, horizonY) + 3 + (wIdx % 3) * 4;
          const gw = 16 + ((wIdx * 7) % 18);
          ctx.fillRect(gx, gy, gw, 1.8);
        }
        ctx.restore();
      }
    }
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

    if (state.isParade) {
      const paradeState = {
        paradeTime: state.paradeTime,
        paradeZ: state.paradeZ,
        playerX: state.playerX,
        cameraX: state.cameraX,
        waveTimer: state.paradeWaveTimer,
        routeName: state.raceResult?.routeName ?? state.route.name,
        rank: state.raceResult?.rank ?? 1,
        raceResult: state.raceResult,
      };
      this.paradeRenderer.renderWorld(ctx, this.width, this.height, paradeState, this.images);
      const riderVisualOffsetPx = Math.max(
        -this.width * 0.18,
        Math.min(this.width * 0.18, (state.playerX - state.cameraX) * this.width * 0.34),
      );
      this.drawPlayer(state, this.width / 2 + riderVisualOffsetPx);
      this.paradeRenderer.renderForegroundVfx(ctx, this.width, this.height, paradeState);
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
    const atmos = this.computeAtmosphere(
      route.bgTheme,
      route.sceneryStyle,
      nightFactor,
      timeOfDay,
      weather.rainIntensity,
    );
    const isNightView = atmos.isNight;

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

    const projectedSegs: Array<{
      seg: RoadSegment;
      n: number;
      p1: ProjectedPoint;
      p2: ProjectedPoint;
      clipY: number;
      needsCrestClip: boolean;
    }> = [];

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

      projectedSegs.push({
        seg,
        n,
        p1,
        p2,
        clipY: maxY,
        needsCrestClip: p1.screenY > maxY,
      });
      maxY = p2.screenY;
    }

    const topRoadY = projectedSegs.length > 0 ? maxY : Math.floor(this.height * (0.54 + this.currentPitch));
    const farScreenX = projectedSegs.length > 0 ? projectedSegs[projectedSegs.length - 1].p2.screenX : this.width * 0.5;
    const useWulingStageBackdrop = route.sceneryStyle === 'wuling' && !state.isParade && this.hasWulingStageArt();

    if (
      !useWulingStageBackdrop ||
      !this.drawWulingStageBackdropWarped(
        state.progress,
        topRoadY,
        farScreenX,
        projectedSegs,
        nightFactor,
        weather.rainIntensity,
      )
    ) {
      this.drawBackdrop(
        route.bgTheme,
        route.sceneryStyle,
        state.skyOffset + state.cameraYaw * 0.14,
        nightFactor,
        timeOfDay,
        weather.rainIntensity,
        state.progress,
        atmos,
      );
    }

    const projectedList: Array<{
      seg: RoadSegment;
      p1: ProjectedPoint;
      p2: ProjectedPoint;
      clipY: number;
      leftWater: boolean;
      rightWater: boolean;
      segPct: number;
      fogFactor: number;
    }> = [];

    const finishIndex = Math.max(1, totalSegs - 22);

    // Pre-scan visible range for convenience stores / supply stations to suppress guardrails & verge bushes on their apron
    const storeClearLeft = new Set<number>();
    const storeClearRight = new Set<number>();
    const storeApronLeft = new Set<number>();
    const storeApronRight = new Set<number>();
    const storeCurbEdgeLeft = new Set<number>();
    const storeCurbEdgeRight = new Set<number>();
    const scanEnd = Math.min(totalSegs - 1, baseIndex + DRAW_DISTANCE + 10);
    for (let k = Math.max(0, baseIndex - 10); k <= scanEnd; k++) {
      const sProps = segments[k].props;
      for (let p = 0; p < sProps.length; p++) {
        const pk = sProps[p].kind;
        if (pk === 'convenience_store' || pk === 'roadside_shops') {
          const isLeft = sProps[p].side === -1;
          const clearSet = isLeft ? storeClearLeft : storeClearRight;
          const apronSet = isLeft ? storeApronLeft : storeApronRight;
          const edgeSet = isLeft ? storeCurbEdgeLeft : storeCurbEdgeRight;
          for (let d = -9; d <= 9; d++) {
            clearSet.add(k + d);
            apronSet.add(k + d);
          }
          edgeSet.add(k - 9);
          edgeSet.add(k - 8);
          edgeSet.add(k + 8);
          edgeSet.add(k + 9);
        } else if (
          pk === 'supply_station' ||
          pk === 'cycling_cafe' ||
          pk === 'temple_archway' ||
          pk === 'taiwan_temple' ||
          pk === 'mountain_cafe' ||
          pk === 'xiangshan_center' ||
          pk === 'xuanguang_temple' ||
          pk === 'itathao_pier' ||
          pk === 'wenwu_temple'
        ) {
          const targetSet = sProps[p].side === -1 ? storeClearLeft : storeClearRight;
          for (let d = -8; d <= 8; d++) targetSet.add(k + d);
        }
      }
    }

    const sunScreenX = this.width * 0.58 + Math.sin((state.skyOffset + state.cameraYaw * 0.14) * 1.2) * 58;
    const wulingPalette = useWulingStageBackdrop ? this.getWulingStagePalette(state.progress) : null;
    const roadAtmos: SceneryAtmosphere =
      wulingPalette && !isNightView && weather.rainIntensity < 0.35
        ? {
            ...atmos,
            fogRgb: [
              Math.round(atmos.fogRgb[0] * 0.25 + wulingPalette.horizonRgb[0] * 0.75),
              Math.round(atmos.fogRgb[1] * 0.25 + wulingPalette.horizonRgb[1] * 0.75),
              Math.round(atmos.fogRgb[2] * 0.25 + wulingPalette.horizonRgb[2] * 0.75),
            ],
          }
        : atmos;

    for (let psIdx = 0; psIdx < projectedSegs.length; psIdx++) {
      const { seg, n, p1, p2, clipY: segClipY, needsCrestClip } = projectedSegs[psIdx];
      const farFadeAlpha =
        useWulingStageBackdrop && n >= DRAW_DISTANCE - 18
          ? Math.max(0, Math.min(1, (DRAW_DISTANCE - n) / 18))
          : 1;
      const needsSegSave = needsCrestClip || farFadeAlpha < 0.999;

      if (needsSegSave) {
        ctx.save();
        if (needsCrestClip) {
          ctx.beginPath();
          ctx.rect(-60, -60, this.width + 120, segClipY + 60);
          ctx.clip();
        }
        if (farFadeAlpha < 0.999) {
          ctx.globalAlpha = farFadeAlpha * farFadeAlpha;
        }
      }

      const alt = Math.floor(seg.index / RUMBLE_LENGTH) % 2 === 0;
      const isWet = weather.rainIntensity > 0.25;
      const segPct = Math.min(1, seg.index / finishIndex);
      const style = route.sceneryStyle;
      const farTail = Math.max(0, (n - (DRAW_DISTANCE - 34)) / 34);
      const fogFactor = Math.min(
        0.95,
        Math.pow(n / DRAW_DISTANCE, 1.75) * roadAtmos.fogStrength + farTail * farTail * 0.26,
      );

      // 1. Fresh Japanese anime cel-shaded roadside terrain & sunlit asphalt colors
      let leftGround = alt ? '#56b84e' : '#49a643';
      let rightGround = leftGround;
      let roadColor = alt ? '#8c929b' : '#818891';
      let shoulderColor = alt ? '#cbd2da' : '#bcc4ce'; // sunlit concrete curb / gutter
      let leftWater = false;
      let rightWater = false;
      let waterColor = '#0284c7';
      let waterHighlight = '#7dd3fc';
      let leftGuardrail: 'none' | 'steel' | 'red_white' | 'yellow_black' | 'lake' | 'boardwalk' | 'seawall' | 'bridge' = 'none';
      let rightGuardrail: 'none' | 'steel' | 'red_white' | 'yellow_black' | 'lake' | 'boardwalk' | 'seawall' | 'bridge' = 'none';
      let rightRailOffset = 1.12;
      const boardwalkBlend = style === 'sun_moon_lake' && !state.isParade ? (seg.boardwalkBlend ?? 0) : 0;
      const boardwalkDeckExtra =
        boardwalkBlend > 0.005
          ? (seg.boardwalkZone === 'shuishe_pier' || seg.boardwalkZone === 'itathao_pier' ? 0.54 : 0.42) * boardwalkBlend
          : 0;

      if (isNightView) {
        leftGround = alt ? '#183226' : '#12261d';
        rightGround = leftGround;
        roadColor = alt ? '#2e384d' : '#262f42';
        shoulderColor = alt ? '#475569' : '#3d4a5c';
      } else if (isWet) {
        roadColor = alt ? '#505b6e' : '#455062';
        shoulderColor = alt ? '#94a3b8' : '#7c8ca3';
      }

      const sharpCurve = Math.abs(seg.curve) > 2.2;
      const outerCurveSide: -1 | 1 = seg.curve >= 0 ? -1 : 1;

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
        leftGuardrail = sharpCurve && outerCurveSide === -1 ? 'yellow_black' : 'red_white';
        if (sharpCurve && outerCurveSide === 1) rightGuardrail = 'yellow_black';
        if (seg.isGreenTunnel) {
          leftGround = alt ? '#3f8c44' : '#367c3b';
          rightGround = leftGround;
        } else {
          const stripe = Math.floor(seg.index / 2) % 3;
          leftGround = stripe === 0 ? '#57ad4c' : stripe === 1 ? '#64b84d' : '#4ea146';
          rightGround = stripe === 0 ? '#62b34c' : stripe === 1 ? '#4fa346' : '#5cb04a';
        }
      } else if (style === 'sun_moon_lake') {
        leftGround = alt ? '#3db854' : '#31a146';
        rightWater = true;
        waterColor = atmos.isSunset
          ? alt ? '#0e7490' : '#0f766e'
          : atmos.isDawn
            ? alt ? '#14b8a6' : '#0d9488'
            : alt ? '#06b6d4' : '#0891b2';
        waterHighlight = atmos.isSunset ? '#fef08a' : '#ecfeff';
        if (boardwalkBlend > 0.08) {
          rightGuardrail = 'boardwalk';
          rightRailOffset = 1.08 + boardwalkDeckExtra;
        } else {
          rightGuardrail = 'lake';
          rightRailOffset = 1.13;
        }
      } else if (style === 'wuling') {
        if (useWulingStageBackdrop) {
          // Painted Wuling stage artwork already includes road-hugging guardrails, cliffs & retaining walls;
          // suppress duplicate procedural guardrails so there are never double/floating barriers.
          leftGuardrail = 'none';
          rightGuardrail = 'none';
        } else if (segPct < 0.38) {
          leftGround = alt ? '#409e4b' : '#358c3f';
          rightGround = leftGround;
          rightGuardrail = sharpCurve && outerCurveSide === 1 ? 'yellow_black' : 'red_white';
          if (sharpCurve && outerCurveSide === -1) leftGuardrail = 'yellow_black';
        } else if (segPct < 0.72) {
          leftGround = alt ? '#828b99' : '#707987';
          rightGround = alt ? '#a2b849' : '#90a63f';
          rightGuardrail = sharpCurve ? 'yellow_black' : 'steel';
        } else {
          leftGround = alt ? '#9098a6' : '#7f8794';
          rightGround = alt ? '#b3c25b' : '#9fae4b';
          leftGuardrail = 'steel';
          rightGuardrail = sharpCurve ? 'yellow_black' : 'steel';
        }
      } else if (style === 'fengguizui') {
        leftGround = alt ? '#3c9e4b' : '#328c40';
        rightGround = alt ? '#46a854' : '#3a9447';
        rightGuardrail = sharpCurve && outerCurveSide === 1 ? 'yellow_black' : 'red_white';
        if (sharpCurve && outerCurveSide === -1) leftGuardrail = 'yellow_black';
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
        leftGuardrail = sharpCurve && outerCurveSide === -1 ? 'yellow_black' : 'red_white';
        if (sharpCurve && outerCurveSide === 1) rightGuardrail = 'yellow_black';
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

      // Open guardrails cleanly in front of convenience stores / supply station aprons
      if (storeClearLeft.has(seg.index) && !leftWater) leftGuardrail = 'none';
      if (storeClearRight.has(seg.index) && !rightWater) rightGuardrail = 'none';

      projectedList.push({ seg, p1, p2, clipY: segClipY, leftWater, rightWater, segPct, fogFactor });

      // Apply atmospheric depth fog & time-of-day tinting to terrain, water, road & shoulder
      const fogLeftGround = this.blendHexWithAtmosphere(leftGround, roadAtmos, fogFactor);
      const fogRightGround = this.blendHexWithAtmosphere(rightGround, roadAtmos, fogFactor);
      const fogWater = this.blendHexWithAtmosphere(waterColor, roadAtmos, fogFactor * 0.9);
      const fogRoad = this.blendHexWithAtmosphere(roadColor, roadAtmos, fogFactor * 0.86);
      const fogShoulder = this.blendHexWithAtmosphere(shoulderColor, roadAtmos, fogFactor * 0.88);
      const fogCurb = this.blendHexWithAtmosphere(isNightView ? '#1e293b' : '#475569', roadAtmos, fogFactor * 0.88);

      // 2. Fill left & right background strips (extend slightly beyond viewport for camera roll)
      //    On Wuling with 10-stage anime-feature-film backgrounds, skip opaque full-width ground fills
      //    so the painted flanking landmarks (Geographic Center, Red Bridge, Wushe, Cingjing, Sea of Clouds, Wuling Pavilion)
      //    shine cleanly on both sides of the pseudo-3D road corridor!
      const bandH = p1.screenY - p2.screenY + 1;
      const splitX = (p1.screenX + p2.screenX) * 0.5;
      if (!useWulingStageBackdrop) {
        ctx.fillStyle = leftWater ? fogWater : fogLeftGround;
        ctx.fillRect(-40, p2.screenY, Math.max(0, splitX + 42), bandH);
        if (style === 'sun_moon_lake' && rightWater && !state.isParade) {
          // Crystal-clear Sun Moon Lake emerald-turquoise horizontal depth gradient (shallow jade near shore -> deep turquoise-blue offshore)
          const shoreX = Math.max(-40, splitX - 1);
          const lakeW = Math.max(1, this.width - shoreX + 44);
          const nearHex = isNightView
            ? '#0f3042'
            : isWet
              ? alt ? '#0f766e' : '#115e59'
              : atmos.isSunset
                ? alt ? '#0d9488' : '#0f766e'
                : atmos.isDawn
                  ? alt ? '#2dd4bf' : '#14b8a6'
                  : alt ? '#22d3ee' : '#06b6d4';
          const midHex = isNightView
            ? '#0c2747'
            : isWet
              ? alt ? '#0369a1' : '#075985'
              : atmos.isSunset
                ? alt ? '#0e7490' : '#155e75'
                : atmos.isDawn
                  ? alt ? '#0891b2' : '#0e7490'
                  : alt ? '#0ea5e9' : '#0284c7';
          const farHex = isNightView
            ? '#081b36'
            : atmos.isSunset
              ? alt ? '#1d4ed8' : '#1e40af'
              : alt ? '#0284c7' : '#0369a1';
          const wGrad = ctx.createLinearGradient(shoreX + p1.screenW * 1.1, p2.screenY, this.width + 40, p2.screenY);
          wGrad.addColorStop(0, this.blendHexWithAtmosphere(nearHex, atmos, fogFactor * 0.88));
          wGrad.addColorStop(0.36, this.blendHexWithAtmosphere(midHex, atmos, fogFactor * 0.9));
          wGrad.addColorStop(1, this.blendHexWithAtmosphere(farHex, atmos, fogFactor * 0.92));
          ctx.fillStyle = wGrad;
          ctx.fillRect(shoreX, p2.screenY, lakeW, bandH);
        } else {
          ctx.fillStyle = rightWater ? fogWater : fogRightGround;
          ctx.fillRect(Math.max(-40, splitX - 1), p2.screenY, Math.max(0, this.width - splitX + 44), bandH);
        }
      }

      // Smooth multi-band road-shoulder transition:
      // - Standard routes: gravel/soil strip (1.14..1.23) + natural grass verge (1.22..1.42) + store aprons
      // - Wuling 10-stage artwork: weathered alpine gravel strip (1.08..1.16) + soft-feathered stage-matched
      //   turf/rocky verge (1.15..1.32) so the live curving road blends organically into the painted terrain!
      if (!state.isParade && !seg.isBridge) {
        if (useWulingStageBackdrop && wulingPalette) {
          const wGravel = this.blendHexWithAtmosphere(
            isNightView ? '#27303d' : alt ? wulingPalette.gravelHex : '#7b7a72',
            roadAtmos,
            fogFactor * 0.9,
          );
          const wLeftVerge = this.blendHexWithAtmosphere(
            isNightView ? '#192a22' : wulingPalette.leftVergeHex,
            roadAtmos,
            fogFactor * 0.92,
          );
          const wRightVerge = this.blendHexWithAtmosphere(
            isNightView ? '#192a22' : wulingPalette.rightVergeHex,
            roadAtmos,
            fogFactor * 0.92,
          );
          // Weathered gravel/drainage strip right outside the concrete curb
          this.drawPolygon(
            p1.screenX - p1.screenW * 1.16, p1.screenY,
            p1.screenX - p1.screenW * 1.08, p1.screenY,
            p2.screenX - p2.screenW * 1.08, p2.screenY,
            p2.screenX - p2.screenW * 1.16, p2.screenY,
            wGravel,
          );
          this.drawPolygon(
            p1.screenX + p1.screenW * 1.08, p1.screenY,
            p1.screenX + p1.screenW * 1.16, p1.screenY,
            p2.screenX + p2.screenW * 1.16, p2.screenY,
            p2.screenX + p2.screenW * 1.08, p2.screenY,
            wGravel,
          );
          // Soft-feathered outer alpine turf/rock verge transitioning into the painted backdrop
          const prevAlpha = ctx.globalAlpha;
          ctx.globalAlpha = prevAlpha * (alt ? 0.62 : 0.48);
          this.drawPolygon(
            p1.screenX - p1.screenW * 1.32, p1.screenY,
            p1.screenX - p1.screenW * 1.15, p1.screenY,
            p2.screenX - p2.screenW * 1.15, p2.screenY,
            p2.screenX - p2.screenW * 1.32, p2.screenY,
            wLeftVerge,
          );
          this.drawPolygon(
            p1.screenX + p1.screenW * 1.15, p1.screenY,
            p1.screenX + p1.screenW * 1.32, p1.screenY,
            p2.screenX + p2.screenW * 1.32, p2.screenY,
            p2.screenX + p2.screenW * 1.15, p2.screenY,
            wRightVerge,
          );
          ctx.globalAlpha = prevAlpha;
        } else if (!useWulingStageBackdrop) {
          const gravelHex = isNightView
            ? alt ? '#28303d' : '#222936'
            : style === 'wuling' && segPct > 0.38
              ? alt ? '#9ca3af' : '#8b93a0'
              : alt ? '#a8a29e' : '#96908c';
          const vergeHex = isNightView
            ? alt ? '#112a1d' : '#0e2318'
            : alt ? '#3f8c3c' : '#357a34';
          const fogGravel = this.blendHexWithAtmosphere(gravelHex, roadAtmos, fogFactor * 0.9);
          const fogVerge = this.blendHexWithAtmosphere(vergeHex, roadAtmos, fogFactor * 0.92);
          const vergeOuterMult = 1.42;

          const drawStoreSidewalk = (s: -1 | 1, isCurbEdge: boolean) => {
            const isPebbleStrip = seg.index % 3 === 0;
            const tileHex = isNightView
              ? isPebbleStrip ? '#3a4659' : alt ? '#2e3a4d' : '#283344'
              : isPebbleStrip ? '#d8dce2' : alt ? '#bcc4ce' : '#b0b8c4';
            const fogTile = this.blendHexWithAtmosphere(tileHex, roadAtmos, fogFactor * 0.86);
            const innerF = s * 1.14;
            const outerF = s * 3.6;
            const lo = Math.min(innerF, outerF);
            const hi = Math.max(innerF, outerF);
            this.drawPolygon(
              p1.screenX + p1.screenW * lo, p1.screenY,
              p1.screenX + p1.screenW * hi, p1.screenY,
              p2.screenX + p2.screenW * hi, p2.screenY,
              p2.screenX + p2.screenW * lo, p2.screenY,
              fogTile,
            );
            // Crisp curb-edge parking/transition line (red-white at apron ends, clean stone curb along storefront)
            const curbHex = isCurbEdge
              ? (seg.index % 2 === 0 ? '#dc2626' : '#f8fafc')
              : isNightView ? '#475569' : '#e2e8f0';
            const fogApronCurb = this.blendHexWithAtmosphere(curbHex, roadAtmos, fogFactor * 0.82);
            const cA = s * 1.13;
            const cB = s * 1.19;
            const cLo = Math.min(cA, cB);
            const cHi = Math.max(cA, cB);
            this.drawPolygon(
              p1.screenX + p1.screenW * cLo, p1.screenY,
              p1.screenX + p1.screenW * cHi, p1.screenY,
              p2.screenX + p2.screenW * cHi, p2.screenY,
              p2.screenX + p2.screenW * cLo, p2.screenY,
              fogApronCurb,
            );
          };

          if (!leftWater) {
            if (storeApronLeft.has(seg.index)) {
              drawStoreSidewalk(-1, storeCurbEdgeLeft.has(seg.index));
            } else {
              this.drawPolygon(
                p1.screenX - p1.screenW * vergeOuterMult, p1.screenY,
                p1.screenX - p1.screenW * 1.22, p1.screenY,
                p2.screenX - p2.screenW * 1.22, p2.screenY,
                p2.screenX - p2.screenW * vergeOuterMult, p2.screenY,
                fogVerge,
              );
              this.drawPolygon(
                p1.screenX - p1.screenW * 1.23, p1.screenY,
                p1.screenX - p1.screenW * 1.14, p1.screenY,
                p2.screenX - p2.screenW * 1.14, p2.screenY,
                p2.screenX - p2.screenW * 1.23, p2.screenY,
                fogGravel,
              );
            }
          }
          if (!rightWater) {
            if (storeApronRight.has(seg.index)) {
              drawStoreSidewalk(1, storeCurbEdgeRight.has(seg.index));
            } else {
              this.drawPolygon(
                p1.screenX + p1.screenW * 1.22, p1.screenY,
                p1.screenX + p1.screenW * vergeOuterMult, p1.screenY,
                p2.screenX + p2.screenW * vergeOuterMult, p2.screenY,
                p2.screenX + p2.screenW * 1.22, p2.screenY,
                fogVerge,
              );
              this.drawPolygon(
                p1.screenX + p1.screenW * 1.14, p1.screenY,
                p1.screenX + p1.screenW * 1.23, p1.screenY,
                p2.screenX + p2.screenW * 1.23, p2.screenY,
                p2.screenX + p2.screenW * 1.14, p2.screenY,
                fogGravel,
              );
            }
          }
        }
      }

      // Animated shimmering waves / sunlight glitter (波光粼粼) on lake & ocean sides
      if ((leftWater || rightWater) && bandH > 0.5) {
        if (style === 'sun_moon_lake' && rightWater && !state.isParade) {
          const waterStartX = p1.screenX + p1.screenW * (1.16 + boardwalkDeckExtra);
          const waterSpan = this.width + 40 - waterStartX;
          if (waterSpan > 12) {
            const rainFade = Math.max(0.18, 1 - weather.rainIntensity * 0.78);
            const depthFade = 1 - fogFactor * 0.82;
            const glitterBaseAlpha = (isNightView ? 0.22 : atmos.isSunset ? 0.72 : atmos.isDawn ? 0.54 : 0.62) * rainFade * depthFade;

            // 1. Soft shoreline aqua-white ripple lapping gently against embankment / boardwalk pilings
            if (seg.index % 2 === 0 && glitterBaseAlpha > 0.05) {
              const lapShift = Math.sin(nowSec * 2.8 + seg.index * 0.5) * p1.screenW * 0.06;
              ctx.fillStyle = atmos.isSunset
                ? `rgba(254, 240, 138, ${(glitterBaseAlpha * 0.52).toFixed(3)})`
                : `rgba(224, 252, 255, ${(glitterBaseAlpha * 0.58).toFixed(3)})`;
              ctx.fillRect(
                waterStartX + Math.max(2, p1.screenW * 0.05 + lapShift),
                p2.screenY,
                Math.min(waterSpan * 0.35, Math.max(6, p1.screenW * 0.28)),
                Math.max(1, bandH * 0.42),
              );
            }

            // 2. Animated 波光粼粼 sunlight reflection path & twinkling diamond sparkles synced to sunScreenX & timeOfDay
            if (!isNightView && glitterBaseAlpha > 0.06) {
              const sunCol = atmos.isSunset ? '255, 232, 140' : atmos.isDawn ? '255, 248, 220' : '255, 255, 250';
              const warmCol = atmos.isSunset ? '251, 191, 36' : '165, 243, 252';
              // Primary sun-path shimmer ribbons aligned near sunScreenX
              const pathCenter = Math.max(waterStartX + waterSpan * 0.16, Math.min(this.width - 24, sunScreenX + p1.screenW * 0.35));
              const pathHalfW = Math.max(38, p1.screenW * 0.75 + (1 - fogFactor) * 55);
              for (let g = 0; g < 3; g++) {
                const hash = Math.sin(seg.index * 12.9898 + g * 78.233) * 43758.5453;
                const frac = hash - Math.floor(hash); // deterministic 0..1
                const twinkle = 0.35 + 0.65 * Math.max(0, Math.sin(nowSec * (4.2 + g * 1.3) + seg.index * 0.9 + g * 2.4));
                if (twinkle < 0.42) continue;
                const gx =
                  g < 2
                    ? pathCenter + (frac - 0.5) * 2 * pathHalfW + Math.sin(nowSec * 2.1 + seg.index * 0.3 + g) * 8
                    : waterStartX + frac * waterSpan;
                if (gx <= waterStartX + 4 || gx >= this.width + 20) continue;
                const gw = Math.max(4, (10 + frac * 22) * (0.4 + 0.6 * (1 - fogFactor)) * (g === 2 ? 0.65 : 1));
                const gh = Math.max(1, Math.min(3.2, bandH * 0.55));
                const a = glitterBaseAlpha * twinkle * (g === 2 ? 0.55 : 0.92);
                ctx.fillStyle = `rgba(${g === 0 ? sunCol : warmCol}, ${a.toFixed(3)})`;
                ctx.fillRect(gx - gw * 0.5, p2.screenY + bandH * 0.2, gw, gh);
                // Crisp sunlit diamond star glint on peak twinkle for authentic 波光粼粼 shimmer
                if (g === 0 && twinkle > 0.82 && n < 72 && fogFactor < 0.65) {
                  const sr = Math.max(1.8, Math.min(4.8, (1 - fogFactor) * 4.2));
                  ctx.fillStyle = `rgba(${sunCol}, ${(a * 0.95).toFixed(3)})`;
                  ctx.beginPath();
                  ctx.moveTo(gx, p2.screenY - sr);
                  ctx.lineTo(gx + sr * 1.4, p2.screenY + gh * 0.5);
                  ctx.lineTo(gx, p2.screenY + gh + sr);
                  ctx.lineTo(gx - sr * 1.4, p2.screenY + gh * 0.5);
                  ctx.closePath();
                  ctx.fill();
                }
              }
            }
          }
        } else if (bandH > 0.6 && seg.index % 2 === 0) {
          const waveShift = Math.sin(nowSec * 3.2 + seg.index * 0.55) * p1.screenW * 0.12;
          ctx.fillStyle = waterHighlight;
          ctx.globalAlpha = (isNightView ? 0.24 : 0.55) * (1 - fogFactor * 0.8);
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
      }

      // 2b. Sun Moon Lake Lakeside Embankment OR Warm Wooden Boardwalk / Pier Deck (木棧道 / 水上自行車道)
      if (style === 'sun_moon_lake' && rightWater && !state.isParade) {
        if (boardwalkDeckExtra > 0.01) {
          const deckIn = 1.05;
          const deckOut = 1.08 + boardwalkDeckExtra;
          const fasciaOut = deckOut + 0.055;

          // Wooden support pilings dipping into the emerald lake water every 3 segments on near-to-mid view
          if (n < 68 && seg.index % 3 === 0 && p1.screenW > 18) {
            const pileX = p1.screenX + p1.screenW * (deckOut + 0.01);
            const pileW = Math.max(2.2, p1.screenW * 0.036);
            const pileH = Math.max(4, p1.screenW * 0.13);
            ctx.fillStyle = this.blendHexWithAtmosphere('#5c3a21', atmos, fogFactor * 0.86);
            ctx.fillRect(pileX - pileW * 0.5, p1.screenY, pileW, pileH);
            // Soft water ripple ring around piling base
            ctx.fillStyle = `rgba(224, 252, 255, ${(0.42 * (1 - fogFactor * 0.8)).toFixed(3)})`;
            ctx.fillRect(pileX - pileW * 1.5, p1.screenY + pileH - 1.5, pileW * 3.0, Math.max(1.2, pileW * 0.35));
          }

          // Dark timber outer fascia beam overhanging the water
          const fasciaHex = isNightView ? '#291c14' : atmos.isSunset ? '#6b3416' : '#5c3317';
          this.drawPolygon(
            p1.screenX + p1.screenW * deckOut, p1.screenY,
            p1.screenX + p1.screenW * fasciaOut, p1.screenY,
            p2.screenX + p2.screenW * fasciaOut, p2.screenY,
            p2.screenX + p2.screenW * deckOut, p2.screenY,
            this.blendHexWithAtmosphere(fasciaHex, atmos, fogFactor * 0.86),
          );

          // Warm cedar / teak wooden boardwalk planks (alternating natural wood grain tones)
          const plankTone = seg.index % 3;
          const woodHex = isNightView
            ? plankTone === 0 ? '#4a3525' : '#3d2b1e'
            : atmos.isSunset
              ? plankTone === 0 ? '#d98a4e' : plankTone === 1 ? '#c97a3e' : '#b86a32'
              : plankTone === 0 ? '#c88c58' : plankTone === 1 ? '#b97b49' : '#a86c3d';
          this.drawPolygon(
            p1.screenX + p1.screenW * deckIn, p1.screenY,
            p1.screenX + p1.screenW * deckOut, p1.screenY,
            p2.screenX + p2.screenW * deckOut, p2.screenY,
            p2.screenX + p2.screenW * deckIn, p2.screenY,
            this.blendHexWithAtmosphere(woodHex, atmos, fogFactor * 0.84),
          );

          // Crisp horizontal plank seam line between wooden boards on near segments
          if (n < 52 && bandH > 1.2) {
            ctx.save();
            ctx.strokeStyle = this.blendHexWithAtmosphere('#5c3317', atmos, fogFactor * 0.82);
            ctx.globalAlpha = 0.45 * (1 - fogFactor * 0.8);
            ctx.lineWidth = Math.max(0.8, bandH * 0.12);
            ctx.beginPath();
            ctx.moveTo(p1.screenX + p1.screenW * (deckIn + 0.02), p1.screenY);
            ctx.lineTo(p1.screenX + p1.screenW * deckOut, p1.screenY);
            ctx.stroke();
            ctx.restore();
          }
        } else {
          // Clean stone lakeside embankment wall bridging the concrete shoulder (1.12) cleanly into the turquoise water (1.22)
          const embHex = isNightView ? '#334155' : alt ? '#94a3b8' : '#7f8ea3';
          this.drawPolygon(
            p1.screenX + p1.screenW * 1.12, p1.screenY,
            p1.screenX + p1.screenW * 1.22, p1.screenY,
            p2.screenX + p2.screenW * 1.22, p2.screenY,
            p2.screenX + p2.screenW * 1.12, p2.screenY,
            this.blendHexWithAtmosphere(embHex, atmos, fogFactor * 0.86),
          );
        }
      }

      // 3. Crisp 3D-beveled concrete road shoulder / gutter with dark outer curb
      const leftRimMult = useWulingStageBackdrop ? 1.09 : 1.15;
      const rightRimMult = useWulingStageBackdrop ? 1.09 : boardwalkDeckExtra > 0.01 ? 1.08 : 1.15;
      this.drawPolygon(
        p1.screenX - p1.screenW * leftRimMult, p1.screenY,
        p1.screenX + p1.screenW * rightRimMult, p1.screenY,
        p2.screenX + p2.screenW * rightRimMult, p2.screenY,
        p2.screenX - p2.screenW * leftRimMult, p2.screenY,
        fogCurb,
      );

      const leftShMult = useWulingStageBackdrop ? 1.06 : 1.12;
      const rightShMult = useWulingStageBackdrop ? 1.06 : boardwalkDeckExtra > 0.01 ? 1.06 : 1.12;
      this.drawPolygon(
        p1.screenX - p1.screenW * leftShMult, p1.screenY,
        p1.screenX + p1.screenW * rightShMult, p1.screenY,
        p2.screenX + p2.screenW * rightShMult, p2.screenY,
        p2.screenX - p2.screenW * leftShMult, p2.screenY,
        fogShoulder,
      );

      // 4. Asphalt surface
      this.drawPolygon(
        p1.screenX - p1.screenW, p1.screenY,
        p1.screenX + p1.screenW, p1.screenY,
        p2.screenX + p2.screenW, p2.screenY,
        p2.screenX - p2.screenW, p2.screenY,
        fogRoad,
      );

      // 4a. Subtle curb inner shadow along road edges
      const edgeShad = isNightView ? 'rgba(2, 6, 23, 0.35)' : `rgba(30, 41, 59, ${(0.16 * (1 - fogFactor * 0.7)).toFixed(3)})`;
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
        const sheenAlpha = (isWet ? 0.22 : 0.13) * (1 - fogFactor * 0.75);
        const sheenCol = isWet
          ? `rgba(186, 230, 253, ${sheenAlpha.toFixed(3)})`
          : atmos.isSunset
            ? `rgba(255, 215, 165, ${(sheenAlpha * 1.3).toFixed(3)})`
            : `rgba(255, 252, 235, ${sheenAlpha.toFixed(3)})`;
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
      if (isTreeLined && bandH > 0.7 && fogFactor < 0.72) {
        const wave = Math.sin(seg.index * 0.62) + Math.cos(seg.index * 0.27) * 0.65;
        if (wave > -0.15) {
          const shadAlpha = (seg.isGreenTunnel ? 0.28 : 0.17 + Math.min(0.11, wave * 0.07)) * (1 - fogFactor);
          const shadCol = `rgba(34, 48, 68, ${shadAlpha.toFixed(3)})`;
          // Left canopy shadow reaching diagonally across left/center asphalt (skip on open store apron)
          if (!storeApronLeft.has(seg.index)) {
            const lReach = 0.22 + 0.46 * (0.5 + 0.5 * Math.sin(seg.index * 0.41));
            this.drawPolygon(
              p1.screenX - p1.screenW * 1.04, p1.screenY,
              p1.screenX - p1.screenW * (1 - lReach), p1.screenY,
              p2.screenX - p2.screenW * (1 - lReach * 0.92), p2.screenY,
              p2.screenX - p2.screenW * 1.04, p2.screenY,
              shadCol,
            );
          }
          // Right canopy dappled shadow patch reaching inward from right trees (skip on lakeside or open store apron)
          if (!rightWater && !storeApronRight.has(seg.index)) {
            const rReach = 0.28 + 0.52 * (0.5 + 0.5 * Math.cos(seg.index * 0.53 + 1.1));
            this.drawPolygon(
              p1.screenX + p1.screenW * (1 - rReach), p1.screenY,
              p1.screenX + p1.screenW * 1.04, p1.screenY,
              p2.screenX + p2.screenW * 1.04, p2.screenY,
              p2.screenX + p2.screenW * (1 - rReach * 0.92), p2.screenY,
              shadCol,
            );
          }
          // Extra leafy dappled spots on near segments
          if (n < 32 && bandH > 2.2 && !rightWater && !storeApronLeft.has(seg.index) && !storeApronRight.has(seg.index)) {
            const spotX = p1.screenX + Math.sin(seg.index * 1.9) * p1.screenW * 0.42;
            const spotY = (p1.screenY + p2.screenY) * 0.5;
            ctx.fillStyle = `rgba(28, 42, 62, ${(shadAlpha * 0.85).toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(spotX, spotY, p1.screenW * 0.16, Math.max(1.5, bandH * 0.48), 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 4d. Taiwanese Metal Drainage Grates (路肩鐵製水溝蓋) — regular right shoulder (skip on wooden boardwalks) + both store aprons
      if (!seg.isBridge && !state.isParade && n < 56 && bandH > 1.4) {
        const drawDrainGrate = (s: -1 | 1) => {
          const gA = s * 0.99;
          const gB = s * 1.11;
          const gLo = Math.min(gA, gB);
          const gHi = Math.max(gA, gB);
          const grateCol = this.blendHexWithAtmosphere(isNightView ? '#1e293b' : '#334155', atmos, fogFactor * 0.82);
          this.drawPolygon(
            p1.screenX + p1.screenW * gLo, p1.screenY,
            p1.screenX + p1.screenW * gHi, p1.screenY,
            p2.screenX + p2.screenW * gHi, p2.screenY,
            p2.screenX + p2.screenW * gLo, p2.screenY,
            grateCol,
          );
          if (n < 28 && bandH > 2.6) {
            ctx.save();
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = Math.max(1, bandH * 0.12);
            const gy = (p1.screenY + p2.screenY) * 0.5;
            const midX = (p1.screenX + p2.screenX) * 0.5;
            const midW = (p1.screenW + p2.screenW) * 0.5;
            ctx.beginPath();
            ctx.moveTo(midX + midW * (gLo + 0.015), gy);
            ctx.lineTo(midX + midW * (gHi - 0.015), gy);
            ctx.stroke();
            ctx.restore();
          }
        };
        if (boardwalkDeckExtra < 0.02 && (seg.index % 9 === 3 || (storeApronRight.has(seg.index) && seg.index % 3 === 0))) {
          drawDrainGrate(1);
        }
        if (storeApronLeft.has(seg.index) && seg.index % 3 === 0) {
          drawDrainGrate(-1);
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
        const edgeColor = this.blendHexWithAtmosphere(isNightView ? '#cbd5e1' : '#ffffff', atmos, fogFactor * 0.8);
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
        const yellowCol = this.blendHexWithAtmosphere(isNightView ? '#fde047' : '#f5c542', atmos, fogFactor * 0.78);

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
          const dashCol = this.blendHexWithAtmosphere('#f8fafc', atmos, fogFactor * 0.8);
          for (const laneFrac of [-0.47, 0.47]) {
            const lx1 = p1.screenX + p1.screenW * laneFrac;
            const lx2 = p2.screenX + p2.screenW * laneFrac;
            this.drawPolygon(
              lx1 - lw1, p1.screenY,
              lx1 + lw1, p1.screenY,
              lx2 + lw2, p2.screenY,
              lx2 - lw2, p2.screenY,
              dashCol,
            );
          }
        }

        // Painted asphalt "慢" or Bike Lane emblem
        if (seg.asphaltMark && p1.screenW > 55 && bandH > 2) {
          this.drawAsphaltMarking(p1, p2, seg.asphaltMark, isNightView);
        }
      }

      // 7. Continuous Roadside Guardrails / Seawalls / Bridge Railings / Wooden Boardwalk Railings
      if (leftGuardrail !== 'none') {
        this.drawRoadsideRail(p1, p2, -1, leftGuardrail, alt, seg.index, atmos, fogFactor);
      }
      if (rightGuardrail !== 'none') {
        this.drawRoadsideRail(p1, p2, 1, rightGuardrail, alt, seg.index, atmos, fogFactor, rightRailOffset);
      }

      if (needsSegSave) {
        ctx.restore();
      }
    }

    // Soft atmospheric horizon mist blend so the far tip of the road melts smoothly into distant mountains/horizon
    if (projectedSegs.length > 0 && !state.isParade) {
      const [fr, fg, fb] = roadAtmos.fogRgb;
      const farSeg = projectedSegs[projectedSegs.length - 1];
      const isNearFarHorizon = farSeg.n >= DRAW_DISTANCE - 26;
      const hazeH = useWulingStageBackdrop ? (isNearFarHorizon ? 30 : 18) : 22;
      const hazeAlpha = useWulingStageBackdrop
        ? (atmos.isNight ? 0.24 : isNearFarHorizon ? 0.36 : 0.22)
        : (atmos.isNight ? 0.2 : 0.28);
      const hazeGrad = ctx.createLinearGradient(0, topRoadY - hazeH * 0.5, 0, topRoadY + hazeH * 0.7);
      hazeGrad.addColorStop(0, `rgba(${fr}, ${fg}, ${fb}, 0)`);
      hazeGrad.addColorStop(0.45, `rgba(${fr}, ${fg}, ${fb}, ${hazeAlpha.toFixed(3)})`);
      hazeGrad.addColorStop(1, `rgba(${fr}, ${fg}, ${fb}, 0)`);
      ctx.fillStyle = hazeGrad;
      ctx.fillRect(-44, topRoadY - hazeH * 0.5, this.width + 88, hazeH * 1.2);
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
    const prevPoleAnchor: Record<number, { x: number; y: number; scale: number; segIdx: number } | null> = { '-1': null, '1': null };

    // Painter's algorithm back-to-front for props, spectators (in parade), items, and NPCs
    for (let i = projectedList.length - 1; i >= 0; i--) {
      const { seg, p1, clipY, leftWater, rightWater, segPct, fogFactor } = projectedList[i];
      const roadScale = p1.screenW; // half-road width in pixels
      // Smooth atmospheric fade for very distant props so they emerge gently from the horizon haze
      const propDepthAlpha = fogFactor > 0.45 ? Math.max(0.24, 1 - (fogFactor - 0.45) * 1.55) : 1;

      // 1. Roadside scenery props & Taiwan landmarks
      if (seg.props.length > 0) {
        ctx.save();
        if (propDepthAlpha < 0.99) ctx.globalAlpha = propDepthAlpha;
        for (const prop of seg.props) {
          const isPhotoLandmark =
            prop.kind === 'photo_wuling_deck' ||
            prop.kind === 'photo_fengguizui_deck' ||
            prop.kind === 'photo_baguashan_deck' ||
            prop.kind === 'photo_coastal_lighthouse' ||
            prop.kind === 'photo_sunmoon_deck' ||
            prop.kind === 'photo_mushroom_pavilion';
          if (
            useWulingStageBackdrop &&
            !isPhotoLandmark &&
            prop.kind !== 'arch_start' &&
            prop.kind !== 'arch_finish' &&
            prop.kind !== 'wuling_summit' &&
            prop.kind !== 'supply_station' &&
            prop.kind !== 'elevation_sign' &&
            prop.kind !== 'landmark_sign' &&
            prop.kind !== 'milepost' &&
            prop.kind !== 'curve_sign'
          ) {
            continue;
          }
          const pScale = prop.scale ?? 1.0;
          const scaledRoad = roadScale * pScale;
          if (isPhotoLandmark) {
            const pSide: -1 | 1 = prop.side === -1 ? -1 : 1;
            const px = p1.screenX + pSide * Math.max(1.24, prop.offset) * roadScale;
            const isChecked = Boolean(prop.photoSpotId && state.checkedPhotoSpotIds?.has(prop.photoSpotId));
            this.drawPhotoLandmarkProp(
              prop.kind as PhotoLandmarkKind,
              px,
              p1.screenY,
              roadScale,
              pSide,
              prop.label ?? '台灣打卡景點',
              isChecked,
              atmos,
              fogFactor,
              pScale,
              nowSec,
              clipY,
            );
          } else if (prop.kind === 'arch_start' || prop.kind === 'arch_finish') {
            this.drawPropContactShadow(p1.screenX - roadScale * 1.14, p1.screenY, roadScale * 0.2, roadScale * 0.04, clipY, atmos, fogFactor);
            this.drawPropContactShadow(p1.screenX + roadScale * 1.14, p1.screenY, roadScale * 0.2, roadScale * 0.04, clipY, atmos, fogFactor);
            this.drawGantryArch(p1.screenX, p1.screenY, roadScale, prop.label ?? '', prop.kind === 'arch_finish', clipY);
          } else if (prop.kind === 'sprint_gate_start' || prop.kind === 'sprint_gate_finish') {
            this.drawPropContactShadow(p1.screenX - roadScale * 1.16, p1.screenY, roadScale * 0.22, roadScale * 0.045, clipY, atmos, fogFactor);
            this.drawPropContactShadow(p1.screenX + roadScale * 1.16, p1.screenY, roadScale * 0.22, roadScale * 0.045, clipY, atmos, fogFactor);
            this.drawSprintKingGate(
              p1.screenX,
              p1.screenY,
              roadScale,
              prop.label ?? '⚡ 水社段衝刺王',
              prop.kind === 'sprint_gate_finish',
              nowSec,
              clipY,
            );
          } else if (prop.kind === 'wuling_summit') {
            this.drawPropContactShadow(p1.screenX - roadScale * 1.18, p1.screenY, roadScale * 0.22, roadScale * 0.045, clipY, atmos, fogFactor);
            this.drawPropContactShadow(p1.screenX + roadScale * 1.18, p1.screenY, roadScale * 0.22, roadScale * 0.045, clipY, atmos, fogFactor);
            this.drawWulingSummit(p1.screenX, p1.screenY, roadScale, prop.label ?? '武嶺 3275m', prop.subLabel ?? '', clipY);
          } else if (prop.kind === 'fengguizui_pavilion') {
            this.drawPropContactShadow(p1.screenX - roadScale * 1.15, p1.screenY, roadScale * 0.18, roadScale * 0.04, clipY, atmos, fogFactor);
            this.drawPropContactShadow(p1.screenX + roadScale * 1.15, p1.screenY, roadScale * 0.18, roadScale * 0.04, clipY, atmos, fogFactor);
            this.drawFengguizuiPavilion(p1.screenX, p1.screenY, roadScale, prop.label ?? '風櫃嘴涼亭', clipY);
          } else if (prop.kind === 'lighthouse') {
            const px = p1.screenX + prop.side * Math.max(1.7, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, roadScale * 0.44, roadScale * 0.065, clipY, atmos, fogFactor);
            this.drawLighthouse(px, p1.screenY, roadScale, prop.label ?? '燈塔', prop.subLabel ?? '', nowSec, clipY);
          } else if (prop.kind === 'supply_station') {
            const px = p1.screenX + prop.side * Math.max(1.52, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, roadScale * 0.68, roadScale * 0.075, clipY, atmos, fogFactor);
            this.drawSupplyStation(px, p1.screenY, roadScale, prop.label ?? '補給站', prop.subLabel ?? '', clipY);
          } else if (prop.kind === 'landmark_sign') {
            const px = p1.screenX + prop.side * Math.max(1.32, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, roadScale * 0.22, roadScale * 0.036, clipY, atmos, fogFactor);
            this.drawLandmarkSign(px, p1.screenY, scaledRoad, prop.label ?? '', prop.subLabel ?? '', atmos, fogFactor, clipY);
          } else if (prop.kind === 'geo_center_monument') {
            const px = p1.screenX + prop.side * Math.max(1.4, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, roadScale * 0.34, roadScale * 0.05, clipY, atmos, fogFactor);
            this.drawGeoCenterMonument(px, p1.screenY, roadScale, prop.label ?? '台灣地理中心碑', clipY);
          } else if (prop.kind === 'fengshan_temple') {
            this.drawPropContactShadow(p1.screenX - roadScale * 1.2, p1.screenY, roadScale * 0.24, roadScale * 0.045, clipY, atmos, fogFactor);
            this.drawPropContactShadow(p1.screenX + roadScale * 1.2, p1.screenY, roadScale * 0.24, roadScale * 0.045, clipY, atmos, fogFactor);
            this.drawFengshanTemple(p1.screenX, p1.screenY, roadScale, prop.label ?? '鳳山寺', clipY);
          } else if (prop.kind === 'cycling_cafe') {
            const cafeSide: -1 | 1 = prop.side === -1 ? -1 : 1;
            const px = p1.screenX + cafeSide * Math.max(1.24, prop.offset - 0.16) * roadScale;
            if (this.images['prop_mountain_cafe']?.complete && this.images['prop_mountain_cafe'].naturalWidth > 0) {
              this.drawArchitecturalSceneryProp(
                'mountain_cafe',
                px,
                p1.screenY,
                roadScale,
                cafeSide,
                atmos,
                fogFactor,
                pScale,
                clipY,
              );
            } else {
              this.drawPropContactShadow(px, p1.screenY, roadScale * 0.8, roadScale * 0.08, clipY, atmos, fogFactor);
              this.drawCyclingCafe(px, p1.screenY, roadScale, prop.label ?? '139 單車咖啡', prop.subLabel ?? '', clipY);
            }
          } else if (
            prop.kind === 'temple_archway' ||
            prop.kind === 'roadside_shops' ||
            prop.kind === 'taiwan_temple' ||
            prop.kind === 'mountain_cafe'
          ) {
            const bSide: -1 | 1 = prop.side === -1 ? -1 : 1;
            const px = p1.screenX + bSide * Math.max(1.22, prop.offset) * roadScale;
            this.drawArchitecturalSceneryProp(
              prop.kind,
              px,
              p1.screenY,
              roadScale,
              bSide,
              atmos,
              fogFactor,
              pScale,
              clipY,
            );
          } else if (prop.kind === 'shuishe_pier') {
            const px = p1.screenX + prop.side * Math.max(1.38, prop.offset) * roadScale;
            this.drawShuishePier(px, p1.screenY, roadScale, prop.label ?? '水社碼頭', prop.subLabel ?? '', atmos, nowSec, clipY);
          } else if (prop.kind === 'lake_boat') {
            const px = p1.screenX + prop.side * Math.max(1.85, prop.offset) * roadScale;
            this.drawLakeBoat(px, p1.screenY, scaledRoad, prop.label === 'tour', seg.index, nowSec, atmos, fogFactor, clipY);
          } else if (prop.kind === 'xiangshan_center') {
            const px = p1.screenX + prop.side * Math.max(1.5, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, roadScale * 0.85, roadScale * 0.08, clipY, atmos, fogFactor);
            this.drawXiangshanCenter(px, p1.screenY, roadScale, prop.label ?? '向山遊客中心', prop.subLabel ?? '', atmos, clipY);
          } else if (prop.kind === 'xuanguang_temple') {
            const px = p1.screenX + prop.side * Math.max(1.48, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, roadScale * 0.72, roadScale * 0.075, clipY, atmos, fogFactor);
            this.drawXuanguangTemple(px, p1.screenY, roadScale, prop.label ?? '玄光寺', prop.subLabel ?? '', atmos, clipY);
          } else if (prop.kind === 'itathao_pier') {
            const px = p1.screenX + prop.side * Math.max(1.44, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, roadScale * 0.65, roadScale * 0.07, clipY, atmos, fogFactor);
            this.drawItathaoPier(px, p1.screenY, roadScale, prop.label ?? '伊達邵碼頭', prop.subLabel ?? '', atmos, nowSec, clipY);
          } else if (prop.kind === 'nine_frogs') {
            const px = p1.screenX + prop.side * Math.max(1.72, prop.offset) * roadScale;
            this.drawNineFrogs(px, p1.screenY, roadScale, prop.label ?? '九蛙疊像', prop.subLabel ?? '', nowSec, atmos, clipY);
          } else if (prop.kind === 'wenwu_temple') {
            const px = p1.screenX + prop.side * Math.max(1.54, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, roadScale * 0.92, roadScale * 0.085, clipY, atmos, fogFactor);
            this.drawWenwuTemple(px, p1.screenY, roadScale, prop.label ?? '文武廟', prop.subLabel ?? '', atmos, nowSec, clipY);
          } else if (prop.kind === 'lakeside_lantern') {
            const px = p1.screenX + prop.side * Math.max(1.3, prop.offset) * roadScale;
            this.drawLakesideLantern(px, p1.screenY, scaledRoad, atmos, fogFactor, nowSec, clipY);
          } else if (prop.kind === 'convenience_store') {
            const storeSide: -1 | 1 = prop.side === 1 ? 1 : -1;
            const px = p1.screenX + storeSide * Math.max(1.22, prop.offset) * roadScale;
            this.drawConvenienceStoreSign(px, p1.screenY, roadScale, storeSide, prop.label ?? '24H 超商', atmos, fogFactor, pScale, clipY);
          } else if (prop.kind === 'utility_pole') {
            const poleSide: -1 | 1 = prop.side === -1 ? -1 : 1;
            const px = p1.screenX + poleSide * Math.max(1.28, prop.offset) * roadScale;
            const poleH = scaledRoad * 1.76;
            const wireY = p1.screenY - poleH * 0.9;
            const prev = prevPoleAnchor[poleSide];
            if (prev && Math.abs(prev.segIdx - seg.index) <= 68 && poleH > 16 && wireY < clipY) {
              const apronSet = poleSide === -1 ? storeApronLeft : storeApronRight;
              let crossesStore = false;
              const loIdx = Math.min(prev.segIdx, seg.index);
              const hiIdx = Math.max(prev.segIdx, seg.index);
              for (let k = loIdx; k <= hiIdx; k++) {
                if (apronSet.has(k)) {
                  crossesStore = true;
                  break;
                }
              }
              if (!crossesStore) {
                this.drawPowerLines(prev.x, prev.y, px, wireY, Math.min(prev.scale, roadScale), atmos, fogFactor, clipY);
              }
            }
            prevPoleAnchor[poleSide] = { x: px, y: wireY, scale: roadScale, segIdx: seg.index };
            this.drawPropContactShadow(px, p1.screenY, scaledRoad * 0.22, scaledRoad * 0.038, clipY, atmos, fogFactor);
            this.drawUtilityPole(px, p1.screenY, scaledRoad, poleSide, atmos, fogFactor, clipY);
          } else if (prop.kind === 'convex_mirror') {
            const mirrorSide: -1 | 1 = prop.side === 1 ? 1 : -1;
            const px = p1.screenX + mirrorSide * Math.max(1.24, prop.offset) * roadScale;
            this.drawConvexMirror(px, p1.screenY, scaledRoad, mirrorSide, atmos, fogFactor, clipY);
          } else if (prop.kind === 'tetrapod') {
            const px = p1.screenX + prop.side * Math.max(1.24, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, scaledRoad * 0.34, scaledRoad * 0.052, clipY, atmos, fogFactor, 0.85);
            this.drawTetrapodCluster(px, p1.screenY, scaledRoad, atmos, fogFactor, clipY);
          } else if (prop.kind === 'milepost') {
            const px = p1.screenX + prop.side * Math.max(1.22, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, scaledRoad * 0.16, scaledRoad * 0.03, clipY, atmos, fogFactor);
            this.drawTaiwanMilepost(
              px,
              p1.screenY,
              scaledRoad,
              prop.highwayType ?? route.highwayType,
              prop.highwayCode ?? route.highwayCode,
              prop.label ?? '',
              prop.subLabel,
              atmos,
              fogFactor,
              clipY,
            );
          } else if (prop.kind === 'curve_sign') {
            const px = p1.screenX + prop.side * Math.max(1.22, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, scaledRoad * 0.14, scaledRoad * 0.028, clipY, atmos, fogFactor);
            this.drawCurveWarningSign(px, p1.screenY, scaledRoad, prop.label === 'R', atmos, fogFactor, clipY);
          } else if (prop.kind === 'green_tunnel') {
            this.drawGreenTunnelArch(p1.screenX, p1.screenY, roadScale, seg.index, atmos, fogFactor, pScale, clipY);
          } else if (prop.kind === 'wind_turbine') {
            const px = p1.screenX + prop.side * Math.max(1.8, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, scaledRoad * 0.24, scaledRoad * 0.04, clipY, atmos, fogFactor, 0.75);
            this.drawWindTurbine(px, p1.screenY, scaledRoad, nowSec + seg.index * 0.3, atmos, fogFactor, clipY);
          } else if (prop.kind === 'betel_palm') {
            const px = p1.screenX + prop.side * Math.max(1.36, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, scaledRoad * 0.22, scaledRoad * 0.036, clipY, atmos, fogFactor);
            this.drawBetelPalm(px, p1.screenY, scaledRoad, atmos, fogFactor, clipY);
          } else if (prop.kind === 'banana_tree') {
            const px = p1.screenX + prop.side * Math.max(1.36, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, scaledRoad * 0.28, scaledRoad * 0.044, clipY, atmos, fogFactor);
            this.drawBananaTree(px, p1.screenY, scaledRoad, atmos, fogFactor, clipY);
          } else if (prop.kind === 'elevation_sign') {
            const px = p1.screenX + prop.side * Math.max(1.24, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, scaledRoad * 0.24, scaledRoad * 0.036, clipY, atmos, fogFactor);
            this.drawElevationSign(px, p1.screenY, scaledRoad, prop.label ?? '標高 2000m', prop.subLabel ?? '', atmos, fogFactor, clipY);
          } else if (prop.kind === 'taiwan_hemlock') {
            const px = p1.screenX + prop.side * Math.max(1.4, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, scaledRoad * 0.44, scaledRoad * 0.055, clipY, atmos, fogFactor);
            this.drawTaiwanHemlock(px, p1.screenY, scaledRoad, seg.index, atmos, fogFactor, clipY);
          } else if (prop.kind === 'yushan_bamboo') {
            const px = p1.screenX + prop.side * Math.max(1.26, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, scaledRoad * 0.34, scaledRoad * 0.042, clipY, atmos, fogFactor, 0.72);
            this.drawYushanBamboo(px, p1.screenY, scaledRoad, seg.index, nowSec, atmos, fogFactor, clipY);
          } else if (prop.kind === 'alpine_rhododendron') {
            const px = p1.screenX + prop.side * Math.max(1.26, prop.offset) * roadScale;
            this.drawPropContactShadow(px, p1.screenY, scaledRoad * 0.32, scaledRoad * 0.042, clipY, atmos, fogFactor, 0.78);
            this.drawAlpineRhododendron(px, p1.screenY, scaledRoad, seg.index, atmos, fogFactor, clipY);
          } else {
            const px = p1.screenX + prop.side * Math.max(1.4, prop.offset) * roadScale;
            const usePalm = prop.kind === 'palm' && route.sceneryStyle !== 'route_139';
            if (usePalm) {
              const src = this.getFoliageSource('prop_palm', atmos.mode);
              if (src) {
                const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
                const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
                const spriteH = scaledRoad * 1.5;
                const spriteW = spriteH * (sw / Math.max(1, sh));
                this.drawPropContactShadow(px, p1.screenY, spriteW * 0.28, Math.max(2, spriteH * 0.032), clipY, atmos, fogFactor);
                this.drawClippedSprite(src, px - spriteW / 2, p1.screenY - spriteH + spriteH * 0.02, spriteW, spriteH, clipY, (seg.index + (prop.side > 0 ? 1 : 0)) % 2 === 0);
              }
            } else {
              this.drawAnimeTree(
                px,
                p1.screenY,
                scaledRoad,
                prop.side === -1 ? -1 : 1,
                seg.index,
                atmos,
                fogFactor,
                clipY,
                route.sceneryStyle,
              );
            }
          }
        }
        ctx.restore();
      }

      // 1a. Lush roadside wild grass tufts, ferns, and Taiwanese wildflowers along road verges
      //     (cleared on the store/supply side so bushes never poke through the concrete apron)
      if (!state.isParade && !seg.isBridge && !useWulingStageBackdrop && roadScale >= 12) {
        const suppressLeftFoliage = leftWater || storeClearLeft.has(seg.index);
        const suppressRightFoliage = rightWater || storeClearRight.has(seg.index);
        ctx.save();
        if (propDepthAlpha < 0.99) ctx.globalAlpha = propDepthAlpha;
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
          atmos,
        );
        ctx.restore();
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
          this.drawNpc(npc, p1.screenX, p1.screenY, roadScale, clipY, seg.grade, state.weather);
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
      this.drawOverhangCanopy(state.playerZ, atmos);
    }

    // Floating sunlit light motes & sweeping anime airflow ribbons (飄落光斑／氣流絲帶)
    if (!isNightView && weather.rainIntensity < 0.35 && !state.isParade) {
      this.drawFloatingMotesAndRibbons(nowSec, !state.isPlaying, state.speed / 160);
    }

    // End world-space camera roll transform before player & screen-space overlays
    ctx.restore();

    // Draw Player Cyclist (decoupled visual model: smooth banking, >105% FTP standing rock, draft stance, Supertuck)
    this.drawPlayer(state, riderScreenX);

    // Subtle icy frost corners & cold-limit pulse when riding in high-altitude low temperatures (<= 10°C)
    if (!state.isParade && (state.coldIntensity ?? 0) > 0.05) {
      this.drawAlpineFrostVignette(state.coldIntensity ?? 0, Boolean(state.coldWarningActive), nowSec);
    }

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

    // Interactive photo landmark check-in shutter flash & Traditional Chinese toast
    if (state.isPlaying && !state.isParade && state.photoCheckInFx && state.photoCheckInFx.timer > 0) {
      this.drawPhotoCheckInOverlay(state.photoCheckInFx);
    }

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
    railType: 'steel' | 'red_white' | 'yellow_black' | 'lake' | 'boardwalk' | 'seawall' | 'bridge',
    alt: boolean,
    segIdx: number,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    customOffset?: number,
  ): void {
    const ctx = this.ctx;
    const offset = customOffset ?? (railType === 'bridge' ? 1.06 : 1.12);
    const x1 = p1.screenX + side * p1.screenW * offset;
    const x2 = p2.screenX + side * p2.screenW * offset;
    const h1 =
      p1.screenW *
      (railType === 'seawall'
        ? 0.15
        : railType === 'bridge'
          ? 0.22
          : railType === 'boardwalk'
            ? 0.19
            : railType === 'red_white' || railType === 'yellow_black'
              ? 0.175
              : 0.14);
    const h2 =
      p2.screenW *
      (railType === 'seawall'
        ? 0.15
        : railType === 'bridge'
          ? 0.22
          : railType === 'boardwalk'
            ? 0.19
            : railType === 'red_white' || railType === 'yellow_black'
              ? 0.175
              : 0.14);
    if (h1 < 1.5) return;

    // Grounded rail base shadow strip on shoulder or boardwalk deck
    if (fogFactor < 0.72) {
      const shAlpha = (atmos.isNight ? 0.34 : 0.2) * (1 - fogFactor);
      const sw1 = Math.max(1.5, p1.screenW * 0.04);
      const sw2 = Math.max(1, p2.screenW * 0.04);
      this.drawPolygon(
        x1 - sw1, p1.screenY,
        x1 + sw1, p1.screenY,
        x2 + sw2, p2.screenY,
        x2 - sw2, p2.screenY,
        `rgba(15, 23, 42, ${shAlpha.toFixed(3)})`,
      );
    }

    // Supporting vertical posts every 2 segments
    if (segIdx % 2 === 0 && h1 > 3) {
      const pw = Math.max(2, p1.screenW * (railType === 'boardwalk' ? 0.036 : 0.032));
      const postHex =
        railType === 'boardwalk'
          ? '#6b3a1a'
          : railType === 'lake'
            ? '#78350f'
            : railType === 'red_white'
              ? '#cbd5e1'
              : railType === 'yellow_black'
                ? '#334155'
                : railType === 'bridge'
                  ? '#1e293b'
                  : '#475569';
      ctx.fillStyle = this.blendHexWithAtmosphere(postHex, atmos, fogFactor * 0.85);
      ctx.fillRect(x1 - pw / 2, p1.screenY - h1 * 0.96, pw, h1 * 0.96);
      if ((railType === 'red_white' || railType === 'yellow_black' || railType === 'boardwalk') && h1 > 8 && fogFactor < 0.6) {
        ctx.strokeStyle = this.blendHexWithAtmosphere(railType === 'boardwalk' ? '#3b1e0a' : '#334155', atmos, fogFactor * 0.85);
        ctx.lineWidth = 1;
        ctx.strokeRect(x1 - pw / 2, p1.screenY - h1 * 0.96, pw, h1 * 0.96);
      }
    }

    // Lower rail band (warm mid-timber rail on boardwalk, corrugated shadow band on guardrails)
    const lowerHex =
      railType === 'boardwalk'
        ? '#8c4f24'
        : railType === 'red_white'
          ? '#475569'
          : railType === 'yellow_black'
            ? '#1e293b'
            : '#334155';
    this.drawPolygon(
      x1, p1.screenY - h1 * 0.42,
      x1, p1.screenY - h1 * 0.62,
      x2, p2.screenY - h2 * 0.62,
      x2, p2.screenY - h2 * 0.42,
      this.blendHexWithAtmosphere(lowerHex, atmos, fogFactor * 0.85),
    );

    // Glossy sunlit top rail band (warm cedar handrail on boardwalk, striped guardrails on mountain roads)
    let railHex = '#f8fafc';
    if (railType === 'boardwalk') {
      railHex = alt ? '#b86f38' : '#a8602c';
    } else if (railType === 'red_white') {
      const redStripe = Math.floor(segIdx / 2) % 2 === 0;
      railHex = redStripe ? '#dc2626' : '#f8fafc';
    } else if (railType === 'yellow_black') {
      const yellowStripe = Math.floor(segIdx / 2) % 2 === 0;
      railHex = yellowStripe ? '#facc15' : '#1e293b';
    } else if (railType === 'lake') railHex = alt ? '#d6a46c' : '#c08b54';
    else if (railType === 'seawall') railHex = alt ? '#e2e8f0' : '#cbd5e1';
    else if (railType === 'bridge') railHex = alt ? '#ef4444' : '#ffffff';
    else railHex = alt ? '#f8fafc' : '#cbd5e1';

    this.drawPolygon(
      x1, p1.screenY - h1 * 0.72,
      x1, p1.screenY - h1,
      x2, p2.screenY - h2,
      x2, p2.screenY - h2 * 0.72,
      this.blendHexWithAtmosphere(railHex, atmos, fogFactor * 0.82),
    );

    // Subtle crisp top highlight edge on striped guardrails & sunlit wooden boardwalk handrail
    if ((railType === 'red_white' || railType === 'yellow_black' || railType === 'boardwalk') && h1 > 5 && fogFactor < 0.65) {
      this.drawPolygon(
        x1, p1.screenY - h1 * 0.94,
        x1, p1.screenY - h1,
        x2, p2.screenY - h2,
        x2, p2.screenY - h2 * 0.94,
        railType === 'boardwalk'
          ? `rgba(255, 232, 194, ${(0.45 * (1 - fogFactor)).toFixed(3)})`
          : `rgba(255, 255, 255, ${(0.42 * (1 - fogFactor)).toFixed(3)})`,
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

  private getFoliageSource(key: string, mode: LightingMode): HTMLImageElement | HTMLCanvasElement | null {
    const img = this.images[key];
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    if (mode === 'noon') return img;
    const cacheKey = `${key}_${mode}`;
    let cached = this.tintedSpriteCache.get(cacheKey);
    if (!cached) {
      cached = document.createElement('canvas');
      cached.width = img.naturalWidth;
      cached.height = img.naturalHeight;
      const cctx = cached.getContext('2d');
      if (cctx) {
        cctx.drawImage(img, 0, 0);
        cctx.globalCompositeOperation = 'source-atop';
        if (mode === 'night') {
          cctx.fillStyle = 'rgba(10, 24, 56, 0.58)';
        } else if (mode === 'sunset') {
          cctx.fillStyle = 'rgba(238, 108, 28, 0.28)';
        } else if (mode === 'dawn') {
          cctx.fillStyle = 'rgba(168, 212, 250, 0.24)';
        } else {
          // rain
          cctx.fillStyle = 'rgba(48, 76, 112, 0.32)';
        }
        cctx.fillRect(0, 0, cached.width, cached.height);
        cctx.globalCompositeOperation = 'source-over';
      }
      this.tintedSpriteCache.set(cacheKey, cached);
    }
    return cached;
  }

  private getConvenienceStoreSource(
    atmos: SceneryAtmosphere,
    fogFactor: number,
  ): { src: HTMLImageElement | HTMLCanvasElement; isV2: boolean } | null {
    const v2 = this.images['prop_convenience_store_v2'];
    const useV2 = Boolean(v2 && v2.complete && v2.naturalWidth > 0);
    const key = useV2 ? 'prop_convenience_store_v2' : 'prop_convenience_store';
    const img = this.images[key];
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    const src = this.getSceneryPropSource(key, atmos, fogFactor);
    return src ? { src, isV2: useV2 } : null;
  }

  private getSceneryPropSource(
    key: string,
    atmos: SceneryAtmosphere,
    fogFactor: number,
  ): HTMLImageElement | HTMLCanvasElement | null {
    const img = this.images[key];
    if (!img || !img.complete || img.naturalWidth === 0) return null;
    const fogBucket = fogFactor < 0.16 ? 0 : fogFactor < 0.44 ? 1 : 2;
    if (atmos.mode === 'noon' && fogBucket === 0) return img;
    const cacheKey = `${key}_${atmos.mode}_f${fogBucket}`;
    let cached = this.tintedSpriteCache.get(cacheKey);
    if (!cached) {
      cached = document.createElement('canvas');
      cached.width = img.naturalWidth;
      cached.height = img.naturalHeight;
      const cctx = cached.getContext('2d');
      if (cctx) {
        const w = cached.width;
        const h = cached.height;
        cctx.drawImage(img, 0, 0);

        // 1. Time-of-day directional lighting & shadow tint clipped cleanly to building silhouette
        cctx.globalCompositeOperation = 'source-atop';
        if (atmos.mode === 'night') {
          const nightGrad = cctx.createLinearGradient(0, 0, 0, h);
          nightGrad.addColorStop(0, 'rgba(10, 20, 54, 0.68)');
          nightGrad.addColorStop(0.56, 'rgba(14, 28, 66, 0.60)');
          nightGrad.addColorStop(1, 'rgba(12, 22, 52, 0.54)');
          cctx.fillStyle = nightGrad;
          cctx.fillRect(0, 0, w, h);

          // Re-illuminate warm windows, lanterns & signage at night so buildings feel alive
          const glowRects: Array<[number, number, number, number, string]> =
            key === 'prop_convenience_store_v2'
              ? [
                  [0.14, 0.42, 0.62, 0.36, 'rgba(255, 240, 182, 0.28)'],
                  [0.10, 0.18, 0.78, 0.18, 'rgba(255, 248, 220, 0.20)'],
                ]
              : key === 'prop_convenience_store'
                ? [
                    [0.08, 0.62, 0.44, 0.33, 'rgba(255, 236, 170, 0.24)'],
                    [0.04, 0.53, 0.51, 0.14, 'rgba(255, 248, 220, 0.18)'],
                  ]
                : key === 'prop_mountain_cafe'
                  ? [[0.14, 0.34, 0.72, 0.44, 'rgba(255, 224, 148, 0.26)']]
                  : key === 'prop_taiwan_temple'
                    ? [[0.22, 0.34, 0.56, 0.34, 'rgba(255, 192, 110, 0.26)']]
                    : key === 'prop_roadside_shops'
                      ? [[0.08, 0.48, 0.76, 0.34, 'rgba(255, 226, 158, 0.22)']]
                      : key === 'landmark_coastal_lighthouse'
                        ? [[0.24, 0.04, 0.26, 0.26, 'rgba(255, 245, 190, 0.45)']]
                        : key === 'landmark_baguashan_deck' || key === 'landmark_sunmoon_viewpoint'
                          ? [[0.14, 0.26, 0.68, 0.44, 'rgba(255, 214, 138, 0.28)']]
                          : key === 'landmark_fengguizui_pavilion' || key === 'landmark_mushroom_pavilion' || key === 'landmark_wuling_deck'
                            ? [[0.22, 0.32, 0.56, 0.38, 'rgba(255, 228, 168, 0.24)']]
                            : [];

          if (glowRects.length > 0) {
            cctx.globalCompositeOperation = 'source-over';
            for (const [rx, ry, rw, rh, tint] of glowRects) {
              cctx.save();
              cctx.beginPath();
              cctx.rect(w * rx, h * ry, w * rw, h * rh);
              cctx.clip();
              cctx.globalAlpha = 0.82;
              cctx.drawImage(img, 0, 0);
              cctx.globalAlpha = 1;
              cctx.globalCompositeOperation = 'source-atop';
              cctx.fillStyle = tint;
              cctx.fillRect(w * rx, h * ry, w * rw, h * rh);
              cctx.restore();
            }
          }
        } else if (atmos.mode === 'sunset') {
          const sunGrad = cctx.createLinearGradient(0, 0, w * 0.85, h);
          sunGrad.addColorStop(0, 'rgba(251, 146, 60, 0.30)');
          sunGrad.addColorStop(0.55, 'rgba(234, 88, 12, 0.24)');
          sunGrad.addColorStop(1, 'rgba(124, 45, 18, 0.18)');
          cctx.fillStyle = sunGrad;
          cctx.fillRect(0, 0, w, h);
        } else if (atmos.mode === 'dawn') {
          const dawnGrad = cctx.createLinearGradient(0, 0, 0, h);
          dawnGrad.addColorStop(0, 'rgba(254, 215, 170, 0.18)');
          dawnGrad.addColorStop(0.45, 'rgba(165, 212, 250, 0.24)');
          dawnGrad.addColorStop(1, 'rgba(147, 197, 253, 0.22)');
          cctx.fillStyle = dawnGrad;
          cctx.fillRect(0, 0, w, h);
        } else if (atmos.mode === 'rain') {
          cctx.fillStyle = 'rgba(52, 80, 118, 0.30)';
          cctx.fillRect(0, 0, w, h);
        }

        // 2. Subtle atmospheric perspective haze on distant buckets
        if (fogBucket > 0) {
          cctx.globalCompositeOperation = 'source-atop';
          const [fr, fg, fb] = atmos.fogRgb;
          const hazeAlpha = fogBucket === 1 ? 0.18 : 0.38;
          cctx.fillStyle = `rgba(${fr}, ${fg}, ${fb}, ${hazeAlpha.toFixed(2)})`;
          cctx.fillRect(0, 0, w, h);
        }

        cctx.globalCompositeOperation = 'source-over';
      }
      this.tintedSpriteCache.set(cacheKey, cached);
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

  /** Vibrant Emerald & Gold "水社段衝刺王" Timed Sprint Challenge Start/Finish Archway */
  private drawSprintKingGate(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    isFinish: boolean,
    nowSec: number,
    clipY: number,
  ): void {
    if (groundY <= 0 || roadScale < 14) return;
    const ctx = this.ctx;
    const archH = roadScale * 1.24;
    const topY = groundY - archH;
    if (topY >= clipY) return;

    const pillarW = Math.max(5.5, roadScale * 0.16);
    const leftX = cx - roadScale * 1.16;
    const rightX = cx + roadScale * 1.16 - pillarW;
    const bottomY = Math.min(groundY, clipY);

    ctx.save();
    const pillarBase = isFinish ? '#f59e0b' : '#10b981';
    const pillarHi = isFinish ? '#fef08a' : '#6ee7b7';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = Math.max(1.8, roadScale * 0.018);

    // Side pillars with checkered sprint stripes
    for (const px of [leftX, rightX]) {
      ctx.fillStyle = pillarBase;
      ctx.fillRect(px, topY, pillarW, bottomY - topY);
      ctx.fillStyle = pillarHi;
      ctx.fillRect(px + pillarW * 0.18, topY, pillarW * 0.28, bottomY - topY);
      ctx.strokeRect(px, topY, pillarW, bottomY - topY);
    }

    // Overhead sprint gantry banner
    const bannerH = roadScale * 0.34;
    const bx = leftX - pillarW * 0.25;
    const bw = rightX - leftX + pillarW * 1.5;
    if (topY + bannerH < clipY) {
      const bGrad = ctx.createLinearGradient(bx, topY, bx + bw, topY + bannerH);
      if (isFinish) {
        bGrad.addColorStop(0, '#f59e0b');
        bGrad.addColorStop(0.5, '#ffe44d');
        bGrad.addColorStop(1, '#ea580c');
      } else {
        bGrad.addColorStop(0, '#047857');
        bGrad.addColorStop(0.5, '#10b981');
        bGrad.addColorStop(1, '#0284c7');
      }
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.roundRect(bx, topY, bw, bannerH, Math.max(4, bannerH * 0.22));
      ctx.fill();
      ctx.stroke();

      // Pulsing golden border trim
      const pulse = 0.68 + 0.32 * Math.sin(nowSec * 6);
      ctx.strokeStyle = `rgba(255, 228, 77, ${pulse.toFixed(2)})`;
      ctx.lineWidth = Math.max(1.4, roadScale * 0.014);
      ctx.beginPath();
      ctx.roundRect(bx + 2, topY + 2, bw - 4, bannerH - 4, Math.max(3, bannerH * 0.18));
      ctx.stroke();

      if (bannerH > 13 && label) {
        ctx.fillStyle = isFinish ? '#0f172a' : '#ffffff';
        ctx.font = `900 ${Math.round(bannerH * 0.46)}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (!isFinish) {
          ctx.lineWidth = Math.max(2, bannerH * 0.08);
          ctx.strokeStyle = '#0f172a';
          ctx.strokeText(label, cx, topY + bannerH * 0.52);
        }
        ctx.fillText(label, cx, topY + bannerH * 0.52);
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

  // 水社碼頭 (Shuishe Pier) — Scenic wooden lakeside pier pavilion with warm lanterns & signage
  private drawShuishePier(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    subLabel: string,
    atmos: SceneryAtmosphere,
    nowSec: number,
    clipY: number,
  ): void {
    const h = roadScale * 0.88;
    if (h < 14 || groundY - h >= clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const w = h * 1.32;
    const bx = cx - w * 0.5;
    const by = groundY - h;

    // Wooden pier deck base under pavilion
    ctx.fillStyle = '#8b542a';
    ctx.strokeStyle = '#3b1e0a';
    ctx.lineWidth = Math.max(1.2, h * 0.018);
    ctx.fillRect(bx - w * 0.08, groundY - h * 0.1, w * 1.16, h * 0.1);
    ctx.strokeRect(bx - w * 0.08, groundY - h * 0.1, w * 1.16, h * 0.1);

    // Warm cedar vertical timber pillars
    const pillarW = Math.max(4, w * 0.085);
    ctx.fillStyle = '#7c3f18';
    for (const px of [bx + w * 0.1, bx + w * 0.9 - pillarW]) {
      ctx.fillRect(px, by + h * 0.28, pillarW, h * 0.62);
      ctx.strokeRect(px, by + h * 0.28, pillarW, h * 0.62);
    }

    // Slanted dark-teak lakeside pier pavilion roof
    ctx.fillStyle = '#4a2810';
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.1, by + h * 0.32);
    ctx.lineTo(cx, by + h * 0.08);
    ctx.lineTo(bx + w * 1.1, by + h * 0.32);
    ctx.lineTo(bx + w * 1.02, by + h * 0.38);
    ctx.lineTo(bx - w * 0.02, by + h * 0.38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Warm glowing lakeside lanterns hanging under eaves
    const lanternGlow = atmos.isSunset || atmos.isDawn || atmos.isNight ? 0.92 : 0.45;
    const pulse = 0.88 + 0.12 * Math.sin(nowSec * 3.4);
    for (const side of [-1, 1]) {
      const lx = cx + side * w * 0.34;
      const ly = by + h * 0.45;
      const lr = Math.max(3, h * 0.055);
      const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, lr * 3.2);
      glow.addColorStop(0, `rgba(254, 240, 138, ${(lanternGlow * pulse).toFixed(2)})`);
      glow.addColorStop(0.5, `rgba(251, 146, 60, ${(lanternGlow * 0.45 * pulse).toFixed(2)})`);
      glow.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, lr * 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(lx, ly, lr * 0.82, lr * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Crisp wooden「水社碼頭」plaque
    if (h > 22) {
      const signW = w * 0.72;
      const signH = h * 0.22;
      const sy = by + h * 0.24;
      ctx.fillStyle = '#0f2942';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = Math.max(1.4, h * 0.018);
      ctx.beginPath();
      ctx.roundRect(cx - signW * 0.5, sy, signW, signH, 4);
      ctx.fill();
      ctx.stroke();

      const fontSize = Math.max(8, Math.min(16, Math.round(signH * 0.58)));
      ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, sy + signH * 0.52);

      if (subLabel && h > 54) {
        ctx.font = `800 ${Math.max(8, fontSize - 3)}px "Noto Sans TC", sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.strokeText(subLabel, cx, by + h * 0.02);
        ctx.fillText(subLabel, cx, by + h * 0.02);
      }
    }
    ctx.restore();
  }

  // Gently bobbing Sun Moon Lake tour boat / wooden canoe floating on the turquoise water
  private drawLakeBoat(
    cx: number,
    waterY: number,
    roadScale: number,
    isTourBoat: boolean,
    segIdx: number,
    nowSec: number,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const h = roadScale * (isTourBoat ? 0.48 : 0.32);
    if (h < 7 || waterY - h >= clipY) return;
    const ctx = this.ctx;
    const bobY = Math.sin(nowSec * 2.2 + segIdx * 0.7) * Math.max(1, h * 0.055);
    const tilt = Math.sin(nowSec * 1.7 + segIdx * 1.1) * 0.032;
    const w = h * (isTourBoat ? 2.15 : 2.35);
    const baseY = waterY + bobY;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    // Soft water reflection & gentle concentric ripple rings under boat hull
    ctx.fillStyle = `rgba(12, 74, 110, ${(0.28 * (1 - fogFactor * 0.8)).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(cx, waterY + h * 0.06, w * 0.52, Math.max(1.5, h * 0.1), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = atmos.isSunset
      ? `rgba(254, 240, 138, ${(0.45 * (1 - fogFactor * 0.8)).toFixed(3)})`
      : `rgba(224, 252, 255, ${(0.52 * (1 - fogFactor * 0.8)).toFixed(3)})`;
    ctx.lineWidth = Math.max(1, h * 0.035);
    ctx.beginPath();
    ctx.ellipse(cx, waterY + h * 0.03, w * 0.56, Math.max(1.8, h * 0.11), 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.translate(cx, baseY);
    ctx.rotate(tilt);

    if (isTourBoat) {
      // Sun Moon Lake sightseeing yacht / tour boat (white hull + teal stripe + cabin canopy)
      ctx.fillStyle = this.blendHexWithAtmosphere('#f8fafc', atmos, fogFactor * 0.75);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1.1, h * 0.035);
      ctx.beginPath();
      ctx.moveTo(-w * 0.48, -h * 0.24);
      ctx.lineTo(w * 0.5, -h * 0.28);
      ctx.lineTo(w * 0.38, 0);
      ctx.lineTo(-w * 0.4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Teal waterline accent band
      ctx.fillStyle = this.blendHexWithAtmosphere('#0d9488', atmos, fogFactor * 0.75);
      ctx.fillRect(-w * 0.4, -h * 0.14, w * 0.78, h * 0.08);

      // Panoramic glass passenger cabin & sun canopy roof
      ctx.fillStyle = this.blendHexWithAtmosphere('#38bdf8', atmos, fogFactor * 0.7);
      ctx.fillRect(-w * 0.3, -h * 0.62, w * 0.58, h * 0.36);
      ctx.strokeRect(-w * 0.3, -h * 0.62, w * 0.58, h * 0.36);
      ctx.fillStyle = this.blendHexWithAtmosphere('#e2e8f0', atmos, fogFactor * 0.75);
      ctx.fillRect(-w * 0.36, -h * 0.72, w * 0.7, h * 0.12);
      ctx.strokeRect(-w * 0.36, -h * 0.72, w * 0.7, h * 0.12);
    } else {
      // Traditional wooden lakeside canoe / rowboat
      ctx.fillStyle = this.blendHexWithAtmosphere('#9a4e1c', atmos, fogFactor * 0.75);
      ctx.strokeStyle = '#3b1e0a';
      ctx.lineWidth = Math.max(1, h * 0.04);
      ctx.beginPath();
      ctx.moveTo(-w * 0.5, -h * 0.38);
      ctx.quadraticCurveTo(0, -h * 0.22, w * 0.5, -h * 0.38);
      ctx.quadraticCurveTo(w * 0.34, 0, 0, 0);
      ctx.quadraticCurveTo(-w * 0.34, 0, -w * 0.5, -h * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Sunlit wooden gunwale highlight
      ctx.strokeStyle = this.blendHexWithAtmosphere('#f59e0b', atmos, fogFactor * 0.75);
      ctx.lineWidth = Math.max(1, h * 0.045);
      ctx.beginPath();
      ctx.moveTo(-w * 0.44, -h * 0.34);
      ctx.quadraticCurveTo(0, -h * 0.2, w * 0.44, -h * 0.34);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 向山遊客中心 (Xiangshan Visitor Center) — Sweeping curved fair-faced concrete architectural landmark
  private drawXiangshanCenter(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    subLabel: string,
    atmos: SceneryAtmosphere,
    clipY: number,
  ): void {
    const h = roadScale * 0.92;
    if (h < 12 || groundY - h >= clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const w = h * 2.05;
    const bx = cx - w * 0.5;
    const by = groundY - h;

    // Infinity reflection pool strip along foreground base
    ctx.fillStyle = atmos.isSunset ? '#0e7490' : '#06b6d4';
    ctx.fillRect(bx, groundY - h * 0.14, w, h * 0.14);

    // Iconic sweeping winged fair-faced concrete (清水模) arch roof & pillars
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.3, h * 0.02);
    ctx.beginPath();
    ctx.moveTo(bx, groundY - h * 0.14);
    ctx.lineTo(bx + w * 0.08, by + h * 0.22);
    ctx.quadraticCurveTo(cx, by + h * 0.02, bx + w * 0.92, by + h * 0.22);
    ctx.lineTo(bx + w, groundY - h * 0.14);
    ctx.lineTo(bx + w * 0.76, groundY - h * 0.14);
    ctx.quadraticCurveTo(cx, by + h * 0.36, bx + w * 0.24, groundY - h * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Panoramic glass gallery inside curved concrete wings
    ctx.fillStyle = atmos.isSunset ? '#fde68a' : '#bae6fd';
    ctx.fillRect(bx + w * 0.16, groundY - h * 0.56, w * 0.68, h * 0.36);
    ctx.strokeRect(bx + w * 0.16, groundY - h * 0.56, w * 0.68, h * 0.36);

    if (h > 22) {
      const signW = w * 0.68;
      const signH = h * 0.24;
      const sy = by + h * 0.04;
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(cx - signW * 0.5, sy, signW, signH, 4);
      ctx.fill();
      ctx.stroke();

      const fontSize = Math.max(8, Math.min(14, Math.round(signH * 0.58)));
      ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, sy + signH * 0.52);
      if (subLabel && h > 50) {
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

  // 玄光寺 (Xuanguang Temple) — Hillside temple pavilion overlooking Lalu Island
  private drawXuanguangTemple(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    subLabel: string,
    _atmos: SceneryAtmosphere,
    clipY: number,
  ): void {
    const h = roadScale * 1.1;
    if (h < 14 || groundY - h >= clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const w = h * 1.42;
    const bx = cx - w * 0.5;
    const by = groundY - h;

    // Stone terrace foundation
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.2, h * 0.018);
    ctx.fillRect(bx, groundY - h * 0.16, w, h * 0.16);
    ctx.strokeRect(bx, groundY - h * 0.16, w, h * 0.16);

    // Cream sanctuary wall & vermilion columns
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(bx + w * 0.12, by + h * 0.36, w * 0.76, h * 0.48);
    ctx.strokeRect(bx + w * 0.12, by + h * 0.36, w * 0.76, h * 0.48);
    ctx.fillStyle = '#b91c1c';
    for (const frac of [0.16, 0.38, 0.62, 0.84]) {
      ctx.fillRect(bx + w * frac - w * 0.03, by + h * 0.36, w * 0.06, h * 0.48);
    }

    // Traditional terracotta-orange upturned temple roof
    ctx.fillStyle = '#c2410c';
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.1, by + h * 0.38);
    ctx.quadraticCurveTo(cx, by + h * 0.04, bx + w * 1.1, by + h * 0.38);
    ctx.lineTo(bx + w * 0.96, by + h * 0.44);
    ctx.lineTo(bx + w * 0.04, by + h * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (h > 22) {
      const signW = w * 0.6;
      const signH = h * 0.22;
      const sy = by + h * 0.42;
      ctx.fillStyle = '#450a0a';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.5;
      ctx.fillRect(cx - signW * 0.5, sy, signW, signH);
      ctx.strokeRect(cx - signW * 0.5, sy, signW, signH);

      const fontSize = Math.max(8, Math.min(15, Math.round(signH * 0.6)));
      ctx.font = `900 ${fontSize}px "DFKai-SB", "BiauKai", "Noto Serif TC", "Noto Sans TC", serif`;
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, sy + signH * 0.54);

      if (subLabel && h > 52) {
        ctx.font = `800 ${Math.max(8, fontSize - 3)}px "Noto Sans TC", sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.strokeText(subLabel, cx, by + h * 0.1);
        ctx.fillText(subLabel, cx, by + h * 0.1);
      }
    }
    ctx.restore();
  }

  // 伊達邵碼頭 (Ita Thao Pier) — Lakeside tribal market pavilion & warm lanterns
  private drawItathaoPier(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    subLabel: string,
    atmos: SceneryAtmosphere,
    nowSec: number,
    clipY: number,
  ): void {
    const h = roadScale * 1.08;
    if (h < 14 || groundY - h >= clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const w = h * 1.46;
    const bx = cx - w * 0.5;
    const by = groundY - h;

    // Warm timber cabin & Thao red-white-black cultural geometric fascia
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = Math.max(1.2, h * 0.018);
    ctx.fillRect(bx + w * 0.08, by + h * 0.34, w * 0.84, h * 0.66);
    ctx.strokeRect(bx + w * 0.08, by + h * 0.34, w * 0.84, h * 0.66);

    // Geometric accent band
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(bx + w * 0.08, by + h * 0.4, w * 0.84, h * 0.08);
    ctx.fillStyle = '#f8fafc';
    for (let k = 0; k < 5; k++) {
      const dx = bx + w * (0.16 + k * 0.16);
      ctx.fillRect(dx, by + h * 0.42, w * 0.06, h * 0.04);
    }

    // Wide gabled timber roof
    ctx.fillStyle = '#3b1e0a';
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.08, by + h * 0.36);
    ctx.lineTo(cx, by + h * 0.08);
    ctx.lineTo(bx + w * 1.08, by + h * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Warm glowing lantern orbs under eaves
    const pulse = 0.85 + 0.15 * Math.sin(nowSec * 3.8);
    for (const side of [-1, 1]) {
      const lx = cx + side * w * 0.36;
      const ly = by + h * 0.56;
      const lr = Math.max(3, h * 0.055);
      ctx.fillStyle = `rgba(254, 240, 138, ${(atmos.isSunset || atmos.isDawn ? 0.95 : 0.72) * pulse})`;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    }

    if (h > 22) {
      const signW = w * 0.72;
      const signH = h * 0.22;
      const sy = by + h * 0.56;
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(cx - signW * 0.5, sy, signW, signH, 4);
      ctx.fill();
      ctx.stroke();

      const fontSize = Math.max(8, Math.min(14, Math.round(signH * 0.58)));
      ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, sy + signH * 0.52);
      if (subLabel && h > 52) {
        ctx.font = `800 ${Math.max(8, fontSize - 3)}px "Noto Sans TC", sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.strokeText(subLabel, cx, by + h * 0.02);
        ctx.fillText(subLabel, cx, by + h * 0.02);
      }
    }
    ctx.restore();
  }

  // 九蛙疊像 (Nine Frogs Stack) — Iconic stacked bronze frogs emerging from the shallow emerald lake water
  private drawNineFrogs(
    cx: number,
    waterY: number,
    roadScale: number,
    label: string,
    subLabel: string,
    nowSec: number,
    atmos: SceneryAtmosphere,
    clipY: number,
  ): void {
    const h = roadScale * 0.88;
    if (h < 12 || waterY - h >= clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    // Gentle expanding water ripples around the submerged stone pedestal
    const ripplePulse = 1 + 0.08 * Math.sin(nowSec * 2.5);
    ctx.strokeStyle = atmos.isSunset ? 'rgba(254, 240, 138, 0.55)' : 'rgba(224, 252, 255, 0.65)';
    ctx.lineWidth = Math.max(1.2, h * 0.024);
    ctx.beginPath();
    ctx.ellipse(cx, waterY, h * 0.46 * ripplePulse, Math.max(2, h * 0.1), 0, 0, Math.PI * 2);
    ctx.stroke();

    // Submerged circular stone base
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = Math.max(1, h * 0.018);
    ctx.beginPath();
    ctx.ellipse(cx, waterY - h * 0.04, h * 0.34, h * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Stacked patinated bronze frogs (6 visible above waterline, tapering gracefully upward)
    const frogCount = 6;
    for (let f = 0; f < frogCount; f++) {
      const t = f / (frogCount - 1);
      const fy = waterY - h * (0.12 + t * 0.64);
      const rx = h * (0.22 - t * 0.11);
      const ry = h * (0.095 - t * 0.03);
      ctx.fillStyle = f % 2 === 0 ? '#6b705c' : '#585d4b';
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = Math.max(1, h * 0.016);
      ctx.beginPath();
      ctx.ellipse(cx, fy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Subtle bronze specular highlight
      ctx.fillStyle = 'rgba(253, 230, 138, 0.32)';
      ctx.beginPath();
      ctx.ellipse(cx - rx * 0.25, fy - ry * 0.28, rx * 0.38, ry * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (h > 28) {
      const fontSize = Math.max(9, Math.min(14, Math.round(h * 0.18)));
      ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText(`🐸 ${label}`, cx, waterY - h * 0.92);
      ctx.fillText(`🐸 ${label}`, cx, waterY - h * 0.92);
      if (subLabel && h > 56) {
        ctx.font = `800 ${Math.max(8, fontSize - 3)}px "Noto Sans TC", sans-serif`;
        ctx.fillStyle = '#e0f2fe';
        ctx.strokeText(subLabel, cx, waterY - h * 1.1);
        ctx.fillText(subLabel, cx, waterY - h * 1.1);
      }
    }
    ctx.restore();
  }

  // 文武廟 (Wenwu Temple) — Grand double-tiered golden-yellow tiled palace temple overlooking Sun Moon Lake
  private drawWenwuTemple(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    subLabel: string,
    atmos: SceneryAtmosphere,
    nowSec: number,
    clipY: number,
  ): void {
    const h = roadScale * 1.38;
    if (h < 14 || groundY - h >= clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const w = h * 1.54;
    const bx = cx - w * 0.5;
    const by = groundY - h;

    // White marble stepped terrace & balustrade
    ctx.fillStyle = '#f1f5f9';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.3, h * 0.018);
    ctx.fillRect(bx, groundY - h * 0.18, w, h * 0.18);
    ctx.strokeRect(bx, groundY - h * 0.18, w, h * 0.18);

    // Majestic vermilion palace hall & columns
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(bx + w * 0.1, by + h * 0.36, w * 0.8, h * 0.46);
    ctx.strokeRect(bx + w * 0.1, by + h * 0.36, w * 0.8, h * 0.46);
    ctx.fillStyle = '#dc2626';
    for (const frac of [0.16, 0.34, 0.66, 0.84]) {
      ctx.fillRect(bx + w * frac - w * 0.03, by + h * 0.36, w * 0.06, h * 0.46);
    }

    // Lower golden-yellow imperial ceramic tiled upturned roof (金瓦飛簷)
    const goldGrad = ctx.createLinearGradient(cx, by, cx, by + h * 0.44);
    goldGrad.addColorStop(0, '#fef08a');
    goldGrad.addColorStop(0.45, '#eab308');
    goldGrad.addColorStop(1, '#b45309');
    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(bx - w * 0.12, by + h * 0.38);
    ctx.quadraticCurveTo(cx, by + h * 0.14, bx + w * 1.12, by + h * 0.38);
    ctx.lineTo(bx + w * 0.98, by + h * 0.46);
    ctx.lineTo(bx + w * 0.02, by + h * 0.46);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Upper imperial golden tier roof
    ctx.beginPath();
    ctx.moveTo(bx + w * 0.06, by + h * 0.22);
    ctx.quadraticCurveTo(cx, by - h * 0.02, bx + w * 0.94, by + h * 0.22);
    ctx.lineTo(bx + w * 0.84, by + h * 0.28);
    ctx.lineTo(bx + w * 0.16, by + h * 0.28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hanging glowing red palace lanterns
    const pulse = 0.86 + 0.14 * Math.sin(nowSec * 3.1);
    for (const side of [-1, 1]) {
      const lx = cx + side * w * 0.34;
      const ly = by + h * 0.56;
      const lr = Math.max(3, h * 0.048);
      if (atmos.isSunset || atmos.isDawn || atmos.isNight) {
        ctx.fillStyle = `rgba(254, 240, 138, ${(0.55 * pulse).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(lx, ly, lr * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(lx, ly, lr, lr * 1.15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Grand gold-framed「文武廟」calligraphy plaque
    if (h > 24) {
      const signW = w * 0.52;
      const signH = h * 0.2;
      const sy = by + h * 0.44;
      ctx.fillStyle = '#450a0a';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.8;
      ctx.fillRect(cx - signW * 0.5, sy, signW, signH);
      ctx.strokeRect(cx - signW * 0.5, sy, signW, signH);

      const fontSize = Math.max(9, Math.min(18, Math.round(signH * 0.62)));
      ctx.font = `900 ${fontSize}px "DFKai-SB", "BiauKai", "Noto Serif TC", "Noto Sans TC", serif`;
      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, sy + signH * 0.54);

      if (subLabel && h > 58) {
        ctx.font = `800 ${Math.max(8, fontSize - 4)}px "Noto Sans TC", sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.strokeText(subLabel, cx, by + h * 0.04);
        ctx.fillText(subLabel, cx, by + h * 0.04);
      }
    }
    ctx.restore();
  }

  // Warm wooden lakeside lantern post seated cleanly on the pier / boardwalk outer rail
  private drawLakesideLantern(
    cx: number,
    groundY: number,
    roadScale: number,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    nowSec: number,
    clipY: number,
  ): void {
    const h = roadScale * 0.52;
    if (h < 9 || groundY - h >= clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const postW = Math.max(2, h * 0.08);
    ctx.fillStyle = this.blendHexWithAtmosphere('#5c3317', atmos, fogFactor * 0.85);
    ctx.fillRect(cx - postW * 0.5, groundY - h * 0.82, postW, h * 0.82);

    // Traditional peaked wooden lantern cap
    const capW = Math.max(5, h * 0.28);
    const lanternY = groundY - h * 0.88;
    ctx.fillStyle = this.blendHexWithAtmosphere('#3b1e0a', atmos, fogFactor * 0.85);
    ctx.beginPath();
    ctx.moveTo(cx - capW * 0.6, lanternY - h * 0.02);
    ctx.lineTo(cx, lanternY - h * 0.14);
    ctx.lineTo(cx + capW * 0.6, lanternY - h * 0.02);
    ctx.closePath();
    ctx.fill();

    // Warm glowing amber lantern housing (glows vividly in morning mist, golden sunset & night!)
    const glowStrength = atmos.isSunset ? 0.92 : atmos.isDawn ? 0.68 : atmos.isNight ? 0.96 : 0.34;
    const pulse = 0.9 + 0.1 * Math.sin(nowSec * 3.5 + cx * 0.05);
    const lr = Math.max(2.5, h * 0.09);
    if (glowStrength > 0.4 && fogFactor < 0.75) {
      const halo = ctx.createRadialGradient(cx, lanternY + lr * 0.5, 1, cx, lanternY + lr * 0.5, lr * 3.8);
      halo.addColorStop(0, `rgba(254, 240, 138, ${(glowStrength * pulse * (1 - fogFactor * 0.7)).toFixed(2)})`);
      halo.addColorStop(0.5, `rgba(251, 146, 60, ${(glowStrength * 0.38 * (1 - fogFactor * 0.7)).toFixed(2)})`);
      halo.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, lanternY + lr * 0.5, lr * 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = glowStrength > 0.5 ? '#fef08a' : '#fde68a';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1;
    ctx.fillRect(cx - lr * 0.8, lanternY - h * 0.02, lr * 1.6, lr * 1.65);
    ctx.strokeRect(cx - lr * 0.8, lanternY - h * 0.02, lr * 1.6, lr * 1.65);
    ctx.restore();
  }

  // Authentic Taiwan Highway Milepost Sign (藍底省道盾牌 or 白底黑框縣道牌 + 綠底里程牌) in painterly anime style
  private drawTaiwanMilepost(
    cx: number,
    groundY: number,
    roadScale: number,
    highwayType: HighwayType,
    highwayCode: string,
    kmLabel: string,
    elevLabel: string | undefined,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const h = roadScale * 0.58;
    const w = roadScale * 0.3;
    const topY = groundY - h;
    if (topY >= clipY || h < 10) return;

    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const f = fogFactor * 0.82;
    const inkStroke = this.blendHexWithAtmosphere('#2b3642', atmos, f);
    const softShadowAlpha = Math.max(0.06, 0.24 * (1 - fogFactor * 0.78));

    // Cylindrical weathered galvanized steel post (warm sunlit left -> cool shadow right)
    const postW = Math.max(2.2, w * 0.17);
    const postTop = topY + h * 0.34;
    const postH = Math.min(groundY - postTop, clipY - postTop);
    if (postH > 0) {
      const postGrad = ctx.createLinearGradient(cx - postW / 2, postTop, cx + postW / 2, postTop);
      postGrad.addColorStop(0, this.blendHexWithAtmosphere('#e6e2d6', atmos, f));
      postGrad.addColorStop(0.32, this.blendHexWithAtmosphere('#b8c1c9', atmos, f));
      postGrad.addColorStop(0.75, this.blendHexWithAtmosphere('#7a8999', atmos, f));
      postGrad.addColorStop(1, this.blendHexWithAtmosphere('#596775', atmos, f));
      ctx.fillStyle = postGrad;
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = Math.max(0.9, w * 0.028);
      ctx.fillRect(cx - postW / 2, postTop, postW, postH);
      ctx.strokeRect(cx - postW / 2, postTop, postW, postH);

      // Subtle grounded base collar where post meets roadside earth/grass
      if (groundY < clipY && w > 18) {
        const collarW = postW * 1.65;
        const collarH = Math.max(2, postW * 0.48);
        ctx.fillStyle = this.blendHexWithAtmosphere('#6f7976', atmos, f);
        ctx.beginPath();
        ctx.ellipse(cx, groundY - collarH * 0.25, collarW * 0.5, collarH * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const shieldH = h * 0.38;
    const shieldW = w * 0.96;
    const shadowOff = Math.max(1.2, w * 0.045);

    const drawBolts = (bx: number, by: number, bw: number, bh: number, darkBg: boolean) => {
      if (bw < 28) return;
      const br = Math.max(1.1, bw * 0.026);
      ctx.fillStyle = this.blendHexWithAtmosphere(darkBg ? '#cbd5e1' : '#7b8794', atmos, f);
      ctx.beginPath();
      ctx.arc(bx + bw * 0.5, by + bh * 0.14, br, 0, Math.PI * 2);
      ctx.arc(bx + bw * 0.5, by + bh * 0.86, br, 0, Math.PI * 2);
      ctx.fill();
    };

    if (highwayType === 'provincial') {
      // Classic Taiwan Provincial Highway (省道) inverted blue shield with painterly enamel shading
      const traceShield = (ox: number, oy: number) => {
        ctx.beginPath();
        ctx.moveTo(cx - shieldW * 0.48 + ox, topY + oy);
        ctx.lineTo(cx + shieldW * 0.48 + ox, topY + oy);
        ctx.lineTo(cx + shieldW * 0.44 + ox, topY + shieldH * 0.62 + oy);
        ctx.lineTo(cx + ox, topY + shieldH + oy);
        ctx.lineTo(cx - shieldW * 0.44 + ox, topY + shieldH * 0.62 + oy);
        ctx.closePath();
      };

      // Soft cel-shaded drop shadow
      ctx.fillStyle = `rgba(18, 30, 40, ${softShadowAlpha.toFixed(3)})`;
      traceShield(shadowOff, shadowOff * 1.1);
      ctx.fill();

      const blueGrad = ctx.createLinearGradient(cx - shieldW * 0.45, topY, cx + shieldW * 0.45, topY + shieldH);
      blueGrad.addColorStop(0, this.blendHexWithAtmosphere('#2f6db8', atmos, f));
      blueGrad.addColorStop(0.5, this.blendHexWithAtmosphere('#1f5196', atmos, f));
      blueGrad.addColorStop(1, this.blendHexWithAtmosphere('#163b72', atmos, f));
      ctx.fillStyle = blueGrad;
      ctx.strokeStyle = this.blendHexWithAtmosphere('#e8ebe3', atmos, f);
      ctx.lineWidth = Math.max(1.2, w * 0.055);
      traceShield(0, 0);
      ctx.fill();
      ctx.stroke();

      // Subtle outer dark ink rim so plate reads cleanly against bright sky/foliage
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = Math.max(0.8, w * 0.022);
      traceShield(0, 0);
      ctx.stroke();

      if (w > 20) {
        ctx.fillStyle = this.blendHexWithAtmosphere('#f4f2e8', atmos, f * 0.9);
        const fontSize = Math.max(8, Math.round(shieldH * (highwayCode.length >= 3 ? 0.36 : 0.46)));
        ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(highwayCode, cx, topY + shieldH * 0.44);
      }
    } else {
      // Classic Taiwan County/Township Road (縣道) weathered off-white enamel plate with soft dark ink border
      const bx = cx - shieldW * 0.48;
      const by = topY;
      const bw = shieldW * 0.96;
      const bh = shieldH * 0.92;
      const rad = Math.max(2, w * 0.1);

      // Soft cel-shaded drop shadow
      ctx.fillStyle = `rgba(18, 30, 40, ${softShadowAlpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.roundRect(bx + shadowOff, by + shadowOff * 1.1, bw, bh, rad);
      ctx.fill();

      // Warm sunlit cream-ivory to cool shaded pewter-white enamel gradient (never harsh #ffffff)
      const plateGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      plateGrad.addColorStop(0, this.blendHexWithAtmosphere('#f0ece0', atmos, f));
      plateGrad.addColorStop(0.52, this.blendHexWithAtmosphere('#e2e1d7', atmos, f));
      plateGrad.addColorStop(1, this.blendHexWithAtmosphere('#c5ced6', atmos, f));
      ctx.fillStyle = plateGrad;
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = Math.max(1.2, w * 0.055);
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, rad);
      ctx.fill();
      ctx.stroke();

      // Subtle sunlit top-left bevel highlight & subtle bottom-right weathered edge
      if (bw > 22) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(bx + 1, by + 1, bw - 2, bh - 2, Math.max(1, rad - 1));
        ctx.clip();
        ctx.strokeStyle = `rgba(255, 252, 240, ${(0.55 * (1 - fogFactor * 0.7)).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, w * 0.03);
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.08, by + bh * 0.85);
        ctx.lineTo(bx + bw * 0.08, by + bh * 0.1);
        ctx.lineTo(bx + bw * 0.9, by + bh * 0.1);
        ctx.stroke();

        // Subtle warm weathering patina wash along lower edge
        const wearGrad = ctx.createLinearGradient(bx, by + bh * 0.65, bx, by + bh);
        wearGrad.addColorStop(0, 'rgba(138, 122, 96, 0)');
        wearGrad.addColorStop(1, `rgba(122, 108, 86, ${(0.14 * (1 - fogFactor * 0.7)).toFixed(3)})`);
        ctx.fillStyle = wearGrad;
        ctx.fillRect(bx, by + bh * 0.65, bw, bh * 0.35);
        ctx.restore();
      }
      drawBolts(bx, by, bw, bh, false);

      if (w > 20) {
        ctx.fillStyle = this.blendHexWithAtmosphere('#24303c', atmos, f);
        const fontSize = Math.max(8, Math.round(shieldH * 0.45));
        ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(highwayCode, cx, topY + bh * 0.52);
      }
    }

    // Kilometer / Route marker plate directly below shield
    const kmTop = topY + shieldH + Math.max(1, h * 0.03);
    const kmH = h * (highwayType === 'county' ? 0.3 : 0.24);
    if (kmTop + kmH < clipY) {
      if (highwayType === 'county') {
        // Authentic Taiwanese county road stacked weathered off-white enamel sign (e.g. 139 / 5.2K)
        const bx = cx - shieldW * 0.48;
        const bw = shieldW * 0.96;
        const rad = Math.max(2, w * 0.08);

        // Soft cel-shaded drop shadow
        ctx.fillStyle = `rgba(18, 30, 40, ${softShadowAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.roundRect(bx + shadowOff, kmTop + shadowOff * 1.1, bw, kmH, rad);
        ctx.fill();

        const kmGrad = ctx.createLinearGradient(bx, kmTop, bx + bw, kmTop + kmH);
        kmGrad.addColorStop(0, this.blendHexWithAtmosphere('#ede9dd', atmos, f));
        kmGrad.addColorStop(0.55, this.blendHexWithAtmosphere('#deddd3', atmos, f));
        kmGrad.addColorStop(1, this.blendHexWithAtmosphere('#c0cad2', atmos, f));
        ctx.fillStyle = kmGrad;
        ctx.strokeStyle = inkStroke;
        ctx.lineWidth = Math.max(1.1, w * 0.05);
        ctx.beginPath();
        ctx.roundRect(bx, kmTop, bw, kmH, rad);
        ctx.fill();
        ctx.stroke();

        // Subtle top-left bevel & bottom weathering
        if (bw > 22) {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(bx + 1, kmTop + 1, bw - 2, kmH - 2, Math.max(1, rad - 1));
          ctx.clip();
          ctx.strokeStyle = `rgba(255, 252, 240, ${(0.48 * (1 - fogFactor * 0.7)).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, w * 0.026);
          ctx.beginPath();
          ctx.moveTo(bx + bw * 0.08, kmTop + kmH * 0.85);
          ctx.lineTo(bx + bw * 0.08, kmTop + kmH * 0.12);
          ctx.lineTo(bx + bw * 0.9, kmTop + kmH * 0.12);
          ctx.stroke();
          const wearGrad = ctx.createLinearGradient(bx, kmTop + kmH * 0.6, bx, kmTop + kmH);
          wearGrad.addColorStop(0, 'rgba(138, 122, 96, 0)');
          wearGrad.addColorStop(1, `rgba(116, 102, 80, ${(0.16 * (1 - fogFactor * 0.7)).toFixed(3)})`);
          ctx.fillStyle = wearGrad;
          ctx.fillRect(bx, kmTop + kmH * 0.6, bw, kmH * 0.4);
          ctx.restore();
        }
        drawBolts(bx, kmTop, bw, kmH, false);

        if (w > 20) {
          ctx.fillStyle = this.blendHexWithAtmosphere('#24303c', atmos, f);
          ctx.font = `900 ${Math.max(8, Math.round(kmH * 0.55))}px "ArcadeDisplay", "Noto Sans TC", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(kmLabel.replace(/\.0K$/, ''), cx, kmTop + kmH * 0.54);
        }
      } else {
        const bx = cx - shieldW * 0.46;
        const bw = shieldW * 0.92;
        const rad = Math.max(1.5, w * 0.06);

        ctx.fillStyle = `rgba(18, 30, 40, ${softShadowAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.roundRect(bx + shadowOff, kmTop + shadowOff * 1.1, bw, kmH, rad);
        ctx.fill();

        const greenGrad = ctx.createLinearGradient(bx, kmTop, bx + bw, kmTop + kmH);
        greenGrad.addColorStop(0, this.blendHexWithAtmosphere('#227d4a', atmos, f));
        greenGrad.addColorStop(1, this.blendHexWithAtmosphere('#155734', atmos, f));
        ctx.fillStyle = greenGrad;
        ctx.strokeStyle = this.blendHexWithAtmosphere('#e8ebe3', atmos, f);
        ctx.lineWidth = Math.max(1, w * 0.045);
        ctx.beginPath();
        ctx.roundRect(bx, kmTop, bw, kmH, rad);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = inkStroke;
        ctx.lineWidth = Math.max(0.7, w * 0.02);
        ctx.stroke();

        if (w > 22) {
          ctx.fillStyle = this.blendHexWithAtmosphere('#f4f2e8', atmos, f * 0.9);
          ctx.font = `900 ${Math.max(8, Math.round(kmH * 0.6))}px "ArcadeDisplay", sans-serif`;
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
        const bx = cx - shieldW * 0.44;
        const bw = shieldW * 0.88;
        const elGrad = ctx.createLinearGradient(bx, elTop, bx + bw, elTop + elH);
        elGrad.addColorStop(0, this.blendHexWithAtmosphere('#283644', atmos, f));
        elGrad.addColorStop(1, this.blendHexWithAtmosphere('#1a2530', atmos, f));
        ctx.fillStyle = elGrad;
        ctx.beginPath();
        ctx.roundRect(bx, elTop, bw, elH, Math.max(1.5, w * 0.05));
        ctx.fill();
        ctx.fillStyle = this.blendHexWithAtmosphere('#f6df74', atmos, f * 0.88);
        ctx.font = `800 ${Math.max(7, Math.round(elH * 0.68))}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(elevLabel, cx, elTop + elH * 0.54);
      }
    }

    ctx.restore();
  }

  // Taiwan yellow diamond curve warning sign (彎道警告標誌) in painterly anime style
  private drawCurveWarningSign(
    cx: number,
    groundY: number,
    roadScale: number,
    turnRight: boolean,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const h = roadScale * 0.46;
    const topY = groundY - h;
    if (topY >= clipY || h < 10) return;

    const ctx = this.ctx;
    const r = h * 0.25;
    const cy = topY + r;
    const f = fogFactor * 0.82;
    const inkStroke = this.blendHexWithAtmosphere('#2b3642', atmos, f);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    // Cylindrical shaded galvanized steel post
    const postW = Math.max(2, r * 0.26);
    const postH = Math.min(h - r, clipY - cy);
    if (postH > 0) {
      const pGrad = ctx.createLinearGradient(cx - postW / 2, cy, cx + postW / 2, cy);
      pGrad.addColorStop(0, this.blendHexWithAtmosphere('#e2ded2', atmos, f));
      pGrad.addColorStop(0.45, this.blendHexWithAtmosphere('#aeb8c2', atmos, f));
      pGrad.addColorStop(1, this.blendHexWithAtmosphere('#667584', atmos, f));
      ctx.fillStyle = pGrad;
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = Math.max(0.8, r * 0.05);
      ctx.fillRect(cx - postW / 2, cy, postW, postH);
      ctx.strokeRect(cx - postW / 2, cy, postW, postH);
    }

    // Painterly weathered amber-yellow diamond plate
    if (cy + r < clipY) {
      const shadowOff = Math.max(1, r * 0.08);
      const traceDiamond = (ox: number, oy: number, rad: number) => {
        ctx.beginPath();
        ctx.moveTo(cx + ox, cy - rad + oy);
        ctx.lineTo(cx + rad + ox, cy + oy);
        ctx.lineTo(cx + ox, cy + rad + oy);
        ctx.lineTo(cx - rad + ox, cy + oy);
        ctx.closePath();
      };

      // Soft cel-shaded drop shadow
      ctx.fillStyle = `rgba(18, 30, 40, ${(0.24 * (1 - fogFactor * 0.78)).toFixed(3)})`;
      traceDiamond(shadowOff, shadowOff * 1.1, r);
      ctx.fill();

      const dGrad = ctx.createLinearGradient(cx - r * 0.8, cy - r * 0.8, cx + r * 0.8, cy + r * 0.8);
      dGrad.addColorStop(0, this.blendHexWithAtmosphere('#f5d252', atmos, f));
      dGrad.addColorStop(0.55, this.blendHexWithAtmosphere('#e2ad2a', atmos, f));
      dGrad.addColorStop(1, this.blendHexWithAtmosphere('#c28a1c', atmos, f));
      ctx.fillStyle = dGrad;
      ctx.strokeStyle = inkStroke;
      ctx.lineWidth = Math.max(1.1, r * 0.12);
      traceDiamond(0, 0, r);
      ctx.fill();
      ctx.stroke();

      // Subtle inner sunlit bevel rim
      if (r > 10) {
        ctx.strokeStyle = `rgba(255, 248, 210, ${(0.5 * (1 - fogFactor * 0.7)).toFixed(3)})`;
        ctx.lineWidth = Math.max(0.8, r * 0.055);
        traceDiamond(0, 0, r * 0.84);
        ctx.stroke();
      }

      // Bent curve arrow
      if (r > 7) {
        ctx.strokeStyle = inkStroke;
        ctx.lineWidth = Math.max(1.4, r * 0.18);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, cy + r * 0.44);
        ctx.lineTo(cx, cy - r * 0.05);
        ctx.lineTo(cx + (turnRight ? r * 0.4 : -r * 0.4), cy - r * 0.34);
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
    atmos: SceneryAtmosphere,
    fogFactor: number,
    propScale: number,
    clipY: number,
  ): void {
    if (groundY <= 0 || roadScale < 14) return;
    const archH = roadScale * 1.92 * propScale;
    const topY = groundY - archH;
    if (topY >= clipY) return;

    const leftX = cx - roadScale * 1.42;
    const rightX = cx + roadScale * 1.42;

    const leftTreeKey = segIdx % 2 === 0 ? 'tree_camphor' : 'tree_banyan';
    const rightTreeKey = segIdx % 2 === 0 ? 'tree_banyan' : 'tree_camphor';
    const leftTree = this.getFoliageSource(leftTreeKey, atmos.mode);
    const rightTree = this.getFoliageSource(rightTreeKey, atmos.mode);
    const canopy = this.getFoliageSource('canopy_overhang', atmos.mode);

    if (leftTree && rightTree) {
      // Soft grounded contact shadows at both tunnel tree bases
      this.drawPropContactShadow(leftX, groundY, roadScale * 0.48, Math.max(2, roadScale * 0.068), clipY, atmos, fogFactor);
      this.drawPropContactShadow(rightX, groundY, roadScale * 0.48, Math.max(2, roadScale * 0.068), clipY, atmos, fogFactor);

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
    ctx.fillStyle = this.blendHexWithAtmosphere(atmos.isNight ? '#332419' : '#65462b', atmos, fogFactor * 0.75);
    ctx.fillRect(leftX - trunkW / 2, topY + archH * 0.34, trunkW, Math.max(0, bottomY - (topY + archH * 0.34)));
    ctx.fillRect(rightX - trunkW / 2, topY + archH * 0.34, trunkW, Math.max(0, bottomY - (topY + archH * 0.34)));
    ctx.restore();
  }

  // Coastal Wind Turbine (風力發電風車) with spinning blades
  private drawWindTurbine(
    cx: number,
    groundY: number,
    roadScale: number,
    phase: number,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const towerH = roadScale * 2.1;
    const topY = groundY - towerH;
    if (topY >= clipY || towerH < 18) return;

    const ctx = this.ctx;
    const baseW = Math.max(3, roadScale * 0.09);
    const topW = Math.max(1.5, roadScale * 0.035);
    const bottomY = Math.min(groundY, clipY);

    ctx.save();
    // White tapered tower tinted by time-of-day & depth fog
    ctx.fillStyle = this.blendHexWithAtmosphere(atmos.isNight ? '#94a3b8' : '#f8fafc', atmos, fogFactor * 0.78);
    ctx.strokeStyle = this.blendHexWithAtmosphere(atmos.isNight ? '#334155' : '#64748b', atmos, fogFactor * 0.78);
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
      ctx.fillStyle = this.blendHexWithAtmosphere(atmos.isNight ? '#cbd5e1' : '#ffffff', atmos, fogFactor * 0.78);
      ctx.strokeStyle = this.blendHexWithAtmosphere('#475569', atmos, fogFactor * 0.78);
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
      // Red/white hub nose (with subtle blinking aviation beacon at night)
      ctx.fillStyle = atmos.isNight ? '#f87171' : '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, topW * 0.9), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Tall slender Taiwan Betel-Nut Palm (檳榔樹) for 中寮山
  private drawBetelPalm(
    cx: number,
    groundY: number,
    roadScale: number,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const h = roadScale * 1.65;
    const topY = groundY - h;
    if (topY >= clipY || h < 14) return;
    const ctx = this.ctx;
    const bottomY = Math.min(groundY, clipY);
    const trunkW = Math.max(2, roadScale * 0.045);

    ctx.save();
    ctx.fillStyle = this.blendHexWithAtmosphere(atmos.isNight ? '#57534e' : '#a89f91', atmos, fogFactor * 0.78);
    ctx.fillRect(cx - trunkW / 2, topY + h * 0.14, trunkW, Math.max(0, bottomY - (topY + h * 0.14)));

    if (topY + h * 0.2 < clipY) {
      const frondLen = roadScale * 0.34;
      ctx.strokeStyle = this.blendHexWithAtmosphere(atmos.isNight ? '#14532d' : '#15803d', atmos, fogFactor * 0.78);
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
  private drawBananaTree(
    cx: number,
    groundY: number,
    roadScale: number,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const h = roadScale * 1.05;
    const topY = groundY - h;
    if (topY >= clipY || h < 12) return;
    const ctx = this.ctx;
    const bottomY = Math.min(groundY, clipY);
    const trunkW = Math.max(3, roadScale * 0.09);

    ctx.save();
    ctx.fillStyle = this.blendHexWithAtmosphere(atmos.isNight ? '#274010' : '#4d7c0f', atmos, fogFactor * 0.78);
    ctx.fillRect(cx - trunkW / 2, topY + h * 0.3, trunkW, Math.max(0, bottomY - (topY + h * 0.3)));

    if (topY + h * 0.4 < clipY) {
      const leafW = roadScale * 0.38;
      const leafH = roadScale * 0.13;
      const cy = topY + h * 0.32;
      const leafDark = this.blendHexWithAtmosphere(atmos.isNight ? '#155e30' : '#22c55e', atmos, fogFactor * 0.78);
      const leafLight = this.blendHexWithAtmosphere(atmos.isNight ? '#1f7a3e' : '#4ade80', atmos, fogFactor * 0.78);
      for (const side of [-1, 1]) {
        ctx.fillStyle = leafDark;
        ctx.beginPath();
        ctx.ellipse(cx + side * leafW * 0.55, cy - leafH * 0.3, leafW * 0.65, leafH, side * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = leafLight;
        ctx.beginPath();
        ctx.ellipse(cx + side * leafW * 0.45, cy - leafH * 1.1, leafW * 0.55, leafH * 0.85, -side * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Tiny golden banana bunch!
      ctx.fillStyle = this.blendHexWithAtmosphere('#facc15', atmos, fogFactor * 0.78);
      ctx.beginPath();
      ctx.arc(cx + trunkW * 0.6, cy + leafH * 0.7, Math.max(2, roadScale * 0.055), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Authentic Taiwanese Mountain Highway Elevation Sign (標高告示牌: 1500m / 2000m 翠峰 / 2756m 鳶峰 / 3070m 昆陽)
  private drawElevationSign(
    cx: number,
    groundY: number,
    roadScale: number,
    label: string,
    subLabel: string,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const h = roadScale * 0.98;
    const boardW = roadScale * 0.88;
    const boardH = h * 0.44;
    const topY = groundY - h;
    if (topY >= clipY || h < 14) return;

    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const f = fogFactor * 0.8;
    const inkStroke = this.blendHexWithAtmosphere('#2b3642', atmos, f);

    // Twin cylindrical galvanized steel posts
    const postW = Math.max(2.2, boardW * 0.055);
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = Math.max(1, h * 0.011);
    for (const s of [-0.34, 0.34]) {
      const px = cx + boardW * s - postW * 0.5;
      const pGrad = ctx.createLinearGradient(px, topY, px + postW, topY);
      pGrad.addColorStop(0, this.blendHexWithAtmosphere('#e2ded2', atmos, f));
      pGrad.addColorStop(0.45, this.blendHexWithAtmosphere('#aeb8c2', atmos, f));
      pGrad.addColorStop(1, this.blendHexWithAtmosphere('#667584', atmos, f));
      ctx.fillStyle = pGrad;
      ctx.fillRect(px, topY + boardH * 0.85, postW, groundY - (topY + boardH * 0.85));
      ctx.strokeRect(px, topY + boardH * 0.85, postW, groundY - (topY + boardH * 0.85));
    }

    // Painterly Taiwanese forest-green mountain highway elevation plaque with weathered ivory border
    const bx = cx - boardW * 0.5;
    const by = topY;
    const radius = Math.max(3, boardH * 0.14);
    const shadowOff = Math.max(1.5, boardW * 0.024);

    // Soft cel-shaded drop shadow
    ctx.fillStyle = `rgba(18, 30, 40, ${(0.24 * (1 - fogFactor * 0.78)).toFixed(3)})`;
    ctx.beginPath();
    ctx.roundRect(bx + shadowOff, by + shadowOff * 1.1, boardW, boardH, radius);
    ctx.fill();

    const boardGrad = ctx.createLinearGradient(bx, by, bx + boardW, by + boardH);
    boardGrad.addColorStop(0, this.blendHexWithAtmosphere('#1e663b', atmos, f));
    boardGrad.addColorStop(1, this.blendHexWithAtmosphere('#124428', atmos, f));
    ctx.fillStyle = boardGrad;
    ctx.strokeStyle = this.blendHexWithAtmosphere('#eceae0', atmos, f * 0.9);
    ctx.lineWidth = Math.max(1.5, boardH * 0.058);
    ctx.beginPath();
    ctx.roundRect(bx, by, boardW, boardH, radius);
    ctx.fill();
    ctx.stroke();

    // Subtle outer dark ink rim
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = Math.max(0.8, boardH * 0.02);
    ctx.stroke();

    // Top sky-blue alpine accent bar
    const barH = boardH * 0.22;
    const barGrad = ctx.createLinearGradient(bx, by, bx + boardW, by + barH);
    barGrad.addColorStop(0, this.blendHexWithAtmosphere('#1c84bd', atmos, f));
    barGrad.addColorStop(1, this.blendHexWithAtmosphere('#0e5b8a', atmos, f));
    ctx.fillStyle = barGrad;
    ctx.beginPath();
    ctx.roundRect(bx + 2, by + 2, boardW - 4, barH, [radius * 0.8, radius * 0.8, 0, 0]);
    ctx.fill();

    if (boardW > 34) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = this.blendHexWithAtmosphere('#e6f2fa', atmos, f * 0.85);
      ctx.font = `900 ${Math.max(7, Math.min(11, Math.round(barH * 0.72)))}px "Noto Sans TC", sans-serif`;
      ctx.fillText('台14甲・合歡山公路', cx, by + 2 + barH * 0.54);

      // Bold warm butter-yellow elevation text
      const mainFont = Math.max(9, Math.min(20, Math.round(boardH * 0.32)));
      ctx.font = `900 ${mainFont}px "Noto Sans TC", sans-serif`;
      ctx.fillStyle = this.blendHexWithAtmosphere('#f6e27a', atmos, f * 0.85);
      ctx.fillText(label, cx, by + barH + (boardH - barH) * (subLabel ? 0.38 : 0.52));

      if (subLabel && boardW > 52) {
        const subFont = Math.max(7, Math.min(13, Math.round(boardH * 0.21)));
        ctx.font = `800 ${subFont}px "Noto Sans TC", sans-serif`;
        ctx.fillStyle = this.blendHexWithAtmosphere('#f0eee4', atmos, f * 0.85);
        ctx.fillText(subLabel, cx, by + barH + (boardH - barH) * 0.76);
      }
    }
    ctx.restore();
  }

  // 台灣鐵杉 (Taiwan Hemlock — iconic gnarled flat-topped umbrella alpine conifer at 1800–3000m)
  private drawTaiwanHemlock(
    cx: number,
    groundY: number,
    roadScale: number,
    segIdx: number,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const seed = (Math.imul(segIdx + 41, 2654435761) ^ 0x4f1bbcdc) >>> 0;
    const h = roadScale * (1.58 + ((seed % 100) / 100) * 0.38);
    if (h < 14 || groundY - h > clipY) return;

    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const lean = ((seed % 2 === 0 ? 1 : -1) * h) * 0.08;
    const trunkW = Math.max(2.5, h * 0.075);
    const trunkDark = this.blendHexWithAtmosphere('#452c1e', atmos, fogFactor * 0.8);
    const trunkLit = this.blendHexWithAtmosphere('#6b442b', atmos, fogFactor * 0.8);
    const outlineCol = this.blendHexWithAtmosphere('#14241c', atmos, fogFactor * 0.8);

    // Gnarled wind-bent trunk & forked upper branches
    ctx.strokeStyle = trunkDark;
    ctx.lineWidth = trunkW;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, groundY);
    ctx.quadraticCurveTo(cx + lean * 0.5, groundY - h * 0.45, cx + lean, groundY - h * 0.82);
    ctx.stroke();

    // Sunlit bark edge
    ctx.strokeStyle = trunkLit;
    ctx.lineWidth = Math.max(1, trunkW * 0.36);
    ctx.beginPath();
    ctx.moveTo(cx - trunkW * 0.22, groundY - h * 0.05);
    ctx.quadraticCurveTo(cx + lean * 0.45 - trunkW * 0.2, groundY - h * 0.45, cx + lean - trunkW * 0.18, groundY - h * 0.78);
    ctx.stroke();

    // Iconic flat-topped umbrella needle canopy tiers rendered with organic scalloped foliage clusters
    const pads = [
      { ox: lean * 0.25 - h * 0.22, oy: -h * 0.56, rx: h * 0.24, ry: h * 0.08 },
      { ox: lean * 0.6 + h * 0.2, oy: -h * 0.68, rx: h * 0.26, ry: h * 0.085 },
      { ox: lean - h * 0.14, oy: -h * 0.81, rx: h * 0.28, ry: h * 0.09 },
      { ox: lean + h * 0.06, oy: -h * 0.92, rx: h * 0.31, ry: h * 0.092 },
    ];
    const shadeGreen = this.blendHexWithAtmosphere('#0f3d2c', atmos, fogFactor * 0.76);
    const midGreen = this.blendHexWithAtmosphere('#166534', atmos, fogFactor * 0.76);
    const hiGreen = this.blendHexWithAtmosphere('#34a853', atmos, fogFactor * 0.74);
    const rimGreen = this.blendHexWithAtmosphere('#86efac', atmos, fogFactor * 0.72);

    const drawScallopedPad = (px: number, py: number, rx: number, ry: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      const lobes = 5;
      for (let k = 0; k < lobes; k++) {
        const frac = (k / (lobes - 1)) * 2 - 1; // -1..+1
        const lx = px + frac * rx * 0.72;
        const arch = (1 - frac * frac) * ry * 0.55;
        const lrX = rx * (0.34 + (1 - Math.abs(frac)) * 0.12);
        const lrY = ry * (0.72 + (1 - Math.abs(frac)) * 0.28);
        ctx.moveTo(lx + lrX, py - arch);
        ctx.ellipse(lx, py - arch, lrX, lrY, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    };

    for (const p of pads) {
      const px = cx + p.ox;
      const py = groundY + p.oy;
      // Gnarled horizontal branch strut
      ctx.strokeStyle = trunkDark;
      ctx.lineWidth = Math.max(1.4, trunkW * 0.42);
      ctx.beginPath();
      ctx.moveTo(cx + lean * 0.65, py + p.ry * 1.6);
      ctx.quadraticCurveTo((cx + px) * 0.5, py + p.ry * 0.8, px, py + p.ry * 0.25);
      ctx.stroke();

      // Deep pine shadow underside
      drawScallopedPad(px, py + p.ry * 0.28, p.rx * 1.02, p.ry * 0.92, shadeGreen);
      // Mid-tone evergreen needle mass
      drawScallopedPad(px, py, p.rx * 0.96, p.ry * 0.82, midGreen);
      // Sunlit upper pine crown tufts
      drawScallopedPad(px - p.rx * 0.05, py - p.ry * 0.24, p.rx * 0.74, p.ry * 0.5, hiGreen);
      // Soft top rim specular flecks
      drawScallopedPad(px - p.rx * 0.08, py - p.ry * 0.4, p.rx * 0.44, p.ry * 0.24, rimGreen);
    }
    ctx.restore();
  }

  // 玉山箭竹草原 (Yushan Dwarf Bamboo Grassland — wind-swept golden-olive alpine bamboo clusters above 2400m)
  private drawYushanBamboo(
    cx: number,
    groundY: number,
    roadScale: number,
    segIdx: number,
    nowSec: number,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const h = roadScale * 0.42;
    if (h < 7 || groundY - h > clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const w = h * 1.95;
    const sway = Math.sin(nowSec * 3.1 + segIdx * 0.7) * h * 0.14;
    const baseCol = this.blendHexWithAtmosphere('#4d7c0f', atmos, fogFactor * 0.78);
    const midCol = this.blendHexWithAtmosphere('#84cc16', atmos, fogFactor * 0.76);
    const goldTip = this.blendHexWithAtmosphere('#bef264', atmos, fogFactor * 0.74);
    const strokeCol = this.blendHexWithAtmosphere('#1e3a1e', atmos, fogFactor * 0.78);

    // Layered alpine bamboo mound silhouette
    ctx.fillStyle = baseCol;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = Math.max(1, h * 0.032);
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.52, groundY + 1);
    ctx.quadraticCurveTo(cx - w * 0.32 + sway * 0.6, groundY - h * 0.92, cx + sway, groundY - h * 0.76);
    ctx.quadraticCurveTo(cx + w * 0.32 + sway * 0.8, groundY - h * 1.05, cx + w * 0.52, groundY + 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sweeping sunlit bamboo leaf blades
    ctx.strokeStyle = midCol;
    ctx.lineWidth = Math.max(1.2, h * 0.055);
    ctx.lineCap = 'round';
    for (let b = -3; b <= 3; b++) {
      const bx = cx + b * (w * 0.13);
      const bh = h * (0.68 + ((Math.abs(b) + segIdx) % 3) * 0.14);
      ctx.beginPath();
      ctx.moveTo(bx, groundY);
      ctx.quadraticCurveTo(bx + sway * 0.5, groundY - bh * 0.58, bx + sway * 1.25 + b * 2, groundY - bh);
      ctx.stroke();
    }

    // Crisp sunlit golden-lime crown highlight
    ctx.fillStyle = goldTip;
    ctx.beginPath();
    ctx.ellipse(cx + sway * 0.6, groundY - h * 0.58, w * 0.3, h * 0.16, -0.08, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 高山杜鵑 (Taiwan Alpine Rhododendron — blooming pink-magenta & blush-white shrubs at 2500–3275m)
  private drawAlpineRhododendron(
    cx: number,
    groundY: number,
    roadScale: number,
    segIdx: number,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const h = roadScale * 0.48;
    if (h < 8 || groundY - h > clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const w = h * 1.5;
    const leafDark = this.blendHexWithAtmosphere('#14532d', atmos, fogFactor * 0.76);
    const leafMid = this.blendHexWithAtmosphere('#15803d', atmos, fogFactor * 0.76);
    const outline = this.blendHexWithAtmosphere('#1e293b', atmos, fogFactor * 0.78);

    // Compact gnarled alpine shrub cushion
    ctx.fillStyle = leafDark;
    ctx.strokeStyle = outline;
    ctx.lineWidth = Math.max(1, h * 0.035);
    ctx.beginPath();
    ctx.ellipse(cx, groundY - h * 0.34, w * 0.46, h * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = leafMid;
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.12, groundY - h * 0.44, w * 0.32, h * 0.24, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + w * 0.16, groundY - h * 0.4, w * 0.28, h * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vibrant anime cel-shaded Yushan Rhododendron blossom clusters (pink-magenta & white-blush)
    const isBlushWhite = segIdx % 3 === 0;
    const petalOuter = this.blendHexWithAtmosphere(isBlushWhite ? '#fbcfe8' : '#ec4899', atmos, fogFactor * 0.7);
    const petalInner = this.blendHexWithAtmosphere(isBlushWhite ? '#fff1f2' : '#f9a8d4', atmos, fogFactor * 0.68);
    const blooms = [
      { ox: -0.26, oy: -0.58, r: 0.15 },
      { ox: 0.02, oy: -0.68, r: 0.17 },
      { ox: 0.28, oy: -0.54, r: 0.14 },
      { ox: -0.1, oy: -0.44, r: 0.13 },
      { ox: 0.14, oy: -0.42, r: 0.12 },
    ];
    for (const fl of blooms) {
      const fx = cx + fl.ox * w;
      const fy = groundY + fl.oy * h;
      const fr = Math.max(2, fl.r * h);
      ctx.fillStyle = petalOuter;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = petalInner;
      ctx.beginPath();
      ctx.arc(fx - fr * 0.18, fy - fr * 0.18, fr * 0.56, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Drifting Alpine Mountain Mist & Valley Sea-of-Clouds Ribbons (武嶺雲海飄霧)
  private drawAlpineMist(nowSec: number, strength: number): void {
    const ctx = this.ctx;
    ctx.save();
    const horizonY = this.height * (0.5 + this.currentPitch);

    // Translucent drifting cloud-sea banks skimming the valley edges below the alpine road
    for (let i = 0; i < 8; i++) {
      const speed = 22 + i * 9;
      const w = this.width * (0.3 + (i % 3) * 0.13);
      const h = 32 + (i % 3) * 18;
      const dir = i % 2 === 0 ? 1 : -1;
      const span = this.width + w * 2;
      const rawX = (((i * 290 + nowSec * speed * dir) % span) + span) % span;
      const x = rawX - w;
      const y = horizonY - 18 + (i % 4) * 28;

      // Sky-blue cloud belly
      ctx.fillStyle = `rgba(186, 230, 253, ${((0.14 + (i % 2) * 0.06) * strength).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x, y + 6, w * 0.52, h * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      // Sunlit white drifting cloud crest
      ctx.fillStyle = `rgba(248, 252, 255, ${((0.22 + (i % 2) * 0.09) * strength).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.48, h * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle High-Altitude Frost Vignette & Cold-Limit Edge Pulse (低溫極限結霜視覺)
  private drawAlpineFrostVignette(coldIntensity: number, warningActive: boolean, nowSec: number): void {
    const ctx = this.ctx;
    const pulse = warningActive ? 0.78 + 0.22 * Math.sin(nowSec * 5.2) : 1.0;
    const alpha = Math.min(0.42, coldIntensity * (warningActive ? 0.34 : 0.18) * pulse);
    if (alpha < 0.015) return;

    ctx.save();
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const innerR = Math.min(this.width, this.height) * (warningActive ? 0.36 : 0.44);
    const outerR = Math.hypot(this.width, this.height) * 0.56;
    const frostGrad = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
    frostGrad.addColorStop(0, 'rgba(224, 242, 254, 0)');
    frostGrad.addColorStop(0.68, `rgba(186, 230, 253, ${(alpha * 0.45).toFixed(3)})`);
    frostGrad.addColorStop(1, `rgba(240, 249, 255, ${alpha.toFixed(3)})`);
    ctx.fillStyle = frostGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Delicate anime crystalline frost sparkles near top/bottom corners
    if (coldIntensity > 0.25) {
      const flakeCount = warningActive ? 14 : 8;
      ctx.fillStyle = `rgba(240, 249, 255, ${(0.55 * coldIntensity * pulse).toFixed(3)})`;
      for (let i = 0; i < flakeCount; i++) {
        const corner = i % 4;
        const seed = i * 47.3;
        const ox = ((seed * 19 + nowSec * (12 + (i % 3) * 6)) % (this.width * 0.22));
        const oy = ((seed * 13 + nowSec * (9 + (i % 2) * 5)) % (this.height * 0.22));
        const fx = corner === 0 || corner === 2 ? ox : this.width - ox;
        const fy = corner === 0 || corner === 1 ? oy : this.height - oy;
        const r = 1.6 + (i % 3) * 1.0;
        ctx.beginPath();
        ctx.arc(fx, fy, r, 0, Math.PI * 2);
        ctx.fill();
      }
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
      // Dynamic anime leg-pumping power streaks synced to alternating crank strokes (subtle so legs & crank stay crisp)
      ctx.strokeStyle = effort === 2 ? accentColor : 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = Math.max(1.6, opaqueH * (effort === 2 ? 0.02 : 0.014));
      ctx.globalAlpha = effort === 2 ? 0.56 : 0.4;
      ctx.beginPath();
      ctx.moveTo(lx, ly - Math.cos(phase) * strokeY * 1.1);
      ctx.lineTo(lx, ly);
      ctx.moveTo(rx, ry - Math.cos(phase + Math.PI) * strokeY * 1.1);
      ctx.lineTo(rx, ry);
      ctx.stroke();

      // White speed highlight core inside power stroke
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.0, opaqueH * 0.008);
      ctx.globalAlpha = effort === 2 ? 0.58 : 0.34;
      ctx.beginPath();
      ctx.moveTo(lx, ly - Math.cos(phase) * strokeY * 0.8);
      ctx.lineTo(lx, ly);
      ctx.moveTo(rx, ry - Math.cos(phase + Math.PI) * strokeY * 0.8);
      ctx.lineTo(rx, ry);
      ctx.stroke();

      if (effort === 2) {
        // High-cadence spinning crank wind-arcs around the bottom bracket
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = Math.max(1.5, opaqueH * 0.012);
        ctx.globalAlpha = 0.52;
        ctx.beginPath();
        ctx.arc(cx, crankY, strideX * 1.18, phase, phase + Math.PI * 0.55);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, crankY, strideX * 1.18, phase + Math.PI, phase + Math.PI * 1.55);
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

  private resolveNpcBikeVisualSpec(
    npc: NpcEntity,
    npcChar: CharacterDef | null,
  ): {
    paintColor: PaintColorDef;
    paintFinish: PaintFinishId;
    paintPattern: PaintPatternId;
    wheelRimDepthMm: number;
    rotorStyle: 'steel' | 'cooling' | 'pro_dark';
    wheelTier: 1 | 2 | 3;
    bikeTubeProfile: import('./types').FrameTubeProfile;
    isAeroLegend: boolean;
  } {
    if (npcChar) {
      const vp = npcChar.visualProfile;
      switch (npcChar.id) {
        case 'zhan':
          return {
            paintColor: {
              id: 'racing_red',
              name: '競速紅',
              primaryHex: vp.framePrimary,
              secondaryHex: '#881337',
              highlightHex: '#ffe4e6',
              rimHex: vp.frameAccent,
              tag: '',
            },
            paintFinish: 'glossy',
            paintPattern: 'racing_stripes',
            wheelRimDepthMm: 38,
            rotorStyle: 'cooling',
            wheelTier: 2,
            bikeTubeProfile: 'carbon_semi',
            isAeroLegend: false,
          };
        case 'qiu':
          return {
            paintColor: {
              id: 'sky_celeste',
              name: '破風藍',
              primaryHex: vp.framePrimary,
              secondaryHex: '#1e3a8a',
              highlightHex: '#dbeafe',
              rimHex: vp.frameAccent,
              tag: '',
            },
            paintFinish: 'glossy',
            paintPattern: 'aero_gradient',
            wheelRimDepthMm: 58,
            rotorStyle: 'pro_dark',
            wheelTier: 3,
            bikeTubeProfile: 'aero_pro',
            isAeroLegend: false,
          };
        case 'jiji':
          return {
            paintColor: {
              id: 'sky_celeste',
              name: '青綠戰駒',
              primaryHex: vp.framePrimary,
              secondaryHex: '#115e59',
              highlightHex: '#ccfbf1',
              rimHex: vp.frameAccent,
              tag: '',
            },
            paintFinish: 'matte',
            paintPattern: 'racing_stripes',
            wheelRimDepthMm: 50,
            rotorStyle: 'pro_dark',
            wheelTier: 3,
            bikeTubeProfile: 'aero_pro',
            isAeroLegend: false,
          };
        case 'kun':
          return {
            paintColor: {
              id: 'racing_red',
              name: '爬坡紅',
              primaryHex: vp.framePrimary,
              secondaryHex: '#991b1b',
              highlightHex: '#fee2e2',
              rimHex: vp.frameAccent,
              tag: '',
            },
            paintFinish: 'matte',
            paintPattern: 'mountain_contour',
            wheelRimDepthMm: 28,
            rotorStyle: 'cooling',
            wheelTier: 2,
            bikeTubeProfile: 'climb_sl',
            isAeroLegend: false,
          };
        case 'qi':
          return {
            paintColor: {
              id: 'aurora_white',
              name: '極光白紫',
              primaryHex: vp.framePrimary,
              secondaryHex: '#cbd5e1',
              highlightHex: '#ffffff',
              rimHex: vp.frameAccent,
              tag: '',
            },
            paintFinish: 'glossy',
            paintPattern: 'solid',
            wheelRimDepthMm: 36,
            rotorStyle: 'cooling',
            wheelTier: 2,
            bikeTubeProfile: 'carbon_semi',
            isAeroLegend: false,
          };
        case 'lin':
          return {
            paintColor: {
              id: 'sky_celeste',
              name: '晴嵐藍白',
              primaryHex: '#0284c7',
              secondaryHex: '#1e3a8a',
              highlightHex: '#e0f2fe',
              rimHex: vp.framePrimary,
              tag: '',
            },
            paintFinish: 'glossy',
            paintPattern: 'aero_gradient',
            wheelRimDepthMm: 55,
            rotorStyle: 'pro_dark',
            wheelTier: 3,
            bikeTubeProfile: 'aero_pro',
            isAeroLegend: false,
          };
        case 'su':
          return {
            paintColor: {
              id: 'sunset_volt',
              name: '珊瑚橘',
              primaryHex: vp.framePrimary,
              secondaryHex: '#e11d48',
              highlightHex: '#ffedd5',
              rimHex: vp.frameAccent,
              tag: '',
            },
            paintFinish: 'glossy',
            paintPattern: 'ocean_wave',
            wheelRimDepthMm: 34,
            rotorStyle: 'cooling',
            wheelTier: 2,
            bikeTubeProfile: 'climb_sl',
            isAeroLegend: false,
          };
      }
    }

    if (npc.tier === 'pro') {
      return {
        paintColor: {
          id: 'obsidian_black',
          name: '冠軍黑金',
          primaryHex: '#1f2937',
          secondaryHex: '#0f172a',
          highlightHex: '#94a3b8',
          rimHex: '#facc15',
          tag: '',
        },
        paintFinish: 'glossy',
        paintPattern: 'racing_stripes',
        wheelRimDepthMm: 60,
        rotorStyle: 'pro_dark',
        wheelTier: 3,
        bikeTubeProfile: 'aero_pro',
        isAeroLegend: false,
      };
    }
    if (npc.tier === 'climber') {
      return {
        paintColor: {
          id: 'aurora_white',
          name: '爬坡紫',
          primaryHex: '#7c3aed',
          secondaryHex: '#4c1d95',
          highlightHex: '#ede9fe',
          rimHex: '#c4b5fd',
          tag: '',
        },
        paintFinish: 'matte',
        paintPattern: 'mountain_contour',
        wheelRimDepthMm: 28,
        rotorStyle: 'cooling',
        wheelTier: 2,
        bikeTubeProfile: 'climb_sl',
        isAeroLegend: false,
      };
    }
    if (npc.tier === 'club') {
      return {
        paintColor: {
          id: 'sunset_volt',
          name: '車隊橘',
          primaryHex: '#ea580c',
          secondaryHex: '#9a3412',
          highlightHex: '#ffedd5',
          rimHex: '#38bdf8',
          tag: '',
        },
        paintFinish: 'glossy',
        paintPattern: 'racing_stripes',
        wheelRimDepthMm: 40,
        rotorStyle: 'cooling',
        wheelTier: 2,
        bikeTubeProfile: 'carbon_semi',
        isAeroLegend: false,
      };
    }
    return {
      paintColor: {
        id: 'aurora_white',
        name: '銀綠入門鋁車',
        primaryHex: '#94a3b8',
        secondaryHex: '#475569',
        highlightHex: '#f1f5f9',
        rimHex: '#34d399',
        tag: '',
      },
      paintFinish: 'glossy',
      paintPattern: 'solid',
      wheelRimDepthMm: 24,
      rotorStyle: 'steel',
      wheelTier: 1,
      bikeTubeProfile: 'alloy_round',
      isAeroLegend: false,
    };
  }

  private drawNpc(
    npc: NpcEntity,
    roadCx: number,
    groundY: number,
    roadScale: number,
    clipY: number,
    segGrade: number,
    weather?: WeatherState,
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
      ? this.resolveCharacterRiderSpriteKey(npcChar, npcEffort === 2)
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
    const hasDedicatedNpcSprite = Boolean(npcChar?.riderBaseSpriteKey);
    if (!hasDedicatedNpcSprite && npcChar && npcChar.spriteFilter && npcChar.spriteFilter !== 'none') {
      ctx.filter = npcChar.spriteFilter;
    }
    ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
    ctx.filter = 'none';
    if (npcChar) {
      this.drawCharacterBackDetails(targetOpaqueH, npc.cadencePhase, npcChar);
    }
    if (targetOpaqueH > 18) {
      const tod = weather?.timeOfDay ?? 0.35;
      const isNight = (weather?.nightFactor ?? 0) >= 0.45 || tod >= 0.82;
      const isSunset = !(weather?.isRaining ?? false) && tod >= 0.58 && tod < 0.82;
      const bikeSpec = this.resolveNpcBikeVisualSpec(npc, npcChar);
      this.drawBikePaintAndFinishOverlay(
        targetOpaqueH,
        npc.cadencePhase,
        bikeSpec.paintColor,
        bikeSpec.paintFinish,
        rockRad,
        tod,
        isNight,
        isSunset,
        bikeSpec.wheelRimDepthMm,
        bikeSpec.rotorStyle,
        bikeSpec.wheelTier,
        bikeSpec.bikeTubeProfile,
        bikeSpec.paintPattern,
        undefined,
        bikeSpec.isAeroLegend,
        npcEffort === 2,
      );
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

  private resolveCharacterRiderSpriteKey(character: CharacterDef, isSprint: boolean): string {
    if (isSprint && character.riderSprintSpriteKey) {
      const sprintImg = this.images[character.riderSprintSpriteKey];
      if (sprintImg && sprintImg.complete && sprintImg.naturalWidth > 0) {
        return character.riderSprintSpriteKey;
      }
    }
    if (character.riderBaseSpriteKey) {
      const baseImg = this.images[character.riderBaseSpriteKey];
      if (baseImg && baseImg.complete && baseImg.naturalWidth > 0) {
        return character.riderBaseSpriteKey;
      }
    }
    if (character.useClimberSprite) {
      return 'npc_climber';
    }
    return isSprint ? 'rider_sprint' : 'rider_base';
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
    const useSpriteKey = this.resolveCharacterRiderSpriteKey(character, isStanding || effort === 2);
    const img = this.images[useSpriteKey];
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const baseOpaqueH = this.getPlayerBaseOpaqueH();
    const drawH = baseOpaqueH * (512 / 315);
    const drawW = drawH * (img.naturalWidth / img.naturalHeight);

    const cx = riderScreenX;
    const groundY = isParade ? this.height * 0.82 : this.height * 0.92;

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

    // 1b. Soft sunlit anime tire-road light reflection (subtle warm komorebi sheen)
    if (!isParade) {
      const todGlow = state.weather.timeOfDay ?? 0.35;
      const isSunsetGlow = !state.weather.isRaining && todGlow >= 0.58 && todGlow < 0.82;
      const isNightGlow = state.weather.nightFactor >= 0.45 || todGlow >= 0.82;
      const speedGlow = Math.min(1, speedKmh / 48);
      const flareAlpha = (isSunsetGlow ? 0.42 : isNightGlow ? 0.48 : 0.34) + speedGlow * 0.12;
      const flareW = baseOpaqueH * (0.28 + speedGlow * 0.12);
      const flareH = Math.max(3.5, baseOpaqueH * 0.042);
      const fx = cx + sway * 0.45;
      const fy = groundY + 1;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const groundFlare = ctx.createRadialGradient(fx, fy, 1, fx, fy, flareW);
      if (isNightGlow) {
        groundFlare.addColorStop(0, `rgba(224, 248, 255, ${(flareAlpha * 0.85).toFixed(2)})`);
        groundFlare.addColorStop(0.45, `rgba(56, 189, 248, ${(flareAlpha * 0.35).toFixed(2)})`);
        groundFlare.addColorStop(1, 'rgba(34, 211, 238, 0)');
      } else {
        groundFlare.addColorStop(0, `rgba(255, 253, 232, ${(flareAlpha * 0.85).toFixed(2)})`);
        groundFlare.addColorStop(0.42, `rgba(253, 230, 138, ${(flareAlpha * 0.42).toFixed(2)})`);
        groundFlare.addColorStop(0.76, `rgba(134, 239, 172, ${(flareAlpha * 0.16).toFixed(2)})`);
        groundFlare.addColorStop(1, 'rgba(134, 239, 172, 0)');
      }
      ctx.fillStyle = groundFlare;
      ctx.beginPath();
      ctx.ellipse(fx, fy, flareW, flareH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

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
        speedKmh,
      );
    }

    // Painterly Japanese-anime dappled sunlight (木漏れ日) & cel-shaded airflow ribbons around rider & rear tire
    if ((sprinting || boostActive || ultimateActive) && !isParade) {
      this.drawPainterlyGroundSunlitAura(
        cx + sway * 0.55,
        groundY,
        groundY - bounce - standLiftY,
        baseOpaqueH,
        cadencePhase,
        ultimateActive,
        state.isAeroLegend,
        ultPrimary,
        ultSecondary,
        character.accentColor,
      );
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

    // Standard high-effort sprint aura — soft sunlit anime glow & tapered cel-shaded wind ribbons (no harsh circle)
    if (effort === 2 && !ultimateActive && !isParade) {
      const nowSprint = performance.now() * 0.001;
      const auraCy = groundY - baseOpaqueH * 0.46;
      const pulse = 1 + Math.sin(cadencePhase * 1.4) * 0.06;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const grad = ctx.createRadialGradient(
        cx + sway,
        auraCy,
        8,
        cx + sway,
        auraCy,
        baseOpaqueH * 0.68 * pulse,
      );
      grad.addColorStop(0, 'rgba(255, 253, 232, 0.34)');
      grad.addColorStop(0.45, 'rgba(253, 230, 138, 0.18)');
      grad.addColorStop(0.78, 'rgba(134, 239, 172, 0.08)');
      grad.addColorStop(1, 'rgba(134, 239, 172, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(cx + sway, auraCy, baseOpaqueH * 0.58 * pulse, baseOpaqueH * 0.68 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.lineCap = 'round';
      for (let f = 0; f < 5; f++) {
        const side = f % 2 === 0 ? -1 : 1;
        const lane = Math.floor(f / 2);
        const startX = cx + sway + side * baseOpaqueH * (0.18 + lane * 0.11);
        const startY = groundY - baseOpaqueH * (0.22 + lane * 0.14);
        const len = baseOpaqueH * (0.38 + ((f * 13 + nowSprint * 4) % 5) * 0.05);
        const wave = Math.sin(nowSprint * 9 + f * 1.9 + cadencePhase * 0.35) * baseOpaqueH * 0.06;
        const rGrad = ctx.createLinearGradient(startX, startY, startX + side * baseOpaqueH * 0.22, startY - len);
        rGrad.addColorStop(0, 'rgba(255, 253, 232, 0)');
        rGrad.addColorStop(0.35, state.isAeroLegend ? 'rgba(125, 211, 252, 0.52)' : 'rgba(254, 240, 138, 0.52)');
        rGrad.addColorStop(0.75, 'rgba(134, 239, 172, 0.32)');
        rGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = rGrad;
        ctx.lineWidth = Math.max(1.8, baseOpaqueH * (0.018 - lane * 0.003));
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(
          startX + side * baseOpaqueH * 0.14 + wave,
          startY - len * 0.5,
          startX + side * baseOpaqueH * 0.24 - wave * 0.5,
          startY - len,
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

    // 4. Draw player cyclist with dynamic posture, rocking, torso heave, articulated pedaling legs & rotating crank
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
      ctx.shadowColor = 'rgba(254, 249, 195, 0.72)';
      ctx.shadowBlur = 14;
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

    const activeFilter =
      !character.riderBaseSpriteKey && character.spriteFilter && character.spriteFilter !== 'none'
        ? character.spriteFilter
        : 'none';

    // Articulated continuous pedaling animation (alternating legs, rotating crank/pedals, hip/waist/shoulder rhythm)
    this.drawArticulatedRiderSprite(
      img,
      useSpriteKey,
      drawW,
      drawH,
      baseOpaqueH,
      cadencePhase,
      coasting || supertuckActive,
      effort,
      riderStandingBlend,
      activeFilter,
      character.accentColor,
    );
    ctx.filter = 'none';
    ctx.shadowBlur = 0;

    // 7-Character Rear Signature Details (ponytail / twin-tails / helmet & jersey accent)
    this.drawCharacterBackDetails(baseOpaqueH, cadencePhase, character);

    // Victory Parade celebratory posture: waving arm / triumphant fist pump & golden champion sparkles
    if (isParade) {
      this.drawParadeCelebrationOverlay(
        baseOpaqueH,
        state.paradeTime,
        state.paradeWaveTimer,
        character,
        (state.raceResult?.rank ?? 1) === 1,
      );
    }

    // Real-time Garage-Style Cel-Shaded Anime Road Bike (Frame, Wheelset, Finish, Pattern, Stickers, Rotor & Drivetrain)
    const effectivePaint: PaintColorDef = state.paintColor;
    this.drawBikePaintAndFinishOverlay(
      baseOpaqueH,
      cadencePhase,
      effectivePaint,
      state.paintFinish,
      riderLeanRad,
      todNow,
      isNightLight,
      isSunsetLight,
      state.wheelRimDepthMm ?? 24,
      state.rotorStyle ?? 'steel',
      state.wheelTier ?? 1,
      state.bikeTubeProfile ?? 'alloy_round',
      state.paintPattern ?? 'solid',
      state.bikeStickers,
      state.isAeroLegend,
      sprinting || boostActive || ultimateActive,
    );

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

    // Subtle high-altitude cold-breath vapor puffs (低溫白色呼氣霧) rising from cyclist
    const coldInt = state.coldIntensity ?? 0;
    if (!isParade && coldInt > 0.1) {
      const nowBreath = performance.now() * 0.001;
      const headX = cx + sway;
      const headY = groundY - baseOpaqueH * 0.84 - bounce - standLiftY;
      ctx.save();
      for (let b = 0; b < 2; b++) {
        const phase = (nowBreath * 0.72 + b * 0.5) % 1;
        const puffAlpha = Math.sin(phase * Math.PI) * Math.min(0.68, 0.25 + coldInt * 0.45);
        const sideDir = b === 0 ? 1 : -1;
        const px = headX + sideDir * (10 + phase * 22);
        const py = headY - 6 - phase * 24;
        const pr = 5 + phase * 11;
        const puffGrad = ctx.createRadialGradient(px, py, 1, px, py, pr);
        puffGrad.addColorStop(0, `rgba(248, 252, 255, ${puffAlpha.toFixed(3)})`);
        puffGrad.addColorStop(0.6, `rgba(224, 242, 254, ${(puffAlpha * 0.52).toFixed(3)})`);
        puffGrad.addColorStop(1, 'rgba(224, 242, 254, 0)');
        ctx.fillStyle = puffGrad;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();

    if (state.playerBubble) {
      this.drawSpeechBubble(cx, groundY - baseOpaqueH * 0.72, state.playerBubble, '#fef08a', state.playerBubbleExpr, true);
    }
  }

  private drawParadeCelebrationOverlay(
    baseH: number,
    paradeTime: number,
    waveTimer: number,
    character: CharacterDef,
    isChampion: boolean,
  ): void {
    if (baseH < 32) return;
    const ctx = this.ctx;
    const vp = character.visualProfile;
    const jersey = vp?.jerseyPrimary ?? character.accentColor;
    const glove = vp?.jerseySecondary ?? '#ffd426';
    const excited = waveTimer > 0;
    const lw = Math.max(2, baseH * 0.018);

    ctx.save();
    // 1. Subtle golden celebratory aura behind shoulders
    const auraR = baseH * (excited ? 0.56 : 0.44);
    const aura = ctx.createRadialGradient(0, -baseH * 0.62, 6, 0, -baseH * 0.62, auraR);
    aura.addColorStop(0, isChampion ? 'rgba(254, 240, 138, 0.44)' : 'rgba(255, 255, 255, 0.3)');
    aura.addColorStop(0.6, isChampion ? 'rgba(255, 212, 38, 0.18)' : 'rgba(253, 186, 116, 0.12)');
    aura.addColorStop(1, 'rgba(255, 212, 38, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -baseH * 0.62, auraR, 0, Math.PI * 2);
    ctx.fill();

    // 2. Raised celebratory arm(s): right arm waves continuously; left arm also pumps up during wave burst!
    const drawRaisedArm = (side: -1 | 1, freq: number, phaseOffset: number) => {
      const shoulderX = side * baseH * 0.13;
      const shoulderY = -baseH * 0.56;
      const waveSwing = Math.sin(paradeTime * freq + phaseOffset) * (excited ? 0.24 : 0.16);
      const elbowX = shoulderX + side * baseH * 0.11;
      const elbowY = shoulderY - baseH * 0.11;
      const handX = elbowX + side * baseH * (0.04 + waveSwing * 0.18);
      const handY = elbowY - baseH * (0.14 + (excited ? Math.abs(Math.sin(paradeTime * 9)) * 0.035 : 0));

      // Jersey short sleeve
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#162238';
      ctx.lineWidth = Math.max(5, baseH * 0.078);
      ctx.beginPath();
      ctx.moveTo(shoulderX, shoulderY);
      ctx.lineTo(elbowX, elbowY);
      ctx.stroke();

      ctx.strokeStyle = jersey;
      ctx.lineWidth = Math.max(3.5, baseH * 0.054);
      ctx.beginPath();
      ctx.moveTo(shoulderX, shoulderY);
      ctx.lineTo(elbowX, elbowY);
      ctx.stroke();

      // Forearm raised in triumph
      ctx.strokeStyle = '#162238';
      ctx.lineWidth = Math.max(4.5, baseH * 0.064);
      ctx.beginPath();
      ctx.moveTo(elbowX, elbowY);
      ctx.lineTo(handX, handY);
      ctx.stroke();

      ctx.strokeStyle = '#fed7aa';
      ctx.lineWidth = Math.max(2.8, baseH * 0.042);
      ctx.beginPath();
      ctx.moveTo(elbowX, elbowY);
      ctx.lineTo(handX, handY);
      ctx.stroke();

      // Gloved fist / waving hand
      ctx.fillStyle = glove;
      ctx.strokeStyle = '#162238';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.arc(handX, handY, Math.max(3.5, baseH * 0.036), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Joyful comic wave motion arcs around the raised hand
      ctx.strokeStyle = '#ffd426';
      ctx.lineWidth = Math.max(1.5, lw * 0.85);
      const arcR = baseH * 0.062;
      for (const d of [-0.45, 0.45]) {
        ctx.beginPath();
        ctx.arc(handX, handY, arcR, -Math.PI * 0.5 + d - 0.22, -Math.PI * 0.5 + d + 0.22);
        ctx.stroke();
      }
    };

    // Always wave the right hand cheerfully to the town square fans
    drawRaisedArm(1, excited ? 11 : 6.2, 0);
    // Raise both arms in a triumphant hands-free victory pose during wave bursts!
    if (excited) {
      drawRaisedArm(-1, 11, Math.PI * 0.65);
    }

    // 3. Gleaming golden champion crown-sparkle above helmet for 1st place winner
    if (isChampion) {
      for (let i = 0; i < 3; i++) {
        const ang = paradeTime * 2.2 + i * ((Math.PI * 2) / 3);
        const sx = Math.cos(ang) * baseH * 0.22;
        const sy = -baseH * 0.96 + Math.sin(ang * 1.5) * baseH * 0.05;
        const sr = baseH * (0.032 + 0.014 * Math.sin(paradeTime * 6 + i));
        ctx.fillStyle = i % 2 === 0 ? '#ffd426' : '#ffffff';
        ctx.beginPath();
        ctx.moveTo(sx, sy - sr);
        ctx.quadraticCurveTo(sx + sr * 0.2, sy - sr * 0.2, sx + sr, sy);
        ctx.quadraticCurveTo(sx + sr * 0.2, sy + sr * 0.2, sx, sy + sr);
        ctx.quadraticCurveTo(sx - sr * 0.2, sy + sr * 0.2, sx - sr, sy);
        ctx.quadraticCurveTo(sx - sr * 0.2, sy - sr * 0.2, sx, sy - sr);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // 7-Character Rear-View Signature Accents (ponytail for 林晴嵐, twin-tails for 蘇沐橙, helmet color vent accent)
  private drawCharacterBackDetails(
    baseH: number,
    cadencePhase: number,
    character: CharacterDef,
  ): void {
    // Dedicated rear-view sprites already include bespoke hair, headband/helmet, and jersey artwork
    if (character.riderBaseSpriteKey) return;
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

  // Cel-shaded anime metallic rim-glint, magenta-purple rim lip accents & spinning rear-wheel highlight
  private drawBikeMetallicHighlight(
    baseH: number,
    cadencePhase: number,
    accentColor: string,
    glintColor: string,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    const wheelTopY = -baseH * 0.305;
    const wheelBotY = -baseH * 0.018;
    const wheelH = wheelBotY - wheelTopY;
    const spin = ((cadencePhase * 0.34) % 1 + 1) % 1;

    // Crisp cel-shaded specular streak spinning down rear road wheel
    ctx.fillStyle = glintColor;
    ctx.globalAlpha = 0.72;
    ctx.fillRect(-2.0, wheelTopY + spin * wheelH * 0.78, 4.0, Math.max(4, wheelH * 0.14));

    // Metallic cyan/accent & magenta-purple cel-shaded rim flashes
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.62;
    ctx.fillRect(-1.8, wheelTopY + ((spin + 0.33) % 1) * wheelH * 0.78, 3.6, Math.max(3.5, wheelH * 0.11));
    ctx.fillStyle = '#e879f9';
    ctx.globalAlpha = 0.68;
    ctx.fillRect(-1.5, wheelTopY + ((spin + 0.66) % 1) * wheelH * 0.78, 3.0, Math.max(3, wheelH * 0.09));

    // Crisp cel-shaded white specular ticks along seatstays
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.76)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-baseH * 0.036, -baseH * 0.32);
    ctx.lineTo(-baseH * 0.064, -baseH * 0.19);
    ctx.moveTo(baseH * 0.036, -baseH * 0.32);
    ctx.lineTo(baseH * 0.064, -baseH * 0.19);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Painterly Japanese-anime dappled sunlight (木漏れ日) & cel-shaded airflow ribbons
   * matching the roadside tree art style — eliminates harsh geometric circular glow discs.
   */
  private drawPainterlyGroundSunlitAura(
    cx: number,
    groundY: number,
    riderY: number,
    baseH: number,
    cadencePhase: number,
    ultimateActive: boolean,
    isAeroLegend: boolean,
    ultPrimary: string,
    ultSecondary: string,
    accentColor: string,
  ): void {
    const ctx = this.ctx;
    const now = performance.now() * 0.001;
    const intensity = ultimateActive ? 1.0 : 0.68;

    ctx.save();

    // 1. Dappled sunlight mottles (木漏れ日光斑) streaming softly along the asphalt wake
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const patchCount = ultimateActive ? 9 : 6;
    for (let i = 0; i < patchCount; i++) {
      const life = (now * (ultimateActive ? 1.45 : 1.15) + i / patchCount) % 1;
      const fade = Math.sin(life * Math.PI);
      const swaySeed = Math.sin(i * 3.7 + now * 2.1);
      const px = cx + swaySeed * baseH * (0.22 + life * 0.48);
      const py = groundY - baseH * 0.04 + life * baseH * 0.34;
      const rx = baseH * (0.14 + (i % 3) * 0.055 + life * 0.12);
      const ry = Math.max(3.5, rx * (0.24 + (i % 2) * 0.06));
      const tilt = swaySeed * 0.16;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(tilt);
      ctx.scale(1, ry / Math.max(1, rx));
      const mottleGrad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      const a0 = fade * (ultimateActive ? 0.28 : 0.2) * intensity;
      if (isAeroLegend && !ultimateActive) {
        mottleGrad.addColorStop(0, `rgba(224, 249, 255, ${(a0 * 1.1).toFixed(3)})`);
        mottleGrad.addColorStop(0.55, `rgba(125, 211, 252, ${(a0 * 0.45).toFixed(3)})`);
        mottleGrad.addColorStop(1, 'rgba(125, 211, 252, 0)');
      } else if (i % 3 === 0) {
        // Warm cream-gold sunlit leaf gap
        mottleGrad.addColorStop(0, `rgba(255, 253, 228, ${(a0 * 1.15).toFixed(3)})`);
        mottleGrad.addColorStop(0.52, `rgba(253, 224, 120, ${(a0 * 0.55).toFixed(3)})`);
        mottleGrad.addColorStop(1, 'rgba(253, 224, 120, 0)');
      } else if (i % 3 === 1) {
        // Translucent sunlit canopy emerald-sage mottle
        mottleGrad.addColorStop(0, `rgba(236, 253, 224, ${(a0 * 0.95).toFixed(3)})`);
        mottleGrad.addColorStop(0.55, `rgba(110, 212, 148, ${(a0 * 0.45).toFixed(3)})`);
        mottleGrad.addColorStop(1, 'rgba(74, 222, 128, 0)');
      } else {
        // Soft sunlit honey-amber highlight
        mottleGrad.addColorStop(0, `rgba(255, 250, 216, ${(a0 * 1.0).toFixed(3)})`);
        mottleGrad.addColorStop(0.55, `rgba(252, 211, 114, ${(a0 * 0.42).toFixed(3)})`);
        mottleGrad.addColorStop(1, 'rgba(252, 211, 114, 0)');
      }
      ctx.fillStyle = mottleGrad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 2. Cel-shaded anime airflow ribbons (細緻賽璐璐氣流絲帶) sweeping gracefully past the rider
    ctx.save();
    ctx.lineCap = 'round';
    const ribbonPairs = ultimateActive ? 3 : 2;
    for (const side of [-1, 1]) {
      for (let r = 0; r < ribbonPairs; r++) {
        const phase = now * (ultimateActive ? 6.5 : 5.0) + r * 1.65 + (side === 1 ? 0.9 : 0);
        const startX = cx + side * baseH * (0.14 + r * 0.08);
        const startY = riderY - baseH * (0.58 - r * 0.16);
        const midX = cx + side * baseH * (0.38 + r * 0.14) + Math.sin(phase) * baseH * 0.05;
        const midY = groundY - baseH * (0.24 - r * 0.07) + Math.cos(phase * 0.8 + cadencePhase * 0.25) * baseH * 0.03;
        const endX = cx + side * baseH * (0.56 + r * 0.18) - Math.sin(phase * 0.7) * baseH * 0.04;
        const endY = groundY + baseH * (0.12 + r * 0.08);

        const ribGrad = ctx.createLinearGradient(startX, startY, endX, endY);
        ribGrad.addColorStop(0, 'rgba(255, 253, 232, 0)');
        ribGrad.addColorStop(
          0.32,
          r === 0
            ? `rgba(255, 252, 224, ${(0.56 * intensity).toFixed(2)})`
            : r === 1
              ? `rgba(134, 239, 172, ${(0.44 * intensity).toFixed(2)})`
              : `rgba(253, 224, 120, ${(0.42 * intensity).toFixed(2)})`,
        );
        ribGrad.addColorStop(
          0.72,
          isAeroLegend && !ultimateActive
            ? `rgba(125, 211, 252, ${(0.34 * intensity).toFixed(2)})`
            : `rgba(254, 240, 138, ${(0.28 * intensity).toFixed(2)})`,
        );
        ribGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

        ctx.strokeStyle = ribGrad;
        ctx.lineWidth = Math.max(1.8, baseH * (ultimateActive ? 0.022 - r * 0.004 : 0.016 - r * 0.003));
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.bezierCurveTo(
          midX,
          startY + (midY - startY) * 0.45,
          midX + side * baseH * 0.06,
          midY + (endY - midY) * 0.4,
          endX,
          endY,
        );
        ctx.stroke();
      }
    }
    ctx.restore();

    // 3. Soft sunlit leaf-glint & bokeh pollen motes drifting naturally from the rear wheel wake
    const moteCount = ultimateActive ? 14 : 8;
    for (let i = 0; i < moteCount; i++) {
      const life = (now * (ultimateActive ? 1.85 : 1.45) + i / moteCount) % 1;
      const alpha = Math.sin(life * Math.PI) * (ultimateActive ? 0.78 : 0.58);
      const spread = Math.sin(i * 4.3 + now * 3.4) * baseH * (0.2 + life * 0.48);
      const mx = cx + spread;
      const my = groundY - baseH * 0.08 + life * baseH * 0.26 - Math.sin(life * Math.PI) * baseH * 0.1;
      const rad = (0.5 + (1 - life) * 0.9) * (ultimateActive ? 4.4 : 3.2);

      ctx.save();
      ctx.globalAlpha = alpha;
      const moteColor =
        i % 4 === 0
          ? '#fffef0'
          : i % 4 === 1
            ? '#fde68a'
            : i % 4 === 2
              ? '#86efac'
              : ultimateActive
                ? ultSecondary || ultPrimary
                : accentColor;
      if (i % 3 === 0) {
        // Soft painterly bokeh sun-orb
        const orbGrad = ctx.createRadialGradient(mx, my, 0.5, mx, my, rad * 1.9);
        orbGrad.addColorStop(0, '#ffffff');
        orbGrad.addColorStop(0.45, moteColor);
        orbGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = orbGrad;
        ctx.beginPath();
        ctx.arc(mx, my, rad * 1.9, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Delicate tapered sunlit leaf/pollen mote
        ctx.translate(mx, my);
        ctx.rotate(Math.sin(now * 4 + i * 1.7) * 0.8);
        ctx.fillStyle = moteColor;
        ctx.beginPath();
        ctx.ellipse(0, 0, rad * 1.35, rad * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Synchronized rotating crank arms, chainring glint & left/right pedals driven by cadencePhase.
   * Drawn in the player's local sprite coordinate space (origin at bottom-center of rear tire).
   */
  private drawRotatingCrankAndPedals(
    baseH: number,
    cadencePhase: number,
    isCoasting: boolean,
    effort: 0 | 1 | 2,
    accentColor: string,
  ): void {
    const ctx = this.ctx;
    const crankCenterY = -baseH * 0.148;
    const crankRadiusY = baseH * 0.068;
    const pedalOffsetX = baseH * 0.105;

    const leftSin = isCoasting ? 0.18 : Math.sin(cadencePhase);
    const rightSin = isCoasting ? -0.18 : Math.sin(cadencePhase + Math.PI);
    const leftCos = isCoasting ? 0.98 : Math.cos(cadencePhase);
    const rightCos = isCoasting ? -0.98 : Math.cos(cadencePhase + Math.PI);

    const ly = crankCenterY + leftSin * crankRadiusY;
    const ry = crankCenterY + rightSin * crankRadiusY;

    ctx.save();
    ctx.lineCap = 'round';

    // Subtle spinning chainring / bottom bracket metallic glint on drive-side (right)
    const chainX = baseH * 0.028;
    ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
    ctx.beginPath();
    ctx.ellipse(chainX, crankCenterY, baseH * 0.016, baseH * 0.044, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!isCoasting) {
      const toothAngle = (cadencePhase * 2) % (Math.PI * 2);
      ctx.fillStyle = 'rgba(241, 245, 249, 0.75)';
      ctx.beginPath();
      ctx.arc(chainX, crankCenterY + Math.sin(toothAngle) * baseH * 0.032, Math.max(1.2, baseH * 0.008), 0, Math.PI * 2);
      ctx.fill();
    }

    // Left & right crank arms + pedals
    const sides: Array<{ side: -1 | 1; py: number; depthCos: number }> = [
      { side: -1, py: ly, depthCos: leftCos },
      { side: 1, py: ry, depthCos: rightCos },
    ];
    for (const s of sides) {
      const hubX = s.side * baseH * 0.024;
      const pedX = s.side * pedalOffsetX;
      // Crank arm shadow + metallic core
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(2.6, baseH * 0.02);
      ctx.beginPath();
      ctx.moveTo(hubX, crankCenterY);
      ctx.lineTo(pedX * 0.88, s.py);
      ctx.stroke();

      ctx.strokeStyle = s.depthCos > 0 ? '#94a3b8' : '#64748b';
      ctx.lineWidth = Math.max(1.3, baseH * 0.009);
      ctx.beginPath();
      ctx.moveTo(hubX, crankCenterY);
      ctx.lineTo(pedX * 0.88, s.py);
      ctx.stroke();

      // Pedal platform (slightly wider when nearer camera / forward)
      const pedalW = baseH * (0.044 + s.depthCos * 0.006);
      const pedalH = Math.max(2.6, baseH * 0.018);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(pedX - pedalW * 0.5, s.py - pedalH * 0.5, pedalW, pedalH, 2);
      ctx.fill();

      // Pedal reflector / accent highlight
      ctx.fillStyle = effort === 2 ? accentColor : '#facc15';
      ctx.fillRect(pedX - pedalW * 0.28, s.py - pedalH * 0.22, pedalW * 0.56, Math.max(1.2, pedalH * 0.44));
    }

    ctx.restore();
  }

  /**
   * Articulated continuous cycling animation for male & female rear-view rider sprites:
   * - Alternating left/right legs & calves smoothly pumping in 180° opposition synced to cadencePhase
   * - Synchronized rotating crank arms & pedals
   * - Rock-solid rear wheel center strip
   * - Rhythmic hip/waist/shoulder micro-heave & sway scaled by effort & standing blend
   */
  private drawArticulatedRiderSprite(
    img: HTMLImageElement,
    spriteKey: string,
    drawW: number,
    drawH: number,
    baseOpaqueH: number,
    cadencePhase: number,
    isCoasting: boolean,
    effort: 0 | 1 | 2,
    standingBlend: number,
    activeFilter: string,
    accentColor: string,
  ): void {
    const ctx = this.ctx;
    const natW = img.naturalWidth;
    const natH = img.naturalHeight;
    if (natW <= 0 || natH <= 0) return;

    // Sprite geometry calibration (all 6 rear-view sprites anchor tire bottom at y ≈ 507/512)
    const opaqueBottomSrcY = natH * (507 / 512);
    const opaqueSrcH = natH * (315 / 512);
    const hipFracFromBottom = 0.375;
    const waistFracFromBottom = 0.53;
    const hipSrcY = opaqueBottomSrcY - opaqueSrcH * hipFracFromBottom;
    const waistSrcY = opaqueBottomSrcY - opaqueSrcH * waistFracFromBottom;

    const dstScaleY = drawH / natH;
    const dstScaleX = drawW / natW;
    const hipDstY = -drawH + hipSrcY * dstScaleY;
    const waistDstY = -drawH + waistSrcY * dstScaleY;

    // Center bike strip half-width in source pixels (isolates rear wheel from left/right legs)
    const isNarrowMaleBase = spriteKey === 'rider_base';
    const centerHalfSrcW = isNarrowMaleBase
      ? natW * 0.082
      : spriteKey === 'rider_sprint'
        ? natW * 0.056
        : natW * 0.041;
    const centerSrcX = natW * 0.5;

    // Cadence kinematics
    const leftDown = isCoasting ? 0.15 : Math.sin(cadencePhase);
    const rightDown = isCoasting ? -0.15 : Math.sin(cadencePhase + Math.PI);
    const rhythmScale = isCoasting ? 0 : 0.48 + effort * 0.32 + standingBlend * 0.52;

    // Subtle organic body motion: hips shift toward the pushing leg; shoulders counter-rock & bob
    const hipShiftX = -leftDown * baseOpaqueH * 0.015 * rhythmScale;
    const hipBobY = Math.abs(leftDown) * baseOpaqueH * 0.012 * rhythmScale;
    const shoulderTiltRad = leftDown * (0.022 + effort * 0.016 + standingBlend * 0.028) * (isCoasting ? 0 : 1);
    const shoulderShiftX = leftDown * baseOpaqueH * (0.01 + effort * 0.008 + standingBlend * 0.015) * (isCoasting ? 0 : 1);
    const shoulderBobY = Math.cos(cadencePhase * 2) * (1.4 + effort * 1.1 + standingBlend * 1.8) * (isCoasting ? 0 : 1);

    // 1. Draw rotating crank arms & pedals right behind/under the shoes
    this.drawRotatingCrankAndPedals(baseOpaqueH, cadencePhase, isCoasting, effort, accentColor);

    if (activeFilter !== 'none') {
      ctx.filter = activeFilter;
    }

    // 2. Articulated left & right pedaling legs (5 overlapping horizontal strips per leg)
    // In source sprites: left leg is extended (~0.30*opaqueH), right leg is raised (~0.22*opaqueH).
    // Both legs now traverse the exact same symmetrical vertical stroke:
    // foot height from tire bottom = 0.148 - down * 0.068 (0.080 at 6 o'clock <-> 0.216 at 12 o'clock).
    const legSrcBottomY = Math.min(natH, opaqueBottomSrcY - opaqueSrcH * 0.045);
    const legSrcH = Math.max(1, legSrcBottomY - hipSrcY);
    const legBaseDstH = legSrcH * dstScaleY;

    const drawLegColumn = (side: -1 | 1, downVal: number, restLenFrac: number) => {
      const targetFootFromBottom = 0.148 - downVal * 0.068;
      const targetLenFrac = Math.max(0.14, hipFracFromBottom - targetFootFromBottom);
      const legScaleY = Math.max(0.54, Math.min(1.42, targetLenFrac / restLenFrac));

      const srcX = side === -1 ? 0 : centerSrcX + centerHalfSrcW;
      const srcW = side === -1 ? centerSrcX - centerHalfSrcW : natW - (centerSrcX + centerHalfSrcW);
      const dstXBase = -drawW / 2 + srcX * dstScaleX;
      const dstW = srcW * dstScaleX;

      const strips = 5;
      const overlapSrc = 2.0;
      const kneeUp = Math.max(0, -downVal);

      for (let i = 0; i < strips; i++) {
        const v0 = i / strips;
        const v1 = (i + 1) / strips;
        const vMid = (v0 + v1) * 0.5;

        const sy = hipSrcY + v0 * legSrcH - (i > 0 ? overlapSrc : 0);
        const sh = (v1 - v0) * legSrcH + (i > 0 ? overlapSrc : 0) + (i < strips - 1 ? overlapSrc : 0);

        const dyTop = hipDstY - hipBobY + v0 * legBaseDstH * legScaleY - (i > 0 ? overlapSrc * dstScaleY * legScaleY : 0);
        const dh = sh * dstScaleY * legScaleY;

        // Smooth hip attachment at v=0, subtle outward knee flare near v=0.45 when leg rises
        const hipFollow = (1 - vMid) * hipShiftX;
        const kneeFlareX = side * kneeUp * baseOpaqueH * 0.022 * Math.sin(vMid * Math.PI);
        const dx = dstXBase + hipFollow + kneeFlareX;

        ctx.drawImage(img, srcX, sy, srcW, sh, dx, dyTop, dstW, dh);
      }
    };

    // Draw the further-forward leg first, then the rear-most leg, then the center rear wheel on top
    drawLegColumn(-1, leftDown, 0.295);
    drawLegColumn(1, rightDown, 0.225);

    // 3. Center bike column (rear wheel, tire, seatstays, saddle) — stays firmly planted on asphalt
    const wheelSrcX = centerSrcX - centerHalfSrcW - 1;
    const wheelSrcW = centerHalfSrcW * 2 + 2;
    const wheelSrcY = hipSrcY - 3;
    const wheelSrcH = natH - wheelSrcY;
    ctx.drawImage(
      img,
      wheelSrcX,
      wheelSrcY,
      wheelSrcW,
      wheelSrcH,
      -drawW / 2 + wheelSrcX * dstScaleX,
      -drawH + wheelSrcY * dstScaleY,
      wheelSrcW * dstScaleX,
      wheelSrcH * dstScaleY,
    );

    // 4. Lower torso / hips & cycling shorts (waist down to hip seam) — follows hipShiftX & hipBobY
    const hipBandSrcY = waistSrcY - 2;
    const hipBandSrcH = hipSrcY - hipBandSrcY + 5;
    ctx.drawImage(
      img,
      0,
      hipBandSrcY,
      natW,
      hipBandSrcH,
      -drawW / 2 + hipShiftX,
      -drawH + hipBandSrcY * dstScaleY - hipBobY,
      drawW,
      hipBandSrcH * dstScaleY,
    );

    // 5. Upper torso / shoulders / arms / helmet (top down to waist) — articulated shoulder rock & bob
    const upperSrcH = waistSrcY + 4;
    ctx.save();
    ctx.translate(hipShiftX + shoulderShiftX, waistDstY - hipBobY + shoulderBobY);
    ctx.rotate(shoulderTiltRad);
    ctx.drawImage(
      img,
      0,
      0,
      natW,
      upperSrcH,
      -drawW / 2,
      -upperSrcH * dstScaleY + 4 * dstScaleY,
      drawW,
      upperSrcH * dstScaleY,
    );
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
    speedKmh = 36,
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
      // 日系手繪賽璐璐動畫風格山神羽翼 + 林間柔和透光（木漏れ日）氣流光束
      // 1. Soft sunlit komorebi forest-canopy light rays behind the rider (no rigid rectangles!)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let p = -2; p <= 2; p++) {
        const swayP = Math.sin(now * 2.6 + p * 1.4) * baseH * 0.06;
        const bx = cx + p * baseH * 0.2 + swayP;
        const topX = bx + p * baseH * 0.12 - baseH * 0.08;
        const rayH = baseH * (1.1 + (Math.abs(p) % 2) * 0.22);
        const rayHalfW = baseH * (0.09 + (p === 0 ? 0.04 : 0));
        const rayGrad = ctx.createLinearGradient(bx, groundY - baseH * 0.05, topX, groundY - rayH);
        rayGrad.addColorStop(0, 'rgba(255, 253, 224, 0)');
        rayGrad.addColorStop(
          0.38,
          p % 2 === 0 ? 'rgba(254, 240, 138, 0.22)' : 'rgba(134, 239, 172, 0.2)',
        );
        rayGrad.addColorStop(0.76, 'rgba(255, 251, 220, 0.1)');
        rayGrad.addColorStop(1, 'rgba(255, 251, 220, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(bx - rayHalfW * 0.55, groundY - baseH * 0.04);
        ctx.lineTo(topX - rayHalfW * 1.35, groundY - rayH);
        ctx.lineTo(topX + rayHalfW * 1.35, groundY - rayH);
        ctx.lineTo(bx + rayHalfW * 0.55, groundY - baseH * 0.04);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // 2. Hand-painted Japanese anime wings with smooth up-and-down flapping & wingtip wave bend!
      const unfurl = Math.min(1, Math.max(0.08, elapsedSec / 0.34));
      const easeUnfurl = 1 - Math.pow(1 - unfurl, 3);
      const flapFreq = 5.2 + Math.min(2.8, speedKmh * 0.045);
      const flapPhase = now * flapFreq + cadencePhase * 0.14;
      const flapSin = Math.sin(flapPhase);
      const tipLagSin = Math.sin(flapPhase - 0.72);

      const wingImg = this.images['wing_mountain_right'];
      const hasWingArt = wingImg && wingImg.complete && wingImg.naturalWidth > 0;

      // Soft warm sunlit glow nestled behind the wing roots
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const rootGlowY = riderY - baseH * 0.56;
      const rootGlow = ctx.createRadialGradient(cx, rootGlowY, baseH * 0.05, cx, rootGlowY, baseH * 0.72);
      rootGlow.addColorStop(0, 'rgba(255, 253, 230, 0.42)');
      rootGlow.addColorStop(0.45, 'rgba(253, 230, 138, 0.2)');
      rootGlow.addColorStop(0.78, 'rgba(134, 239, 172, 0.1)');
      rootGlow.addColorStop(1, 'rgba(134, 239, 172, 0)');
      ctx.fillStyle = rootGlow;
      ctx.beginPath();
      ctx.ellipse(cx, rootGlowY, baseH * 0.78, baseH * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(cx + side * baseH * 0.065, riderY - baseH * 0.56);
        ctx.scale(side * easeUnfurl, easeUnfurl);
        // Primary up-and-down wingbeat pivot
        ctx.rotate(0.16 + flapSin * 0.25);

        if (hasWingArt) {
          const wingDrawW = baseH * 1.12;
          const wingDrawH = wingDrawW * (wingImg.naturalHeight / wingImg.naturalWidth);
          const rootAnchorY = wingDrawH * 0.713;
          const strips = 8;
          const overlapSrc = 2.5;
          const natW = wingImg.naturalWidth;
          const natH = wingImg.naturalHeight;

          ctx.globalAlpha = 0.94;
          for (let s = 0; s < strips; s++) {
            const u0 = s / strips;
            const u1 = (s + 1) / strips;
            const uMid = (u0 + u1) * 0.5;

            const srcX = Math.max(0, u0 * natW - (s > 0 ? overlapSrc : 0));
            const srcRight = Math.min(natW, u1 * natW + (s < strips - 1 ? overlapSrc : 0));
            const srcW = Math.max(1, srcRight - srcX);

            // Organic secondary-motion vertical wingbeat bend + trailing feather-tip flex
            const bendY =
              (flapSin * 0.14 * Math.pow(uMid, 1.25) + tipLagSin * 0.24 * Math.pow(uMid, 2.05)) * wingDrawH;
            // Subtle perspective foreshortening at wingbeat peaks
            const stripScaleY = 1 - Math.abs(flapSin) * 0.13 * uMid;
            const sweepScaleX = 1 - Math.abs(flapSin) * 0.055 * uMid;

            const dstX = (srcX / natW) * wingDrawW * sweepScaleX;
            const dstW = (srcW / natW) * wingDrawW * sweepScaleX;
            const dstH = wingDrawH * stripScaleY;
            const dstY = -rootAnchorY * stripScaleY + bendY;

            ctx.drawImage(wingImg, srcX, 0, srcW, natH, dstX, dstY, dstW, dstH);
          }

          // Subtle luminous sunlit edge shimmer along outer feather tips
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = 0.22 + Math.max(0, flapSin) * 0.16;
          const tipGlowX = wingDrawW * 0.78;
          const tipGlowY = -rootAnchorY * 0.55 + tipLagSin * wingDrawH * 0.22;
          const tipGrad = ctx.createRadialGradient(tipGlowX, tipGlowY, 2, tipGlowX, tipGlowY, wingDrawW * 0.36);
          tipGrad.addColorStop(0, 'rgba(255, 253, 224, 0.85)');
          tipGrad.addColorStop(0.55, 'rgba(134, 239, 172, 0.35)');
          tipGrad.addColorStop(1, 'rgba(134, 239, 172, 0)');
          ctx.fillStyle = tipGrad;
          ctx.beginPath();
          ctx.arc(tipGlowX, tipGlowY, wingDrawW * 0.36, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          // Graceful curved painterly fallback while wing sprite loads
          for (let f = 0; f < 5; f++) {
            const wLen = baseH * (0.98 - f * 0.12);
            const wAngle = -0.32 + f * 0.2 + tipLagSin * 0.12 * (1 - f * 0.12);
            ctx.save();
            ctx.rotate(wAngle);
            const wingGrad = ctx.createLinearGradient(0, 0, wLen, -wLen * 0.2);
            wingGrad.addColorStop(0, 'rgba(255, 252, 224, 0.88)');
            wingGrad.addColorStop(0.48, f % 2 === 0 ? 'rgba(110, 212, 148, 0.76)' : 'rgba(253, 224, 120, 0.78)');
            wingGrad.addColorStop(1, 'rgba(134, 239, 172, 0.06)');
            ctx.fillStyle = wingGrad;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.bezierCurveTo(wLen * 0.35, -baseH * 0.18, wLen * 0.72, -baseH * 0.14, wLen, -baseH * 0.02);
            ctx.bezierCurveTo(wLen * 0.68, baseH * 0.1, wLen * 0.32, baseH * 0.08, 0, baseH * 0.05);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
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
      // 日系手繪風格：柔和發光羽片與林間陽光微塵光點自羽翼尾端飄散
      for (let i = 0; i < 14; i++) {
        const life = (now * 1.15 + i * 0.14) % 1;
        const side = i % 2 === 0 ? -1 : 1;
        const spreadX = side * baseH * (0.34 + life * 0.72) + Math.sin(now * 3.1 + i * 2.3) * baseH * 0.12;
        const fx = cx + spreadX;
        const fy = riderY - baseH * 0.54 + Math.sin(life * Math.PI * 1.4 + i) * baseH * 0.16 - life * baseH * 0.36;
        const alpha = Math.sin(life * Math.PI) * 0.85;
        ctx.save();
        ctx.translate(fx, fy);
        ctx.globalAlpha = alpha;

        if (i % 3 === 0) {
          // Soft sunlit bokeh pollen mote
          const r = 2.6 + (1 - life) * 3.2;
          const bGrad = ctx.createRadialGradient(0, 0, 0.5, 0, 0, r * 2.1);
          bGrad.addColorStop(0, 'rgba(255, 254, 240, 0.95)');
          bGrad.addColorStop(0.45, i % 2 === 0 ? 'rgba(253, 224, 120, 0.65)' : 'rgba(134, 239, 172, 0.55)');
          bGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Painterly curved anime feather fluttering gently
          const rot = side * (0.28 + Math.sin(now * 4.2 + i) * 0.45);
          ctx.rotate(rot);
          const fLen = 10 + (i % 3) * 3;
          const fGrad = ctx.createLinearGradient(-fLen * 0.5, 0, fLen * 0.5, 0);
          fGrad.addColorStop(0, 'rgba(255, 253, 232, 0.92)');
          fGrad.addColorStop(0.55, i % 2 === 0 ? 'rgba(134, 239, 172, 0.85)' : 'rgba(253, 224, 120, 0.88)');
          fGrad.addColorStop(1, 'rgba(255, 253, 232, 0.25)');
          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.moveTo(-fLen * 0.55, 0);
          ctx.quadraticCurveTo(0, -3.8, fLen * 0.55, -0.5);
          ctx.quadraticCurveTo(0.5, 3.2, -fLen * 0.55, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 244, 0.72)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(-fLen * 0.45, 0);
          ctx.quadraticCurveTo(0, -0.8, fLen * 0.48, -0.3);
          ctx.stroke();
        }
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

  // Exclusive 台灣碳纖傳說車架 cel-shaded anime aero frame overlay (cyan-teal + metallic purple/magenta + gold)
  private drawAeroLegendBikeOverlay(baseH: number, intense: boolean, cadencePhase: number): void {
    const ctx = this.ctx;
    const now = performance.now() * 0.001;
    const stayTopY = -baseH * 0.37;
    const stayBotY = -baseH * 0.075;
    const stayTopW = baseH * 0.044;
    const stayBotW = baseH * 0.076;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Crisp dark anime ink outer outline around aero seatstays & seatpost
    ctx.strokeStyle = '#090d1a';
    ctx.lineWidth = Math.max(5.8, baseH * 0.044);
    ctx.beginPath();
    ctx.moveTo(-stayTopW, stayTopY);
    ctx.lineTo(-stayBotW, stayBotY);
    ctx.moveTo(stayTopW, stayTopY);
    ctx.lineTo(stayBotW, stayBotY);
    ctx.moveTo(0, -baseH * 0.435);
    ctx.lineTo(0, -baseH * 0.31);
    ctx.stroke();

    // 2. Glossy cyan-teal cel-shaded aero stays
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = Math.max(3.2, baseH * 0.024);
    ctx.beginPath();
    ctx.moveTo(-stayTopW, stayTopY);
    ctx.lineTo(-stayBotW, stayBotY);
    ctx.moveTo(stayTopW, stayTopY);
    ctx.lineTo(stayBotW, stayBotY);
    ctx.moveTo(0, -baseH * 0.43);
    ctx.lineTo(0, -baseH * 0.315);
    ctx.stroke();

    // 3. Bold metallic purple/magenta lower stay & dropout accents + white cel specular
    ctx.strokeStyle = '#d946ef';
    ctx.lineWidth = Math.max(2.0, baseH * 0.015);
    ctx.beginPath();
    ctx.moveTo(-stayTopW * 1.15, stayTopY);
    ctx.lineTo(stayTopW * 1.15, stayTopY);
    ctx.moveTo(-stayBotW * 0.85, stayBotY - baseH * 0.06);
    ctx.lineTo(-stayBotW, stayBotY);
    ctx.moveTo(stayBotW * 0.85, stayBotY - baseH * 0.06);
    ctx.lineTo(stayBotW, stayBotY);
    ctx.stroke();

    // Gold & magenta anodized aero dropout glints
    ctx.fillStyle = '#ffd426';
    ctx.strokeStyle = '#090d1a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(stayBotW * 0.96, stayBotY, Math.max(2.6, baseH * 0.017), 0, Math.PI * 2);
    ctx.arc(-stayBotW * 0.96, stayBotY, Math.max(2.4, baseH * 0.016), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4. Deep-section tri-spoke aero rear road wheel with dark ink outline, magenta rim lip & cyan-gold flashes
    const wheelTopY = -baseH * 0.315;
    const wheelBotY = -baseH * 0.014;
    const wheelH = wheelBotY - wheelTopY;
    const rimW = Math.max(5.2, baseH * 0.036);
    ctx.fillStyle = '#090d1a';
    ctx.beginPath();
    ctx.roundRect(-rimW * 0.62, wheelTopY - 1, rimW * 1.24, wheelH + 2, rimW * 0.55);
    ctx.fill();

    // Magenta metallic rim lip stripes flanking tire
    ctx.fillStyle = '#e879f9';
    ctx.fillRect(-rimW * 0.52, wheelTopY + 2, 1.3, wheelH - 4);
    ctx.fillRect(rimW * 0.52 - 1.3, wheelTopY + 2, 1.3, wheelH - 4);

    // Spinning 3-spoke aero cyan, magenta & gold cel flashes
    const spinFrac = ((cadencePhase * 0.32) % 1 + 1) % 1;
    const colors = ['#22d3ee', '#e879f9', '#ffd426'];
    for (let k = 0; k < 3; k++) {
      const f = (spinFrac + k / 3) % 1;
      const gy = wheelTopY + f * (wheelH - Math.max(5, wheelH * 0.14));
      ctx.fillStyle = colors[k];
      ctx.fillRect(-rimW * 0.34, gy, rimW * 0.68, Math.max(4.5, wheelH * 0.13));
    }

    // 5. Integrated road drop handlebar tips aligned flush with rider's hands
    const barX = baseH * 0.172;
    const barY = -baseH * 0.465;
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#090d1a';
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(side * barX - baseH * 0.014, barY, baseH * 0.028, baseH * 0.038, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(side * barX - baseH * 0.008, barY + baseH * 0.01, baseH * 0.016, baseH * 0.01);
    }

    // 6. Subtle metallic aero sheen sweeping across the frame when sprinting
    if (intense) {
      const sheenT = (now * 2.4) % 1;
      const sy = stayTopY + sheenT * (stayBotY - stayTopY);
      ctx.strokeStyle = 'rgba(224, 252, 255, 0.92)';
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
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const h = roadScale * 0.72;
    if (h < 10 || groundY - h > clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const f = fogFactor * 0.82;
    const inkStroke = this.blendHexWithAtmosphere('#2b343e', atmos, f);

    // Cylindrical weathered steel post
    const poleW = Math.max(2.2, h * 0.062);
    const poleX = cx - poleW / 2;
    const poleY = groundY - h * 0.75;
    const pGrad = ctx.createLinearGradient(poleX, poleY, poleX + poleW, poleY);
    pGrad.addColorStop(0, this.blendHexWithAtmosphere('#e2ded2', atmos, f));
    pGrad.addColorStop(0.45, this.blendHexWithAtmosphere('#aeb8c2', atmos, f));
    pGrad.addColorStop(1, this.blendHexWithAtmosphere('#667584', atmos, f));
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = Math.max(0.8, h * 0.01);
    ctx.fillRect(poleX, poleY, poleW, h * 0.75);
    ctx.strokeRect(poleX, poleY, poleW, h * 0.75);

    // Classic Taiwan scenic brown/cedar landmark board with painterly anime gradient & bevel
    const boardW = Math.max(h * 1.15, 58);
    const boardH = h * 0.44;
    const bx = cx - boardW / 2;
    const by = groundY - h;
    const rad = Math.max(3, boardH * 0.14);
    const shadowOff = Math.max(1.4, boardW * 0.022);

    ctx.fillStyle = `rgba(18, 28, 36, ${(0.24 * (1 - fogFactor * 0.78)).toFixed(3)})`;
    ctx.beginPath();
    ctx.roundRect(bx + shadowOff, by + shadowOff * 1.1, boardW, boardH, rad);
    ctx.fill();

    const boardGrad = ctx.createLinearGradient(bx, by, bx + boardW, by + boardH);
    boardGrad.addColorStop(0, this.blendHexWithAtmosphere('#8a4b24', atmos, f));
    boardGrad.addColorStop(0.55, this.blendHexWithAtmosphere('#6e391a', atmos, f));
    boardGrad.addColorStop(1, this.blendHexWithAtmosphere('#4f2610', atmos, f));
    ctx.fillStyle = boardGrad;
    ctx.strokeStyle = this.blendHexWithAtmosphere('#f0e2be', atmos, f * 0.9);
    ctx.lineWidth = Math.max(1.4, h * 0.032);
    ctx.beginPath();
    ctx.roundRect(bx, by, boardW, boardH, rad);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = Math.max(0.8, h * 0.012);
    ctx.stroke();

    if (h > 24) {
      const fontSize = Math.max(9, Math.min(15, Math.round(h * 0.19)));
      ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
      ctx.fillStyle = this.blendHexWithAtmosphere('#f6e27a', atmos, f * 0.85);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, by + boardH * (subLabel ? 0.36 : 0.5));
      if (subLabel && h > 42) {
        ctx.font = `800 ${Math.max(8, fontSize - 3)}px "Noto Sans TC", sans-serif`;
        ctx.fillStyle = this.blendHexWithAtmosphere('#f2efe6', atmos, f * 0.85);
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

  /**
   * Garage v42 Cel-Shaded Anime Road Bike Rear-View & Slight-Angle Renderer.
   * Renders crisp dark-inked cel-shaded frames, aero/carbon/alloy tube highlights,
   * Glossy/Matte/Chameleon finishes, paint patterns, stickers, deep/shallow wheelset rims,
   * slotted disc brake rotor + caliper, 12-speed stepped cassette, chain, rear derailleur,
   * and 700c slick tire with spinning white sidewall lettering for both player and NPCs.
   */
  private drawBikePaintAndFinishOverlay(
    baseH: number,
    cadencePhase: number,
    paintColor: PaintColorDef,
    paintFinish: PaintFinishId,
    leanRad: number,
    timeOfDay: number,
    isNight: boolean,
    isSunset: boolean,
    wheelRimDepthMm = 24,
    rotorStyle: 'steel' | 'cooling' | 'pro_dark' = 'steel',
    wheelTier: 1 | 2 | 3 = 1,
    bikeTubeProfile: import('./types').FrameTubeProfile = 'alloy_round',
    paintPattern: PaintPatternId = 'solid',
    bikeStickers?: BikeStickersConfig,
    isAeroLegend = false,
    isIntenseSprint = false,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    const nowSec = performance.now() * 0.001;
    const isAeroTube = bikeTubeProfile === 'aero_pro' || isAeroLegend;
    const isClimbTube = bikeTubeProfile === 'climb_sl' && !isAeroLegend;
    const isAlloyTube = bikeTubeProfile === 'alloy_round' && !isAeroLegend;
    const isDeepCarbon = wheelRimDepthMm >= 45 || isAeroLegend;
    const isMidCarbon = !isDeepCarbon && (wheelRimDepthMm >= 33 || wheelTier >= 2);
    const isAlloyWheel = !isDeepCarbon && !isMidCarbon;

    // Slight-angle 2.5D lean parallax (reveals rim depth, rotor & cassette angle when cornering/rocking)
    const leanFactor = Math.max(-1, Math.min(1, leanRad * 3.0));
    const leanPx = leanFactor * baseH * 0.013;

    // Effective palette (Aero Legend uses flagship carbon-cyan-gold Garage livery unless Chameleon override)
    const primaryHex = isAeroLegend ? '#0891b2' : paintColor.primaryHex;
    const secondaryHex = isAeroLegend ? '#0f172a' : paintColor.secondaryHex;
    const highlightHex = isAeroLegend ? '#cffafe' : paintColor.highlightHex;
    const rimAccentHex = isAeroLegend ? '#facc15' : paintColor.rimHex;

    // Crisp cel-shaded anime ink outline & line scale
    const INK = '#0f172a';
    const detailLod = baseH >= 52;

    // Frame fill gradient matching Garage v42 cel-shaded anime finishes
    let frameFill: string | CanvasGradient = primaryHex;
    let accentHex = rimAccentHex;

    if (paintFinish === 'chameleon') {
      // Pearlescent iridescent shift matching garage/bike_carbon_chameleon.png
      const leanShiftDeg = leanRad * 220;
      const timeShiftDeg = timeOfDay * 75 + Math.sin(nowSec * 1.4) * 14;
      const h1 = (188 + leanShiftDeg + timeShiftDeg + 720) % 360;
      const h2 = (h1 + 78) % 360;
      const h3 = (h1 + 148) % 360;
      const grad = ctx.createLinearGradient(-baseH * 0.1, -baseH * 0.37, baseH * 0.1, -baseH * 0.08);
      grad.addColorStop(0, `hsl(${h1.toFixed(0)}, 78%, 84%)`);
      grad.addColorStop(0.45, `hsl(${h2.toFixed(0)}, 72%, 78%)`);
      grad.addColorStop(0.8, `hsl(${h3.toFixed(0)}, 74%, 72%)`);
      grad.addColorStop(1, `hsl(${((h1 + 35) % 360).toFixed(0)}, 66%, 56%)`);
      frameFill = grad;
      accentHex = `hsl(${h2.toFixed(0)}, 86%, 72%)`;
    } else if (paintPattern === 'aero_gradient') {
      const aeroGrad = ctx.createLinearGradient(-baseH * 0.09, -baseH * 0.37, baseH * 0.09, -baseH * 0.09);
      aeroGrad.addColorStop(0, rimAccentHex);
      aeroGrad.addColorStop(0.38, highlightHex);
      aeroGrad.addColorStop(0.72, primaryHex);
      aeroGrad.addColorStop(1, secondaryHex);
      frameFill = aeroGrad;
    } else if (paintFinish === 'matte') {
      const matteGrad = ctx.createLinearGradient(-baseH * 0.08, -baseH * 0.37, baseH * 0.08, -baseH * 0.09);
      matteGrad.addColorStop(0, primaryHex);
      matteGrad.addColorStop(0.55, primaryHex);
      matteGrad.addColorStop(1, secondaryHex);
      frameFill = matteGrad;
    } else {
      // Glossy 3-band cel-shaded metallic paint
      const celGrad = ctx.createLinearGradient(-baseH * 0.08, -baseH * 0.37, baseH * 0.08, -baseH * 0.09);
      celGrad.addColorStop(0, highlightHex);
      celGrad.addColorStop(0.26, primaryHex);
      celGrad.addColorStop(0.78, primaryHex);
      celGrad.addColorStop(1, secondaryHex);
      frameFill = celGrad;
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Key bike anchor geometry (origin = rear tire ground contact)
    const wheelTopY = -baseH * 0.304;
    const wheelBotY = -baseH * 0.012;
    const wheelH = wheelBotY - wheelTopY;
    const hubY = -baseH * 0.156;
    const stayTopY = isAeroTube ? -baseH * 0.332 : -baseH * 0.348;
    const seatpostTopY = -baseH * 0.374;
    const stayTopX = baseH * (isAeroTube ? 0.025 : isClimbTube ? 0.018 : 0.022);
    const stayBotX = baseH * (isAeroTube ? 0.068 : 0.064);
    const stayBotY = hubY + baseH * 0.008;
    const spin = ((cadencePhase * 0.36) % 1 + 1) % 1;

    // -------------------------------------------------------------------------
    // 1. REAR HUB SHELL, LEFT DISC BRAKE ROTOR & FLAT-MOUNT CALIPER
    // -------------------------------------------------------------------------
    const hubCenterX = leanPx * 0.45;
    const hubHalfW = stayBotX * 0.88;
    const hubH = Math.max(3.0, baseH * 0.024);

    // Rear hub axle & body behind wheel
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.1, baseH * 0.008);
    ctx.beginPath();
    ctx.roundRect(hubCenterX - hubHalfW, hubY - hubH * 0.5, hubHalfW * 2, hubH, hubH * 0.35);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#64748b';
    ctx.fillRect(hubCenterX - hubHalfW * 0.6, hubY - hubH * 0.26, hubHalfW * 1.2, Math.max(1, hubH * 0.28));

    // Left-side Slotted Disc Brake Rotor & Flat-Mount Caliper
    const rotorX = -stayBotX * 0.72 + leanPx * 0.65;
    const rotorW = Math.max(2.6, baseH * 0.022 + Math.max(0, leanFactor) * baseH * 0.008);
    const rotorH = Math.max(7.0, baseH * 0.082);
    const rotorTrackColor =
      rotorStyle === 'pro_dark' ? '#94a3b8' : rotorStyle === 'cooling' ? '#f8fafc' : '#e2e8f0';
    const rotorSpiderColor =
      rotorStyle === 'pro_dark' ? '#1e293b' : rotorStyle === 'cooling' ? '#475569' : '#94a3b8';

    // Rotor dark ink outline + machined steel braking edge
    ctx.fillStyle = rotorTrackColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.0, baseH * 0.007);
    ctx.beginPath();
    ctx.ellipse(rotorX, hubY, rotorW * 0.52, rotorH * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner rotor spider / cooling fins
    ctx.fillStyle = rotorSpiderColor;
    ctx.beginPath();
    ctx.ellipse(rotorX, hubY, rotorW * 0.3, rotorH * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Spinning rotor vent-slot glint
    if (detailLod) {
      const slotY = hubY - rotorH * 0.34 + ((spin * 1.6) % 1) * rotorH * 0.68;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(rotorX - rotorW * 0.22, slotY, rotorW * 0.44, Math.max(1.4, baseH * 0.011));
    }

    // Flat-mount hydraulic disc caliper tucked on left stay
    const calW = Math.max(3.2, baseH * 0.026);
    const calH = Math.max(4.0, baseH * 0.032);
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.0, baseH * 0.007);
    ctx.beginPath();
    ctx.roundRect(rotorX - calW * 0.72, hubY - rotorH * 0.38, calW, calH, 2);
    ctx.fill();
    ctx.stroke();

    // -------------------------------------------------------------------------
    // 3. RIGHT-SIDE 12-SPEED STEPPED CASSETTE, METALLIC CHAIN & REAR DERAILLEUR
    // -------------------------------------------------------------------------
    const cassBaseX = stayBotX * 0.44 + leanPx * 0.65;
    const cogCount = detailLod ? 5 : 3;
    for (let c = 0; c < cogCount; c++) {
      const frac = c / Math.max(1, cogCount - 1);
      const cogX = cassBaseX + frac * baseH * 0.024;
      const cogH = baseH * (0.072 - frac * 0.036);
      const cogW = Math.max(1.3, baseH * 0.009);
      ctx.fillStyle = c % 2 === 0 ? '#e2e8f0' : '#94a3b8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(0.7, baseH * 0.005);
      ctx.beginPath();
      ctx.roundRect(cogX, hubY - cogH * 0.5, cogW, cogH, 1);
      ctx.fill();
      ctx.stroke();
    }

    // Metallic chain running from cassette down into rear derailleur pulleys
    const rdX = stayBotX * 0.84 + leanPx * 0.72;
    const rdTopY = hubY + baseH * 0.006;
    const rdBotY = hubY + baseH * 0.088;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2.2, baseH * 0.015);
    ctx.beginPath();
    ctx.moveTo(cassBaseX + baseH * 0.016, hubY + baseH * 0.012);
    ctx.lineTo(rdX - baseH * 0.004, rdBotY);
    ctx.stroke();

    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = Math.max(1.1, baseH * 0.007);
    ctx.setLineDash([Math.max(1.8, baseH * 0.012), Math.max(1.4, baseH * 0.009)]);
    ctx.lineDashOffset = -spin * baseH * 0.14;
    ctx.beginPath();
    ctx.moveTo(cassBaseX + baseH * 0.016, hubY + baseH * 0.012);
    ctx.lineTo(rdX - baseH * 0.004, rdBotY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cel-shaded dark-graphite rear derailleur body + upper/lower jockey pulleys
    const rdW = Math.max(3.6, baseH * 0.028);
    const rdH = rdBotY - rdTopY;
    ctx.fillStyle = '#1f2937';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.1, baseH * 0.008);
    ctx.beginPath();
    ctx.roundRect(rdX - rdW * 0.45, rdTopY, rdW, rdH, rdW * 0.35);
    ctx.fill();
    ctx.stroke();

    // Metallic parallelogram highlight on derailleur body
    ctx.fillStyle = '#64748b';
    ctx.fillRect(rdX - rdW * 0.22, rdTopY + rdH * 0.14, rdW * 0.44, rdH * 0.26);

    // Jockey pulley wheels (gold ceramic on Aero Legend, gunmetal steel on standard)
    const pulleyR = Math.max(1.3, baseH * 0.011);
    ctx.fillStyle = isAeroLegend ? '#facc15' : '#94a3b8';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.8, baseH * 0.005);
    for (const py of [rdTopY + rdH * 0.48, rdBotY - pulleyR * 1.1]) {
      ctx.beginPath();
      ctx.arc(rdX + rdW * 0.04, py, pulleyR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // -------------------------------------------------------------------------
    // 4. REAR WHEELSET: DEEP/MID CARBON OR SHALLOW ALLOY RIM + 700C SLICK TIRE
    // -------------------------------------------------------------------------
    const rimSideReveal = Math.abs(leanFactor) * baseH * (isDeepCarbon ? 0.016 : isMidCarbon ? 0.011 : 0.006);
    const tireW = Math.max(4.4, baseH * (isDeepCarbon ? 0.036 : isMidCarbon ? 0.032 : 0.028));
    const rimOuterW = tireW + Math.max(2.2, baseH * (isDeepCarbon ? 0.022 : isMidCarbon ? 0.016 : 0.011)) + rimSideReveal;

    // 4a. Deep/Mid/Shallow Rim Profile behind & flanking the slick tire
    const rimTopY = wheelTopY + Math.max(2.5, baseH * 0.018);
    const rimBotY = wheelBotY - Math.max(2.0, baseH * 0.015);
    const rimH = Math.max(4, rimBotY - rimTopY);
    const rimCenterX = leanPx * 0.28;

    ctx.fillStyle = isAlloyWheel ? '#cbd5e1' : isDeepCarbon ? '#1f2937' : '#334155';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.4, baseH * 0.011);
    ctx.beginPath();
    ctx.roundRect(rimCenterX - rimOuterW * 0.5, rimTopY, rimOuterW, rimH, rimOuterW * 0.45);
    ctx.fill();
    ctx.stroke();

    // Rim brake track / carbon bevel cel highlight
    if (isAlloyWheel) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(rimCenterX - rimOuterW * 0.44, rimTopY + 2, Math.max(1.1, rimOuterW * 0.14), rimH - 4);
      ctx.fillRect(rimCenterX + rimOuterW * 0.3, rimTopY + 2, Math.max(1.1, rimOuterW * 0.14), rimH - 4);
    } else {
      // Garage-style diagonal rim decal accents spinning smoothly on carbon rim flanks
      const decalCount = isDeepCarbon ? 3 : 2;
      const decalH = Math.max(3.5, rimH * (isDeepCarbon ? 0.13 : 0.09));
      for (let d = 0; d < decalCount; d++) {
        const df = (spin + d / decalCount) % 1;
        const dy = rimTopY + 2 + df * Math.max(1, rimH - decalH - 4);
        ctx.fillStyle = isAeroLegend && d === 1 ? '#22d3ee' : accentHex;
        ctx.globalAlpha = paintFinish === 'matte' ? 0.78 : 0.94;
        ctx.fillRect(rimCenterX - rimOuterW * 0.46, dy, Math.max(1.4, rimOuterW * 0.2), decalH);
        ctx.fillRect(rimCenterX + rimOuterW * 0.26, dy, Math.max(1.4, rimOuterW * 0.2), decalH);
      }
      ctx.globalAlpha = 1;

      // Subtle spinning cel-shaded carbon rim specular streak
      const specY = rimTopY + 3 + ((spin + 0.22) % 1) * Math.max(1, rimH - baseH * 0.06);
      ctx.fillStyle = isNight ? 'rgba(224, 242, 254, 0.55)' : 'rgba(255, 255, 255, 0.52)';
      ctx.fillRect(rimCenterX - rimOuterW * 0.42, specY, Math.max(1.2, rimOuterW * 0.16), Math.max(3, baseH * 0.036));
    }

    // 4b. 700c Slick Road Tire with Crisp Dark Ink Outline & Center-Crown Cel Highlight
    ctx.fillStyle = '#18181b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.4, baseH * 0.011);
    ctx.beginPath();
    ctx.roundRect(-tireW * 0.5, wheelTopY, tireW, wheelH, tireW * 0.48);
    ctx.fill();
    ctx.stroke();

    // Crisp cel-shaded rubber crown highlight band (gives 3D cylindrical tire volume)
    ctx.fillStyle = '#3f3f46';
    ctx.fillRect(-tireW * 0.18, wheelTopY + 2, tireW * 0.36, wheelH - 4);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    const crownSpinY = wheelTopY + 3 + spin * Math.max(1, wheelH - baseH * 0.07);
    ctx.fillRect(-tireW * 0.12, crownSpinY, tireW * 0.24, Math.max(3.2, baseH * 0.035));

    // Clean white tire sidewall lettering glints (TW-PRO / AERO-700 ticks spinning on tire shoulder)
    if (detailLod) {
      ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
      for (const offset of [0.14, 0.64]) {
        const ty = wheelTopY + 4 + ((spin + offset) % 1) * Math.max(1, wheelH - 10);
        ctx.fillRect(-tireW * 0.47, ty, Math.max(1.0, tireW * 0.14), Math.max(2.6, baseH * 0.022));
        ctx.fillRect(tireW * 0.33, ty, Math.max(1.0, tireW * 0.14), Math.max(2.6, baseH * 0.022));
      }
    }

    // -------------------------------------------------------------------------
    // 5. REAR TRIANGLE FRAME (AERO / CARBON / CLIMB / ALLOY SEATSTAYS & SEATPOST)
    // -------------------------------------------------------------------------
    const tubeW = Math.max(2.6, baseH * (isAeroTube ? 0.025 : isClimbTube ? 0.016 : 0.021));
    const inkStrokeW = tubeW + Math.max(2.0, baseH * 0.015);
    const postW = Math.max(3.2, baseH * (isAeroTube ? 0.03 : isClimbTube ? 0.021 : 0.025));

    // 5a. Seatpost (carbon D-aero / slim carbon / silver alloy)
    ctx.fillStyle = isAlloyTube ? '#cbd5e1' : '#1f2937';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.3, baseH * 0.01);
    ctx.beginPath();
    ctx.roundRect(-postW * 0.5, seatpostTopY, postW, stayTopY - seatpostTopY + baseH * 0.026, postW * 0.32);
    ctx.fill();
    ctx.stroke();

    // Seatpost cel highlight + diagonal accent stripe (matches bike_carbon_white_gold.png)
    ctx.fillStyle = isAlloyTube ? '#ffffff' : '#475569';
    ctx.fillRect(-postW * 0.28, seatpostTopY + 1.5, postW * 0.26, stayTopY - seatpostTopY + baseH * 0.01);
    if (!isAlloyTube && detailLod) {
      ctx.fillStyle = accentHex;
      ctx.fillRect(-postW * 0.42, seatpostTopY + (stayTopY - seatpostTopY) * 0.45, postW * 0.84, Math.max(1.6, baseH * 0.011));
    }

    // 5b. Crisp Dark Anime Ink Outer Outline on Seatstays + Seat-Tube Cluster Bridge
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkStrokeW;
    ctx.beginPath();
    ctx.moveTo(-stayTopX, stayTopY);
    ctx.lineTo(-stayBotX + leanPx * 0.3, stayBotY);
    ctx.moveTo(stayTopX, stayTopY);
    ctx.lineTo(stayBotX + leanPx * 0.3, stayBotY);
    ctx.moveTo(-stayTopX * 1.18, stayTopY + baseH * 0.006);
    ctx.lineTo(stayTopX * 1.18, stayTopY + baseH * 0.006);
    ctx.stroke();

    // 5c. Cel-Shaded Painted Frame Seatstays & Seat-Tube Junction
    ctx.strokeStyle = frameFill;
    ctx.lineWidth = tubeW;
    ctx.beginPath();
    ctx.moveTo(-stayTopX, stayTopY);
    ctx.lineTo(-stayBotX + leanPx * 0.3, stayBotY);
    ctx.moveTo(stayTopX, stayTopY);
    ctx.lineTo(stayBotX + leanPx * 0.3, stayBotY);
    ctx.moveTo(-stayTopX * 1.1, stayTopY + baseH * 0.006);
    ctx.lineTo(stayTopX * 1.1, stayTopY + baseH * 0.006);
    ctx.stroke();

    // 5d. Garage-Style Diagonal Livery Stripes & Equipped Paint Pattern
    ctx.save();
    if (paintPattern === 'solid') {
      // Crisp Garage-style diagonal color slash on lower third of stays (like bike_aero_crimson.png / bike_carbon_teal.png)
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = Math.max(1.6, tubeW * 0.72);
      ctx.beginPath();
      ctx.moveTo(-stayTopX + (-stayBotX + stayTopX) * 0.56 + leanPx * 0.16, stayTopY + (stayBotY - stayTopY) * 0.56);
      ctx.lineTo(-stayTopX + (-stayBotX + stayTopX) * 0.78 + leanPx * 0.24, stayTopY + (stayBotY - stayTopY) * 0.78);
      ctx.moveTo(stayTopX + (stayBotX - stayTopX) * 0.56 + leanPx * 0.16, stayTopY + (stayBotY - stayTopY) * 0.56);
      ctx.lineTo(stayTopX + (stayBotX - stayTopX) * 0.78 + leanPx * 0.24, stayTopY + (stayBotY - stayTopY) * 0.78);
      ctx.stroke();
    } else if (paintPattern === 'racing_stripes') {
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = Math.max(1.5, tubeW * 0.6);
      ctx.setLineDash([Math.max(3.5, baseH * 0.022), Math.max(3.5, baseH * 0.022)]);
      ctx.beginPath();
      ctx.moveTo(-stayTopX, stayTopY);
      ctx.lineTo(-stayBotX * 0.88 + leanPx * 0.26, stayBotY - baseH * 0.025);
      ctx.moveTo(stayTopX, stayTopY);
      ctx.lineTo(stayBotX * 0.88 + leanPx * 0.26, stayBotY - baseH * 0.025);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (paintPattern === 'mountain_contour') {
      ctx.strokeStyle = highlightHex;
      ctx.lineWidth = Math.max(1.1, baseH * 0.008);
      ctx.globalAlpha = 0.9;
      for (let k = 0; k < 3; k++) {
        const frac = 0.24 + k * 0.22;
        const lx = -stayTopX + (-stayBotX + stayTopX) * frac + leanPx * 0.15;
        const rx = stayTopX + (stayBotX - stayTopX) * frac + leanPx * 0.15;
        const cy = stayTopY + (stayBotY - stayTopY) * frac;
        ctx.beginPath();
        ctx.moveTo(lx - 2.2, cy + 1.1);
        ctx.lineTo(lx, cy - 1.5);
        ctx.lineTo(lx + 2.2, cy + 1.1);
        ctx.moveTo(rx - 2.2, cy + 1.1);
        ctx.lineTo(rx, cy - 1.5);
        ctx.lineTo(rx + 2.2, cy + 1.1);
        ctx.stroke();
      }
    } else if (paintPattern === 'ocean_wave') {
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = Math.max(1.3, baseH * 0.009);
      ctx.globalAlpha = 0.92;
      for (let k = 0; k < 3; k++) {
        const frac = 0.22 + k * 0.22;
        const lx = -stayTopX + (-stayBotX + stayTopX) * frac + leanPx * 0.15;
        const rx = stayTopX + (stayBotX - stayTopX) * frac + leanPx * 0.15;
        const cy = stayTopY + (stayBotY - stayTopY) * frac;
        const wr = Math.max(1.8, tubeW * 0.55);
        ctx.beginPath();
        ctx.arc(lx, cy, wr, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(rx, cy, wr, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 5e. External Rear Brake/Shift Cable Arc for Tier 1 Alloy Bikes (matching bike_alloy_silver.png)
    if (isAlloyTube && detailLod) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.0, baseH * 0.007);
      ctx.beginPath();
      ctx.moveTo(stayTopX * 0.85, stayTopY + baseH * 0.006);
      ctx.quadraticCurveTo(stayBotX * 1.25, stayTopY + (stayBotY - stayTopY) * 0.55, stayBotX * 0.92 + leanPx * 0.3, stayBotY - baseH * 0.02);
      ctx.stroke();
    }

    // 5f. Hard-Edged Anime Cel Specular Highlights on Frame Tubes (Glossy / Matte / Chameleon)
    if (paintFinish === 'glossy' || paintFinish === 'chameleon') {
      const shimmer = 0.72 + 0.28 * Math.sin(cadencePhase * 0.7 + leanRad * 5);
      const specColor = isNight
        ? `rgba(254, 240, 138, ${(0.82 * shimmer).toFixed(2)})`
        : isSunset
          ? `rgba(255, 237, 213, ${(0.88 * shimmer).toFixed(2)})`
          : `rgba(255, 255, 255, ${(0.92 * shimmer).toFixed(2)})`;
      ctx.strokeStyle = specColor;
      ctx.lineWidth = Math.max(1.0, baseH * (paintFinish === 'chameleon' ? 0.01 : 0.008));
      ctx.beginPath();
      ctx.moveTo(-stayTopX * 0.96, stayTopY + baseH * 0.012);
      ctx.lineTo(-stayBotX * 0.76 + leanPx * 0.22, stayBotY - baseH * 0.055);
      ctx.moveTo(stayTopX * 0.96, stayTopY + baseH * 0.012);
      ctx.lineTo(stayBotX * 0.76 + leanPx * 0.22, stayBotY - baseH * 0.055);
      ctx.stroke();
    } else {
      // Matte satin rim light + subtle carbon weave ticks
      ctx.strokeStyle = isSunset ? 'rgba(253, 186, 116, 0.34)' : 'rgba(226, 232, 240, 0.3)';
      ctx.lineWidth = Math.max(0.9, baseH * 0.006);
      ctx.beginPath();
      ctx.moveTo(-stayTopX * 0.95, stayTopY + baseH * 0.018);
      ctx.lineTo(-stayBotX * 0.68 + leanPx * 0.2, stayBotY - baseH * 0.068);
      ctx.stroke();
    }

    // 5g. Machined Thru-Axle Dropout End-Caps (Anodized Gold on Aero Legend, Stealth Gunmetal/Silver on Standard)
    const capR = Math.max(1.8, baseH * 0.013);
    ctx.fillStyle = isAeroLegend ? '#facc15' : isAlloyTube ? '#e2e8f0' : '#475569';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.0, baseH * 0.007);
    ctx.beginPath();
    ctx.arc(-stayBotX + leanPx * 0.3, stayBotY, capR, 0, Math.PI * 2);
    ctx.arc(stayBotX + leanPx * 0.3, stayBotY, capR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 5h. Cel-Shaded Modern Racing Saddle (tucked cleanly beneath rider's shorts)
    if (baseH >= 28) {
      const sadW = Math.max(8.0, baseH * 0.092);
      const sadH = Math.max(3.6, baseH * 0.032);
      const sadY = seatpostTopY - sadH * 0.45;
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1.3, baseH * 0.01);
      ctx.beginPath();
      ctx.moveTo(-sadW * 0.5, sadY + sadH * 0.25);
      ctx.quadraticCurveTo(0, sadY - sadH * 0.55, sadW * 0.5, sadY + sadH * 0.25);
      ctx.quadraticCurveTo(sadW * 0.35, sadY + sadH * 0.85, 0, sadY + sadH * 0.55);
      ctx.quadraticCurveTo(-sadW * 0.35, sadY + sadH * 0.85, -sadW * 0.5, sadY + sadH * 0.25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crisp upper saddle cel highlight + subtle trim accent
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = Math.max(0.9, baseH * 0.006);
      ctx.beginPath();
      ctx.moveTo(-sadW * 0.34, sadY + sadH * 0.08);
      ctx.quadraticCurveTo(0, sadY - sadH * 0.24, sadW * 0.34, sadY + sadH * 0.08);
      ctx.stroke();
      ctx.fillStyle = accentHex;
      ctx.fillRect(-sadW * 0.14, sadY + sadH * 0.28, sadW * 0.28, Math.max(1.1, sadH * 0.16));
    }

    // -------------------------------------------------------------------------
    // 6. EQUIPPED TAIWANESE LOCAL-THEMED STICKERS ON REAR FRAME
    // -------------------------------------------------------------------------
    if (bikeStickers && detailLod) {
      const scaleMult = { sm: 0.82, md: 1.0, lg: 1.2 } as const;
      const baseStickerR = Math.max(4.6, baseH * 0.034);
      if (bikeStickers.seat_tube?.stickerId && bikeStickers.seat_tube.stickerId !== 'none') {
        drawStickerCanvas(
          ctx,
          bikeStickers.seat_tube.stickerId,
          0,
          stayTopY + baseH * 0.006,
          baseStickerR * (scaleMult[bikeStickers.seat_tube.scale] ?? 1),
          bikeStickers.seat_tube.flipX,
        );
      }
      if (bikeStickers.top_tube?.stickerId && bikeStickers.top_tube.stickerId !== 'none') {
        drawStickerCanvas(
          ctx,
          bikeStickers.top_tube.stickerId,
          -stayTopX - (stayBotX - stayTopX) * 0.42 + leanPx * 0.12,
          stayTopY + (stayBotY - stayTopY) * 0.42,
          baseStickerR * 0.84 * (scaleMult[bikeStickers.top_tube.scale] ?? 1),
          bikeStickers.top_tube.flipX,
        );
      }
      if (bikeStickers.down_tube?.stickerId && bikeStickers.down_tube.stickerId !== 'none') {
        drawStickerCanvas(
          ctx,
          bikeStickers.down_tube.stickerId,
          stayTopX + (stayBotX - stayTopX) * 0.42 + leanPx * 0.12,
          stayTopY + (stayBotY - stayTopY) * 0.42,
          baseStickerR * 0.84 * (scaleMult[bikeStickers.down_tube.scale] ?? 1),
          bikeStickers.down_tube.flipX,
        );
      }
    }

    // -------------------------------------------------------------------------
    // 7. AERO LEGEND FLAGSHIP SPRINT SHEEN (sweeps cleanly across frame when sprinting)
    // -------------------------------------------------------------------------
    if (isAeroLegend && isIntenseSprint && detailLod) {
      const sheenT = (nowSec * 2.4) % 1;
      const sy = stayTopY + sheenT * (stayBotY - stayTopY);
      ctx.strokeStyle = 'rgba(224, 252, 255, 0.9)';
      ctx.lineWidth = Math.max(1.8, baseH * 0.014);
      ctx.beginPath();
      ctx.moveTo(-stayBotX * 0.92, sy);
      ctx.lineTo(stayBotX * 0.92, sy - baseH * 0.02);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Taiwanese Roadside Architectural Scenery (牌樓、鐵皮屋商街、廟宇、山林木屋咖啡廳)
  private drawArchitecturalSceneryProp(
    kind: 'temple_archway' | 'roadside_shops' | 'taiwan_temple' | 'mountain_cafe',
    cx: number,
    groundY: number,
    roadScale: number,
    side: -1 | 1,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    propScale: number,
    clipY: number,
  ): void {
    const cfgMap: Record<
      'temple_archway' | 'roadside_shops' | 'taiwan_temple' | 'mountain_cafe',
      {
        key: string;
        heightMult: number;
        groundFrac: number;
        flipOnLeft: boolean;
        edgeInset: number;
        shadowRxFrac: number;
        shadowRyFrac: number;
        nightGlow?: { u: number; v: number; rx: number; ry: number; color: string };
      }
    > = {
      temple_archway: {
        key: 'prop_temple_archway',
        heightMult: 2.02,
        groundFrac: 0.92,
        flipOnLeft: true,
        edgeInset: 0.055,
        shadowRxFrac: 0.45,
        shadowRyFrac: 0.036,
        nightGlow: { u: 0.5, v: 0.52, rx: 0.34, ry: 0.22, color: '255, 214, 130' },
      },
      roadside_shops: {
        key: 'prop_roadside_shops',
        heightMult: 1.56,
        groundFrac: 0.875,
        flipOnLeft: true,
        edgeInset: 0.045,
        shadowRxFrac: 0.48,
        shadowRyFrac: 0.038,
        nightGlow: { u: 0.46, v: 0.64, rx: 0.34, ry: 0.18, color: '255, 232, 168' },
      },
      taiwan_temple: {
        key: 'prop_taiwan_temple',
        heightMult: 1.84,
        groundFrac: 0.885,
        flipOnLeft: true,
        edgeInset: 0.055,
        shadowRxFrac: 0.46,
        shadowRyFrac: 0.038,
        nightGlow: { u: 0.5, v: 0.48, rx: 0.32, ry: 0.22, color: '255, 190, 110' },
      },
      mountain_cafe: {
        key: 'prop_mountain_cafe',
        heightMult: 1.64,
        groundFrac: 0.88,
        flipOnLeft: false, // unflipped faces down-right, so flip on RIGHT side to face the road
        edgeInset: 0.055,
        shadowRxFrac: 0.46,
        shadowRyFrac: 0.038,
        nightGlow: { u: 0.52, v: 0.52, rx: 0.34, ry: 0.22, color: '255, 224, 150' },
      },
    };

    const cfg = cfgMap[kind];
    const spriteH = roadScale * cfg.heightMult * propScale;
    if (spriteH < 14 || groundY - spriteH * 1.15 > clipY) return;

    const src = this.getSceneryPropSource(cfg.key, atmos, fogFactor);
    if (!src) return;
    const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
    const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
    if (sw <= 0 || sh <= 0) return;

    const ctx = this.ctx;
    const isNight = atmos.isNight;
    const dir = side === -1 ? -1 : 1;
    const spriteW = spriteH * (sw / sh);
    const flipX = cfg.flipOnLeft ? side === -1 : side === 1;
    const edgeFracX = side === 1 ? cfg.edgeInset : 1 - cfg.edgeInset;
    const drawX = cx + dir * roadScale * 0.05 - spriteW * edgeFracX;
    const drawY = groundY - spriteH * cfg.groundFrac;
    const centerX = drawX + spriteW * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    // Soft dark contact shadow + tight foundation AO directly beneath building base
    if (groundY < clipY) {
      this.drawPropContactShadow(
        centerX,
        groundY + spriteH * 0.01,
        spriteW * cfg.shadowRxFrac,
        Math.max(2.6, spriteH * cfg.shadowRyFrac),
        clipY,
        atmos,
        fogFactor,
        1.32,
      );
      const aoAlpha = (isNight ? 0.5 : atmos.isSunset ? 0.34 : 0.28) * (1 - fogFactor * 0.8);
      if (aoAlpha > 0.03) {
        const aoH = Math.max(1.8, spriteH * 0.02);
        ctx.fillStyle = isNight
          ? `rgba(2, 6, 20, ${aoAlpha.toFixed(3)})`
          : `rgba(15, 23, 42, ${aoAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(centerX, groundY + aoH * 0.2, spriteW * 0.44, aoH, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    this.drawClippedSprite(src, drawX, drawY, spriteW, spriteH, clipY, flipX);

    // Warm lantern / café / shopfront light spill at sunset, night & dawn
    if (cfg.nightGlow && (atmos.lampsOn || atmos.isDawn) && roadScale >= 18) {
      const glowBoost = isNight ? 0.95 : atmos.isSunset ? 0.46 : 0.22;
      const glowU = flipX ? 1 - cfg.nightGlow.u : cfg.nightGlow.u;
      const gx = drawX + spriteW * glowU;
      const gy = drawY + spriteH * cfg.nightGlow.v;
      const rx = spriteW * cfg.nightGlow.rx;
      const ry = spriteH * cfg.nightGlow.ry;
      const spill = ctx.createRadialGradient(gx, gy, rx * 0.1, gx, gy, rx);
      spill.addColorStop(0, `rgba(${cfg.nightGlow.color}, ${(0.30 * glowBoost).toFixed(3)})`);
      spill.addColorStop(0.6, `rgba(${cfg.nightGlow.color}, ${(0.11 * glowBoost).toFixed(3)})`);
      spill.addColorStop(1, `rgba(${cfg.nightGlow.color}, 0)`);
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.ellipse(gx, gy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Renders iconic Taiwanese roadside photo landmarks & scenic observation decks
   * (武嶺觀景台, 風櫃嘴涼亭, 八卦山/鳳山寺景觀台, 海岸燈塔觀景台, 日月潭九蛙觀景台, 中寮山香菇亭)
   * with grounded contact shadows, dynamic time-of-day lighting/fog, night glow, and floating check-in marker.
   */
  private drawPhotoLandmarkProp(
    kind: PhotoLandmarkKind,
    cx: number,
    groundY: number,
    roadScale: number,
    side: -1 | 1,
    label: string,
    checkedIn: boolean,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    propScale: number,
    nowSec: number,
    clipY: number,
  ): void {
    const cfgMap: Record<
      PhotoLandmarkKind,
      {
        key: string;
        heightMult: number;
        groundFrac: number;
        flipOnLeft: boolean;
        edgeInset: number;
        shadowRxFrac: number;
        shadowRyFrac: number;
        nightGlow: { u: number; v: number; rx: number; ry: number; color: string };
        isLighthouse?: boolean;
      }
    > = {
      photo_wuling_deck: {
        key: 'landmark_wuling_deck',
        heightMult: 1.92,
        groundFrac: 0.90,
        flipOnLeft: false,
        edgeInset: 0.05,
        shadowRxFrac: 0.48,
        shadowRyFrac: 0.038,
        nightGlow: { u: 0.46, v: 0.46, rx: 0.34, ry: 0.22, color: '255, 224, 152' },
      },
      photo_fengguizui_deck: {
        key: 'landmark_fengguizui_pavilion',
        heightMult: 2.08,
        groundFrac: 0.90,
        flipOnLeft: false,
        edgeInset: 0.05,
        shadowRxFrac: 0.48,
        shadowRyFrac: 0.038,
        nightGlow: { u: 0.56, v: 0.42, rx: 0.34, ry: 0.22, color: '255, 214, 138' },
      },
      photo_baguashan_deck: {
        key: 'landmark_baguashan_deck',
        heightMult: 2.04,
        groundFrac: 0.90,
        flipOnLeft: true,
        edgeInset: 0.05,
        shadowRxFrac: 0.49,
        shadowRyFrac: 0.038,
        nightGlow: { u: 0.44, v: 0.44, rx: 0.34, ry: 0.22, color: '255, 206, 120' },
      },
      photo_coastal_lighthouse: {
        key: 'landmark_coastal_lighthouse',
        heightMult: 2.28,
        groundFrac: 0.91,
        flipOnLeft: true,
        edgeInset: 0.05,
        shadowRxFrac: 0.46,
        shadowRyFrac: 0.036,
        nightGlow: { u: 0.36, v: 0.16, rx: 0.38, ry: 0.24, color: '255, 246, 178' },
        isLighthouse: true,
      },
      photo_sunmoon_deck: {
        key: 'landmark_sunmoon_viewpoint',
        heightMult: 1.98,
        groundFrac: 0.90,
        flipOnLeft: false,
        edgeInset: 0.05,
        shadowRxFrac: 0.48,
        shadowRyFrac: 0.038,
        nightGlow: { u: 0.42, v: 0.52, rx: 0.34, ry: 0.22, color: '255, 218, 140' },
      },
      photo_mushroom_pavilion: {
        key: 'landmark_mushroom_pavilion',
        heightMult: 2.06,
        groundFrac: 0.90,
        flipOnLeft: true,
        edgeInset: 0.05,
        shadowRxFrac: 0.48,
        shadowRyFrac: 0.038,
        nightGlow: { u: 0.5, v: 0.48, rx: 0.34, ry: 0.22, color: '255, 218, 138' },
      },
    };

    const cfg = cfgMap[kind];
    const spriteH = roadScale * cfg.heightMult * propScale;
    if (spriteH < 14 || groundY - spriteH * 1.2 > clipY) return;

    const src = this.getSceneryPropSource(cfg.key, atmos, fogFactor);
    if (!src) return;
    const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
    const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
    if (sw <= 0 || sh <= 0) return;

    const ctx = this.ctx;
    const isNight = atmos.isNight;
    const dir = side === -1 ? -1 : 1;
    const spriteW = spriteH * (sw / sh);
    const flipX = cfg.flipOnLeft ? side === -1 : side === 1;
    const edgeFracX = side === 1 ? cfg.edgeInset : 1 - cfg.edgeInset;
    const drawX = cx + dir * roadScale * 0.06 - spriteW * edgeFracX;
    const drawY = groundY - spriteH * cfg.groundFrac;
    const centerX = drawX + spriteW * 0.5;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    // 1. Soft dark contact shadow + tight foundation AO directly beneath observation deck
    if (groundY < clipY) {
      this.drawPropContactShadow(
        centerX,
        groundY + spriteH * 0.012,
        spriteW * cfg.shadowRxFrac,
        Math.max(2.8, spriteH * cfg.shadowRyFrac),
        clipY,
        atmos,
        fogFactor,
        1.35,
      );
      const aoAlpha = (isNight ? 0.52 : atmos.isSunset ? 0.35 : 0.28) * (1 - fogFactor * 0.8);
      if (aoAlpha > 0.03) {
        const aoH = Math.max(2.0, spriteH * 0.022);
        ctx.fillStyle = isNight
          ? `rgba(2, 6, 20, ${aoAlpha.toFixed(3)})`
          : `rgba(15, 23, 42, ${aoAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(centerX, groundY + aoH * 0.2, spriteW * 0.45, aoH, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Crisp cel-shaded landmark sprite
    this.drawClippedSprite(src, drawX, drawY, spriteW, spriteH, clipY, flipX);

    // 3. Rotating coastal lighthouse beacon beam or warm scenic lantern glow
    if (cfg.isLighthouse && roadScale >= 18) {
      const glowU = flipX ? 1 - cfg.nightGlow.u : cfg.nightGlow.u;
      const lx = drawX + spriteW * glowU;
      const ly = drawY + spriteH * cfg.nightGlow.v;
      const beamAlpha = isNight ? 0.34 : atmos.isSunset ? 0.2 : 0.1;
      const sweep = Math.sin(nowSec * 1.7) * 0.45;
      const beamLen = spriteW * 0.85;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(sweep);
      const beamGrad = ctx.createLinearGradient(0, 0, -dir * beamLen, 0);
      beamGrad.addColorStop(0, `rgba(255, 250, 195, ${beamAlpha.toFixed(3)})`);
      beamGrad.addColorStop(1, 'rgba(255, 250, 195, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-dir * beamLen, -beamLen * 0.16);
      ctx.lineTo(-dir * beamLen, beamLen * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if ((atmos.lampsOn || atmos.isDawn) && roadScale >= 18) {
      const glowBoost = isNight ? 0.95 : atmos.isSunset ? 0.48 : 0.24;
      const glowU = flipX ? 1 - cfg.nightGlow.u : cfg.nightGlow.u;
      const gx = drawX + spriteW * glowU;
      const gy = drawY + spriteH * cfg.nightGlow.v;
      const rx = spriteW * cfg.nightGlow.rx;
      const ry = spriteH * cfg.nightGlow.ry;
      const spill = ctx.createRadialGradient(gx, gy, rx * 0.1, gx, gy, rx);
      spill.addColorStop(0, `rgba(${cfg.nightGlow.color}, ${(0.34 * glowBoost).toFixed(3)})`);
      spill.addColorStop(0.6, `rgba(${cfg.nightGlow.color}, ${(0.12 * glowBoost).toFixed(3)})`);
      spill.addColorStop(1, `rgba(${cfg.nightGlow.color}, 0)`);
      ctx.fillStyle = spill;
      ctx.beginPath();
      ctx.ellipse(gx, gy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Cheerful floating photo check-in marker above the landmark (visible at mid-distance so player spots it!)
    if (roadScale >= 24 && roadScale <= 240 && fogFactor < 0.62) {
      const bob = Math.sin(nowSec * 4.2) * Math.max(2, roadScale * 0.04);
      const badgeY = drawY - Math.max(10, spriteH * 0.08) + bob;
      if (badgeY > 42 && badgeY < clipY - 12) {
        const fontPx = Math.max(11, Math.min(16, Math.round(roadScale * 0.15)));
        const tagText = checkedIn ? `✅ ${label}` : `📸 ${label}`;
        ctx.font = `900 ${fontPx}px "Noto Sans TC", "PingFang TC", sans-serif`;
        const textW = ctx.measureText(tagText).width;
        const padX = Math.max(8, fontPx * 0.65);
        const pillW = textW + padX * 2;
        const pillH = fontPx + 10;
        const pillX = centerX - pillW * 0.5;
        const pillY = badgeY - pillH * 0.5;

        ctx.fillStyle = checkedIn ? 'rgba(16, 185, 129, 0.92)' : 'rgba(255, 251, 235, 0.95)';
        ctx.strokeStyle = checkedIn ? '#064e3b' : '#1e293b';
        ctx.lineWidth = Math.max(1.8, fontPx * 0.14);
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, pillH, pillH * 0.5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = checkedIn ? '#ffffff' : '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tagText, centerX, badgeY + 0.5);
      }
    }

    ctx.restore();
  }

  /**
   * Brief, cheerful, non-intrusive camera-shutter flash + viewfinder corner brackets +
   * floating Traditional Chinese photo check-in toast when riding past a landmark.
   */
  private drawPhotoCheckInOverlay(fx: PhotoCheckInFx): void {
    const ctx = this.ctx;
    const elapsed = Math.max(0, fx.maxTimer - fx.timer);
    const remain = Math.max(0, fx.timer);

    ctx.save();

    // 1. Brief subtle camera-shutter flash (0 -> 0.24s)
    if (elapsed < 0.24) {
      const flashAlpha = Math.sin((elapsed / 0.24) * Math.PI) * 0.22;
      if (flashAlpha > 0.005) {
        ctx.fillStyle = `rgba(255, 253, 245, ${flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, this.width, this.height);
      }
    }

    // 2. Crisp camera viewfinder corner brackets (0 -> 0.72s)
    if (elapsed < 0.72) {
      const bracketAlpha = Math.min(1, elapsed / 0.08) * Math.max(0, 1 - Math.max(0, elapsed - 0.34) / 0.38);
      if (bracketAlpha > 0.02) {
        const inset = Math.max(24, Math.min(this.width, this.height) * 0.065);
        const arm = Math.max(20, Math.min(this.width, this.height) * 0.055);
        ctx.strokeStyle = `rgba(255, 255, 255, ${(bracketAlpha * 0.85).toFixed(3)})`;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';

        const corners: Array<[number, number, number, number]> = [
          [inset, inset, 1, 1],
          [this.width - inset, inset, -1, 1],
          [inset, this.height - inset, 1, -1],
          [this.width - inset, this.height - inset, -1, -1],
        ];
        for (const [cx, cy, dx, dy] of corners) {
          ctx.beginPath();
          ctx.moveTo(cx + dx * arm, cy);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx, cy + dy * arm);
          ctx.stroke();
        }
      }
    }

    // 3. Floating Traditional Chinese polaroid-badge check-in toast (cleanly below top HUD bar)
    const enterT = Math.min(1, elapsed / 0.2);
    const exitT = Math.min(1, remain / 0.38);
    const toastAlpha = Math.min(enterT, exitT);
    if (toastAlpha > 0.02) {
      const slideOffset = (1 - enterT) * -14 + (1 - exitT) * -10;
      const isCompact = this.width < 600;
      const toastY = Math.max(isCompact ? 116 : 206, this.height * 0.285) + slideOffset;
      const titleFontPx = isCompact ? 15 : 18;
      const subFontPx = isCompact ? 11.5 : 13;
      const titleText = `📸 打卡成功！${fx.name}`;
      const subText = `${fx.subLabel} ｜ +🪙${fx.coinReward}  +體力${fx.isNewDiscovery ? '  ✨新景點' : ''}`;

      ctx.font = `900 ${titleFontPx}px "Noto Sans TC", "PingFang TC", sans-serif`;
      const titleW = ctx.measureText(titleText).width;
      ctx.font = `700 ${subFontPx}px "Noto Sans TC", "PingFang TC", sans-serif`;
      const subW = ctx.measureText(subText).width;

      const cardW = Math.min(this.width - 28, Math.max(titleW, subW) + 42);
      const cardH = isCompact ? 54 : 62;
      const cardX = (this.width - cardW) * 0.5;
      const cardY = toastY;

      ctx.globalAlpha = toastAlpha;

      // Soft drop shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath();
      ctx.roundRect(cardX + 3, cardY + 5, cardW, cardH, 16);
      ctx.fill();

      // Cheerful cream-and-sky polaroid card with dark anime ink border
      const bgGrad = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
      bgGrad.addColorStop(0, '#fffef7');
      bgGrad.addColorStop(1, '#e0f2fe');
      ctx.fillStyle = bgGrad;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 16);
      ctx.fill();
      ctx.stroke();

      // Accent top bar
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.roundRect(cardX + 3, cardY + 3, cardW - 6, 5, [12, 12, 0, 0]);
      ctx.fill();

      // Title
      ctx.fillStyle = '#0f172a';
      ctx.font = `900 ${titleFontPx}px "Noto Sans TC", "PingFang TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(titleText, this.width * 0.5, cardY + cardH * 0.40);

      // Subline with reward
      ctx.fillStyle = '#0369a1';
      ctx.font = `800 ${subFontPx}px "Noto Sans TC", "PingFang TC", sans-serif`;
      ctx.fillText(subText, this.width * 0.5, cardY + cardH * 0.74);

      // 4. Cheerful golden/sky sparkle stars bursting beside the toast (0 -> 0.85s)
      if (elapsed < 0.85) {
        const spT = elapsed / 0.85;
        const spAlpha = (1 - spT) * toastAlpha;
        const sparkles = [
          { ox: -cardW * 0.52, oy: 12, vx: -28, vy: -18, col: '#facc15', r: 7 },
          { ox: cardW * 0.52, oy: 10, vx: 30, vy: -20, col: '#38bdf8', r: 7 },
          { ox: -cardW * 0.46, oy: cardH - 8, vx: -22, vy: 14, col: '#fb7185', r: 5.5 },
          { ox: cardW * 0.46, oy: cardH - 8, vx: 22, vy: 14, col: '#facc15', r: 5.5 },
        ];
        ctx.globalAlpha = spAlpha;
        for (const s of sparkles) {
          const sx = this.width * 0.5 + s.ox + s.vx * spT;
          const sy = cardY + s.oy + s.vy * spT;
          const rr = s.r * (1 - spT * 0.35);
          ctx.fillStyle = s.col;
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (let p = 0; p < 8; p++) {
            const ang = (p * Math.PI) / 4;
            const rad = p % 2 === 0 ? rr : rr * 0.38;
            const px = sx + Math.cos(ang) * rad;
            const py = sy + Math.sin(ang) * rad;
            if (p === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  // Taiwanese 24H Convenience Store 3D/2.5D Street Scene (參考實景台式騎樓超商 + 單車架 + 貼地接觸陰影)
  private drawConvenienceStoreSign(
    cx: number,
    groundY: number,
    roadScale: number,
    side: -1 | 1,
    label: string,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    propScale: number,
    clipY: number,
  ): void {
    const isNight = atmos.isNight;
    const h = roadScale * 1.24 * propScale;
    if (h < 12 || groundY - h * 2.25 > clipY) return;
    const ctx = this.ctx;

    const storeRes = this.getConvenienceStoreSource(atmos, fogFactor);
    if (storeRes) {
      const { src, isV2 } = storeRes;
      const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
      const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
      if (sw > 0 && sh > 0) {
        const dir = side === -1 ? -1 : 1;
        const spriteH = roadScale * (isV2 ? 1.52 : 2.15) * propScale;
        const spriteW = spriteH * (sw / sh);
        // Front awning & bike rack face down-left: UNFLIPPED on RIGHT side (side === 1), FLIPPED on LEFT side (side === -1)
        const flipX = side === -1;
        const edgeFracX = side === 1 ? (isV2 ? 0.045 : 0.032) : (isV2 ? 0.955 : 0.968);
        const drawX = cx + dir * roadScale * 0.05 - spriteW * edgeFracX;
        const drawY = groundY - spriteH * (isV2 ? 0.90 : 0.955);
        const storeCenterX = drawX + spriteW * 0.5;

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, this.width, clipY);
        ctx.clip();

        // Grounded dark semi-transparent contact shadow hugging the entire building foundation
        if (groundY < clipY) {
          this.drawPropContactShadow(
            storeCenterX,
            groundY + spriteH * 0.01,
            spriteW * 0.47,
            Math.max(2.6, spriteH * 0.036),
            clipY,
            atmos,
            fogFactor,
            1.35,
          );
          const aoAlpha = (isNight ? 0.52 : atmos.isSunset ? 0.34 : 0.30) * (1 - fogFactor * 0.8);
          if (aoAlpha > 0.03) {
            const baseLeftX = drawX + spriteW * 0.04;
            const baseRightX = drawX + spriteW * 0.96;
            const aoH = Math.max(1.8, spriteH * 0.02);
            ctx.fillStyle = isNight
              ? `rgba(2, 6, 20, ${aoAlpha.toFixed(3)})`
              : `rgba(15, 23, 42, ${aoAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(
              (baseLeftX + baseRightX) * 0.5,
              groundY + aoH * 0.2,
              (baseRightX - baseLeftX) * 0.48,
              aoH,
              0,
              0,
              Math.PI * 2,
            );
            ctx.fill();
          }
        }

        // Draw the cel-shaded anime Taiwanese convenience store building cleanly grounded
        this.drawClippedSprite(src, drawX, drawY, spriteW, spriteH, clipY, flipX);

        // Crisp unflipped Traditional Chinese "24H 補給" badge aligned cleanly inside the white fascia center plaque
        if (roadScale >= 38 && fogFactor < 0.72) {
          const badgeU = isV2 ? (side === 1 ? 0.478 : 0.522) : (side === 1 ? 0.310 : 0.690);
          const badgeV = isV2 ? 0.258 : 0.632;
          const bx = drawX + spriteW * badgeU;
          const by = drawY + spriteH * badgeV;
          if (by < clipY - 4) {
            const fontPx = Math.max(6.5, Math.min(15, spriteH * (isV2 ? 0.024 : 0.0185)));
            const tagText = label || '24H 補給';
            ctx.save();
            ctx.translate(bx, by);
            ctx.rotate(side * (isV2 ? 0.13 : 0.105));
            ctx.font = `900 ${fontPx.toFixed(1)}px "Noto Sans TC", "PingFang TC", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const pillW = fontPx * 3.45;
            const pillH = fontPx * 1.18;
            ctx.fillStyle = isNight
              ? 'rgba(255, 251, 235, 0.94)'
              : this.blendHexWithAtmosphere('#ffffff', atmos, fogFactor * 0.65);
            ctx.fillRect(-pillW * 0.5, -pillH * 0.5, pillW, pillH);
            ctx.fillStyle = this.blendHexWithAtmosphere('#047857', atmos, fogFactor * 0.55);
            ctx.fillText(tagText, 0, 0.5);
            ctx.restore();
          }
        }

        // Warm glowing interior storefront & sidewalk light spill at sunset/night/dawn
        if ((atmos.lampsOn || atmos.isDawn) && roadScale >= 18) {
          const glowBoost = isNight ? 1.0 : atmos.isSunset ? 0.52 : 0.28;
          const storeFrontU = isV2 ? (side === 1 ? 0.45 : 0.55) : (side === 1 ? 0.29 : 0.71);
          const glowX = drawX + spriteW * storeFrontU;
          const glowY = drawY + spriteH * (isV2 ? 0.60 : 0.80);
          const spill = ctx.createRadialGradient(glowX, glowY, spriteW * 0.03, glowX, glowY, spriteW * 0.30);
          spill.addColorStop(0, `rgba(255, 244, 186, ${(0.36 * glowBoost).toFixed(3)})`);
          spill.addColorStop(0.55, `rgba(254, 240, 138, ${(0.15 * glowBoost).toFixed(3)})`);
          spill.addColorStop(1, 'rgba(254, 240, 138, 0)');
          ctx.fillStyle = spill;
          ctx.beginPath();
          ctx.ellipse(glowX, glowY, spriteW * 0.30, spriteH * 0.22, 0, 0, Math.PI * 2);
          ctx.fill();

          if (isNight && groundY < clipY) {
            const poolY = groundY + spriteH * 0.012;
            const pool = ctx.createRadialGradient(glowX, poolY, spriteW * 0.02, glowX, poolY, spriteW * 0.26);
            pool.addColorStop(0, 'rgba(255, 247, 194, 0.32)');
            pool.addColorStop(0.6, 'rgba(254, 240, 138, 0.11)');
            pool.addColorStop(1, 'rgba(254, 240, 138, 0)');
            ctx.fillStyle = pool;
            ctx.beginPath();
            ctx.ellipse(glowX, poolY, spriteW * 0.26, Math.max(3, spriteH * 0.04), 0, 0, Math.PI * 2);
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

  // Sagging Overhead Power Lines connecting consecutive Taiwanese Utility Poles
  private drawPowerLines(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    minScale: number,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    if (minScale < 12) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const sag = Math.max(6, Math.abs(x2 - x1) * 0.08 + minScale * 0.08);
    ctx.globalAlpha = Math.max(0.18, 0.62 * (1 - fogFactor * 0.72));
    ctx.strokeStyle = this.blendHexWithAtmosphere('#2b3846', atmos, fogFactor * 0.85);
    ctx.lineWidth = Math.max(0.9, Math.min(2.0, minScale * 0.0075));

    for (const dy of [-minScale * 0.055, 0, minScale * 0.065]) {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5 + sag + dy;
      ctx.beginPath();
      ctx.moveTo(x1, y1 + dy * 0.8);
      ctx.quadraticCurveTo(mx, my, x2, y2 + dy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Taiwanese Concrete Utility Pole (宮崎駿/新海誠手繪風電線桿) with cross-arms, transformer, hazard band & streetlamp
  private drawUtilityPole(
    cx: number,
    groundY: number,
    roadScale: number,
    side: -1 | 1,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const h = roadScale * 1.76;
    if (h < 18 || groundY - h > clipY) return;
    const lampOn = atmos.lampsOn;
    const ctx = this.ctx;
    const armDir = -side;

    const drawStreetlightGlow = (lampX: number, lampY: number) => {
      if (!lampOn) return;
      const lampStrength = atmos.isNight ? 1.0 : 0.62;
      const glowR = Math.max(12, h * 0.44);
      const glow = ctx.createRadialGradient(lampX, lampY, 2, lampX, lampY, glowR);
      glow.addColorStop(0, `rgba(255, 250, 205, ${(0.94 * lampStrength).toFixed(3)})`);
      glow.addColorStop(0.35, `rgba(253, 210, 86, ${(0.44 * lampStrength).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lampX, lampY, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Warm elliptical light pool cast onto the shoulder & road edge below
      if (groundY < clipY && fogFactor < 0.72) {
        const poolX = lampX + armDir * roadScale * 0.12;
        const poolRx = Math.max(10, roadScale * 0.56);
        const poolRy = Math.max(3, roadScale * 0.11);
        const poolGrad = ctx.createRadialGradient(poolX, groundY, 2, poolX, groundY, poolRx);
        poolGrad.addColorStop(0, `rgba(254, 232, 138, ${(0.3 * lampStrength * (1 - fogFactor)).toFixed(3)})`);
        poolGrad.addColorStop(1, 'rgba(254, 232, 138, 0)');
        ctx.save();
        ctx.translate(poolX, groundY);
        ctx.scale(1, poolRy / Math.max(1, poolRx));
        ctx.fillStyle = poolGrad;
        ctx.beginPath();
        ctx.arc(0, 0, poolRx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    const src = this.getFoliageSource('prop_utility_pole', atmos.mode);
    if (src) {
      const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
      const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
      if (sw > 0 && sh > 0) {
        const w = h * (sw / sh);
        const flipX = side === 1;
        // Measured pole shaft base center in trimmed prop_utility_pole.png is x = 0.309
        const baseAnchorFrac = flipX ? 1 - 0.309 : 0.309;
        const drawX = cx - w * baseAnchorFrac;
        const drawY = groundY - h + h * 0.014;

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, this.width, clipY);
        ctx.clip();

        this.drawClippedSprite(src, drawX, drawY, w, h, clipY, flipX);

        if (lampOn) {
          const lampX = drawX + w * (flipX ? 1 - 0.89 : 0.89);
          const lampY = drawY + h * 0.175;
          drawStreetlightGlow(lampX, lampY);
        }

        ctx.restore();
        return;
      }
    }

    // Painterly cylindrical fallback while sprite loads
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const f = fogFactor * 0.78;
    const pw = Math.max(2.6, h * 0.042);
    const poleStroke = this.blendHexWithAtmosphere('#2b3642', atmos, f);
    const armFill = this.blendHexWithAtmosphere(atmos.isNight ? '#475569' : '#64748b', atmos, f);

    // Tapered cylindrical concrete pole with warm sunlit left edge & cool shadow right edge
    const poleGrad = ctx.createLinearGradient(cx - pw * 0.6, groundY, cx + pw * 0.6, groundY);
    poleGrad.addColorStop(0, this.blendHexWithAtmosphere('#e2ddd0', atmos, f));
    poleGrad.addColorStop(0.4, this.blendHexWithAtmosphere('#b8bebc', atmos, f));
    poleGrad.addColorStop(1, this.blendHexWithAtmosphere('#73808c', atmos, f));
    ctx.fillStyle = poleGrad;
    ctx.strokeStyle = poleStroke;
    ctx.lineWidth = Math.max(1, h * 0.01);
    ctx.beginPath();
    ctx.moveTo(cx - pw * 0.42, groundY - h);
    ctx.lineTo(cx + pw * 0.42, groundY - h);
    ctx.lineTo(cx + pw * 0.56, groundY);
    ctx.lineTo(cx - pw * 0.56, groundY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Weathered Taiwanese yellow/black diagonal hazard band near base
    const bandH = h * 0.22;
    const bandY = groundY - bandH - h * 0.06;
    const bandGrad = ctx.createLinearGradient(cx - pw * 0.58, bandY, cx + pw * 0.58, bandY);
    bandGrad.addColorStop(0, this.blendHexWithAtmosphere('#f4d04e', atmos, f));
    bandGrad.addColorStop(0.55, this.blendHexWithAtmosphere('#d9a624', atmos, f));
    bandGrad.addColorStop(1, this.blendHexWithAtmosphere('#9c7316', atmos, f));
    ctx.fillStyle = bandGrad;
    ctx.fillRect(cx - pw * 0.56, bandY, pw * 1.12, bandH);
    ctx.fillStyle = poleStroke;
    for (let s = 0; s < 3; s++) {
      ctx.fillRect(cx - pw * 0.56, bandY + s * (bandH / 3), pw * 1.12, bandH * 0.14);
    }

    // Horizontal steel cross-arms with ceramic insulators
    const armW = h * 0.26;
    const armH = Math.max(1.8, pw * 0.5);
    const insulatorFill = this.blendHexWithAtmosphere('#e6ebe6', atmos, f);
    ctx.fillStyle = armFill;
    for (const frac of [0.92, 0.84]) {
      const ay = groundY - h * frac;
      ctx.fillRect(cx - armW / 2, ay, armW, armH);
      ctx.fillStyle = insulatorFill;
      ctx.fillRect(cx - armW * 0.44, ay - armH * 0.7, armH * 0.7, armH * 0.7);
      ctx.fillRect(cx + armW * 0.44 - armH * 0.7, ay - armH * 0.7, armH * 0.7, armH * 0.7);
      ctx.fillStyle = armFill;
    }

    // Curved streetlamp arm reaching toward the road
    const lampX = cx + armDir * h * 0.24;
    const lampY = groundY - h * 0.9;
    ctx.strokeStyle = armFill;
    ctx.lineWidth = Math.max(1.4, pw * 0.42);
    ctx.beginPath();
    ctx.moveTo(cx, groundY - h * 0.84);
    ctx.quadraticCurveTo(cx + armDir * h * 0.12, groundY - h * 0.96, lampX, lampY);
    ctx.stroke();

    drawStreetlightGlow(lampX, lampY);

    ctx.fillStyle = lampOn ? '#fef9c3' : this.blendHexWithAtmosphere('#94a3b8', atmos, f);
    ctx.beginPath();
    ctx.ellipse(lampX, lampY, Math.max(2.5, pw * 0.85), Math.max(1.5, pw * 0.42), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Taiwanese Orange-Hooded Convex Road Mirror (宮崎駿手繪風轉彎反射鏡) on yellow/black striped pole
  private drawConvexMirror(
    cx: number,
    groundY: number,
    roadScale: number,
    side: -1 | 1,
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const h = roadScale * 0.92;
    if (h < 12 || groundY - h > clipY) return;
    const ctx = this.ctx;
    const isNight = atmos.isNight;

    const src = this.getFoliageSource('prop_convex_mirror', atmos.mode);
    if (src) {
      const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
      const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
      if (sw > 0 && sh > 0) {
        const w = h * (sw / sh);
        const drawX = cx - w * 0.5;
        const drawY = groundY - h + h * 0.012;

        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, this.width, clipY);
        ctx.clip();

        // Soft grounded contact shadow beneath mirror base plate
        this.drawPropContactShadow(cx, groundY, w * 0.28, Math.max(1.8, h * 0.032), clipY, atmos, fogFactor);

        // Draw hand-painted Miyazaki-style convex mirror (flip on right side so reflected road curves naturally)
        this.drawClippedSprite(src, drawX, drawY, w, h, clipY, side === 1);

        // Subtle live specular glass glint on the convex lens during daytime when close enough
        if (!isNight && h > 42 && fogFactor < 0.55) {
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

    this.drawPropContactShadow(cx, groundY, h * 0.14, Math.max(1.8, h * 0.028), clipY, atmos, fogFactor);

    // Yellow/orange and black hazard-striped pole (matching Taiwanese mountain roads!)
    const pw = Math.max(2.4, h * 0.06);
    ctx.fillStyle = this.blendHexWithAtmosphere('#facc15', atmos, fogFactor * 0.78);
    ctx.strokeStyle = this.blendHexWithAtmosphere('#1e293b', atmos, fogFactor * 0.78);
    ctx.lineWidth = Math.max(1, h * 0.018);
    ctx.fillRect(cx - pw / 2, groundY - h * 0.78, pw, h * 0.78);
    ctx.fillStyle = this.blendHexWithAtmosphere('#1e293b', atmos, fogFactor * 0.78);
    for (let s = 0; s < 4; s++) {
      ctx.fillRect(cx - pw / 2, groundY - h * (0.16 + s * 0.16), pw, h * 0.065);
    }
    ctx.strokeRect(cx - pw / 2, groundY - h * 0.78, pw, h * 0.78);

    // Orange convex hood + glossy cel-shaded sky-and-road mirror face
    const r = Math.max(4.5, h * 0.21);
    const my = groundY - h * 0.85;
    ctx.fillStyle = this.blendHexWithAtmosphere('#ea580c', atmos, fogFactor * 0.78);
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
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
    sceneryStyle: SceneryStyle = 'route_139',
  ): void {
    const seed = (Math.imul(segIdx + 17, 2654435761) ^ (side === -1 ? 0x517cc1b7 : 0x9e3779b9)) >>> 0;
    const h = roadScale * (1.72 + ((seed % 100) / 100) * 0.42);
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

    const src = this.getFoliageSource(spriteKey, atmos.mode);
    if (src) {
      const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
      const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
      const w = h * (sw / Math.max(1, sh));
      const flipX = ((seed >>> 16) & 1) === 1;

      // Soft dark grounded contact shadow under the tree trunk & canopy
      this.drawPropContactShadow(cx, groundY, w * 0.38, Math.max(2.2, h * 0.038), clipY, atmos, fogFactor);

      const drawX = cx - w * 0.5;
      const drawY = groundY - h + h * 0.025;
      this.drawClippedSprite(src, drawX, drawY, w, h, clipY, flipX);

      // Tuck a small natural fern/grass clump around foreground tree roots for organic grounding
      if (roadScale >= 38 && groundY < clipY) {
        const rootTuftKey = (seed & 1) === 0 ? 'foliage_ferns' : 'foliage_wildflowers';
        const tuftSrc = this.getFoliageSource(rootTuftKey, atmos.mode);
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
    this.drawPropContactShadow(cx, groundY, h * 0.26, Math.max(2, h * 0.036), clipY, atmos, fogFactor);
    const trunkW = Math.max(3, h * 0.085);
    ctx.fillStyle = this.blendHexWithAtmosphere(atmos.isNight ? '#332419' : '#65462b', atmos, fogFactor * 0.78);
    ctx.fillRect(cx - trunkW * 0.5, groundY - h * 0.56, trunkW, h * 0.56);
    ctx.fillStyle = this.blendHexWithAtmosphere(atmos.isNight ? '#164e32' : '#358542', atmos, fogFactor * 0.78);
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
    atmos: SceneryAtmosphere,
  ): void {
    if (groundY - roadScale * 0.4 > clipY) return;
    const isHighAlpine = sceneryStyle === 'wuling' && segPct > 0.55;
    const drawVerge = isHighAlpine ? segIdx % 4 === 0 : segIdx % 2 === 0;
    const drawOuter = !isHighAlpine && roadScale >= 18 && segIdx % 3 === 1;
    if (!drawVerge && !drawOuter) return;

    const wildflowers = this.getFoliageSource('foliage_wildflowers', atmos.mode);
    const ferns = this.getFoliageSource('foliage_ferns', atmos.mode);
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
      // Slightly sink bottom edge so roots blend seamlessly into the grass verge
      this.drawClippedSprite(src, tx - tw * 0.5, groundY - th + th * 0.12, tw, th, clipY, flipX);
    };

    if (drawVerge) {
      if (!leftWater) {
        const hL = (Math.imul(segIdx + 31, 1597334677) ^ 0x27d4eb2d) >>> 0;
        const offL = 1.28 + ((hL % 100) / 100) * 0.26;
        const sclL = 0.22 + (((hL >>> 9) % 100) / 100) * 0.14;
        drawTuft(-1, offL, sclL, hL);
      }
      if (!rightWater) {
        const hR = (Math.imul(segIdx + 53, 2246822519) ^ 0x165667b1) >>> 0;
        const offR = 1.28 + ((hR % 100) / 100) * 0.26;
        const sclR = 0.22 + (((hR >>> 9) % 100) / 100) * 0.14;
        drawTuft(1, offR, sclR, hR);
      }
    }

    if (drawOuter) {
      if (!leftWater) {
        const hL2 = (Math.imul(segIdx + 79, 3266489917) ^ 0x85ebca6b) >>> 0;
        const offL2 = 1.9 + ((hL2 % 100) / 100) * 1.15;
        const sclL2 = 0.22 + (((hL2 >>> 10) % 100) / 100) * 0.13;
        drawTuft(-1, offL2, sclL2, hL2);
      }
      if (!rightWater) {
        const hR2 = (Math.imul(segIdx + 97, 668265263) ^ 0xc2b2ae35) >>> 0;
        const offR2 = 1.9 + ((hR2 % 100) / 100) * 1.15;
        const sclR2 = 0.22 + (((hR2 >>> 10) % 100) / 100) * 0.13;
        drawTuft(1, offR2, sclR2, hR2);
      }
    }
  }

  // Lush Realistic Overhanging Leafy Tree Canopy Framing the Upper Left & Right Corners
  private drawOverhangCanopy(playerZ: number, atmos: SceneryAtmosphere): void {
    const ctx = this.ctx;
    const sway = Math.sin(playerZ * 0.00055) * 10;
    const w = this.width;
    const h = this.height;
    const scale = Math.min(w, h) / 720;

    const canopySrc = this.getFoliageSource('canopy_overhang', atmos.mode);
    if (canopySrc) {
      // Crop tightly around the leafy branch bounds (x: 42..468, y: 198..508) in the 512x512 sprite
      const sx = 42;
      const sy = 198;
      const sw = 426;
      const sh = 310;
      const dw = 290 * scale;
      const dh = dw * (sh / sw);

      ctx.save();
      ctx.globalAlpha = atmos.isNight ? 0.9 : 0.96;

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
    ctx.fillStyle = atmos.isNight ? 'rgba(15, 52, 32, 0.72)' : 'rgba(38, 108, 48, 0.72)';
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
    atmos: SceneryAtmosphere,
    fogFactor: number,
    clipY: number,
  ): void {
    const s = roadScale * 0.28;
    if (s < 5 || groundY - s > clipY) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, clipY);
    ctx.clip();

    const bodyCol = this.blendHexWithAtmosphere(atmos.isNight ? '#475569' : '#cbd5e1', atmos, fogFactor * 0.8);
    const hiCol = this.blendHexWithAtmosphere(atmos.isNight ? '#64748b' : '#f1f5f9', atmos, fogFactor * 0.8);
    ctx.strokeStyle = this.blendHexWithAtmosphere('#1e293b', atmos, fogFactor * 0.8);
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
