import { createAudio, type AudioManager } from '@pillowfort/web-kit/audio';
import type { CharacterId } from './types';

export interface RideAmbienceParams {
  speedMs: number;
  speedKmh: number;
  cadenceRpm: number;
  powerWatts: number;
  ftpWatts: number;
  sprinting: boolean;
  coasting: boolean;
  isDrafting: boolean;
  draftDragReduction: number;
  wPrimeFrac: number; // 0..1 (Red Zone heartbeat fades in below 0.25)
  headwind: number;
  windForce: number;
  rainIntensity: number;
  grade: number;
  dt: number;
  wheelRatchetTier?: 1 | 2 | 3;
  wheelRatchetPitchHz?: number;
}

export type BgmSlotId = 'mainMenu' | 'normalTrack' | 'alpineBoss';

export interface BgmTrackSlot {
  id: BgmSlotId;
  label: string;
  key: string;
  url: string;
  volume: number;
  synthFallback: 'opening' | 'ride';
}

/**
 * Reserved BGM_TRACKS audio slots (主畫面 / 一般賽道 / 高山魔王關).
 * Played on a dedicated BGM gain bus separate from Web Audio SFX (gear shift, freehub ratchet, wind).
 */
export const BGM_TRACKS: Record<BgmSlotId, BgmTrackSlot> = {
  mainMenu: {
    id: 'mainMenu',
    label: '主畫面純演奏配樂',
    key: 'bgm_main_menu',
    url: 'assets/audio/bgm_sunny_ride.mp3',
    volume: 0.24,
    synthFallback: 'opening',
  },
  normalTrack: {
    id: 'normalTrack',
    label: '一般賽道熱血配樂',
    key: 'bgm_normal_track',
    url: 'assets/audio/bgm_sunny_ride.mp3',
    volume: 0.22,
    synthFallback: 'ride',
  },
  alpineBoss: {
    id: 'alpineBoss',
    label: '高山魔王關決戰配樂',
    key: 'bgm_alpine_boss',
    url: 'assets/audio/bgm_alpine_boss.mp3',
    volume: 0.25,
    synthFallback: 'ride',
  },
};

export type BgmKind = 'none' | 'opening' | 'ride' | 'alpine' | 'victory';

export interface CharacterVoiceProfile {
  accentLabel: string;
  speechRate: number;
  speechPitch: number;
  playbackRate: number;
  basePitchHz: number;
  oscType: OscillatorType;
  formantShift: number;
  selectFallback: string;
  overtakeFallback: string;
  bumpFallback: string;
  passedFallback: string;
}

export const CHARACTER_VOICE_PROFILES: Record<CharacterId, CharacterVoiceProfile> = {
  zhan: {
    accentLabel: '台中熱情大叔台語',
    speechRate: 1.06,
    speechPitch: 0.88,
    playbackRate: 1.0,
    basePitchHz: 138,
    oscType: 'sawtooth',
    formantShift: 0.94,
    selectFallback: '少年仔，這趟交予大叔帶頭，穩穩仔騎就贏矣！',
    overtakeFallback: '歹勢喔！大叔先走一步，緊催落去！',
    bumpFallback: '喂喂喂！毋通貼遐近，借過一下啦！',
    passedFallback: '喔！有夠緊喔！莫走，大叔馬上追轉來！',
  },
  qiu: {
    accentLabel: '北部俐落破風台語',
    speechRate: 1.28,
    speechPitch: 1.08,
    playbackRate: 1.02,
    basePitchHz: 178,
    oscType: 'sawtooth',
    formantShift: 1.06,
    selectFallback: '逆風算啥物？跟緊我的尾流，緊催落去！',
    overtakeFallback: '閃開啦！我要過車囉，跟會著無？',
    bumpFallback: '喂！毋通擋路啦，破風路線讓出來！',
    passedFallback: '啥物？敢刷我的卡？看我隨追過你！',
  },
  jiji: {
    accentLabel: '高雄渾厚霸氣台語',
    speechRate: 1.12,
    speechPitch: 0.74,
    playbackRate: 0.98,
    basePitchHz: 112,
    oscType: 'sawtooth',
    formantShift: 0.86,
    selectFallback: '雙腳瓦數充飽矣！衝啊！莫落漆！',
    overtakeFallback: '借過喔！攏總閃開，莫擋我的路！',
    bumpFallback: '毋通擋路啦！撞著我你會飛去喔！',
    passedFallback: '好膽莫走！看我重踩抽車刷轉來！',
  },
  kun: {
    accentLabel: '南投山城沉穩台語',
    speechRate: 0.98,
    speechPitch: 0.96,
    playbackRate: 1.0,
    basePitchHz: 158,
    oscType: 'triangle',
    formantShift: 0.98,
    selectFallback: '愈陡的坡，我愈愛！穩穩仔踩，直上武嶺！',
    overtakeFallback: '這條山路我做主！先去山頂等你喔！',
    bumpFallback: '小心喔！山路較狹，毋通擠過來！',
    passedFallback: '平路予你贏，等一下上坡看我的！',
  },
  qi: {
    accentLabel: '台南親切開朗台語',
    speechRate: 1.14,
    speechPitch: 1.04,
    playbackRate: 1.0,
    basePitchHz: 164,
    oscType: 'triangle',
    formantShift: 1.02,
    selectFallback: '水壺補滿、免驚！穩穩仔騎就贏矣！',
    overtakeFallback: '加油喔！我先去前面補給站等你啦！',
    bumpFallback: '哇咧！緊閃一下，莫相碰喔！',
    passedFallback: '騎遐緊會爆掉喔！長途看我的！',
  },
  lin: {
    accentLabel: '俐落自信女將台語',
    speechRate: 1.18,
    speechPitch: 1.32,
    playbackRate: 1.02,
    basePitchHz: 246,
    oscType: 'sawtooth',
    formantShift: 1.16,
    selectFallback: '風鏡戴好、切開氣流！這條路我穩贏的！',
    overtakeFallback: '歹勢囉！我要過車矣，看會著我的車尾燈無？',
    bumpFallback: '毋通擋線啦！閃開一下！',
    passedFallback: '不錯喔！但是下一彎我就刷轉來！',
  },
  su: {
    accentLabel: '活潑元氣高迴轉台語',
    speechRate: 1.24,
    speechPitch: 1.48,
    playbackRate: 1.02,
    basePitchHz: 282,
    oscType: 'triangle',
    formantShift: 1.24,
    selectFallback: '嘿咻！跟上我的節奏，鬥陣衝啊，莫落漆喔！',
    overtakeFallback: '嘻嘻！閃開啦，我要過車囉！拜拜！',
    bumpFallback: '哎唷喂！毋通貼遐近啦！',
    passedFallback: '喂！莫走遐緊啦！我馬上追上你！',
  },
};

const ALL_CHAR_IDS: CharacterId[] = ['zhan', 'qiu', 'jiji', 'kun', 'qi', 'lin', 'su'];

export class GameAudio {
  private mgr: AudioManager;
  private loaded = false;
  private loadedTracks = new Set<string>();
  private loadedVoices = new Set<string>();
  private currentBgm: BgmKind = 'none';
  private lastBanterVoiceTime = 0;

  // Separate BGM bus volume control (isolated from SFX gear-shift / freehub / wind bus)
  private bgmBusVolume = 0.32;
  private sfxBusVolume = 0.68;

  // Procedural Web Audio API BGM Sequencer fallback (when mp3 slot is loading/unavailable)
  private bgmTimerId: number | null = null;
  private bgmStep = 0;
  private bgmNextNoteTime = 0;
  private bgmMasterGain: GainNode | null = null;
  private bgmDuckFactor = 1.0;

  // Procedural 3-Track Web Audio API nodes (zero external audio files required)
  private noiseBuffer: AudioBuffer | null = null;
  private ambienceActive = false;

  // Track 1: Wind Rush (Noise -> Low-Pass Filter -> Gain)
  private windSrc: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  // Track 2: Drivetrain (Chain + Tire continuous noise while pedaling; crisp Freehub ratchet while coasting)
  private chainSrc: AudioBufferSourceNode | null = null;
  private chainFilter: BiquadFilterNode | null = null;
  private chainGain: GainNode | null = null;
  private tireSrc: AudioBufferSourceNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;
  private freehubAccumSec = 0;

