import {
  buildBikePatternDefsSvg,
  getPatternFillRef,
  renderBikeSvgStickers,
  renderPatternSwatchSvg,
  renderStickerBadgeSvg,
} from './bikeCustom';
import {
  BASE_BIKE_WEIGHT_KG,
  BIKE_CATALOG,
  BRAND_DISPLAY_NAMES,
  CHARACTERS,
  DRIVETRAIN_PREVIEW_IMAGE,
  FRAME_UPGRADES,
  PAINT_COLORS,
  PAINT_FINISHES,
  PAINT_PATTERNS,
  ROUTES,
  STICKER_CATALOG,
  STICKER_SLOTS,
  WHEEL_CATALOG,
  WHEEL_UPGRADES,
  getBikeById,
  getBrandDisplayName,
  getCharacterById,
  getPaintColorById,
  getPaintFinishById,
  getPaintPatternById,
  getRouteById,
  getStickerById,
  getWheelById,
} from './data';
import { getMedalStyleMeta, renderCustomMedalSvg } from './medals';
import {
  TUNING_CONFIG,
  type CadenceZone,
  type ShiftRecommendation,
  type TuningConfig,
} from './physics';
import { buildRoadForRoute, type BuiltRoad } from './road';
import type {
  BikeBrandId,
  BikeCatalogItem,
  BikeStickersConfig,
  CharacterId,
  GameMode,
  GameScreen,
  ModalKind,
  PaintColorId,
  PaintFinishId,
  PaintPatternId,
  RaceResult,
  RiderMood,
  RouteCategory,
  RouteDef,
  SaveData,
  StickerId,
  StickerScaleId,
  StickerSlotId,
  WheelBrandId,
  WheelCatalogItem,
} from './types';

export type GearShiftAction =
  | 'rear_up'
  | 'rear_down'
  | 'front_up'
  | 'front_down'
  | 'smart_up'
  | 'smart_down';

export interface UiCallbacks {
  onStartRace: () => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectCharacter: (id: CharacterId) => void;
  onSelectRoute: (routeId: string) => void;
  onSelectLaps: (laps: number) => void;
  onOpenModal: (modal: ModalKind) => void;
  onBuyFrame: () => void;
  onBuyWheel: () => void;
  onSelectBike: (bikeId: string) => void;
  onSelectWheel: (wheelId: string) => void;
  onPreviewWheelSound: (tier: 1 | 2 | 3, pitchHz: number) => void;
  onGarageClickSfx?: (bright?: boolean) => void;
  onSelectPaintColor: (colorId: PaintColorId) => void;
  onSelectPaintFinish: (finishId: PaintFinishId) => void;
  onSelectPaintPattern: (patternId: PaintPatternId) => void;
  onSelectSticker: (slot: StickerSlotId, stickerId: StickerId) => void;
  onUpdateStickerTransform: (slot: StickerSlotId, patch: { scale?: StickerScaleId; flipX?: boolean }) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onResume: () => void;
  onQuitToTitle: () => void;
  onTouchInput: (control: 'left' | 'right' | 'sprint' | 'coast', pressed: boolean) => void;
  onUseWater: () => void;
  onUseGel: () => void;
  onShiftGear: (action: GearShiftAction) => void;
  onToggleDebug: () => void;
  onUpdateTuning: (key: keyof TuningConfig, value: number) => void;
  onResetTuning: () => void;
  onTriggerUltimate: () => void;
  onWaveParade: () => void;
  onGoToPodium: () => void;
  onPopChampagne: (clientX?: number, clientY?: number) => void;
  onCompleteTraining: (charId: CharacterId, stat: 'ftp' | 'wprime' | 'sprint', bonusCoins: number) => void;
  onTrainingTapSfx: () => void;
}

export interface HudSnapshot {
  routeName: string;
  finishLandmark: string;
  speedKmh: number;
  gradePct: number;
  elevationM: number;
  showElevation: boolean;
  ambientTempC: number;
  coldStress: number;
  coldWarningActive: boolean;
  highwayCode: string;
  distanceKm: number;
  totalKm: number;
  realDistanceKm: number;
  realTotalKm: number;
  compressionRatio: string;
  currentSegmentOrder: number;
  currentSegmentLabel: string;
  totalSegments: number;
  rank: number;
  totalRacers: number;
  stamina: number;
  // Stage 2: Three-Layer Physiology
  staminaGreen: number;
  resistanceYellow: number;
  fatigueCeilingBlue: number;
  wPrimeKj: number;
  wPrimeMaxKj: number;
  ftpWatts: number;
  skibaTauSec: number;
  bonking: boolean;
  lowStaminaWarning: boolean;
  // Stage 4: Hypoxia, Cut-Off Timer, Headlight & Wind
  hypoxiaFactor: number;
  cutOffRemainingSec: number | null;
  headlightOn: boolean;
  windMs: number;
  phaseLabel: string;
  // Stage 2: Active Supply Cooldowns
  waterCooldownSec: number;
  waterCooldownMaxSec: number;
  gelCooldownSec: number;
  gelCooldownMaxSec: number;
  // Stage 2: Drafting & Supertuck
  draftingPct: number;
  draftPosition: number;
  draftIsDrafting: boolean;
  draftIsLeaderPush: boolean;
  draftReductionPct: number;
  draftSavedWatts: number;
  supertuckActive: boolean;
  coasting: boolean;
  ultimateGauge: number;
  ultimateActive: boolean;
  ultimateRemainingFrac: number;
  ultimateSkillName: string;
  ultimatePrimaryColor: string;
  ultimateSecondaryColor: string;
  // Sun Moon Lake Lap Mode
  isLapMode: boolean;
  currentLap: number;
  totalLaps: number;
  currentLapTimeSec: number;
  lastLapTimeSec: number | null;
  activePickup: 'water' | 'gel' | 'banana' | null;
  secondaryPickup: 'water' | 'gel' | 'banana' | null;
  pickupFlash: boolean;
  coins: number;
  weatherLabel: string;
  bannerText: string | null;
  muted: boolean;
  // Cycling physics & 50/34T x 11-34T drivetrain telemetry
  powerWatts: number;
  cadenceRpm: number;
  cadenceZone: CadenceZone;
  cadenceZoneLabel: string;
  cadenceEfficiency: number;
  airDensityRho: number;
  aeroPowerW: number;
  rollingPowerW: number;
  gravityPowerW: number;
  gearLabel: string;
  frontTeeth: number;
  rearTeeth: number;
  shiftRecommendation: ShiftRecommendation;
  shiftHintText: string;
  debugOpen: boolean;
  riderMood: RiderMood;
  sprintChallenge?: {
    visible: boolean;
    phase: 'idle' | 'active' | 'finished';
    elapsedSec: number;
    progressFrac: number;
    peakSpeedKmh: number;
    targetTimeSec: number;
    bestTimeSec: number | null;
    paceDeltaSec: number | null;
    result: import('./types').SprintChallengeSummary | null;
  };
}

const CHAR_SIGNATURE_SHOWCASE: Record<
  CharacterId,
  { poseClass: string; poseBadge: string; voiceBadge: string; propIcon: string; quote: string }
> = {
  zhan: {
    poseClass: 'pose-arms-crossed',
    poseBadge: '😎 雙手抱胸・自信微笑',
    voiceBadge: '🎙️ 台中熱情大叔台語',
    propIcon: '🔥',
    quote: '「少年仔，這趟交予大叔帶頭，穩穩仔騎就贏矣！」',
  },
  qiu: {
    poseClass: 'pose-hair-flip',
    poseBadge: '💨 撥髮擺帥・破風登場',
    voiceBadge: '🎙️ 北部俐落破風台語',
    propIcon: '💨',
    quote: '「逆風算啥物？跟緊我的尾流，緊催落去！」',
  },
  jiji: {
    poseClass: 'pose-fist-pump',
    poseBadge: '✊ 握拳爆氣・千瓦蓄力',
    voiceBadge: '🎙️ 高雄渾厚霸氣台語',
    propIcon: '⚡',
    quote: '「雙腳瓦數充飽矣！衝啊！莫落漆！」',
  },
  kun: {
    poseClass: 'pose-gaze-summit',
    poseBadge: '⛰️ 仰望山峰・羽翼輕揚',
    voiceBadge: '🎙️ 南投山城沉穩台語',
    propIcon: '🪽',
    quote: '「愈陡的坡，我愈愛！穩穩仔踩，直上武嶺！」',
  },
  qi: {
    poseClass: 'pose-bottle-salute',
    poseBadge: '🍼 舉壺致意・永動補給',
    voiceBadge: '🎙️ 台南親切開朗台語',
    propIcon: '✨',
    quote: '「水壺補滿、免驚！穩穩仔騎就贏矣！」',
  },
  lin: {
    poseClass: 'pose-hair-flip',
    poseBadge: '🌊 馬尾飛揚・藍白競速',
    voiceBadge: '🎙️ 俐落自信女將台語',
    propIcon: '💨',
    quote: '「風鏡戴好、切開氣流！這條路我穩贏的！」',
  },
  su: {
    poseClass: 'pose-fist-pump',
    poseBadge: '🍊 雙馬尾躍動・高迴轉節奏',
    voiceBadge: '🎙️ 活潑元氣高迴轉台語',
    propIcon: '✨',
    quote: '「嘿咻！跟上我的節奏，鬥陣衝啊，莫落漆喔！」',
  },
};

const PICKUP_META: Record<'water' | 'gel' | 'banana', { img: string; label: string }> = {
  water: { img: 'assets/sprites/pickup_water.png', label: '水壺' },
  gel: { img: 'assets/sprites/pickup_gel.png', label: '能量膠' },
  banana: { img: 'assets/sprites/pickup_banana.png', label: '香蕉' },
};

function formatOrdinalParts(rank: number): { num: string; suf: string } {
  const num = String(rank);
  const mod100 = rank % 100;
  if (mod100 >= 11 && mod100 <= 13) return { num, suf: 'th' };
  const mod10 = rank % 10;
  if (mod10 === 1) return { num, suf: 'st' };
  if (mod10 === 2) return { num, suf: 'nd' };
  if (mod10 === 3) return { num, suf: 'rd' };
  return { num, suf: 'th' };
}

export class GameUI {
  private root: HTMLElement;
  private cb: UiCallbacks;
  private activeRouteTab: RouteCategory = 'central';
  private activeGarageTab: 'frame' | 'wheel' | 'paint' = 'frame';
  private activePaintSubTab: 'paint_style' | 'stickers' = 'paint_style';
  private activeStickerSlot: StickerSlotId = 'top_tube';
  private activeBikeBrandFilter: 'all' | BikeBrandId = 'all';
  private activeBikeTierFilter: 'all' | 1 | 2 | 3 = 'all';
  private activeWheelBrandFilter: 'all' | WheelBrandId = 'all';
  private activeWheelTierFilter: 'all' | 1 | 2 | 3 = 'all';
  private previewGarageLevel: number | null = null;
  private previewBikeId: string | null = null;
  private previewWheelId: string | null = null;
  private previewLighting: 'noon' | 'sunset' | 'night' = 'sunset';
  private garagePartView: 'bike' | 'wheel' | 'drivetrain' | 'custom_svg' = 'bike';
  private garageInspectLightbox: 'none' | 'bike' | 'wheel' | 'drivetrain' = 'none';
  private garageEquipBounceKind: 'none' | 'frame' | 'wheel' | 'paint' | 'sticker' = 'none';
  private garageEquipBounceStamp = 0;
  private showResultCardOverlay = false;

  public triggerGarageEquipBounce(kind: 'frame' | 'wheel' | 'paint' | 'sticker'): void {
    this.garageEquipBounceKind = kind;
    this.garageEquipBounceStamp = Date.now();
  }

  // Hill Repeat Sprint Training Mini-Game state
  private trainingTimerId: number | null = null;
  private trainingState: {
    phase: 'ready' | 'active' | 'interval_clear' | 'reward' | 'failed';
    intervalIdx: number; // 0..2
    totalIntervals: number;
    timeLeftSec: number;
    climbPct: number; // 0..100
    powerWatts: number;
    cadenceRpm: number;
    tapsThisInterval: number;
    saveRef: SaveData | null;
    rewardClaimedMsg: string | null;
  } = {
    phase: 'ready',
    intervalIdx: 0,
    totalIntervals: 3,
    timeLeftSec: 10,
    climbPct: 0,
    powerWatts: 180,
    cadenceRpm: 72,
    tapsThisInterval: 0,
    saveRef: null,
    rewardClaimedMsg: null,
  };

  // Cached HUD DOM nodes for fast 20-30Hz updates without recreating DOM
  private hudEls: {
    speed?: HTMLElement;
    grade?: HTMLElement;
    weather?: HTMLElement;
    routeTitle?: HTMLElement;
    routePin?: HTMLElement;
    segLabel?: HTMLElement;
    finishLabel?: HTMLElement;
    dist?: HTMLElement;
    distSub?: HTMLElement;
    rankNum?: HTMLElement;
    rankTotal?: HTMLElement;
    rankSuf?: HTMLElement;
    rankZh?: HTMLElement;
    rankWrap?: HTMLElement;
    progressFill?: HTMLElement;
    staminaFill?: HTMLElement;
    // Stage 2 Three-Layer Energy HUD
    greenFill?: HTMLElement;
    greenVal?: HTMLElement;
    yellowFill?: HTMLElement;
    blueCeilingCap?: HTMLElement;
    blueCeilingLine?: HTMLElement;
    yellowVal?: HTMLElement;
    redFill?: HTMLElement;
    redVal?: HTMLElement;
    bonkAlert?: HTMLElement;
    supertuckBadge?: HTMLElement;
    // Live Chibi Mood Avatar
    moodAvatarWrap?: HTMLElement;
    moodOverlay?: HTMLElement;
    moodBadge?: HTMLElement;
    // Stage 4 status pills & Lap Mode pill
    cutOffPill?: HTMLElement;
    hypoxiaPill?: HTMLElement;
    altTempPill?: HTMLElement;
    coldLimitPill?: HTMLElement;
    headlightPill?: HTMLElement;
    lapPill?: HTMLElement;
    // Stage 2 Active Supply Cooldowns
    btnWater?: HTMLElement;
    waterCdBar?: HTMLElement;
    waterCdText?: HTMLElement;
    btnGel?: HTMLElement;
    gelCdBar?: HTMLElement;
    gelCdText?: HTMLElement;
    // Stage 2 Drafting Meter (0-100%)
    draftFill?: HTMLElement;
    draftVal?: HTMLElement;
    draftMeta?: HTMLElement;
    draftCard?: HTMLElement;
    coins?: HTMLElement;
    banner?: HTMLElement;
    muteBtn?: HTMLElement;
    slotPrimary?: HTMLElement;
    slotSecondary?: HTMLElement;
    slotLabel?: HTMLElement;
    ultBtn?: HTMLElement;
    ultFill?: HTMLElement;
    ultLabel?: HTMLElement;
    gearVal?: HTMLElement;
    rpmVal?: HTMLElement;
    rpmZone?: HTMLElement;
    wattsVal?: HTMLElement;
    shiftHint?: HTMLElement;
    touchShiftUp?: HTMLElement;
    touchShiftDown?: HTMLElement;
    debugBtn?: HTMLElement;
    debugPanel?: HTMLElement;
    debugTelemetry?: HTMLElement;
    sprintBox?: HTMLElement;
    sprintTitle?: HTMLElement;
    sprintTimer?: HTMLElement;
    sprintPeak?: HTMLElement;
    sprintDelta?: HTMLElement;
    sprintFill?: HTMLElement;
  } = {};

  constructor(root: HTMLElement, callbacks: UiCallbacks) {
    this.root = root;
    this.cb = callbacks;
  }

  public renderScreen(
    screen: GameScreen,
    modal: ModalKind,
    save: SaveData,
    hud: HudSnapshot,
    result: RaceResult | null,
    gameMode: GameMode = 'career',
    selectedLaps = 2,
  ): void {
    if (screen !== 'title' || modal !== 'training') {
      this.stopTrainingLoop();
    }
    this.hudEls = {};
    if (screen === 'title') {
      if (modal !== 'none') {
        this.renderModal(modal, save, gameMode, selectedLaps);
      } else {
        this.renderTitle(save);
      }
      return;
    }

    if (screen === 'playing') {
      this.renderHud(save, hud);
      return;
    }

    if (screen === 'paused') {
      this.renderHud(save, hud);
      this.appendPauseModal();
      return;
    }

    if (screen === 'victory' && result) {
      this.renderVictoryParade(result);
      return;
    }

    if (screen === 'podium' && result) {
      this.renderPodiumCeremony(result, save);
    }
  }

  private renderMenuBackdropDecor(): string {
    return `
      <div class="mk-backdrop-decor" aria-hidden="true">
        <div class="mk-sky-clouds"></div>
        <div class="mk-bunting-left"></div>
        <div class="mk-bunting-right"></div>
        <div class="mk-confetti-layer">
          <i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i>
          <i class="c5"></i><i class="c6"></i><i class="c7"></i><i class="c8"></i>
          <i class="c9"></i><i class="c10"></i><i class="c11"></i><i class="c12"></i>
        </div>
        <svg class="mk-checkered-flag-tl" viewBox="0 0 140 80">
          <defs>
            <pattern id="mkFlagCheck" width="16" height="16" patternUnits="userSpaceOnUse">
              <rect width="8" height="8" fill="#1e293b"/>
              <rect x="8" y="0" width="8" height="8" fill="#ffffff"/>
              <rect x="0" y="8" width="8" height="8" fill="#ffffff"/>
              <rect x="8" y="8" width="8" height="8" fill="#1e293b"/>
            </pattern>
          </defs>
          <path d="M-8 14 Q36 -4, 78 14 T138 8 L128 66 Q84 82, 42 64 T-12 70 Z" fill="url(#mkFlagCheck)" stroke="#1e293b" stroke-width="3.5" opacity="0.92"/>
        </svg>
        <div class="mk-horizon-grass"></div>
        <div class="mk-race-curb"></div>
      </div>
    `;
  }

  private renderMkBikeHeaderIcon(): string {
    return `
      <svg class="mk-header-bike-ico" viewBox="0 0 56 36" aria-hidden="true">
        <g fill="none" stroke="#1b3556" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="13" cy="24" r="9" />
          <circle cx="43" cy="24" r="9" />
          <path d="M13 24 L25 24 L35 12 L21 12 Z" />
          <path d="M25 24 L20 9 M16 9 L24 9" />
          <path d="M43 24 L35 12 L40 7 L45 8" />
        </g>
        <g fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="13" cy="24" r="9" />
          <circle cx="43" cy="24" r="9" />
          <path d="M13 24 L25 24 L35 12 L21 12 Z" />
          <path d="M25 24 L20 9 M16 9 L24 9" />
          <path d="M43 24 L35 12 L40 7 L45 8" />
        </g>
        <circle cx="13" cy="24" r="2.5" fill="#ffd426"/>
        <circle cx="43" cy="24" r="2.5" fill="#ffd426"/>
      </svg>
    `;
  }

  private renderMkHeader(opts: {
    title: string;
    backBtnId: string;
    backBtnLabel: string;
    coins?: number;
  }): string {
    const coinHtml =
      typeof opts.coins === 'number'
        ? `<div class="mk-coin-pill">🪙 ${opts.coins} 金幣</div>`
        : '';
    return `
      <header class="mk-header-bar">
        <div class="mk-header-banner">
          ${this.renderMkBikeHeaderIcon()}
          <h2 class="mk-header-title">${opts.title}</h2>
          <span class="mk-header-checker-tail" aria-hidden="true"></span>
        </div>
        <div class="mk-header-right">
          ${coinHtml}
          <button id="${opts.backBtnId}" type="button" class="mk-back-btn interactive">${opts.backBtnLabel}</button>
        </div>
      </header>
    `;
  }

  private renderTitle(save: SaveData): void {
    this.root.innerHTML = `
      <div class="title-screen title-keyart-screen mk-title-screen">
        <div class="title-keyart-bg" aria-hidden="true"></div>
        <div class="title-lens-flare" aria-hidden="true"></div>
        <div class="title-petals" aria-hidden="true">
          <span class="title-petal p1"></span>
          <span class="title-petal p2"></span>
          <span class="title-petal p3"></span>
          <span class="title-petal p4"></span>
          <span class="title-petal p5"></span>
          <span class="title-petal p6"></span>
        </div>

        <div class="title-topbar mk-title-topbar">
          <div class="mk-coin-pill">🪙 ${save.coins} 金幣</div>
          <button id="btn-flow-start" class="mk-title-util-btn mk-util-cyan interactive" title="選擇遊戲模式">🏁 模式選擇</button>
          <button id="btn-training" class="mk-title-util-btn mk-util-green interactive" title="爬坡重複衝刺訓練">⛰️ 爬坡訓練</button>
          <button id="btn-mute" class="mk-title-util-btn mk-util-gold interactive" aria-label="切換音效">${save.muted ? '🔇' : '🔊'}</button>
        </div>

        <div class="title-logo-stage">
          <div class="title-logo-lockup">
            <div class="title-kicker-row">
              <span class="title-kicker-line" aria-hidden="true"></span>
              <span class="title-kicker-text">TAIWAN CYCLING RUSH</span>
              <svg class="title-bike-icon" viewBox="0 0 64 38" aria-hidden="true">
                <g fill="none" stroke="#0b2239" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="14" cy="25" r="10" />
                  <circle cx="50" cy="25" r="10" />
                  <path d="M14 25 L28 25 L41 11 L24 11 Z" />
                  <path d="M28 25 L23 8 M18 8 L28 8" />
                  <path d="M50 25 L41 11 L46 6 L52 7" />
                </g>
                <g fill="none" stroke="#ffe14d" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="14" cy="25" r="10" />
                  <circle cx="50" cy="25" r="10" />
                  <path d="M14 25 L28 25 L41 11 L24 11 Z" />
                  <path d="M28 25 L23 8 M18 8 L28 8" />
                  <path d="M50 25 L41 11 L46 6 L52 7" />
                </g>
              </svg>
            </div>

            <h1 class="title-logo-main" aria-label="台灣單車誌">
              <span class="title-logo-stroke" aria-hidden="true">台灣單車誌</span>
              <span class="title-logo-fill">台灣單車誌</span>
            </h1>

            <div class="title-sub-row">
              <span class="title-sub-bar left" aria-hidden="true"></span>
              <span class="title-sub-text">TAIWAN CYCLING RUSH</span>
              <span class="title-sub-bar right" aria-hidden="true"></span>
            </div>
          </div>
        </div>

        <div class="title-bottom-dock">
          <div class="title-cta-wrap">
            <button id="btn-start" data-testid="start-button" class="mk-go-btn mk-title-start-btn interactive">
              <span class="cta-shimmer" aria-hidden="true"></span>
              <span class="mk-go-ico">🚴</span>
              <span class="mk-go-label">開始騎乘！</span>
              <span class="mk-go-flag" aria-hidden="true">🏁</span>
            </button>
            <div class="title-press-start">PRESS START / 點擊開始</div>
          </div>

          <div class="title-pill-row mk-title-pill-row" role="navigation" aria-label="主選單">
            <button id="btn-nav-chars" class="mk-tab-btn active mk-title-nav-pill interactive">🧑 角色選擇</button>
            <button id="btn-nav-garage" class="mk-tab-btn mk-title-nav-pill interactive">🔧 車庫改裝</button>
            <button id="btn-nav-annual" class="mk-tab-btn mk-title-nav-pill interactive">🏆 年度賽事</button>
            <button id="btn-nav-rank" class="mk-tab-btn mk-title-nav-pill interactive">🏅 排行榜</button>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-start')?.addEventListener('click', () => this.cb.onStartRace());
    this.root.querySelector('#btn-nav-chars')?.addEventListener('click', () => this.cb.onOpenModal('characters'));
    this.root.querySelector('#btn-nav-garage')?.addEventListener('click', () => {
      this.previewGarageLevel = null;
      this.cb.onOpenModal('garage');
    });
    this.root.querySelector('#btn-nav-annual')?.addEventListener('click', () => {
      this.activeRouteTab = 'annual';
      this.cb.onOpenModal('routes');
    });
    this.root.querySelector('#btn-nav-rank')?.addEventListener('click', () => this.cb.onOpenModal('medals'));
    this.root.querySelector('#btn-flow-start')?.addEventListener('click', () => this.cb.onOpenModal('mode'));
    this.root.querySelector('#btn-training')?.addEventListener('click', () => this.cb.onOpenModal('training'));
    this.root.querySelector('#btn-mute')?.addEventListener('click', () => this.cb.onToggleMute());
  }

  private renderModal(modal: ModalKind, save: SaveData, gameMode: GameMode, selectedLaps: number): void {
    if (modal === 'mode') {
      this.renderModeModal(save, gameMode);
    } else if (modal === 'characters') {
      this.renderCharacterModal(save, gameMode);
    } else if (modal === 'routes') {
      this.renderRouteModal(save, gameMode, selectedLaps);
    } else if (modal === 'garage') {
      this.renderGarageModal(save);
    } else if (modal === 'medals') {
      this.renderMedalsModal(save);
    } else if (modal === 'training') {
      this.renderTrainingModal(save);
    }
  }

  // Step 2 / 4: Mode Select (生涯模式 vs 競賽模式)
  private renderModeModal(save: SaveData, gameMode: GameMode): void {
    const medalCount = Object.keys(save.medals).length;
    const char = getCharacterById(save.selectedCharId);
    const sessions = save.trainingBoosts?.[char.id]?.sessionsCompleted ?? 0;
    this.root.innerHTML = `
      <div class="mk-menu-screen interactive">
        ${this.renderMenuBackdropDecor()}
        <div class="mk-menu-shell">
          ${this.renderMkHeader({
            title: '步驟 2 / 4・選擇遊戲模式',
            backBtnId: 'btn-back-title',
            backBtnLabel: '← 返回標題',
            coins: save.coins,
          })}

          <div class="mk-menu-body mk-mode-body">
            <div class="mk-mode-grid">
              <button type="button" id="btn-mode-career" class="mk-card mk-mode-card interactive ${gameMode === 'career' ? 'selected' : ''}">
                ${gameMode === 'career' ? '<span class="mk-selected-badge">★ SELECTED!</span>' : ''}
                <div class="mk-card-head mk-head-gold">
                  <span class="mk-card-head-title">🏆 生涯模式</span>
                  <span class="mk-head-chip">RECOMMENDED・進階養成</span>
                </div>
                <div class="mk-mode-card-inner">
                  <div class="mk-mode-emblem mk-emblem-gold">🏆</div>
                  <div class="mk-mode-en">CAREER MODE</div>
                  <p class="mk-mode-desc">累積金幣、進行爬坡重複衝刺訓練強化車手能力、升級台灣碳纖車架與輪組，挑戰年度三大賽事！</p>
                  <div class="mk-pill-row">
                    <span class="mk-info-pill">🪙 ${save.coins} 金幣</span>
                    <span class="mk-info-pill">🏅 ${medalCount}/${ROUTES.length} 獎牌</span>
                    <span class="mk-info-pill">⛰️ 訓練 ${sessions} 次</span>
                  </div>
                  <div class="mk-mode-cta mk-cta-green">選擇生涯模式 → 下一步選車手</div>
                </div>
              </button>

              <button type="button" id="btn-mode-race" class="mk-card mk-mode-card interactive ${gameMode === 'race' ? 'selected' : ''}">
                ${gameMode === 'race' ? '<span class="mk-selected-badge">★ SELECTED!</span>' : ''}
                <div class="mk-card-head mk-head-sky">
                  <span class="mk-card-head-title">🏁 競賽模式</span>
                  <span class="mk-head-chip">ARCADE・即刻開飆</span>
                </div>
                <div class="mk-mode-card-inner">
                  <div class="mk-mode-emblem mk-emblem-sky">🏁</div>
                  <div class="mk-mode-en">ARCADE RACE MODE</div>
                  <p class="mk-mode-desc">自由挑選 7 位傳奇車手與任一台灣經典賽道（含日月潭繞圈模式與西進武嶺），馬上熱血開騎！</p>
                  <div class="mk-pill-row">
                    <span class="mk-info-pill">⚡ 7 位車手專屬大招</span>
                    <span class="mk-info-pill">🗺️ 10 條經典賽道</span>
                  </div>
                  <div class="mk-mode-cta mk-cta-blue">選擇競賽模式 → 下一步選車手</div>
                </div>
              </button>
            </div>
          </div>

          <footer class="mk-bottom-bar">
            <div class="mk-bottom-left mk-mode-quick-row">
              <button id="btn-mode-training" class="mk-tab-btn mk-pill-green interactive">⛰️ 爬坡重複衝刺訓練</button>
              <button id="btn-mode-garage" class="mk-tab-btn interactive">🔧 先去車庫工坊升級</button>
              <button id="btn-mode-medals" class="mk-tab-btn interactive">🏆 查看獎牌牆</button>
            </div>
            <div class="mk-bottom-summary">目前車手：<b>${char.name}</b>・累計獎牌 <b>${medalCount}/${ROUTES.length}</b></div>
          </footer>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-back-title')?.addEventListener('click', () => this.cb.onOpenModal('none'));
    this.root.querySelector('#btn-mode-career')?.addEventListener('click', () => this.cb.onSelectMode('career'));
    this.root.querySelector('#btn-mode-race')?.addEventListener('click', () => this.cb.onSelectMode('race'));
    this.root.querySelector('#btn-mode-training')?.addEventListener('click', () => this.cb.onOpenModal('training'));
    this.root.querySelector('#btn-mode-garage')?.addEventListener('click', () => {
      this.previewGarageLevel = null;
      this.cb.onOpenModal('garage');
    });
    this.root.querySelector('#btn-mode-medals')?.addEventListener('click', () => this.cb.onOpenModal('medals'));
  }

