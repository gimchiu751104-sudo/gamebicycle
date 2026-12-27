import { GameAudio } from './audio';
import {
  BASE_BIKE_WEIGHT_KG,
  BIKE_CATALOG,
  CHARACTER_BANTER,
  CHARACTERS,
  DEFAULT_SAVE,
  FRAME_UPGRADES,
  NPC_BANTER,
  NPC_OVERTAKEN_REACTIONS,
  NPC_OVERTAKE_PLAYER_BANTER,
  NPC_TIER_LABELS,
  PAINT_FINISHES,
  PAINT_PATTERNS,
  PLAYER_BUMP_BANTER,
  PLAYER_OVERTAKE_BANTER,
  PLAYER_PASSED_REACTIONS,
  SHUISHE_SPRINT_TARGET_SEC,
  STICKER_CATALOG,
  WHEEL_CATALOG,
  WHEEL_UPGRADES,
  getBikeById,
  getCharacterById,
  getPaintColorById,
  getPaintFinishById,
  getRouteById,
  getWheelById,
} from './data';
import {
  DEFAULT_TUNING_CONFIG,
  InputBuffer,
  TUNING_CONFIG,
  applySupplyRefuel,
  computeAirDensity,
  computeAmbientTempC,
  computeHypoxiaFtpFactor,
  computePelotonDrafting,
  createPhysiologyState,
  getGearMetrics,
  resetTuningConfig,
  stepCyclingPhysics,
  stepPhysiology,
  type DrivetrainState,
  type PelotonRiderSample,
  type PhysicsTelemetry,
  type PhysiologyState,
  type RiderDraftingResult,
  type TuningConfig,
} from './physics';
import {
  DynamicCameraRig,
  RiderVisualRig,
  lerpCameraSnapshot,
  lerpRiderVisualSnapshot,
  type CameraSnapshot,
  type RiderVisualSnapshot,
} from './camera';
import { RoadRenderer } from './renderer';
import { SEGMENT_LENGTH, buildRoadForRoute, type BuiltRoad } from './road';
import { bindAutoSave, loadPlayerSave, persistPlayerSave } from './storage';
import type {
  AnimeCutInState,
  BanterExpr,
  CharacterId,
  FloatingCallout,
  GameHandle,
  GameMode,
  GameScreen,
  InputState,
  ModalKind,
  NpcEntity,
  NpcTier,
  PaintColorId,
  PaintFinishId,
  PaintPatternId,
  PhotoCheckInFx,
  PickupKind,
  PodiumEntry,
  RaceResult,
  RiderMood,
  RouteDef,
  SaveData,
  SmashedDebris,
  SprintChallengeSummary,
  StickerId,
  StickerScaleId,
  StickerSlotId,
  TrackSegmentSpan,
  WeatherState,
} from './types';
import { GameUI, type GearShiftAction, type HudSnapshot } from './ui';

const PARADE_DURATION_SEC = 12.0;
const ULTIMATE_DURATION_SEC = 4.6;
const PARADE_WAVE_LINES = [
  '奪冠啦！謝謝全台灣的鄉親！',
  '這座冠軍獻給熱血的大家！',
  '老街的掌聲太溫暖啦！！',
  '花瓣雨好美！一起歡呼吧！',
  '下次再一起騎遍台灣！！',
];

const NPC_TIER_COLORS: Record<NpcTier, string> = {
  pro: '#eab308',
  climber: '#ec4899',
  club: '#f97316',
  beginner: '#22c55e',
};

const CHAR_SPRINT_SHOUTS: Record<CharacterId, { text: string; sub: string }> = {
  zhan: { text: '熱血全力抽車！！', sub: '均衡穩健型・中部獨行俠' },
  qiu: { text: '破風極速展開！！', sub: '平路破風型・風阻撕裂' },
  jiji: { text: '爆裂重踩衝刺！！', sub: '爆發抽車型・2.15x 瓦數全開' },
  kun: { text: '爬坡覺醒！！迴轉數全開！', sub: '山路爬坡型・征服陡坡' },
  qi: { text: '無盡耐力爆發！！', sub: '耐力補給型・穩定加速' },
  lin: { text: '晴嵐空力破風！！', sub: '藍白競速・高速切風' },
  su: { text: '珊瑚橘高迴轉加速！！', sub: '輕盈抽車・節奏全開' },
};

const DEFAULT_DRAFT_STATE: RiderDraftingResult = {
  isDrafting: false,
  isLeaderWithDrafter: false,
  positionInLine: 1,
  maxDragReduction: 0,
  effectiveDragReduction: 0,
  draftingPct: 0,
  frontRiderId: null,
  frontDistM: 0,
};

export class TaiwanCyclingGame {
  private renderer: RoadRenderer;
  private ui: GameUI;
  private audio: GameAudio;
  private save: SaveData = structuredClone(DEFAULT_SAVE);

  private screen: GameScreen = 'title';
  private modal: ModalKind = 'none';
  private gameMode: GameMode = 'career';
  private selectedLaps = 1;
  private currentLap = 1;
  private lapStartTimeSec = 0;
  private lastLapTimeSec: number | null = null;
  private route: RouteDef = getRouteById(DEFAULT_SAVE.selectedRouteId);
  private road: BuiltRoad;

  // Player simulation state
  private playerZ = 0;
  private playerX = 0;
  private speed = 0; // world units / sec (approx 160 units/s = 1 km/h)
  private maxSpeed = 8800;
  private stamina = 100; // synced with physiology.staminaGreen for compatibility
  private baseFtpWatts = 255;
  private hypoxiaFactor = 1.0;
  private ambientTempC = 20.0;
  private coldIdleSec = 0;
  private coldStress = 0; // 0..1
  private coldWarningActive = false;
  private triggeredMilestones = new Set<string>();
  private physiology: PhysiologyState = createPhysiologyState(255, 19500);
  private wasBonking = false;
  private playerDraft: RiderDraftingResult = { ...DEFAULT_DRAFT_STATE };
  private supertuckActive = false;
  private wasSupertuck = false;
  private coasting = false;
  private waterCooldownSec = 0;
  private gelCooldownSec = 0;
  private sprinting = false;
  private wasSprinting = false;
  private cadencePhase = 0;
  private lastCadenceStrokeIndex = 0;
  private skyOffset = 0;
  private raceTime = 0;
  private topSpeedKmh = 0;
  private hitFlashTimer = 0;
  private shakeTimer = 0;
  private boostTimer = 0;
  private ultimateGauge = 25; // 0..100
  private ultimateTimer = 0;  // >0 while active
  private ultimateDurationSec = ULTIMATE_DURATION_SEC;
  private ultimateElapsedSec = 0;
  private ultimateReadyNotified = false;
  private activePickup: Exclude<PickupKind, 'cone'> | null = null;
  private secondaryPickup: Exclude<PickupKind, 'cone'> | null = null;
  private pickupDisplayTimer = 0;
  private pickupSparkleTimer = 0;
  private pickupSparkleColor = '#fde047';
  private smashedDebris: SmashedDebris[] = [];
  private paradeTime = 0;
  private paradeZ = 0;
  private paradeWaveTimer = 0;
  private paradeCheerCooldown = 0;
  private paradeWaveIndex = 0;
  private podiumTime = 0;
  private podiumAutoPopped = false;
  private podiumPopCount = 0;
  private cameraPitch = 0;
  private cameraRoll = 0;
  // Stage 3: Decoupled 3A Dynamic Tracking Camera & Rider Visual Kinematics
  private cameraRig = new DynamicCameraRig();
  private riderVisualRig = new RiderVisualRig();
  private steerAngularVel = 0;
  private prevCameraSnap: CameraSnapshot = this.cameraRig.snapshot();
  private prevRiderVisualSnap: RiderVisualSnapshot = this.riderVisualRig.snapshot();

  private bannerText: string | null = null;
  private bannerTimer = 0;
  private playerBubble: string | null = null;
  private playerBubbleExpr: BanterExpr = 'cool';
  private playerBubbleTimer = 0;
  private animeCutIn: AnimeCutInState | null = null;
  private cutInCooldown = 0;
  private photoCheckInFx: PhotoCheckInFx | null = null;
  private checkedPhotoSpotIds = new Set<string>();
  private photoCoinsEarnedThisRace = 0;
  private callouts: FloatingCallout[] = [];
  private lastResult: RaceResult | null = null;
  private shuisheSprint: {
    phase: 'idle' | 'active' | 'finished';
    activeLap: number;
    completedLaps: Set<number>;
    startTimeSec: number;
    elapsedSec: number;
    progressFrac: number;
    peakSpeedKmh: number;
    speedSumKmh: number;
    speedSamples: number;
    resultTimer: number;
    lastResult: SprintChallengeSummary | null;
    bestThisRace: SprintChallengeSummary | null;
  } = {
    phase: 'idle',
    activeLap: 0,
    completedLaps: new Set<number>(),
    startTimeSec: 0,
    elapsedSec: 0,
    progressFrac: 0,
    peakSpeedKmh: 0,
    speedSumKmh: 0,
    speedSamples: 0,
    resultTimer: 0,
    lastResult: null,
    bestThisRace: null,
  };

  private weather: WeatherState = {
    isRaining: false,
    rainIntensity: 0,
    windForce: 0,
    headwind: 0,
    windMs: 0,
    nightFactor: 0,
    timeOfDay: 0.35,
    headlightOn: false,
    phaseLabel: '',
    stormBannerShown: false,
  };

  private keyInput: InputState = { left: false, right: false, sprint: false, coast: false, ultimate: false };
  private touchInput: InputState = { left: false, right: false, sprint: false, coast: false, ultimate: false };

  // Fixed 60Hz timestep & rAF interpolation state
  private rafId = 0;
  private lastFrameMs = 0;
  private accumulator = 0;
  private prevPlayerZ = 0;
  private prevPlayerX = 0;
  private prevSkyOffset = 0;
  private prevCameraPitch = 0;
  private prevCameraRoll = 0;
  private prevCadencePhase = 0;

  // Compact 50/34T x 11-34T drivetrain, 120ms input buffer & Martin (1998) telemetry
  private drivetrain: DrivetrainState = { frontIndex: 1, rearIndex: 6, shiftCooldownSec: 0 };
  private inputBuffer = new InputBuffer();
  private debugOpen = false;
  private telemetry: PhysicsTelemetry = {
    speedMs: 8.5,
    speedKmh: 30.6,
    powerWatts: 245,
    cadenceRpm: 88,
    cadenceZone: 'sweet',
    cadenceZoneLabel: '甜蜜點 100%',
    cadenceEfficiency: 1,
    fatigueMultiplier: 1,
    airDensityRho: 1.225,
    altitudeM: 180,
    realGradePct: 0,
    aeroPowerW: 120,
    rollingPowerW: 29,
    gravityPowerW: 0,
    draftSavedWatts: 0,
    supertuckActive: false,
    frontTeeth: 50,
    rearTeeth: 17,
    gearRatio: 50 / 17,
    gearLabel: '50x17T',
    shiftRecommendation: 'none',
    shiftHintText: '',
  };

  private hudThrottle = 0;
  private unsubAutoSave?: () => void;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.renderer = new RoadRenderer(canvas);
    this.audio = new GameAudio(false);
    this.road = buildRoadForRoute(this.route, this.save.selectedCharId);

    this.ui = new GameUI(uiRoot, {
      onStartRace: () => {
        this.unlockAudio();
        this.audio.playUiClick();
        this.startRace();
      },
      onSelectMode: (mode: GameMode) => {
        this.unlockAudio();
        this.audio.playUiClick();
        this.gameMode = mode;
        this.modal = 'characters';
        this.refreshUi();
      },
      onSelectCharacter: (id: CharacterId) => {
        this.unlockAudio();
        this.audio.playUiClick();
        this.save.selectedCharId = id;
        this.audio.playCharacterSelectVoice(id);
        this.road = buildRoadForRoute(this.route, this.save.selectedCharId);
        void persistPlayerSave(this.save);
        this.refreshUi();
      },
      onSelectRoute: (routeId: string) => {
        this.unlockAudio();
        this.audio.playUiClick();
        this.save.selectedRouteId = routeId;
        this.route = getRouteById(routeId);
        this.road = buildRoadForRoute(this.route, this.save.selectedCharId, this.selectedLaps);
        this.playerZ = 0;
        this.syncPrevRenderState();
        void persistPlayerSave(this.save);
        this.refreshUi();
      },
      onSelectLaps: (laps: number) => {
        this.unlockAudio();
        this.audio.playUiClick();
        this.selectedLaps = Math.max(1, Math.min(3, Math.round(laps)));
        this.road = buildRoadForRoute(this.route, this.save.selectedCharId, this.selectedLaps);
        this.refreshUi();
      },
      onOpenModal: (modal: ModalKind) => {
        this.unlockAudio();
        this.audio.playUiClick();
        this.modal = modal;
        this.refreshUi();
      },
      onBuyFrame: () => this.buyUpgrade('frame'),
      onBuyWheel: () => this.buyUpgrade('wheel'),
      onSelectBike: (bikeId: string) => this.selectOrBuyBike(bikeId),
      onSelectWheel: (wheelId: string) => this.selectOrBuyWheel(wheelId),
      onPreviewWheelSound: (tier: 1 | 2 | 3, pitchHz: number) => {
        this.unlockAudio();
        this.audio.previewFreehubRatchet(tier, pitchHz);
      },
      onGarageClickSfx: (bright = false) => {
        this.unlockAudio();
        this.audio.playDerailleurClick(bright);
      },
      onSelectPaintColor: (colorId: PaintColorId) => this.selectPaintColor(colorId),
      onSelectPaintFinish: (finishId: PaintFinishId) => this.selectOrBuyPaintFinish(finishId),
      onSelectPaintPattern: (patternId: PaintPatternId) => this.selectOrBuyPaintPattern(patternId),
      onSelectSticker: (slot: StickerSlotId, stickerId: StickerId) => this.selectOrBuySticker(slot, stickerId),
      onUpdateStickerTransform: (slot: StickerSlotId, patch: { scale?: StickerScaleId; flipX?: boolean }) =>
        this.updateStickerTransform(slot, patch),
      onToggleMute: () => {
        this.unlockAudio();
        const muted = this.audio.toggleMute();
        this.save.muted = muted;
        void persistPlayerSave(this.save);
        if (this.screen === 'playing') {
          this.ui.updateHud(this.buildHudSnapshot());
        } else {
          this.refreshUi();
        }
      },
      onPause: () => this.pause(),
      onResume: () => this.resume(),
      onQuitToTitle: () => {
        this.audio.playUiClick();
        this.audio.stopRideAmbience();
        this.screen = 'title';
        this.modal = 'none';
        this.debugOpen = false;
        this.audio.playBgm('opening');
        this.refreshUi();
      },
      onTouchInput: (control, pressed) => {
        if (pressed) this.unlockAudio();
        this.touchInput[control] = pressed;
      },
      onUseWater: () => {
        this.unlockAudio();
        this.useWater();
      },
      onUseGel: () => {
        this.unlockAudio();
        this.useGel();
      },
      onShiftGear: (action) => {
        this.unlockAudio();
        this.queueShift(action);
      },
      onToggleDebug: () => {
        this.unlockAudio();
        this.audio.playUiClick();
        this.toggleDebug();
      },
      onUpdateTuning: (key: keyof TuningConfig, value: number) => {
        if (typeof TUNING_CONFIG[key] === 'number') {
          (TUNING_CONFIG as unknown as Record<string, number>)[key] = value;
        }
      },
      onResetTuning: () => {
        this.audio.playUiClick();
        resetTuningConfig();
        if (this.screen === 'playing') {
          this.ui.updateHud(this.buildHudSnapshot());
        }
      },
      onTriggerUltimate: () => {
        this.unlockAudio();
        this.inputBuffer.push('ultimate');
        this.triggerUltimate();
      },
      onWaveParade: () => {
        this.unlockAudio();
        this.waveParade();
      },
      onGoToPodium: () => {
        this.unlockAudio();
        this.audio.playUiClick();
        this.enterPodium();
      },
      onPopChampagne: (clientX?: number, clientY?: number) => {
        this.popChampagne(clientX, clientY);
      },
      onCompleteTraining: (charId: CharacterId, stat: 'ftp' | 'wprime' | 'sprint', bonusCoins: number) => {
        this.unlockAudio();
        this.applyTrainingReward(charId, stat, bonusCoins);
      },
      onTrainingTapSfx: () => {
        this.unlockAudio();
        this.audio.playCadenceStroke(true, 115);
      },
    });

