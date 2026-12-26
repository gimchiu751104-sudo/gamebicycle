import {
  BASE_BIKE_WEIGHT_KG,
  BIKE_CATALOG,
  CHARACTERS,
  FRAME_UPGRADES,
  PAINT_COLORS,
  PAINT_FINISHES,
  ROUTES,
  WHEEL_CATALOG,
  WHEEL_UPGRADES,
  getBikeById,
  getCharacterById,
  getPaintColorById,
  getPaintFinishById,
  getRouteById,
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
  CharacterId,
  GameMode,
  GameScreen,
  ModalKind,
  PaintColorId,
  PaintFinishId,
  RaceResult,
  RiderMood,
  RouteCategory,
  RouteDef,
  SaveData,
  WheelBrandId,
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
  onSelectPaintColor: (colorId: PaintColorId) => void;
  onSelectPaintFinish: (finishId: PaintFinishId) => void;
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
}

const CHAR_SIGNATURE_SHOWCASE: Record<
  CharacterId,
  { poseClass: string; poseBadge: string; propIcon: string; quote: string }
> = {
  zhan: {
    poseClass: 'pose-arms-crossed',
    poseBadge: '😎 雙手抱胸・自信微笑',
    propIcon: '🔥',
    quote: '「中台灣的風，我最懂！這趟就交給大叔帶隊！」',
  },
  qiu: {
    poseClass: 'pose-hair-flip',
    poseBadge: '💨 撥髮擺帥・破風登場',
    propIcon: '💨',
    quote: '「逆風？那只是讓我更帥的配角罷了！跟上我的尾流吧！」',
  },
  jiji: {
    poseClass: 'pose-fist-pump',
    poseBadge: '✊ 握拳爆氣・千瓦蓄力',
    propIcon: '⚡',
    quote: '「雙腿已經充飽兩千瓦！誰擋在前面就連人帶車刷過去！」',
  },
  kun: {
    poseClass: 'pose-gaze-summit',
    poseBadge: '⛰️ 仰望山峰・羽翼輕揚',
    propIcon: '🪽',
    quote: '「越陡的坡，風景越美！走吧，我們直接飛上武嶺山頂！」',
  },
  qi: {
    poseClass: 'pose-bottle-salute',
    poseBadge: '🍼 舉壺致意・永動補給',
    propIcon: '✨',
    quote: '「水壺補滿、能量膠就位！騎再遠我都能笑著衝線！」',
  },
  lin: {
    poseClass: 'pose-hair-flip',
    poseBadge: '🌊 馬尾飛揚・藍白競速',
    propIcon: '💨',
    quote: '「戴上風鏡、切開氣流！這條路線的最速紀錄我要收下了！」',
  },
  su: {
    poseClass: 'pose-fist-pump',
    poseBadge: '🍊 雙馬尾躍動・高迴轉節奏',
    propIcon: '✨',
    quote: '「不管坡度多陡，跟著我的輕快節奏一起踩上去吧！」',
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
  private activeBikeBrandFilter: 'all' | BikeBrandId = 'all';
  private activeWheelBrandFilter: 'all' | WheelBrandId = 'all';
  private previewGarageLevel: number | null = null;
  private previewBikeId: string | null = null;
  private previewWheelId: string | null = null;
  private previewLighting: 'noon' | 'sunset' | 'night' = 'noon';
  private showResultCardOverlay = false;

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

  private renderTitle(save: SaveData): void {
    this.root.innerHTML = `
      <div class="title-screen title-keyart-screen">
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

        <div class="title-topbar">
          <div class="title-util-pill">🪙 ${save.coins}</div>
          <button id="btn-flow-start" class="title-util-btn interactive" title="選擇遊戲模式">🏁 模式</button>
          <button id="btn-training" class="title-util-btn interactive" title="爬坡重複衝刺訓練">⛰️ 訓練</button>
          <button id="btn-mute" class="title-util-btn interactive" aria-label="切換音效">${save.muted ? '🔇' : '🔊'}</button>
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
            <button id="btn-start" data-testid="start-button" class="title-cta-btn interactive">
              <span class="cta-shimmer" aria-hidden="true"></span>
              <span class="cta-sparkle s1" aria-hidden="true">✦</span>
              <span class="cta-sparkle s2" aria-hidden="true">✦</span>
              <span class="cta-sparkle s3" aria-hidden="true">✧</span>
              <span class="cta-label">開始騎乘</span>
            </button>
            <div class="title-press-start">PRESS START / 點擊開始</div>
          </div>

          <div class="title-pill-row" role="navigation" aria-label="主選單">
            <button id="btn-nav-chars" class="title-glass-pill pill-cyan interactive">角色選擇</button>
            <button id="btn-nav-garage" class="title-glass-pill pill-gold interactive">車庫改裝</button>
            <button id="btn-nav-annual" class="title-glass-pill pill-gold interactive">年度賽事</button>
            <button id="btn-nav-rank" class="title-glass-pill pill-gold interactive">排行榜</button>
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
      <div class="split-backdrop interactive">
        <div class="split-shell mode-shell">
          <div class="split-topbar">
            <div class="split-heading">
              <span class="split-heading-tag">步驟 2 / 4・MODE SELECT</span>
              <h2 class="split-heading-title">選擇遊戲模式</h2>
            </div>
            <button id="btn-back-title" class="btn btn-small interactive">← 返回標題</button>
          </div>

          <div class="mode-card-grid">
            <button type="button" id="btn-mode-career" class="mode-select-card mode-career interactive ${gameMode === 'career' ? 'selected' : ''}">
              <div class="mode-card-badge">RECOMMENDED・進階養成</div>
              <div class="mode-card-icon">🏆</div>
              <div class="mode-card-title">生涯模式</div>
              <div class="mode-card-en">CAREER MODE</div>
              <p class="mode-card-desc">累積金幣、進行爬坡重複衝刺訓練強化車手能力、升級台灣碳纖車架與輪組，挑戰年度三大賽事！</p>
              <div class="mode-card-meta">
                <span>🪙 ${save.coins} 金幣</span>
                <span>🏅 ${medalCount}/${ROUTES.length} 獎牌</span>
                <span>⛰️ 訓練 ${sessions} 次</span>
              </div>
              <div class="mode-card-cta">選擇生涯模式 → 下一步選車手</div>
            </button>

            <button type="button" id="btn-mode-race" class="mode-select-card mode-race interactive ${gameMode === 'race' ? 'selected' : ''}">
              <div class="mode-card-badge">ARCADE・即刻開飆</div>
              <div class="mode-card-icon">🏁</div>
              <div class="mode-card-title">競賽模式</div>
              <div class="mode-card-en">ARCADE RACE MODE</div>
              <p class="mode-card-desc">自由挑選 7 位傳奇車手與任一台灣經典賽道（含日月潭繞圈模式與西進武嶺），馬上熱血開騎！</p>
              <div class="mode-card-meta">
                <span>⚡ 7 位車手專屬大招</span>
                <span>🗺️ 10 條經典賽道</span>
              </div>
              <div class="mode-card-cta">選擇競賽模式 → 下一步選車手</div>
            </button>
          </div>

          <div class="mode-footer-bar">
            <button id="btn-mode-training" class="btn btn-small btn-green interactive">⛰️ 爬坡重複衝刺訓練小遊戲</button>
            <button id="btn-mode-garage" class="btn btn-small interactive">🔧 先去車庫工坊升級</button>
            <button id="btn-mode-medals" class="btn btn-small interactive">🏆 查看獎牌牆</button>
          </div>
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
      <div class="arcade-stat-row">
        <span class="arcade-stat-label">${label}</span>
        <div class="arcade-stat-track"><div class="arcade-stat-fill" style="width:${Math.min(100, val)}%;background:${color};"></div></div>
        <span class="arcade-stat-val">${Math.round(val)}</span>
      </div>
    `;
  }

  // Step 3 / 4: Split-Screen Arcade Card Layout for 7-Character Select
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
        <button type="button" class="split-card char-roster-card interactive ${sel}" data-char="${c.id}" style="--card-accent:${c.accentColor};">
          ${sel ? '<span class="corner-brackets" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' : ''}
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
      <div class="split-backdrop interactive">
        <div class="split-shell">
          <div class="split-topbar">
            <div class="split-heading">
              <span class="split-heading-tag">步驟 3 / 4・RIDER SELECT（${modeLabel}）</span>
              <h2 class="split-heading-title">選擇你的台灣單車騎士（7 位車手）</h2>
            </div>
            <button id="btn-back-mode" class="btn btn-small interactive">← 返回模式選擇</button>
          </div>

          <div class="split-main">
            <div class="split-left">
              <div class="split-card-grid char-7-grid">${cards}</div>
            </div>

            <div class="split-right" style="--feat-accent:${selected.ultimate.primaryColor};--feat-sec:${selected.ultimate.secondaryColor};">
              <div class="split-featured-stage">
                <div class="split-featured-glow"></div>
                <div class="char-pose-stage ${showcase.poseClass}">
                  <img class="split-featured-img" src="${selected.portraitPath}" alt="${selected.name}" />
                  <span class="char-pose-prop" aria-hidden="true">${showcase.propIcon}</span>
                </div>
                <div class="char-pose-badge">${showcase.poseBadge}・${selected.visualProfile.signatureTag}</div>
                <div class="char-confident-bubble">${showcase.quote}</div>
                <div class="split-ult-chip" style="background:linear-gradient(90deg, #0f172a 0%, ${selected.ultimate.primaryColor} 100%);border-color:${selected.ultimate.secondaryColor};">
                  ⚡ 大招：${selected.ultimate.name}
                </div>
                <div class="split-ult-effect">${selected.ultimate.effectSummary}</div>
              </div>

              <div class="split-name-banner">
                <span class="split-banner-name">${selected.name}</span>
                <span class="split-banner-title">${selected.title}</span>
              </div>

              <p class="split-desc">${selected.description}</p>
              ${trainingBadgeHtml}

              <!-- Exact Balanced Physics Specs -->
              <div class="char-spec-grid" aria-label="角色精確數值">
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

              <div class="split-stats-box">
                ${this.statBarHtml('極速', selected.stats.speed, 'linear-gradient(90deg, #38bdf8, #2563eb)')}
                ${this.statBarHtml('爆發', selected.stats.burst, 'linear-gradient(90deg, #fb923c, #ea580c)')}
                ${this.statBarHtml('爬坡', selected.stats.climb, 'linear-gradient(90deg, #f472b6, #db2777)')}
                ${this.statBarHtml('體力', selected.stats.stamina, 'linear-gradient(90deg, #4ade80, #16a34a)')}
                ${this.statBarHtml('抗風', selected.stats.aero, 'linear-gradient(90deg, #22d3ee, #0284c7)')}
              </div>

              <div class="split-right-actions" style="display:flex;gap:8px;width:100%;">
                ${gameMode === 'career' ? '<button id="btn-char-train" class="btn btn-green interactive" style="flex:0.85;font-size:15px;padding:10px 12px;white-space:nowrap;">⛰️ 爬坡訓練</button>' : ''}
                <button id="btn-next-routes" class="btn btn-primary interactive" style="flex:1.25;font-size:17px;padding:10px 16px;white-space:nowrap;">🗺️ 下一步：選賽道 →</button>
              </div>
            </div>
          </div>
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
      <div class="taiwan-map-box">
        <div class="taiwan-map-title">🇹🇼 台灣賽道互動地圖</div>
        <div class="taiwan-map-svg-wrap">
          <svg class="taiwan-map-svg" viewBox="0 0 100 132" aria-hidden="true">
            <defs>
              <linearGradient id="twIslandGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#4ade80" />
                <stop offset="55%" stop-color="#22c55e" />
                <stop offset="100%" stop-color="#15803d" />
              </linearGradient>
            </defs>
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
              stroke="#0f172a"
              stroke-width="2.6"
              stroke-linejoin="round"
            />
            <!-- Central Mountain Range Spine -->
            <path
              d="M 64 24 L 60 44 L 56 66 L 52 92"
              fill="none"
              stroke="rgba(255,255,255,0.45)"
              stroke-width="2.2"
              stroke-dasharray="4 3"
              stroke-linecap="round"
            />
            <text x="64" y="21" font-size="6.5" font-weight="900" fill="#0f172a" opacity="0.72">北</text>
            <text x="45" y="54" font-size="6.5" font-weight="900" fill="#0f172a" opacity="0.72">中</text>
            <text x="39" y="88" font-size="6.5" font-weight="900" fill="#0f172a" opacity="0.72">南</text>
          </svg>
          ${pins}
        </div>
        <div class="taiwan-map-legend">
          <span>🔴 日常練車</span>
          <span>🟣 高山魔王</span>
          <span>🟡 年度賽事</span>
        </div>
      </div>
    `;
  }

  // Step 4 / 4: Route / Race Select (with selectable Lap Count for Sun Moon Lake!)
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
        const stars = '★'.repeat(r.difficulty) + '☆'.repeat(5 - r.difficulty);
        const tags: string[] = [];
        tags.push(
          `<span class="tag">實距 ${r.realDistanceKm} km（遊戲 ${r.distanceKm.toFixed(1)} km｜${r.compressionRatio}）</span>`,
        );
        tags.push(`<span class="tag">⛰️ ${r.elevationStartM}m → ${r.elevationPeakM}m</span>`);
        tags.push(`<span class="tag">⏱️ 約 ${r.targetDurationMin.toFixed(1)} 分</span>`);
        if (r.trackCategory === 'annual_race') {
          tags.push(`<span class="tag tag-annual">🏆 年度賽事・${r.region}</span>`);
        } else {
          tags.push(`<span class="tag">${r.region}</span>`);
        }
        if (medal) {
          tags.push(`<span class="tag tag-medal">🏅 最佳第${medal.bestRank}名・${this.formatTime(medal.bestTimeSec)}</span>`);
        }

        const shieldStyle =
          r.highwayType === 'provincial'
            ? 'background:#1d4ed8;color:#ffffff;border:2px solid #93c5fd;'
            : 'background:#ffffff;color:#0f172a;border:2px solid #0f172a;';

        const segLabels = r.segments.map((s) => s.label).join(' → ');

        return `
          <div class="route-card interactive ${sel}" data-route="${r.id}">
            <div class="route-top">
              <span class="route-name" style="display:inline-flex;align-items:center;gap:6px;">
                <span style="font-size:12px;font-weight:900;padding:1px 6px;border-radius:6px;${shieldStyle}">${r.highwayCode}</span>
                ${r.name}
              </span>
              <span style="color:#f59e0b;font-weight:900;">${stars}</span>
            </div>
            <div style="font-size:13px;font-weight:700;color:#475569;line-height:1.35;">${r.description}</div>
            <div class="route-landmarks-line">📍 ${segLabels}</div>
            <div class="tag-row">${tags.join('')}</div>
            <div style="font-size:13px;font-weight:900;color:#ca8a04;margin-top:2px;">完賽獎勵：🪙 ${r.rewardCoins}+ 金幣・${r.medalName}</div>
          </div>
        `;
      })
      .join('');

    const curRoute = getRouteById(save.selectedRouteId);
    const curChar = getCharacterById(save.selectedCharId);
    const modeLabel = gameMode === 'career' ? '生涯模式' : '競賽模式';

    const lapSelectorHtml = curRoute.isLapMode
      ? `
        <div class="lap-selector-bar">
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
      <div class="modal-backdrop interactive">
        <div class="modal-card" style="max-width:960px;">
          <div class="modal-header">
            <h2 class="modal-title">🗺️ 步驟 4 / 4・選擇挑戰賽道（${modeLabel}・${curChar.name}）</h2>
            <button id="btn-back-chars" class="btn btn-small interactive">← 返回車手選擇</button>
          </div>
          <div class="modal-body">
            <div class="tab-bar">
              ${tabs
                .map(
                  (t) =>
                    `<button class="tab-btn interactive ${t.id === this.activeRouteTab ? 'active' : ''}" data-tab="${t.id}">${t.label}</button>`,
                )
                .join('')}
            </div>
            <div class="route-map-layout">
              ${this.renderTaiwanSvgMap(save)}
              <div class="route-grid">${routeCards}</div>
            </div>
            ${this.renderRoutePreviewTelemetry(curRoute, selectedLaps)}
          </div>
          <div class="modal-footer">
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
              <span style="font-weight:800;font-size:14px;">目前選擇：${curRoute.name.startsWith(curRoute.highwayCode) ? curRoute.name : `${curRoute.highwayCode} ${curRoute.name}`}（實距 ${curRoute.realDistanceKm} km｜遊戲 ${curRoute.distanceKm.toFixed(1)} km｜壓縮 ${curRoute.compressionRatio}${curRoute.isLapMode ? `・${selectedLaps} 圈` : ''}）</span>
              ${lapSelectorHtml}
            </div>
            <button id="btn-go-ride" class="btn btn-green interactive">🚴 開始挑戰！</button>
          </div>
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

    // 1. Route Map Outline SVG (當站路線地圖輪廓)
    const pts = built.minimapPoints;
    const mapSvgW = 148;
    const mapSvgH = 112;
    const padX = 14;
    const padY = 12;
    const plotW = mapSvgW - padX * 2;
    const plotH = mapSvgH - padY * 2;

    const mapSegs: string[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const col = p0.grade > 6 ? '#ef4444' : p0.grade > 3 ? '#f59e0b' : '#22c55e';
      mapSegs.push(
        `<line x1="${(padX + p0.x * plotW).toFixed(1)}" y1="${(padY + p0.y * plotH).toFixed(1)}" x2="${(padX + p1.x * plotW).toFixed(1)}" y2="${(padY + p1.y * plotH).toFixed(1)}" stroke="${col}" stroke-width="4" stroke-linecap="round" />`,
      );
    }
    const startPt = pts[0] ?? { x: 0.5, y: 0.9, grade: 0 };
    const endPt = pts[pts.length - 1] ?? { x: 0.5, y: 0.1, grade: 0 };
    const sx = (padX + startPt.x * plotW).toFixed(1);
    const sy = (padY + startPt.y * plotH).toFixed(1);
    const ex = (padX + endPt.x * plotW).toFixed(1);
    const ey = (padY + endPt.y * plotH).toFixed(1);
    const lakeFill = route.isLapMode
      ? `<polygon points="${pts.map((p) => `${(padX + p.x * plotW).toFixed(1)},${(padY + p.y * plotH).toFixed(1)}`).join(' ')}" fill="rgba(14,165,233,0.22)" />`
      : '';

    // 2. Elevation Contour & Steepness Profile SVG (等高線／海拔坡度剖面圖)
    const elevW = 420;
    const elevH = 112;
    const ePadL = 38;
    const ePadR = 14;
    const ePadT = 14;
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

    // Color-coded vertical slope polygons under the elevation curve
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
            ? 'rgba(239, 68, 68, 0.62)'
            : g > 3.2
              ? 'rgba(245, 158, 11, 0.58)'
              : g < -2.0
                ? 'rgba(56, 189, 248, 0.5)'
                : 'rgba(34, 197, 94, 0.52)';
        const baseY = ePadT + ePlotH;
        slopePolys.push(
          `<polygon points="${cx.toFixed(1)},${baseY} ${cx.toFixed(1)},${cy.toFixed(1)} ${nx.toFixed(1)},${ny.toFixed(1)} ${nx.toFixed(1)},${baseY}" fill="${fillCol}" />`,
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
        return `<span class="route-seg-chip"><b>${s.order}. ${s.label}</b> ${s.distance_km}km・坡${slopeTxt}・${windTxt}</span>`;
      })
      .join('');

    return `
      <div class="route-telemetry-strip">
        <div class="route-outline-card">
          <div class="route-tele-head">🗺️ 當站路線輪廓${route.isLapMode ? '（閉合環湖）' : ''}</div>
          <svg class="route-outline-svg" viewBox="0 0 ${mapSvgW} ${mapSvgH}" aria-label="當站路線地圖輪廓">
            ${lakeFill}
            ${mapSegs.join('')}
            <circle cx="${sx}" cy="${sy}" r="6" fill="#22c55e" stroke="#ffffff" stroke-width="2" />
            <text x="${sx}" y="${(Number(sy) + 3).toFixed(1)}" font-size="7.5" font-weight="900" fill="#ffffff" text-anchor="middle">起</text>
            ${
              route.isLapMode
                ? ''
                : `<circle cx="${ex}" cy="${ey}" r="6" fill="#ef4444" stroke="#ffffff" stroke-width="2" />
                   <text x="${ex}" y="${(Number(ey) + 3).toFixed(1)}" font-size="7.5" font-weight="900" fill="#ffffff" text-anchor="middle">終</text>`
            }
          </svg>
        </div>

        <div class="route-elevation-card">
          <div class="route-tele-head">
            <span>📈 海拔 ${route.elevationStartM}m → ${route.elevationPeakM}m・${totalDistLabel}</span>
            <span class="route-grade-legend">
              <i style="background:#22c55e;"></i>平路
              <i style="background:#f59e0b;"></i>緩坡
              <i style="background:#ef4444;"></i>陡坡
            </span>
          </div>
          <svg class="route-elev-svg" viewBox="0 0 ${elevW} ${elevH}" aria-label="海拔坡度剖面圖">
            <!-- Horizontal contour gridlines -->
            <line x1="${ePadL}" y1="${ePadT + 4}" x2="${elevW - ePadR}" y2="${ePadT + 4}" stroke="rgba(148,163,184,0.35)" stroke-dasharray="3 3" />
            <line x1="${ePadL}" y1="${(ePadT + ePlotH * 0.5).toFixed(1)}" x2="${elevW - ePadR}" y2="${(ePadT + ePlotH * 0.5).toFixed(1)}" stroke="rgba(148,163,184,0.35)" stroke-dasharray="3 3" />
            <line x1="${ePadL}" y1="${ePadT + ePlotH}" x2="${elevW - ePadR}" y2="${ePadT + ePlotH}" stroke="rgba(148,163,184,0.55)" />
            <text x="${ePadL - 4}" y="${ePadT + 7}" font-size="8.5" font-weight="800" fill="#cbd5e1" text-anchor="end">${route.elevationPeakM}m</text>
            <text x="${ePadL - 4}" y="${(ePadT + ePlotH * 0.5 + 3).toFixed(1)}" font-size="8.5" font-weight="800" fill="#94a3b8" text-anchor="end">${midElev}m</text>
            <text x="${ePadL - 4}" y="${ePadT + ePlotH}" font-size="8.5" font-weight="800" fill="#cbd5e1" text-anchor="end">${route.elevationStartM}m</text>
            ${slopePolys.join('')}
            <polyline points="${curveLinePts.join(' ')}" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" />
            <text x="${ePadL}" y="${elevH - 5}" font-size="8.5" font-weight="900" fill="#86efac">起點：${route.segments[0]?.label ?? '起點'}</text>
            <text x="${elevW - ePadR}" y="${elevH - 5}" font-size="8.5" font-weight="900" fill="#fde047" text-anchor="end">終點：${route.segments[route.segments.length - 1]?.label ?? '終點'}</text>
          </svg>
          <div class="route-seg-list">${segChipsHtml}</div>
        </div>
      </div>
    `;
  }

  private renderBikePreviewSvg(
    paintColor: ReturnType<typeof getPaintColorById>,
    finishId: PaintFinishId,
    wheelSpecialty: 'balanced' | 'climb' | 'aero',
    lighting: 'noon' | 'sunset' | 'night',
  ): string {
    const isDeepRim = wheelSpecialty === 'aero';
    const rimThick = isDeepRim ? 9 : wheelSpecialty === 'climb' ? 4.5 : 6.5;
    const bgGrad =
      lighting === 'night'
        ? 'linear-gradient(160deg, #0b1437 0%, #1e295e 60%, #312e81 100%)'
        : lighting === 'sunset'
          ? 'linear-gradient(160deg, #1e40af 0%, #ea580c 55%, #fde047 100%)'
          : 'linear-gradient(160deg, #0284c7 0%, #38bdf8 52%, #e0f2fe 100%)';

    const frameFill =
      finishId === 'chameleon'
        ? 'url(#bikeChameleonGrad)'
        : finishId === 'glossy'
          ? 'url(#bikeGlossGrad)'
          : paintColor.primaryHex;

    const specOpacity = finishId === 'matte' ? '0.14' : finishId === 'chameleon' ? '0.88' : '0.82';
    const specColor =
      lighting === 'night' ? '#fef08a' : lighting === 'sunset' ? '#fed7aa' : '#ffffff';

    return `
      <div class="garage-live-bike-stage" style="background:${bgGrad};">
        ${lighting === 'night' ? '<div class="garage-streetlight-glow" aria-hidden="true"></div>' : ''}
        <svg class="garage-live-bike-svg ${finishId === 'chameleon' ? 'chameleon-tilt' : ''}" viewBox="0 0 260 150" aria-label="即時車架塗裝預覽">
          <defs>
            <linearGradient id="bikeGlossGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${paintColor.highlightHex}" />
              <stop offset="38%" stop-color="${paintColor.primaryHex}" />
              <stop offset="100%" stop-color="${paintColor.secondaryHex}" />
            </linearGradient>
            <linearGradient id="bikeChameleonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#38bdf8" />
              <stop offset="35%" stop-color="#a855f7" />
              <stop offset="70%" stop-color="#ec4899" />
              <stop offset="100%" stop-color="#facc15" />
            </linearGradient>
          </defs>
          <!-- Ground contact shadow -->
          <ellipse cx="130" cy="134" rx="92" ry="7" fill="rgba(15, 23, 42, 0.35)" />
          <!-- Rear & Front Wheels -->
          <g stroke="#0f172a" stroke-width="2">
            <circle cx="62" cy="96" r="34" fill="none" stroke="#1e293b" stroke-width="${rimThick + 4}" />
            <circle cx="62" cy="96" r="34" fill="none" stroke="${paintColor.rimHex}" stroke-width="${rimThick * 0.52}" opacity="0.88" />
            <circle cx="62" cy="96" r="7" fill="#cbd5e1" />
            <circle cx="196" cy="96" r="34" fill="none" stroke="#1e293b" stroke-width="${rimThick + 4}" />
            <circle cx="196" cy="96" r="34" fill="none" stroke="${paintColor.rimHex}" stroke-width="${rimThick * 0.52}" opacity="0.88" />
            <circle cx="196" cy="96" r="7" fill="#cbd5e1" />
          </g>
          <!-- Anime Ink Frame Outline -->
          <g fill="none" stroke="#0f172a" stroke-width="11" stroke-linecap="round" stroke-linejoin="round">
            <path d="M 62 96 L 114 96 L 172 48 L 102 48 Z" />
            <path d="M 114 96 L 97 34" />
            <path d="M 172 48 L 196 96" />
          </g>
          <!-- Painted Frame Tubes (reacts to Glossy / Matte / Chameleon) -->
          <g fill="none" stroke="${frameFill}" stroke-width="6.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M 62 96 L 114 96 L 172 48 L 102 48 Z" />
            <path d="M 114 96 L 97 34" />
            <path d="M 172 48 L 196 96" />
          </g>
          <!-- Surface Specular Highlight Streak -->
          <g fill="none" stroke="${specColor}" stroke-width="2.2" stroke-linecap="round" opacity="${specOpacity}">
            <path d="M 106 46 L 166 46" />
            <path d="M 118 91 L 168 51" />
            <path d="M 174 52 L 191 86" />
          </g>
          <!-- Saddle, Drop Handlebars & Crankset -->
          <path d="M 85 33 L 109 33" stroke="#0f172a" stroke-width="6" stroke-linecap="round" />
          <path d="M 166 36 L 188 36 C 198 36, 198 52, 186 52" fill="none" stroke="#0f172a" stroke-width="5.5" stroke-linecap="round" />
          <circle cx="114" cy="96" r="10" fill="#334155" stroke="#0f172a" stroke-width="2.5" />
          ${
            lighting === 'night'
              ? '<polygon points="196,42 258,20 258,64" fill="rgba(254, 240, 138, 0.48)" />'
              : ''
          }
        </svg>
        <div class="garage-light-switch interactive">
          <button type="button" class="g-light-btn ${lighting === 'noon' ? 'active' : ''}" data-glight="noon">☀️ 正午</button>
          <button type="button" class="g-light-btn ${lighting === 'sunset' ? 'active' : ''}" data-glight="sunset">🌇 夕陽</button>
          <button type="button" class="g-light-btn ${lighting === 'night' ? 'active' : ''}" data-glight="night">🌙 夜騎</button>
        </div>
      </div>
    `;
  }

  // Overhauled 3-Tab Garage Shop: Taiwan 3 Major Bike Brands, 3 Iconic Wheelset Brands, and Frame Paint/Finish Customization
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

    const previewBikeKg = Math.max(6.3, previewBikeObj.bikeWeightKg - previewWheelObj.weightReductionKg);
    const previewTotalKg = char.physics.weightKg + previewBikeKg;
    const previewCda = Math.max(
      0.18,
      char.physics.cda * (1 - previewBikeObj.aeroDragReduction) * (1 - previewWheelObj.aeroDragReduction),
    );
    const previewSprintMult =
      char.physics.sprintMultiplier * (1 + previewWheelObj.sprintBurstBonus + previewBikeObj.burstBonus);

    let leftContentHtml = '';
    let rightHeaderTitle = '';
    let rightHeaderSub = '';
    let rightChipText = '';
    let rightActionHtml = '';
    let isFeaturedLegend = false;

    if (tab === 'frame') {
      const brandTabs: Array<{ id: 'all' | BikeBrandId; label: string }> = [
        { id: 'all', label: '全部車款' },
        { id: 'jiefeng', label: '捷風單車' },
        { id: 'meili', label: '美利單車' },
        { id: 'gongxue', label: '功學單車' },
        { id: 'legend', label: '✨ 傳說車架' },
      ];
      const filteredBikes =
        this.activeBikeBrandFilter === 'all'
          ? BIKE_CATALOG
          : BIKE_CATALOG.filter((b) => b.brandId === this.activeBikeBrandFilter);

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
          return `
            <button type="button" class="split-card garage-tier-card interactive ${sel} ${isLegend ? 'garage-legend-card' : ''}" data-bike-id="${b.id}" style="--card-accent:${b.accentColor};">
              ${sel ? '<span class="corner-brackets" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' : ''}
              <div class="split-card-sub" style="color:${isLegend ? '#38bdf8' : b.accentColor};font-weight:900;">${b.brandName}・${specTag}</div>
              <div class="split-card-name" style="font-size:13.5px;text-align:center;">${b.name}</div>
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
        <div class="split-card-grid garage-scroll-grid">${bikeCards}</div>
      `;

      isFeaturedLegend = Boolean(focusBike.isAeroLegend);
      rightHeaderTitle = focusBike.name;
      rightHeaderSub = focusBike.tierLabel;
      rightChipText = `${focusBike.brandName}・${focusBike.brandNote}`;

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
        { id: 'shiman', label: '島野精工' },
        { id: 'dtsw', label: '瑞士飛旋' },
        { id: 'campa', label: '義式風神' },
      ];
      const filteredWheels =
        this.activeWheelBrandFilter === 'all'
          ? WHEEL_CATALOG
          : WHEEL_CATALOG.filter((w) => w.brandId === this.activeWheelBrandFilter);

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
              ? `⛰️ 抽車爆發 +${Math.round(w.sprintBurstBonus * 100)}%`
              : w.specialty === 'aero'
                ? `💨 風阻 -${Math.round(w.aeroDragReduction * 100)}%`
                : `-${w.weightReductionKg.toFixed(1)}kg / -${Math.round(w.aeroDragReduction * 100)}%`;
          return `
            <button type="button" class="split-card garage-tier-card interactive ${sel}" data-wheel-id="${w.id}" style="--card-accent:${w.accentColor};">
              ${sel ? '<span class="corner-brackets" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' : ''}
              <div class="split-card-sub" style="color:${w.accentColor};font-weight:900;">${w.brandName}・Tier ${w.tier}</div>
              <div class="split-card-name" style="font-size:13.5px;text-align:center;">${w.name}</div>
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
        <div class="split-card-grid garage-scroll-grid">${wheelCards}</div>
      `;

      rightHeaderTitle = focusWheel.name;
      rightHeaderSub = focusWheel.tierLabel;
      rightChipText = `🔊 花鼓棘輪 Lv.${focusWheel.ratchetTier}・${focusWheel.brandNote}`;

      const owned = save.ownedWheelIds.includes(focusWheel.id);
      const equipped = save.selectedWheelId === focusWheel.id;
      const canAfford = save.coins >= focusWheel.cost;
      const previewBtn = `<button id="btn-test-ratchet" type="button" class="btn btn-small interactive" style="width:100%;">🔊 試聽花鼓棘輪聲浪（Tier ${focusWheel.ratchetTier}）</button>`;
      if (equipped) {
        rightActionHtml = `${previewBtn}<button id="btn-go-ride" class="btn btn-green interactive" style="width:100%;">🚴 裝備中・出發試車！</button>`;
      } else if (owned) {
        rightActionHtml = `${previewBtn}<button id="btn-equip-wheel" class="btn btn-blue interactive" style="width:100%;">✅ 切換裝備此輪組</button>`;
      } else {
        rightActionHtml = `${previewBtn}<button id="btn-buy-wheel" class="btn btn-primary interactive" style="width:100%;" ${canAfford ? '' : 'disabled'}>🛒 購買並裝備（🪙 ${focusWheel.cost} 金幣）</button>`;
      }
    } else {
      // Tab 3: Frame Paint & Finish Customization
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
          <button type="button" class="split-card interactive ${equipped ? 'selected' : ''}" data-finish-id="${f.id}" ${!owned && !canAfford ? 'style="opacity:0.72;"' : ''}>
            ${equipped ? '<span class="corner-brackets" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' : ''}
            <div class="split-card-name">${f.name}</div>
            <div class="split-card-sub" style="color:#0284c7;">${f.enLabel}</div>
            <div class="split-card-sub" style="text-align:center;">${f.description}</div>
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

      leftContentHtml = `
        <div class="paint-section-label">✨ 表面處理方式（Surface Finishes）</div>
        <div class="split-card-grid">${finishCards}</div>
        <div class="paint-section-label" style="margin-top:6px;">🎨 高辨識度推薦車色（5 款）</div>
        <div class="paint-swatch-grid">${colorSwatches}</div>
      `;

      rightHeaderTitle = `${paintColor.name}・${paintFinish.name}`;
      rightHeaderSub = paintFinish.enLabel;
      rightChipText = `🎨 即時套用於車庫與賽道・支援日夜光影與壓車變色`;
      rightActionHtml = `<button id="btn-go-ride" class="btn btn-green interactive" style="width:100%;">🚴 塗裝完成・出發騎乘！</button>`;
    }

    const effectiveGaragePaint =
      save.paintColorId === 'aurora_white'
        ? {
            ...paintColor,
            primaryHex: char.visualProfile.framePrimary,
            highlightHex: char.visualProfile.frameAccent,
            rimHex: char.visualProfile.frameAccent,
          }
        : paintColor;

    const previewFrameHtml =
      isFeaturedLegend && tab === 'frame' && focusBike.previewImage
        ? `
          <div class="split-featured-img bike-preview-frame bike-preview-legend">
            <div class="aero-wind-lines" aria-hidden="true"><i></i><i></i><i></i></div>
            <img class="bike-preview-legend-img" src="${focusBike.previewImage}" alt="${focusBike.name}" />
            <span class="legend-corner-tag">AERO CARBON・UCI 6.8kg</span>
          </div>
        `
        : this.renderBikePreviewSvg(effectiveGaragePaint, save.paintFinishId, previewWheelObj.specialty, this.previewLighting);

    const garageRiderBadgeHtml = `
      <div class="garage-rider-sync-pill">
        <img src="${char.portraitPath}" alt="${char.name}" style="border-color:${char.accentColor};" />
        <span>${char.name} 專屬配車</span>
        <span class="char-color-dot" style="background:${char.visualProfile.framePrimary};" title="角色專屬車架色"></span>
      </div>
    `;

    this.root.innerHTML = `
      <div class="split-backdrop interactive">
        <div class="split-shell">
          <div class="split-topbar">
            <div class="split-heading">
              <span class="split-heading-tag">BIKE GARAGE</span>
              <h2 class="split-heading-title">車庫工坊・台灣三大車廠 × 輪組改裝 × 車架塗裝</h2>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <div class="coin-pill">🪙 ${save.coins} 金幣</div>
              <button id="btn-close-modal" class="btn btn-small interactive">← 返回</button>
            </div>
          </div>

          <div class="split-main">
            <div class="split-left">
              <div class="garage-tab-row">
                <button class="tab-btn interactive ${tab === 'frame' ? 'active' : ''}" data-gtab="frame">🚲 台灣三大車廠</button>
                <button class="tab-btn interactive ${tab === 'wheel' ? 'active' : ''}" data-gtab="wheel">⚙️ 經典輪組改裝</button>
                <button class="tab-btn interactive ${tab === 'paint' ? 'active' : ''}" data-gtab="paint">🎨 車架塗裝客製</button>
              </div>
              ${leftContentHtml}
            </div>

            <div class="split-right ${isFeaturedLegend ? 'split-right-legend' : ''}" style="--feat-accent:${previewBikeObj.accentColor};">
              <div class="split-featured-stage">
                ${garageRiderBadgeHtml}
                ${previewFrameHtml}
                <div class="split-ult-chip ${isFeaturedLegend ? 'legend-ult-chip' : ''}" style="margin-top:6px;">${rightChipText}</div>
              </div>

              <div class="split-name-banner ${isFeaturedLegend ? 'legend-name-banner' : ''}">
                <span class="split-banner-name">${rightHeaderTitle}</span>
                <span class="split-banner-title">${rightHeaderSub}</span>
              </div>

              <!-- Real 60Hz Martin Physics Telemetry Preview -->
              <div class="char-spec-grid">
                <div class="char-spec-pill">
                  <span class="char-spec-k">整車重量</span>
                  <span class="char-spec-v">${previewBikeKg.toFixed(2)} kg</span>
                </div>
                <div class="char-spec-pill">
                  <span class="char-spec-k">實測風阻 CdA</span>
                  <span class="char-spec-v">${previewCda.toFixed(3)} m²</span>
                </div>
                <div class="char-spec-pill">
                  <span class="char-spec-k">抽車爆發倍率</span>
                  <span class="char-spec-v">${previewSprintMult.toFixed(2)}x</span>
                </div>
              </div>

              <div class="split-stats-box">
                ${this.statBarHtml('車重輕量', Math.round(((9.6 - previewBikeKg) / 3.3) * 100), 'linear-gradient(90deg, #f472b6, #db2777)')}
                ${this.statBarHtml('空力降阻', Math.round((1 - (1 - previewBikeObj.aeroDragReduction) * (1 - previewWheelObj.aeroDragReduction)) * 420), 'linear-gradient(90deg, #22d3ee, #0284c7)')}
                ${this.statBarHtml('爬坡效率', Math.round(((previewBikeObj.climbBonus + previewWheelObj.sprintBurstBonus) / 0.37) * 100), 'linear-gradient(90deg, #fb923c, #ea580c)')}
                ${this.statBarHtml('總重表現', Math.max(18, Math.round(((86 - previewTotalKg) / 26) * 100)), 'linear-gradient(90deg, #4ade80, #16a34a)')}
              </div>

              <div class="split-right-actions" style="display:flex;flex-direction:column;gap:6px;width:100%;">
                ${rightActionHtml}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    this.root.querySelector('#btn-close-modal')?.addEventListener('click', () => this.cb.onOpenModal('none'));
    this.root.querySelector('#btn-go-ride')?.addEventListener('click', () => this.cb.onStartRace());
    this.root.querySelector('#btn-equip-bike')?.addEventListener('click', () => this.cb.onSelectBike(focusBike.id));
    this.root.querySelector('#btn-buy-bike')?.addEventListener('click', () => this.cb.onSelectBike(focusBike.id));
    this.root.querySelector('#btn-equip-wheel')?.addEventListener('click', () => this.cb.onSelectWheel(focusWheel.id));
    this.root.querySelector('#btn-buy-wheel')?.addEventListener('click', () => this.cb.onSelectWheel(focusWheel.id));
    this.root.querySelector('#btn-test-ratchet')?.addEventListener('click', () => {
      this.cb.onPreviewWheelSound(focusWheel.ratchetTier, focusWheel.ratchetPitchHz);
    });

    this.root.querySelectorAll<HTMLElement>('[data-gtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeGarageTab = btn.dataset.gtab as 'frame' | 'wheel' | 'paint';
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-bike-brand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeBikeBrandFilter = btn.dataset.bikeBrand as 'all' | BikeBrandId;
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-wheel-brand]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeWheelBrandFilter = btn.dataset.wheelBrand as 'all' | WheelBrandId;
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-bike-id]').forEach((card) => {
      card.addEventListener('click', () => {
        this.previewBikeId = card.dataset.bikeId ?? null;
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-wheel-id]').forEach((card) => {
      card.addEventListener('click', () => {
        this.previewWheelId = card.dataset.wheelId ?? null;
        this.renderGarageModal(save);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-finish-id]').forEach((card) => {
      card.addEventListener('click', () => {
        const fid = card.dataset.finishId as PaintFinishId;
        this.cb.onSelectPaintFinish(fid);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-color-id]').forEach((card) => {
      card.addEventListener('click', () => {
        const cid = card.dataset.colorId as PaintColorId;
        this.cb.onSelectPaintColor(cid);
      });
    });
    this.root.querySelectorAll<HTMLElement>('[data-glight]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.previewLighting = btn.dataset.glight as 'noon' | 'sunset' | 'night';
        this.renderGarageModal(save);
      });
    });
  }

  private renderMedalsModal(save: SaveData): void {
    const annualRoutes = ROUTES.filter((r) => r.category === 'annual');
    const dailyRoutes = ROUTES.filter((r) => r.category !== 'annual');

    const renderMedalCard = (r: (typeof ROUTES)[number], isAnnual: boolean) => {
      const m = save.medals[r.id];
      const meta = getMedalStyleMeta(r.id);
      const svg = renderCustomMedalSvg(r.id, Boolean(m), 56);
      return `
        <div class="route-card ${isAnnual ? 'medal-card-annual' : ''}" style="opacity:${m ? 1 : 0.72};cursor:default;display:flex;align-items:center;gap:12px;">
          ${svg}
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;">
            <div class="route-top" style="gap:6px;">
              <span style="font-weight:900;font-size:15px;">${r.medalName}</span>
              <span class="tag ${isAnnual ? 'tag-annual' : ''}">${r.name}</span>
            </div>
            <div style="font-size:11.5px;font-weight:800;color:${m ? '#b45309' : '#64748b'};">
              ${meta.designTag}
            </div>
            <div style="font-size:12px;font-weight:700;color:#475569;">
              ${
                m
                  ? `最佳名次：第 ${m.bestRank} 名・最快紀錄：${this.formatTime(m.bestTimeSec)}`
                  : `尚未獲得（${r.regionLabel}・約 ${r.targetDurationMin} 分鐘），完賽即可解鎖！`
              }
            </div>
          </div>
        </div>
      `;
    };

    const earnedCount = Object.keys(save.medals).length;
    const annualEarned = annualRoutes.filter((r) => Boolean(save.medals[r.id])).length;

    this.root.innerHTML = `
      <div class="modal-backdrop interactive">
        <div class="modal-card">
          <div class="modal-header">
            <h2 class="modal-title">🏆 榮譽獎牌牆（${earnedCount}/${ROUTES.length}・累計完賽 ${save.totalRaces} 場）</h2>
            <button id="btn-close-modal" class="btn btn-small">返回</button>
          </div>
          <div class="modal-body">
            <div class="medal-section-title">🏆 年度三大指標賽事獎牌（${annualEarned}/${annualRoutes.length}）</div>
            <div class="route-grid">${annualRoutes.map((r) => renderMedalCard(r, true)).join('')}</div>

            <div class="medal-section-title" style="margin-top:8px;">🏅 北中南練車與高山魔王獎牌（${earnedCount - annualEarned}/${dailyRoutes.length}）</div>
            <div class="route-grid">${dailyRoutes.map((r) => renderMedalCard(r, false)).join('')}</div>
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
      <div class="split-backdrop interactive">
        <div class="split-shell training-shell">
          <div class="split-topbar">
            <div class="split-heading">
              <span class="split-heading-tag">CAREER TRAINING・生涯訓練</span>
              <h2 class="split-heading-title">⛰️ 爬坡重複衝刺訓練小遊戲</h2>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <div class="coin-pill">🪙 ${save.coins} 金幣</div>
              <button id="btn-close-train" class="btn btn-small interactive">← 返回</button>
            </div>
          </div>

          <div class="train-main-card">
            <div class="train-rider-strip">
              <img src="${char.portraitPath}" alt="${char.name}" style="border-color:${char.accentColor};" />
              <div class="train-rider-info">
                <div class="train-rider-name">${char.name} <span style="font-size:13px;color:#38bdf8;">（已完成 ${boost.sessionsCompleted} 次訓練）</span></div>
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
                <div id="hud-lap-pill" class="lap-hud-pill" style="display:none;">🔄 第 1/2 圈</div>
                <div id="hud-cutoff-pill" class="cutoff-pill" style="display:none;">⏱️ 關門倒數 7:00</div>
                <div id="hud-hypoxia-pill" class="hypoxia-pill" style="display:none;">🫁 高山缺氧</div>
                <div id="hud-headlight-pill" class="headlight-pill" style="display:none;">🔦 車燈 ON</div>
                <div id="hud-shift-hint" class="shift-hint-pill" style="display:none;"></div>
              </div>
              <div id="hud-banner" class="hud-banner" style="display:none;"></div>
              <div id="hud-bonk-alert" class="bonk-alert-pill" style="display:none;">⚠️ 撞牆 BONKING！請立刻喝水或吃能量膠！</div>
              <div id="hud-supertuck-badge" class="supertuck-pill" style="display:none;">🦅 SUPERTUCK 俯臥降風阻回體中</div>
            </div>
          </div>

          <!-- TOP-RIGHT: Rank Card + Compact Utility Controls + Ultimate Pill -->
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

            <button id="btn-ultimate" data-testid="ultimate-button" class="glass-ult-btn interactive" type="button" title="發動專屬必殺技 (Shift / X)">
              <div id="hud-ult-fill" class="glass-ult-fill" style="width:25%;"></div>
              <span id="hud-ult-label" class="glass-ult-label">🔥 必殺技 25%</span>
            </button>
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

        <!-- Mobile-only Touch Controls (hidden on desktop so bottom/center stay 100% clean) -->
        <div class="glass-touch-dock">
          <div class="touch-steer-group">
            <button id="touch-left" class="touch-btn" aria-label="左轉">◀</button>
            <button id="touch-right" class="touch-btn" aria-label="右轉">▶</button>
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
    div.className = 'modal-backdrop interactive';
    div.innerHTML = `
      <div class="modal-card" style="max-width:400px;">
        <div class="modal-header">
          <h2 class="modal-title">⏸ 賽事暫停</h2>
        </div>
        <div class="modal-body" style="align-items:center;gap:12px;">
          <button id="btn-resume" class="btn btn-green" style="width:100%;">▶ 繼續騎乘</button>
          <button id="btn-restart" class="btn btn-blue" style="width:100%;">🔄 重新挑戰</button>
          <button id="btn-quit" class="btn btn-red" style="width:100%;">🏠 返回主選單</button>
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
        <div class="rrc-stamps-row">
          <span class="rrc-stamp rrc-stamp-gold">${stampText}</span>
          <span class="rrc-stamp rrc-stamp-sky">${speedStamp}</span>
          <span class="rrc-stamp rrc-stamp-pink" style="display:inline-flex;align-items:center;gap:5px;">${renderCustomMedalSvg(result.routeId, true, 24)} ${result.medalName}</span>
        </div>
      </div>
    `;
  }

  private renderVictoryParade(result: RaceResult): void {
    const rankHeadline =
      result.rank === 1
        ? '🥇 奪冠慶祝遊行！'
        : result.rank <= 3
          ? `🏅 第 ${result.rank} 名完賽遊行！`
          : '🎉 完賽慶祝遊行！';

    this.root.innerHTML = `
      <div class="victory-overlay">
        <div class="victory-header">
          <h2>${rankHeadline} ${result.routeName}</h2>
          <div class="parade-sub">鄉親夾道歡呼中・即將進入榮耀頒獎台！</div>
        </div>

        <div class="parade-footer interactive">
          <button id="btn-to-podium" class="btn btn-primary">🏆 前往頒獎典禮 & 完賽成績卡！</button>
        </div>
      </div>
    `;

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