  private statBarHtml(label: string, val: number, color: string): string {
    return `
      <div class="arcade-stat-row mk-stat-row">
        <span class="arcade-stat-label">${label}</span>
        <div class="arcade-stat-track"><div class="arcade-stat-fill" style="width:${Math.min(100, val)}%;background:${color};"></div></div>
        <span class="arcade-stat-val">${Math.round(val)}</span>
      </div>
    `;
  }

  // Step 3 / 4: Split-Screen Nintendo Arcade Card Layout for 7-Character Select
  private renderCharacterModal(save: SaveData, gameMode: GameMode): void {
    const selected = getCharacterById(save.selectedCharId);
    const showcase = CHAR_SIGNATURE_SHOWCASE[selected.id];
    const p = selected.physics;
    const boost = save.trainingBoosts?.[selected.id];
    const effectiveFtp = p.ftpWatts + (boost?.ftpBonus ?? 0);
    const effectiveWPrime = p.wPrimeKj + (boost?.wPrimeBonusKj ?? 0);
    const effectiveSprint = p.sprintMultiplier + (boost?.sprintBonus ?? 0);
    const wPerKg = (effectiveFtp / p.weightKg).toFixed(2);
    const modeLabel = gameMode === 'career' ? '生涯模式' : '競賽模式';
    const cards = CHARACTERS.map((c, idx) => {
      const sel = c.id === save.selectedCharId ? 'selected' : '';
      const cBoost = save.trainingBoosts?.[c.id];
      const cFtp = c.physics.ftpWatts + (cBoost?.ftpBonus ?? 0);
      return `
        <button type="button" class="split-card mk-char-card char-roster-card interactive ${sel}" data-char="${c.id}" style="--card-accent:${c.accentColor};">
          ${sel ? '<span class="mk-selected-badge mk-selected-sm">★ SELECTED!</span>' : ''}
          <span class="char-num-tag">#${idx + 1}</span>
          <div class="split-card-img-wrap">
            <img class="split-card-img" src="${c.portraitPath}" alt="${c.name}" />
          </div>
          <div class="split-card-name">${c.name}</div>
          <div class="split-card-sub">${c.title}</div>
          <div class="char-frame-swatch-line">
            <span class="char-color-dot" style="background:${c.visualProfile.jerseyPrimary};" title="車衣色"></span>
            <span class="char-color-dot" style="background:${c.visualProfile.framePrimary};" title="車架色"></span>
            <span>${cFtp}W / ${c.physics.weightKg}kg</span>
          </div>
        </button>
      `;
    }).join('');

    const trainingBadgeHtml = boost && boost.sessionsCompleted > 0
      ? `<div class="char-train-bonus-pill">⛰️ 生涯訓練強化（${boost.sessionsCompleted} 次）：FTP +${boost.ftpBonus}W｜W' +${boost.wPrimeBonusKj.toFixed(1)}kJ｜衝刺 +${boost.sprintBonus.toFixed(2)}x</div>`
      : '';

    this.root.innerHTML = `
      <div class="mk-menu-screen interactive">
        ${this.renderMenuBackdropDecor()}
        <div class="mk-menu-shell">
          ${this.renderMkHeader({
            title: `步驟 3 / 4・選擇挑戰車手（${modeLabel}・7 位騎士）`,
            backBtnId: 'btn-back-mode',
            backBtnLabel: '← 返回模式選擇',
            coins: save.coins,
          })}

          <div class="mk-menu-body mk-split-body">
            <div class="mk-split-left">
              <div class="mk-card mk-roster-panel">
                <div class="mk-checkered-header">
                  <span class="mk-checkered-pill">🧑 台灣單車騎士陣容</span>
                </div>
                <div class="split-card-grid char-7-grid mk-char-grid">${cards}</div>
              </div>
            </div>

            <div class="mk-card mk-char-showcase" style="--feat-accent:${selected.ultimate.primaryColor};--feat-sec:${selected.ultimate.secondaryColor};">
              <div class="mk-card-head mk-head-sky">
                <span class="mk-card-head-title">${selected.name}・${selected.title}</span>
                <span class="mk-head-chip">${showcase.voiceBadge}</span>
              </div>

              <div class="mk-char-showcase-body">
                <div class="split-featured-stage mk-char-stage">
                  <div class="char-hero-duo">
                    <div class="char-pose-stage ${showcase.poseClass}">
                      <img class="split-featured-img" src="${selected.portraitPath}" alt="${selected.name}" />
                      <span class="char-pose-prop" aria-hidden="true">${showcase.propIcon}</span>
                    </div>
                    <div class="char-bike-mini-stage" aria-label="${selected.name} 專屬配車預覽">
                      <span class="char-bike-mini-tag">🚲 專屬配車</span>
                      ${this.buildCelRoadBikeSvg({
                        idPrefix: `char_${selected.id}`,
                        bike: getBikeById(save.selectedBikeId),
                        wheel: getWheelById(save.selectedWheelId),
                        primaryHex: selected.visualProfile.framePrimary,
                        secondaryHex: selected.visualProfile.frameAccent,
                        highlightHex: '#e0f2fe',
                        rimHex: selected.visualProfile.framePrimary,
                        finishId: save.paintFinishId,
                        patternId: save.paintPatternId,
                        stickers: save.bikeStickers,
                        lighting: 'sunset',
                        forceTriSpoke: true,
                        compact: true,
                      })}
                    </div>
                  </div>
                  <div class="char-confident-bubble mk-quote-bubble">${showcase.quote}</div>
                  <div class="mk-ult-strip">
                    <span class="mk-ult-tag" style="background:linear-gradient(90deg, #1d4ed8 0%, ${selected.ultimate.primaryColor} 100%);">⚡ 大招：${selected.ultimate.name}</span>
                    <span class="mk-ult-desc">${selected.ultimate.effectSummary}</span>
                  </div>
                </div>

                <p class="mk-char-desc">${selected.description}</p>
                ${trainingBadgeHtml}

                <div class="mk-telemetry-subcard">
                  <div class="char-spec-grid mk-spec-grid" aria-label="角色精確數值">
                    <div class="char-spec-pill">
                      <span class="char-spec-k">FTP 功率</span>
                      <span class="char-spec-v">${effectiveFtp} W</span>
                    </div>
                    <div class="char-spec-pill">
                      <span class="char-spec-k">W' 無氧電池</span>
                      <span class="char-spec-v">${effectiveWPrime.toFixed(1)} kJ</span>
                    </div>
                    <div class="char-spec-pill">
                      <span class="char-spec-k">體重 / 推力比</span>
                      <span class="char-spec-v">${p.weightKg.toFixed(1)}kg (${wPerKg})</span>
                    </div>
                    <div class="char-spec-pill">
                      <span class="char-spec-k">風阻 CdA</span>
                      <span class="char-spec-v">${p.cda.toFixed(3)} m²</span>
                    </div>
                    <div class="char-spec-pill">
                      <span class="char-spec-k">衝刺倍率</span>
                      <span class="char-spec-v">${effectiveSprint.toFixed(2)}x</span>
                    </div>
                    <div class="char-spec-pill">
                      <span class="char-spec-k">補給效率</span>
                      <span class="char-spec-v">${p.supplyEfficiency.toFixed(2)}x</span>
                    </div>
                  </div>

                  <div class="split-stats-box mk-stats-box">
                    ${this.statBarHtml('極速', selected.stats.speed, 'linear-gradient(90deg, #38bdf8, #2563eb)')}
                    ${this.statBarHtml('爆發', selected.stats.burst, 'linear-gradient(90deg, #fb923c, #ea580c)')}
                    ${this.statBarHtml('爬坡', selected.stats.climb, 'linear-gradient(90deg, #f472b6, #db2777)')}
                    ${this.statBarHtml('體力', selected.stats.stamina, 'linear-gradient(90deg, #4ade80, #16a34a)')}
                    ${this.statBarHtml('抗風', selected.stats.aero, 'linear-gradient(90deg, #22d3ee, #0284c7)')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <footer class="mk-bottom-bar">
            <div class="mk-bottom-summary">
              目前車手：<b>${selected.name}</b>（${selected.title}｜FTP ${effectiveFtp}W・${wPerKg} W/kg）
            </div>
            <div class="mk-bottom-actions">
              ${gameMode === 'career' ? '<button id="btn-char-train" class="mk-tab-btn mk-pill-green interactive">⛰️ 爬坡訓練</button>' : ''}
              <button id="btn-next-routes" class="mk-go-btn interactive">
                <span class="mk-go-ico">🗺️</span>
                <span class="mk-go-label">下一步：選賽道！</span>
                <span class="mk-go-flag" aria-hidden="true">🏁</span>
              </button>
            </div>
          </footer>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-back-mode')?.addEventListener('click', () => this.cb.onOpenModal('mode'));
    this.root.querySelector('#btn-char-train')?.addEventListener('click', () => this.cb.onOpenModal('training'));
    this.root.querySelector('#btn-next-routes')?.addEventListener('click', () => {
      const curRoute = getRouteById(save.selectedRouteId);
      this.activeRouteTab = curRoute.category;
      this.cb.onOpenModal('routes');
    });
    this.root.querySelectorAll<HTMLElement>('.split-card').forEach((el) => {
      el.addEventListener('click', () => {
        const id = el.dataset.char as CharacterId;
        this.cb.onSelectCharacter(id);
      });
    });
  }

  private renderTaiwanSvgMap(save: SaveData): string {
    const pins = ROUTES.map((r, idx) => {
      const isSelected = r.id === save.selectedRouteId;
      const isMedaled = Boolean(save.medals[r.id]);
      const cls = [
        'map-pin-btn',
        'mk-map-pin',
        'interactive',
        r.category === 'annual' ? 'pin-annual' : '',
        r.category === 'alpine' ? 'pin-alpine' : '',
        isMedaled ? 'pin-medaled' : '',
        isSelected ? 'pin-selected' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const pinIcon = r.category === 'annual' ? '🏆' : r.category === 'alpine' ? '⛰' : String(idx + 1);
      return `
        <button
          type="button"
          class="${cls}"
          data-map-route="${r.id}"
          data-map-cat="${r.category}"
          style="left:${r.mapX}%;top:${r.mapY}%;"
          title="${r.name}（${r.regionLabel}・約${r.targetDurationMin}分）"
          aria-label="${r.name}"
        >${pinIcon}</button>
      `;
    }).join('');

    return `
      <div class="mk-card mk-map-card">
        <div class="mk-checkered-header">
          <span class="mk-checkered-pill">🗺️ 台灣賽道互動地圖</span>
        </div>
        <div class="mk-map-ocean">
          <div class="taiwan-map-svg-wrap mk-map-svg-wrap">
            <svg class="taiwan-map-svg" viewBox="0 0 100 132" aria-hidden="true">
              <defs>
                <linearGradient id="twIslandGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stop-color="#a3e635" />
                  <stop offset="50%" stop-color="#4ade80" />
                  <stop offset="100%" stop-color="#16a34a" />
                </linearGradient>
                <linearGradient id="twMountainGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#22c55e" />
                  <stop offset="100%" stop-color="#15803d" />
                </linearGradient>
              </defs>
              <!-- Soft ocean coastline ripple -->
              <path
                d="M 60 6 C 68 8, 76 15, 77 24 C 78 35, 73 46, 70 59 C 67 72, 63 85, 59 99 C 57 107, 57 119, 51 126 C 46 125, 43 115, 40 107 C 35 97, 29 86, 26 73 C 23 60, 27 46, 33 34 C 39 22, 48 10, 60 6 Z"
                fill="rgba(255,255,255,0.45)"
              />
              <!-- Stylized Taiwan Island Silhouette -->
              <path
                d="M 60 8
                   C 67 10, 74 16, 75 24
                   C 76 34, 71 45, 68 58
                   C 65 71, 61 84, 57 98
                   C 55 106, 55 117, 51 124
                   C 47 123, 45 114, 42 106
                   C 37 96, 31 85, 28 73
                   C 25 60, 29 47, 35 35
                   C 41 24, 49 12, 60 8 Z"
                fill="url(#twIslandGrad)"
                stroke="#14532d"
                stroke-width="2.4"
                stroke-linejoin="round"
              />
              <!-- Central Mountain Ridge Relief -->
              <path
                d="M 62 18 C 66 32, 64 52, 58 76 C 55 88, 53 100, 51 112 C 46 102, 43 86, 44 68 C 46 48, 52 30, 62 18 Z"
                fill="url(#twMountainGrad)"
                opacity="0.58"
              />
              <!-- Central Mountain Range Spine -->
              <path
                d="M 63 24 L 59 46 L 55 68 L 51 94"
                fill="none"
                stroke="rgba(255,255,255,0.55)"
                stroke-width="2"
                stroke-dasharray="3.5 2.5"
                stroke-linecap="round"
              />
            </svg>
            ${pins}
          </div>
        </div>
        <div class="mk-map-legend">
          <span><i style="background:#38bdf8;"></i>日常練車</span>
          <span><i style="background:#ef4444;"></i>高山魔王</span>
          <span><i style="background:#facc15;"></i>年度賽事</span>
        </div>
      </div>
    `;
  }

  // Step 4 / 4: Route / Race Select (Bright Nintendo / Mario Kart Arcade Reference Match!)
  private renderRouteModal(save: SaveData, gameMode: GameMode, selectedLaps: number): void {
    const tabs: Array<{ id: RouteCategory; label: string }> = [
      { id: 'north', label: '北部練車' },
      { id: 'central', label: '中部練車' },
      { id: 'south', label: '南部練車' },
      { id: 'alpine', label: '⛰️ 高山魔王' },
      { id: 'annual', label: '🏆 年度三大賽事' },
    ];

    const filtered = ROUTES.filter((r) => r.category === this.activeRouteTab);
    const routeCards = filtered
      .map((r) => {
        const sel = r.id === save.selectedRouteId ? 'selected' : '';
        const medal = save.medals[r.id];
        const starsHtml =
          `<span class="mk-stars" aria-label="難度 ${r.difficulty} 顆星">` +
          `<span class="mk-stars-on">${'★'.repeat(r.difficulty)}</span>` +
          `<span class="mk-stars-off">${'☆'.repeat(5 - r.difficulty)}</span>` +
          `</span>`;

        const shieldClass = r.highwayType === 'provincial' ? 'mk-shield-prov' : 'mk-shield-county';
        const segLabels = r.segments.map((s) => s.label).join(' → ');
        const displayName = r.name.startsWith(r.highwayCode) ? r.name : r.name;

        return `
          <div class="mk-card mk-track-card route-card interactive ${sel}" data-route="${r.id}">
            ${sel ? '<span class="mk-selected-badge">★ SELECTED!</span>' : ''}
            <div class="mk-card-head mk-head-sky">
              <span class="mk-track-title-wrap">
                <span class="mk-route-shield ${shieldClass}">${r.highwayCode}</span>
                <span class="mk-track-title">${displayName}</span>
              </span>
              ${starsHtml}
            </div>
            <div class="mk-track-body">
              <p class="mk-track-desc">${r.description}</p>
              <div class="mk-landmarks-pill">📍 ${segLabels}</div>
              <div class="mk-dist-line">實距 ${r.realDistanceKm} km（遊戲 ${r.distanceKm.toFixed(1)} km｜${r.compressionRatio}）</div>
              <div class="mk-pill-row">
                <span class="mk-info-pill">⛰️ ${r.elevationStartM}m → ${r.elevationPeakM}m</span>
                <span class="mk-info-pill">⏱️ 約 ${r.targetDurationMin.toFixed(1)} 分</span>
                <span class="mk-info-pill ${r.trackCategory === 'annual_race' ? 'mk-pill-annual' : ''}">${r.trackCategory === 'annual_race' ? `🏆 年度賽事・${r.region}` : `🏷️ ${r.region}`}</span>
                ${medal ? `<span class="mk-info-pill mk-pill-medal">🏅 最佳第${medal.bestRank}名・${this.formatTime(medal.bestTimeSec)}</span>` : ''}
              </div>
              <div class="mk-reward-row">
                <span>完賽獎勵：</span>
                <b>🪙 ${r.rewardCoins}+ 金幣・${r.medalName} 🏅</b>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    const curRoute = getRouteById(save.selectedRouteId);
    const curChar = getCharacterById(save.selectedCharId);
    const modeLabel = gameMode === 'career' ? '生涯模式' : '競賽模式';

    const lapSelectorHtml = curRoute.isLapMode
      ? `
        <div class="lap-selector-bar mk-lap-bar">
          <span>🔄 繞圈數：</span>
          ${[1, 2, 3]
            .map(
              (n) =>
                `<button type="button" class="lap-opt-btn interactive ${selectedLaps === n ? 'active' : ''}" data-laps="${n}">${n} 圈</button>`,
            )
            .join('')}
        </div>
      `
      : '';

    this.root.innerHTML = `
      <div class="mk-menu-screen interactive">
        ${this.renderMenuBackdropDecor()}
        <div class="mk-menu-shell">
          ${this.renderMkHeader({
            title: `步驟 4 / 4・選擇挑戰賽道（${modeLabel}・${curChar.name}）`,
            backBtnId: 'btn-back-chars',
            backBtnLabel: '← 返回車手選擇',
          })}

          <div class="mk-tab-bar">
            ${tabs
              .map(
                (t) =>
                  `<button class="tab-btn mk-tab-btn interactive ${t.id === this.activeRouteTab ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`,
              )
              .join('')}
          </div>

          <div class="mk-menu-body mk-route-body">
            <div class="mk-route-top-grid">
              ${this.renderTaiwanSvgMap(save)}
              <div class="mk-route-cards-grid">${routeCards}</div>
            </div>
            ${this.renderRoutePreviewTelemetry(curRoute, selectedLaps)}
          </div>

          <footer class="mk-bottom-bar">
            <div class="mk-bottom-left">
              <span class="mk-bottom-summary">目前選擇：<b>${curRoute.name.startsWith(curRoute.highwayCode) ? curRoute.name : `${curRoute.highwayCode} ${curRoute.name}`}</b>（實距 ${curRoute.realDistanceKm} km｜遊戲 ${curRoute.distanceKm.toFixed(1)} km｜壓縮 ${curRoute.compressionRatio}${curRoute.isLapMode ? `・${selectedLaps} 圈` : ''}）</span>
              ${lapSelectorHtml}
            </div>
            <button id="btn-go-ride" class="mk-go-btn interactive">
              <span class="mk-go-ico">🚴</span>
              <span class="mk-go-label">開始挑戰！</span>
              <span class="mk-go-flag" aria-hidden="true">🏁</span>
            </button>
          </footer>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-back-chars')?.addEventListener('click', () => this.cb.onOpenModal('characters'));
    this.root.querySelector('#btn-go-ride')?.addEventListener('click', () => this.cb.onStartRace());
    this.root.querySelectorAll<HTMLElement>('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeRouteTab = btn.dataset.tab as RouteCategory;
        this.renderRouteModal(save, gameMode, selectedLaps);
      });
    });
    this.root.querySelectorAll<HTMLElement>('.route-card').forEach((card) => {
      card.addEventListener('click', () => {
        const rid = card.dataset.route!;
        this.cb.onSelectRoute(rid);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-map-route]').forEach((pin) => {
      pin.addEventListener('click', () => {
        const rid = pin.dataset.mapRoute!;
        const cat = pin.dataset.mapCat as RouteCategory;
        this.activeRouteTab = cat;
        this.cb.onSelectRoute(rid);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-laps]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const laps = Number(btn.dataset.laps ?? 1);
        this.cb.onSelectLaps(laps);
      });
    });
  }

  private routePreviewCache = new Map<string, BuiltRoad>();

  private renderRoutePreviewTelemetry(route: RouteDef, selectedLaps: number): string {
    let built = this.routePreviewCache.get(route.id);
    if (!built) {
      built = buildRoadForRoute(route, 'zhan', 1);
      this.routePreviewCache.set(route.id, built);
    }

    // 1. Cute Top-Down Illustrated Winding Road Map Thumbnail (當站路線輪廓)
    const pts = built.minimapPoints;
    const mapSvgW = 190;
    const mapSvgH = 110;
    const padX = 20;
    const padY = 14;
    const plotW = mapSvgW - padX * 2;
    const plotH = mapSvgH - padY * 2;

    const polyPoints = pts
      .map((p) => `${(padX + p.x * plotW).toFixed(1)},${(padY + p.y * plotH).toFixed(1)}`)
      .join(' ');
    const startPt = pts[0] ?? { x: 0.5, y: 0.9, grade: 0 };
    const endPt = pts[pts.length - 1] ?? { x: 0.5, y: 0.1, grade: 0 };
    const sx = (padX + startPt.x * plotW).toFixed(1);
    const sy = (padY + startPt.y * plotH).toFixed(1);
    const ex = (padX + endPt.x * plotW).toFixed(1);
    const ey = (padY + endPt.y * plotH).toFixed(1);
    const lakeFill = route.isLapMode
      ? `<polygon points="${polyPoints}" fill="#38bdf8" stroke="#0284c7" stroke-width="2" opacity="0.72" />`
      : '';

    // 2. Color-Coded Elevation Profile SVG (海拔坡度剖面圖)
    const elevW = 460;
    const elevH = 104;
    const ePadL = 42;
    const ePadR = 14;
    const ePadT = 12;
    const ePadB = 22;
    const ePlotW = elevW - ePadL - ePadR;
    const ePlotH = elevH - ePadT - ePadB;
    const segs = built.segments;
    const sampleN = 48;
    const samples: Array<{ pct: number; y: number; realGrade: number }> = [];
    let minY = Infinity;
    let maxY = -Infinity;
    for (let k = 0; k <= sampleN; k++) {
      const pct = k / sampleN;
      const segIdx = Math.min(segs.length - 1, Math.floor(pct * (segs.length - 1)));
      const s = segs[segIdx];
      const y = s?.y1 ?? 0;
      const realGrade = (s?.grade ?? 0) * TUNING_CONFIG.gradePhysicsScale;
      samples.push({ pct, y, realGrade });
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const ySpan = Math.max(120, maxY - minY);
    const toEx = (pct: number) => ePadL + pct * ePlotW;
    const toEy = (y: number) => ePadT + ePlotH - ((y - minY) / ySpan) * (ePlotH * 0.86) - ePlotH * 0.06;

    const slopePolys: string[] = [];
    const curveLinePts: string[] = [];
    for (let k = 0; k < samples.length; k++) {
      const cur = samples[k];
      const cx = toEx(cur.pct);
      const cy = toEy(cur.y);
      curveLinePts.push(`${cx.toFixed(1)},${cy.toFixed(1)}`);
      if (k < samples.length - 1) {
        const nxt = samples[k + 1];
        const nx = toEx(nxt.pct);
        const ny = toEy(nxt.y);
        const g = (cur.realGrade + nxt.realGrade) * 0.5;
        const fillCol =
          g > 6.5
            ? '#ef4444'
            : g > 3.2
              ? '#f59e0b'
              : g < -2.0
                ? '#38bdf8'
                : '#4ade80';
        const baseY = ePadT + ePlotH;
        slopePolys.push(
          `<polygon points="${cx.toFixed(1)},${baseY} ${cx.toFixed(1)},${cy.toFixed(1)} ${nx.toFixed(1)},${ny.toFixed(1)} ${nx.toFixed(1)},${baseY}" fill="${fillCol}" opacity="0.88" />`,
        );
      }
    }

    const midElev = Math.round((route.elevationStartM + route.elevationPeakM) * 0.5);
    const totalDistLabel = route.isLapMode
      ? `實距 ${route.realDistanceKm}km × ${selectedLaps} 圈（遊戲 ${(route.distanceKm * selectedLaps).toFixed(1)}km｜${route.compressionRatio}）`
      : `實距 ${route.realDistanceKm}km（遊戲 ${route.distanceKm.toFixed(1)}km｜壓縮 ${route.compressionRatio}）`;

    const segChipsHtml = route.segments
      .map((s) => {
        const slopeTxt = `${s.slope_pct >= 0 ? '+' : ''}${s.slope_pct.toFixed(1)}%`;
        const windTxt =
          s.wind_mps < -0.1
            ? `順${s.wind_mps.toFixed(1)}m/s`
            : s.wind_mps > 0.1
              ? `逆+${s.wind_mps.toFixed(1)}m/s`
              : '無風';
        return `<span class="mk-seg-pill"><b class="mk-seg-num">${s.order}. ${s.label}</b><span class="mk-seg-meta">${s.distance_km}km・坡${slopeTxt}・${windTxt}</span></span>`;
      })
      .join('');

    return `
      <div class="mk-card mk-telemetry-panel">
        <div class="mk-outline-col">
          <div class="mk-checkered-header">
            <span class="mk-checkered-pill">📈 當站路線輪廓${route.isLapMode ? '（環湖）' : ''}</span>
          </div>
          <div class="mk-outline-thumb-wrap">
            <svg class="mk-outline-svg" viewBox="0 0 ${mapSvgW} ${mapSvgH}" aria-label="當站路線地圖輪廓">
              <defs>
                <linearGradient id="mkMeadowBg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#86efac" />
                  <stop offset="100%" stop-color="#4ade80" />
                </linearGradient>
              </defs>
              <!-- Sunny grassy hills & cute cartoon trees -->
              <rect x="0" y="0" width="${mapSvgW}" height="${mapSvgH}" rx="8" fill="url(#mkMeadowBg)" />
              <ellipse cx="32" cy="96" rx="46" ry="20" fill="#22c55e" opacity="0.45" />
              <ellipse cx="160" cy="24" rx="42" ry="18" fill="#bef264" opacity="0.45" />
              <g fill="#15803d" opacity="0.85">
                <circle cx="16" cy="24" r="7" /><circle cx="24" cy="20" r="6" />
                <circle cx="170" cy="86" r="8" /><circle cx="160" cy="92" r="6" />
                <circle cx="14" cy="84" r="6" /><circle cx="174" cy="20" r="6" />
              </g>
              <g fill="#22c55e" opacity="0.9">
                <circle cx="15" cy="22" r="5" /><circle cx="23" cy="18" r="4.5" />
                <circle cx="169" cy="84" r="6" /><circle cx="159" cy="90" r="4.5" />
              </g>
              ${lakeFill}
              <!-- Winding cartoon asphalt road -->
              <polyline points="${polyPoints}" fill="none" stroke="#1e293b" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" />
              <polyline points="${polyPoints}" fill="none" stroke="#ffffff" stroke-width="10.5" stroke-linecap="round" stroke-linejoin="round" />
              <polyline points="${polyPoints}" fill="none" stroke="#64748b" stroke-width="8.2" stroke-linecap="round" stroke-linejoin="round" />
              <polyline points="${polyPoints}" fill="none" stroke="#fde047" stroke-width="1.6" stroke-dasharray="4 4" stroke-linecap="round" stroke-linejoin="round" />
              <!-- Start Pin (Blue) & Finish Pin (Red) -->
              <circle cx="${sx}" cy="${sy}" r="6.5" fill="#2563eb" stroke="#ffffff" stroke-width="2.2" />
              <circle cx="${sx}" cy="${sy}" r="2.2" fill="#ffffff" />
              ${
                route.isLapMode
                  ? ''
                  : `<circle cx="${ex}" cy="${ey}" r="6.5" fill="#ef4444" stroke="#ffffff" stroke-width="2.2" />
                     <circle cx="${ex}" cy="${ey}" r="2.2" fill="#ffffff" />`
              }
            </svg>
          </div>
        </div>

        <div class="mk-elev-col">
          <div class="mk-elev-head">
            <span>⛰️ 海拔 ${route.elevationStartM}m → ${route.elevationPeakM}m・${totalDistLabel}</span>
            <span class="mk-grade-legend">
              <span><i style="background:#4ade80;"></i>平路</span>
              <span><i style="background:#fb923c;"></i>緩坡</span>
              <span><i style="background:#ef4444;"></i>陡坡</span>
            </span>
          </div>
          <svg class="mk-elev-svg" viewBox="0 0 ${elevW} ${elevH}" aria-label="海拔坡度剖面圖">
            <line x1="${ePadL}" y1="${ePadT + 4}" x2="${elevW - ePadR}" y2="${ePadT + 4}" stroke="rgba(255,255,255,0.28)" stroke-dasharray="3 3" />
            <line x1="${ePadL}" y1="${(ePadT + ePlotH * 0.5).toFixed(1)}" x2="${elevW - ePadR}" y2="${(ePadT + ePlotH * 0.5).toFixed(1)}" stroke="rgba(255,255,255,0.28)" stroke-dasharray="3 3" />
            <line x1="${ePadL}" y1="${ePadT + ePlotH}" x2="${elevW - ePadR}" y2="${ePadT + ePlotH}" stroke="rgba(255,255,255,0.65)" />
            <text x="${ePadL - 5}" y="${ePadT + 7}" font-size="9" font-weight="800" fill="#e0f2fe" text-anchor="end">${route.elevationPeakM}m</text>
            <text x="${ePadL - 5}" y="${(ePadT + ePlotH * 0.5 + 3).toFixed(1)}" font-size="9" font-weight="800" fill="#bae6fd" text-anchor="end">${midElev}m</text>
            <text x="${ePadL - 5}" y="${ePadT + ePlotH}" font-size="9" font-weight="800" fill="#e0f2fe" text-anchor="end">${route.elevationStartM}m</text>
            ${slopePolys.join('')}
            <polyline points="${curveLinePts.join(' ')}" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" />
            <text x="${ePadL}" y="${elevH - 5}" font-size="9" font-weight="900" fill="#bbf7d0">起點：${route.segments[0]?.label ?? '起點'}</text>
            <text x="${elevW - ePadR}" y="${elevH - 5}" font-size="9" font-weight="900" fill="#fef08a" text-anchor="end">終點：${route.segments[route.segments.length - 1]?.label ?? '終點'}</text>
          </svg>
          <div class="mk-seg-list">${segChipsHtml}</div>
        </div>
      </div>
    `;
  }

  private solveFlatSpeedKmh(ftpWatts: number, totalMassKg: number, cda: number): number {
    const pWheel = Math.max(120, ftpWatts * 0.97);
    const kAero = 0.5 * 1.225 * Math.max(0.16, cda);
    const kRoll = 0.0045 * Math.max(45, totalMassKg) * 9.80665;
    let v = 10.5;
    for (let i = 0; i < 12; i++) {
      const f = kAero * v * v * v + kRoll * v - pWheel;
      const df = 3 * kAero * v * v + kRoll;
      v = Math.max(4, v - f / Math.max(0.01, df));
    }
    return v * 3.6;
  }

  private computeBuildTelemetry(
    char: ReturnType<typeof getCharacterById>,
    bike: BikeCatalogItem,
    wheel: WheelCatalogItem,
    save: SaveData,
  ): {
    bikeWeightKg: number;
    totalMassKg: number;
    effectiveCda: number;
    flatSpeedKmh: number;
    climbWPerKg: number;
    crosswindStability: number;
    sprintMult: number;
  } {
    const boost = save.trainingBoosts?.[char.id];
    const ftp = char.physics.ftpWatts + (boost?.ftpBonus ?? 0);
    const bikeWeightKg = Math.max(6.3, bike.bikeWeightKg - wheel.weightReductionKg);
    const totalMassKg = char.physics.weightKg + bikeWeightKg;
    const effectiveCda = Math.max(
      0.18,
      char.physics.cda * (1 - bike.aeroDragReduction) * (1 - wheel.aeroDragReduction),
    );
    const flatSpeedKmh = this.solveFlatSpeedKmh(ftp, totalMassKg, effectiveCda);
    const climbWPerKg = (ftp * (1 + bike.climbBonus * 0.35)) / totalMassKg;
    const crosswindStability = Math.round(bike.crosswindStability * 0.35 + wheel.crosswindStability * 0.65);
    const sprintMult =
      (char.physics.sprintMultiplier + (boost?.sprintBonus ?? 0)) *
      (1 + wheel.sprintBurstBonus + bike.burstBonus);
    return {
      bikeWeightKg,
      totalMassKg,
      effectiveCda,
      flatSpeedKmh,
      climbWPerKg,
      crosswindStability,
      sprintMult,
    };
  }

  private formatStatDelta(
    diff: number,
    unit: string,
    decimals: number,
    lowerIsBetter = false,
  ): string {
    const threshold = decimals === 0 ? 0.5 : Math.pow(10, -decimals) * 0.5;
    if (Math.abs(diff) < threshold) {
      return '<span class="garage-delta-tag flat">—</span>';
    }
    const isGood = lowerIsBetter ? diff < 0 : diff > 0;
    const sign = diff > 0 ? '+' : '';
    const cls = isGood ? 'pos' : 'neg';
    return `<span class="garage-delta-tag ${cls}">${sign}${diff.toFixed(decimals)}${unit}</span>`;
  }

  private buildCelRoadBikeSvg(opts: {
    idPrefix: string;
    bike: BikeCatalogItem;
    wheel: WheelCatalogItem;
    primaryHex: string;
    secondaryHex: string;
    highlightHex: string;
    rimHex: string;
    finishId: PaintFinishId;
    patternId?: PaintPatternId;
    stickers?: BikeStickersConfig;
    lighting: 'noon' | 'sunset' | 'night';
    forceTriSpoke?: boolean;
    compact?: boolean;
  }): string {
    const {
      idPrefix,
      bike,
      wheel,
      primaryHex,
      secondaryHex,
      highlightHex,
      rimHex,
      finishId,
      patternId = 'solid',
      stickers,
      lighting,
      forceTriSpoke = false,
      compact = false,
    } = opts;

    const rimDepthMm = wheel.rimDepthMm;
    const isDeepCarbon = rimDepthMm >= 45 || Boolean(bike.isAeroLegend);
    const isAlloyWheel = wheel.tier === 1 && !forceTriSpoke && !bike.isAeroLegend;
    const isTriSpoke = forceTriSpoke || wheel.tier >= 2 || rimDepthMm >= 35 || Boolean(bike.isAeroLegend);
    const rimThick = isDeepCarbon ? (rimDepthMm >= 58 ? 8.6 : 7.4) : rimDepthMm >= 33 ? 5.8 : 4.4;

    const profile = bike.tubeProfile;
    const isAeroFrame = profile === 'aero_pro' || Boolean(bike.isAeroLegend);
    const isClimbFrame = profile === 'climb_sl';
    const isAlloyFrame = profile === 'alloy_round';

    const frameFill =
      finishId === 'chameleon'
        ? `url(#${idPrefix}-chameleonGrad)`
        : finishId === 'matte'
          ? `url(#${idPrefix}-matteGrad)`
          : `url(#${idPrefix}-glossGrad)`;

    const specOpacity = finishId === 'matte' ? '0.24' : finishId === 'chameleon' ? '0.96' : '0.92';
    const specColor =
      lighting === 'night' ? '#fef08a' : lighting === 'sunset' ? '#fff7ed' : '#ffffff';

    const seatStayJoinY = isAeroFrame ? 63 : 51;
    const downTubeHalf = isAeroFrame ? 4.8 : isClimbFrame ? 3.2 : 3.9;
    const topTubeHalf = isAeroFrame ? 3.4 : isClimbFrame ? 2.4 : 2.9;

    const rotorOuter =
      wheel.rotorStyle === 'pro_dark' ? '#334155' : wheel.rotorStyle === 'cooling' ? '#e2e8f0' : '#cbd5e1';
    const rotorSpider =
      wheel.rotorStyle === 'pro_dark' ? '#090d1a' : wheel.rotorStyle === 'cooling' ? '#64748b' : '#475569';

    // Helper: Polar point around wheel center
    const pt = (cx: number, cy: number, r: number, deg: number): [number, number] => {
      const rad = (deg * Math.PI) / 180;
      return [cx + Math.cos(rad) * r, cy + Math.sin(rad) * r];
    };

    // Helper: Render either stylized cel-shaded 3-spoke aero road wheel OR crisp bladed-spoke road wheel
    const renderWheel = (cx: number, cy: number, wheelTag: string, rotOffsetDeg: number): string => {
      const tireR = 37.5;
      const purpleLipR = 34.3;
      const rimCenterR = 33.2 - rimThick * 0.5;
      const innerRimR = Math.max(22, 33.2 - rimThick);

      // Curved arc paths for clean white road tire sidewall lettering (strictly right-side-up)
      const [tlx1, tly1] = pt(cx, cy, tireR - 0.1, -152);
      const [tlx2, tly2] = pt(cx, cy, tireR - 0.1, -98);
      const [brx1, bry1] = pt(cx, cy, tireR + 0.3, 82);
      const [brx2, bry2] = pt(cx, cy, tireR + 0.3, 22);

      let spokesSvg = '';
      if (isTriSpoke) {
        // Bold sculpted 3-spoke aero blades inspired by reference anime style
        const blades: string[] = [];
        for (let k = 0; k < 3; k++) {
          const baseA = rotOffsetDeg + k * 120;
          const [h1x, h1y] = pt(cx, cy, 7.2, baseA - 18);
          const [h2x, h2y] = pt(cx, cy, 7.2, baseA + 18);
          const [m1x, m1y] = pt(cx, cy, innerRimR * 0.54, baseA - 7);
          const [m2x, m2y] = pt(cx, cy, innerRimR * 0.54, baseA + 12);
          const [e1x, e1y] = pt(cx, cy, innerRimR + 1.4, baseA - 11);
          const [e2x, e2y] = pt(cx, cy, innerRimR + 1.4, baseA + 16);
          const [sp1x, sp1y] = pt(cx, cy, 10.5, baseA - 7);
          const [sp2x, sp2y] = pt(cx, cy, innerRimR - 1.2, baseA - 4);
          blades.push(`
            <path d="M ${h1x.toFixed(1)} ${h1y.toFixed(1)} Q ${m1x.toFixed(1)} ${m1y.toFixed(1)}, ${e1x.toFixed(1)} ${e1y.toFixed(1)} L ${e2x.toFixed(1)} ${e2y.toFixed(1)} Q ${m2x.toFixed(1)} ${m2y.toFixed(1)}, ${h2x.toFixed(1)} ${h2y.toFixed(1)} Z"
              fill="url(#${idPrefix}-triSpokeGrad)" stroke="#090d1a" stroke-width="1.65" stroke-linejoin="round" />
            <line x1="${sp1x.toFixed(1)}" y1="${sp1y.toFixed(1)}" x2="${sp2x.toFixed(1)}" y2="${sp2y.toFixed(1)}"
              stroke="rgba(255,255,255,0.72)" stroke-width="1.35" stroke-linecap="round" />
          `);
        }
        spokesSvg = blades.join('');
      } else {
        const lines: string[] = [];
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + (rotOffsetDeg * Math.PI) / 180;
          const x2 = cx + Math.cos(a) * (innerRimR + 1);
          const y2 = cy + Math.sin(a) * (innerRimR + 1);
          lines.push(
            `<line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#cbd5e1" stroke-width="1.0" opacity="0.78" />`,
          );
        }
        spokesSvg = lines.join('');
      }

      // Upper-left cel-shaded specular arc on rim
      const [sx1, sy1] = pt(cx, cy, rimCenterR, -148);
      const [sx2, sy2] = pt(cx, cy, rimCenterR, -74);
      // Warm ground bounce reflection arc on bottom of rim
      const [gx1, gy1] = pt(cx, cy, purpleLipR, 62);
      const [gx2, gy2] = pt(cx, cy, purpleLipR, 118);

      return `
        <g>
          <defs>
            <path id="${idPrefix}-twTop-${wheelTag}" d="M ${tlx1.toFixed(1)} ${tly1.toFixed(1)} A ${tireR} ${tireR} 0 0 1 ${tlx2.toFixed(1)} ${tly2.toFixed(1)}" />
            <path id="${idPrefix}-twBot-${wheelTag}" d="M ${brx1.toFixed(1)} ${bry1.toFixed(1)} A ${tireR} ${tireR} 0 0 0 ${brx2.toFixed(1)} ${bry2.toFixed(1)}" />
          </defs>
          <!-- Spokes / Stylized 3-Spoke Aero Blades -->
          ${spokesSvg}
          <!-- Deep-Section / Alloy Rim Body with Dark Anime Ink Outline -->
          <circle cx="${cx}" cy="${cy}" r="${rimCenterR.toFixed(1)}" fill="none" stroke="#090d1a" stroke-width="${(rimThick + 2.4).toFixed(1)}" />
          <circle cx="${cx}" cy="${cy}" r="${rimCenterR.toFixed(1)}" fill="none" stroke="${isAlloyWheel ? '#cbd5e1' : `url(#${idPrefix}-rimBodyGrad)`}" stroke-width="${rimThick.toFixed(1)}" />
          <!-- Bold Purple/Magenta Metallic Outer Rim Lip (Reference Signature Accent) -->
          <circle cx="${cx}" cy="${cy}" r="${purpleLipR.toFixed(1)}" fill="none" stroke="url(#${idPrefix}-purpleRimGrad)" stroke-width="2.2" />
          <!-- Slim 700c Slick Road Tire with Crisp Dark Ink Outline -->
          <circle cx="${cx}" cy="${cy}" r="${tireR.toFixed(1)}" fill="none" stroke="#090d1a" stroke-width="5.6" />
          <circle cx="${cx}" cy="${cy}" r="${tireR.toFixed(1)}" fill="none" stroke="#181822" stroke-width="3.6" />
          <!-- Clean White Tire Sidewall Lettering -->
          ${
            compact
              ? ''
              : `
                <text font-size="3.9" font-weight="900" fill="rgba(248, 250, 252, 0.9)" letter-spacing="0.55" font-family="sans-serif">
                  <textPath href="#${idPrefix}-twTop-${wheelTag}" startOffset="12%">TW-PRO</textPath>
                </text>
                <text font-size="3.7" font-weight="900" fill="rgba(248, 250, 252, 0.86)" letter-spacing="0.45" font-family="sans-serif">
                  <textPath href="#${idPrefix}-twBot-${wheelTag}" startOffset="8%">AERO-700</textPath>
                </text>
              `
          }
          <!-- Cel-Shaded Rim Specular Arc & Ground Bounce Glow -->
          <path d="M ${sx1.toFixed(1)} ${sy1.toFixed(1)} A ${rimCenterR.toFixed(1)} ${rimCenterR.toFixed(1)} 0 0 1 ${sx2.toFixed(1)} ${sy2.toFixed(1)}"
            fill="none" stroke="rgba(255,255,255,0.82)" stroke-width="1.6" stroke-linecap="round" />
          <path d="M ${gx1.toFixed(1)} ${gy1.toFixed(1)} A ${purpleLipR.toFixed(1)} ${purpleLipR.toFixed(1)} 0 0 1 ${gx2.toFixed(1)} ${gy2.toFixed(1)}"
            fill="none" stroke="${lighting === 'night' ? '#67e8f9' : '#fef08a'}" stroke-width="2.0" stroke-linecap="round" opacity="0.88" />
        </g>
      `;
    };

    const routingOverlay = isAlloyFrame
      ? `
        <path d="M 186 46 Q 168 58, 126 92" fill="none" stroke="#090d1a" stroke-width="1.4" stroke-dasharray="2.5 1.5" opacity="0.85" />
        <path d="M 184 44 Q 145 50, 110 51" fill="none" stroke="#090d1a" stroke-width="1.2" opacity="0.8" />
      `
      : profile === 'carbon_semi'
        ? `
          <path d="M 188 42 Q 181 47, 175 53" fill="none" stroke="#090d1a" stroke-width="1.5" opacity="0.88" />
          <circle cx="175" cy="53" r="1.8" fill="#090d1a" />
        `
        : '';

    const matteWeaveOverlay =
      finishId === 'matte'
        ? `
          <g opacity="0.46">
            <polygon points="122,${(100 - downTubeHalf).toFixed(1)} 184,${(55 - downTubeHalf * 0.85).toFixed(1)} 187,${(59 + downTubeHalf * 0.7).toFixed(1)} 125,${(103 + downTubeHalf * 0.5).toFixed(1)}" fill="url(#${idPrefix}-matteWeave)" />
            <polygon points="109,${(48 - topTubeHalf * 0.7).toFixed(1)} 182,${(43 - topTubeHalf * 0.8).toFixed(1)} 183,${(44 + topTubeHalf * 0.85).toFixed(1)} 110,${(49 + topTubeHalf * 0.8).toFixed(1)}" fill="url(#${idPrefix}-matteWeave)" />
          </g>
        `
        : '';

    const patternDefs = buildBikePatternDefsSvg(
      idPrefix,
      patternId,
      primaryHex,
      secondaryHex,
      highlightHex,
      rimHex,
    );
    const patternFillRef = getPatternFillRef(idPrefix, patternId);

    const frameTubesPolygons = `
      <polygon points="66,98.2 122,96.4 122,103.6 66,101.8" />
      <polygon points="65,98.5 112,${(seatStayJoinY - 1.6).toFixed(1)} 114,${(seatStayJoinY + 2.4).toFixed(1)} 67,101.5" />
      <polygon points="118.5,100 125.5,100 111.5,48 105.5,48" />
      <polygon points="119,${(100 - downTubeHalf * 0.95).toFixed(1)} 183,${(54 - downTubeHalf * 0.8).toFixed(1)} 187,${(58 + downTubeHalf * 0.72).toFixed(1)} 125,${(103 + downTubeHalf * 0.55).toFixed(1)}" />
      <polygon points="107,${(48 - topTubeHalf * 0.75).toFixed(1)} 182,${(42.5 - topTubeHalf * 0.85).toFixed(1)} 184,${(44.5 + topTubeHalf * 0.9).toFixed(1)} 109,${(50 + topTubeHalf * 0.8).toFixed(1)}" />
      <polygon points="180.5,40.5 186.8,41.2 189.2,58.5 182.6,58.5" />
    `;

    const patternOverlaySvg = patternFillRef
      ? `<rect x="60" y="36" width="136" height="76" fill="${patternFillRef}" clip-path="url(#${idPrefix}-frameClip)" opacity="${finishId === 'matte' ? '0.84' : '0.94'}" />`
      : '';

    const stickersOverlaySvg = renderBikeSvgStickers(stickers, compact);

    const flareCore = lighting === 'night' ? '#e0f2fe' : '#fffbeb';
    const flareMid = lighting === 'night' ? '#e879f9' : '#fde047';
    const flareEdge = lighting === 'night' ? '#22d3ee' : '#fb923c';

    return `
      <svg class="garage-live-bike-svg ${finishId === 'chameleon' ? 'chameleon-tilt' : ''}" ${compact ? '' : 'id="garage-bike-svg"'} viewBox="0 0 280 158" aria-label="公路車賽璐璐動漫預覽">
        <defs>
          <!-- Cel-Shaded Frame Glossy / Matte / Chameleon Gradients -->
          <linearGradient id="${idPrefix}-glossGrad" x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stop-color="${highlightHex}" />
            <stop offset="28%" stop-color="${primaryHex}" />
            <stop offset="72%" stop-color="${primaryHex}" />
            <stop offset="100%" stop-color="${secondaryHex}" />
          </linearGradient>
          <linearGradient id="${idPrefix}-matteGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${primaryHex}" />
            <stop offset="100%" stop-color="${secondaryHex}" />
          </linearGradient>
          <linearGradient id="${idPrefix}-chameleonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#22d3ee" />
            <stop offset="35%" stop-color="#a855f7" />
            <stop offset="70%" stop-color="#ec4899" />
            <stop offset="100%" stop-color="#facc15" />
          </linearGradient>

          <!-- Signature Bold Purple/Magenta Metallic Fork & Rim Accents (from reference) -->
          <linearGradient id="${idPrefix}-purpleForkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#fdf4ff" />
            <stop offset="24%" stop-color="#e879f9" />
            <stop offset="62%" stop-color="#9333ea" />
            <stop offset="100%" stop-color="#4c1d95" />
          </linearGradient>
          <linearGradient id="${idPrefix}-purpleRimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#f5d0fe" />
            <stop offset="45%" stop-color="#d946ef" />
            <stop offset="100%" stop-color="#7e22ce" />
          </linearGradient>

          <!-- Cel-Shaded Cyan-Teal / Rim-Harmonized Tri-Spoke & Deep Rim Gradients -->
          <linearGradient id="${idPrefix}-triSpokeGrad" x1="10%" y1="0%" x2="90%" y2="100%">
            <stop offset="0%" stop-color="#67e8f9" />
            <stop offset="38%" stop-color="${bike.isAeroLegend ? '#06b6d4' : rimHex}" />
            <stop offset="100%" stop-color="#0e4d64" />
          </linearGradient>
          <linearGradient id="${idPrefix}-rimBodyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#22d3ee" />
            <stop offset="52%" stop-color="#0891b2" />
            <stop offset="100%" stop-color="#0f2942" />
          </linearGradient>

          <!-- Glowing Ground Light Reflection Streak under Tires -->
          <radialGradient id="${idPrefix}-groundFlare" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="${flareCore}" stop-opacity="0.98" />
            <stop offset="34%" stop-color="${flareMid}" stop-opacity="0.82" />
            <stop offset="68%" stop-color="${flareEdge}" stop-opacity="0.38" />
            <stop offset="100%" stop-color="${flareEdge}" stop-opacity="0" />
          </radialGradient>

          <pattern id="${idPrefix}-matteWeave" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="3" height="3" fill="rgba(255,255,255,0.22)" />
            <rect x="3" y="3" width="3" height="3" fill="rgba(0,0,0,0.28)" />
          </pattern>

          <clipPath id="${idPrefix}-frameClip">
            ${frameTubesPolygons}
          </clipPath>
          ${patternDefs}
        </defs>

        <!-- Ground Contact Shadow & Luminous Anime Ground Light Reflections -->
        <ellipse cx="139" cy="142" rx="108" ry="6.5" fill="rgba(9, 13, 26, 0.42)" />
        <ellipse cx="66" cy="141" rx="40" ry="6.2" fill="url(#${idPrefix}-groundFlare)" />
        <ellipse cx="212" cy="141" rx="44" ry="6.6" fill="url(#${idPrefix}-groundFlare)" />
        <line x1="22" y1="141.5" x2="258" y2="141.5" stroke="${flareCore}" stroke-width="1.3" opacity="0.58" stroke-linecap="round" />

        <!-- Rear & Front Road Wheels (Slim 700c Tires + White Sidewall Lettering + Purple Lip + Tri-Spoke/Bladed) -->
        ${renderWheel(66, 100, 'r', -100)}
        ${renderWheel(212, 100, 'f', -78)}

        <!-- Detailed Slotted Disc Brake Rotors (Front & Rear) with Purple/Cyan Anodized Center-Lock -->
        <g>
          <circle cx="66" cy="100" r="11.8" fill="none" stroke="#090d1a" stroke-width="3.4" />
          <circle cx="66" cy="100" r="11.8" fill="none" stroke="${rotorOuter}" stroke-width="2.0" stroke-dasharray="3.2 1.6" />
          <circle cx="66" cy="100" r="7.2" fill="${rotorSpider}" stroke="#090d1a" stroke-width="1.3" />
          <circle cx="66" cy="100" r="4.0" fill="#e879f9" stroke="#090d1a" stroke-width="1.0" />

          <circle cx="212" cy="100" r="11.8" fill="none" stroke="#090d1a" stroke-width="3.4" />
          <circle cx="212" cy="100" r="11.8" fill="none" stroke="${rotorOuter}" stroke-width="2.0" stroke-dasharray="3.2 1.6" />
          <circle cx="212" cy="100" r="7.2" fill="${rotorSpider}" stroke="#090d1a" stroke-width="1.3" />
          <circle cx="212" cy="100" r="4.0" fill="#e879f9" stroke="#090d1a" stroke-width="1.0" />
          <circle cx="212" cy="100" r="1.9" fill="#f8fafc" />
        </g>

        <!-- Stepped Rear Cassette, Metallic Chain & Anime Rear Derailleur -->
        <g>
          <circle cx="66" cy="100" r="9.4" fill="#475569" stroke="#090d1a" stroke-width="1.2" />
          <circle cx="66" cy="100" r="6.6" fill="#94a3b8" stroke="#090d1a" stroke-width="1.0" />
          <circle cx="66" cy="100" r="3.8" fill="#e2e8f0" stroke="#090d1a" stroke-width="0.9" />
          <line x1="66" y1="91" x2="122" y2="89" stroke="#090d1a" stroke-width="2.6" />
          <line x1="66" y1="91" x2="122" y2="89" stroke="#cbd5e1" stroke-width="1.2" stroke-dasharray="3 1.5" />
          <line x1="69" y1="111" x2="122" y2="109" stroke="#090d1a" stroke-width="2.6" />
          <line x1="69" y1="111" x2="122" y2="109" stroke="#cbd5e1" stroke-width="1.2" stroke-dasharray="3 1.5" />
          <path d="M 66 100 L 71 114 L 64 117" fill="none" stroke="#090d1a" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M 66 100 L 71 114 L 64 117" fill="none" stroke="#9333ea" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round" />
          <circle cx="71" cy="114" r="2.3" fill="#e879f9" stroke="#090d1a" stroke-width="1.0" />
        </g>

        <!-- Sculpted Aerodynamic Road Frame (Crisp Dark Anime Ink Outlines + Cel-Shaded Polygons) -->
        <g stroke="#090d1a" stroke-linejoin="round" stroke-linecap="round">
          <!-- Chainstays -->
          <polygon points="66,98.2 122,96.4 122,103.6 66,101.8" fill="${frameFill}" stroke-width="2.1" />
          <!-- Dropped Aero Seatstays -->
          <polygon points="65,98.5 112,${(seatStayJoinY - 1.6).toFixed(1)} 114,${(seatStayJoinY + 2.4).toFixed(1)} 67,101.5" fill="${frameFill}" stroke-width="2.0" />
          <!-- Aero Seatpost -->
          <polygon points="105.5,48 110.5,48.5 106.5,29.5 101.5,29.5" fill="#1e293b" stroke-width="2.0" />
          <line x1="104.2" y1="45" x2="102.5" y2="32" stroke="rgba(255,255,255,0.6)" stroke-width="1.1" />
          <!-- Seat Tube -->
          <polygon points="118.5,100 125.5,100 111.5,48 105.5,48" fill="${frameFill}" stroke-width="2.2" />
          <!-- Aero Down Tube -->
          <polygon points="119,${(100 - downTubeHalf * 0.95).toFixed(1)} 183,${(54 - downTubeHalf * 0.8).toFixed(1)} 187,${(58 + downTubeHalf * 0.72).toFixed(1)} 125,${(103 + downTubeHalf * 0.55).toFixed(1)}"
            fill="${frameFill}" stroke-width="2.3" />
          <!-- Top Tube -->
          <polygon points="107,${(48 - topTubeHalf * 0.75).toFixed(1)} 182,${(42.5 - topTubeHalf * 0.85).toFixed(1)} 184,${(44.5 + topTubeHalf * 0.9).toFixed(1)} 109,${(50 + topTubeHalf * 0.8).toFixed(1)}"
            fill="${frameFill}" stroke-width="2.2" />
          <!-- Head Tube -->
          <polygon points="180.5,40.5 186.8,41.2 189.2,58.5 182.6,58.5" fill="${frameFill}" stroke-width="2.2" />
          <!-- Custom Paint Pattern Clipped to Frame Tubes -->
          ${patternOverlaySvg}
          <!-- Re-stroke crisp dark ink outlines over pattern so tube edges stay razor sharp -->
          ${patternOverlaySvg ? `<g fill="none" stroke="#090d1a" stroke-width="2.0">${frameTubesPolygons}</g>` : ''}
          <!-- Purple/Magenta Anodized Headset Cap -->
          <rect x="180.2" y="38.2" width="7.2" height="3.2" rx="1.2" fill="#d946ef" stroke-width="1.4" />

          <!-- Signature Bold Purple/Magenta Metallic Bladed Aero Road Fork (Reference Style!) -->
          <polygon points="182.4,56.5 188.8,56.0 214.2,99.4 209.6,100.8" fill="url(#${idPrefix}-purpleForkGrad)" stroke-width="2.2" />
          <line x1="186.2" y1="60.5" x2="210.2" y2="95.2" stroke="#ffffff" stroke-width="1.8" opacity="0.92" />
          <line x1="188.0" y1="62.0" x2="211.6" y2="96.0" stroke="#f5d0fe" stroke-width="0.9" opacity="0.85" />
        </g>

        <!-- Hard-Edged Cel Shadow Underside + Specular Highlight Streaks on Frame Tubes -->
        <g fill="none" stroke-linecap="round">
          <!-- Crisp underside cel shadow line -->
          <path d="M 125 103 L 185 59" stroke="rgba(9, 13, 26, 0.34)" stroke-width="2.2" />
          <path d="M 111 51.5 L 181 46.8" stroke="rgba(9, 13, 26, 0.28)" stroke-width="1.6" />
          <!-- Razor-sharp anime specular highlights -->
          <g stroke="${specColor}" stroke-width="${finishId === 'matte' ? '1.2' : '2.2'}" opacity="${specOpacity}">
            <path d="M 111 47.4 L 178 42.6" />
            <path d="M 124 94.5 L 179 54.5" />
            <path d="M 73 94.8 L 109 ${(seatStayJoinY + 1).toFixed(1)}" stroke-width="1.3" />
          </g>
        </g>

        ${matteWeaveOverlay}
        ${routingOverlay}
        <!-- Custom Taiwanese Local-Themed Frame Stickers -->
        ${stickersOverlaySvg}

        <!-- Slim Racing Road Saddle -->
        <g stroke="#090d1a" stroke-linejoin="round" stroke-linecap="round">
          <path d="M 88 28.5 Q 103 26.2, 118 28.8 L 114 31.6 Q 101 30.8, 90 31.2 Z" fill="#0f172a" stroke-width="1.8" />
          <path d="M 92 28.5 Q 104 27.3, 114 28.7" fill="none" stroke="#22d3ee" stroke-width="1.2" />
        </g>

        <!-- Authentic Road Bike Drop Handlebars (彎把) + STI Brake/Shift Hoods -->
        <g fill="none" stroke-linecap="round" stroke-linejoin="round">
          <!-- Stem -->
          <path d="M 183 40 L 201 35.5" stroke="#090d1a" stroke-width="6.8" />
          <path d="M 183.5 40 L 200.5 35.5" stroke="${isAeroFrame ? frameFill : '#334155'}" stroke-width="3.0" />
          <!-- Curved Road Drop Handlebar -->
          <path d="M 200 35.5 L 212 36.8 C 223 37.8, 223.5 55.2, 211 55.6 L 198 55.2" stroke="#090d1a" stroke-width="6.4" />
          <path d="M 200 35.5 L 212 36.8 C 222.5 37.8, 223 55.0, 211 55.4 L 198 55.0" stroke="#1e293b" stroke-width="3.2" />
          <!-- Bar tape cel highlight & magenta bar-end plug -->
          <path d="M 213 38 C 221 39.5, 221.5 52.5, 211 54.4" stroke="#64748b" stroke-width="1.2" stroke-dasharray="2.5 2" />
          <circle cx="198" cy="55.2" r="2.0" fill="#e879f9" stroke="#090d1a" stroke-width="1.1" />
          <!-- Upright STI Brake/Shift Hood & Curved Brake Lever Blade -->
          <path d="M 209 36.5 L 213.5 29.8 Q 217 29.5, 217.5 34.5 L 214.5 38.5 Z" fill="#0f172a" stroke="#090d1a" stroke-width="1.8" />
          <path d="M 216.2 35.8 Q 221.5 42.5, 218.8 50.5" stroke="#090d1a" stroke-width="3.4" />
          <path d="M 216.2 35.8 Q 221.2 42.5, 218.6 50.2" stroke="#e2e8f0" stroke-width="1.4" />
        </g>

        <!-- 50/34T Aero Road Crankset & Pedal -->
        <g>
          <circle cx="122" cy="100" r="11.5" fill="#0f172a" stroke="#090d1a" stroke-width="2.2" />
          <circle cx="122" cy="100" r="8.2" fill="none" stroke="${bike.isAeroLegend ? '#ffd426' : '#38bdf8'}" stroke-width="1.5" stroke-dasharray="4 2" />
          <line x1="122" y1="100" x2="133" y2="114.5" stroke="#090d1a" stroke-width="5.2" stroke-linecap="round" />
          <line x1="122" y1="100" x2="133" y2="114.5" stroke="#e2e8f0" stroke-width="2.4" stroke-linecap="round" />
          <rect x="129" y="113.5" width="9.5" height="3.2" rx="1.4" fill="#d946ef" stroke="#090d1a" stroke-width="1.2" />
          <circle cx="122" cy="100" r="3.0" fill="#e879f9" stroke="#090d1a" stroke-width="1.1" />
        </g>

        ${
          lighting === 'night' && !compact
            ? '<polygon points="215,37 278,12 278,64" fill="rgba(254, 240, 138, 0.44)" />'
            : ''
        }
      </svg>
    `;
  }

  private renderBikePreviewSvg(
    bike: BikeCatalogItem,
    wheel: WheelCatalogItem,
    paintColor: ReturnType<typeof getPaintColorById>,
    finishId: PaintFinishId,
    patternId: PaintPatternId,
    stickers: BikeStickersConfig,
    lighting: 'noon' | 'sunset' | 'night',
    triggerSpringLock: boolean,
    showSparkleBurst: boolean,
  ): string {
    const rimDepthMm = wheel.rimDepthMm;
    const isLegend = Boolean(bike.isAeroLegend);
    const partView = this.garagePartView;

    const bgGrad =
      lighting === 'night'
        ? 'linear-gradient(160deg, #0b1437 0%, #1e295e 56%, #312e81 100%)'
        : lighting === 'sunset'
          ? 'linear-gradient(160deg, #1e3a8a 0%, #c2410c 46%, #fb923c 78%, #fef08a 100%)'
          : 'linear-gradient(160deg, #0284c7 0%, #38bdf8 52%, #e0f2fe 100%)';

    const finishLabel =
      finishId === 'chameleon' ? '✨ 變色龍虹彩' : finishId === 'matte' ? '🖤 消光碳紋' : '💎 亮光清漆';
    const patternDef = getPaintPatternById(patternId);
    const wheelTag = `${rimDepthMm}mm`;

    let pillText = '';
    let stageContentHtml = '';
    let inspectTarget: 'bike' | 'wheel' | 'drivetrain' = 'bike';

    if (partView === 'wheel') {
      inspectTarget = 'wheel';
      pillText = `⚙️ 輪組特寫・${wheel.rimDepthMm}mm・${wheel.wheelWeightKg.toFixed(2)}kg`;
      const wheelSrc = wheel.previewImage ?? 'assets/sprites/garage/wheel_carbon_stealth.png';
      const wheelFilter = wheel.previewFilter ? `filter:${wheel.previewFilter};` : '';
      stageContentHtml = `
        <img class="garage-anime-part-img garage-part-wheel" src="${wheelSrc}" alt="${wheel.name}" style="${wheelFilter}" draggable="false" />
      `;
    } else if (partView === 'drivetrain') {
      inspectTarget = 'drivetrain';
      pillText = `⛓️ 傳動系統・${wheel.cassetteRange}`;
      const dtFilter =
        bike.tier >= 4
          ? 'sepia(0.28) saturate(1.45) contrast(1.08)'
          : bike.tier === 3
            ? 'contrast(1.1) brightness(0.96)'
            : bike.tier === 1
              ? 'brightness(1.12) contrast(0.95)'
              : '';
      stageContentHtml = `
        <img class="garage-anime-part-img garage-part-drivetrain" src="${DRIVETRAIN_PREVIEW_IMAGE}" alt="曲柄大盤與後變傳動系統" style="${dtFilter ? `filter:${dtFilter};` : ''}" draggable="false" />
      `;
    } else if (partView === 'custom_svg') {
      inspectTarget = 'bike';
      pillText = `${isLegend ? '🦅 傳說空力・' : ''}${finishLabel}・${patternDef.name}・${wheelTag}`;
      stageContentHtml = this.buildCelRoadBikeSvg({
        idPrefix: 'garage',
        bike,
        wheel,
        primaryHex: isLegend ? '#06b6d4' : paintColor.primaryHex,
        secondaryHex: isLegend ? '#0e4d64' : paintColor.secondaryHex,
        highlightHex: isLegend ? '#cffafe' : paintColor.highlightHex,
        rimHex: isLegend ? '#22d3ee' : paintColor.rimHex,
        finishId,
        patternId,
        stickers,
        lighting,
        forceTriSpoke: isLegend,
      });
    } else {
      // Default: Crisp cel-shaded anime road bike illustration from reference artwork
      inspectTarget = 'bike';
      pillText = `🚲 ${bike.modelCode}・${bike.bikeWeightKg.toFixed(1)}kg・${wheelTag}`;
      const bikeSrc = bike.previewImage ?? 'assets/sprites/garage/bike_alloy_silver.png';
      const baseFilter = bike.previewFilter ? `${bike.previewFilter} ` : '';
      const chamClass = finishId === 'chameleon' ? 'chameleon-tilt' : '';
      stageContentHtml = `
        <img class="garage-anime-part-img garage-part-bike ${chamClass}" src="${bikeSrc}" alt="${bike.name}" style="${baseFilter ? `filter:${baseFilter.trim()};` : ''}" draggable="false" />
      `;
    }

    return `
      <div class="garage-part-view-bar interactive" role="tablist" aria-label="零件外觀檢視切換">
        <button type="button" class="g-part-tab ${partView === 'bike' ? 'active' : ''}" data-gview="bike">🚲 整車外觀</button>
        <button type="button" class="g-part-tab ${partView === 'wheel' ? 'active' : ''}" data-gview="wheel">⚙️ 輪組特寫</button>
        <button type="button" class="g-part-tab ${partView === 'drivetrain' ? 'active' : ''}" data-gview="drivetrain">⛓️ 傳動系統</button>
        <button type="button" class="g-part-tab ${partView === 'custom_svg' ? 'active' : ''}" data-gview="custom_svg">🎨 塗裝貼紙</button>
      </div>
      <div class="garage-live-bike-stage" id="garage-bike-stage" style="background:${bgGrad};" data-finish="${finishId}" data-part-view="${partView}">
        ${lighting === 'night' ? '<div class="garage-streetlight-glow" aria-hidden="true"></div>' : ''}
        <div class="garage-stage-specular" aria-hidden="true"></div>
        <div class="garage-finish-pill">${pillText}</div>
        ${triggerSpringLock ? '<div class="garage-lock-ring" aria-hidden="true"></div>' : ''}
        ${showSparkleBurst ? '<div class="garage-sparkle-burst" aria-hidden="true"><i>✦</i><i>✧</i><i>✦</i><i>✨</i></div>' : ''}
        <div class="garage-tilt-rig ${triggerSpringLock ? 'spring-lock-bounce' : ''}" id="garage-tilt-rig">
          ${stageContentHtml}
        </div>
        <div class="garage-tilt-hint">👆 拖曳旋轉檢視</div>
        <button type="button" class="garage-zoom-btn interactive" id="btn-garage-inspect" data-inspect-part="${inspectTarget}" title="放大檢視零件細節外觀">🔍 放大檢視零件</button>
        <div class="garage-light-switch interactive">
          <button type="button" class="g-light-btn ${lighting === 'noon' ? 'active' : ''}" data-glight="noon">☀️ 正午</button>
          <button type="button" class="g-light-btn ${lighting === 'sunset' ? 'active' : ''}" data-glight="sunset">🌇 夕陽</button>
          <button type="button" class="g-light-btn ${lighting === 'night' ? 'active' : ''}" data-glight="night">🌙 夜騎</button>
        </div>
      </div>
    `;
  }

  private renderGaragePartLightbox(
    bike: BikeCatalogItem,
    wheel: WheelCatalogItem,
  ): string {
    const mode = this.garageInspectLightbox;
    if (mode === 'none') return '';

    const rotorLabel =
      wheel.rotorStyle === 'pro_dark'
        ? '黑化中鎖競賽碟盤'
        : wheel.rotorStyle === 'cooling'
          ? '散熱鰭片碟盤'
          : '標準鋼製碟盤';

    let title = '';
    let subtitle = '';
    let imgSrc = '';
    let imgFilter = '';
    let calloutBadge = '';
    let specsHtml = '';
    let extraActionHtml = '';

    if (mode === 'wheel') {
      title = wheel.name;
      subtitle = `${wheel.brandName}・${wheel.tierLabel}`;
      imgSrc = wheel.previewImage ?? 'assets/sprites/garage/wheel_carbon_stealth.png';
      imgFilter = wheel.previewFilter ?? '';
      calloutBadge = `⚙️ 框高 ${wheel.rimDepthMm}mm・前碟盤＋後飛輪雙輪特寫`;
      specsHtml = `
        <div class="g-lb-spec"><span>輪組重量</span><b>${wheel.wheelWeightKg.toFixed(2)} kg</b></div>
        <div class="g-lb-spec"><span>輪框深度</span><b>${wheel.rimDepthMm} mm</b></div>
        <div class="g-lb-spec"><span>搭配飛輪</span><b>${wheel.cassetteRange}</b></div>
        <div class="g-lb-spec"><span>碟盤規格</span><b>${rotorLabel}</b></div>
        <div class="g-lb-spec"><span>花鼓棘輪</span><b>Lv.${wheel.ratchetTier}（${wheel.ratchetPitchHz}Hz）</b></div>
        <div class="g-lb-spec"><span>側風穩定</span><b>${wheel.crosswindStability}%</b></div>
      `;
      extraActionHtml = `<button type="button" id="btn-lb-ratchet" class="btn btn-small interactive">🔊 試聽花鼓棘輪聲</button>`;
    } else if (mode === 'drivetrain') {
      title = bike.drivetrainLabel ?? '50/34T 公路車精密傳動系統';
      subtitle = `${bike.name} × ${wheel.cassetteRange}`;
      imgSrc = DRIVETRAIN_PREVIEW_IMAGE;
      imgFilter =
        bike.tier >= 4
          ? 'sepia(0.28) saturate(1.45) contrast(1.08)'
          : bike.tier === 3
            ? 'contrast(1.1) brightness(0.96)'
            : bike.tier === 1
              ? 'brightness(1.12) contrast(0.95)'
              : '';
      calloutBadge = `⛓️ 曲柄大盤・低阻鏈條・後飛輪・後變速器全圖解`;
      specsHtml = `
        <div class="g-lb-spec"><span>前大盤曲柄</span><b>${bike.tier >= 3 && bike.specialty === 'aero' ? '52/36T 空力一體曲柄' : '50/34T 壓縮盤曲柄'}</b></div>
        <div class="g-lb-spec"><span>後飛輪齒比</span><b>${wheel.cassetteRange}</b></div>
        <div class="g-lb-spec"><span>變速等級</span><b>Tier ${bike.tier} 競賽調校</b></div>
        <div class="g-lb-spec"><span>爬坡加成</span><b>+${Math.round(bike.climbBonus * 100)}%</b></div>
        <div class="g-lb-spec"><span>抽車爆發</span><b>+${Math.round((bike.burstBonus + wheel.sprintBurstBonus) * 100)}%</b></div>
        <div class="g-lb-spec"><span>體力效率</span><b>+${Math.round(bike.staminaEfficiency * 100)}%</b></div>
      `;
    } else {
      title = bike.name;
      subtitle = `${bike.brandName}・${bike.tierLabel}`;
      imgSrc = bike.previewImage ?? 'assets/sprites/garage/bike_alloy_silver.png';
      imgFilter = bike.previewFilter ?? '';
      calloutBadge = `🚲 ${bike.routingLabel}・${bike.modelCode}`;
      specsHtml = `
        <div class="g-lb-spec"><span>車架型號</span><b>${bike.modelCode}</b></div>
        <div class="g-lb-spec"><span>整車重量</span><b>${bike.bikeWeightKg.toFixed(1)} kg</b></div>
        <div class="g-lb-spec"><span>空力減阻</span><b>-${Math.round(bike.aeroDragReduction * 100)}% CdA</b></div>
        <div class="g-lb-spec"><span>爬坡效率</span><b>+${Math.round(bike.climbBonus * 100)}%</b></div>
        <div class="g-lb-spec"><span>傳動配置</span><b>${bike.drivetrainLabel ?? '50/34T 公路變速'}</b></div>
        <div class="g-lb-spec"><span>推薦賽道</span><b>${bike.recommendedRouteLabel}</b></div>
      `;
    }

    return `
      <div class="garage-lightbox-backdrop interactive" id="garage-lightbox-backdrop" role="dialog" aria-modal="true" aria-label="零件外觀細節檢視">
        <div class="garage-lightbox-card">
          <div class="garage-lightbox-head">
            <div class="garage-lightbox-titles">
              <h3>${title}</h3>
              <span>${subtitle}</span>
            </div>
            <button type="button" id="btn-close-lightbox" class="mk-back-btn interactive">✕ 關閉檢視</button>
          </div>

          <div class="garage-lightbox-tabs">
            <button type="button" class="g-lb-tab interactive ${mode === 'bike' ? 'active' : ''}" data-lb-part="bike">🚲 整車車架外觀</button>
            <button type="button" class="g-lb-tab interactive ${mode === 'wheel' ? 'active' : ''}" data-lb-part="wheel">⚙️ 輪組特寫外觀</button>
            <button type="button" class="g-lb-tab interactive ${mode === 'drivetrain' ? 'active' : ''}" data-lb-part="drivetrain">⛓️ 傳動變速外觀</button>
          </div>

          <div class="garage-lightbox-stage">
            <div class="garage-lightbox-callout">${calloutBadge}</div>
            <img class="garage-lightbox-img" src="${imgSrc}" alt="${title}" style="${imgFilter ? `filter:${imgFilter};` : ''}" draggable="false" />
          </div>

          <div class="garage-lightbox-specs">${specsHtml}</div>

          <div class="garage-lightbox-footer">
            <span class="garage-lightbox-note">${mode === 'wheel' ? wheel.brandNote : bike.brandNote}</span>
            <div style="display:flex;gap:8px;align-items:center;">
              ${extraActionHtml}
              <button type="button" id="btn-close-lightbox-ok" class="btn btn-blue btn-small interactive">完成檢視</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // Interactive 3-Brand × 3-Tier Garage Bike Builder with Live Physics Deltas, Drag-to-Tilt & Cursor Speculars
  private renderGarageModal(save: SaveData): void {
    const tab = this.activeGarageTab;
    const char = getCharacterById(save.selectedCharId);
    const equippedBike = getBikeById(save.selectedBikeId);
    const equippedWheel = getWheelById(save.selectedWheelId);
    const paintColor = getPaintColorById(save.paintColorId);
    const paintFinish = getPaintFinishById(save.paintFinishId);

    const focusBike = this.previewBikeId ? getBikeById(this.previewBikeId) : equippedBike;
    const focusWheel = this.previewWheelId ? getWheelById(this.previewWheelId) : equippedWheel;

    const previewBikeObj = tab === 'frame' ? focusBike : equippedBike;
    const previewWheelObj = tab === 'wheel' ? focusWheel : equippedWheel;

    const equippedMetrics = this.computeBuildTelemetry(char, equippedBike, equippedWheel, save);
    const previewMetrics = this.computeBuildTelemetry(char, previewBikeObj, previewWheelObj, save);

    const isFreshSpringLock =
      this.garageEquipBounceKind !== 'none' && Date.now() - this.garageEquipBounceStamp < 700;

    let leftContentHtml = '';
    let rightHeaderTitle = '';
    let rightHeaderSub = '';
    let rightChipText = '';
    let rightSpecCardHtml = '';
    let rightActionHtml = '';
    let isFeaturedLegend = false;

    if (tab === 'frame') {
      const brandTabs: Array<{ id: 'all' | BikeBrandId; label: string }> = [
        { id: 'all', label: '全部品牌' },
        { id: 'jiefeng', label: getBrandDisplayName('jiefeng') },
        { id: 'meili', label: getBrandDisplayName('meili') },
        { id: 'gongxue', label: getBrandDisplayName('gongxue') },
        { id: 'legend', label: '✨ 傳說車架' },
      ];
      const tierTabs: Array<{ id: 'all' | 1 | 2 | 3; label: string }> = [
        { id: 'all', label: '全部等級' },
        { id: 1, label: 'T1 入門鋁車' },
        { id: 2, label: 'T2 二級碳纖' },
        { id: 3, label: 'T3 一級競賽' },
      ];

      const filteredBikes = BIKE_CATALOG.filter((b) => {
        const brandOk = this.activeBikeBrandFilter === 'all' || b.brandId === this.activeBikeBrandFilter;
        const tierOk =
          this.activeBikeTierFilter === 'all' ||
          b.tier === this.activeBikeTierFilter ||
          (this.activeBikeBrandFilter === 'legend' && b.tier === 4);
        return brandOk && tierOk;
      });

      const bikeCards = filteredBikes
        .map((b) => {
          const owned = save.ownedBikeIds.includes(b.id);
          const equipped = save.selectedBikeId === b.id;
          const sel = focusBike.id === b.id ? 'selected' : '';
          const isLegend = Boolean(b.isAeroLegend);
          const badge = equipped
            ? '<span class="garage-badge equipped">裝備中</span>'
            : owned
              ? '<span class="garage-badge owned">已擁有</span>'
              : `<span class="garage-badge next">🪙 ${b.cost}</span>`;
          const specTag =
            b.specialty === 'climb'
              ? '⛰️ 爬坡輕量'
              : b.specialty === 'aero'
                ? '💨 平路空力'
                : b.specialty === 'legend'
                  ? '🦅 傳說空力'
                  : `Tier ${b.tier}`;
          const thumbSrc = b.previewImage ?? 'assets/sprites/garage/bike_alloy_silver.png';
          const thumbFilter = b.previewFilter ? `filter:${b.previewFilter};` : '';
          return `
            <button type="button" class="split-card garage-tier-card interactive ${sel} ${isLegend ? 'garage-legend-card' : ''}" data-bike-id="${b.id}" style="--card-accent:${b.accentColor};">
              ${sel ? '<span class="corner-brackets" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' : ''}
              <span class="garage-card-zoom-chip" data-card-inspect="bike" data-target-id="${b.id}" title="放大檢視此車架外觀">🔍</span>
              <div class="garage-card-thumb">
                <img src="${thumbSrc}" alt="${b.name}" style="${thumbFilter}" loading="lazy" />
              </div>
              <div class="split-card-sub" style="color:${isLegend ? '#0284c7' : b.accentColor};font-weight:900;">${BRAND_DISPLAY_NAMES[b.brandId].shortTag}・${specTag}</div>
              <div class="split-card-name" style="font-size:12.5px;text-align:center;">${b.name}</div>
              <div class="split-card-sub">${b.bikeWeightKg.toFixed(1)}kg｜風阻 -${Math.round(b.aeroDragReduction * 100)}%</div>
              ${badge}
            </button>
          `;
        })
        .join('');

      leftContentHtml = `
        <div class="garage-brand-row">
          ${brandTabs
            .map(
              (bt) =>
                `<button type="button" class="brand-chip-btn interactive ${this.activeBikeBrandFilter === bt.id ? 'active' : ''}" data-bike-brand="${bt.id}">${bt.label}</button>`,
            )
            .join('')}
        </div>
        <div class="garage-tier-row">
          ${tierTabs
            .map(
              (tt) =>
                `<button type="button" class="tier-chip-btn interactive ${this.activeBikeTierFilter === tt.id ? 'active' : ''}" data-bike-tier="${tt.id}">${tt.label}</button>`,
            )
            .join('')}
        </div>
        <div class="split-card-grid garage-scroll-grid">${bikeCards}</div>
      `;

      isFeaturedLegend = Boolean(focusBike.isAeroLegend);
      rightHeaderTitle = focusBike.name;
      rightHeaderSub = focusBike.tierLabel;
      rightChipText = `${focusBike.brandName}・${focusBike.routingLabel}`;
      rightSpecCardHtml = `
        <div class="garage-spec-card">
          <div class="garage-spec-card-row">
            <span>🔧 <b>${focusBike.modelCode}</b>｜${focusBike.bikeWeightKg.toFixed(1)} kg</span>
            <span>💨 空力 -${Math.round(focusBike.aeroDragReduction * 100)}%・⛰️ 爬坡 +${Math.round(focusBike.climbBonus * 100)}%</span>
          </div>
          <div class="garage-spec-card-row">
            <span style="color:#cbd5e1;">${focusBike.brandNote}</span>
            <span class="garage-route-rec">🗺️ 推薦：${focusBike.recommendedRouteLabel}</span>
          </div>
        </div>
      `;

      const owned = save.ownedBikeIds.includes(focusBike.id);
      const equipped = save.selectedBikeId === focusBike.id;
      const canAfford = save.coins >= focusBike.cost;
      if (equipped) {
        rightActionHtml = `<button id="btn-go-ride" class="btn btn-green interactive" style="width:100%;">🚴 裝備中・出發試車！</button>`;
      } else if (owned) {
        rightActionHtml = `<button id="btn-equip-bike" class="btn btn-blue interactive" style="width:100%;">✅ 切換裝備此車款</button>`;
      } else {
        rightActionHtml = `<button id="btn-buy-bike" class="btn ${isFeaturedLegend ? 'btn-legend' : 'btn-primary'} interactive" style="width:100%;" ${canAfford ? '' : 'disabled'}>🛒 購買並裝備（🪙 ${focusBike.cost} 金幣）</button>`;
      }
    } else if (tab === 'wheel') {
      const wheelTabs: Array<{ id: 'all' | WheelBrandId; label: string }> = [
        { id: 'all', label: '全部輪組' },
        { id: 'shiman', label: getBrandDisplayName('shiman') },
        { id: 'dtsw', label: getBrandDisplayName('dtsw') },
        { id: 'campa', label: getBrandDisplayName('campa') },
      ];
      const wheelTierTabs: Array<{ id: 'all' | 1 | 2 | 3; label: string }> = [
        { id: 'all', label: '全部等級' },
        { id: 1, label: 'T1 淺框鋁輪' },
        { id: 2, label: 'T2 二級碳輪' },
        { id: 3, label: 'T3 頂級碳輪' },
      ];

      const filteredWheels = WHEEL_CATALOG.filter((w) => {
        const brandOk = this.activeWheelBrandFilter === 'all' || w.brandId === this.activeWheelBrandFilter;
        const tierOk = this.activeWheelTierFilter === 'all' || w.tier === this.activeWheelTierFilter;
        return brandOk && tierOk;
      });

      const wheelCards = filteredWheels
        .map((w) => {
          const owned = save.ownedWheelIds.includes(w.id);
          const equipped = save.selectedWheelId === w.id;
          const sel = focusWheel.id === w.id ? 'selected' : '';
          const badge = equipped
            ? '<span class="garage-badge equipped">裝備中</span>'
            : owned
              ? '<span class="garage-badge owned">已擁有</span>'
              : `<span class="garage-badge next">🪙 ${w.cost}</span>`;
          const specSub =
            w.specialty === 'climb'
              ? `⛰️ ${w.rimDepthMm}mm・爆發 +${Math.round(w.sprintBurstBonus * 100)}%`
              : w.specialty === 'aero'
                ? `💨 ${w.rimDepthMm}mm・風阻 -${Math.round(w.aeroDragReduction * 100)}%`
                : `${w.rimDepthMm}mm・-${w.weightReductionKg.toFixed(1)}kg`;
          const thumbSrc = w.previewImage ?? 'assets/sprites/garage/wheel_carbon_stealth.png';
          const thumbFilter = w.previewFilter ? `filter:${w.previewFilter};` : '';
          return `
            <button type="button" class="split-card garage-tier-card interactive ${sel}" data-wheel-id="${w.id}" style="--card-accent:${w.accentColor};">
              ${sel ? '<span class="corner-brackets" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' : ''}
              <span class="garage-card-zoom-chip" data-card-inspect="wheel" data-target-id="${w.id}" title="放大檢視此輪組外觀">🔍</span>
              <div class="garage-card-thumb garage-card-thumb-wheel">
                <img src="${thumbSrc}" alt="${w.name}" style="${thumbFilter}" loading="lazy" />
              </div>
              <div class="split-card-sub" style="color:${w.accentColor};font-weight:900;">${BRAND_DISPLAY_NAMES[w.brandId].shortTag}・Tier ${w.tier}</div>
              <div class="split-card-name" style="font-size:12.5px;text-align:center;">${w.name}</div>
              <div class="split-card-sub">${w.wheelWeightKg.toFixed(2)}kg｜${specSub}</div>
              ${badge}
            </button>
          `;
        })
        .join('');

      leftContentHtml = `
        <div class="garage-brand-row">
          ${wheelTabs
            .map(
              (wt) =>
                `<button type="button" class="brand-chip-btn interactive ${this.activeWheelBrandFilter === wt.id ? 'active' : ''}" data-wheel-brand="${wt.id}">${wt.label}</button>`,
            )
            .join('')}
        </div>
        <div class="garage-tier-row">
          ${wheelTierTabs
            .map(
              (tt) =>
                `<button type="button" class="tier-chip-btn interactive ${this.activeWheelTierFilter === tt.id ? 'active' : ''}" data-wheel-tier="${tt.id}">${tt.label}</button>`,
            )
            .join('')}
        </div>
        <div class="split-card-grid garage-scroll-grid">${wheelCards}</div>
      `;

      rightHeaderTitle = focusWheel.name;
      rightHeaderSub = focusWheel.tierLabel;
      rightChipText = `🔊 花鼓棘輪 Lv.${focusWheel.ratchetTier}・框高 ${focusWheel.rimDepthMm}mm`;
      const rotorLabel =
        focusWheel.rotorStyle === 'pro_dark'
          ? '黑化中鎖競賽碟盤'
          : focusWheel.rotorStyle === 'cooling'
            ? '散熱鰭片碟盤'
            : '標準鋼製碟盤';
      rightSpecCardHtml = `
        <div class="garage-spec-card">
          <div class="garage-spec-card-row">
            <span>⚙️ ${focusWheel.cassetteRange}</span>
            <span>🛑 ${rotorLabel}</span>
          </div>
          <div class="garage-spec-card-row">
            <span style="color:#cbd5e1;">${focusWheel.brandNote}</span>
            <span class="garage-route-rec">🗺️ 推薦：${focusWheel.recommendedRouteLabel}</span>
          </div>
        </div>
      `;

      const owned = save.ownedWheelIds.includes(focusWheel.id);
      const equipped = save.selectedWheelId === focusWheel.id;
      const canAfford = save.coins >= focusWheel.cost;
      const previewBtn = `<button id="btn-test-ratchet" type="button" class="btn btn-small interactive" style="flex:0 0 auto;white-space:nowrap;">🔊 試聽棘輪 Lv.${focusWheel.ratchetTier}</button>`;
      const mainWheelBtn = equipped
        ? `<button id="btn-go-ride" class="btn btn-green interactive" style="flex:1;font-size:15px;">🚴 裝備中・出發！</button>`
        : owned
          ? `<button id="btn-equip-wheel" class="btn btn-blue interactive" style="flex:1;font-size:15px;">✅ 切換裝備</button>`
          : `<button id="btn-buy-wheel" class="btn btn-primary interactive" style="flex:1;font-size:15px;padding:10px 12px;" ${canAfford ? '' : 'disabled'}>🛒 購買裝備（🪙 ${focusWheel.cost}）</button>`;
      rightActionHtml = `<div style="display:flex;gap:8px;width:100%;align-items:stretch;">${previewBtn}${mainWheelBtn}</div>`;
    } else {
      // Tab 3: Frame Paint Patterns, Surface Finishes & Taiwanese Local Stickers
      const paintPattern = getPaintPatternById(save.paintPatternId);
      const equippedStickerCount = STICKER_SLOTS.filter(
        (s) => save.bikeStickers[s.id]?.stickerId && save.bikeStickers[s.id].stickerId !== 'none',
      ).length;

      const subTabRowHtml = `
        <div class="paint-subtab-row">
          <button type="button" class="paint-subtab-btn interactive ${this.activePaintSubTab === 'paint_style' ? 'active' : ''}" data-psub="paint_style">🎨 漆面與花紋塗裝</button>
          <button type="button" class="paint-subtab-btn interactive ${this.activePaintSubTab === 'stickers' ? 'active' : ''}" data-psub="stickers">🏷️ 台灣特色貼紙（${equippedStickerCount}/3）</button>
        </div>
      `;

      if (this.activePaintSubTab === 'paint_style') {
        const finishCards = PAINT_FINISHES.map((f) => {
          const owned = save.ownedFinishes.includes(f.id);
          const equipped = save.paintFinishId === f.id;
          const canAfford = save.coins >= f.cost;
          const status = equipped
            ? '<span class="garage-badge equipped">使用中</span>'
            : owned
              ? '<span class="garage-badge owned">已解鎖</span>'
              : `<span class="garage-badge next">🔒 🪙 ${f.cost}</span>`;
          return `
            <button type="button" class="split-card garage-tier-card interactive ${equipped ? 'selected' : ''}" data-finish-id="${f.id}" ${!owned && !canAfford ? 'style="opacity:0.72;"' : ''}>
              ${equipped ? '<span class="corner-brackets" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' : ''}
              <div class="split-card-name" style="font-size:14px;">${f.name}</div>
              <div class="split-card-sub" style="color:#0284c7;">${f.enLabel}</div>
              ${status}
            </button>
          `;
        }).join('');

        const colorSwatches = PAINT_COLORS.map((c) => {
          const active = save.paintColorId === c.id;
          return `
            <button type="button" class="paint-swatch-card interactive ${active ? 'selected' : ''}" data-color-id="${c.id}">
              <span class="paint-swatch-dot" style="background:linear-gradient(135deg, ${c.highlightHex} 0%, ${c.primaryHex} 55%, ${c.secondaryHex} 100%);"></span>
              <span class="paint-swatch-name">${c.name}</span>
              <span class="paint-swatch-tag">${c.tag}</span>
            </button>
          `;
        }).join('');

        const patternCards = PAINT_PATTERNS.map((pat) => {
          const owned = save.ownedPatterns.includes(pat.id);
          const equipped = save.paintPatternId === pat.id;
          const canAfford = save.coins >= pat.cost;
          const status = equipped
            ? '<span class="garage-badge equipped">套用中</span>'
            : owned
              ? '<span class="garage-badge owned">已解鎖</span>'
              : `<span class="garage-badge next">🪙 ${pat.cost}</span>`;
          const swatchSvg = renderPatternSwatchSvg(pat.id, paintColor, save.paintFinishId);
          return `
            <button type="button" class="paint-pattern-card interactive ${equipped ? 'selected' : ''}" data-pattern-id="${pat.id}" ${!owned && !canAfford ? 'style="opacity:0.72;"' : ''}>
              ${swatchSvg}
              <span class="paint-swatch-name">${pat.name}</span>
              ${status}
            </button>
          `;
        }).join('');

        leftContentHtml = `
          ${subTabRowHtml}
          <div class="paint-section-label">✨ 表面處理方式（Glossy / Matte / Chameleon）</div>
          <div class="split-card-grid">${finishCards}</div>
          <div class="paint-section-label" style="margin-top:2px;">🎨 高辨識度基底車色（5 款）</div>
          <div class="paint-swatch-grid">${colorSwatches}</div>
          <div class="paint-section-label" style="margin-top:2px;">🖌️ 車架塗裝花紋（5 款）</div>
          <div class="paint-pattern-grid">${patternCards}</div>
        `;
      } else {
        // Taiwanese Local-Themed Stickers Studio
        const activeSlot = this.activeStickerSlot;
        const slotCfg = save.bikeStickers[activeSlot] ?? { stickerId: 'none', scale: 'md', flipX: false };

        const slotPillsHtml = STICKER_SLOTS.map((sl) => {
          const cfg = save.bikeStickers[sl.id] ?? { stickerId: 'none', scale: 'md', flipX: false };
          const stDef = cfg.stickerId === 'none' ? null : getStickerById(cfg.stickerId);
          const active = sl.id === activeSlot;
          return `
            <button type="button" class="sticker-slot-btn interactive ${active ? 'active' : ''}" data-sticker-slot="${sl.id}">
              ${renderStickerBadgeSvg(cfg.stickerId, 30)}
              <div class="sticker-slot-meta">
                <span class="sticker-slot-title">${sl.shortName}</span>
                <span class="sticker-slot-val">${stDef ? stDef.name : '無貼紙'}</span>
              </div>
            </button>
          `;
        }).join('');

        const hasActiveSticker = slotCfg.stickerId !== 'none';
        const ctrlBarHtml = `
          <div class="sticker-ctrl-bar">
            <div class="sticker-ctrl-group">
              <span>尺寸：</span>
              <button type="button" class="sticker-mini-btn interactive ${slotCfg.scale === 'sm' ? 'active' : ''}" data-st-scale="sm" ${hasActiveSticker ? '' : 'disabled'}>小</button>
              <button type="button" class="sticker-mini-btn interactive ${slotCfg.scale === 'md' ? 'active' : ''}" data-st-scale="md" ${hasActiveSticker ? '' : 'disabled'}>中</button>
              <button type="button" class="sticker-mini-btn interactive ${slotCfg.scale === 'lg' ? 'active' : ''}" data-st-scale="lg" ${hasActiveSticker ? '' : 'disabled'}>大</button>
            </div>
            <div class="sticker-ctrl-group">
              <button type="button" class="sticker-mini-btn interactive ${slotCfg.flipX ? 'active' : ''}" data-st-flip="1" ${hasActiveSticker ? '' : 'disabled'}>↔ 左右翻轉</button>
              <button type="button" class="sticker-mini-btn interactive" data-sticker-id="none" ${hasActiveSticker ? '' : 'disabled'}>✕ 移除</button>
            </div>
          </div>
        `;

        const noneCardHtml = `
          <button type="button" class="sticker-item-card interactive ${slotCfg.stickerId === 'none' ? 'selected' : ''}" data-sticker-id="none">
            ${renderStickerBadgeSvg('none', 34)}
            <span class="paint-swatch-name">無貼紙</span>
            <span class="paint-swatch-tag">清爽原漆</span>
            ${slotCfg.stickerId === 'none' ? '<span class="garage-badge equipped">使用中</span>' : '<span class="garage-badge owned">清除</span>'}
          </button>
        `;

        const stickerCardsHtml = STICKER_CATALOG.map((st) => {
          const owned = save.ownedStickers.includes(st.id);
          const equipped = slotCfg.stickerId === st.id;
          const canAfford = save.coins >= st.cost;
          const status = equipped
            ? '<span class="garage-badge equipped">已貼上</span>'
            : owned
              ? '<span class="garage-badge owned">已擁有</span>'
              : `<span class="garage-badge next">🪙 ${st.cost}</span>`;
          return `
            <button type="button" class="sticker-item-card interactive ${equipped ? 'selected' : ''} ${!owned && !canAfford ? 'locked' : ''}" data-sticker-id="${st.id}">
              ${renderStickerBadgeSvg(st.id, 34)}
              <span class="paint-swatch-name">${st.name}</span>
              <span class="paint-swatch-tag">${st.tag}</span>
              ${status}
            </button>
          `;
        }).join('');

        leftContentHtml = `
          ${subTabRowHtml}
          <div class="paint-section-label">📍 選擇車架貼紙部位（3 個部位可自由混搭）</div>
          <div class="sticker-slot-row">${slotPillsHtml}</div>
          ${ctrlBarHtml}
          <div class="paint-section-label">🏷️ 台灣在地特色貼紙收藏（免費入門 + 金幣解鎖）</div>
          <div class="sticker-catalog-grid">${noneCardHtml}${stickerCardsHtml}</div>
        `;
      }

      const activeStickerNames = STICKER_SLOTS.map((sl) => {
        const sid = save.bikeStickers[sl.id]?.stickerId;
        const stDef = sid && sid !== 'none' ? getStickerById(sid) : null;
        return stDef ? `${sl.shortName}:${stDef.name}` : null;
      }).filter(Boolean);

      rightHeaderTitle = `${paintColor.name}・${paintPattern.name}`;
      rightHeaderSub = `${paintFinish.name} (${paintFinish.enLabel})`;
      rightChipText = `🎨 塗裝與台灣貼紙即時同步至賽道與角色預覽`;
      rightSpecCardHtml = `
        <div class="garage-spec-card">
          <div class="garage-spec-card-row">
            <span>🖌️ 花紋：<b>${paintPattern.name}</b>（${paintFinish.name}）</span>
            <span>🎨 車色：<b>${paintColor.name}</b></span>
          </div>
          <div class="garage-spec-card-row">
            <span style="color:#cbd5e1;">🏷️ 貼紙：${activeStickerNames.length > 0 ? activeStickerNames.join(' / ') : '尚未貼上（純淨原漆）'}</span>
          </div>
        </div>
      `;
      rightActionHtml = `<button id="btn-go-ride" class="btn btn-green interactive" style="width:100%;">🚴 塗裝貼紙完成・出發騎乘！</button>`;
    }

    const showSparkleBurst =
      isFreshSpringLock && (this.garageEquipBounceKind === 'paint' || this.garageEquipBounceKind === 'sticker');

    const previewFrameHtml = this.renderBikePreviewSvg(
      previewBikeObj,
      previewWheelObj,
      paintColor,
      save.paintFinishId,
      save.paintPatternId,
      save.bikeStickers,
      this.previewLighting,
      isFreshSpringLock,
      showSparkleBurst,
    );

    const garageRiderBadgeHtml = `
      <div class="garage-rider-sync-pill">
        <img src="${char.portraitPath}" alt="${char.name}" style="border-color:${char.accentColor};" />
        <span>${char.name} 專屬配車</span>
        <span class="char-color-dot" style="background:${paintColor.primaryHex};" title="目前車架塗裝色"></span>
      </div>
    `;

    // Live +/- stat deltas comparing previewed build vs currently equipped build
    const deltaWeight = previewMetrics.bikeWeightKg - equippedMetrics.bikeWeightKg;
    const deltaFlatSpeed = previewMetrics.flatSpeedKmh - equippedMetrics.flatSpeedKmh;
    const deltaClimbRatio = previewMetrics.climbWPerKg - equippedMetrics.climbWPerKg;
    const deltaCrosswind = previewMetrics.crosswindStability - equippedMetrics.crosswindStability;

    const lightboxHtml = this.renderGaragePartLightbox(previewBikeObj, previewWheelObj);

    this.root.innerHTML = `
      <div class="mk-menu-screen interactive">
        ${this.renderMenuBackdropDecor()}
        <div class="mk-menu-shell">
          ${this.renderMkHeader({
            title: '車庫工坊・三大車廠 × 輪組改裝 × 塗裝貼紙',
            backBtnId: 'btn-close-modal',
            backBtnLabel: '← 返回主選單',
            coins: save.coins,
          })}

          <div class="mk-tab-bar">
            <button class="tab-btn mk-tab-btn interactive ${tab === 'frame' ? 'active' : ''}" data-gtab="frame">🚲 三大車廠車架</button>
            <button class="tab-btn mk-tab-btn interactive ${tab === 'wheel' ? 'active' : ''}" data-gtab="wheel">⚙️ 專業輪組改裝</button>
            <button class="tab-btn mk-tab-btn interactive ${tab === 'paint' ? 'active' : ''}" data-gtab="paint">🎨 塗裝與貼紙</button>
          </div>

          <div class="mk-menu-body mk-split-body mk-garage-body">
            <div class="mk-split-left">
              <div class="mk-card mk-garage-left-card">
                <div class="mk-checkered-header">
                  <span class="mk-checkered-pill">${tab === 'frame' ? '🚲 車架品牌型錄（點擊看外觀）' : tab === 'wheel' ? '⚙️ 輪組升級型錄（點擊看外觀）' : '🎨 塗裝與台灣貼紙工坊'}</span>
                </div>
                <div class="mk-garage-left-inner">
                  ${leftContentHtml}
                </div>
              </div>
            </div>

            <div class="mk-card mk-garage-right-card ${isFeaturedLegend ? 'mk-garage-right-legend' : ''}" style="--feat-accent:${previewBikeObj.accentColor};">
              <div class="mk-card-head ${isFeaturedLegend ? 'mk-head-gold' : 'mk-head-sky'}">
                <span class="mk-card-head-title">${rightHeaderTitle}</span>
                <span class="mk-head-chip">${rightHeaderSub}</span>
              </div>

              <div class="mk-garage-right-inner">
                <div class="split-featured-stage mk-garage-stage">
                  ${garageRiderBadgeHtml}
                  ${previewFrameHtml}
                  <div class="split-ult-chip ${isFeaturedLegend ? 'legend-ult-chip' : ''}" style="margin-top:6px;">${rightChipText}</div>
                </div>

                ${rightSpecCardHtml}

                <!-- Live +/- Stat Deltas (Weight, Flat Speed, Climbing Ratio, Crosswind Stability) -->
                <div class="mk-telemetry-subcard">
                  <div class="garage-delta-grid" aria-label="即時性能對比數據">
                    <div class="garage-delta-pill">
                      <span class="garage-delta-k">⚖️ 整車重量</span>
                      <div class="garage-delta-v-row">
                        <span class="garage-delta-v">${previewMetrics.bikeWeightKg.toFixed(2)} kg</span>
                        ${this.formatStatDelta(deltaWeight, 'kg', 2, true)}
                      </div>
                    </div>
                    <div class="garage-delta-pill">
                      <span class="garage-delta-k">⚡ 平路巡航極速</span>
                      <div class="garage-delta-v-row">
                        <span class="garage-delta-v">${previewMetrics.flatSpeedKmh.toFixed(1)} km/h</span>
                        ${this.formatStatDelta(deltaFlatSpeed, '', 1, false)}
                      </div>
                    </div>
                    <div class="garage-delta-pill">
                      <span class="garage-delta-k">⛰️ 爬坡推力比</span>
                      <div class="garage-delta-v-row">
                        <span class="garage-delta-v">${previewMetrics.climbWPerKg.toFixed(2)} W/kg</span>
                        ${this.formatStatDelta(deltaClimbRatio, '', 2, false)}
                      </div>
                    </div>
                    <div class="garage-delta-pill">
                      <span class="garage-delta-k">🌬️ 側風穩定度</span>
                      <div class="garage-delta-v-row">
                        <span class="garage-delta-v">${previewMetrics.crosswindStability}%</span>
                        ${this.formatStatDelta(deltaCrosswind, '%', 0, false)}
                      </div>
                    </div>
                  </div>
                </div>

                <div class="split-right-actions" style="display:flex;flex-direction:column;gap:6px;width:100%;">
                  ${rightActionHtml}
                </div>
              </div>
            </div>
          </div>
        </div>
        ${lightboxHtml}
      </div>
    `;

    // Clear bounce flag after rendering so subsequent filter clicks don't replay it
    if (isFreshSpringLock) {
      this.garageEquipBounceKind = 'none';
    }

    // Bind interactive drag-to-tilt & cursor-reactive specular on the bike preview stage
    this.bindGarageStageTilt(save.paintFinishId);

    // Bind cursor-reactive carbon/metal specular highlights on part cards
    this.root.querySelectorAll<HTMLElement>('.garage-tier-card').forEach((card) => {
      card.addEventListener('pointermove', (ev) => {
        const rect = card.getBoundingClientRect();
        const x = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 100;
        const y = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * 100;
        card.style.setProperty('--mx', `${x.toFixed(1)}%`);
        card.style.setProperty('--my', `${y.toFixed(1)}%`);
      });
    });

    this.root.querySelector('#btn-close-modal')?.addEventListener('click', () => {
      this.garageInspectLightbox = 'none';
      this.cb.onOpenModal('none');
    });
    this.root.querySelector('#btn-go-ride')?.addEventListener('click', () => this.cb.onStartRace());
    this.root.querySelector('#btn-equip-bike')?.addEventListener('click', () => this.cb.onSelectBike(focusBike.id));
    this.root.querySelector('#btn-buy-bike')?.addEventListener('click', () => this.cb.onSelectBike(focusBike.id));
    this.root.querySelector('#btn-equip-wheel')?.addEventListener('click', () => this.cb.onSelectWheel(focusWheel.id));
    this.root.querySelector('#btn-buy-wheel')?.addEventListener('click', () => this.cb.onSelectWheel(focusWheel.id));
    this.root.querySelector('#btn-test-ratchet')?.addEventListener('click', () => {
      this.cb.onPreviewWheelSound(focusWheel.ratchetTier, focusWheel.ratchetPitchHz);
    });

    // Part View Switcher on the Showcase Stage (整車 / 輪組 / 傳動 / 塗裝貼紙)
    this.root.querySelectorAll<HTMLElement>('[data-gview]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.cb.onGarageClickSfx?.(false);
        this.garagePartView = btn.dataset.gview as 'bike' | 'wheel' | 'drivetrain' | 'custom_svg';
        this.renderGarageModal(save);
      });
    });

    // Open Enlarged Part Inspection Lightbox from stage button
    this.root.querySelector<HTMLElement>('#btn-garage-inspect')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.cb.onGarageClickSfx?.(true);
      const part = (ev.currentTarget as HTMLElement).dataset.inspectPart as 'bike' | 'wheel' | 'drivetrain';
      this.garageInspectLightbox = part ?? 'bike';
      this.renderGarageModal(save);
    });

    // Open Enlarged Part Inspection Lightbox directly from 🔍 chip on any Bike/Wheel card
    this.root.querySelectorAll<HTMLElement>('[data-card-inspect]').forEach((chip) => {
      chip.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.cb.onGarageClickSfx?.(true);
        const kind = chip.dataset.cardInspect as 'bike' | 'wheel';
        const targetId = chip.dataset.targetId ?? null;
        if (kind === 'bike' && targetId) {
          this.previewBikeId = targetId;
          this.garagePartView = 'bike';
        } else if (kind === 'wheel' && targetId) {
          this.previewWheelId = targetId;
          this.garagePartView = 'wheel';
        }
        this.garageInspectLightbox = kind;
        this.renderGarageModal(save);
      });
    });

    // Lightbox internal controls (close, switch part view, ratchet preview)
    this.root.querySelector('#btn-close-lightbox')?.addEventListener('click', () => {
      this.cb.onGarageClickSfx?.(false);
      this.garageInspectLightbox = 'none';
      this.renderGarageModal(save);
    });
    this.root.querySelector('#btn-close-lightbox-ok')?.addEventListener('click', () => {
      this.cb.onGarageClickSfx?.(false);
      this.garageInspectLightbox = 'none';
      this.renderGarageModal(save);
    });
    this.root.querySelector('#garage-lightbox-backdrop')?.addEventListener('click', (ev) => {
      if (ev.target === ev.currentTarget) {
        this.cb.onGarageClickSfx?.(false);
        this.garageInspectLightbox = 'none';
        this.renderGarageModal(save);
      }
    });
    this.root.querySelectorAll<HTMLElement>('[data-lb-part]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onGarageClickSfx?.(false);
        this.garageInspectLightbox = btn.dataset.lbPart as 'bike' | 'wheel' | 'drivetrain';
        this.renderGarageModal(save);
      });
    });
    this.root.querySelector('#btn-lb-ratchet')?.addEventListener('click', () => {
      this.cb.onPreviewWheelSound(previewWheelObj.ratchetTier, previewWheelObj.ratchetPitchHz);
    });

    this.root.querySelectorAll<HTMLElement>('[data-gtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onGarageClickSfx?.(false);
        const nextTab = btn.dataset.gtab as 'frame' | 'wheel' | 'paint';
        this.activeGarageTab = nextTab;
        if (nextTab === 'frame') this.garagePartView = 'bike';
        else if (nextTab === 'wheel') this.garagePartView = 'wheel';
        else this.garagePartView = 'custom_svg';
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-psub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onGarageClickSfx?.(false);
        this.activePaintSubTab = btn.dataset.psub as 'paint_style' | 'stickers';
        this.garagePartView = 'custom_svg';
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-bike-brand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onGarageClickSfx?.(false);
        this.activeBikeBrandFilter = btn.dataset.bikeBrand as 'all' | BikeBrandId;
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-bike-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onGarageClickSfx?.(false);
        const raw = btn.dataset.bikeTier;
        this.activeBikeTierFilter = raw === 'all' ? 'all' : (Number(raw) as 1 | 2 | 3);
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-wheel-brand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onGarageClickSfx?.(false);
        this.activeWheelBrandFilter = btn.dataset.wheelBrand as 'all' | WheelBrandId;
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-wheel-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onGarageClickSfx?.(false);
        const raw = btn.dataset.wheelTier;
        this.activeWheelTierFilter = raw === 'all' ? 'all' : (Number(raw) as 1 | 2 | 3);
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-bike-id]').forEach((card) => {
      card.addEventListener('click', () => {
        this.cb.onGarageClickSfx?.(true);
        this.previewBikeId = card.dataset.bikeId ?? null;
        this.garagePartView = 'bike';
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-wheel-id]').forEach((card) => {
      card.addEventListener('click', () => {
        this.cb.onGarageClickSfx?.(true);
        this.previewWheelId = card.dataset.wheelId ?? null;
        this.garagePartView = 'wheel';
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-finish-id]').forEach((card) => {
      card.addEventListener('click', () => {
        this.garagePartView = 'custom_svg';
        const fid = card.dataset.finishId as PaintFinishId;
        this.cb.onSelectPaintFinish(fid);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-color-id]').forEach((card) => {
      card.addEventListener('click', () => {
        this.garagePartView = 'custom_svg';
        const cid = card.dataset.colorId as PaintColorId;
        this.cb.onSelectPaintColor(cid);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-pattern-id]').forEach((card) => {
      card.addEventListener('click', () => {
        this.garagePartView = 'custom_svg';
        const pid = card.dataset.patternId as PaintPatternId;
        this.cb.onSelectPaintPattern(pid);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-sticker-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onGarageClickSfx?.(false);
        this.garagePartView = 'custom_svg';
        this.activeStickerSlot = btn.dataset.stickerSlot as StickerSlotId;
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-sticker-id]').forEach((card) => {
      card.addEventListener('click', () => {
        this.garagePartView = 'custom_svg';
        const sid = card.dataset.stickerId as StickerId;
        this.cb.onSelectSticker(this.activeStickerSlot, sid);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-st-scale]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.garagePartView = 'custom_svg';
        const sc = btn.dataset.stScale as StickerScaleId;
        this.cb.onUpdateStickerTransform(this.activeStickerSlot, { scale: sc });
      });
    });
    this.root.querySelector<HTMLElement>('[data-st-flip]')?.addEventListener('click', () => {
      this.garagePartView = 'custom_svg';
      const curFlip = Boolean(save.bikeStickers[this.activeStickerSlot]?.flipX);
      this.cb.onUpdateStickerTransform(this.activeStickerSlot, { flipX: !curFlip });
    });
    this.root.querySelectorAll<HTMLElement>('[data-glight]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.cb.onGarageClickSfx?.(false);
        this.previewLighting = btn.dataset.glight as 'noon' | 'sunset' | 'night';
        this.renderGarageModal(save);
      });
    });
  }

  private bindGarageStageTilt(finishId: PaintFinishId): void {
    const stage = this.root.querySelector<HTMLElement>('#garage-bike-stage');
    const rig = this.root.querySelector<HTMLElement>('#garage-tilt-rig');
    const svg = this.root.querySelector<SVGElement>('#garage-bike-svg');
    if (!stage || !rig) return;

    let dragging = false;
    let startX = 0;
    let startY = 0;

    const applyTilt = (dxNorm: number, dyNorm: number) => {
      const rotY = Math.max(-24, Math.min(24, dxNorm * 24));
      const rotX = Math.max(-14, Math.min(14, -dyNorm * 14));
      rig.style.transform = `rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg) scale(1.03)`;
      stage.style.setProperty('--spec-x', `${(50 + dxNorm * 38).toFixed(1)}%`);
      stage.style.setProperty('--spec-y', `${(38 + dyNorm * 32).toFixed(1)}%`);
      if (svg && finishId === 'chameleon') {
        const hue = Math.round(rotY * 4.5 + rotX * 2.5);
        svg.style.animation = 'none';
        svg.style.filter = `hue-rotate(${hue}deg) drop-shadow(0 8px 14px rgba(56, 189, 248, 0.45))`;
      }
    };

    stage.addEventListener('pointerdown', (ev) => {
      if ((ev.target as HTMLElement)?.closest('.garage-light-switch, .garage-zoom-btn')) return;
      dragging = true;
      startX = ev.clientX;
      startY = ev.clientY;
      rig.classList.add('is-dragging');
      stage.setPointerCapture?.(ev.pointerId);
    });

    stage.addEventListener('pointermove', (ev) => {
      const rect = stage.getBoundingClientRect();
      if (dragging) {
        const dxNorm = (ev.clientX - startX) / Math.max(40, rect.width * 0.45);
        const dyNorm = (ev.clientY - startY) / Math.max(40, rect.height * 0.45);
        applyTilt(dxNorm, dyNorm);
      } else {
        // Subtle cursor-reactive specular sheen even on hover
        const hx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 100;
        const hy = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * 100;
        stage.style.setProperty('--spec-x', `${hx.toFixed(1)}%`);
        stage.style.setProperty('--spec-y', `${hy.toFixed(1)}%`);
      }
    });

    const release = () => {
      if (!dragging) return;
      dragging = false;
      rig.classList.remove('is-dragging');
      rig.style.transform = '';
      stage.style.setProperty('--spec-x', '50%');
      stage.style.setProperty('--spec-y', '38%');
      if (svg && finishId === 'chameleon') {
        svg.style.animation = '';
        svg.style.filter = '';
      }
    };

    stage.addEventListener('pointerup', release);
    stage.addEventListener('pointercancel', release);
  }

  private renderMedalsModal(save: SaveData): void {
    const annualRoutes = ROUTES.filter((r) => r.category === 'annual');
    const dailyRoutes = ROUTES.filter((r) => r.category !== 'annual');

    const renderMedalCard = (r: (typeof ROUTES)[number], isAnnual: boolean) => {
      const m = save.medals[r.id];
      const meta = getMedalStyleMeta(r.id);
      const svg = renderCustomMedalSvg(r.id, Boolean(m), 56);
      return `
        <div class="mk-card mk-medal-card ${isAnnual ? 'medal-card-annual' : ''} ${m ? 'selected' : ''}" style="opacity:${m ? 1 : 0.84};">
          ${m ? '<span class="mk-selected-badge mk-selected-sm">★ UNLOCKED!</span>' : ''}
          <div class="mk-medal-card-inner">
            ${svg}
            <div class="mk-medal-meta">
              <div class="mk-medal-top">
                <span class="mk-medal-name">${r.medalName}</span>
                <span class="mk-info-pill ${isAnnual ? 'mk-pill-annual' : ''}">${r.name}</span>
              </div>
              <div class="mk-medal-design" style="color:${m ? '#b45309' : '#64748b'};">${meta.designTag}</div>
              <div class="mk-medal-record">
                ${
                  m
                    ? `🏅 最佳名次：第 ${m.bestRank} 名・最快紀錄：${this.formatTime(m.bestTimeSec)}`
                    : `尚未獲得（${r.regionLabel}・約 ${r.targetDurationMin} 分鐘），完賽即可解鎖！`
                }
              </div>
            </div>
          </div>
        </div>
      `;
    };

    const earnedCount = Object.keys(save.medals).length;
    const annualEarned = annualRoutes.filter((r) => Boolean(save.medals[r.id])).length;

    const sprintRowsHtml = (save.shuisheSprintLeaderboard ?? [])
      .slice(0, 6)
      .map((entry, idx) => {
        const rankIcon = idx === 0 ? '👑' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
        return `
          <div class="sprint-lb-row ${entry.isPlayer ? 'is-player' : ''}">
            <span>${rankIcon}</span>
            <span>${entry.name}${entry.isPlayer ? '（你）' : ''}</span>
            <span style="color:#7dd3fc;">⚡ ${entry.peakSpeedKmh.toFixed(1)} km/h</span>
            <span style="color:#fde047;">⏱️ ${entry.timeSec.toFixed(2)}s</span>
          </div>
        `;
      })
      .join('');

    const sprintPbText =
      save.shuisheSprintBestSec !== null
        ? `個人最佳 PB：${save.shuisheSprintBestSec.toFixed(2)}s`
        : '尚無紀錄・快去日月潭木棧道挑戰！';

    this.root.innerHTML = `
      <div class="mk-menu-screen interactive">
        ${this.renderMenuBackdropDecor()}
        <div class="mk-menu-shell">
          ${this.renderMkHeader({
            title: `榮譽獎牌牆與排行榜（${earnedCount}/${ROUTES.length}・完賽 ${save.totalRaces} 場）`,
            backBtnId: 'btn-close-modal',
            backBtnLabel: '← 返回主選單',
            coins: save.coins,
          })}

          <div class="mk-menu-body mk-medals-body">
            <div class="mk-card mk-lb-card">
              <div class="mk-checkered-header">
                <span class="mk-checkered-pill">⚡ 水社段衝刺王榮譽榜（日月潭木棧道計時賽）</span>
              </div>
              <div class="mk-lb-inner">
                <div class="mk-lb-badges">
                  <span class="sprint-lb-badge">${sprintPbText}</span>
                  ${save.shuisheSprintBadgeEarned ? '<span class="sprint-lb-badge" style="background:#facc15;color:#1e293b;">👑 已獲衝刺王徽章</span>' : ''}
                </div>
                <div class="sprint-lb-table">${sprintRowsHtml}</div>
              </div>
            </div>

            <div class="mk-section-ribbon">🏆 年度三大指標賽事獎牌（${annualEarned}/${annualRoutes.length}）</div>
            <div class="mk-medal-grid">${annualRoutes.map((r) => renderMedalCard(r, true)).join('')}</div>

            <div class="mk-section-ribbon">🏅 北中南練車與高山魔王獎牌（${earnedCount - annualEarned}/${dailyRoutes.length}）</div>
            <div class="mk-medal-grid">${dailyRoutes.map((r) => renderMedalCard(r, false)).join('')}</div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-modal')?.addEventListener('click', () => this.cb.onOpenModal('none'));
  }

  // =========================================================================
  // Career Mode: 爬坡重複衝刺訓練小遊戲 (Hill Repeat Sprint Training Mini-Game)
  // =========================================================================
  private stopTrainingLoop(): void {
    if (this.trainingTimerId !== null) {
      window.clearInterval(this.trainingTimerId);
      this.trainingTimerId = null;
    }
  }

  public handleTrainingKeyTap(): void {
    if (this.trainingState.phase !== 'active') return;
    this.registerTrainingTap();
  }

  private registerTrainingTap(): void {
    const st = this.trainingState;
    if (st.phase !== 'active') return;
    const intervals = [
      { grade: 8.5, tapGain: 4.4 },
      { grade: 10.5, tapGain: 3.9 },
      { grade: 12.0, tapGain: 3.5 },
    ];
    const cfg = intervals[Math.min(intervals.length - 1, st.intervalIdx)];
    st.tapsThisInterval += 1;
    st.climbPct = Math.min(100, st.climbPct + cfg.tapGain);
    st.cadenceRpm = Math.min(138, st.cadenceRpm + 7.5);
    st.powerWatts = Math.min(980, st.powerWatts + 48);
    this.cb.onTrainingTapSfx();

    // Lively tactile button & spark feedback
    const tapBtn = this.root.querySelector<HTMLElement>('#btn-train-mash');
    if (tapBtn) {
      tapBtn.classList.remove('mash-pop');
      void tapBtn.offsetWidth;
      tapBtn.classList.add('mash-pop');
    }
    const sparkEl = this.root.querySelector<HTMLElement>('#train-spark-pop');
    if (sparkEl) {
      sparkEl.textContent = `+${Math.round(st.powerWatts)}W 🔥`;
      sparkEl.classList.remove('spark-show');
      void sparkEl.offsetWidth;
      sparkEl.classList.add('spark-show');
    }

    if (st.climbPct >= 100) {
      this.stopTrainingLoop();
      if (st.intervalIdx + 1 >= st.totalIntervals) {
        st.phase = 'reward';
      } else {
        st.phase = 'interval_clear';
      }
      if (st.saveRef) {
        this.renderTrainingModal(st.saveRef, false);
      }
      return;
    }
    this.updateTrainingDom();
  }

  private startTrainingInterval(save: SaveData, resetAll: boolean): void {
    this.stopTrainingLoop();
    const st = this.trainingState;
    st.saveRef = save;
    st.rewardClaimedMsg = null;
    if (resetAll) {
      st.intervalIdx = 0;
    }
    st.phase = 'active';
    st.timeLeftSec = 10.0;
    st.climbPct = 0;
    st.powerWatts = 210;
    st.cadenceRpm = 78;
    st.tapsThisInterval = 0;

    this.renderTrainingModal(save, false);

    const decayRates = [7.5, 9.2, 10.8]; // steeper slope pulls back slightly harder
    this.trainingTimerId = window.setInterval(() => {
      if (this.trainingState.phase !== 'active') {
        this.stopTrainingLoop();
        return;
      }
      const dt = 0.05;
      const decay = decayRates[Math.min(decayRates.length - 1, this.trainingState.intervalIdx)];
      this.trainingState.timeLeftSec = Math.max(0, this.trainingState.timeLeftSec - dt);
      this.trainingState.climbPct = Math.max(0, this.trainingState.climbPct - decay * dt);
      this.trainingState.cadenceRpm = Math.max(62, this.trainingState.cadenceRpm - 26 * dt);
      this.trainingState.powerWatts = Math.max(160, this.trainingState.powerWatts - 180 * dt);

      if (this.trainingState.timeLeftSec <= 0) {
        this.stopTrainingLoop();
        this.trainingState.phase = 'failed';
        if (this.trainingState.saveRef) {
          this.renderTrainingModal(this.trainingState.saveRef, false);
        }
        return;
      }
      this.updateTrainingDom();
    }, 50);
  }

  private updateTrainingDom(): void {
    const st = this.trainingState;
    const pct = Math.max(0, Math.min(100, st.climbPct));
    const timerEl = this.root.querySelector<HTMLElement>('#train-timer');
    const pctEl = this.root.querySelector<HTMLElement>('#train-pct');
    const barEl = this.root.querySelector<HTMLElement>('#train-progress-fill');
    const wattsEl = this.root.querySelector<HTMLElement>('#train-watts');
    const rpmEl = this.root.querySelector<HTMLElement>('#train-rpm');
    const riderPin = this.root.querySelector<HTMLElement>('#train-rider-marker');

    if (timerEl) {
      timerEl.textContent = `${st.timeLeftSec.toFixed(1)}s`;
      timerEl.style.color = st.timeLeftSec <= 3 ? '#f87171' : '#fef08a';
    }
    if (pctEl) pctEl.textContent = `${Math.round(pct)}%`;
    if (barEl) barEl.style.width = `${pct.toFixed(1)}%`;
    if (wattsEl) wattsEl.textContent = `${Math.round(st.powerWatts)} W`;
    if (rpmEl) rpmEl.textContent = `${Math.round(st.cadenceRpm)} RPM`;
    if (riderPin) {
      // Climb diagonally from bottom-left (10%, 82%) to top-right (88%, 20%)
      const rx = 10 + pct * 0.78;
      const ry = 82 - pct * 0.62;
      riderPin.style.left = `${rx.toFixed(1)}%`;
      riderPin.style.top = `${ry.toFixed(1)}%`;
    }
  }

  private renderTrainingModal(save: SaveData, resetToReady = true): void {
    if (resetToReady) {
      this.stopTrainingLoop();
      this.trainingState.phase = 'ready';
      this.trainingState.intervalIdx = 0;
      this.trainingState.timeLeftSec = 10.0;
      this.trainingState.climbPct = 0;
      this.trainingState.powerWatts = 190;
      this.trainingState.cadenceRpm = 76;
      this.trainingState.rewardClaimedMsg = null;
    }
    this.trainingState.saveRef = save;

    const char = getCharacterById(save.selectedCharId);
    const boost = save.trainingBoosts?.[char.id] ?? {
      ftpBonus: 0,
      wPrimeBonusKj: 0,
      sprintBonus: 0,
      sessionsCompleted: 0,
    };
    const st = this.trainingState;
    const intervals = [
      { title: '間歇 1 / 3・八卦山短陡坡', grade: '+8.5%', desc: '站姿抽車熱身，征服第一段陡坡！' },
      { title: '間歇 2 / 3・鳶峰好漢坡', grade: '+10.5%', desc: '坡度加劇！保持高迴轉節奏衝上去！' },
      { title: '間歇 3 / 3・武嶺天堂路', grade: '+12.0%', desc: '終極魔王坡！全力狂按突破極限！' },
    ];
    const curInterval = intervals[Math.min(intervals.length - 1, st.intervalIdx)];
    const rx = 10 + st.climbPct * 0.78;
    const ry = 82 - st.climbPct * 0.62;

    let actionAreaHtml = '';
    if (st.phase === 'ready') {
      actionAreaHtml = `
        <div class="train-ready-box">
          <p class="train-hint">在時間限制內瘋狂點擊衝刺鈕（或連按 <b>空白鍵 / ↑ / W</b>）拉高瓦數與迴轉速，連續征服 3 組陡坡間歇即可永久強化車手屬性！</p>
          <button id="btn-train-start" type="button" class="btn btn-primary btn-start-hero interactive" style="min-width:240px;">
            <span class="start-hero-label">🔥 開始 3 組爬坡間歇訓練！</span>
          </button>
        </div>
      `;
    } else if (st.phase === 'active') {
      actionAreaHtml = `
        <div class="train-active-box">
          <button id="btn-train-mash" type="button" class="btn btn-train-mash interactive">
            ⚡ 狂按抽車衝刺！（空白鍵 / ↑ / 點擊）
          </button>
          <span id="train-spark-pop" class="train-spark-pop" aria-hidden="true"></span>
        </div>
      `;
    } else if (st.phase === 'interval_clear') {
      actionAreaHtml = `
        <div class="train-clear-box">
          <div class="train-clear-title">🎉 ${curInterval.title} 征服成功！</div>
          <p class="train-hint">稍作喘息，準備挑戰下一組更陡的坡度！</p>
          <button id="btn-train-next" type="button" class="btn btn-green interactive">⛰️ 挑戰下一組間歇 →</button>
        </div>
      `;
    } else if (st.phase === 'reward') {
      if (st.rewardClaimedMsg) {
        actionAreaHtml = `
          <div class="train-clear-box">
            <div class="train-clear-title">🏆 ${st.rewardClaimedMsg}</div>
            <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:6px;">
              <button id="btn-train-again" type="button" class="btn btn-green interactive">🔄 再練一輪</button>
              <button id="btn-train-ride" type="button" class="btn btn-primary interactive">🚴 馬上上場實戰！</button>
            </div>
          </div>
        `;
      } else {
        actionAreaHtml = `
          <div class="train-reward-box">
            <div class="train-clear-title">🏆 3 組爬坡衝刺全制霸！請選擇 ${char.name} 的永久訓練強化（皆附贈 🪙 +60 金幣）：</div>
            <div class="train-reward-grid">
              <button type="button" class="btn btn-blue interactive train-reward-btn" data-reward="ftp">
                <span>⚡ FTP 閾值功率</span>
                <b>+2 W（目前 +${boost.ftpBonus}W）</b>
              </button>
              <button type="button" class="btn btn-red interactive train-reward-btn" data-reward="wprime">
                <span>🔥 W' 無氧電池</span>
                <b>+0.3 kJ（目前 +${boost.wPrimeBonusKj.toFixed(1)}kJ）</b>
              </button>
              <button type="button" class="btn btn-green interactive train-reward-btn" data-reward="sprint">
                <span>🚀 抽車衝刺倍率</span>
                <b>+0.03x（目前 +${boost.sprintBonus.toFixed(2)}x）</b>
              </button>
            </div>
          </div>
        `;
      }
    } else {
      actionAreaHtml = `
        <div class="train-clear-box">
          <div class="train-clear-title" style="color:#f87171;">💦 時間到！差一點就攻頂了！</div>
          <p class="train-hint">節奏再快一點，連按空白鍵或瘋狂點擊衝刺鈕就能衝過陡坡！</p>
          <button id="btn-train-retry" type="button" class="btn btn-primary interactive">🔁 重新挑戰此組間歇</button>
        </div>
      `;
    }

    this.root.innerHTML = `
      <div class="mk-menu-screen interactive">
        ${this.renderMenuBackdropDecor()}
        <div class="mk-menu-shell">
          ${this.renderMkHeader({
            title: '生涯訓練・爬坡重複衝刺訓練小遊戲',
            backBtnId: 'btn-close-train',
            backBtnLabel: '← 返回主選單',
            coins: save.coins,
          })}

          <div class="mk-menu-body mk-train-body">
            <div class="mk-card mk-train-card">
              <div class="mk-checkered-header">
                <span class="mk-checkered-pill">⛰️ ${curInterval.title}・坡度 ${curInterval.grade}</span>
              </div>
              <div class="mk-train-card-inner">
                <div class="train-rider-strip mk-train-rider-strip">
                  <img src="${char.portraitPath}" alt="${char.name}" style="border-color:${char.accentColor};" />
                  <div class="train-rider-info">
                    <div class="train-rider-name">${char.name} <span style="font-size:13px;color:#0284c7;">（已完成 ${boost.sessionsCompleted} 次訓練）</span></div>
                    <div class="train-rider-stats">
                      FTP <b>${char.physics.ftpWatts + boost.ftpBonus}W</b>${boost.ftpBonus ? ` (+${boost.ftpBonus})` : ''} ｜
                      W' <b>${(char.physics.wPrimeKj + boost.wPrimeBonusKj).toFixed(1)}kJ</b>${boost.wPrimeBonusKj ? ` (+${boost.wPrimeBonusKj.toFixed(1)})` : ''} ｜
                      衝刺 <b>${(char.physics.sprintMultiplier + boost.sprintBonus).toFixed(2)}x</b>${boost.sprintBonus ? ` (+${boost.sprintBonus.toFixed(2)})` : ''}
                    </div>
                  </div>
                  <div class="train-interval-pill">
                    <span>${curInterval.title}</span>
                    <b>坡度 ${curInterval.grade}</b>
                  </div>
                </div>

                <!-- Visual Steep Virtual Climb Stage -->
                <div class="train-slope-stage">
                  <svg class="train-slope-svg" viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true">
                    <defs>
                      <linearGradient id="slopeSky" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#0284c7" />
                        <stop offset="65%" stop-color="#38bdf8" />
                        <stop offset="100%" stop-color="#bae6fd" />
                      </linearGradient>
                      <linearGradient id="slopeHill" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stop-color="#16a34a" />
                        <stop offset="60%" stop-color="#15803d" />
                        <stop offset="100%" stop-color="#0f766e" />
                      </linearGradient>
                    </defs>
                    <rect x="0" y="0" width="400" height="160" fill="url(#slopeSky)" />
                    <polygon points="0,155 400,25 400,160 0,160" fill="url(#slopeHill)" />
                    <line x1="25" y1="142" x2="365" y2="36" stroke="#334155" stroke-width="14" stroke-linecap="round" />
                    <line x1="25" y1="142" x2="365" y2="36" stroke="#facc15" stroke-width="2.5" stroke-dasharray="10 8" />
                  </svg>
                  <div class="train-summit-flag">🏁 頂點</div>
                  <div id="train-rider-marker" class="train-rider-marker" style="left:${rx.toFixed(1)}%;top:${ry.toFixed(1)}%;border-color:${char.accentColor};">
                    <img src="${char.portraitPath}" alt="${char.name}" />
                  </div>
                  <div class="train-live-hud">
                    <div class="train-metric"><span>倒數計時</span><b id="train-timer">${st.timeLeftSec.toFixed(1)}s</b></div>
                    <div class="train-metric"><span>輸出功率</span><b id="train-watts">${Math.round(st.powerWatts)} W</b></div>
                    <div class="train-metric"><span>迴轉速</span><b id="train-rpm">${Math.round(st.cadenceRpm)} RPM</b></div>
                    <div class="train-metric"><span>攻頂進度</span><b id="train-pct">${Math.round(st.climbPct)}%</b></div>
                  </div>
                </div>

                <div class="train-bar-wrap">
                  <div class="train-bar-track">
                    <div id="train-progress-fill" class="train-bar-fill" style="width:${st.climbPct.toFixed(1)}%;"></div>
                  </div>
                </div>

                ${actionAreaHtml}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-train')?.addEventListener('click', () => {
      this.stopTrainingLoop();
      this.cb.onOpenModal('none');
    });
    this.root.querySelector('#btn-train-start')?.addEventListener('click', () => this.startTrainingInterval(save, true));
    this.root.querySelector('#btn-train-next')?.addEventListener('click', () => {
      this.trainingState.intervalIdx += 1;
      this.startTrainingInterval(save, false);
    });
    this.root.querySelector('#btn-train-retry')?.addEventListener('click', () => this.startTrainingInterval(save, false));
    this.root.querySelector('#btn-train-again')?.addEventListener('click', () => this.startTrainingInterval(save, true));
    this.root.querySelector('#btn-train-ride')?.addEventListener('click', () => {
      this.stopTrainingLoop();
      this.cb.onStartRace();
    });
    this.root.querySelector('#btn-train-mash')?.addEventListener('click', () => this.registerTrainingTap());
    this.root.querySelectorAll<HTMLElement>('[data-reward]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stat = btn.dataset.reward as 'ftp' | 'wprime' | 'sprint';
        this.cb.onCompleteTraining(char.id, stat, 60);
        const labels = {
          ftp: 'FTP +2W 與 🪙 +60 金幣已永久記錄！',
          wprime: "W' 無氧電池 +0.3 kJ 與 🪙 +60 金幣已永久記錄！",
          sprint: '衝刺倍率 +0.03x 與 🪙 +60 金幣已永久記錄！',
        };
        this.trainingState.rewardClaimedMsg = `${char.name} 獲得 ${labels[stat]}`;
        this.renderTrainingModal(save, false);
      });
    });
  }

  // Fresh Japanese Anime Glassmorphic In-Game HUD (matching reference layout)
  private renderHud(save: SaveData, hud: HudSnapshot): void {
    const char = getCharacterById(save.selectedCharId);
    const gearDisplay = `${hud.frontTeeth}×${hud.rearTeeth}`;
    const slopeSign = hud.gradePct > 0.05 ? '+' : '';
    const pct = Math.max(0, Math.min(100, (hud.distanceKm / Math.max(0.1, hud.totalKm)) * 100));

    this.root.innerHTML = `
      <div class="hud-layer glass-hud-layer">
        <!-- Top Row: Left Column (Speed + Stamina + Supplies), Center (Route Progress), Right (Rank + Utility Icons) -->
        <div class="glass-hud-top">
          <!-- LEFT COLUMN -->
          <div class="glass-hud-left">
            <!-- 1. Top-Left Speed Card -->
            <div class="glass-card glass-speed-card" aria-label="車速與齒比坡度">
              <div class="glass-speed-main">
                <span id="hud-speed" class="glass-speed-val">${Math.round(hud.speedKmh)}</span>
                <span class="glass-speed-unit">km/h</span>
              </div>
              <div class="glass-speed-meta">
                <button id="hud-gear-btn" type="button" class="glass-gear-btn interactive" title="點擊切換 50T / 34T 大小盤（Q/E/R/F 變速）">
                  <span id="hud-gear">${gearDisplay}</span>
                </button>
                <div class="glass-slope-wrap" title="即時道路坡度">
                  <svg class="glass-ramp-ico" viewBox="0 0 22 14" aria-hidden="true">
                    <path d="M1 13 L21 13 L21 2 Z" fill="currentColor" opacity="0.92" />
                  </svg>
                  <span id="hud-grade" class="glass-grade-val">${slopeSign}${hud.gradePct.toFixed(1)}%</span>
                </div>
              </div>
            </div>

            <!-- 2. Left Stamina Card (3 labeled horizontal bars) -->
            <div class="glass-card glass-stamina-card" aria-label="三層生理體力">
              <div class="glass-bar-group">
                <div class="glass-bar-head">
                  <span class="glass-bar-label">有氧耐力</span>
                  <span id="phys-green-val" class="glass-bar-num">100%</span>
                </div>
                <div class="glass-bar-track">
                  <div id="phys-green-fill" class="glass-bar-fill glass-fill-green" style="width:100%;"></div>
                  <div class="glass-threshold-tick" style="left:65%;" title="65% 衰退加速門檻"></div>
                </div>
              </div>

              <div class="glass-bar-group">
                <div class="glass-bar-head">
                  <span class="glass-bar-label">無氧抗阻</span>
                  <span id="phys-yellow-val" class="glass-bar-num">100%</span>
                </div>
                <div class="glass-bar-track">
                  <div id="phys-yellow-fill" class="glass-bar-fill glass-fill-yellow" style="width:100%;"></div>
                  <div id="phys-blue-cap" class="phys-blue-cap" style="left:100%;width:0%;" title="藍色疲勞上限"></div>
                  <div id="phys-blue-line" class="phys-blue-line" style="left:100%;"></div>
                </div>
              </div>

              <div class="glass-bar-group">
                <div class="glass-bar-head">
                  <span class="glass-bar-label">爆發力 W'</span>
                  <span id="phys-red-val" class="glass-bar-num">${hud.wPrimeKj.toFixed(1)}kJ</span>
                </div>
                <div class="glass-bar-track">
                  <div id="phys-red-fill" class="glass-bar-fill glass-fill-red" style="width:100%;"></div>
                </div>
              </div>
            </div>

            <!-- 3. Left Supply Buttons (Water Bottle + Energy Gel) -->
            <div class="glass-card glass-supply-card">
              <button id="btn-supply-water" data-testid="supply-water" type="button" class="glass-supply-btn interactive" title="喝水補給（快捷鍵 1）" aria-label="喝水">
                <img src="assets/sprites/pickup_water.png" alt="喝水" class="glass-supply-ico" />
                <span class="glass-supply-name">喝水</span>
                <span class="glass-supply-key">1</span>
                <div id="water-cd-bar" class="glass-cd-bar" style="width:0%;"></div>
                <span id="water-cd-text" class="glass-cd-text" style="display:none;"></span>
              </button>
              <button id="btn-supply-gel" data-testid="supply-gel" type="button" class="glass-supply-btn interactive" title="能量膠補給（快捷鍵 2）" aria-label="能量膠">
                <img src="assets/sprites/pickup_gel.png" alt="能量膠" class="glass-supply-ico" />
                <span class="glass-supply-name">能量膠</span>
                <span class="glass-supply-key">2</span>
                <div id="gel-cd-bar" class="glass-cd-bar" style="width:0%;"></div>
                <span id="gel-cd-text" class="glass-cd-text" style="display:none;"></span>
              </button>
            </div>
          </div>

          <!-- TOP-CENTER: Route Progress Card + Contextual Alerts -->
          <div class="glass-hud-center">
            <div class="glass-card glass-route-card" aria-label="路線進度">
              <div class="glass-route-header">
                <div class="glass-player-chip" aria-label="目前車手">
                  <img src="${char.portraitPath}" alt="${char.name}" class="glass-player-chip-avatar" style="border-color:${char.accentColor};" />
                  <span class="glass-player-chip-name">${char.name}</span>
                </div>
                <div id="hud-route-title" class="glass-route-title">${hud.routeName} ${hud.realDistanceKm.toFixed(1)}km / ${hud.realTotalKm.toFixed(0)}km</div>
              </div>
              <div class="glass-route-bar-wrap">
                <div class="glass-route-track">
                  <div id="hud-progress" class="glass-route-fill" style="width:${pct.toFixed(1)}%;"></div>
                </div>
                <div id="hud-route-pin" class="glass-route-pin glass-pin-rider" style="left:${pct.toFixed(1)}%;border-color:${char.accentColor};" aria-hidden="true">
                  <img src="${char.portraitPath}" alt="${char.name}" class="glass-pin-avatar" />
                </div>
                <div class="glass-route-pin glass-pin-goal" style="left:88%;" aria-hidden="true">📍</div>
              </div>
              <div class="glass-route-landmarks">
                <span id="hud-seg-label" class="glass-lm-left">${hud.currentSegmentLabel || hud.finishLandmark}</span>
                <span id="hud-finish-label" class="glass-lm-right">${hud.finishLandmark}</span>
              </div>
            </div>

            <!-- Contextual status pills (hidden when inactive so center screen stays clean) -->
            <div class="glass-center-alerts">
              <div class="stage4-hud-pills">
                <div id="hud-alt-temp-pill" class="altitude-temp-pill" style="display:none;">⛰️ 海拔 450m ｜ 🌡️ 20.0°C</div>
                <div id="hud-cold-limit-pill" class="cold-limit-pill" style="display:none;">🥶 低溫極限・持續踩踏保暖</div>
                <div id="hud-lap-pill" class="lap-hud-pill" style="display:none;">🔄 第 1/2 圈</div>
                <div id="hud-cutoff-pill" class="cutoff-pill" style="display:none;">⏱️ 關門倒數 7:00</div>
                <div id="hud-hypoxia-pill" class="hypoxia-pill" style="display:none;">🫁 高山缺氧</div>
                <div id="hud-headlight-pill" class="headlight-pill" style="display:none;">🔦 車燈 ON</div>
                <div id="hud-shift-hint" class="shift-hint-pill" style="display:none;"></div>
              </div>
              <div id="hud-sprint-box" class="hud-sprint-box" style="display:none;" aria-label="水社段衝刺王計時器">
                <div class="hud-sprint-top">
                  <span id="hud-sprint-title">⚡ 水社段衝刺王・木棧道計時</span>
                  <span id="hud-sprint-delta" class="hud-sprint-delta ahead">目標 14.5s</span>
                </div>
                <div class="hud-sprint-main">
                  <span id="hud-sprint-timer" class="hud-sprint-timer">0.00s</span>
                  <div class="hud-sprint-metrics">
                    <span id="hud-sprint-peak">⚡ 0.0 km/h</span>
                  </div>
                </div>
                <div class="hud-sprint-track">
                  <div id="hud-sprint-fill" class="hud-sprint-fill"></div>
                </div>
              </div>
              <div id="hud-banner" class="hud-banner" style="display:none;"></div>
              <div id="hud-bonk-alert" class="bonk-alert-pill" style="display:none;">⚠️ 撞牆 BONKING！請立刻喝水或吃能量膠！</div>
              <div id="hud-supertuck-badge" class="supertuck-pill" style="display:none;">🦅 SUPERTUCK 俯臥降風阻回體中</div>
            </div>
          </div>

          <!-- TOP-RIGHT: Rank Card + Compact Utility Controls -->
          <div class="glass-hud-right">
            <div id="hud-rank-wrap" class="glass-card glass-rank-card" aria-label="即時名次">
              <span class="glass-rank-pre">第</span>
              <span id="hud-rank-num" class="glass-rank-num">${hud.rank}</span>
              <span class="glass-rank-suf">/ <span id="hud-rank-total">${hud.totalRacers}</span> 名</span>
            </div>

            <div class="glass-right-tools">
              <button id="hud-debug" data-testid="debug-toggle" class="glass-icon-btn interactive ${hud.debugOpen ? 'active-btn' : ''}" aria-label="調參面板" title="物理調參面板 (F2)">🔧</button>
              <button id="hud-mute" class="glass-icon-btn interactive" aria-label="切換音效" title="切換音效 (M)">${hud.muted ? '🔇' : '🔊'}</button>
              <button id="hud-pause" class="glass-icon-btn interactive" aria-label="暫停" title="暫停 (P/Esc)">⏸</button>
            </div>
          </div>
        </div>

        <!-- Toggleable Debug Tuning Panel -->
        <aside id="debug-tuning-panel" class="debug-panel interactive" style="display:${hud.debugOpen ? 'flex' : 'none'};" aria-label="物理調參面板">
          <div class="debug-header">
            <span class="debug-title">🔧 物理調參面板（60Hz）</span>
            <div class="debug-header-actions">
              <button id="debug-reset" type="button" class="debug-mini-btn">重置</button>
              <button id="debug-close" type="button" class="debug-mini-btn">✕</button>
            </div>
          </div>
          <div id="debug-telemetry" class="debug-telemetry"></div>
          <div class="debug-sliders">
            ${this.renderDebugSlider('baseCruiseWatts', '巡航功率 (W)', 120, 420, 5, TUNING_CONFIG.baseCruiseWatts)}
            ${this.renderDebugSlider('sprintPowerWatts', '抽車功率 (W)', 260, 750, 10, TUNING_CONFIG.sprintPowerWatts)}
            ${this.renderDebugSlider('totalMassKg', '車手+車重 (kg)', 55, 110, 1, TUNING_CONFIG.totalMassKg)}
            ${this.renderDebugSlider('cda', '風阻 CdA (m²)', 0.2, 0.5, 0.01, TUNING_CONFIG.cda)}
            ${this.renderDebugSlider('crr', '滾阻 Crr', 0.002, 0.01, 0.0005, TUNING_CONFIG.crr)}
            ${this.renderDebugSlider('accelResponseScale', '加速響應倍率', 1.0, 4.0, 0.1, TUNING_CONFIG.accelResponseScale)}
            ${this.renderDebugSlider('steerSpeed', '轉向靈敏度', 1.0, 3.2, 0.05, TUNING_CONFIG.steerSpeed)}
            ${this.renderDebugSlider('centrifugalStrength', '彎道離心力', 0.05, 0.6, 0.02, TUNING_CONFIG.centrifugalStrength)}
            ${this.renderDebugSlider('inputBufferMs', '換檔緩衝 (ms)', 40, 250, 10, TUNING_CONFIG.inputBufferMs)}
          </div>
        </aside>

        <!-- Bottom Controls Dock: Ultimate Button (always accessible at bottom) + Mobile Touch Controls -->
        <div class="glass-touch-dock">
          <div class="touch-steer-group">
            <button id="touch-left" class="touch-btn" aria-label="左轉">◀</button>
            <button id="touch-right" class="touch-btn" aria-label="右轉">▶</button>
          </div>
          <div class="glass-ult-dock">
            <button id="btn-ultimate" data-testid="ultimate-button" class="glass-ult-btn interactive" type="button" title="發動專屬必殺技 (Shift / X)">
              <div id="hud-ult-fill" class="glass-ult-fill" style="width:25%;"></div>
              <span id="hud-ult-label" class="glass-ult-label">🔥 必殺技 25%</span>
            </button>
          </div>
          <div class="touch-right-controls">
            <div class="touch-shift-group">
              <button id="touch-shift-down" type="button" class="touch-shift-btn interactive" aria-label="降檔（輕齒）">－檔</button>
              <button id="touch-shift-up" type="button" class="touch-shift-btn interactive" aria-label="升檔（重齒）">＋檔</button>
              <button id="touch-coast" type="button" class="touch-shift-btn touch-coast-btn interactive" aria-label="停止踩踏滑行">滑行</button>
            </div>
            <button id="touch-sprint" class="touch-sprint-btn">🔥 重踩</button>
          </div>
        </div>
      </div>
    `;

    this.hudEls = {
      speed: this.root.querySelector<HTMLElement>('#hud-speed') ?? undefined,
      grade: this.root.querySelector<HTMLElement>('#hud-grade') ?? undefined,
      routeTitle: this.root.querySelector<HTMLElement>('#hud-route-title') ?? undefined,
      routePin: this.root.querySelector<HTMLElement>('#hud-route-pin') ?? undefined,
      segLabel: this.root.querySelector<HTMLElement>('#hud-seg-label') ?? undefined,
      finishLabel: this.root.querySelector<HTMLElement>('#hud-finish-label') ?? undefined,
      rankNum: this.root.querySelector<HTMLElement>('#hud-rank-num') ?? undefined,
      rankTotal: this.root.querySelector<HTMLElement>('#hud-rank-total') ?? undefined,
      rankWrap: this.root.querySelector<HTMLElement>('#hud-rank-wrap') ?? undefined,
      progressFill: this.root.querySelector<HTMLElement>('#hud-progress') ?? undefined,
      greenFill: this.root.querySelector<HTMLElement>('#phys-green-fill') ?? undefined,
      greenVal: this.root.querySelector<HTMLElement>('#phys-green-val') ?? undefined,
      yellowFill: this.root.querySelector<HTMLElement>('#phys-yellow-fill') ?? undefined,
      blueCeilingCap: this.root.querySelector<HTMLElement>('#phys-blue-cap') ?? undefined,
      blueCeilingLine: this.root.querySelector<HTMLElement>('#phys-blue-line') ?? undefined,
      yellowVal: this.root.querySelector<HTMLElement>('#phys-yellow-val') ?? undefined,
      redFill: this.root.querySelector<HTMLElement>('#phys-red-fill') ?? undefined,
      redVal: this.root.querySelector<HTMLElement>('#phys-red-val') ?? undefined,
      bonkAlert: this.root.querySelector<HTMLElement>('#hud-bonk-alert') ?? undefined,
      supertuckBadge: this.root.querySelector<HTMLElement>('#hud-supertuck-badge') ?? undefined,
      lapPill: this.root.querySelector<HTMLElement>('#hud-lap-pill') ?? undefined,
      cutOffPill: this.root.querySelector<HTMLElement>('#hud-cutoff-pill') ?? undefined,
      hypoxiaPill: this.root.querySelector<HTMLElement>('#hud-hypoxia-pill') ?? undefined,
      altTempPill: this.root.querySelector<HTMLElement>('#hud-alt-temp-pill') ?? undefined,
      coldLimitPill: this.root.querySelector<HTMLElement>('#hud-cold-limit-pill') ?? undefined,
      headlightPill: this.root.querySelector<HTMLElement>('#hud-headlight-pill') ?? undefined,
      btnWater: this.root.querySelector<HTMLElement>('#btn-supply-water') ?? undefined,
      waterCdBar: this.root.querySelector<HTMLElement>('#water-cd-bar') ?? undefined,
      waterCdText: this.root.querySelector<HTMLElement>('#water-cd-text') ?? undefined,
      btnGel: this.root.querySelector<HTMLElement>('#btn-supply-gel') ?? undefined,
      gelCdBar: this.root.querySelector<HTMLElement>('#gel-cd-bar') ?? undefined,
      gelCdText: this.root.querySelector<HTMLElement>('#gel-cd-text') ?? undefined,
      banner: this.root.querySelector<HTMLElement>('#hud-banner') ?? undefined,
      muteBtn: this.root.querySelector<HTMLElement>('#hud-mute') ?? undefined,
      ultBtn: this.root.querySelector<HTMLElement>('#btn-ultimate') ?? undefined,
      ultFill: this.root.querySelector<HTMLElement>('#hud-ult-fill') ?? undefined,
      ultLabel: this.root.querySelector<HTMLElement>('#hud-ult-label') ?? undefined,
      gearVal: this.root.querySelector<HTMLElement>('#hud-gear') ?? undefined,
      shiftHint: this.root.querySelector<HTMLElement>('#hud-shift-hint') ?? undefined,
      touchShiftUp: this.root.querySelector<HTMLElement>('#touch-shift-up') ?? undefined,
      touchShiftDown: this.root.querySelector<HTMLElement>('#touch-shift-down') ?? undefined,
      debugBtn: this.root.querySelector<HTMLElement>('#hud-debug') ?? undefined,
      debugPanel: this.root.querySelector<HTMLElement>('#debug-tuning-panel') ?? undefined,
      debugTelemetry: this.root.querySelector<HTMLElement>('#debug-telemetry') ?? undefined,
      sprintBox: this.root.querySelector<HTMLElement>('#hud-sprint-box') ?? undefined,
      sprintTitle: this.root.querySelector<HTMLElement>('#hud-sprint-title') ?? undefined,
      sprintTimer: this.root.querySelector<HTMLElement>('#hud-sprint-timer') ?? undefined,
      sprintPeak: this.root.querySelector<HTMLElement>('#hud-sprint-peak') ?? undefined,
      sprintDelta: this.root.querySelector<HTMLElement>('#hud-sprint-delta') ?? undefined,
      sprintFill: this.root.querySelector<HTMLElement>('#hud-sprint-fill') ?? undefined,
    };

    this.root.querySelector('#hud-debug')?.addEventListener('click', () => this.cb.onToggleDebug());
    this.root.querySelector('#debug-close')?.addEventListener('click', () => this.cb.onToggleDebug());
    this.root.querySelector('#debug-reset')?.addEventListener('click', () => {
      this.cb.onResetTuning();
      this.syncDebugSliders();
    });
    this.root.querySelector('#hud-mute')?.addEventListener('click', () => this.cb.onToggleMute());
    this.root.querySelector('#hud-pause')?.addEventListener('click', () => this.cb.onPause());
    this.root.querySelector('#btn-ultimate')?.addEventListener('click', () => this.cb.onTriggerUltimate());
    this.root.querySelector('#btn-supply-water')?.addEventListener('click', () => this.cb.onUseWater());
    this.root.querySelector('#btn-supply-gel')?.addEventListener('click', () => this.cb.onUseGel());
    this.root.querySelector('#hud-gear-btn')?.addEventListener('click', () => {
      const isBigRing = this.hudEls.gearVal?.textContent?.startsWith('50') ?? true;
      this.cb.onShiftGear(isBigRing ? 'front_down' : 'front_up');
    });

    this.root.querySelector('#touch-shift-down')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onShiftGear('smart_down');
    });
    this.root.querySelector('#touch-shift-up')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.cb.onShiftGear('smart_up');
    });

    this.root.querySelectorAll<HTMLInputElement>('.debug-slider-input').forEach((input) => {
      input.addEventListener('input', () => {
        const key = input.dataset.tkey as keyof TuningConfig;
        const val = Number(input.value);
        const valEl = this.root.querySelector<HTMLElement>(`#debug-val-${key}`);
        if (valEl) valEl.textContent = this.formatTuningVal(key, val);
        this.cb.onUpdateTuning(key, val);
      });
      input.addEventListener('change', () => input.blur());
    });

    this.bindTouchHold('#touch-left', 'left');
    this.bindTouchHold('#touch-right', 'right');
    this.bindTouchHold('#touch-sprint', 'sprint');
    this.bindTouchHold('#touch-coast', 'coast');

    this.updateHud(hud);
  }

  private renderDebugSlider(
    key: keyof TuningConfig,
    label: string,
    min: number,
    max: number,
    step: number,
    value: number,
  ): string {
    return `
      <label class="debug-slider-row">
        <div class="debug-slider-head">
          <span>${label}</span>
          <span id="debug-val-${key}" class="debug-slider-val">${this.formatTuningVal(key, value)}</span>
        </div>
        <input
          class="debug-slider-input"
          type="range"
          data-tkey="${key}"
          min="${min}"
          max="${max}"
          step="${step}"
          value="${value}"
        />
      </label>
    `;
  }

  private formatTuningVal(key: keyof TuningConfig, value: number): string {
    if (key === 'crr') return value.toFixed(4);
    if (key === 'cda' || key === 'steerSpeed' || key === 'centrifugalStrength') return value.toFixed(2);
    if (key === 'accelResponseScale') return `${value.toFixed(1)}x`;
    return String(Math.round(value));
  }

  private syncDebugSliders(): void {
    this.root.querySelectorAll<HTMLInputElement>('.debug-slider-input').forEach((input) => {
      const key = input.dataset.tkey as keyof TuningConfig;
      const val = Number(TUNING_CONFIG[key]);
      input.value = String(val);
      const valEl = this.root.querySelector<HTMLElement>(`#debug-val-${key}`);
      if (valEl) valEl.textContent = this.formatTuningVal(key, val);
    });
  }

  private bindTouchHold(selector: string, control: 'left' | 'right' | 'sprint' | 'coast'): void {
    const el = this.root.querySelector<HTMLElement>(selector);
    if (!el) return;
    const press = (e: Event) => {
      e.preventDefault();
      el.classList.add('pressed');
      this.cb.onTouchInput(control, true);
    };
    const release = (e: Event) => {
      e.preventDefault();
      el.classList.remove('pressed');
      this.cb.onTouchInput(control, false);
    };
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
  }

  public updateHud(hud: HudSnapshot): void {
    if (!this.hudEls.speed) return;
    this.hudEls.speed.textContent = String(Math.round(hud.speedKmh));
    if (this.hudEls.grade) {
      const sign = hud.gradePct > 0.05 ? '+' : '';
      this.hudEls.grade.textContent = `${sign}${hud.gradePct.toFixed(1)}%`;
      this.hudEls.grade.style.color = hud.gradePct > 5 ? '#fca5a5' : hud.gradePct < -2 ? '#7dd3fc' : '#ffffff';
    }
    if (this.hudEls.gearVal) {
      this.hudEls.gearVal.textContent = `${hud.frontTeeth}×${hud.rearTeeth}`;
    }
    if (this.hudEls.routeTitle) {
      const totalStr = hud.realTotalKm % 1 === 0 ? hud.realTotalKm.toFixed(0) : hud.realTotalKm.toFixed(1);
      this.hudEls.routeTitle.textContent = `${hud.routeName} ${hud.realDistanceKm.toFixed(1)}km / ${totalStr}km`;
    }
    const pct = Math.max(0, Math.min(100, (hud.distanceKm / Math.max(0.1, hud.totalKm)) * 100));
    if (this.hudEls.progressFill) {
      this.hudEls.progressFill.style.width = `${pct.toFixed(1)}%`;
    }
    if (this.hudEls.routePin) {
      const clampedPin = Math.max(4, Math.min(96, pct));
      this.hudEls.routePin.style.left = `${clampedPin.toFixed(1)}%`;
    }
    if (this.hudEls.segLabel) {
      this.hudEls.segLabel.textContent = hud.currentSegmentLabel || hud.finishLandmark;
    }
    if (this.hudEls.finishLabel) {
      this.hudEls.finishLabel.textContent = hud.finishLandmark;
    }

    if (this.hudEls.rankNum) {
      this.hudEls.rankNum.textContent = String(hud.rank);
    }
    if (this.hudEls.rankTotal) {
      this.hudEls.rankTotal.textContent = String(hud.totalRacers);
    }

    if (this.hudEls.shiftHint) {
      if (hud.shiftRecommendation !== 'none' && hud.shiftHintText) {
        this.hudEls.shiftHint.style.display = 'inline-flex';
        this.hudEls.shiftHint.textContent = `💡 ${hud.shiftHintText}`;
      } else {
        this.hudEls.shiftHint.style.display = 'none';
      }
    }
    if (this.hudEls.touchShiftDown) {
      const recDown = hud.shiftRecommendation === 'down' || hud.shiftRecommendation === 'front_down';
      this.hudEls.touchShiftDown.classList.toggle('shift-recommended', recDown);
    }
    if (this.hudEls.touchShiftUp) {
      const recUp = hud.shiftRecommendation === 'up' || hud.shiftRecommendation === 'front_up';
      this.hudEls.touchShiftUp.classList.toggle('shift-recommended', recUp);
    }
    if (this.hudEls.debugBtn) {
      this.hudEls.debugBtn.classList.toggle('active-btn', hud.debugOpen);
    }
    if (this.hudEls.debugPanel) {
      this.hudEls.debugPanel.style.display = hud.debugOpen ? 'flex' : 'none';
      if (hud.debugOpen && this.hudEls.debugTelemetry) {
        this.hudEls.debugTelemetry.innerHTML = `
          <div>齒比：<b>${hud.gearLabel}</b>・迴轉 <b>${hud.cadenceRpm} RPM</b>（${Math.round(hud.cadenceEfficiency * 100)}%）</div>
          <div>功率：<b>${hud.powerWatts}W</b>・FTP <b>${hud.ftpWatts}W</b>・W' <b>${hud.wPrimeKj.toFixed(1)}/${hud.wPrimeMaxKj.toFixed(1)} kJ</b></div>
          <div>破風：<b>${hud.draftingPct}%</b>（第${hud.draftPosition}位・減阻 -${hud.draftReductionPct}%・省 ${hud.draftSavedWatts}W）</div>
          <div>空氣密度 ρ：<b>${hud.airDensityRho.toFixed(3)}</b>・阻力 風 <b>${hud.aeroPowerW}W</b> 坡 <b>${hud.gravityPowerW}W</b></div>
        `;
      }
    }

    // Three-Layer Physiological Energy Bars
    if (this.hudEls.greenFill && this.hudEls.greenVal) {
      const g = Math.max(0, Math.min(100, hud.staminaGreen));
      this.hudEls.greenFill.style.width = `${g}%`;
      this.hudEls.greenFill.classList.toggle('phys-warn', g < 65 && !hud.bonking);
      this.hudEls.greenFill.classList.toggle('phys-bonk', hud.bonking);
      this.hudEls.greenVal.textContent = hud.bonking ? '撞牆!' : `${Math.round(g)}%`;
      this.hudEls.greenVal.style.color = hud.bonking ? '#fca5a5' : g < 65 ? '#fde047' : 'rgba(255,255,255,0.85)';
    }
    if (
      this.hudEls.yellowFill &&
      this.hudEls.blueCeilingCap &&
      this.hudEls.blueCeilingLine &&
      this.hudEls.yellowVal
    ) {
      const y = Math.max(0, Math.min(100, hud.resistanceYellow));
      const ceil = Math.max(0, Math.min(100, hud.fatigueCeilingBlue));
      this.hudEls.yellowFill.style.width = `${y}%`;
      this.hudEls.blueCeilingCap.style.left = `${ceil}%`;
      this.hudEls.blueCeilingCap.style.width = `${Math.max(0, 100 - ceil)}%`;
      this.hudEls.blueCeilingLine.style.left = `${ceil}%`;
      this.hudEls.yellowVal.textContent = `${Math.round(y)}%`;
    }
    if (this.hudEls.redFill && this.hudEls.redVal) {
      const wPct = Math.max(0, Math.min(100, (hud.wPrimeKj / Math.max(0.1, hud.wPrimeMaxKj)) * 100));
      this.hudEls.redFill.style.width = `${wPct}%`;
      this.hudEls.redVal.textContent = `${hud.wPrimeKj.toFixed(1)}kJ`;
    }

    // Bonking & Supertuck status banners
    if (this.hudEls.bonkAlert) {
      this.hudEls.bonkAlert.style.display = hud.bonking ? 'inline-flex' : 'none';
    }
    if (this.hudEls.supertuckBadge) {
      this.hudEls.supertuckBadge.style.display = hud.supertuckActive ? 'inline-flex' : 'none';
    }

    // Active Supply Buttons & Cooldown Overlays
    if (this.hudEls.btnWater && this.hudEls.waterCdBar && this.hudEls.waterCdText) {
      const onCd = hud.waterCooldownSec > 0.05;
      this.hudEls.btnWater.classList.toggle('on-cooldown', onCd);
      const frac = onCd ? Math.min(100, (hud.waterCooldownSec / Math.max(1, hud.waterCooldownMaxSec)) * 100) : 0;
      this.hudEls.waterCdBar.style.width = `${frac}%`;
      this.hudEls.waterCdText.style.display = onCd ? 'inline-flex' : 'none';
      if (onCd) this.hudEls.waterCdText.textContent = `${Math.ceil(hud.waterCooldownSec)}s`;
    }
    if (this.hudEls.btnGel && this.hudEls.gelCdBar && this.hudEls.gelCdText) {
      const onCd = hud.gelCooldownSec > 0.05;
      this.hudEls.btnGel.classList.toggle('on-cooldown', onCd);
      const frac = onCd ? Math.min(100, (hud.gelCooldownSec / Math.max(1, hud.gelCooldownMaxSec)) * 100) : 0;
      this.hudEls.gelCdBar.style.width = `${frac}%`;
      this.hudEls.gelCdText.style.display = onCd ? 'inline-flex' : 'none';
      if (onCd) this.hudEls.gelCdText.textContent = `${Math.ceil(hud.gelCooldownSec)}s`;
    }

    if (this.hudEls.muteBtn) {
      this.hudEls.muteBtn.textContent = hud.muted ? '🔇' : '🔊';
    }

    // Compact Ultimate Skill Gauge & Trigger Button
    if (this.hudEls.ultBtn && this.hudEls.ultFill && this.hudEls.ultLabel) {
      this.hudEls.ultFill.style.background = `linear-gradient(90deg, ${hud.ultimatePrimaryColor}, ${hud.ultimateSecondaryColor})`;
      if (hud.ultimateActive) {
        const uPct = Math.max(0, Math.min(100, hud.ultimateRemainingFrac * 100));
        this.hudEls.ultFill.style.width = `${uPct}%`;
        this.hudEls.ultBtn.classList.add('ult-active');
        this.hudEls.ultBtn.classList.remove('ult-ready');
        this.hudEls.ultLabel.textContent = `🔥 ${hud.ultimateSkillName}`;
      } else if (hud.ultimateGauge >= 100) {
        this.hudEls.ultFill.style.width = '100%';
        this.hudEls.ultBtn.classList.add('ult-ready');
        this.hudEls.ultBtn.classList.remove('ult-active');
        this.hudEls.ultLabel.textContent = `⚡ ${hud.ultimateSkillName}`;
      } else {
        const uPct = Math.max(0, Math.min(100, hud.ultimateGauge));
        this.hudEls.ultFill.style.width = `${uPct}%`;
        this.hudEls.ultBtn.classList.remove('ult-ready', 'ult-active');
        this.hudEls.ultLabel.textContent = `🔥 必殺 ${Math.floor(uPct)}%`;
      }
    }

    if (this.hudEls.lapPill) {
      if (hud.isLapMode) {
        this.hudEls.lapPill.style.display = 'inline-flex';
        const lMin = Math.floor(hud.currentLapTimeSec / 60);
        const lSec = (hud.currentLapTimeSec % 60).toFixed(1).padStart(4, '0');
        let lastStr = '';
        if (hud.lastLapTimeSec !== null) {
          const pMin = Math.floor(hud.lastLapTimeSec / 60);
          const pSec = (hud.lastLapTimeSec % 60).toFixed(1).padStart(4, '0');
          lastStr = `｜上圈 ${pMin}:${pSec}`;
        }
        this.hudEls.lapPill.textContent = `🔄 第 ${hud.currentLap}/${hud.totalLaps} 圈・單圈 ${lMin}:${lSec}${lastStr}`;
      } else {
        this.hudEls.lapPill.style.display = 'none';
      }
    }

    if (this.hudEls.cutOffPill) {
      if (hud.cutOffRemainingSec !== null) {
        this.hudEls.cutOffPill.style.display = 'inline-flex';
        const mins = Math.floor(hud.cutOffRemainingSec / 60);
        const secs = Math.floor(hud.cutOffRemainingSec % 60);
        this.hudEls.cutOffPill.textContent = `⏱️ 關門倒數 ${mins}:${String(secs).padStart(2, '0')}`;
        this.hudEls.cutOffPill.classList.toggle('cutoff-urgent', hud.cutOffRemainingSec <= 60);
      } else {
        this.hudEls.cutOffPill.style.display = 'none';
      }
    }
    if (this.hudEls.altTempPill) {
      if (hud.showElevation) {
        const isCold = hud.ambientTempC <= 10.0;
        const tempIcon = hud.ambientTempC <= 6.0 ? '❄️' : isCold ? '🌬️' : '🌡️';
        this.hudEls.altTempPill.style.display = 'inline-flex';
        this.hudEls.altTempPill.classList.toggle('alpine-cold', isCold);
        this.hudEls.altTempPill.textContent = `⛰️ 海拔 ${hud.elevationM}m ｜ ${tempIcon} ${hud.ambientTempC.toFixed(1)}°C`;
      } else {
        this.hudEls.altTempPill.style.display = 'none';
      }
    }
    if (this.hudEls.coldLimitPill) {
      if (hud.coldWarningActive) {
        this.hudEls.coldLimitPill.style.display = 'inline-flex';
        this.hudEls.coldLimitPill.textContent = `🥶 低溫極限 ${hud.ambientTempC.toFixed(1)}°C・保持踩踏保暖`;
      } else {
        this.hudEls.coldLimitPill.style.display = 'none';
      }
    }
    if (this.hudEls.hypoxiaPill) {
      if (hud.hypoxiaFactor < 0.995) {
        this.hudEls.hypoxiaPill.style.display = 'inline-flex';
        this.hudEls.hypoxiaPill.textContent = `🫁 缺氧 FTP ${Math.round(hud.hypoxiaFactor * 100)}%`;
      } else {
        this.hudEls.hypoxiaPill.style.display = 'none';
      }
    }
    if (this.hudEls.headlightPill) {
      this.hudEls.headlightPill.style.display = hud.headlightOn ? 'inline-flex' : 'none';
    }

    if (this.hudEls.sprintBox) {
      const sc = hud.sprintChallenge;
      if (sc && sc.visible) {
        this.hudEls.sprintBox.style.display = 'flex';
        const isDone = sc.phase === 'finished' && sc.result;
        this.hudEls.sprintBox.classList.toggle('sprint-finished', Boolean(isDone));
        if (isDone && sc.result) {
          const r = sc.result;
          if (this.hudEls.sprintTitle) {
            this.hudEls.sprintTitle.textContent = `${r.badgeTitle}・第 ${r.rank} 名`;
          }
          if (this.hudEls.sprintTimer) {
            this.hudEls.sprintTimer.textContent = `${r.timeSec.toFixed(2)}s`;
          }
          if (this.hudEls.sprintPeak) {
            this.hudEls.sprintPeak.textContent = `⚡ ${r.peakSpeedKmh.toFixed(1)} km/h｜+🪙${r.bonusCoins}`;
          }
          if (this.hudEls.sprintDelta) {
            this.hudEls.sprintDelta.textContent = r.isNewRecord ? '✨ 新紀錄 PB!' : r.beatTarget ? '🎯 達標!' : `目標 ${r.targetTimeSec.toFixed(1)}s`;
            this.hudEls.sprintDelta.className = `hud-sprint-delta ${r.isNewRecord || r.beatTarget ? 'ahead' : 'behind'}`;
          }
          if (this.hudEls.sprintFill) {
            this.hudEls.sprintFill.style.width = '100%';
          }
        } else {
          if (this.hudEls.sprintTitle) {
            const pbHint = sc.bestTimeSec !== null ? `PB ${sc.bestTimeSec.toFixed(2)}s` : `目標 ${sc.targetTimeSec.toFixed(1)}s`;
            this.hudEls.sprintTitle.textContent = `⚡ 水社段衝刺王・${pbHint}`;
          }
          if (this.hudEls.sprintTimer) {
            this.hudEls.sprintTimer.textContent = `${sc.elapsedSec.toFixed(2)}s`;
          }
          if (this.hudEls.sprintPeak) {
            this.hudEls.sprintPeak.textContent = `⚡ 極速 ${sc.peakSpeedKmh.toFixed(1)} km/h`;
          }
          if (this.hudEls.sprintDelta) {
            if (sc.paceDeltaSec !== null) {
              const ahead = sc.paceDeltaSec <= 0;
              this.hudEls.sprintDelta.textContent = `${ahead ? '領先' : '落後'} ${ahead ? '' : '+'}${sc.paceDeltaSec.toFixed(2)}s`;
              this.hudEls.sprintDelta.className = `hud-sprint-delta ${ahead ? 'ahead' : 'behind'}`;
            } else {
              this.hudEls.sprintDelta.textContent = '全力衝刺！';
              this.hudEls.sprintDelta.className = 'hud-sprint-delta ahead';
            }
          }
          if (this.hudEls.sprintFill) {
            this.hudEls.sprintFill.style.width = `${Math.max(0, Math.min(100, sc.progressFrac * 100)).toFixed(1)}%`;
          }
        }
      } else {
        this.hudEls.sprintBox.style.display = 'none';
      }
    }

    if (this.hudEls.banner) {
      if (hud.bannerText) {
        this.hudEls.banner.style.display = 'block';
        this.hudEls.banner.textContent = hud.bannerText;
      } else {
        this.hudEls.banner.style.display = 'none';
      }
    }
  }

  private appendPauseModal(): void {
    const div = document.createElement('div');
    div.className = 'modal-backdrop mk-pause-backdrop interactive';
    div.innerHTML = `
      <div class="mk-card mk-pause-card">
        <div class="mk-card-head mk-head-red">
          <span class="mk-card-head-title">⏸ 賽事暫停</span>
        </div>
        <div class="mk-pause-body">
          <button id="btn-resume" class="mk-go-btn interactive" style="width:100%;justify-content:center;">
            <span class="mk-go-ico">▶</span>
            <span class="mk-go-label">繼續騎乘</span>
          </button>
          <button id="btn-restart" class="mk-tab-btn active interactive" style="width:100%;min-height:48px;font-size:16px;">🔄 重新挑戰</button>
          <button id="btn-quit" class="mk-back-btn interactive" style="width:100%;min-height:48px;font-size:16px;">🏠 返回主選單</button>
        </div>
      </div>
    `;
    this.root.appendChild(div);
    div.querySelector('#btn-resume')?.addEventListener('click', () => this.cb.onResume());
    div.querySelector('#btn-restart')?.addEventListener('click', () => this.cb.onStartRace());
    div.querySelector('#btn-quit')?.addEventListener('click', () => this.cb.onQuitToTitle());
  }

  private renderRaceResultCardHtml(result: RaceResult, save: SaveData): string {
    const char = getCharacterById(result.characterId ?? save.selectedCharId);
    const stampText = result.dnf
      ? '🔥 永不放棄'
      : result.rank === 1
        ? '👑 單車王者'
        : result.rank <= 3
          ? '🏅 頒獎台菁英'
          : '✨ 熱血完賽';
    const speedStamp = result.topSpeedKmh >= 55 ? '⚡ 破風極速' : '🚴 穩健配速';
    const bikeLabel = result.bikeName ?? getBikeById(save.selectedBikeId).name;
    const wheelLabel = result.wheelName ?? getWheelById(save.selectedWheelId).name;
    const sprintStripHtml = result.sprintSummary
      ? `
        <div class="rrc-sprint-strip">
          <span>${result.sprintSummary.badgeTitle}｜${result.sprintSummary.timeSec.toFixed(2)}s（第 ${result.sprintSummary.rank} 名）</span>
          <span>⚡ 極速 ${result.sprintSummary.peakSpeedKmh.toFixed(1)} km/h｜+🪙${result.sprintSummary.bonusCoins}</span>
        </div>
      `
      : '';
    const discoveredTotal = save.discoveredLandmarks?.length ?? 0;
    const photoStripHtml =
      typeof result.photoSpotsTotal === 'number' && result.photoSpotsTotal > 0
        ? `
          <div class="rrc-sprint-strip" style="background:linear-gradient(90deg,rgba(14,165,233,0.16),rgba(250,204,21,0.16));border-color:rgba(14,165,233,0.45);">
            <span>📸 沿途景點打卡：${result.photoSpotsChecked ?? 0} / ${result.photoSpotsTotal} 處</span>
            <span>🗺️ 台灣景點圖鑑累計 ${discoveredTotal} 處</span>
          </div>
        `
        : '';

    return `
      <div class="race-result-card">
        <div class="rrc-header">
          <span class="rrc-brand-tag">🇹🇼 台灣單車衝刺・完賽成績卡</span>
          <span class="rrc-route-pill">${result.routeName}</span>
        </div>
        <div class="rrc-main">
          <div class="rrc-avatar-col">
            <img src="${char.portraitPath}" alt="${char.name}" class="rrc-portrait" style="--char-accent:${char.accentColor};" />
            <div class="rrc-char-name">${char.name}</div>
          </div>
          <div class="rrc-stats-col">
            <div class="rrc-stat-grid">
              <div class="rrc-stat-box">
                <span class="rrc-stat-k">完賽名次</span>
                <span class="rrc-stat-v" style="color:#f59e0b;">第 ${result.rank} / ${result.totalRacers} 名</span>
              </div>
              <div class="rrc-stat-box">
                <span class="rrc-stat-k">完賽時間</span>
                <span class="rrc-stat-v">${this.formatTime(result.timeSec)}</span>
              </div>
              <div class="rrc-stat-box">
                <span class="rrc-stat-k">最高極速</span>
                <span class="rrc-stat-v">${result.topSpeedKmh.toFixed(1)} km/h</span>
              </div>
              <div class="rrc-stat-box">
                <span class="rrc-stat-k">獲得獎勵</span>
                <span class="rrc-stat-v" style="color:#16a34a;">+🪙 ${result.coinsEarned}</span>
              </div>
            </div>
            <div class="rrc-gear-line">🚲 ${bikeLabel}｜⚙️ ${wheelLabel}</div>
          </div>
        </div>
        ${sprintStripHtml}
        ${photoStripHtml}
        <div class="rrc-stamps-row">
          <span class="rrc-stamp rrc-stamp-gold">${stampText}</span>
          <span class="rrc-stamp rrc-stamp-sky">${speedStamp}</span>
          <span class="rrc-stamp rrc-stamp-pink" style="display:inline-flex;align-items:center;gap:5px;">${renderCustomMedalSvg(result.routeId, true, 24)} ${result.medalName}</span>
        </div>
      </div>
    `;
  }

  public updateParadeProgress(pct: number): void {
    const fill = this.root.querySelector<HTMLElement>('#parade-progress-fill');
    if (fill) {
      fill.style.width = `${Math.max(0, Math.min(100, pct * 100)).toFixed(1)}%`;
    }
  }

  private renderVictoryParade(result: RaceResult): void {
    const rankHeadline =
      result.rank === 1
        ? '🏆 冠軍凱旋慶祝遊行！'
        : result.rank <= 3
          ? `🏅 第 ${result.rank} 名榮耀遊行！`
          : '🎉 完賽慶祝遊行！';
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
    const hintText = isCoarse
      ? '點擊「揮手致意」引發歡呼撒花・隨時可前往頒獎典禮'
      : '← → 微調路線・W 揮手致意・Space / Enter 跳至頒獎典禮';

    this.root.innerHTML = `
      <div class="victory-overlay">
        <div class="victory-header">
          <h2>${rankHeadline} ${result.routeName}</h2>
          <div class="parade-sub">古樸城鎮廣場・熱情鄉親夾道歡迎與撒花中！</div>
          <div class="parade-progress-track">
            <div id="parade-progress-fill" class="parade-progress-fill"></div>
          </div>
        </div>

        <div class="parade-footer interactive">
          <div class="parade-btn-row">
            <button id="btn-wave-parade" class="btn btn-green">👋 揮手致意！</button>
            <button id="btn-to-podium" class="btn btn-primary">🏆 前往頒獎典禮</button>
          </div>
          <div class="parade-hint-pill">${hintText}</div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-wave-parade')?.addEventListener('click', () => this.cb.onWaveParade());
    this.root.querySelector('#btn-to-podium')?.addEventListener('click', () => this.cb.onGoToPodium());
  }

  private renderPodiumCeremony(result: RaceResult, save: SaveData): void {
    const rankTitle = result.dnf
      ? '⏱️ 關門殘念・下次再戰！'
      : result.rank === 1
        ? '🏆 冠軍頒獎典禮！'
        : result.rank === 2
          ? '🥈 亞軍登台榮耀！'
          : result.rank === 3
            ? '🥉 季軍頒獎慶典！'
            : '🎉 完賽榮譽頒獎！';

    const customMedalIcon = renderCustomMedalSvg(result.routeId, !result.dnf, 28);
    const medalBadge = result.isNewMedal
      ? `${customMedalIcon}<span>✨ 新解鎖：${result.medalName}</span>`
      : `${customMedalIcon}<span>${result.medalName}</span>`;

    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches;
    const popHint = isCoarse
      ? '點擊畫面或按鈕噴射香檳與彩帶！'
      : '點擊畫面或按 空白鍵 / Enter 噴射香檳與彩帶！';

    const resultCardOverlayHtml = this.showResultCardOverlay
      ? `
        <div id="rrc-modal-bg" class="modal-backdrop interactive" style="z-index:25;">
          <div class="rrc-modal-wrap">
            ${this.renderRaceResultCardHtml(result, save)}
            <div style="display:flex;justify-content:center;gap:10px;margin-top:10px;">
              <button id="btn-close-rrc" class="btn btn-primary interactive">✨ 返回頒獎典禮</button>
            </div>
          </div>
        </div>
      `
      : '';

    this.root.innerHTML = `
      <div class="podium-overlay">
        <div class="podium-topbar">
          <div class="podium-header-pill">
            <span class="podium-route-tag">${result.routeName}</span>
            <h2 class="podium-title">${rankTitle}</h2>
          </div>
          <div style="display:flex;gap:8px;align-items:center;">
            <button id="p-result-card" class="btn btn-small btn-blue interactive">📸 完賽成績卡</button>
            <button id="p-mute" class="btn btn-small interactive" aria-label="切換音效">${save.muted ? '🔇 靜音' : '🔊 音效'}</button>
          </div>
        </div>

        <div id="podium-stage-hit" class="podium-stage-hit interactive" aria-label="點擊噴香檳慶祝"></div>

        <div class="podium-bottom-dock interactive">
          <div class="podium-summary-row">
            <div class="p-chip p-chip-rank">第 ${result.rank} / ${result.totalRacers} 名</div>
            <div class="p-chip">⏱️ ${this.formatTime(result.timeSec)}</div>
            <div class="p-chip">⚡ 極速 ${result.topSpeedKmh.toFixed(1)} km/h</div>
            <div class="p-chip p-chip-coin">+🪙 ${result.coinsEarned}（總計 ${save.coins}）</div>
            <div class="p-chip p-chip-medal" style="display:inline-flex;align-items:center;gap:6px;">${medalBadge}</div>
          </div>

          <div class="podium-pop-hint">${popHint}</div>

          <div class="podium-actions">
            <button id="p-champagne" class="btn btn-champagne">🍾 噴香檳慶祝！</button>
            <button id="p-retry" class="btn btn-green">🚴 再騎一次</button>
            <button id="p-garage" class="btn btn-blue">🔧 車庫升級</button>
            <button id="p-menu" class="btn">🏠 領取獎勵返回</button>
          </div>
        </div>
      </div>
      ${resultCardOverlayHtml}
    `;

    this.root.querySelector('#p-result-card')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.showResultCardOverlay = !this.showResultCardOverlay;
      this.renderPodiumCeremony(result, save);
    });
    this.root.querySelector('#btn-close-rrc')?.addEventListener('click', () => {
      this.showResultCardOverlay = false;
      this.renderPodiumCeremony(result, save);
    });
    this.root.querySelector('#p-mute')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onToggleMute();
    });
    this.root.querySelector('#podium-stage-hit')?.addEventListener('pointerdown', (e) => {
      const pe = e as PointerEvent;
      this.cb.onPopChampagne(pe.clientX, pe.clientY);
    });
    this.root.querySelector('#p-champagne')?.addEventListener('click', () => this.cb.onPopChampagne());
    this.root.querySelector('#p-retry')?.addEventListener('click', () => {
      this.showResultCardOverlay = false;
      this.cb.onStartRace();
    });
    this.root.querySelector('#p-garage')?.addEventListener('click', () => {
      this.showResultCardOverlay = false;
      this.cb.onQuitToTitle();
      this.cb.onOpenModal('garage');
    });
    this.root.querySelector('#p-menu')?.addEventListener('click', () => {
      this.showResultCardOverlay = false;
      this.cb.onQuitToTitle();
    });
  }

  private formatTime(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const tenths = Math.floor((sec % 1) * 10);
    return `${m}:${String(s).padStart(2, '0')}.${tenths}`;
  }
}