  // Track 3: Red Zone Heartbeat Alert (W' < 25% progressive low-frequency lub-dub pulse)
  private heartbeatAccumSec = 0;
  private redZoneActive = false;

  // Weather ambience (Rainstorm patter + occasional thunder)
  private rainSrc: AudioBufferSourceNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private thunderCooldown = 4.5;

  constructor(initialMuted = false) {
    this.mgr = createAudio({
      bgmVolume: this.bgmBusVolume,
      sfxVolume: this.sfxBusVolume,
      muted: initialMuted,
      muteStorageKey: 'taiwan_cycling_muted',
    });
  }

  public isMuted(): boolean {
    return this.mgr.isMuted();
  }

  public setBgmVolume(vol: number): void {
    this.bgmBusVolume = Math.max(0, Math.min(1, vol));
    this.mgr.setBgmVolume(this.bgmBusVolume);
  }

  public setSfxVolume(vol: number): void {
    this.sfxBusVolume = Math.max(0, Math.min(1, vol));
    this.mgr.setSfxVolume(this.sfxBusVolume);
  }

  public isRedZoneAudioActive(): boolean {
    return this.redZoneActive && !this.mgr.isMuted();
  }

  public isSynthBgmActive(): boolean {
    return this.bgmTimerId !== null && !this.mgr.isMuted();
  }

  public getCurrentBgm(): BgmKind {
    return this.currentBgm;
  }

  private resolveSlotForKind(kind: BgmKind): BgmTrackSlot | null {
    if (kind === 'opening') return BGM_TRACKS.mainMenu;
    if (kind === 'ride') return BGM_TRACKS.normalTrack;
    if (kind === 'alpine') return BGM_TRACKS.alpineBoss;
    return null;
  }

  public toggleMute(): boolean {
    const next = this.mgr.toggleMute();
    if (next) {
      this.stopRideAmbience();
      this.stopSynthBgm();
      this.mgr.stopBgm();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    } else if (this.currentBgm !== 'none') {
      this.playBgm(this.currentBgm);
    }
    return next;
  }

  public setMuted(muted: boolean): void {
    this.mgr.setMuted(muted);
    if (muted) {
      this.stopRideAmbience();
      this.stopSynthBgm();
      this.mgr.stopBgm();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    }
  }

  public async unlockAndPreload(): Promise<void> {
    this.mgr.unlock();
    if (this.currentBgm !== 'none' && !this.mgr.isMuted()) {
      this.playBgm(this.currentBgm);
    }
    if (this.loaded) return;
    this.loaded = true;
    try {
      const manifest: Record<string, string> = {
        [BGM_TRACKS.mainMenu.key]: BGM_TRACKS.mainMenu.url,
        [BGM_TRACKS.normalTrack.key]: BGM_TRACKS.normalTrack.url,
        [BGM_TRACKS.alpineBoss.key]: BGM_TRACKS.alpineBoss.url,
        bgm_victory: 'assets/audio/bgm_victory.mp3',
      };
      for (const id of ALL_CHAR_IDS) {
        manifest[`vo_ult_${id}`] = `assets/audio/vo_ult_${id}.mp3`;
        manifest[`vo_select_${id}`] = `assets/audio/vo_select_${id}.mp3`;
        manifest[`vo_banter_overtake_${id}`] = `assets/audio/vo_banter_overtake_${id}.mp3`;
        manifest[`vo_banter_bump_${id}`] = `assets/audio/vo_banter_bump_${id}.mp3`;
        manifest[`vo_banter_passed_${id}`] = `assets/audio/vo_banter_passed_${id}.mp3`;
      }
      const res = await this.mgr.load(manifest);
      for (const k of res.loaded) {
        if (k.startsWith('vo_')) {
          this.loadedVoices.add(k);
        } else if (k.startsWith('bgm_')) {
          this.loadedTracks.add(k);
        }
      }
      if (this.currentBgm !== 'none' && !this.mgr.isMuted()) {
        this.playBgm(this.currentBgm);
      }
    } catch {
      // ignore load failure
    }
  }

  public playBgm(kind: BgmKind): void {
    const prev = this.currentBgm;
    this.currentBgm = kind;
    if (kind === 'none') {
      this.stopSynthBgm();
      this.mgr.stopBgm();
      return;
    }
    if (this.mgr.isMuted()) {
      this.stopSynthBgm();
      this.mgr.stopBgm();
      return;
    }

    const slot = this.resolveSlotForKind(kind);
    if (slot) {
      if (this.loadedTracks.has(slot.key)) {
        // Loop instrumental BGM file at low volume on the dedicated bgmGain bus
        this.stopSynthBgm();
        this.mgr.playBgm(slot.key, { loop: true, volume: slot.volume, fadeMs: 320 });
        return;
      }
      // Fallback to low-volume procedural synth on bgmGain until mp3 finishes decoding
      this.mgr.stopBgm();
      if (prev !== kind || this.bgmTimerId === null) {
        this.startSynthBgm(slot.synthFallback);
      }
      return;
    }

    // Victory celebration track
    this.stopSynthBgm();
    if (!this.loadedTracks.has('bgm_victory')) return;
    this.mgr.playBgm('bgm_victory', { loop: true, volume: 0.36, fadeMs: 350 });
  }

  private startSynthBgm(mode: 'opening' | 'ride'): void {
    this.stopSynthBgm();
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const bgmOut = this.mgr.bgmGain;
    if (!ctx || !bgmOut) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.linearRampToValueAtTime(mode === 'opening' ? 0.56 : 0.48, ctx.currentTime + 0.35);
    master.connect(bgmOut);
    this.bgmMasterGain = master;

    this.bgmStep = 0;
    this.bgmNextNoteTime = ctx.currentTime + 0.05;
    this.bgmDuckFactor = 1.0;

    const scheduleAheadSec = 0.14;
    const tick = () => {
      const slot = this.resolveSlotForKind(this.currentBgm);
      if (!this.bgmMasterGain || this.mgr.isMuted() || !slot || slot.synthFallback !== mode) {
        this.stopSynthBgm();
        return;
      }
      const c = this.mgr.context;
      if (!c || c.state !== 'running') return;

      const bpm = mode === 'opening' ? 142 : 152;
      const sixteenthSec = 60 / bpm / 4;
      while (this.bgmNextNoteTime < c.currentTime + scheduleAheadSec) {
        if (mode === 'opening') {
          this.scheduleOpeningStep(c, this.bgmMasterGain, this.bgmStep, this.bgmNextNoteTime, sixteenthSec);
        } else {
          this.scheduleRideSportsStep(c, this.bgmMasterGain, this.bgmStep, this.bgmNextNoteTime, sixteenthSec);
        }
        this.bgmNextNoteTime += sixteenthSec;
        this.bgmStep = (this.bgmStep + 1) % 64;
      }
    };

    this.bgmTimerId = window.setInterval(tick, 35);
    tick();
  }

  private stopSynthBgm(): void {
    if (this.bgmTimerId !== null) {
      window.clearInterval(this.bgmTimerId);
      this.bgmTimerId = null;
    }
    const master = this.bgmMasterGain;
    this.bgmMasterGain = null;
    if (master) {
      const ctx = this.mgr.context;
      if (ctx && ctx.state === 'running') {
        try {
          const now = ctx.currentTime;
          master.gain.cancelScheduledValues(now);
          master.gain.setTargetAtTime(0.0001, now, 0.06);
          window.setTimeout(() => {
            try {
              master.disconnect();
            } catch {
              // ignore
            }
          }, 220);
        } catch {
          try {
            master.disconnect();
          } catch {
            // ignore
          }
        }
      } else {
        try {
          master.disconnect();
        } catch {
          // ignore
        }
      }
    }
  }