    this.renderer.resize();
    window.addEventListener('resize', () => this.renderer.resize());
    this.bindKeyboard();
    this.bindFirstGestureAudioUnlock();
    this.registerWindowHandle();
  }

  private bindFirstGestureAudioUnlock(): void {
    const onFirstGesture = () => {
      this.unlockAudio();
      if (this.screen === 'title' && this.audio.getCurrentBgm() === 'none') {
        this.audio.playBgm('opening');
      }
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
  }

  public async init(): Promise<void> {
    this.save = await loadPlayerSave();
    this.audio.setMuted(this.save.muted);
    this.audio.playBgm('opening');
    this.route = getRouteById(this.save.selectedRouteId);
    this.road = buildRoadForRoute(this.route, this.save.selectedCharId);
    this.unsubAutoSave = bindAutoSave(() => this.save);
    this.syncPrevRenderState();
    this.refreshUi();

    // Fixed 60Hz physics loop with 50ms delta clamp + rAF render interpolation
    this.lastFrameMs = performance.now();
    this.accumulator = 0;
    const tick = (now: number) => {
      const fixedDt = TUNING_CONFIG.fixedDt;
      const maxFrameDt = TUNING_CONFIG.maxFrameDeltaSec;
      const rawDt = (now - this.lastFrameMs) / 1000;
      const frameDt = Math.min(maxFrameDt, Math.max(0, rawDt));
      this.lastFrameMs = now;
      this.accumulator += frameDt;

      let subSteps = 0;
      while (this.accumulator >= fixedDt && subSteps < 6) {
        this.capturePrevRenderState();
        this.step(fixedDt);
        this.accumulator -= fixedDt;
        subSteps++;
      }
      if (this.accumulator > fixedDt * 2) {
        this.accumulator = 0;
      }

      const alpha = Math.max(0, Math.min(1, this.accumulator / fixedDt));
      this.render(alpha);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private capturePrevRenderState(): void {
    this.prevPlayerZ = this.playerZ;
    this.prevPlayerX = this.playerX;
    this.prevSkyOffset = this.skyOffset;
    this.prevCameraPitch = this.cameraPitch;
    this.prevCameraRoll = this.cameraRoll;
    this.prevCadencePhase = this.cadencePhase;
    this.prevCameraSnap = this.cameraRig.snapshot();
    this.prevRiderVisualSnap = this.riderVisualRig.snapshot();
  }

  private syncPrevRenderState(): void {
    this.capturePrevRenderState();
  }

  public toggleDebug(open?: boolean): void {
    this.debugOpen = typeof open === 'boolean' ? open : !this.debugOpen;
    if (this.screen === 'playing') {
      this.ui.updateHud(this.buildHudSnapshot());
    }
  }

  public queueShift(action: GearShiftAction): void {
    if (this.screen !== 'playing') return;
    this.inputBuffer.push(action, TUNING_CONFIG.inputBufferMs);
  }

  private executeShift(action: GearShiftAction): boolean {
    const maxRear = TUNING_CONFIG.cassette.length - 1;
    let changed = false;
    let heavier = false;
    let isFront = false;

    if (action === 'rear_down') {
      if (this.drivetrain.rearIndex > 0) {
        this.drivetrain.rearIndex -= 1;
        changed = true;
        heavier = false;
      }
    } else if (action === 'rear_up') {
      if (this.drivetrain.rearIndex < maxRear) {
        this.drivetrain.rearIndex += 1;
        changed = true;
        heavier = true;
      }
    } else if (action === 'front_up') {
      if (this.drivetrain.frontIndex !== 1) {
        this.drivetrain.frontIndex = 1;
        changed = true;
        heavier = true;
        isFront = true;
      }
    } else if (action === 'front_down') {
      if (this.drivetrain.frontIndex !== 0) {
        this.drivetrain.frontIndex = 0;
        changed = true;
        heavier = false;
        isFront = true;
      }
    } else if (action === 'smart_down') {
      // Sequential easier shifting for touch '-' button
      if (this.drivetrain.frontIndex === 1 && this.drivetrain.rearIndex <= 2) {
        this.drivetrain.frontIndex = 0;
        this.drivetrain.rearIndex = Math.min(maxRear, this.drivetrain.rearIndex + 3);
        changed = true;
        heavier = false;
        isFront = true;
      } else if (this.drivetrain.rearIndex > 0) {
        this.drivetrain.rearIndex -= 1;
        changed = true;
        heavier = false;
      } else if (this.drivetrain.frontIndex === 1) {
        this.drivetrain.frontIndex = 0;
        changed = true;
        heavier = false;
        isFront = true;
      }
    } else if (action === 'smart_up') {
      // Sequential harder shifting for touch '+' button
      if (this.drivetrain.frontIndex === 0 && this.drivetrain.rearIndex >= maxRear - 2) {
        this.drivetrain.frontIndex = 1;
        this.drivetrain.rearIndex = Math.max(0, this.drivetrain.rearIndex - 3);
        changed = true;
        heavier = true;
        isFront = true;
      } else if (this.drivetrain.rearIndex < maxRear) {
        this.drivetrain.rearIndex += 1;
        changed = true;
        heavier = true;
      } else if (this.drivetrain.frontIndex === 0) {
        this.drivetrain.frontIndex = 1;
        changed = true;
        heavier = true;
        isFront = true;
      }
    }

    if (changed) {
      this.drivetrain.shiftCooldownSec = TUNING_CONFIG.shiftCooldownMs / 1000;
      const g = getGearMetrics(this.drivetrain.frontIndex, this.drivetrain.rearIndex);
      this.telemetry.frontTeeth = g.frontTeeth;
      this.telemetry.rearTeeth = g.rearTeeth;
      this.telemetry.gearRatio = g.ratio;
      this.telemetry.gearLabel = `${g.frontTeeth}x${g.rearTeeth}T`;
      this.audio.playGearShift(heavier, isFront);
      navigator.vibrate?.(10);
      this.ui.updateHud(this.buildHudSnapshot());
    }
    return changed;
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.unsubAutoSave?.();
    this.audio.dispose();
  }

  private unlockAudio(): void {
    void this.audio.unlockAndPreload();
  }

  private bindKeyboard(): void {
    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (down) this.unlockAudio();
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keyInput.left = down;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keyInput.right = down;
      if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space') {
        this.keyInput.sprint = down;
        if (this.screen === 'playing') e.preventDefault();
      }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        this.keyInput.coast = down;
        if (this.screen === 'playing') e.preventDefault();
      }
      // 50/34T x 11-34T Shifting (Q/E/R/F) & Active Supply Hotkeys (1 = 喝水, 2 = 吃能量膠)
      if (down && !e.repeat && this.screen === 'playing') {
        if (e.code === 'KeyQ') {
          e.preventDefault();
          this.queueShift('rear_down');
        } else if (e.code === 'KeyE') {
          e.preventDefault();
          this.queueShift('rear_up');
        } else if (e.code === 'KeyR') {
          e.preventDefault();
          this.queueShift('front_up');
        } else if (e.code === 'KeyF') {
          e.preventDefault();
          this.queueShift('front_down');
        } else if (e.code === 'Digit1' || e.code === 'Numpad1') {
          e.preventDefault();
          this.useWater();
        } else if (e.code === 'Digit2' || e.code === 'Numpad2') {
          e.preventDefault();
          this.useGel();
        } else if (e.code === 'F2' || e.code === 'Backquote') {
          e.preventDefault();
          this.toggleDebug();
        }
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyX') {
        this.keyInput.ultimate = down;
        if (down && this.screen === 'playing') {
          e.preventDefault();
          this.inputBuffer.push('ultimate', TUNING_CONFIG.inputBufferMs);
          this.triggerUltimate();
        }
      }
      if (down && (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW')) {
        if (this.screen === 'title' && this.modal === 'training') {
          e.preventDefault();
          if (!e.repeat) {
            this.ui.handleTrainingKeyTap();
          }
          return;
        }
      }
      if (down && !e.repeat && this.screen === 'victory') {
        if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'KeyC') {
          e.preventDefault();
          this.waveParade();
          return;
        }
      }
      if (down && (e.code === 'Enter' || e.code === 'Space')) {
        if (this.screen === 'title' && this.modal === 'none') {
          e.preventDefault();
          this.audio.playUiClick();
          this.startRace();
          return;
        }
        if (this.screen === 'victory') {
          e.preventDefault();
          if (this.paradeTime >= 0.4) {
            this.audio.playUiClick();
            this.enterPodium();
          }
          return;
        }
        if (this.screen === 'podium') {
          e.preventDefault();
          this.popChampagne();
          return;
        }
      }
      if (down && (e.code === 'KeyP' || e.code === 'Escape')) {
        if (this.screen === 'playing') this.pause();
        else if (this.screen === 'paused') this.resume();
        else if (this.screen === 'title' && this.modal !== 'none') {
          this.modal = 'none';
          this.refreshUi();
        }
      }
      if (down && e.code === 'KeyM') {
        const muted = this.audio.toggleMute();
        this.save.muted = muted;
        void persistPlayerSave(this.save);
        if (this.screen === 'playing') this.ui.updateHud(this.buildHudSnapshot());
        else this.refreshUi();
      }
    };
    window.addEventListener('keydown', (e) => onKey(e, true));
    window.addEventListener('keyup', (e) => onKey(e, false));
  }

  private pollGamepad(): InputState {
    const out: InputState = { left: false, right: false, sprint: false, coast: false, ultimate: false };
    const pads = navigator.getGamepads?.();
    if (!pads) return out;
    for (const pad of pads) {
      if (!pad) continue;
      if ((pad.axes[0] ?? 0) < -0.3 || pad.buttons[14]?.pressed) out.left = true;
      if ((pad.axes[0] ?? 0) > 0.3 || pad.buttons[15]?.pressed) out.right = true;
      if (pad.buttons[0]?.pressed || pad.buttons[7]?.pressed) out.sprint = true;
      if (pad.buttons[1]?.pressed || pad.buttons[6]?.pressed) out.coast = true;
      if (pad.buttons[2]?.pressed || pad.buttons[3]?.pressed || pad.buttons[5]?.pressed) out.ultimate = true;
    }
    return out;
  }

  private getEffectiveInput(): InputState {
    const gp = this.pollGamepad();
    return {
      left: this.keyInput.left || this.touchInput.left || gp.left,
      right: this.keyInput.right || this.touchInput.right || gp.right,
      sprint: this.keyInput.sprint || this.touchInput.sprint || gp.sprint,
      coast: this.keyInput.coast || this.touchInput.coast || gp.coast,
      ultimate: this.keyInput.ultimate || this.touchInput.ultimate || gp.ultimate,
    };
  }

  private computePlayerPhysicsProfile(): {
    baseFtpWatts: number;
    wPrimeMaxJ: number;
    riderWeightKg: number;
    bikeWeightKg: number;
    totalMassKg: number;
    effectiveCda: number;
    sprintMultiplier: number;
    supplyEfficiency: number;
    wheelRatchetTier: 1 | 2 | 3;
    wheelRatchetPitchHz: number;
    isAeroLegend: boolean;
  } {
    const char = getCharacterById(this.save.selectedCharId);
    const bike = getBikeById(this.save.selectedBikeId);
    const wheel = getWheelById(this.save.selectedWheelId);

    // Exact physics reflection of selected Taiwan bike (9.5 -> 7.8 -> 6.8 kg) & wheelset weight reduction
    const bikeWeightKg = Math.max(
      6.3,
      bike.bikeWeightKg - wheel.weightReductionKg,
    );
    // Preserve debug tuning panel offsets if the user manually adjusted mass/CdA sliders
    const debugMassDelta = TUNING_CONFIG.totalMassKg - DEFAULT_TUNING_CONFIG.totalMassKg;
    const debugCdaDelta = TUNING_CONFIG.cda - DEFAULT_TUNING_CONFIG.cda;

    const totalMassKg = Math.max(48, char.physics.weightKg + bikeWeightKg + debugMassDelta);
    // Exact aero drag reduction from selected bike (-8% / -11% / -16% / -18%) & wheelset (-3% / -6%)
    const effectiveCda = Math.max(
      0.18,
      char.physics.cda * (1 - bike.aeroDragReduction) * (1 - wheel.aeroDragReduction) + debugCdaDelta,
    );
    const boost = this.save.trainingBoosts?.[char.id];
    const ftpBonus = boost?.ftpBonus ?? 0;
    const wPrimeBonusKj = boost?.wPrimeBonusKj ?? 0;
    const sprintBonus = boost?.sprintBonus ?? 0;

    // Exact climbing/standing sprint burst bonus (+15% for Tier 3 climbing lightweight wheelset!)
    const sprintMultiplier = Number(
      ((char.physics.sprintMultiplier + sprintBonus) * (1 + wheel.sprintBurstBonus + bike.burstBonus)).toFixed(3),
    );

    return {
      baseFtpWatts: Math.round(char.physics.ftpWatts + ftpBonus),
      wPrimeMaxJ: Math.round((char.physics.wPrimeKj + wPrimeBonusKj) * 1000),
      riderWeightKg: char.physics.weightKg,
      bikeWeightKg,
      totalMassKg,
      effectiveCda,
      sprintMultiplier,
      supplyEfficiency: char.physics.supplyEfficiency,
      wheelRatchetTier: wheel.ratchetTier,
      wheelRatchetPitchHz: wheel.ratchetPitchHz,
      isAeroLegend: Boolean(bike.isAeroLegend),
    };
  }

  private applyTrainingReward(charId: CharacterId, stat: 'ftp' | 'wprime' | 'sprint', bonusCoins: number): void {
    if (!this.save.trainingBoosts) {
      this.save.trainingBoosts = {};
    }
    const cur = this.save.trainingBoosts[charId] ?? {
      ftpBonus: 0,
      wPrimeBonusKj: 0,
      sprintBonus: 0,
      sessionsCompleted: 0,
    };
    if (stat === 'ftp') {
      cur.ftpBonus = Math.min(30, cur.ftpBonus + 2);
    } else if (stat === 'wprime') {
      cur.wPrimeBonusKj = Number(Math.min(4.5, cur.wPrimeBonusKj + 0.3).toFixed(1));
    } else {
      cur.sprintBonus = Number(Math.min(0.35, cur.sprintBonus + 0.03).toFixed(2));
    }
    cur.sessionsCompleted += 1;
    this.save.trainingBoosts[charId] = cur;
    this.save.coins += bonusCoins;
    this.audio.playUpgrade();
    void persistPlayerSave(this.save);
  }

  private getActiveTrackSegmentSpan(z: number): TrackSegmentSpan | null {
    const spans = this.road.segmentSpans;
    if (!spans || spans.length === 0) return null;
    for (let i = 0; i < spans.length; i++) {
      if (z < spans[i].endZ) return spans[i];
    }
    return spans[spans.length - 1];
  }

  private computeRouteAltitudeM(route: RouteDef, progress: number): number {
    const p = Math.max(0, Math.min(1, progress));
    if (route.id === 'wuling_west') {
      // Authentic 西進武嶺 elevation milestones aligned to 4 segments (0.9 + 0.9 + 0.8 + 0.6 = 3.2 km):
      // 埔里 450m (0%) -> 霧社 1148m (28.1%) -> 清境 1750m (56.25%) -> 鳶峰 2756m (81.25%) -> 武嶺 3275m (100%)
      const knots: Array<[number, number]> = [
        [0, route.elevationStartM],
        [0.281, 1148],
        [0.5625, 1750],
        [0.8125, 2756],
        [1.0, route.elevationPeakM],
      ];
      for (let i = 0; i < knots.length - 1; i++) {
        const [p0, e0] = knots[i];
        const [p1, e1] = knots[i + 1];
        if (p <= p1) {
          const t = (p - p0) / Math.max(0.0001, p1 - p0);
          return e0 + (e1 - e0) * t;
        }
      }
      return route.elevationPeakM;
    }
    return route.elevationStartM + (route.elevationPeakM - route.elevationStartM) * p;
  }

  public useWater(): boolean {
    if (this.screen !== 'playing' || this.waterCooldownSec > 0) return false;
    const profile = this.computePlayerPhysicsProfile();
    const gain = applySupplyRefuel(this.physiology, 'water', profile.supplyEfficiency);
    this.stamina = this.physiology.staminaGreen;
    this.waterCooldownSec = TUNING_CONFIG.waterCooldownSec;
    this.secondaryPickup = this.activePickup;
    this.activePickup = 'water';
    this.pickupDisplayTimer = 4.2;
    this.pickupSparkleTimer = 0.75;
    this.pickupSparkleColor = '#38bdf8';
    this.audio.playPickup('water');
    this.addCallout(`💧 Nice! +體力 ${gain.greenGain}%・抗阻+${gain.yellowGain}%`, '#38bdf8', 0.5, 0.58);
    navigator.vibrate?.(12);
    this.ui.updateHud(this.buildHudSnapshot());
    return true;
  }

  public useGel(): boolean {
    if (this.screen !== 'playing' || this.gelCooldownSec > 0) return false;
    const profile = this.computePlayerPhysicsProfile();
    const gain = applySupplyRefuel(this.physiology, 'gel', profile.supplyEfficiency);
    this.stamina = this.physiology.staminaGreen;
    this.boostTimer = Math.max(this.boostTimer, 2.4 * profile.supplyEfficiency);
    this.gelCooldownSec = TUNING_CONFIG.gelCooldownSec;
    this.secondaryPickup = this.activePickup;
    this.activePickup = 'gel';
    this.pickupDisplayTimer = 4.2;
    this.pickupSparkleTimer = 0.75;
    this.pickupSparkleColor = '#a3e635';
    this.audio.playPickup('gel');
    this.addCallout(`⚡ Nice! +體力 ${gain.greenGain}%・W'+${gain.wPrimeGainKj}kJ`, '#a3e635', 0.5, 0.58);
    navigator.vibrate?.(16);
    this.ui.updateHud(this.buildHudSnapshot());
    return true;
  }

  public setCoasting(coasting: boolean): void {
    this.keyInput.coast = coasting;
  }

  private buyUpgrade(kind: 'frame' | 'wheel'): void {
    this.unlockAudio();
    if (kind === 'frame') {
      const next = FRAME_UPGRADES[this.save.frameLevel + 1];
      if (!next || this.save.coins < next.cost) return;
      this.save.coins -= next.cost;
      this.save.frameLevel += 1;
    } else {
      const next = WHEEL_UPGRADES[this.save.wheelLevel + 1];
      if (!next || this.save.coins < next.cost) return;
      this.save.coins -= next.cost;
      this.save.wheelLevel += 1;
    }
    this.audio.playUpgrade();
    void persistPlayerSave(this.save);
    this.refreshUi();
  }

  private selectOrBuyBike(bikeId: string): void {
    this.unlockAudio();
    const bike = BIKE_CATALOG.find((b) => b.id === bikeId);
    if (!bike) return;
    if (this.save.ownedBikeIds.includes(bike.id)) {
      this.save.selectedBikeId = bike.id;
      this.save.frameLevel = Math.min(FRAME_UPGRADES.length - 1, bike.tier === 4 ? 5 : bike.tier === 3 ? 4 : bike.tier === 2 ? 2 : 0);
      this.audio.playCarbonSnap();
    } else {
      if (this.save.coins < bike.cost) return;
      this.save.coins -= bike.cost;
      this.save.ownedBikeIds.push(bike.id);
      this.save.selectedBikeId = bike.id;
      this.save.frameLevel = Math.min(FRAME_UPGRADES.length - 1, bike.tier === 4 ? 5 : bike.tier === 3 ? 4 : bike.tier === 2 ? 2 : 0);
      this.audio.playCarbonSnap();
      this.audio.playUpgrade();
    }
    this.ui.triggerGarageEquipBounce('frame');
    void persistPlayerSave(this.save);
    this.refreshUi();
  }

  private selectOrBuyWheel(wheelId: string): void {
    this.unlockAudio();
    const wheel = WHEEL_CATALOG.find((w) => w.id === wheelId);
    if (!wheel) return;
    if (this.save.ownedWheelIds.includes(wheel.id)) {
      this.save.selectedWheelId = wheel.id;
      this.save.wheelLevel = Math.min(WHEEL_UPGRADES.length - 1, wheel.tier === 3 ? 4 : wheel.tier === 2 ? 2 : 0);
      this.audio.playDerailleurClick(true);
      this.audio.previewFreehubRatchet(wheel.ratchetTier, wheel.ratchetPitchHz);
    } else {
      if (this.save.coins < wheel.cost) return;
      this.save.coins -= wheel.cost;
      this.save.ownedWheelIds.push(wheel.id);
      this.save.selectedWheelId = wheel.id;
      this.save.wheelLevel = Math.min(WHEEL_UPGRADES.length - 1, wheel.tier === 3 ? 4 : wheel.tier === 2 ? 2 : 0);
      this.audio.playUpgrade();
      this.audio.previewFreehubRatchet(wheel.ratchetTier, wheel.ratchetPitchHz);
    }
    this.ui.triggerGarageEquipBounce('wheel');
    void persistPlayerSave(this.save);
    this.refreshUi();
  }

  private selectPaintColor(colorId: PaintColorId): void {
    this.unlockAudio();
    this.save.paintColorId = colorId;
    this.audio.playPaintSpray();
    this.ui.triggerGarageEquipBounce('paint');
    void persistPlayerSave(this.save);
    this.refreshUi();
  }

  private selectOrBuyPaintFinish(finishId: PaintFinishId): void {
    this.unlockAudio();
    const finish = PAINT_FINISHES.find((f) => f.id === finishId);
    if (!finish) return;
    if (this.save.ownedFinishes.includes(finish.id)) {
      this.save.paintFinishId = finish.id;
      this.audio.playPaintSpray();
    } else {
      if (this.save.coins < finish.cost) return;
      this.save.coins -= finish.cost;
      this.save.ownedFinishes.push(finish.id);
      this.save.paintFinishId = finish.id;
      this.audio.playCarbonSnap();
      this.audio.playUpgrade();
    }
    this.ui.triggerGarageEquipBounce('paint');
    void persistPlayerSave(this.save);
    this.refreshUi();
  }

  private selectOrBuyPaintPattern(patternId: PaintPatternId): void {
    this.unlockAudio();
    const pat = PAINT_PATTERNS.find((p) => p.id === patternId);
    if (!pat) return;
    if (this.save.ownedPatterns.includes(pat.id)) {
      this.save.paintPatternId = pat.id;
      this.audio.playPaintSpray();
    } else {
      if (this.save.coins < pat.cost) return;
      this.save.coins -= pat.cost;
      this.save.ownedPatterns.push(pat.id);
      this.save.paintPatternId = pat.id;
      this.audio.playPaintSpray();
      this.audio.playUpgrade();
    }
    this.ui.triggerGarageEquipBounce('paint');
    void persistPlayerSave(this.save);
    this.refreshUi();
  }

  private selectOrBuySticker(slot: StickerSlotId, stickerId: StickerId): void {
    this.unlockAudio();
    const cur = this.save.bikeStickers[slot] ?? { stickerId: 'none', scale: 'md', flipX: false };
    if (stickerId === 'none') {
      this.save.bikeStickers[slot] = { ...cur, stickerId: 'none' };
      this.audio.playStickerApply(true);
      this.ui.triggerGarageEquipBounce('sticker');
      void persistPlayerSave(this.save);
      this.refreshUi();
      return;
    }
    const def = STICKER_CATALOG.find((s) => s.id === stickerId);
    if (!def) return;
    if (this.save.ownedStickers.includes(def.id)) {
      this.save.bikeStickers[slot] = { ...cur, stickerId: def.id };
      this.audio.playStickerApply(false);
    } else {
      if (this.save.coins < def.cost) return;
      this.save.coins -= def.cost;
      this.save.ownedStickers.push(def.id);
      this.save.bikeStickers[slot] = { ...cur, stickerId: def.id };
      this.audio.playStickerApply(false);
      this.audio.playUpgrade();
    }
    this.ui.triggerGarageEquipBounce('sticker');
    void persistPlayerSave(this.save);
    this.refreshUi();
  }

  private updateStickerTransform(slot: StickerSlotId, patch: { scale?: StickerScaleId; flipX?: boolean }): void {
    this.unlockAudio();
    const cur = this.save.bikeStickers[slot] ?? { stickerId: 'none', scale: 'md', flipX: false };
    this.save.bikeStickers[slot] = {
      ...cur,
      ...(patch.scale !== undefined ? { scale: patch.scale } : {}),
      ...(patch.flipX !== undefined ? { flipX: patch.flipX } : {}),
    };
    this.audio.playStickerApply(false);
    this.ui.triggerGarageEquipBounce('sticker');
    void persistPlayerSave(this.save);
    this.refreshUi();
  }

  private computeRiderMood(): RiderMood {
    const wPrimeFrac = this.physiology.wPrimeJ / Math.max(1, this.physiology.wPrimeMaxJ);
    if (this.physiology.bonking || this.physiology.staminaGreen < 24 || wPrimeFrac < 0.16) {
      return 'bonk';
    }
    if (this.ultimateTimer > 0 || this.sprinting || this.riderVisualRig.snapshot().standingBlend > 0.45) {
      return 'sprint';
    }
    if (this.playerDraft.isDrafting) {
      return 'draft';
    }
    return 'normal';
  }

  public startRace(routeId?: string): void {
    if (routeId) {
      this.save.selectedRouteId = routeId;
      this.route = getRouteById(routeId);
    } else {
      this.route = getRouteById(this.save.selectedRouteId);
    }
    this.road = buildRoadForRoute(this.route, this.save.selectedCharId, this.selectedLaps);
    this.screen = 'playing';
    this.modal = 'none';
    this.currentLap = 1;
    this.lapStartTimeSec = 0;
    this.lastLapTimeSec = null;
    this.playerZ = 0;
    this.playerX = 0;
    // Start rolling smoothly at ~30 km/h in 50x17T (or 34x19T on steep Wuling/Fengguizui starts)
    const isSteepStart = this.route.steepness >= 1.2;
    this.drivetrain = {
      frontIndex: isSteepStart ? 0 : 1,
      rearIndex: isSteepStart ? 5 : 6,
      shiftCooldownSec: 0,
    };
    this.inputBuffer.clear();
    const profile = this.computePlayerPhysicsProfile();
    this.baseFtpWatts = profile.baseFtpWatts;
    this.hypoxiaFactor = 1.0;
    this.triggeredMilestones.clear();
    this.physiology = createPhysiologyState(profile.baseFtpWatts, profile.wPrimeMaxJ);
    this.stamina = 100;
    this.wasBonking = false;
    this.playerDraft = { ...DEFAULT_DRAFT_STATE };
    this.supertuckActive = false;
    this.wasSupertuck = false;
    this.coasting = false;
    this.waterCooldownSec = 0;
    this.gelCooldownSec = 0;

    const initSpeedMs = isSteepStart ? 6.0 : 8.8;
    this.speed = initSpeedMs * TUNING_CONFIG.worldUnitsPerMeter;
    const initGear = getGearMetrics(this.drivetrain.frontIndex, this.drivetrain.rearIndex);
    this.telemetry = {
      speedMs: initSpeedMs,
      speedKmh: initSpeedMs * 3.6,
      powerWatts: Math.round(profile.baseFtpWatts * 0.9),
      cadenceRpm: Math.round((initSpeedMs * 60) / initGear.developmentM),
      cadenceZone: 'sweet',
      cadenceZoneLabel: '甜蜜點 100%',
      cadenceEfficiency: 1,
      fatigueMultiplier: 1,
      airDensityRho: computeAirDensity(this.route.baseElevationM),
      altitudeM: this.route.baseElevationM,
      realGradePct: 0,
      aeroPowerW: 120,
      rollingPowerW: 30,
      gravityPowerW: 0,
      draftSavedWatts: 0,
      supertuckActive: false,
      frontTeeth: initGear.frontTeeth,
      rearTeeth: initGear.rearTeeth,
      gearRatio: initGear.ratio,
      gearLabel: `${initGear.frontTeeth}x${initGear.rearTeeth}T`,
      shiftRecommendation: 'none',
      shiftHintText: '',
    };
    this.sprinting = false;
    this.wasSprinting = false;
    this.ambientTempC = computeAmbientTempC(this.route.elevationStartM, false);
    this.coldIdleSec = 0;
    this.coldStress = 0;
    this.coldWarningActive = false;
    this.raceTime = 0;
    this.topSpeedKmh = 0;
    this.hitFlashTimer = 0;
    this.shakeTimer = 0;
    this.boostTimer = 0;
    this.ultimateGauge = 25;
    this.ultimateTimer = 0;
    this.ultimateDurationSec = ULTIMATE_DURATION_SEC;
    this.ultimateElapsedSec = 0;
    this.ultimateReadyNotified = false;
    this.activePickup = null;
    this.secondaryPickup = null;
    this.pickupDisplayTimer = 0;
    this.smashedDebris = [];
    this.paradeTime = 0;
    this.podiumTime = 0;
    this.podiumAutoPopped = false;
    this.podiumPopCount = 0;
    this.lastCadenceStrokeIndex = 0;
    this.cameraPitch = 0;
    this.cameraRoll = 0;
    this.steerAngularVel = 0;
    const startFov = Math.max(58, Math.min(76, 58 + ((initSpeedMs * 3.6 - 14) / 48) * 18));
    this.cameraRig.reset(0, startFov);
    this.riderVisualRig.reset();
    this.callouts = [];
    this.shuisheSprint = {
      phase: 'idle',
      activeLap: 0,
      completedLaps: new Set<number>(),
      startTimeSec: 0,
      elapsedSec: 0,
      progressFrac: 0,
      peakSpeedKmh: 0,
      speedSumKmh: 0,
      speedSamples: 0,
      resultTimer: 0,
      lastResult: null,
      bestThisRace: null,
    };
    this.playerBubble = '出發囉！中部獨行俠向前衝！';
    this.playerBubbleTimer = 2.4;
    this.animeCutIn = null;
    this.cutInCooldown = 0.2;
    this.photoCheckInFx = null;
    this.checkedPhotoSpotIds.clear();
    this.photoCoinsEarnedThisRace = 0;
    this.pickupSparkleTimer = 0;
    const firstSeg = this.route.segments[0];
    const initWindMs = firstSeg ? firstSeg.wind_mps : this.route.windStrength * 3.5;
    this.weather = {
      isRaining: firstSeg?.event === 'wet_asphalt_day_1',
      rainIntensity: firstSeg?.event === 'wet_asphalt_day_1' ? 0.6 : 0,
      windForce: 0,
      headwind: Math.max(-1.2, Math.min(1.2, initWindMs / Math.max(1, TUNING_CONFIG.headwindMaxMs))),
      windMs: initWindMs,
      nightFactor: this.route.isNight ? 1 : 0,
      timeOfDay: this.route.isNight
        ? 0.9
        : this.route.id === 'taipei_kaohsiung_360' || this.route.id === 'four_extremes_620'
          ? 0.06
          : this.route.id === 'sun_moon_lake'
            ? 0.12
            : 0.28,
      headlightOn: this.route.isNight,
      phaseLabel: firstSeg ? `段1・${firstSeg.label}` : '',
      stormBannerShown: false,
    };
    this.accumulator = 0;
    this.syncPrevRenderState();
    const startMsg = `🚴 ${this.route.name}（實距 ${this.route.realDistanceKm}km｜壓縮 ${this.route.compressionRatio}）開賽！第 1 段：${firstSeg?.label ?? '出發'}`;
    this.showBanner(startMsg, 3.0);
    const bgmSlot = this.route.category === 'alpine' || this.route.category === 'annual' ? 'alpine' : 'ride';
    this.audio.playBgm(bgmSlot);
    this.audio.startRideAmbience();
    this.refreshUi();
  }

  public triggerUltimate(): void {
    if (this.screen !== 'playing') return;
    if (this.ultimateGauge < 100 || this.ultimateTimer > 0) return;

    const char = getCharacterById(this.save.selectedCharId);
    const ult = char.ultimate;
    this.ultimateGauge = 0;
    this.ultimateReadyNotified = false;
    this.ultimateDurationSec = ult.durationSec;
    this.ultimateTimer = ult.durationSec;
    this.ultimateElapsedSec = 0;

    // Instant character-specific physiology recovery (Qi gets massive Green + W' + Blue Ceiling restoration!)
    this.physiology.fatigueCeiling = Math.min(100, this.physiology.fatigueCeiling + ult.fatigueCeilingBoost);
    this.physiology.staminaGreen = Math.min(100, this.physiology.staminaGreen + ult.instantGreenHeal);
    this.physiology.resistanceYellow = this.physiology.fatigueCeiling;
    this.physiology.wPrimeJ = Math.min(
      this.physiology.wPrimeMaxJ,
      this.physiology.wPrimeJ + this.physiology.wPrimeMaxJ * ult.instantWPrimePct,
    );
    this.physiology.bonking = false;
    this.stamina = this.physiology.staminaGreen;

    // Instant speed surge (Qiu sonic boom / Jiji thunder burst / etc.)
    if (ult.instantSpeedBoostMs > 0) {
      const nextMs = Math.min(
        TUNING_CONFIG.maxSpeedMs + ult.speedCapBonusMs,
        this.speed / TUNING_CONFIG.worldUnitsPerMeter + ult.instantSpeedBoostMs,
      );
      this.speed = nextMs * TUNING_CONFIG.worldUnitsPerMeter;
    }

    // Sonic boom (Qiu) & Thunder shockwave (Jiji) blast nearby traffic cones & push nearby rivals aside!
    if (char.id === 'qiu' || char.id === 'jiji') {
      const blastRangeZ = char.id === 'qiu' ? 950 : 750;
      for (const item of this.road.items) {
        if (item.collected || item.kind !== 'cone') continue;
        const dz = item.z - this.playerZ;
        if (dz > -120 && dz < blastRangeZ) {
          item.collected = true;
          const sideDir = item.offsetX >= this.playerX ? 1 : -1;
          this.smashedDebris.push({
            x: 0.5 + (item.offsetX - this.playerX) * 0.35,
            y: 0.72,
            vx: sideDir * (0.75 + Math.random() * 0.4),
            vy: -(0.85 + Math.random() * 0.35),
            rot: 0,
            vrot: sideDir * (14 + Math.random() * 6),
            scale: 1,
            life: 0.9,
            maxLife: 0.9,
          });
          this.save.coins += 10;
        }
      }
      for (const npc of this.road.npcs) {
        const dz = npc.z - this.playerZ;
        if (Math.abs(dz) < 420 && Math.abs(npc.offsetX - this.playerX) < 0.65) {
          const pushDir = npc.offsetX >= this.playerX ? 1 : -1;
          npc.offsetX = Math.max(-1.0, Math.min(1.0, npc.offsetX + pushDir * 0.32));
          npc.targetOffsetX = npc.offsetX;
        }
      }
    }

    this.shakeTimer = Math.max(this.shakeTimer, char.id === 'jiji' ? 0.55 : char.id === 'qiu' ? 0.45 : 0.38);

    this.animeCutIn = {
      text: ult.name,
      subText: `${char.name}：「${ult.quote}」`,
      timer: 2.25,
      maxTimer: 2.25,
      color: ult.primaryColor,
      secondaryColor: ult.secondaryColor,
      vfxStyle: ult.vfxStyle,
      charId: char.id,
      effectTag: ult.effectSummary,
      isUltimate: true,
    };
    this.cutInCooldown = 4.2;
    this.playerBubble = ult.quote;
    this.playerBubbleExpr = 'fire';
    this.playerBubbleTimer = 3.0;
    this.showBanner(`⚡ ${ult.quote}【${ult.name}】— ${ult.effectSummary}`, 3.2);
    this.addCallout(`🔥 ${ult.sfxTag}`, ult.secondaryColor, 0.5, 0.45);
    if (char.id === 'qi') {
      this.addCallout(`✨ 台灣魂補滿！耐力+${ult.instantGreenHeal}%・W'+${Math.round(ult.instantWPrimePct * 100)}%・持續 ${ult.durationSec}s`, '#4ade80', 0.5, 0.54);
    } else if (char.id === 'qiu') {
      this.addCallout('💨 破風全開！音爆衝擊波 CdA -64%！', '#38bdf8', 0.5, 0.54);
    } else if (char.id === 'jiji') {
      this.addCallout('⚡ 雷霆重踩！鎖定千瓦・無視坡度！', '#facc15', 0.5, 0.54);
    } else if (char.id === 'kun') {
      this.addCallout('🪽 這條山路我做主！反重力直衝雲端！', '#34d399', 0.5, 0.54);
    } else if (char.id === 'lin') {
      this.addCallout('💨 切風衝頭前！風阻 -58% 全速突破！', '#60a5fa', 0.5, 0.54);
    } else if (char.id === 'su') {
      this.addCallout('🔥 鬥陣飛起來！高迴轉反重力助推！', '#fdba74', 0.5, 0.54);
    }
    this.audio.playUltimateBurst(char.id);
    this.audio.playCharacterUltimateVoice(char.id, ult.voiceLine);
    navigator.vibrate?.([30, 25, 45]);
    this.ui.updateHud(this.buildHudSnapshot());
  }

  private addUltimateCharge(amount: number): void {
    if (this.ultimateTimer > 0) return;
    const prev = this.ultimateGauge;
    this.ultimateGauge = Math.min(100, this.ultimateGauge + amount);
    if (prev < 100 && this.ultimateGauge >= 100 && !this.ultimateReadyNotified) {
      this.ultimateReadyNotified = true;
      this.audio.playUltimateReady();
      this.addCallout('⚡ 極限必殺技蓄滿！按 Shift / X 發動！', '#ffd426', 0.5, 0.5);
    }
  }

  public pause(): void {
    if (this.screen !== 'playing') return;
    this.screen = 'paused';
    this.audio.stopRideAmbience();
    this.refreshUi();
  }

  public resume(): void {
    if (this.screen !== 'paused') return;
    this.screen = 'playing';
    this.audio.startRideAmbience();
    this.refreshUi();
  }

  private showBanner(text: string, durationSec: number): void {
    this.bannerText = text;
    this.bannerTimer = durationSec;
  }

  private addCallout(text: string, color: string, x = 0.5, y = 0.62): void {
    this.callouts.push({ text, color, x, y, life: 1.15, maxLife: 1.15 });
  }

  private triggerCutIn(text: string, subText: string, color: string, duration = 1.35): void {
    this.animeCutIn = { text, subText, timer: duration, maxTimer: duration, color };
    this.cutInCooldown = 6.2;
  }

  public step(dt: number): void {
    // Live highway demo behind Title / Menus
    if (this.screen === 'title') {
      const demoSpeed = 3600;
      const prevX = this.playerX;
      this.playerZ = (this.playerZ + demoSpeed * dt) % Math.max(1000, this.road.trackLength - 4000);
      const seg = this.getCurrentSegment();
      this.skyOffset += seg.curve * 0.0005 * (demoSpeed / 4000);
      const targetPitch = Math.max(-0.05, Math.min(0.11, seg.grade * 0.008));
      this.cameraPitch += (targetPitch - this.cameraPitch) * Math.min(1, dt * 3.5);
      this.cadencePhase += dt * 7;
      this.playerX = Math.sin(this.playerZ * 0.00018) * 0.35;
      const demoVelX = (this.playerX - prevX) / Math.max(0.001, dt);
      this.riderVisualRig.step({
        dt,
        steerAngularVel: demoVelX * 0.9,
        powerWatts: 200,
        ftpWatts: 270,
        isDrafting: false,
        coasting: false,
        supertuckActive: false,
        ultimateActive: false,
        isParade: false,
      });
      this.cameraRig.step({
        dt,
        playerX: this.playerX,
        steerAngularVel: demoVelX,
        roadCurve: seg.curve,
        roadGrade: seg.grade,
        speedKmh: 28,
        standingBlend: 0,
        sprinting: false,
        boostActive: false,
        ultimateActive: false,
        hitFlashTimer: 0,
        shakeTimer: 0,
        cadencePhase: this.cadencePhase,
        wPrimeFrac: 1,
        isPlaying: false,
        isParade: false,
      });
      return;
    }

    if (this.screen === 'paused') return;

    // Victory Celebration Parade: slow joyous cruise through quaint Taiwanese town square, then transition to Podium!
    if (this.screen === 'victory') {
      this.paradeTime += dt;
      const paradeSpeed = 1280; // leisurely ~14 km/h celebratory cruise
      const paradeLen = Math.max(4000, this.renderer.getParadeTrackLength());
      this.paradeZ = (this.paradeZ + paradeSpeed * dt) % paradeLen;
      this.renderer.stepParade(dt, this.paradeZ);

      // Gentle player steering to cruise closer to cheering left/right fans, auto-centering when idle
      const input = this.getEffectiveInput();
      const steerDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (steerDir !== 0) {
        this.playerX = Math.max(-0.55, Math.min(0.55, this.playerX + steerDir * dt * 0.72));
      } else {
        this.playerX += (0 - this.playerX) * Math.min(1, dt * 1.8);
      }
      this.cameraPitch += (0 - this.cameraPitch) * Math.min(1, dt * 3);
      this.cadencePhase += dt * 4.6;

      if (this.paradeWaveTimer > 0) {
        this.paradeWaveTimer = Math.max(0, this.paradeWaveTimer - dt);
      }
      this.paradeCheerCooldown -= dt;
      if (this.paradeCheerCooldown <= 0) {
        this.paradeCheerCooldown = 3.2;
        this.audio.playParadeCheerBurst(false);
      }

      this.riderVisualRig.step({
        dt,
        steerAngularVel: steerDir * 0.35,
        powerWatts: 110,
        ftpWatts: 270,
        isDrafting: false,
        coasting: false,
        supertuckActive: false,
        ultimateActive: false,
        isParade: true,
      });
      this.cameraRig.step({
        dt,
        playerX: this.playerX,
        steerAngularVel: steerDir * 0.25,
        roadCurve: 0,
        roadGrade: 0,
        speedKmh: 14,
        standingBlend: 0,
        sprinting: false,
        boostActive: false,
        ultimateActive: false,
        hitFlashTimer: 0,
        shakeTimer: 0,
        cadencePhase: this.cadencePhase,
        wPrimeFrac: 1,
        isPlaying: false,
        isParade: true,
      });
      this.ui.updateParadeProgress(this.paradeTime / PARADE_DURATION_SEC);
      if (this.paradeTime >= PARADE_DURATION_SEC) {
        this.enterPodium();
      }
      return;
    }

    // Podium Ceremony & Champagne Celebration Scene
    if (this.screen === 'podium') {
      this.podiumTime += dt;
      this.renderer.stepPodium(dt);
      if (!this.podiumAutoPopped && this.podiumTime >= 0.55) {
        this.podiumAutoPopped = true;
        this.popChampagne();
      }
      return;
    }

    // Active racing simulation (fixed 60Hz timestep)
    this.raceTime += dt;
    this.inputBuffer.tick(dt);
    if (this.drivetrain.shiftCooldownSec > 0) {
      this.drivetrain.shiftCooldownSec = Math.max(0, this.drivetrain.shiftCooldownSec - dt);
    }

    // Consume buffered gear shift commands when derailleur cooldown is clear
    if (this.drivetrain.shiftCooldownSec <= 0) {
      const nextShift = this.inputBuffer.consumeFirst((k) => k !== 'ultimate');
      if (nextShift && nextShift !== 'ultimate') {
        this.executeShift(nextShift);
      }
    }

    const char = getCharacterById(this.save.selectedCharId);
    const frame = FRAME_UPGRADES[this.save.frameLevel] ?? FRAME_UPGRADES[0];
    const wheel = WHEEL_UPGRADES[this.save.wheelLevel] ?? WHEEL_UPGRADES[0];
    const profile = this.computePlayerPhysicsProfile();
    const input = this.getEffectiveInput();
    const seg = this.getCurrentSegment();
    const progress = Math.max(0, Math.min(1, this.playerZ / Math.max(1, this.road.trackLength)));
    const altitudeM = this.computeRouteAltitudeM(this.route, progress);

    // Smooth camera pitch / horizon tilt on climbs and descents
    const targetPitch = Math.max(-0.065, Math.min(0.14, seg.grade * 0.0095));
    this.cameraPitch += (targetPitch - this.cameraPitch) * Math.min(1, dt * 4.5);

    // Buffered / gamepad ultimate trigger
    if (this.ultimateGauge >= 100 && this.ultimateTimer <= 0) {
      const bufferedUlt = this.inputBuffer.consumeFirst((k) => k === 'ultimate');
      if (bufferedUlt || input.ultimate) {
        this.triggerUltimate();
      }
    }

    // Effective character + garage modifiers (mass & CdA are now exact physical inputs!)
    const climbFactor = 1.0; // Real rider+bike weight in Martin (1998) gravity handles climbing natively!
    const aeroFactor = 1.0;  // Real character+wheel CdA handles aero drag natively!
    const drainReduce = Math.max(0.62, 1 - frame.staminaEfficiency - wheel.staminaEfficiency);

    // Helper for one-shot route milestone banners
    const fireMilestone = (key: string, text: string, duration = 3.2, isStorm = false) => {
      if (this.triggeredMilestones.has(key)) return;
      this.triggeredMilestones.add(key);
      this.showBanner(text, duration);
      if (isStorm) this.audio.playStormAlert();
    };

    // Active JSON TrackSegmentSpec lookup
    const activeSpan = this.getActiveTrackSegmentSpan(this.playerZ);
    const activeSpec = activeSpan?.spec ?? this.route.segments[0];
    const activeEvent = activeSpec?.event ?? null;

    // High-altitude hypoxia (>2300m or in hypoxia_ftp_drop / cold_headwind_boss on 西進武嶺)
    const ultActive = this.ultimateTimer > 0;
    const ult = char.ultimate;
    const inHypoxiaSegment =
      activeEvent === 'hypoxia_ftp_drop' || activeEvent === 'cold_headwind_boss';
    const effectiveHypoxiaAltM = inHypoxiaSegment ? Math.max(2550, altitudeM) : altitudeM;
    const rawHypoxia =
      this.route.hasHypoxia || inHypoxiaSegment ? computeHypoxiaFtpFactor(effectiveHypoxiaAltM) : 1.0;
    this.hypoxiaFactor = ultActive && ult.hypoxiaImmune ? 1.0 : rawHypoxia;
    const effectiveFtpWatts = Math.round(profile.baseFtpWatts * this.hypoxiaFactor);
    this.physiology.ftpWatts = effectiveFtpWatts;

    // Ambient temperature (~20°C at 450m base -> ~3°C at 3275m Wuling summit) & Wuling elevation sign milestones
    this.ambientTempC = computeAmbientTempC(altitudeM, this.weather.isRaining);
    if (this.route.sceneryStyle === 'wuling') {
      if (altitudeM >= 1500 && !this.triggeredMilestones.has('wuling_elev_1500')) {
        this.triggeredMilestones.add('wuling_elev_1500');
        this.addCallout('🪧 標高 1500m・進入台灣鐵杉林帶！', '#86efac', 0.5, 0.44);
      }
      if (altitudeM >= 2000 && !this.triggeredMilestones.has('wuling_elev_2000')) {
        this.triggeredMilestones.add('wuling_elev_2000');
        this.addCallout(`☁️ 標高 2000m 翠峰！高山雲海湧現・${this.ambientTempC.toFixed(1)}°C`, '#bae6fd', 0.5, 0.44);
      }
      if (altitudeM >= 2756 && !this.triggeredMilestones.has('wuling_elev_2756')) {
        this.triggeredMilestones.add('wuling_elev_2756');
        this.addCallout('🏔️ 標高 2756m 鳶峰！玉山箭竹草原＆高山杜鵑', '#f9a8d4', 0.5, 0.44);
      }
      if (altitudeM >= 3070 && !this.triggeredMilestones.has('wuling_elev_3070')) {
        this.triggeredMilestones.add('wuling_elev_3070');
        this.addCallout(`❄️ 標高 3070m 昆陽！${this.ambientTempC.toFixed(1)}°C 低溫極限・衝向 3275m！`, '#7dd3fc', 0.5, 0.44);
      }
    }

    // Segment-driven Wind (wind_mps), Stamina Modifiers, Dynamic Day/Night, Headlights & 32 Segment Events
    let phaseStaminaMult = 1.0;
    let segmentUltChargeMult = 1.0;
    let windMs = activeSpec ? activeSpec.wind_mps : this.route.windStrength * 3.5;
    let targetNight = this.route.isNight ? 1 : 0;
    let targetTimeOfDay = this.route.isNight ? 0.9 : 0.34;
    if (this.route.sceneryStyle === 'sun_moon_lake') {
      // Iconic Sun Moon Lake light progression per lap:
      // 0.00-0.25 Morning Mist (0.11 -> 0.24) -> 0.25-0.65 Sunny Noon (0.24 -> 0.48) -> 0.65-1.00 Golden Sunset (0.48 -> 0.72)
      const lapPct = this.road.lapLength > 0 ? (this.playerZ % this.road.lapLength) / this.road.lapLength : progress;
      if (lapPct < 0.25) {
        targetTimeOfDay = 0.11 + (lapPct / 0.25) * 0.14;
      } else if (lapPct < 0.65) {
        targetTimeOfDay = 0.25 + ((lapPct - 0.25) / 0.4) * 0.23;
      } else {
        targetTimeOfDay = 0.48 + ((lapPct - 0.65) / 0.35) * 0.24;
      }
    }
    let forceRain = false;
    let windForceTarget = 0;
    let phaseLabel = activeSpec
      ? `段${activeSpec.order}・${activeSpec.label}`
      : '';

    const inStormZone =
      this.road.stormStartZ > 0 &&
      this.playerZ >= this.road.stormStartZ &&
      this.playerZ <= this.road.stormEndZ;
    const isCoastal =
      this.route.sceneryStyle === 'coast_west' || this.route.sceneryStyle === 'coast_north';

    // Fire one-shot Traditional Chinese (zh-TW) segment event banner & apply continuous segment gameplay effects
    if (activeSpan && activeSpec) {
      const segKey = `seg_${activeSpan.lapIndex}_${activeSpec.order}_${activeSpec.event}`;
      const slopeTag = `${activeSpec.slope_pct >= 0 ? '+' : ''}${activeSpec.slope_pct.toFixed(1)}%`;
      const windTag =
        activeSpec.wind_mps < -0.1
          ? `順風 ${activeSpec.wind_mps.toFixed(1)} m/s`
          : activeSpec.wind_mps > 0.1
            ? `逆風 +${activeSpec.wind_mps.toFixed(1)} m/s`
            : '平穩無風';

      switch (activeSpec.event) {
        case 'tutorial_cadence':
          fireMilestone(segKey, `🚴 【${activeSpec.label}】維持 85–95 RPM 甜蜜點迴轉速，穩定輸出暖身！`, 3.2);
          if (this.telemetry.cadenceZone === 'sweet') segmentUltChargeMult = 1.35;
          break;
        case 'gear_shift_hint':
          fireMilestone(segKey, `⚙️ 【${activeSpec.label}】坡度 ${slopeTag}！按 Q / F 切輕齒小盤避免重踩爆腿！`, 3.4);
          break;
        case 'finish_sprint':
          fireMilestone(segKey, `🏁 【${activeSpec.label}】終點就在前方！釋放 W' 無氧電池全力抽車攻頂！`, 3.2);
          segmentUltChargeMult = 1.3;
          break;
        case 'draft_train':
          fireMilestone(segKey, `💨 【${activeSpec.label}】${windTag}！貼緊集團尾流（0.5–3.5m）開啟破風列車！`, 3.2);
          if (this.playerDraft.isDrafting) segmentUltChargeMult = 1.35;
          break;
        case 'crosswind_gust': {
          fireMilestone(segKey, `🌬️ 【${activeSpec.label}】強側逆風 ${activeSpec.wind_mps.toFixed(1)} m/s 來襲！緊握把手抗側風！`, 3.4, true);
          const gust = 0.65 + 0.35 * Math.sin(this.raceTime * 2.4);
          windForceTarget = (0.6 + Math.sin(this.raceTime * 1.9) * 0.45) * gust;
          windMs = activeSpec.wind_mps + Math.sin(this.raceTime * 1.5) * 0.8;
          phaseLabel = `💨 ${activeSpec.label}・+${activeSpec.wind_mps.toFixed(1)}m/s`;
          break;
        }
        case 'aid_station':
          fireMilestone(segKey, `🍌 【${activeSpec.label}】抵達補給站！前方配置水壺、香蕉與能量膠，把握補滿體力！`, 3.2);
          break;
        case 'chainring_check':
          fireMilestone(segKey, `⚙️ 【${activeSpec.label}】陡坡 ${slopeTag}！建議按 F 切換 34T 小盤維持高迴轉！`, 3.4);
          break;
        case 'peloton_surge':
          fireMilestone(segKey, `🌿 【${activeSpec.label}】集團拉高配速！跟緊破風列車切過綠色隧道 S 彎！`, 3.2);
          break;
        case 'landmark_arch':
          fireMilestone(segKey, `🏮 【${activeSpec.label}】紅瓦飛簷鳳山寺在望！全力衝刺通過經典地標終點！`, 3.2);
          segmentUltChargeMult = 1.25;
          break;
        case 'scenic_recovery':
          fireMilestone(segKey, `🌊 【${activeSpec.label}】碧波湖景配微順風，趁機調整呼吸回復耐力！`, 3.2);
          phaseStaminaMult = 0.82;
          break;
        case 'w_prime_drain':
          fireMilestone(segKey, `🔥 【${activeSpec.label}】${slopeTag} 好漢坡！高強度輸出加速消耗 W'，注意配速！`, 3.4);
          phaseStaminaMult = 1.12;
          break;
        case 'apex_line':
          fireMilestone(segKey, `🌿 【${activeSpec.label}】林蔭窄道連續彎！切準彎心路線避免滑出路肩！`, 3.2);
          break;
        case 'interval_climb':
          fireMilestone(segKey, `⛰️ 【${activeSpec.label}】${slopeTag} 間歇爬坡！抽車與坐踩交替征服香菇亭！`, 3.2);
          break;
        case 'kom_gate':
          fireMilestone(segKey, `👑 【${activeSpec.label}】KOM 登山王計時段！全力衝線奪下中寮山勇腳榮耀！`, 3.2);
          segmentUltChargeMult = 1.3;
          break;
        case 'aero_cruise':
          fireMilestone(segKey, `💨 【${activeSpec.label}】${windTag}！壓低姿勢穩定有氧巡航，善用尾流省力！`, 3.2);
          break;
        case 'sprint_finish':
          fireMilestone(segKey, `🏁 【${activeSpec.label}】下坡順風 ${activeSpec.wind_mps.toFixed(1)} m/s！全開大盤衝刺過線！`, 3.2);
          segmentUltChargeMult = 1.3;
          break;
        case 'pacing_start':
          fireMilestone(segKey, `🗿 【${activeSpec.label}】西進武嶺起跑！穩健配速保留體力迎戰高海拔！`, 3.2);
          break;
        case 'last_aid_station':
          fireMilestone(segKey, `🍌 【${activeSpec.label}】最後大補給點！補滿水壺與能量膠，前方進入高原缺氧區！`, 3.5);
          break;
        case 'hypoxia_ftp_drop':
          fireMilestone(segKey, `🫁 【${activeSpec.label}】坡度 ${slopeTag}！海拔 >2300m 缺氧區，有效 FTP 遞減至 ${Math.round(this.hypoxiaFactor * 100)}%！`, 3.6);
          phaseLabel = `🫁 ${activeSpec.label}・FTP ${Math.round(this.hypoxiaFactor * 100)}%`;
          break;
        case 'cold_headwind_boss': {
          fireMilestone(segKey, `❄️ 【${activeSpec.label}】${slopeTag} 天堂路＋逆風 ${activeSpec.wind_mps.toFixed(1)} m/s！全力攻頂 3275m！`, 3.6, true);
          windForceTarget = Math.sin(this.raceTime * 2.0) * 0.65;
          windMs = activeSpec.wind_mps + Math.sin(this.raceTime * 1.4) * 0.7;
          phaseLabel = `❄️ 天堂路・FTP ${Math.round(this.hypoxiaFactor * 100)}%`;
          break;
        }
        case 'mass_start_peloton':
          fireMilestone(segKey, `🚴 【${activeSpec.label}】百K 集團大出發！順風 ${activeSpec.wind_mps.toFixed(1)} m/s 搶佔破風位置！`, 3.2);
          if (this.playerDraft.isDrafting) segmentUltChargeMult = 1.3;
          break;
        case 'aid_station_1_2':
          fireMilestone(segKey, `🍌 【${activeSpec.label}】沿線設補給站 #1、#2！穩定攀升 139 鳳山寺！`, 3.2);
          break;
        case 'cutoff_timer_check':
          fireMilestone(segKey, `⏱️ 【${activeSpec.label}】松柏嶺 ${slopeTag} 關門檢查點！注意上方倒數計時！`, 3.4);
          break;
        case 'aid_station_3_4':
          fireMilestone(segKey, `🏁 【${activeSpec.label}】通過補給站 #3、#4！順風 ${activeSpec.wind_mps.toFixed(1)} m/s 全力衝線！`, 3.2);
          segmentUltChargeMult = 1.25;
          break;
        case 'monsoon_tailwind':
          fireMilestone(segKey, `🌬️ 【${activeSpec.label}】東北季風強順風 ${activeSpec.wind_mps.toFixed(1)} m/s 助推！高速巡航！`, 3.4);
          windForceTarget = Math.sin(this.raceTime * 0.9) * 0.2;
          targetTimeOfDay = 0.14;
          phaseLabel = `🌬️ 東北季風 ${activeSpec.wind_mps.toFixed(1)} m/s`;
          break;
        case 'truck_turbulence':
          fireMilestone(segKey, `💨 【${activeSpec.label}】強側風 ${activeSpec.wind_mps.toFixed(1)} m/s＋大車亂流！穩住龍頭抗側推！`, 3.5, true);
          windForceTarget = (0.62 + Math.sin(this.raceTime * 2.3) * 0.55) * 1.15;
          windMs = activeSpec.wind_mps + Math.sin(this.raceTime * 1.7) * 1.1;
          targetTimeOfDay = 0.42;
          phaseLabel = `💨 彰濱亂流・+${activeSpec.wind_mps.toFixed(1)}m/s`;
          break;
        case 'bonk_risk_zone':
          fireMilestone(segKey, `☀️ 【${activeSpec.label}】午後風弱撞牆高風險區！體力消耗加速，立刻補水與吃膠！`, 3.5);
          phaseStaminaMult = 1.24;
          targetTimeOfDay = 0.68; // golden sunset
          phaseLabel = `☀️ 布袋撞牆警戒`;
          break;
        case 'night_headlight_mode':
          fireMilestone(segKey, `🔦 【${activeSpec.label}】天色入夜自動開啟高流明車燈！夜奔左營終點衝刺！`, 3.5);
          targetNight = 1;
          targetTimeOfDay = 0.92;
          segmentUltChargeMult = 1.25;
          phaseLabel = `🔦 七股入夜・高流明車燈`;
          break;
        case 'wet_asphalt_day_1':
          fireMilestone(segKey, `🌧️ 【${activeSpec.label}】首日雨霧路面濕滑！抓地力下降，過彎請小心控制！`, 3.5, true);
          forceRain = true;
          targetTimeOfDay = 0.22;
          windForceTarget = Math.sin(this.raceTime * 1.4) * 0.55;
          phaseLabel = `🌧️ 北部雨霧・路面濕滑`;
          break;
        case 'night_cycle_fatigue':
          fireMilestone(segKey, `🔦 【${activeSpec.label}】西部夜騎啟動高流明車燈！超長途疲勞考驗體力管理！`, 3.5);
          targetNight = 1;
          targetTimeOfDay = 0.9;
          phaseStaminaMult = 1.15;
          phaseLabel = `🔦 西部夜騎・國聖燈塔`;
          break;
        case 'downslope_gust': {
          fireMilestone(segKey, `💨 【${activeSpec.label}】枋山落山風 ${activeSpec.wind_mps.toFixed(1)} m/s 狂風陣襲！緊握把手！`, 3.6, true);
          targetNight = 0;
          targetTimeOfDay = 0.12; // dramatic dawn after night ride
          const gust = 0.7 + 0.3 * Math.sin(this.raceTime * 3.2);
          windForceTarget = (0.78 + Math.sin(this.raceTime * 2.4) * 0.45) * gust * 1.25;
          windMs = activeSpec.wind_mps + Math.sin(this.raceTime * 1.9) * 1.4;
          phaseStaminaMult = 1.12;
          phaseLabel = `💨 枋山落山風 +${activeSpec.wind_mps.toFixed(1)}m/s`;
          break;
        }
        case 'ultra_endurance_finish':
          fireMilestone(segKey, `🗼 【${activeSpec.label}】極南鵝鑾鼻燈塔就在眼前！完成四極點 620 傳奇！`, 3.5);
          targetNight = 0;
          targetTimeOfDay = 0.64; // golden coastal finale
          phaseStaminaMult = 1.1;
          segmentUltChargeMult = 1.3;
          phaseLabel = `🗼 鵝鑾鼻終點決戰`;
          break;
      }
    }

    // Cut-off timer check for annual races with cutOffTimeSec (e.g. 彰化經典百 K)
    if (this.route.cutOffTimeSec) {
      const rem = this.route.cutOffTimeSec - this.raceTime;
      if (rem <= 60 && rem > 0) {
        fireMilestone('ch_cutoff_60', '⏱️ 關門倒數最後 60 秒！全力衝刺過線！', 3.4, true);
      }
      if (rem <= 0) {
        this.finishRace(true);
        return;
      }
    }

    // Apply rainstorm / wet asphalt state
    if (forceRain || inStormZone) {
      this.weather.isRaining = true;
      this.weather.rainIntensity = Math.min(1, this.weather.rainIntensity + dt * 0.85);
      if (Math.abs(windForceTarget) < 0.05) {
        windForceTarget = Math.sin(this.raceTime * 1.4) * (0.55 + this.route.windStrength * 0.4);
      }
      if (!forceRain && !this.weather.stormBannerShown) {
        this.weather.stormBannerShown = true;
        this.showBanner('⛈️ 山區暴雨來襲！路面濕滑・注意側風！', 3.4);
        this.audio.playStormAlert();
      }
    } else {
      this.weather.isRaining = false;
      this.weather.rainIntensity = Math.max(0, this.weather.rainIntensity - dt * 0.7);
      if (Math.abs(windForceTarget) < 0.05 && isCoastal && Math.abs(windMs) >= 1.5) {
        const sideBias = this.route.sceneryStyle === 'coast_west' ? 1 : -1;
        windForceTarget = (sideBias * 0.25 + Math.sin(this.raceTime * 1.1) * 0.35) * Math.min(1, Math.abs(windMs) / 5);
      }
    }

    // Smoothly apply wind, lateral force, day/night & headlight transitions
    this.weather.windMs += (windMs - this.weather.windMs) * Math.min(1, dt * 3.5);
    this.weather.windForce += (windForceTarget - this.weather.windForce) * Math.min(1, dt * 4.0);
    this.weather.headwind = Math.max(
      -1.5,
      Math.min(1.5, this.weather.windMs / Math.max(1, TUNING_CONFIG.headwindMaxMs)),
    );
    this.weather.nightFactor += (targetNight - this.weather.nightFactor) * Math.min(1, dt * 2.2);
    this.weather.timeOfDay += (targetTimeOfDay - this.weather.timeOfDay) * Math.min(1, dt * 1.5);
    this.weather.headlightOn = this.route.isNight || this.weather.nightFactor >= 0.45;
    this.weather.phaseLabel = phaseLabel;

    if (ultActive) {
      this.ultimateTimer = Math.max(0, this.ultimateTimer - dt);
      this.ultimateElapsedSec += dt;
      this.shakeTimer = Math.max(this.shakeTimer, 0.08);
    }

    // Active supply cooldowns
    if (this.waterCooldownSec > 0) this.waterCooldownSec = Math.max(0, this.waterCooldownSec - dt);
    if (this.gelCooldownSec > 0) this.gelCooldownSec = Math.max(0, this.gelCooldownSec - dt);

    // Compute Blocken (2018) Peloton Drafting across Player (id=0) & all 8 NPCs (id=1..8)
    const pelotonSamples: PelotonRiderSample[] = [
      { id: 0, z: this.playerZ, offsetX: this.playerX },
      ...this.road.npcs.map((n) => ({ id: n.id, z: n.z, offsetX: n.offsetX })),
    ];
    const draftMap = computePelotonDrafting(pelotonSamples, TUNING_CONFIG.worldUnitsPerMeter);
    this.playerDraft = draftMap.get(0) ?? { ...DEFAULT_DRAFT_STATE };

    // Player Coasting & Sprinting state (Bonking locks output to 55% FTP, disabling sprint!)
    const canSprint =
      !this.physiology.bonking &&
      (this.physiology.wPrimeJ > 120 || this.physiology.resistanceYellow > 4);
    const wantsSprint = (input.sprint && canSprint) || ultActive;
    this.sprinting = wantsSprint;
    this.coasting = input.coast && !this.sprinting && !ultActive;

    if (this.sprinting && !this.wasSprinting && !ultActive) {
      this.audio.playSprintBurst();
      if (this.cutInCooldown <= 0) {
        const shout = CHAR_SPRINT_SHOUTS[char.id];
        this.triggerCutIn(shout.text, shout.sub, char.accentColor, 1.35);
      }
    }
    this.wasSprinting = this.sprinting;

    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.pickupDisplayTimer > 0) this.pickupDisplayTimer = Math.max(0, this.pickupDisplayTimer - dt);
    if (this.hitFlashTimer > 0) this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.cutInCooldown > 0) this.cutInCooldown = Math.max(0, this.cutInCooldown - dt);
    if (this.animeCutIn) {
      this.animeCutIn.timer -= dt;
      if (this.animeCutIn.timer <= 0) this.animeCutIn = null;
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }
    if (this.playerBubbleTimer > 0) {
      this.playerBubbleTimer -= dt;
      if (this.playerBubbleTimer <= 0) this.playerBubble = null;
    }

    // Altitude-adjusted Martin (1998) cycling physics & 50/34T x 11-34T cadence system
    const currentSpeedMs = this.speed / TUNING_CONFIG.worldUnitsPerMeter;
    const currentSpeedKmh = currentSpeedMs * 3.6;
    const currentRealGradePct = Math.max(-10, Math.min(14, seg.grade * TUNING_CONFIG.gradePhysicsScale));

    // Supertuck condition: downhill <= -3%, speed >= 58 km/h, actively stops pedaling, and leading (NOT drafting)
    this.supertuckActive =
      !ultActive &&
      this.coasting &&
      currentRealGradePct <= -3.0 &&
      currentSpeedKmh >= 58 &&
      !this.playerDraft.isDrafting;

    if (this.supertuckActive && !this.wasSupertuck) {
      this.addCallout('🦅 SUPERTUCK 俯臥上管！降風阻回體力！', '#38bdf8', 0.5, 0.48);
    }
    this.wasSupertuck = this.supertuckActive;

    // Determine player target power using EXACT character FTP, hypoxiaFactor & sprintMultiplier!
    const debugCruiseScale = TUNING_CONFIG.baseCruiseWatts / Math.max(1, DEFAULT_TUNING_CONFIG.baseCruiseWatts);
    const debugSprintScale = TUNING_CONFIG.sprintPowerWatts / Math.max(1, DEFAULT_TUNING_CONFIG.sprintPowerWatts);
    let playerTargetWatts: number;
    if (this.coasting) {
      playerTargetWatts = 0;
    } else if (ultActive) {
      const scaledUltW =
        effectiveFtpWatts * profile.sprintMultiplier * debugSprintScale * ult.powerMultiplier +
        ult.powerBonusWatts;
      playerTargetWatts =
        typeof ult.lockedMinWatts === 'number'
          ? Math.max(ult.lockedMinWatts, scaledUltW)
          : scaledUltW;
    } else if (this.physiology.bonking) {
      // Bonking locks maximum output at 55% effective FTP!
      playerTargetWatts = effectiveFtpWatts * 0.55;
    } else {
      const cruiseW = effectiveFtpWatts * 0.92 * debugCruiseScale;
      const sprintW = effectiveFtpWatts * profile.sprintMultiplier * debugSprintScale;
      playerTargetWatts = this.sprinting ? sprintW : cruiseW;
      if (this.boostTimer > 0) playerTargetWatts += TUNING_CONFIG.gelBonusWatts;
      // If W' anaerobic battery is empty, cap output at CP (effective FTP)
      if (this.physiology.wPrimeJ <= 10 && playerTargetWatts > effectiveFtpWatts) {
        playerTargetWatts = effectiveFtpWatts;
      }
      // If Yellow Resistance is depleted, throttle above-65% sustained effort
      if (this.physiology.resistanceYellow <= 1 && playerTargetWatts > effectiveFtpWatts * 0.85) {
        playerTargetWatts = effectiveFtpWatts * 0.85;
      }
    }

    this.telemetry = stepCyclingPhysics({
      dt,
      speedMs: currentSpeedMs,
      altitudeM,
      rawSegmentGradePct: seg.grade,
      headwindNorm: this.weather.headwind,
      headwindMsOverride: this.weather.windMs,
      sprinting: this.sprinting,
      coasting: this.coasting,
      boostActive: this.boostTimer > 0,
      ultimateActive: ultActive,
      ultimateCdaMultiplier: ult.cdaMultiplier,
      ultimateUphillGravityScale: ult.uphillGravityScale,
      ultimateSpeedCapBonusMs: ult.speedCapBonusMs,
      ultimateMinCadenceRpm: ult.minCadenceRpmFloor,
      offRoad: Math.abs(this.playerX) > 1.02,
      speedFactor: 1,
      burstFactor: 1,
      climbFactor,
      aeroFactor,
      drivetrain: this.drivetrain,
      massKg: profile.totalMassKg,
      cdaOverride: profile.effectiveCda,
      overridePowerWatts: playerTargetWatts,
      draftDragReduction: this.playerDraft.effectiveDragReduction,
      supertuckActive: this.supertuckActive,
    });

    this.speed = this.telemetry.speedMs * TUNING_CONFIG.worldUnitsPerMeter;
    this.maxSpeed = 16.5 * TUNING_CONFIG.worldUnitsPerMeter;
    const speedKmh = this.telemetry.speedKmh;
    if (speedKmh > this.topSpeedKmh) this.topSpeedKmh = speedKmh;

    // Low-Temperature Limit (低溫極限) mechanic at high altitude / low ambient temperature (<= 10°C):
    // Stopping pedaling too long or running low on energy chills the body and slightly increases stamina drain,
    // while steady cadence (>= 75 RPM) warms the rider back up; climbing specialists (climb >= 90, e.g. 困困哥) resist cold better!
    let coldStaminaMult = 1.0;
    if (this.ambientTempC <= 10.0) {
      const coldSeverity = Math.max(0, Math.min(1, (10.5 - this.ambientTempC) / 7.8));
      const climberColdResist = char.stats.climb >= 90 ? 0.55 : 1.0;
      if (this.coasting && !ultActive) {
        this.coldIdleSec += dt;
      } else {
        this.coldIdleSec = Math.max(0, this.coldIdleSec - dt * 1.6);
      }
      const isChilling =
        !ultActive &&
        (this.coldIdleSec > 1.2 || this.physiology.staminaGreen < 45 || this.telemetry.cadenceRpm < 60);
      if (isChilling) {
        this.coldStress = Math.min(1, this.coldStress + dt * 0.42 * coldSeverity * climberColdResist);
      } else if (!this.coasting && this.telemetry.cadenceRpm >= 75) {
        this.coldStress = Math.max(0, this.coldStress - dt * 0.65);
      } else {
        this.coldStress = Math.max(0, this.coldStress - dt * 0.2);
      }
      const prevColdWarn = this.coldWarningActive;
      this.coldWarningActive = !ultActive && this.coldStress > 0.25;
      if (this.coldWarningActive) {
        coldStaminaMult = 1 + this.coldStress * 0.22 * climberColdResist;
        if (!prevColdWarn && !this.triggeredMilestones.has('cold_warn_tip')) {
          this.triggeredMilestones.add('cold_warn_tip');
          this.addCallout('🥶 低溫失溫警戒！保持穩定迴轉保暖！', '#7dd3fc', 0.5, 0.48);
        }
      }
    } else {
      this.coldIdleSec = 0;
      this.coldStress = Math.max(0, this.coldStress - dt * 0.8);
      this.coldWarningActive = false;
    }

    // Step Three-Layer Physiology (Green Stamina / Bonking, Yellow Resistance + Blue Ceiling, Red Skiba W')
    stepPhysiology(this.physiology, {
      dt,
      powerWatts: this.telemetry.powerWatts,
      fatigueMultiplier: this.telemetry.fatigueMultiplier,
      staminaEfficiency: drainReduce * phaseStaminaMult * coldStaminaMult,
      supertuckActive: this.supertuckActive,
      ultimateActive: ultActive,
      ultimateGreenRegenPerSec: ult.greenRegenPerSec,
      ultimateWPrimeRegenJPerSec: ult.wPrimeRegenJPerSec,
    });
    this.stamina = this.physiology.staminaGreen;

    if (this.physiology.bonking && !this.wasBonking) {
      this.showBanner('⚠️ 撞牆 BONKING！體力耗盡，最大輸出鎖死 55% FTP！快按 1 喝水或 2 吃能量膠！', 4.2);
      this.addCallout('⚠️ 撞牆 BONKING！輸出鎖死 55% FTP', '#ef4444', 0.5, 0.46);
      this.playerBubble = '糟了…撞牆了！腿軟沒力，快補給！';
      this.playerBubbleExpr = 'sweat';
      this.playerBubbleTimer = 2.8;
    }
    this.wasBonking = this.physiology.bonking;

    if (this.sprinting && !ultActive) {
      this.shakeTimer = Math.max(this.shakeTimer, 0.08);
      this.addUltimateCharge(5.4 * segmentUltChargeMult * dt);
    } else if (!ultActive) {
      this.addUltimateCharge((this.playerDraft.isDrafting ? 5.6 : 3.0) * segmentUltChargeMult * dt);
    }

    // Steering + centrifugal force + rainstorm slip & crosswind push (driven by TUNING_CONFIG)
    const prevStepPlayerX = this.playerX;
    const steerDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const grip = this.weather.isRaining && !ultActive ? TUNING_CONFIG.rainGripMultiplier : 1.0;
    const steerSpeed = TUNING_CONFIG.steerSpeed * grip;
    this.playerX += steerDir * steerSpeed * dt;

    // Centrifugal curve pull
    const speedRatio = this.speed / 7500;
    const centrifugal = ultActive
      ? TUNING_CONFIG.centrifugalStrength * 0.55
      : TUNING_CONFIG.centrifugalStrength;
    this.playerX -= seg.curve * centrifugal * speedRatio * speedRatio * dt;
    // Crosswind lateral push (stronger in rainstorms, 台中港-彰濱 turbulence, or 枋山落山風; nullified during Ultimate!)
    const crosswindScale = ultActive
      ? 0
      : this.weather.isRaining
        ? TUNING_CONFIG.crosswindScale * 1.75
        : isCoastal || this.route.id === 'four_extremes_620'
          ? TUNING_CONFIG.crosswindScale * 1.45
          : TUNING_CONFIG.crosswindScale;
    const cdaCrossFactor = profile.effectiveCda / 0.295;
    this.playerX += this.weather.windForce * crosswindScale * cdaCrossFactor * dt;
    this.playerX = Math.max(-1.32, Math.min(1.32, this.playerX));

    // Stage 3: Steering angular velocity (smoothly derived from actual lateral carving + steering input + road turn)
    const rawLateralVel = (this.playerX - prevStepPlayerX) / Math.max(0.001, dt);
    const targetAngularVel = rawLateralVel * 0.72 + steerDir * 0.65 + seg.curve * speedRatio * 0.14;
    this.steerAngularVel += (targetAngularVel - this.steerAngularVel) * Math.min(1, dt * 12);

    // Advance road position & cadence animation synchronized to real RPM (paused while coasting/Supertuck)
    this.playerZ += this.speed * dt;
    this.skyOffset += seg.curve * 0.00055 * speedRatio;
    if (!this.coasting) {
      const rpmRadPerSec = (Math.max(40, Math.min(140, this.telemetry.cadenceRpm)) / 60) * Math.PI * 2;
      this.cadencePhase += dt * rpmRadPerSec * 1.15;
      const strokeIdx = Math.floor(this.cadencePhase / Math.PI);
      if (strokeIdx !== this.lastCadenceStrokeIndex) {
        this.lastCadenceStrokeIndex = strokeIdx;
        this.audio.playCadenceStroke(this.sprinting, this.telemetry.cadenceRpm);
      }
    }

    // Stage 3: Step decoupled Rider Visual Kinematics & Critically Damped Dynamic Camera Rig
    const wPrimeFrac = this.physiology.wPrimeJ / Math.max(1, this.physiology.wPrimeMaxJ);
    this.riderVisualRig.step({
      dt,
      steerAngularVel: this.steerAngularVel,
      powerWatts: this.telemetry.powerWatts,
      ftpWatts: this.physiology.ftpWatts,
      isDrafting: this.playerDraft.isDrafting,
      coasting: this.coasting,
      supertuckActive: this.supertuckActive,
      ultimateActive: ultActive,
      isParade: false,
    });
    const riderVisNow = this.riderVisualRig.snapshot();

    this.cameraRig.step({
      dt,
      playerX: this.playerX,
      steerAngularVel: this.steerAngularVel,
      roadCurve: seg.curve,
      roadGrade: seg.grade,
      speedKmh,
      standingBlend: riderVisNow.standingBlend,
      sprinting: this.sprinting,
      boostActive: this.boostTimer > 0,
      ultimateActive: ultActive,
      ultimateCharId: char.id,
      ultimateElapsedSec: this.ultimateElapsedSec,
      hitFlashTimer: this.hitFlashTimer,
      shakeTimer: this.shakeTimer,
      cadencePhase: this.cadencePhase,
      wPrimeFrac,
      isPlaying: true,
      isParade: false,
    });
    const camNow = this.cameraRig.snapshot();
    this.cameraPitch = camNow.camPitch;
    this.cameraRoll = camNow.camRoll;

    // Stage 3: Update Web Audio API Procedural 3-Track SFX (Wind LPF + Draft Drop, Drivetrain/Freehub, Red Zone Heartbeat)
    this.audio.updateRideAmbience({
      speedMs: this.telemetry.speedMs,
      speedKmh,
      cadenceRpm: this.telemetry.cadenceRpm,
      powerWatts: this.telemetry.powerWatts,
      ftpWatts: this.physiology.ftpWatts,
      sprinting: this.sprinting,
      coasting: this.coasting,
      isDrafting: this.playerDraft.isDrafting,
      draftDragReduction: this.playerDraft.effectiveDragReduction,
      wPrimeFrac,
      headwind: Math.max(0, this.weather.headwind),
      windForce: this.weather.windForce,
      rainIntensity: this.weather.rainIntensity,
      grade: this.telemetry.realGradePct,
      dt,
      wheelRatchetTier: profile.wheelRatchetTier,
      wheelRatchetPitchHz: profile.wheelRatchetPitchHz,
    });

    // Pickups & Traffic Cone collisions (refuels 3-layer physiology using exact character supplyEfficiency!)
    const pickupMultiplier = profile.supplyEfficiency;
    for (const item of this.road.items) {
      if (item.collected) continue;
      const dz = Math.abs(item.z - this.playerZ);
      if (dz < 175 && Math.abs(item.offsetX - this.playerX) < 0.34) {
        item.collected = true;
        if (item.kind === 'cone') {
          if (ultActive) {
            const sideDir = item.offsetX >= this.playerX ? 1 : -1;
            this.smashedDebris.push({
              x: 0.5 + (item.offsetX - this.playerX) * 0.35,
              y: 0.82,
              vx: sideDir * (0.55 + Math.random() * 0.35),
              vy: -(0.75 + Math.random() * 0.3),
              rot: 0,
              vrot: sideDir * (11 + Math.random() * 5),
              scale: 1,
              life: 0.85,
              maxLife: 0.85,
            });
            this.save.coins += 10;
            this.shakeTimer = Math.max(this.shakeTimer, 0.14);
            this.audio.playObstacleSmash();
            this.addCallout('💥 必殺撞飛交通錐！+🪙10', '#ffd426', 0.5, 0.56);
          } else {
            this.speed = Math.max(1800, this.speed * 0.52);
            this.hitFlashTimer = 0.7;
            this.shakeTimer = 0.35;
            this.audio.playConeHit();
            this.addCallout('💥 撞到交通錐！減速！', '#fb7185');
          }
        } else if (item.kind === 'water') {
          const gain = applySupplyRefuel(this.physiology, 'water', pickupMultiplier);
          this.stamina = this.physiology.staminaGreen;
          this.waterCooldownSec = Math.max(0, this.waterCooldownSec - 4);
          this.secondaryPickup = this.activePickup;
          this.activePickup = 'water';
          this.pickupDisplayTimer = 4.5;
          this.pickupSparkleTimer = 0.75;
          this.pickupSparkleColor = '#38bdf8';
          this.addUltimateCharge(18);
          this.audio.playPickup('water');
          this.addCallout(`💧 Nice! +體力 ${gain.greenGain}%`, '#38bdf8');
        } else if (item.kind === 'banana') {
          const gain = applySupplyRefuel(this.physiology, 'banana', pickupMultiplier);
          this.stamina = this.physiology.staminaGreen;
          this.speed += 500;
          this.secondaryPickup = this.activePickup;
          this.activePickup = 'banana';
          this.pickupDisplayTimer = 4.5;
          this.pickupSparkleTimer = 0.75;
          this.pickupSparkleColor = '#fde047';
          this.addUltimateCharge(18);
          this.audio.playPickup('banana');
          this.addCallout(`🍌 Nice! +體力 ${gain.greenGain}%・W'+${gain.wPrimeGainKj}kJ`, '#fde047');
        } else if (item.kind === 'gel') {
          const gain = applySupplyRefuel(this.physiology, 'gel', pickupMultiplier);
          this.stamina = this.physiology.staminaGreen;
          this.boostTimer = Math.max(this.boostTimer, 2.6 * pickupMultiplier);
          this.gelCooldownSec = Math.max(0, this.gelCooldownSec - 5);
          this.secondaryPickup = this.activePickup;
          this.activePickup = 'gel';
          this.pickupDisplayTimer = 4.5;
          this.pickupSparkleTimer = 0.75;
          this.pickupSparkleColor = '#a3e635';
          this.addUltimateCharge(24);
          this.audio.playPickup('gel');
          this.addCallout(`⚡ Nice! +能量 W'+${gain.wPrimeGainKj}kJ`, '#a3e635');
        }
      }
    }

    // Update flying smashed debris
    for (let i = this.smashedDebris.length - 1; i >= 0; i--) {
      const d = this.smashedDebris[i];
      d.life -= dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 1.85 * dt;
      d.rot += d.vrot * dt;
      d.scale = Math.max(0.35, d.life / d.maxLife);
      if (d.life <= 0) {
        this.smashedDebris.splice(i, 1);
      }
    }

    // Update 8 Tiered NPCs with EXACT same Martin (1998) physics, Hypoxia, Segment Wind & Skiba W' physiology (NO rubber-banding!)
    for (const npc of this.road.npcs) {
      const npcSegIdx = Math.max(
        0,
        Math.min(this.road.segments.length - 1, Math.floor(npc.z / SEGMENT_LENGTH)),
      );
      const npcRawGrade = this.road.segments[npcSegIdx].grade;
      const npcRealGrade = Math.max(-10, Math.min(14, npcRawGrade * TUNING_CONFIG.gradePhysicsScale));
      const npcProgress = Math.max(0, Math.min(1, npc.z / Math.max(1, this.road.trackLength)));
      const npcAltitudeM = this.computeRouteAltitudeM(this.route, npcProgress);
      const npcSpan = this.getActiveTrackSegmentSpan(npc.z);
      const npcEvent = npcSpan?.spec.event ?? null;
      const npcWindMs = npcSpan ? npcSpan.spec.wind_mps : this.weather.windMs;
      const npcInHypoxia = npcEvent === 'hypoxia_ftp_drop' || npcEvent === 'cold_headwind_boss';
      const npcHypoxiaAltM = npcInHypoxia ? Math.max(2550, npcAltitudeM) : npcAltitudeM;
      const npcHypoxia =
        this.route.hasHypoxia || npcInHypoxia ? computeHypoxiaFtpFactor(npcHypoxiaAltM) : 1.0;

      const npcDraft = draftMap.get(npc.id) ?? DEFAULT_DRAFT_STATE;
      npc.draftingPct = npcDraft.draftingPct;
      npc.draftPosition = npcDraft.positionInLine;
      npc.draftDragReduction = npcDraft.effectiveDragReduction;

      // Personality-driven fair pacing & tactics (ZERO rubber-banding to player!)
      const surgeBoost = npcEvent === 'peloton_surge' ? 1.06 : 1.0;
      const targetPowerW =
        this.computeNpcTargetPower(npc, npcRealGrade, npcProgress, npcDraft) * npcHypoxia * surgeBoost;
      const npcCoasting = targetPowerW <= 5;
      npc.coasting = npcCoasting;
      npc.sprinting = !npcCoasting && targetPowerW > npc.physiology.ftpWatts * npcHypoxia * 1.12;

      const npcSpeedKmh = npc.speedMs * 3.6;
      npc.supertuckActive =
        npcCoasting && npcRealGrade <= -3.0 && npcSpeedKmh >= 58 && !npcDraft.isDrafting;

      // NPC automatic shifting to stay near cadence sweet spot (85-95 RPM)
      this.autoShiftNpcDrivetrain(npc, npcRealGrade);

      const npcTel = stepCyclingPhysics({
        dt,
        speedMs: npc.speedMs,
        altitudeM: npcAltitudeM,
        rawSegmentGradePct: npcRawGrade,
        headwindNorm: Math.max(-1.5, Math.min(1.5, npcWindMs / Math.max(1, TUNING_CONFIG.headwindMaxMs))),
        headwindMsOverride: npcWindMs,
        sprinting: npc.sprinting,
        coasting: npcCoasting,
        boostActive: false,
        ultimateActive: false,
        offRoad: false,
        speedFactor: 1,
        burstFactor: 1,
        climbFactor: npc.climbFactor,
        aeroFactor: npc.aeroFactor,
        drivetrain: npc.drivetrain,
        massKg: npc.massKg,
        cdaOverride: npc.cda,
        crrOverride: npc.crr,
        overridePowerWatts: targetPowerW,
        draftDragReduction: npcDraft.effectiveDragReduction,
        supertuckActive: npc.supertuckActive,
      });

      npc.speedMs = npcTel.speedMs;
      npc.speed = npcTel.speedMs * TUNING_CONFIG.worldUnitsPerMeter;
      npc.powerWatts = npcTel.powerWatts;
      npc.cadenceRpm = npcTel.cadenceRpm;
      npc.z += npc.speed * dt;

      // Step NPC through the EXACT same three-layer physiology & Skiba W' recovery!
      stepPhysiology(npc.physiology, {
        dt,
        powerWatts: npcTel.powerWatts,
        fatigueMultiplier: npcTel.fatigueMultiplier,
        staminaEfficiency: npc.tier === 'pro' ? 0.78 : npc.tier === 'club' ? 0.9 : 1.0,
        supertuckActive: npc.supertuckActive,
        ultimateActive: false,
      });

      // NPC tactical refueling (uses a bottle when stamina dips below 32%, fair cooldown via simple check)
      if (npc.physiology.staminaGreen < 30 && npc.banterCooldown <= 0 && Math.random() < 0.008) {
        applySupplyRefuel(npc.physiology, 'water', 0.9);
      }

      if (!npcCoasting) {
        const npcRpmRad = (Math.max(40, Math.min(135, npc.cadenceRpm)) / 60) * Math.PI * 2;
        npc.cadencePhase += dt * npcRpmRad * 1.1;
      }

      // Tactical peloton lane selection: draft behind riders ahead, or pull out to attack/overtake
      this.updateNpcPelotonLane(npc, dt);

      if (npc.bubbleTimer > 0) {
        npc.bubbleTimer -= dt;
        if (npc.bubbleTimer <= 0) npc.bubbleText = null;
      }
      if (npc.banterCooldown > 0) npc.banterCooldown -= dt;

      const relZ = npc.z - this.playerZ;

      // Trigger humorous banter when racing nearby
      if (relZ > 220 && relZ < 1600 && npc.banterCooldown <= 0 && Math.random() < 0.022) {
        const pool = NPC_BANTER[npc.tier];
        npc.bubbleText = pool[Math.floor(Math.random() * pool.length)];
        npc.bubbleExpr = npc.tier === 'pro' ? 'cool' : npc.personality === 'climber' ? 'fire' : 'sweat';
        npc.bubbleTimer = 2.2;
        npc.banterCooldown = 8;
        if (npc.tier === 'pro') {
          this.showBanner('⭐ 遇見國家級菁英選手！善用尾流破風跟上配速！', 2.4);
        }
      }

      // 1. Player overtakes NPC!
      if (npc.wasAheadOfPlayer && npc.z < this.playerZ - 85) {
        npc.wasAheadOfPlayer = false;
        if (!npc.overtaken) {
          npc.overtaken = true;
          this.audio.playOvertake(npc.tier === 'pro');
          const bonusCoins = npc.tier === 'pro' ? 35 : npc.tier === 'club' ? 15 : 8;
          this.save.coins += bonusCoins;
          this.addUltimateCharge(npc.tier === 'pro' ? 25 : 16);
          this.addCallout(
            npc.tier === 'pro' ? `🔥 超越國手！+🪙${bonusCoins}` : `💨 超越${npc.name} +🪙${bonusCoins}`,
            npc.tier === 'pro' ? '#ffd426' : '#4ade80',
            0.5,
            0.56,
          );
          if (npc.tier === 'pro' && !ultActive) {
            this.triggerCutIn('刷卡超越國手！！', `${char.name}・爆衝反超`, '#ffd426', 1.5);
          }
        }
        if (!this.playerBubble && Math.random() < 0.8) {
          const charPool = CHARACTER_BANTER[char.id]?.overtake ?? PLAYER_OVERTAKE_BANTER;
          const line = charPool[Math.floor(Math.random() * charPool.length)];
          this.playerBubble = line.text;
          this.playerBubbleExpr = line.expr;
          this.playerBubbleTimer = 2.0;
          this.audio.playBanterVoice('overtake', char.id, line.text);
        }
        if (npc.banterCooldown <= 1 && Math.random() < 0.5) {
          const react = NPC_OVERTAKEN_REACTIONS[Math.floor(Math.random() * NPC_OVERTAKEN_REACTIONS.length)];
          npc.bubbleText = react.text;
          npc.bubbleExpr = react.expr;
          npc.bubbleTimer = 1.8;
          npc.banterCooldown = 6;
        }
      }

      // 2. NPC overtakes Player!
      if (!npc.wasAheadOfPlayer && npc.z > this.playerZ + 110) {
        npc.wasAheadOfPlayer = true;
        const passedPool = CHARACTER_BANTER[char.id]?.passed ?? PLAYER_PASSED_REACTIONS;
        const react = passedPool[Math.floor(Math.random() * passedPool.length)];
        if (npc.banterCooldown <= 0 && Math.random() < 0.85) {
          const line = NPC_OVERTAKE_PLAYER_BANTER[Math.floor(Math.random() * NPC_OVERTAKE_PLAYER_BANTER.length)];
          npc.bubbleText = line.text;
          npc.bubbleExpr = line.expr;
          npc.bubbleTimer = 2.3;
          npc.banterCooldown = 6.5;
          this.audio.playBanterVoice('passed', char.id, react.text);
        }
        if (!this.playerBubble && Math.random() < 0.45) {
          this.playerBubble = react.text;
          this.playerBubbleExpr = react.expr;
          this.playerBubbleTimer = 1.8;
        }
      }

      // Side-by-side collision bump (Ultimate Skill brushes rivals aside cleanly without slowdown!)
      if (Math.abs(relZ) < 150 && Math.abs(npc.offsetX - this.playerX) < 0.28) {
        const bumpPool = CHARACTER_BANTER[char.id]?.bump ?? PLAYER_BUMP_BANTER;
        const bumpLine = bumpPool[Math.floor(Math.random() * bumpPool.length)];
        this.audio.playBanterVoice('bump', char.id, bumpLine.text);
        if (!this.playerBubble) {
          this.playerBubble = bumpLine.text;
          this.playerBubbleExpr = bumpLine.expr;
          this.playerBubbleTimer = 1.8;
        }
        if (ultActive) {
          const pushDir = npc.offsetX >= this.playerX ? 1 : -1;
          npc.offsetX = Math.max(-1.0, Math.min(1.0, npc.offsetX + pushDir * 0.28));
          npc.targetOffsetX = npc.offsetX;
        } else {
          const pushDir = this.playerX >= npc.offsetX ? 1 : -1;
          this.playerX += pushDir * 0.14;
          this.speed = Math.max(2200, this.speed * 0.9);
        }
      }
    }

    // Update floating callouts
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      this.callouts[i].life -= dt;
      this.callouts[i].y -= dt * 0.12;
      if (this.callouts[i].life <= 0) {
        this.callouts.splice(i, 1);
      }
    }

    // Update photo check-in shutter & toast FX
    if (this.photoCheckInFx) {
      this.photoCheckInFx.timer = Math.max(0, this.photoCheckInFx.timer - dt);
      if (this.photoCheckInFx.timer <= 0) {
        this.photoCheckInFx = null;
      }
    }

    // Non-intrusive Taiwanese roadside photo landmark check-in (拍照打卡)
    if (this.road.photoSpots.length > 0) {
      for (const spot of this.road.photoSpots) {
        if (spot.checkedIn) continue;
        if (this.playerZ >= spot.z - 220) {
          spot.checkedIn = true;
          this.checkedPhotoSpotIds.add(spot.id);
          this.save.coins += spot.coinReward;
          this.photoCoinsEarnedThisRace += spot.coinReward;
          // Cheerful morale & stamina boost without interrupting 60Hz riding flow
          this.physiology.staminaGreen = Math.min(
            this.physiology.fatigueCeiling,
            this.physiology.staminaGreen + 10,
          );
          this.physiology.wPrimeJ = Math.min(
            this.physiology.wPrimeMaxJ,
            this.physiology.wPrimeJ + this.physiology.wPrimeMaxJ * 0.15,
          );
          this.ultimateGauge = Math.min(100, this.ultimateGauge + 8);
          this.pickupSparkleTimer = 0.85;
          this.pickupSparkleColor = '#38bdf8';

          const isNewDiscovery = !this.save.discoveredLandmarks.includes(spot.id);
          if (isNewDiscovery) {
            this.save.discoveredLandmarks.push(spot.id);
          }
          void persistPlayerSave(this.save);

          this.photoCheckInFx = {
            spotId: spot.id,
            name: spot.name,
            subLabel: spot.subLabel,
            coinReward: spot.coinReward,
            isNewDiscovery,
            side: spot.side,
            timer: 2.35,
            maxTimer: 2.35,
          };
          this.audio.playPhotoCheckIn();
          this.addCallout(
            `📸 打卡 +🪙${spot.coinReward}  +體力`,
            '#38bdf8',
            spot.side > 0 ? 0.62 : 0.38,
            0.46,
          );
        }
      }
    }

    // Lap Mode crossing check (日月潭環潭繞圈模式: 水社起終點拱門計圈)
    if (this.road.isLapLoop && this.road.lapLength > 0 && this.playerZ < this.road.trackLength) {
      const crossedLap = Math.min(
        this.road.totalLaps,
        Math.floor(this.playerZ / this.road.lapLength) + 1,
      );
      if (crossedLap > this.currentLap) {
        const lapSplitSec = this.raceTime - this.lapStartTimeSec;
        this.lastLapTimeSec = lapSplitSec;
        this.lapStartTimeSec = this.raceTime;
        this.currentLap = crossedLap;
        const isFinal = crossedLap === this.road.totalLaps;
        const splitMin = Math.floor(lapSplitSec / 60);
        const splitRem = (lapSplitSec % 60).toFixed(1).padStart(4, '0');
        this.audio.playLapComplete(isFinal);
        this.showBanner(
          isFinal
            ? `🔔 進入最終圈！第 ${crossedLap}/${this.road.totalLaps} 圈（上圈 ${splitMin}:${splitRem}）全力衝刺回水社！`
            : `🔄 通過水社起終點！進入第 ${crossedLap}/${this.road.totalLaps} 圈（單圈 ${splitMin}:${splitRem}）`,
          3.2,
        );
        this.addCallout(
          isFinal ? `🔔 FINAL LAP！第 ${crossedLap}/${this.road.totalLaps} 圈` : `🔄 第 ${crossedLap}/${this.road.totalLaps} 圈！`,
          '#38bdf8',
          0.5,
          0.44,
        );
      }
    }

    // Shuishe Sprint King timed segment on Sun Moon Lake wooden boardwalk (水社段衝刺王)
    if (this.route.id === 'sun_moon_lake') {
      this.stepShuisheSprintChallenge(dt, speedKmh);
    }

    // Check finish line!
    if (this.playerZ >= this.road.trackLength) {
      this.finishRace();
      return;
    }

    // Update HUD at ~20Hz
    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.05) {
      this.hudThrottle = 0;
      this.ui.updateHud(this.buildHudSnapshot());
    }
  }

  private stepShuisheSprintChallenge(dt: number, speedKmh: number): void {
    const sp = this.shuisheSprint;
    if (sp.resultTimer > 0) {
      sp.resultTimer = Math.max(0, sp.resultTimer - dt);
      if (sp.resultTimer <= 0 && sp.phase === 'finished') {
        sp.phase = 'idle';
      }
    }

    const lapLen = Math.max(1, this.road.lapLength > 0 ? this.road.lapLength : this.road.trackLength);
    const lapIdx = Math.floor(this.playerZ / lapLen);
    const lapPct = (this.playerZ % lapLen) / lapLen;
    const START_PCT = 0.08;
    const END_PCT = 0.18;

    // Trigger timed sprint segment upon entering the Shuishe wooden boardwalk start gate
    if (sp.phase !== 'active' && !sp.completedLaps.has(lapIdx) && lapPct >= START_PCT && lapPct < END_PCT - 0.005) {
      sp.phase = 'active';
      sp.activeLap = lapIdx;
      sp.startTimeSec = this.raceTime;
      sp.elapsedSec = 0;
      sp.progressFrac = Math.max(0, Math.min(1, (lapPct - START_PCT) / (END_PCT - START_PCT)));
      sp.peakSpeedKmh = speedKmh;
      sp.speedSumKmh = speedKmh;
      sp.speedSamples = 1;
      sp.resultTimer = 0;
      this.audio.playLapComplete(false);
      this.addCallout('⚡ 水社段衝刺王・計時開始！全力抽車！', '#fde047', 0.5, 0.44);
      this.showBanner(`⚡ 水社段衝刺王開跑！目標 ${SHUISHE_SPRINT_TARGET_SEC.toFixed(1)}s・征服木棧道！`, 2.6);
      return;
    }

    if (sp.phase === 'active') {
      sp.elapsedSec = Math.max(0, this.raceTime - sp.startTimeSec);
      sp.peakSpeedKmh = Math.max(sp.peakSpeedKmh, speedKmh);
      sp.speedSumKmh += speedKmh;
      sp.speedSamples += 1;
      const effPct = lapIdx > sp.activeLap ? END_PCT : lapPct;
      sp.progressFrac = Math.max(0, Math.min(1, (effPct - START_PCT) / (END_PCT - START_PCT)));

      // Crossed the Shuishe Sprint King finish gate!
      if (lapPct >= END_PCT || lapIdx > sp.activeLap) {
        sp.completedLaps.add(sp.activeLap);
        const timeSec = Number(Math.max(1.5, sp.elapsedSec).toFixed(2));
        const peakSpeedKmh = Number(sp.peakSpeedKmh.toFixed(1));
        const avgSpeedKmh = Number((sp.speedSumKmh / Math.max(1, sp.speedSamples)).toFixed(1));
        const char = getCharacterById(this.save.selectedCharId);

        const prevBest = this.save.shuisheSprintBestSec;
        const isNewRecord = prevBest === null || timeSec < prevBest;
        const beatTarget = timeSec <= SHUISHE_SPRINT_TARGET_SEC;

        const entryId = `player_${Date.now()}`;
        const board = [...(this.save.shuisheSprintLeaderboard ?? [])];
        board.push({
          id: entryId,
          name: `${char.name}（玩家）`,
          characterId: char.id,
          isPlayer: true,
          timeSec,
          peakSpeedKmh,
          avgSpeedKmh,
          recordedAt: Date.now(),
        });
        board.sort((a, b) => a.timeSec - b.timeSec);
        const trimmed = board.slice(0, 8);
        const rankIdx = trimmed.findIndex((e) => e.id === entryId);
        const rank = rankIdx >= 0 ? rankIdx + 1 : trimmed.length + 1;

        this.save.shuisheSprintLeaderboard = trimmed;
        if (isNewRecord) {
          this.save.shuisheSprintBestSec = timeSec;
        }
        if (beatTarget || rank === 1) {
          this.save.shuisheSprintBadgeEarned = true;
        }

        const bonusCoins = rank === 1 ? 120 : isNewRecord ? 100 : beatTarget ? 80 : 30;
        this.save.coins += bonusCoins;
        void persistPlayerSave(this.save);

        const badgeTitle =
          rank === 1
            ? '👑 水社段衝刺王'
            : beatTarget
              ? '⚡ 水社段衝刺達標'
              : '🚴 木棧道完賽計時';

        const summary: SprintChallengeSummary = {
          segmentName: '水社段衝刺王',
          timeSec,
          targetTimeSec: SHUISHE_SPRINT_TARGET_SEC,
          peakSpeedKmh,
          avgSpeedKmh,
          rank,
          totalEntries: trimmed.length,
          beatTarget,
          isNewRecord,
          bonusCoins,
          badgeTitle,
        };

        sp.phase = 'finished';
        sp.progressFrac = 1;
        sp.lastResult = summary;
        sp.resultTimer = 5.4;
        if (!sp.bestThisRace || timeSec < sp.bestThisRace.timeSec) {
          sp.bestThisRace = summary;
        }

        this.audio.playLapComplete(beatTarget || rank === 1);
        if (isNewRecord || rank === 1) {
          this.audio.playUpgrade();
        }

        const headline = isNewRecord
          ? `👑 新紀錄！水社段衝刺王第 ${rank} 名・${timeSec.toFixed(2)}s（+🪙${bonusCoins}）`
          : beatTarget
            ? `⚡ 水社段衝刺達標！第 ${rank} 名・${timeSec.toFixed(2)}s（+🪙${bonusCoins}）`
            : `🚴 水社段計時完成：${timeSec.toFixed(2)}s・第 ${rank} 名（+🪙${bonusCoins}）`;
        this.addCallout(headline, rank === 1 || isNewRecord ? '#ffd426' : '#4ade80', 0.5, 0.42);
        this.showBanner(`${badgeTitle}｜${timeSec.toFixed(2)}s・極速 ${peakSpeedKmh.toFixed(1)} km/h｜獎勵 +🪙${bonusCoins}`, 3.8);
      }
    }
  }

  private getCurrentSegment() {
    const idx = Math.max(
      0,
      Math.min(this.road.segments.length - 1, Math.floor(this.playerZ / SEGMENT_LENGTH)),
    );
    return this.road.segments[idx];
  }

  private computeRank(): number {
    let ahead = 0;
    for (const npc of this.road.npcs) {
      if (npc.z > this.playerZ) ahead++;
    }
    return ahead + 1;
  }

  private buildPodiumEntries(rank: number): PodiumEntry[] {
    const playerChar = getCharacterById(this.save.selectedCharId);
    const sortedNpcs = [...this.road.npcs].sort((a, b) => b.z - a.z);
    const fallbackRivals = CHARACTERS.filter((c) => c.id !== playerChar.id);
    const fallbackPalette = ['#0ea5e9', '#ec4899', '#22c55e', '#f97316', '#8b5cf6'];
    const usedNames = new Set<string>();
    const usedColors = new Set<string>();
    const entries: PodiumEntry[] = [];

    if (rank >= 1 && rank <= 3) {
      usedNames.add(playerChar.name);
      usedColors.add(playerChar.accentColor);
    }

    let npcCursor = 0;
    let fallbackCursor = 0;

    for (const spot of [1, 2, 3] as const) {
      if (spot === rank) {
        entries.push({
          rank: spot,
          name: playerChar.name,
          isPlayer: true,
          characterId: playerChar.id,
          accentColor: playerChar.accentColor,
          title: playerChar.title,
          outfitVariant: 0,
        });
        continue;
      }

      // Pick the next highest-finishing NPC with a distinct name
      let picked: (typeof sortedNpcs)[number] | undefined;
      while (npcCursor < sortedNpcs.length) {
        const candidate = sortedNpcs[npcCursor++];
        if (!usedNames.has(candidate.name)) {
          picked = candidate;
          break;
        }
      }

      if (picked) {
        usedNames.add(picked.name);
        const rosterChar = picked.characterId ? getCharacterById(picked.characterId) : undefined;
        let color = picked.accentColor ?? rosterChar?.accentColor ?? NPC_TIER_COLORS[picked.tier];
        if (usedColors.has(color)) {
          const alt = fallbackPalette.find((c) => !usedColors.has(c));
          if (alt) color = alt;
        }
        usedColors.add(color);

        entries.push({
          rank: spot,
          name: picked.name,
          isPlayer: false,
          characterId: picked.characterId,
          npcTier: picked.tier,
          accentColor: color,
          title: rosterChar ? rosterChar.title : NPC_TIER_LABELS[picked.tier].replace(/★/g, ''),
          outfitVariant: picked.id % 4,
        });
      } else {
        const fallback = fallbackRivals[fallbackCursor++ % fallbackRivals.length];
        usedNames.add(fallback.name);
        usedColors.add(fallback.accentColor);
        entries.push({
          rank: spot,
          name: fallback.name,
          isPlayer: false,
          characterId: fallback.id,
          npcTier: 'pro',
          accentColor: fallback.accentColor,
          title: fallback.title,
          outfitVariant: spot,
        });
      }
    }
    return entries;
  }

  private finishRace(dnf = false): void {
    this.audio.stopRideAmbience();
    const rank = this.computeRank();
    const totalRacers = this.road.npcs.length + 1;
    const rankBonus = dnf ? 0 : rank === 1 ? 120 : rank === 2 ? 75 : rank === 3 ? 45 : 15;
    const coinsEarned = dnf ? Math.round(this.route.rewardCoins * 0.25) : this.route.rewardCoins + rankBonus;

    this.save.coins += coinsEarned;
    this.save.totalRaces += 1;

    const existing = this.save.medals[this.route.id];
    const isNewMedal = !dnf && !existing;
    if (!dnf) {
      this.save.medals[this.route.id] = {
        routeId: this.route.id,
        medalName: this.route.medalName,
        bestRank: existing ? Math.min(existing.bestRank, rank) : rank,
        bestTimeSec: existing ? Math.min(existing.bestTimeSec, this.raceTime) : this.raceTime,
        earnedAt: existing ? existing.earnedAt : Date.now(),
      };
    }

    void persistPlayerSave(this.save);

    const checkedSpots = this.road.photoSpots.filter((s) => s.checkedIn);
    this.lastResult = {
      routeId: this.route.id,
      routeName: this.route.name,
      rank,
      totalRacers,
      timeSec: this.raceTime,
      coinsEarned: coinsEarned + this.photoCoinsEarnedThisRace,
      medalName: dnf ? '關門殘念（未獲獎牌）' : this.route.medalName,
      isNewMedal,
      topSpeedKmh: this.topSpeedKmh,
      podiumEntries: this.buildPodiumEntries(rank),
      dnf,
      sprintSummary: this.shuisheSprint.bestThisRace ?? undefined,
      photoSpotsChecked: checkedSpots.length,
      photoSpotsTotal: this.road.photoSpots.length,
      photoSpotNames: checkedSpots.map((s) => s.name),
    };

    if (dnf) {
      this.screen = 'podium';
      this.modal = 'none';
      this.podiumTime = 0;
      this.podiumAutoPopped = true;
      this.podiumPopCount = 0;
      this.renderer.resetPodium();
      this.audio.playBgm('none');
      this.refreshUi();
      return;
    }

    this.beginVictoryParade(rank);
  }

  private beginVictoryParade(rank: number): void {
    this.screen = 'victory';
    this.modal = 'none';
    this.paradeTime = 0;
    this.paradeZ = 0;
    this.paradeWaveTimer = 1.8;
    this.paradeCheerCooldown = 2.6;
    this.paradeWaveIndex = 0;
    this.playerX = 0;
    this.playerBubble = rank === 1 ? '奪冠啦！謝謝中台灣的鄉親！' : '順利完賽！感謝大家熱情歡呼！';
    this.playerBubbleExpr = 'laugh';
    this.renderer.resetParade();
    this.renderer.triggerParadeBurst(44);
    this.audio.playVictoryFanfare();
    this.audio.playParadeCheerBurst(true);
    this.audio.playBgm('victory');
    this.syncPrevRenderState();
    this.refreshUi();
  }

  public startVictoryParade(rank = 1): void {
    this.audio.stopRideAmbience();
    const clampedRank = Math.max(1, Math.min(6, Math.round(rank)));
    const totalRacers = this.road.npcs.length + 1;
    if (!this.lastResult) {
      this.lastResult = {
        routeId: this.route.id,
        routeName: this.route.name,
        rank: clampedRank,
        totalRacers,
        timeSec: Math.max(48.5, this.raceTime),
        coinsEarned: this.route.rewardCoins + (clampedRank === 1 ? 120 : 45),
        medalName: this.route.medalName,
        isNewMedal: !this.save.medals[this.route.id],
        topSpeedKmh: Math.max(52, this.topSpeedKmh),
        podiumEntries: this.buildPodiumEntries(clampedRank),
      };
    } else {
      this.lastResult.rank = clampedRank;
    }
    this.beginVictoryParade(clampedRank);
  }

  public waveParade(): void {
    if (this.screen !== 'victory') return;
    this.paradeWaveTimer = 1.65;
    this.paradeCheerCooldown = 3.2;
    this.paradeWaveIndex = (this.paradeWaveIndex + 1) % PARADE_WAVE_LINES.length;
    this.playerBubble = PARADE_WAVE_LINES[this.paradeWaveIndex];
    this.playerBubbleExpr = 'laugh';
    this.renderer.triggerParadeBurst(42);
    this.audio.playParadeCheerBurst(true);
    navigator.vibrate?.(15);
  }

  public enterPodium(): void {
    this.audio.stopRideAmbience();
    if (!this.lastResult) {
      const rank = 1;
      const totalRacers = this.road.npcs.length + 1;
      this.lastResult = {
        routeId: this.route.id,
        routeName: this.route.name,
        rank,
        totalRacers,
        timeSec: Math.max(42.5, this.raceTime),
        coinsEarned: this.route.rewardCoins + 120,
        medalName: this.route.medalName,
        isNewMedal: !this.save.medals[this.route.id],
        topSpeedKmh: Math.max(52, this.topSpeedKmh),
        podiumEntries: this.buildPodiumEntries(rank),
      };
    }
    this.screen = 'podium';
    this.modal = 'none';
    this.podiumTime = 0;
    this.podiumAutoPopped = false;
    this.podiumPopCount = 0;
    this.renderer.resetPodium();
    this.audio.playPodiumFanfare();
    this.audio.playBgm('victory');
    this.refreshUi();
  }

  public popChampagne(clientX?: number, clientY?: number): void {
    if (this.screen !== 'podium' || !this.lastResult) return;
    this.unlockAudio();
    this.podiumPopCount += 1;
    this.renderer.triggerChampagnePop(this.lastResult, clientX, clientY);
    this.audio.playChampagnePop();
    navigator.vibrate?.(18);
  }

  /**
   * Fair personality-based NPC target power (ZERO rubber-banding!).
   * Respects the exact same Bonking 55% FTP cap, W' anaerobic battery, and Yellow Resistance rules.
   */
  private computeNpcTargetPower(
    npc: NpcEntity,
    realGradePct: number,
    progress: number,
    draft: RiderDraftingResult,
  ): number {
    const phys = npc.physiology;
    const ftp = phys.ftpWatts;

    // 1) Bonking locks NPC maximum output at 55% FTP too!
    if (phys.bonking) {
      return ftp * 0.55;
    }

    // 2) Steep fast downhill while leading -> coast into Supertuck to recover stamina & W'
    if (realGradePct <= -3.2 && npc.speedMs * 3.6 >= 58 && !draft.isDrafting) {
      return 0;
    }

    const wPrimeFrac = phys.wPrimeJ / Math.max(1, phys.wPrimeMaxJ);
    let ratio = 0.88;

    if (npc.personality === 'breakaway') {
      // 兔子突圍型: Attacks early (0-35% race) burning W', then paces to recover if W' dips
      if (progress < 0.38 && wPrimeFrac > 0.28 && phys.resistanceYellow > 22) {
        ratio = 1.24;
      } else if (wPrimeFrac < 0.25) {
        ratio = 0.78;
      } else {
        ratio = 0.96;
      }
    } else if (npc.personality === 'domestique') {
      // 穩定領騎副將: Steady metronomic tempo around 90-96% FTP, never wastes W'
      ratio = draft.isDrafting ? 0.82 : 0.93;
    } else if (npc.personality === 'climber') {
      // 純爬坡手: Conserves on flats/descents, attacks steeply whenever uphill > 3%
      if (realGradePct > 3.0 && wPrimeFrac > 0.2 && phys.resistanceYellow > 18) {
        ratio = 1.22 + Math.min(0.18, (realGradePct - 3.0) * 0.025);
      } else if (realGradePct < -1.5) {
        ratio = 0.65;
      } else {
        ratio = draft.isDrafting ? 0.78 : 0.86;
      }
    } else {
      // 終點衝刺手 (sprinter): Conserves in the draft for first 75%, then unleashes huge sprint!
      if (progress >= 0.76 && wPrimeFrac > 0.08 && phys.resistanceYellow > 8) {
        ratio = 1.48;
      } else if (draft.isDrafting) {
        ratio = 0.76;
      } else {
        ratio = 0.86;
      }
    }

    // Respect W' & Yellow Resistance limits identically to player
    let watts = ftp * ratio;
    if (phys.wPrimeJ <= 20 && watts > ftp) {
      watts = ftp * 0.96;
    }
    if (phys.resistanceYellow <= 2 && watts > ftp * 0.84) {
      watts = ftp * 0.84;
    }
    return watts;
  }

  private autoShiftNpcDrivetrain(npc: NpcEntity, realGradePct: number): void {
    const dtState = npc.drivetrain;
    const gear = getGearMetrics(dtState.frontIndex, dtState.rearIndex);
    const rpm = (npc.speedMs * 60) / Math.max(0.5, gear.developmentM);
    const maxRear = TUNING_CONFIG.cassette.length - 1;
    if (rpm < 78) {
      if (dtState.frontIndex === 1 && (realGradePct > 4 || dtState.rearIndex <= 2)) {
        dtState.frontIndex = 0;
        dtState.rearIndex = Math.min(maxRear, dtState.rearIndex + 3);
      } else if (dtState.rearIndex > 0) {
        dtState.rearIndex -= 1;
      }
    } else if (rpm > 100) {
      if (dtState.frontIndex === 0 && dtState.rearIndex >= maxRear - 2 && realGradePct < 2.5) {
        dtState.frontIndex = 1;
        dtState.rearIndex = Math.max(0, dtState.rearIndex - 3);
      } else if (dtState.rearIndex < maxRear) {
        dtState.rearIndex += 1;
      }
    }
  }

  private updateNpcPelotonLane(npc: NpcEntity, dt: number): void {
    // Look for a rider 0.8m–3.4m ahead to draft behind (or pull around if significantly faster)
    let bestTargetX: number | null = null;
    let bestDistM = Infinity;
    let frontSpeedMs = 0;

    const considerAhead = (aheadZ: number, aheadX: number, aheadSpeedMs: number) => {
      const distM = (aheadZ - npc.z) / TUNING_CONFIG.worldUnitsPerMeter;
      if (distM >= 0.7 && distM <= 3.6 && distM < bestDistM) {
        bestDistM = distM;
        bestTargetX = aheadX;
        frontSpeedMs = aheadSpeedMs;
      }
    };

    considerAhead(this.playerZ, this.playerX, this.telemetry.speedMs);
    for (const other of this.road.npcs) {
      if (other.id === npc.id) continue;
      considerAhead(other.z, other.offsetX, other.speedMs);
    }

    if (bestTargetX !== null) {
      // If NPC is actively attacking/sprinting faster than front rider, pull out to pass; otherwise slot into slipstream!
      if (npc.sprinting && npc.speedMs > frontSpeedMs + 0.4) {
        const passDir = bestTargetX > 0 ? -1 : 1;
        npc.targetOffsetX = Math.max(-0.78, Math.min(0.78, bestTargetX + passDir * 0.45));
      } else {
        npc.targetOffsetX = Math.max(-0.78, Math.min(0.78, bestTargetX));
      }
    } else if (Math.random() < 0.004) {
      npc.targetOffsetX = (Math.random() - 0.5) * 0.9;
    }

    npc.offsetX += (npc.targetOffsetX - npc.offsetX) * Math.min(1, dt * 1.9);
  }

  private buildHudSnapshot(): HudSnapshot {
    const progress = Math.max(0, Math.min(1, this.playerZ / Math.max(1, this.road.trackLength)));
    const totalGameKm = this.route.distanceKm * this.road.totalLaps;
    const totalRealKm = this.route.realDistanceKm * this.road.totalLaps;
    const distKm = Math.min(totalGameKm, progress * totalGameKm);
    const realDistKm = Math.min(totalRealKm, progress * totalRealKm);
    const activeSpan = this.getActiveTrackSegmentSpan(this.playerZ);
    const activeSpec = activeSpan?.spec ?? this.route.segments[0];
    const elevationM = Math.round(this.computeRouteAltitudeM(this.route, progress));
    const char = getCharacterById(this.save.selectedCharId);
    let weatherLabel = '☀️ 晴朗';
    if (this.weather.phaseLabel) weatherLabel = this.weather.phaseLabel;
    else if (this.weather.isRaining) weatherLabel = '⛈️ 山區暴雨';
    else if (this.weather.headlightOn) weatherLabel = '🔦 夜間高流明車燈';
    else if (this.route.sceneryStyle === 'wuling' && progress > 0.55) weatherLabel = '☁️ 高山雲海';
    else if (this.weather.windMs <= -4) weatherLabel = `🌬️ 順風 ${this.weather.windMs.toFixed(0)}m/s`;
    else if (this.weather.headwind > 0.5) weatherLabel = '💨 強側逆風';

    const cutOffRemainingSec =
      this.route.cutOffTimeSec !== undefined
        ? Math.max(0, this.route.cutOffTimeSec - this.raceTime)
        : null;

    const finishLandmark =
      this.route.id === 'route_139'
        ? '鳳山寺'
        : this.route.id === 'wuling_west'
          ? '武嶺 3275m'
          : this.route.id === 'fengguizui'
            ? '風櫃嘴展望台'
            : this.route.segments[this.route.segments.length - 1]?.label ?? `${this.route.name}終點`;

    return {
      routeName: this.route.name.replace(/\s+/g, ''),
      finishLandmark,
      speedKmh: this.telemetry.speedKmh,
      gradePct: this.telemetry.realGradePct,
      elevationM,
      showElevation: this.route.elevationPeakM >= 400,
      ambientTempC: this.ambientTempC,
      coldStress: this.coldStress,
      coldWarningActive: this.coldWarningActive,
      highwayCode: this.route.highwayCode,
      distanceKm: distKm,
      totalKm: totalGameKm,
      realDistanceKm: realDistKm,
      realTotalKm: totalRealKm,
      compressionRatio: this.route.compressionRatio,
      currentSegmentOrder: activeSpec?.order ?? 1,
      currentSegmentLabel: activeSpec?.label ?? '',
      totalSegments: this.route.segments.length,
      rank: this.computeRank(),
      totalRacers: this.road.npcs.length + 1,
      stamina: this.stamina,
      // Stage 2: Three-Layer Physiology
      staminaGreen: this.physiology.staminaGreen,
      resistanceYellow: this.physiology.resistanceYellow,
      fatigueCeilingBlue: this.physiology.fatigueCeiling,
      wPrimeKj: this.physiology.wPrimeJ / 1000,
      wPrimeMaxKj: this.physiology.wPrimeMaxJ / 1000,
      ftpWatts: this.physiology.ftpWatts,
      skibaTauSec: this.physiology.skibaTauSec,
      bonking: this.physiology.bonking,
      lowStaminaWarning: this.physiology.staminaGreen < 65,
      // Stage 4: Hypoxia, Cut-Off Timer, Dynamic Night/Headlight & Wind
      hypoxiaFactor: this.hypoxiaFactor,
      cutOffRemainingSec,
      headlightOn: this.weather.headlightOn,
      windMs: this.weather.windMs,
      phaseLabel: this.weather.phaseLabel ?? '',
      // Stage 2: Active Supply Cooldowns
      waterCooldownSec: this.waterCooldownSec,
      waterCooldownMaxSec: TUNING_CONFIG.waterCooldownSec,
      gelCooldownSec: this.gelCooldownSec,
      gelCooldownMaxSec: TUNING_CONFIG.gelCooldownSec,
      // Stage 2: Drafting & Supertuck
      draftingPct: this.playerDraft.draftingPct,
      draftPosition: this.playerDraft.positionInLine,
      draftIsDrafting: this.playerDraft.isDrafting,
      draftIsLeaderPush: this.playerDraft.isLeaderWithDrafter,
      draftReductionPct: Math.round(this.playerDraft.effectiveDragReduction * 100),
      draftSavedWatts: this.telemetry.draftSavedWatts,
      supertuckActive: this.supertuckActive,
      coasting: this.coasting,
      ultimateGauge: this.ultimateGauge,
      ultimateActive: this.ultimateTimer > 0,
      ultimateRemainingFrac: this.ultimateTimer / Math.max(0.1, this.ultimateDurationSec),
      ultimateSkillName: char.ultimate.shortName,
      ultimatePrimaryColor: char.ultimate.primaryColor,
      ultimateSecondaryColor: char.ultimate.secondaryColor,
      isLapMode: this.road.isLapLoop,
      currentLap: this.currentLap,
      totalLaps: this.road.totalLaps,
      currentLapTimeSec: Math.max(0, this.raceTime - this.lapStartTimeSec),
      lastLapTimeSec: this.lastLapTimeSec,
      activePickup: this.activePickup,
      secondaryPickup: this.secondaryPickup,
      pickupFlash: this.pickupDisplayTimer > 3.9,
      coins: this.save.coins,
      weatherLabel,
      bannerText: this.bannerText,
      muted: this.audio.isMuted(),
      powerWatts: this.telemetry.powerWatts,
      cadenceRpm: this.telemetry.cadenceRpm,
      cadenceZone: this.telemetry.cadenceZone,
      cadenceZoneLabel: this.telemetry.cadenceZoneLabel,
      cadenceEfficiency: this.telemetry.cadenceEfficiency,
      airDensityRho: this.telemetry.airDensityRho,
      aeroPowerW: this.telemetry.aeroPowerW,
      rollingPowerW: this.telemetry.rollingPowerW,
      gravityPowerW: this.telemetry.gravityPowerW,
      gearLabel: this.telemetry.gearLabel,
      frontTeeth: this.telemetry.frontTeeth,
      rearTeeth: this.telemetry.rearTeeth,
      shiftRecommendation: this.telemetry.shiftRecommendation,
      shiftHintText: this.telemetry.shiftHintText,
      debugOpen: this.debugOpen,
      riderMood: this.computeRiderMood(),
      sprintChallenge: (() => {
        const sp = this.shuisheSprint;
        const visible = this.route.id === 'sun_moon_lake' && (sp.phase === 'active' || (sp.phase === 'finished' && sp.resultTimer > 0));
        const refSec = this.save.shuisheSprintBestSec ?? SHUISHE_SPRINT_TARGET_SEC;
        const paceDeltaSec =
          sp.phase === 'active' && sp.progressFrac > 0.04
            ? Number((sp.elapsedSec - refSec * sp.progressFrac).toFixed(2))
            : null;
        return {
          visible,
          phase: sp.phase,
          elapsedSec: sp.elapsedSec,
          progressFrac: sp.progressFrac,
          peakSpeedKmh: sp.peakSpeedKmh,
          targetTimeSec: SHUISHE_SPRINT_TARGET_SEC,
          bestTimeSec: this.save.shuisheSprintBestSec,
          paceDeltaSec,
          result: sp.lastResult,
        };
      })(),
    };
  }

  private refreshUi(): void {
    this.ui.renderScreen(
      this.screen,
      this.modal,
      this.save,
      this.buildHudSnapshot(),
      this.lastResult,
      this.gameMode,
      this.selectedLaps,
    );
  }

  private lerpValue(prev: number, curr: number, alpha: number, maxDelta?: number): number {
    if (maxDelta !== undefined && Math.abs(curr - prev) > maxDelta) {
      return curr;
    }
    return prev + (curr - prev) * alpha;
  }

  private render(alpha = 1): void {
    const a = this.screen === 'paused' ? 1 : Math.max(0, Math.min(1, alpha));
    const interpZ = this.lerpValue(this.prevPlayerZ, this.playerZ, a, 1200);
    const interpX = this.lerpValue(this.prevPlayerX, this.playerX, a, 1.0);
    const interpSky = this.lerpValue(this.prevSkyOffset, this.skyOffset, a, 5);
    const interpCadence = this.lerpValue(this.prevCadencePhase, this.cadencePhase, a, 20);
    const camSnap = lerpCameraSnapshot(this.prevCameraSnap, this.cameraRig.snapshot(), a);
    const riderSnap = lerpRiderVisualSnapshot(this.prevRiderVisualSnap, this.riderVisualRig.snapshot(), a);

    const input = this.getEffectiveInput();
    const steerInput = this.screen === 'playing' ? (input.right ? 1 : 0) - (input.left ? 1 : 0) : 0;
    const progress = Math.max(0, Math.min(1, interpZ / Math.max(1, this.road.trackLength)));
    const seg = this.getCurrentSegment();
    const equippedBike = getBikeById(this.save.selectedBikeId);
    const equippedWheel = getWheelById(this.save.selectedWheelId);

    this.renderer.render({
      route: this.route,
      character: getCharacterById(this.save.selectedCharId),
      frameLevel: this.save.frameLevel,
      isAeroLegend: Boolean(equippedBike.isAeroLegend || FRAME_UPGRADES[this.save.frameLevel]?.isAeroLegend),
      paintColor: getPaintColorById(this.save.paintColorId),
      paintFinish: this.save.paintFinishId,
      paintPattern: this.save.paintPatternId,
      bikeStickers: this.save.bikeStickers,
      wheelRimDepthMm: equippedWheel.rimDepthMm,
      wheelTier: equippedWheel.tier,
      wheelSpecialty: equippedWheel.specialty,
      rotorStyle: equippedWheel.rotorStyle,
      bikeTubeProfile: equippedBike.tubeProfile,
      riderMood: this.computeRiderMood(),
      pickupSparkleTimer: this.pickupSparkleTimer,
      pickupSparkleColor: this.pickupSparkleColor,
      photoCheckInFx: this.photoCheckInFx,
      checkedPhotoSpotIds: this.checkedPhotoSpotIds,
      segments: this.road.segments,
      items: this.screen === 'title' ? [] : this.road.items,
      npcs: this.screen === 'title' ? [] : this.road.npcs,
      minimapPoints: this.road.minimapPoints,
      trackLength: this.road.trackLength,
      isLapLoop: this.road.isLapLoop,
      lapLength: this.road.lapLength,
      currentLap: this.currentLap,
      totalLaps: this.road.totalLaps,
      isPlaying: this.screen === 'playing' || this.screen === 'paused',
      playerZ: interpZ,
      playerX: interpX,
      speed: this.speed,
      maxSpeed: this.maxSpeed,
      grade: seg.grade,
      stamina: this.stamina,
      steerInput,
      sprinting: this.sprinting,
      coasting: this.coasting,
      supertuckActive: this.supertuckActive,
      bonking: this.physiology.bonking,
      draftingPct: this.playerDraft.draftingPct,
      draftTargetNpcId: this.playerDraft.frontRiderId,
      draftPosition: this.playerDraft.positionInLine,
      boostActive: this.boostTimer > 0,
      ultimateActive: this.ultimateTimer > 0,
      ultimateTimer: this.ultimateTimer,
      ultimateDurationSec: this.ultimateDurationSec,
      ultimateElapsedSec: this.ultimateElapsedSec,
      cadencePhase: interpCadence,
      hitFlashTimer: this.hitFlashTimer,
      shakeTimer: this.shakeTimer,
      weather: this.weather,
      skyOffset: interpSky,
      cameraPitch: camSnap.camPitch,
      cameraRoll: camSnap.camRoll,
      cameraX: camSnap.camX,
      cameraYaw: camSnap.camYaw,
      cameraFovDeg: camSnap.fovDeg,
      cameraShakeX: camSnap.shakeX,
      cameraShakeY: camSnap.shakeY,
      speedFxIntensity: camSnap.speedFxIntensity,
      vignetteIntensity: camSnap.vignetteIntensity,
      redZoneIntensity: camSnap.redZoneIntensity,
      riderLeanRad: riderSnap.leanRad,
      riderStandingBlend: riderSnap.standingBlend,
      riderDraftStanceBlend: riderSnap.draftStanceBlend,
      riderSupertuckBlend: riderSnap.supertuckBlend,
      progress,
      callouts: this.callouts,
      smashedDebris: this.smashedDebris,
      playerBubble: this.playerBubble,
      playerBubbleExpr: this.playerBubbleExpr,
      animeCutIn: this.animeCutIn,
      isParade: this.screen === 'victory',
      paradeTime: this.paradeTime,
      paradeZ: this.paradeZ,
      paradeWaveTimer: this.paradeWaveTimer,
      isPodium: this.screen === 'podium',
      podiumTime: this.podiumTime,
      raceResult: this.lastResult,
      altitudeM: this.computeRouteAltitudeM(this.route, progress),
      ambientTempC: this.ambientTempC,
      coldIntensity: this.screen === 'playing' || this.screen === 'paused'
        ? Math.max(0, Math.min(1, (10.5 - this.ambientTempC) / 7.8))
        : 0,
      coldWarningActive: this.coldWarningActive,
    });
  }

  private registerWindowHandle(): void {
    const self = this;
    const handle: GameHandle = {
      get state() {
        const cam = self.cameraRig.snapshot();
        const riderVis = self.riderVisualRig.snapshot();
        const profile = self.computePlayerPhysicsProfile();
        const char = getCharacterById(self.save.selectedCharId);
        const cutOffRemainingSec =
          self.route.cutOffTimeSec !== undefined
            ? Number(Math.max(0, self.route.cutOffTimeSec - self.raceTime).toFixed(1))
            : null;
        return {
          screen: self.screen,
          modal: self.modal,
          score: self.save.coins,
          coins: self.save.coins,
          speedKmh: Math.round(self.telemetry.speedKmh),
          stamina: Math.round(self.stamina),
          staminaGreen: Number(self.physiology.staminaGreen.toFixed(1)),
          resistanceYellow: Number(self.physiology.resistanceYellow.toFixed(1)),
          fatigueCeilingBlue: Number(self.physiology.fatigueCeiling.toFixed(1)),
          wPrimeKj: Number((self.physiology.wPrimeJ / 1000).toFixed(2)),
          wPrimeMaxKj: Number((self.physiology.wPrimeMaxJ / 1000).toFixed(2)),
          ftpWatts: self.baseFtpWatts,
          effectiveFtpWatts: self.physiology.ftpWatts,
          hypoxiaFactor: Number(self.hypoxiaFactor.toFixed(3)),
          totalMassKg: Number(profile.totalMassKg.toFixed(1)),
          effectiveCda: Number(profile.effectiveCda.toFixed(3)),
          sprintMultiplier: profile.sprintMultiplier,
          supplyEfficiency: profile.supplyEfficiency,
          skibaTauSec: Math.round(self.physiology.skibaTauSec),
          bonking: self.physiology.bonking,
          draftingPct: self.playerDraft.draftingPct,
          draftPosition: self.playerDraft.positionInLine,
          draftReductionPct: Math.round(self.playerDraft.effectiveDragReduction * 100),
          draftSavedWatts: self.telemetry.draftSavedWatts,
          supertuckActive: self.supertuckActive,
          coasting: self.coasting,
          waterCooldownSec: Number(self.waterCooldownSec.toFixed(1)),
          gelCooldownSec: Number(self.gelCooldownSec.toFixed(1)),
          npcCount: self.road.npcs.length,
          ultimateGauge: Math.round(self.ultimateGauge),
          ultimateActive: self.ultimateTimer > 0,
          ultimateName: char.ultimate.name,
          ultimateDurationSec: char.ultimate.durationSec,
          distanceKm: Number(
            ((self.playerZ / Math.max(1, self.road.trackLength)) * self.route.distanceKm * self.road.totalLaps).toFixed(2),
          ),
          totalKm: Number((self.route.distanceKm * self.road.totalLaps).toFixed(2)),
          realDistanceKm: Number(
            ((self.playerZ / Math.max(1, self.road.trackLength)) * self.route.realDistanceKm * self.road.totalLaps).toFixed(2),
          ),
          realTotalKm: Number((self.route.realDistanceKm * self.road.totalLaps).toFixed(1)),
          compressionRatio: self.route.compressionRatio,
          currentSegmentOrder: self.getActiveTrackSegmentSpan(self.playerZ)?.spec.order ?? 1,
          currentSegmentLabel: self.getActiveTrackSegmentSpan(self.playerZ)?.spec.label ?? '',
          currentSegmentEvent: self.getActiveTrackSegmentSpan(self.playerZ)?.spec.event ?? null,
          rank: self.computeRank(),
          isRaining: self.weather.isRaining,
          nightFactor: Number(self.weather.nightFactor.toFixed(2)),
          headlightOn: self.weather.headlightOn,
          windMs: Number(self.weather.windMs.toFixed(1)),
          cutOffRemainingSec,
          phaseLabel: self.weather.phaseLabel ?? '',
          player: {
            x: Number(self.playerX.toFixed(2)),
            z: Math.round(self.playerZ),
            sprinting: self.sprinting,
            coasting: self.coasting,
            supertuck: self.supertuckActive,
          },
          selectedChar: self.save.selectedCharId,
          selectedRoute: self.save.selectedRouteId,
          frameLevel: self.save.frameLevel,
          wheelLevel: self.save.wheelLevel,
          selectedBikeId: self.save.selectedBikeId,
          selectedWheelId: self.save.selectedWheelId,
          paintColorId: self.save.paintColorId,
          paintFinishId: self.save.paintFinishId,
          paintPatternId: self.save.paintPatternId,
          bikeStickers: structuredClone(self.save.bikeStickers),
          sprintSegmentActive: self.shuisheSprint.phase === 'active',
          sprintSegmentTimeSec: Number(self.shuisheSprint.elapsedSec.toFixed(2)),
          sprintBestSec: self.save.shuisheSprintBestSec,
          podiumPopCount: self.podiumPopCount,
          powerWatts: self.telemetry.powerWatts,
          cadenceRpm: self.telemetry.cadenceRpm,
          cadenceZone: self.telemetry.cadenceZone,
          gear: self.telemetry.gearLabel,
          frontTeeth: self.telemetry.frontTeeth,
          rearTeeth: self.telemetry.rearTeeth,
          airDensityRho: Number(self.telemetry.airDensityRho.toFixed(3)),
          altitudeM: self.telemetry.altitudeM,
          ambientTempC: self.ambientTempC,
          coldStress: Number(self.coldStress.toFixed(2)),
          shiftRecommendation: self.telemetry.shiftRecommendation,
          debugOpen: self.debugOpen,
          // Stage 3: 3A Game Feel telemetry
          cameraFovDeg: Number(cam.fovDeg.toFixed(1)),
          cameraLagX: Number((self.playerX - cam.camX).toFixed(3)),
          cameraYaw: Number(cam.camYaw.toFixed(3)),
          riderStance: riderVis.stance,
          riderLeanDeg: Number(((riderVis.leanRad * 180) / Math.PI).toFixed(1)),
          standingBlend: Number(riderVis.standingBlend.toFixed(2)),
          draftStanceBlend: Number(riderVis.draftStanceBlend.toFixed(2)),
          redZoneAudioActive: self.audio.isRedZoneAudioActive(),
          photoSpotsChecked: self.checkedPhotoSpotIds.size,
          photoSpotsTotal: self.road.photoSpots.length,
          discoveredLandmarksCount: self.save.discoveredLandmarks.length,
        };
      },
      tuning: TUNING_CONFIG,
      resetTuning: () => {
        resetTuningConfig();
        if (self.screen === 'playing') self.ui.updateHud(self.buildHudSnapshot());
      },
      toggleDebug: (open?: boolean) => self.toggleDebug(open),
      shiftGear: (action) => {
        self.queueShift(action);
      },
      useWater: () => self.useWater(),
      useGel: () => self.useGel(),
      setCoasting: (coasting: boolean) => self.setCoasting(coasting),
      sim(seconds: number) {
        const stepDt = TUNING_CONFIG.fixedDt;
        const steps = Math.max(1, Math.round(seconds / stepDt));
        for (let i = 0; i < steps; i++) {
          self.capturePrevRenderState();
          self.step(stepDt);
        }
        self.syncPrevRenderState();
        self.render(1);
        if (self.screen === 'playing') {
          self.ui.updateHud(self.buildHudSnapshot());
        }
      },
      pause: () => self.pause(),
      resume: () => self.resume(),
      startRace: (routeId?: string) => self.startRace(routeId),
      openModal: (modal: ModalKind) => {
        self.modal = modal;
        self.refreshUi();
      },
      startVictoryParade: (rank?: number) => self.startVictoryParade(rank),
      waveParade: () => self.waveParade(),
      goToPodium: () => self.enterPodium(),
      popChampagne: () => self.popChampagne(),
      fillUltimate: () => {
        self.ultimateGauge = 100;
        self.ultimateReadyNotified = true;
        if (self.screen === 'playing') {
          self.ui.updateHud(self.buildHudSnapshot());
        }
      },
      triggerUltimate: () => self.triggerUltimate(),
      selectCharacter: (id: CharacterId) => {
        self.save.selectedCharId = id;
        self.road = buildRoadForRoute(self.route, id);
        if (self.screen === 'playing') {
          const prof = self.computePlayerPhysicsProfile();
          self.baseFtpWatts = prof.baseFtpWatts;
          self.physiology.ftpWatts = Math.round(prof.baseFtpWatts * self.hypoxiaFactor);
          self.ui.updateHud(self.buildHudSnapshot());
        } else {
          self.refreshUi();
        }
      },
    };
    window.game = handle;
  }
}