  private midiToHz(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  private playSynthVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    cutoffHz = 2800,
    detuneCents = 0,
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    if (detuneCents !== 0) osc.detune.setValueAtTime(detuneCents, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, time);
    filter.Q.value = 1.2;

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + Math.min(0.014, dur * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  private playSynthDrum(
    ctx: AudioContext,
    dest: AudioNode,
    kind: 'kick' | 'snare' | 'hat' | 'openhat',
    time: number,
    vol: number,
  ): void {
    if (kind === 'kick') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(148, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
      osc.connect(g);
      g.connect(dest);
      osc.start(time);
      osc.stop(time + 0.16);
      return;
    }

    const buf = this.getOrCreateNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();

    if (kind === 'snare') {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(1100, time);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
      // Punchy snare body tone
      const body = ctx.createOscillator();
      const bg = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(210, time);
      body.frequency.exponentialRampToValueAtTime(115, time + 0.06);
      bg.gain.setValueAtTime(vol * 0.55, time);
      bg.gain.exponentialRampToValueAtTime(0.0001, time + 0.07);
      body.connect(bg);
      bg.connect(dest);
      body.start(time);
      body.stop(time + 0.08);
    } else {
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(kind === 'openhat' ? 5200 : 7200, time);
      const dur = kind === 'openhat' ? 0.11 : 0.036;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(vol, time + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    }

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(time, Math.random() * 1.1, kind === 'snare' ? 0.14 : 0.12);
  }

  /**
   * Energetic J-Pop / Anime Opening Theme (142 BPM, D Major)
   * Bright anime synth lead, sparkling bell arpeggios, uplifting IV-V-iii-vi-IV-V-I chords & pop-rock drums
   */
  private scheduleOpeningStep(
    ctx: AudioContext,
    dest: AudioNode,
    step: number,
    time: number,
    stepDur: number,
  ): void {
    const bar = Math.floor(step / 16); // 0..3
    const sub = step % 16;

    // Anime OP Chord Progression in D Major: G -> A -> F#m7 -> Bm7 (bars 0..3)
    const roots = [43, 45, 42, 47]; // G2, A2, F#2, B2
    const chords: number[][] = [
      [55, 59, 62, 66], // Gmaj7
      [57, 61, 64, 67], // A7
      [54, 57, 61, 64], // F#m7
      [59, 62, 66, 69], // Bm7
    ];
    const chord = chords[bar];
    const root = roots[bar];

    // 1. Pop-rock Anime Drums
    if (sub === 0 || sub === 6 || sub === 8 || sub === 10) {
      this.playSynthDrum(ctx, dest, 'kick', time, sub === 0 ? 0.34 : 0.24);
    }
    if (sub === 4 || sub === 12) {
      this.playSynthDrum(ctx, dest, 'snare', time, 0.2);
    }
    if (sub % 2 === 0) {
      this.playSynthDrum(ctx, dest, sub === 14 ? 'openhat' : 'hat', time, sub % 4 === 0 ? 0.08 : 0.055);
    }

    // 2. Driving 8th-note Anime Pop Bass
    if (sub % 2 === 0) {
      const bassMidi = sub === 14 ? root + 12 : root;
      this.playSynthVoice(ctx, dest, this.midiToHz(bassMidi), time, stepDur * 1.7, 'sawtooth', 0.16, 780);
    }

    // 3. Warm Shimmering Anime Chord Pad on beat 1 & beat 3
    if (sub === 0 || sub === 8) {
      for (const note of chord) {
        this.playSynthVoice(ctx, dest, this.midiToHz(note), time, stepDur * 7.2, 'triangle', 0.055, 2200);
      }
    }

    // 4. Sparkling High-Octave Anime Arpeggio Plucks
    if (sub % 2 === 1) {
      const arpNote = chord[(sub >> 1) % chord.length] + 12;
      this.playSynthVoice(ctx, dest, this.midiToHz(arpNote), time, stepDur * 1.3, 'sine', 0.075, 4200);
    }

    // 5. Catchy Bright Anime OP Lead Melody (64-step 4-bar phrase)
    const melody: Array<number | null> = [
      // Bar 0 (Gmaj7)
      74, null, 76, null, 78, null, 81, null, 78, null, 76, 74, 71, null, 74, null,
      // Bar 1 (A7)
      76, null, 78, null, 81, null, 78, null, 76, null, 73, null, 76, null, 78, null,
      // Bar 2 (F#m7)
      81, null, 81, 78, 76, null, 74, null, 78, null, 76, null, 74, null, 73, null,
      // Bar 3 (Bm7 -> soaring turnaround!)
      71, null, 74, null, 78, null, 81, null, 83, null, 81, null, 78, null, 76, null,
    ];
    const leadNote = melody[step];
    if (leadNote !== null) {
      const hz = this.midiToHz(leadNote);
      this.playSynthVoice(ctx, dest, hz, time, stepDur * 2.2, 'sawtooth', 0.11, 3400, -4);
      this.playSynthVoice(ctx, dest, hz, time, stepDur * 2.2, 'triangle', 0.1, 3800, 5);
    }
  }

  /**
   * Driving Arcade Sports / Cycling BGM (152 BPM, E Minor / G Major)
   * Pumping 16th-note synth bass, energetic sports drums, uplifting heroic synth brass & lead
   */
  private scheduleRideSportsStep(
    ctx: AudioContext,
    dest: AudioNode,
    step: number,
    time: number,
    stepDur: number,
  ): void {
    const bar = Math.floor(step / 16); // 0..3
    const sub = step % 16;

    // Heroic Sports Cycling Progression: Em -> C -> G -> D
    const roots = [40, 36, 43, 38]; // E2, C2, G2, D2
    const chords: number[][] = [
      [52, 55, 59], // Em
      [48, 52, 55], // C
      [55, 59, 62], // G
      [50, 54, 57], // D
    ];
    const root = roots[bar];
    const chord = chords[bar];

    // 1. Driving Arcade Sports Four-on-the-Floor + Syncopated Beat
    if (sub === 0 || sub === 4 || sub === 8 || sub === 12 || (bar === 3 && sub === 14)) {
      this.playSynthDrum(ctx, dest, 'kick', time, 0.36);
    }
    if (sub === 4 || sub === 12) {
      this.playSynthDrum(ctx, dest, 'snare', time, 0.22);
    }
    if (sub % 2 === 0) {
      this.playSynthDrum(ctx, dest, sub === 6 || sub === 14 ? 'openhat' : 'hat', time, sub % 4 === 2 ? 0.095 : 0.055);
    }

    // 2. Pumping 16th-note Octaving Synth Bassline
    if (sub % 2 === 0 || sub === 7 || sub === 15) {
      const oct = sub % 4 === 2 ? 12 : 0;
      this.playSynthVoice(ctx, dest, this.midiToHz(root + oct), time, stepDur * 1.25, 'sawtooth', 0.17, 920);
    }

    // 3. Rhythmic Staccato Sports Synth Brass Stabs
    if (sub === 0 || sub === 6 || sub === 10) {
      for (const note of chord) {
        this.playSynthVoice(ctx, dest, this.midiToHz(note + 12), time, stepDur * 2.1, 'sawtooth', 0.048, 2400);
      }
    }

    // 4. Uplifting High-Energy Cycling Lead Melody (64-step loop)
    const melody: Array<number | null> = [
      // Bar 0 (Em)
      76, null, 76, 79, 83, null, 79, null, 76, null, 74, null, 71, null, 74, null,
      // Bar 1 (C)
      72, null, 74, null, 76, null, 79, null, 76, null, 74, null, 72, null, null, null,
      // Bar 2 (G)
      79, null, 79, 81, 83, null, 86, null, 83, null, 79, null, 76, null, 79, null,
      // Bar 3 (D -> heroic lift!)
      81, null, 79, null, 78, null, 74, null, 78, null, 81, null, 83, null, 79, null,
    ];
    const leadNote = melody[step];
    if (leadNote !== null) {
      const hz = this.midiToHz(leadNote);
      this.playSynthVoice(ctx, dest, hz, time, stepDur * 1.9, 'square', 0.075, 2900, -5);
      this.playSynthVoice(ctx, dest, hz, time, stepDur * 1.9, 'sawtooth', 0.08, 3600, 5);
    }
  }

  private getOrCreateNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Pink-tinted broadband noise for natural wind, drivetrain & rain texture
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  public startRideAmbience(): void {
    if (this.ambienceActive || this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    try {
      const buf = this.getOrCreateNoiseBuffer(ctx);

      // Track 1: Wind Rush (Noise -> Low-Pass Filter -> Gain)
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 0.85;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.0001;

      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(out);
      windSrc.start();

      // Track 2a: Drivetrain Chain Whirr (modulated by RPM while pedaling)
      const chainSrc = ctx.createBufferSource();
      chainSrc.buffer = buf;
      chainSrc.loop = true;
      chainSrc.playbackRate.value = 1.4;

      const chainFilter = ctx.createBiquadFilter();
      chainFilter.type = 'bandpass';
      chainFilter.frequency.value = 1850;
      chainFilter.Q.value = 2.6;

      const chainGain = ctx.createGain();
      chainGain.gain.value = 0.0001;

      chainSrc.connect(chainFilter);
      chainFilter.connect(chainGain);
      chainGain.connect(out);
      chainSrc.start(0, 0.35);

      // Track 2b: Tire-on-Asphalt Road Hum (modulated by wheel speed)
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = buf;
      tireSrc.loop = true;
      tireSrc.playbackRate.value = 0.72;

      const tireFilter = ctx.createBiquadFilter();
      tireFilter.type = 'bandpass';
      tireFilter.frequency.value = 420;
      tireFilter.Q.value = 1.1;

      const tireGain = ctx.createGain();
      tireGain.gain.value = 0.0001;

      tireSrc.connect(tireFilter);
      tireFilter.connect(tireGain);
      tireGain.connect(out);
      tireSrc.start(0, 0.9);

      // Weather Layer: Mountain Rainstorm Patter Loop
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = buf;
      rainSrc.loop = true;
      rainSrc.playbackRate.value = 1.25;

      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1450;
      rainFilter.Q.value = 0.65;

      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.0001;

      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(out);
      rainSrc.start(0, 1.2);

      this.windSrc = windSrc;
      this.windFilter = windFilter;
      this.windGain = windGain;
      this.chainSrc = chainSrc;
      this.chainFilter = chainFilter;
      this.chainGain = chainGain;
      this.tireSrc = tireSrc;
      this.tireFilter = tireFilter;
      this.tireGain = tireGain;
      this.rainSrc = rainSrc;
      this.rainFilter = rainFilter;
      this.rainGain = rainGain;
      this.freehubAccumSec = 0;
      this.heartbeatAccumSec = 0;
      this.redZoneActive = false;
      this.ambienceActive = true;
      this.thunderCooldown = 3.2;
    } catch {
      this.stopRideAmbience();
    }
  }

  public stopRideAmbience(): void {
    const ctx = this.mgr.context;
    const now = ctx?.currentTime ?? 0;

    const fadeOutGain = (g: GainNode | null) => {
      if (!g || !ctx) return;
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setTargetAtTime(0.0001, now, 0.04);
      } catch {
        // ignore
      }
    };

    fadeOutGain(this.windGain);
    fadeOutGain(this.chainGain);
    fadeOutGain(this.tireGain);
    fadeOutGain(this.rainGain);

    const sources = [this.windSrc, this.chainSrc, this.tireSrc, this.rainSrc];
    const gains = [this.windGain, this.chainGain, this.tireGain, this.rainGain];

    this.windSrc = null;
    this.windFilter = null;
    this.windGain = null;
    this.chainSrc = null;
    this.chainFilter = null;
    this.chainGain = null;
    this.tireSrc = null;
    this.tireFilter = null;
    this.tireGain = null;
    this.rainSrc = null;
    this.rainFilter = null;
    this.rainGain = null;
    this.redZoneActive = false;
    this.ambienceActive = false;

    const cleanup = () => {
      for (const s of sources) {
        try {
          s?.stop();
          s?.disconnect();
        } catch {
          // ignore
        }
      }
      for (const g of gains) {
        try {
          g?.disconnect();
        } catch {
          // ignore
        }
      }
    };

    if (ctx && ctx.state === 'running') {
      window.setTimeout(cleanup, 120);
    } else {
      cleanup();
    }
  }

  public updateRideAmbience(params: RideAmbienceParams): void {
    this.redZoneActive = params.wPrimeFrac < 0.25;

    if (this.mgr.isMuted()) {
      if (this.ambienceActive) this.stopRideAmbience();
      return;
    }
    const ctx = this.mgr.context;
    if (!ctx || ctx.state !== 'running') return;

    if (!this.ambienceActive) {
      this.startRideAmbience();
      if (!this.ambienceActive) return;
    }

    const now = ctx.currentTime;

    // ------------------------------------------------------------------
    // TRACK 1: Wind Rush (Noise -> Low-Pass Filter)
    // Opens cutoff & volume with relative wind speed.
    // Entering drafting zone immediately drops volume by 50% & narrows highs.
    // ------------------------------------------------------------------
    const headwindMs = params.headwind * 7.2;
    const crosswindMs = Math.abs(params.windForce) * 2.5;
    const relWindMs = Math.max(0, params.speedMs + headwindMs + crosswindMs);
    const windNorm = Math.max(0, Math.min(1.35, relWindMs / 18));

    if (this.windFilter && this.windGain) {
      let targetFreq = Math.max(220, Math.min(3200, 260 + windNorm * windNorm * 1950));
      let targetGain = Math.max(0.01, Math.min(0.22, 0.016 + windNorm * 0.125));
      const tau = params.isDrafting ? 0.032 : 0.075;

      if (params.isDrafting) {
        // Immediate 50% volume drop & narrowed high-frequency cutoff in slipstream
        targetGain *= 0.5;
        targetFreq = Math.max(180, Math.min(820, targetFreq * 0.42));
      }

      this.windFilter.frequency.setTargetAtTime(targetFreq, now, tau);
      this.windGain.gain.setTargetAtTime(targetGain, now, tau);
    }

    // ------------------------------------------------------------------
    // TRACK 2: Drivetrain (Chain + Tire while pedaling) & Freehub Ratchet (while coasting)
    // ------------------------------------------------------------------
    const isPedaling = !params.coasting && params.cadenceRpm > 5;
    const rpmNorm = Math.max(0, Math.min(1.4, params.cadenceRpm / 95));
    const speedNorm = Math.max(0, Math.min(1.4, params.speedKmh / 55));

    if (this.chainFilter && this.chainGain && this.chainSrc) {
      if (isPedaling) {
        const powerLoad = Math.max(0.6, Math.min(1.5, params.powerWatts / Math.max(120, params.ftpWatts)));
        const chainFreq = 1350 + rpmNorm * 1150 + (params.sprinting ? 260 : 0);
        const chainVol = Math.min(0.075, (0.014 + rpmNorm * 0.028) * powerLoad);
        this.chainFilter.frequency.setTargetAtTime(chainFreq, now, 0.06);
        this.chainGain.gain.setTargetAtTime(chainVol, now, 0.05);
        this.chainSrc.playbackRate.setTargetAtTime(0.85 + rpmNorm * 0.75, now, 0.08);
      } else {
        this.chainGain.gain.setTargetAtTime(0.0001, now, 0.035);
      }
    }

    if (this.tireFilter && this.tireGain && this.tireSrc) {
      const tireFreq = 280 + speedNorm * 420;
      const tireVol = Math.min(0.065, 0.008 + speedNorm * 0.036);
      this.tireFilter.frequency.setTargetAtTime(tireFreq, now, 0.08);
      this.tireGain.gain.setTargetAtTime(tireVol, now, 0.08);
      this.tireSrc.playbackRate.setTargetAtTime(0.55 + speedNorm * 0.65, now, 0.08);
    }

    // Crisp Freehub Ratchet Pulses when coasting (scales crispness, engagement & loudness by wheelset tier!)
    if (params.coasting && params.speedKmh > 6) {
      const tier = params.wheelRatchetTier ?? 1;
      const pitchHz = params.wheelRatchetPitchHz ?? 3400;
      const engagementScale = tier === 3 ? 0.56 : tier === 2 ? 0.76 : 1.0;
      const clickIntervalSec = Math.max(
        0.014,
        Math.min(0.092, (1.42 / Math.max(12, params.speedKmh)) * engagementScale),
      );
      this.freehubAccumSec += params.dt;
      if (this.freehubAccumSec >= clickIntervalSec) {
        this.freehubAccumSec = this.freehubAccumSec % clickIntervalSec;
        const tierVolBoost = tier === 3 ? 1.85 : tier === 2 ? 1.38 : 1.0;
        const clickGain = Math.min(0.18, (0.036 + speedNorm * 0.032) * tierVolBoost);
        this.playFreehubClick(clickGain, params.speedKmh, tier, pitchHz);
      }
    } else {
      this.freehubAccumSec = 0;
    }

    // ------------------------------------------------------------------
    // TRACK 3: Red Zone Heartbeat Alert (W' < 25% progressive fade-in)
    // ------------------------------------------------------------------
    if (params.wPrimeFrac < 0.25) {
      const urgency = Math.max(0, Math.min(1, (0.25 - params.wPrimeFrac) / 0.25));
      // Heart rate accelerates smoothly from ~92 BPM (0.65s) to ~145 BPM (0.41s)
      const beatIntervalSec = 0.65 - urgency * 0.24;
      this.heartbeatAccumSec += params.dt;
      if (this.heartbeatAccumSec >= beatIntervalSec) {
        this.heartbeatAccumSec -= beatIntervalSec;
        const peakGain = 0.04 + urgency * 0.24;
        this.playHeartbeatPulse(peakGain, urgency);
      }
      // Gently duck sports BGM so Red Zone heartbeat & intense SFX cut through cleanly
      if (this.bgmMasterGain && this.currentBgm === 'ride') {
        const targetDuck = 0.48 * (1 - urgency * 0.34);
        this.bgmMasterGain.gain.setTargetAtTime(targetDuck, now, 0.14);
      }
    } else {
      this.heartbeatAccumSec = 0.35; // primed so entering <25% triggers smoothly without long delay
      if (this.bgmMasterGain && this.currentBgm === 'ride') {
        const sprintBoost = params.sprinting ? 0.52 : 0.48;
        this.bgmMasterGain.gain.setTargetAtTime(sprintBoost, now, 0.22);
      }
    }

    // ------------------------------------------------------------------
    // Weather Layer: Rainstorm Patter & Thunder
    // ------------------------------------------------------------------
    if (this.rainFilter && this.rainGain) {
      const r = Math.max(0, Math.min(1, params.rainIntensity));
      const targetRainGain = r > 0.02 ? 0.02 + r * 0.17 : 0.0001;
      const targetRainFreq = 1150 + r * 650 + Math.abs(params.windForce) * 280;
      this.rainGain.gain.setTargetAtTime(targetRainGain, now, 0.12);
      this.rainFilter.frequency.setTargetAtTime(targetRainFreq, now, 0.12);

      if (r > 0.35) {
        this.thunderCooldown -= params.dt;
        if (this.thunderCooldown <= 0) {
          this.playThunderRumble(Math.random() < 0.42);
          this.thunderCooldown = 5.5 + Math.random() * 6.5;
        }
      } else {
        this.thunderCooldown = Math.min(this.thunderCooldown, 3.0);
      }
    }
  }

  public playCadenceStroke(sprinting: boolean, cadenceRpm = 90): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const rpmScale = Math.max(0.75, Math.min(1.35, cadenceRpm / 90));
    const buf = this.getOrCreateNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime((sprinting ? 2500 : 1950) * rpmScale, now);
    filter.Q.value = 3.0;

    const gain = ctx.createGain();
    const peak = sprinting ? 0.068 : 0.036;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now, Math.random() * 1.5, 0.028);

    // Subtle rhythmic pedal-stroke thump
    this.synthTone(
      (sprinting ? 185 : 138) * rpmScale,
      (sprinting ? 98 : 78) * rpmScale,
      0.032,
      'triangle',
      sprinting ? 0.06 : 0.032,
    );
  }

  public previewFreehubRatchet(tier: 1 | 2 | 3, pitchHz = 4200): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    if (!ctx || ctx.state !== 'running') return;
    const count = tier === 3 ? 16 : tier === 2 ? 12 : 8;
    const stepMs = tier === 3 ? 26 : tier === 2 ? 36 : 52;
    const gain = tier === 3 ? 0.14 : tier === 2 ? 0.095 : 0.055;
    for (let i = 0; i < count; i++) {
      window.setTimeout(() => {
        this.playFreehubClick(gain, 42, tier, pitchHz);
      }, i * stepMs);
    }
  }

  private playFreehubClick(
    peakGain: number,
    speedKmh = 35,
    tier: 1 | 2 | 3 = 1,
    pitchHz = 3400,
  ): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    // Crisp road bike freehub pawl ping (upgraded wheelsets add sharper metallic overtone & tighter snap!)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = tier >= 2 ? 'sawtooth' : 'triangle';
    const pitchBoost = Math.min(850, speedKmh * 10);
    const baseFreq = pitchHz + pitchBoost + Math.random() * 340;
    const decay = tier === 3 ? 0.0085 : tier === 2 ? 0.0095 : 0.0115;

    const hpf = ctx.createBiquadFilter();
    hpf.type = 'bandpass';
    hpf.frequency.setValueAtTime(baseFreq * (tier === 3 ? 1.12 : 0.95), now);
    hpf.Q.value = tier === 3 ? 5.2 : tier === 2 ? 3.5 : 2.0;

    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1200, baseFreq * 0.48), now + decay);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peakGain, now + 0.0012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + decay + 0.002);

    osc.connect(hpf);
    hpf.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + decay + 0.005);

    // Tier 2 & 3 planetary/ceramic metallic resonance ring
    if (tier >= 2) {
      const overtone = ctx.createOscillator();
      const oGain = ctx.createGain();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(baseFreq * 1.48, now);
      overtone.frequency.exponentialRampToValueAtTime(baseFreq * 0.82, now + 0.007);
      oGain.gain.setValueAtTime(0.0001, now);
      oGain.gain.linearRampToValueAtTime(peakGain * (tier === 3 ? 0.65 : 0.38), now + 0.001);
      oGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.0075);
      overtone.connect(oGain);
      oGain.connect(out);
      overtone.start(now);
      overtone.stop(now + 0.009);
    }
  }

  private playHeartbeatPulse(peakGain: number, urgency: number): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const fireBeat = (delay: number, gainPeak: number, startHz: number, endHz: number, dur: number) => {
      const t0 = now + delay;
      const osc = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(startHz, t0);
      osc.frequency.exponentialRampToValueAtTime(endHz, t0 + dur);

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(125 + urgency * 35, t0);

      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc.connect(lpf);
      lpf.connect(g);
      g.connect(out);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    };

    // Classic low-frequency "lub-dub" cardiac pulse
    fireBeat(0, peakGain, 64 + urgency * 8, 34, 0.13);
    fireBeat(0.16 - urgency * 0.03, peakGain * 0.68, 56 + urgency * 6, 31, 0.11);
  }

  public playThunderRumble(isClose: boolean): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const dur = isClose ? 2.4 : 1.9;
    const buf = this.getOrCreateNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isClose ? 240 : 145, now);
    filter.frequency.exponentialRampToValueAtTime(48, now + dur);

    const gain = ctx.createGain();
    const peak = isClose ? 0.34 : 0.2;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + (isClose ? 0.07 : 0.25));
    gain.gain.exponentialRampToValueAtTime(peak * 0.55, now + dur * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + dur + 0.05);

    // Subtle sub-bass rumble undertone
    this.synthTone(isClose ? 64 : 52, 30, dur * 0.85, 'sine', isClose ? 0.14 : 0.08, 0.04);
  }

  public playChampagnePop(): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;

    // 1. Crisp cork "POP!" pitch-snap + transient thump
    this.synthTone(145, 560, 0.045, 'sine', 0.38, 0);
    this.synthTone(320, 95, 0.06, 'triangle', 0.24, 0.01);

    // 2. Effervescent champagne spray fizz (filtered noise sweep)
    const buf = this.getOrCreateNoiseBuffer(ctx);
    const fizzSrc = ctx.createBufferSource();
    fizzSrc.buffer = buf;
    fizzSrc.loop = true;

    const fizzFilter = ctx.createBiquadFilter();
    fizzFilter.type = 'bandpass';
    fizzFilter.frequency.setValueAtTime(4200, now + 0.03);
    fizzFilter.frequency.exponentialRampToValueAtTime(1900, now + 0.95);
    fizzFilter.Q.value = 1.1;

    const fizzGain = ctx.createGain();
    fizzGain.gain.setValueAtTime(0.0001, now + 0.02);
    fizzGain.gain.linearRampToValueAtTime(0.24, now + 0.06);
    fizzGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);

    fizzSrc.connect(fizzFilter);
    fizzFilter.connect(fizzGain);
    fizzGain.connect(out);
    fizzSrc.start(now + 0.02);
    fizzSrc.stop(now + 1.0);

    // 3. Cheerful celebratory sparkle chimes + crowd cheer swell
    const sparkles = [1046.5, 1318.5, 1567.98, 2093.0];
    sparkles.forEach((freq, i) => {
      this.synthTone(freq, freq * 1.02, 0.14, 'triangle', 0.14, 0.08 + i * 0.055);
    });

    const cheerSrc = ctx.createBufferSource();
    cheerSrc.buffer = buf;
    cheerSrc.loop = true;
    const cheerFilter = ctx.createBiquadFilter();
    cheerFilter.type = 'bandpass';
    cheerFilter.frequency.setValueAtTime(920, now + 0.06);
    cheerFilter.Q.value = 1.8;
    const cheerGain = ctx.createGain();
    cheerGain.gain.setValueAtTime(0.0001, now + 0.05);
    cheerGain.gain.linearRampToValueAtTime(0.11, now + 0.25);
    cheerGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    cheerSrc.connect(cheerFilter);
    cheerFilter.connect(cheerGain);
    cheerGain.connect(out);
    cheerSrc.start(now + 0.05);
    cheerSrc.stop(now + 1.2);
  }

  public playPodiumFanfare(): void {
    // Classic bright Nintendo-arcade brass/chime podium ceremony fanfare
    const melody: Array<{ f: number; d: number; t: number; g: number }> = [
      { f: 523.25, d: 0.11, t: 0.0, g: 0.24 },  // C5
      { f: 659.25, d: 0.11, t: 0.11, g: 0.24 }, // E5
      { f: 783.99, d: 0.11, t: 0.22, g: 0.25 }, // G5
      { f: 1046.5, d: 0.24, t: 0.33, g: 0.28 }, // C6
      { f: 783.99, d: 0.12, t: 0.56, g: 0.22 }, // G5
      { f: 1046.5, d: 0.45, t: 0.69, g: 0.3 },  // C6!
    ];
    for (const n of melody) {
      this.synthTone(n.f, n.f, n.d, 'triangle', n.g, n.t);
      this.synthTone(n.f * 0.5, n.f * 0.5, n.d, 'sine', n.g * 0.55, n.t);
    }
  }

  private synthTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
  ): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + durationSec);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.02, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playUiClick(): void {
    this.synthTone(660, 880, 0.07, 'triangle', 0.24);
  }

  public playUpgrade(): void {
    this.synthTone(523, 523, 0.08, 'triangle', 0.25, 0);
    this.synthTone(659, 659, 0.08, 'triangle', 0.25, 0.07);
    this.synthTone(784, 1046, 0.16, 'triangle', 0.28, 0.14);
  }

  /** Crisp hollow carbon-fiber lock-in snap + torque wrench click when equipping a frame */
  public playCarbonSnap(): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    // 1. Hollow carbon tube resonant thump (fast pitch-drop woody/carbon body)
    this.synthTone(340, 128, 0.055, 'triangle', 0.3, 0);
    this.synthTone(680, 290, 0.032, 'sine', 0.18, 0.006);

    // 2. Crisp mechanical torque-lock snap transient
    const buf = this.getOrCreateNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400, now + 0.018);
    bp.Q.value = 5.5;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now + 0.016);
    g.gain.linearRampToValueAtTime(0.28, now + 0.019);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.044);
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now + 0.016, Math.random() * 1.1, 0.035);

    // 3. Subtle spring-lock confirmation chime
    this.synthTone(1180, 1480, 0.05, 'triangle', 0.14, 0.03);
  }

  /** Crisp derailleur / cassette indexing click when hovering/swapping parts & finishes */
  public playDerailleurClick(bright = false): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const buf = this.getOrCreateNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(bright ? 4800 : 3950, now);
    bp.Q.value = 7.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now, Math.random() * 1.2, 0.024);

    // Metallic pawl snap
    this.synthTone(bright ? 2650 : 2100, bright ? 1320 : 980, 0.016, 'triangle', 0.14, 0);
    this.synthTone(bright ? 1420 : 1080, bright ? 1760 : 880, 0.02, 'sine', 0.09, 0.01);
  }

  /** Crisp vinyl sticker peel-and-snap Web Audio SFX for Garage sticker customization */
  public playStickerApply(isRemove = false): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const buf = this.getOrCreateNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    if (isRemove) {
      bp.frequency.setValueAtTime(4800, now);
      bp.frequency.exponentialRampToValueAtTime(1900, now + 0.055);
    } else {
      bp.frequency.setValueAtTime(2200, now);
      bp.frequency.exponentialRampToValueAtTime(5400, now + 0.048);
    }
    bp.Q.value = 3.2;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now, Math.random() * 1.1, 0.075);

    if (isRemove) {
      this.synthTone(720, 340, 0.06, 'triangle', 0.18, 0.008);
    } else {
      // Tactile decal snap pop + crisp sparkle chime
      this.synthTone(440, 980, 0.052, 'triangle', 0.24, 0.014);
      this.synthTone(1318.5, 1760, 0.075, 'sine', 0.14, 0.036);
    }
  }

  /** Crisp airbrush paint-swish + metallic sheen chime when switching paint patterns/colors */
  public playPaintSpray(): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const buf = this.getOrCreateNoiseBuffer(ctx);
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(3200, now);
    hp.frequency.exponentialRampToValueAtTime(6200, now + 0.09);
    hp.Q.value = 1.6;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16, now + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

    src.connect(hp);
    hp.connect(g);
    g.connect(out);
    src.start(now, Math.random() * 1.1, 0.12);

    this.synthTone(880, 1318.5, 0.065, 'sine', 0.14, 0.025);
  }

  public playSprintBurst(): void {
    this.synthTone(240, 620, 0.16, 'sawtooth', 0.14);
  }

  public playGearShift(heavier: boolean, isFront = false): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    // 1. Short metallic STI lever click (high-Q metallic noise burst)
    const buf = this.getOrCreateNoiseBuffer(ctx);
    const clickSrc = ctx.createBufferSource();
    clickSrc.buffer = buf;

    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = 'bandpass';
    clickFilter.frequency.setValueAtTime(isFront ? 3200 : heavier ? 4400 : 3850, now);
    clickFilter.Q.value = 6.5;

    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.linearRampToValueAtTime(isFront ? 0.24 : 0.19, now + 0.0018);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + (isFront ? 0.024 : 0.016));

    clickSrc.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(out);
    clickSrc.start(now, Math.random() * 1.2, 0.032);

    // 2. Crisp metallic pawl transient & chain engagement clunk
    if (isFront) {
      this.synthTone(heavier ? 1480 : 1220, heavier ? 740 : 540, 0.022, 'triangle', 0.16, 0);
      this.synthTone(heavier ? 420 : 540, heavier ? 680 : 310, 0.045, 'square', 0.09, 0.018);
    } else {
      this.synthTone(heavier ? 2250 : 1780, heavier ? 1150 : 880, 0.018, 'triangle', 0.15, 0);
      this.synthTone(heavier ? 1050 : 820, heavier ? 1380 : 620, 0.022, 'sine', 0.1, 0.011);
    }
  }

  public playPickup(kind: 'water' | 'gel' | 'banana'): void {
    if (kind === 'water') {
      this.synthTone(540, 920, 0.11, 'sine', 0.26, 0);
      this.synthTone(780, 1180, 0.12, 'sine', 0.24, 0.06);
    } else if (kind === 'gel') {
      this.synthTone(587, 880, 0.09, 'square', 0.15, 0);
      this.synthTone(880, 1320, 0.15, 'triangle', 0.25, 0.07);
    } else {
      this.synthTone(440, 660, 0.09, 'triangle', 0.25, 0);
      this.synthTone(660, 880, 0.11, 'triangle', 0.25, 0.06);
    }
  }

  public playConeHit(): void {
    this.synthTone(190, 58, 0.18, 'sawtooth', 0.28);
    this.synthTone(120, 45, 0.22, 'square', 0.16, 0.03);
  }

  public playOvertake(isPro: boolean): void {
    if (isPro) {
      this.synthTone(660, 990, 0.1, 'triangle', 0.26, 0);
      this.synthTone(990, 1320, 0.16, 'triangle', 0.28, 0.08);
    } else {
      this.synthTone(520, 780, 0.1, 'triangle', 0.2);
    }
  }

  public playStormAlert(): void {
    this.synthTone(160, 75, 0.45, 'sawtooth', 0.16);
    this.synthTone(110, 55, 0.5, 'triangle', 0.18, 0.08);
  }

  public playUltimateReady(): void {
    this.synthTone(659.25, 880, 0.09, 'triangle', 0.24, 0);
    this.synthTone(880, 1318.5, 0.16, 'triangle', 0.28, 0.08);
  }

  public playUltimateBurst(charId: CharacterId = 'zhan'): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const buf = this.getOrCreateNoiseBuffer(ctx);

    // Helper: filtered noise whoosh / boom / crackle
    const fireNoise = (
      type: BiquadFilterType,
      freqStart: number,
      freqEnd: number,
      q: number,
      peak: number,
      dur: number,
      delay = 0,
    ) => {
      const t0 = now + delay;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(Math.max(40, freqStart), t0);
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.03, dur * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      src.start(t0, Math.random() * 1.2);
      src.stop(t0 + dur + 0.04);
    };

    if (charId === 'zhan') {
      // 詹先生：金紅烈焰氣場轟鳴 + 熱血銅管英雄和弦
      fireNoise('bandpass', 220, 1900, 1.2, 0.34, 0.65, 0);
      this.synthTone(110, 42, 0.28, 'sine', 0.38, 0);
      this.synthTone(220, 880, 0.26, 'sawtooth', 0.22, 0.02);
      const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      chord.forEach((f, idx) => {
        this.synthTone(f, f * 1.03, 0.42, 'sawtooth', 0.14, 0.08 + idx * 0.035);
        this.synthTone(f, f * 1.02, 0.44, 'triangle', 0.18, 0.08 + idx * 0.035);
      });
    } else if (charId === 'qiu') {
      // 邱小傑：音爆衝擊波炸裂 + 高速破風渦輪掃頻
      this.synthTone(180, 36, 0.22, 'sine', 0.44, 0);
      fireNoise('highpass', 3600, 620, 0.9, 0.38, 0.32, 0);
      fireNoise('bandpass', 480, 4800, 2.8, 0.26, 0.65, 0.06);
      this.synthTone(660, 2640, 0.28, 'sawtooth', 0.18, 0.03);
      const aeroNotes = [880, 1174.66, 1567.98, 2093.0];
      aeroNotes.forEach((f, idx) => {
        this.synthTone(f, f * 1.08, 0.24, 'triangle', 0.19, 0.09 + idx * 0.032);
      });
    } else if (charId === 'jiji') {
      // 雞雞哥：雷霆炸響 + 高壓閃電劈啪電弧 + 狂暴重低音
      this.synthTone(135, 32, 0.38, 'sawtooth', 0.36, 0);
      fireNoise('lowpass', 480, 75, 0.8, 0.42, 0.72, 0);
      // Rapid crackling electric sparks
      for (let s = 0; s < 6; s++) {
        const d = 0.03 + s * 0.065;
        fireNoise('bandpass', 2400 + s * 320, 5200, 5.5, 0.26, 0.055, d);
        this.synthTone(1200 + s * 240, 320, 0.06, 'square', 0.14, d);
      }
      const thunderChord = [293.66, 440, 587.33, 880];
      thunderChord.forEach((f, idx) => {
        this.synthTone(f, f * 0.98, 0.42, 'sawtooth', 0.17, 0.06 + idx * 0.025);
      });
    } else if (charId === 'kun') {
      // 困困難：山神上升氣流風嘯 + 翠金羽翼豎琴滑音
      fireNoise('bandpass', 320, 2600, 1.8, 0.28, 0.78, 0);
      const wingScale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1318.5, 1567.98];
      wingScale.forEach((f, idx) => {
        this.synthTone(f, f * 1.015, 0.34, 'triangle', 0.18, idx * 0.045);
        this.synthTone(f * 2, f * 2, 0.24, 'sine', 0.09, idx * 0.045 + 0.02);
      });
    } else {
      // 奇大大：神聖補給陣鐘鳴 + 溫暖聖光和弦 + 能量粒子星輝
      const holyChord = [261.63, 392.0, 493.88, 587.33, 659.25, 783.99, 1046.5];
      holyChord.forEach((f, idx) => {
        this.synthTone(f, f, 0.78, 'sine', 0.16, idx * 0.03);
        this.synthTone(f * 2, f * 2.01, 0.45, 'triangle', 0.1, 0.04 + idx * 0.04);
      });
      fireNoise('bandpass', 1200, 3200, 2.2, 0.16, 0.75, 0.05);
    }
  }

  public playObstacleSmash(): void {
    // Crisp arcade knockback impact + sparkle pop
    this.synthTone(280, 720, 0.1, 'sawtooth', 0.22, 0);
    this.synthTone(520, 1040, 0.12, 'triangle', 0.24, 0.04);
  }

  public playLapComplete(isFinalLap: boolean): void {
    const notes = isFinalLap
      ? [659.25, 783.99, 1046.5, 1318.5, 1567.98]
      : [587.33, 783.99, 1046.5, 1174.66];
    notes.forEach((n, idx) => {
      this.synthTone(n, n * 1.01, idx === notes.length - 1 ? 0.28 : 0.1, 'triangle', 0.26, idx * 0.065);
    });
  }

  public playVictoryFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.synthTone(n, n, idx === 3 ? 0.35 : 0.12, 'triangle', 0.28, idx * 0.1);
    });
  }

  public playParadeCheerBurst(excited = false): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const buf = this.getOrCreateNoiseBuffer(ctx);
    const dur = excited ? 1.55 : 1.15;

    // 1. Warm cheering crowd roar swell (dual formant-filtered pink noise)
    const freqs = excited ? [880, 1520] : [780, 1340];
    freqs.forEach((f, idx) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(f * 0.9, now);
      bp.frequency.linearRampToValueAtTime(f * 1.12, now + dur * 0.45);
      bp.frequency.linearRampToValueAtTime(f * 0.95, now + dur);
      bp.Q.value = idx === 0 ? 1.5 : 2.1;

      const g = ctx.createGain();
      const peak = (excited ? 0.14 : 0.095) * (idx === 0 ? 1 : 0.65);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.18);
      g.gain.setValueAtTime(peak * 0.9, now + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(now, idx * 0.4);
      src.stop(now + dur + 0.05);
    });

    // 2. Rhythmic festive applause hand-claps
    const clapCount = excited ? 7 : 5;
    for (let i = 0; i < clapCount; i++) {
      const t = now + 0.06 + i * (excited ? 0.14 : 0.17) + (Math.random() - 0.5) * 0.03;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(1950 + (i % 3) * 320, t);
      hp.Q.value = 1.4;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, t);
      cg.gain.linearRampToValueAtTime(excited ? 0.11 : 0.075, t + 0.008);
      cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      src.connect(hp);
      hp.connect(cg);
      cg.connect(out);
      src.start(t, Math.random() * 1.2, 0.09);
    }

    // 3. Sparkling Taiwanese festival chime arpeggio when waving
    if (excited) {
      const chime = [783.99, 987.77, 1174.66, 1567.98];
      chime.forEach((hz, idx) => {
        this.synthTone(hz, hz * 1.005, 0.18, 'sine', 0.14, 0.04 + idx * 0.055);
      });
    }
  }

  public playCharacterSelectVoice(charId: CharacterId): void {
    if (this.mgr.isMuted()) return;
    const key = `vo_select_${charId}`;
    const prof = CHARACTER_VOICE_PROFILES[charId];
    if (this.loadedVoices.has(key)) {
      this.mgr.playSfx(key, { volume: 0.96, rate: prof.playbackRate, minGapMs: 180 });
      return;
    }
    if (this.speakTaiwaneseFallback(charId, prof.selectFallback, 'select')) {
      return;
    }
    this.synthFormantShout(charId, 'select');
  }

  public playCharacterUltimateVoice(charId: CharacterId, fallbackLine?: string): void {
    if (this.mgr.isMuted()) return;
    const key = `vo_ult_${charId}`;
    const prof = CHARACTER_VOICE_PROFILES[charId];
    if (this.loadedVoices.has(key)) {
      this.mgr.playSfx(key, { volume: 1.0, rate: prof.playbackRate, minGapMs: 400 });
      return;
    }

    // Fallback 1: Browser Web Speech API strictly configured for zh-TW / Taiwanese delivery
    if (fallbackLine && this.speakTaiwaneseFallback(charId, fallbackLine, 'ultimate')) {
      return;
    }

    // Fallback 2: Procedural Web Audio formant shout (guaranteed audio)
    this.synthFormantShout(charId, 'ultimate');
  }

  public playBanterVoice(
    kind: 'overtake' | 'bump' | 'passed',
    charId: CharacterId,
    fallbackLine?: string,
  ): void {
    if (this.mgr.isMuted()) return;
    const nowMs = performance.now();
    if (nowMs - this.lastBanterVoiceTime < 1500) return;
    this.lastBanterVoiceTime = nowMs;

    if (kind === 'bump') {
      // Crisp arcade comic bump impact thud
      this.synthTone(185, 82, 0.11, 'triangle', 0.24, 0);
      this.synthTone(340, 140, 0.08, 'sawtooth', 0.14, 0.02);
    }

    const key = `vo_banter_${kind}_${charId}`;
    const prof = CHARACTER_VOICE_PROFILES[charId];
    if (this.loadedVoices.has(key)) {
      this.mgr.playSfx(key, {
        volume: kind === 'bump' ? 0.92 : 0.88,
        rate: prof.playbackRate,
        minGapMs: 900,
      });
      return;
    }

    const line =
      fallbackLine ??
      (kind === 'overtake'
        ? prof.overtakeFallback
        : kind === 'bump'
          ? prof.bumpFallback
          : prof.passedFallback);
    if (this.speakTaiwaneseFallback(charId, line, kind)) {
      return;
    }
    this.synthFormantShout(charId, kind);
  }

  private speakTaiwaneseFallback(
    charId: CharacterId,
    line: string,
    mode: 'select' | 'ultimate' | 'overtake' | 'bump' | 'passed',
  ): boolean {
    if (!line || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return false;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(line);
      utter.lang = 'zh-TW';
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      // Strictly select Traditional Chinese / Taiwan voices only (never Japanese)
      const nonJaVoices = voices.filter((v) => !v.lang.toLowerCase().startsWith('ja'));
      const twVoice =
        nonJaVoices.find((v) => v.lang.toLowerCase() === 'zh-tw') ??
        nonJaVoices.find((v) => v.lang.toLowerCase().startsWith('zh-hant')) ??
        nonJaVoices.find((v) => v.lang.toLowerCase().startsWith('zh'));
      if (twVoice) utter.voice = twVoice;
      const prof = CHARACTER_VOICE_PROFILES[charId];
      const modeRateBoost = mode === 'ultimate' ? 1.06 : mode === 'select' ? 0.98 : 1.02;
      const modePitchBoost = mode === 'ultimate' ? 1.05 : mode === 'bump' ? 1.04 : 1.0;
      utter.rate = Math.min(1.6, Math.max(0.7, prof.speechRate * modeRateBoost));
      utter.pitch = Math.min(1.8, Math.max(0.55, prof.speechPitch * modePitchBoost));
      utter.volume = mode === 'ultimate' ? 0.98 : 0.92;
      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      return false;
    }
  }

  // Expressive Web Audio formant-synthesized Taiwanese arcade vocal shout fallback
  private synthFormantShout(
    charId: CharacterId,
    mode: 'select' | 'ultimate' | 'overtake' | 'bump' | 'passed',
  ): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out || ctx.state !== 'running') return;

    const prof = CHARACTER_VOICE_PROFILES[charId];
    const f0 = prof.basePitchHz;
    const fs = prof.formantShift;
    const now = ctx.currentTime;

    // Sequence of energetic Taiwanese Hokkien-style syllable contours
    // ("TSHIONG-AA!" / "TSHUI-LOH-KHI!" / "SIAM-KHUI!" / "M-THANG!" / "MO-TSAU!")
    const syllables: Array<{ f1: number; f2: number; pitch: number; dur: number; gap: number }> =
      mode === 'ultimate'
        ? [
            { f1: 480, f2: 1050, pitch: 1.12, dur: 0.13, gap: 0.02 }, // "TSHIONG-"
            { f1: 780, f2: 1320, pitch: 1.44, dur: 0.34, gap: 0.0 },  // "AAAA!!"
          ]
        : mode === 'select'
          ? [
              { f1: 500, f2: 1480, pitch: 1.05, dur: 0.1, gap: 0.02 }, // "TSHUI-"
              { f1: 680, f2: 1240, pitch: 1.22, dur: 0.16, gap: 0.0 }, // "LOH-KHI!"
            ]
          : mode === 'overtake'
            ? [
                { f1: 520, f2: 1850, pitch: 1.15, dur: 0.09, gap: 0.02 }, // "SIAM-"
                { f1: 720, f2: 1220, pitch: 1.32, dur: 0.18, gap: 0.0 },  // "KHUI!"
              ]
            : mode === 'bump'
              ? [
                  { f1: 540, f2: 960, pitch: 1.24, dur: 0.08, gap: 0.02 },  // "M-"
                  { f1: 740, f2: 1250, pitch: 0.92, dur: 0.16, gap: 0.0 },  // "THANG!"
                ]
              : [
                  { f1: 460, f2: 1120, pitch: 1.18, dur: 0.09, gap: 0.02 }, // "MO-"
                  { f1: 700, f2: 1180, pitch: 1.28, dur: 0.17, gap: 0.0 },  // "TSAU!"
                ];

    let cursor = now + 0.01;
    for (const syl of syllables) {
      const osc = ctx.createOscillator();
      osc.type = prof.oscType;
      osc.frequency.setValueAtTime(f0 * syl.pitch, cursor);
      osc.frequency.exponentialRampToValueAtTime(
        f0 * syl.pitch * (mode === 'ultimate' ? 1.14 : 0.94),
        cursor + syl.dur,
      );

      const b1 = ctx.createBiquadFilter();
      b1.type = 'bandpass';
      b1.frequency.setValueAtTime(syl.f1 * fs, cursor);
      b1.Q.value = 4.5;

      const b2 = ctx.createBiquadFilter();
      b2.type = 'bandpass';
      b2.frequency.setValueAtTime(syl.f2 * fs, cursor);
      b2.Q.value = 5.5;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, cursor);
      gain.gain.linearRampToValueAtTime(0.32, cursor + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, cursor + syl.dur);

      osc.connect(b1);
      osc.connect(b2);
      b1.connect(gain);
      b2.connect(gain);
      gain.connect(out);

      osc.start(cursor);
      osc.stop(cursor + syl.dur + 0.02);
      cursor += syl.dur + syl.gap;
    }
  }

  /**
   * Crisp camera-shutter double-click followed by a cheerful bright two-note chime
   * when the player rides past an iconic Taiwanese roadside photo landmark.
   */
  public playPhotoCheckIn(): void {
    if (this.mgr.isMuted()) return;
    const ctx = this.mgr.context;
    const out = this.mgr.sfxGain;
    if (!ctx || !out) return;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const buf = this.getOrCreateNoiseBuffer(ctx);

    // 1. Crisp mechanical camera shutter double-click (two ultra-short filtered bursts)
    const shutterOffsets = [0, 0.048];
    for (let i = 0; i < shutterOffsets.length; i++) {
      const t = now + shutterOffsets[i];
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(i === 0 ? 3400 : 2600, t);
      bp.Q.value = 1.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.42 : 0.28, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(t, Math.random() * 0.8, 0.04);
    }

    // 2. Cheerful Nintendo-style sparkling two-note check-in chime (E6 -> A6)
    const notes = [
      { freq: 1318.5, delay: 0.07, dur: 0.16, vol: 0.18 },
      { freq: 1760.0, delay: 0.16, dur: 0.28, vol: 0.22 },
    ];
    for (const n of notes) {
      const t = now + n.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(n.vol, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + n.dur + 0.02);
    }
  }

  public dispose(): void {
    this.stopSynthBgm();
    this.stopRideAmbience();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    this.mgr.dispose();
  }
}
