import type { CharacterDef, PodiumEntry, RaceResult } from './types';

interface FizzParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'foam' | 'droplet' | 'sparkle';
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  rot: number;
  vrot: number;
  swayPhase: number;
}

interface FlyingCork {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  life: number;
  maxLife: number;
}

interface PopCallout {
  text: string;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  color: string;
}

interface CameraFlash {
  x: number;
  y: number;
  r: number;
  life: number;
  maxLife: number;
}

interface RiderVisualProfile {
  jerseyPrimary: string;
  jerseySecondary: string;
  jerseyPattern: 'chevron' | 'lightning' | 'flames' | 'polkadot' | 'bands' | 'stripe';
  helmetPrimary: string;
  helmetSecondary: string;
  hairColor: string;
  hairStyle: 'spiky' | 'swept' | 'wild' | 'neat' | 'tousled' | 'ponytail' | 'twintails';
  skinColor: string;
  shadesStyle: 'none' | 'on_helmet' | 'cyan_visor' | 'dark_sport' | 'gold_visor';
  shoeColor: string;
  stubble?: boolean;
}

const CONFETTI_COLORS = ['#ffd426', '#ef4444', '#22c55e', '#38bdf8', '#f472b6', '#fb923c', '#ffffff', '#a855f7'];
const POP_PHRASES = [
  '碰！香檳噴射！！',
  '乾杯！！POP！！',
  '台灣魂制霸！！',
  '王者降臨！！',
  '太神啦！！✨',
  '熱血冠軍！！',
  '全場歡呼！！🎉',
];

function getRiderVisualProfile(entry: PodiumEntry): RiderVisualProfile {
  switch (entry.characterId) {
    case 'zhan':
      return {
        jerseyPrimary: '#dc2626',
        jerseySecondary: '#ffffff',
        jerseyPattern: 'chevron',
        helmetPrimary: '#f8fafc',
        helmetSecondary: '#334155',
        hairColor: '#1e1b18',
        hairStyle: 'spiky',
        skinColor: '#f8cfa0',
        shadesStyle: 'on_helmet',
        shoeColor: '#dc2626',
        stubble: true,
      };
    case 'qiu':
      return {
        jerseyPrimary: '#f8fafc',
        jerseySecondary: '#1e293b',
        jerseyPattern: 'lightning',
        helmetPrimary: '#f8fafc',
        helmetSecondary: '#1e293b',
        hairColor: '#0f172a',
        hairStyle: 'swept',
        skinColor: '#fce0bd',
        shadesStyle: 'dark_sport',
        shoeColor: '#1d4ed8',
      };
    case 'jiji':
      return {
        jerseyPrimary: '#22c55e',
        jerseySecondary: '#14532d',
        jerseyPattern: 'flames',
        helmetPrimary: '#16a34a',
        helmetSecondary: '#0f172a',
        hairColor: '#1c1917',
        hairStyle: 'wild',
        skinColor: '#f6c89a',
        shadesStyle: 'dark_sport',
        shoeColor: '#0d9488',
      };
    case 'kun':
      return {
        jerseyPrimary: '#115e59',
        jerseySecondary: '#0f172a',
        jerseyPattern: 'bands',
        helmetPrimary: '#0f766e',
        helmetSecondary: '#134e4a',
        hairColor: '#18181b',
        hairStyle: 'neat',
        skinColor: '#fde2c4',
        shadesStyle: 'none',
        shoeColor: '#dc2626',
      };
    case 'qi':
      return {
        jerseyPrimary: '#7c3aed',
        jerseySecondary: '#eab308',
        jerseyPattern: 'bands',
        helmetPrimary: '#6d28d9',
        helmetSecondary: '#c4b5fd',
        hairColor: '#1c1917',
        hairStyle: 'tousled',
        skinColor: '#fbd8b4',
        shadesStyle: 'none',
        shoeColor: '#7c3aed',
      };
    case 'lin':
      return {
        jerseyPrimary: '#2563eb',
        jerseySecondary: '#ffffff',
        jerseyPattern: 'stripe',
        helmetPrimary: '#f8fafc',
        helmetSecondary: '#38bdf8',
        hairColor: '#1e293b',
        hairStyle: 'ponytail',
        skinColor: '#fde8d4',
        shadesStyle: 'cyan_visor',
        shoeColor: '#2563eb',
      };
    case 'su':
      return {
        jerseyPrimary: '#fb7185',
        jerseySecondary: '#fb923c',
        jerseyPattern: 'chevron',
        helmetPrimary: '#f97316',
        helmetSecondary: '#fed7aa',
        hairColor: '#5c3317',
        hairStyle: 'twintails',
        skinColor: '#fde6d2',
        shadesStyle: 'none',
        shoeColor: '#fb923c',
      };
    default: {
      const variant = (entry.outfitVariant ?? entry.rank) % 4;
      const tier = entry.npcTier ?? 'club';
      const hairColors = ['#1e293b', '#451a03', '#312e81', '#27272a'];
      const hairStyles: RiderVisualProfile['hairStyle'][] = ['spiky', 'swept', 'neat', 'tousled'];
      const patterns: RiderVisualProfile['jerseyPattern'][] = ['bands', 'chevron', 'polkadot', 'stripe'];
      const shades: RiderVisualProfile['shadesStyle'][] = ['gold_visor', 'dark_sport', 'on_helmet', 'cyan_visor'];
      const skins = ['#f8cfa0', '#fce0bd', '#f4c292', '#fde2c4'];
      return {
        jerseyPrimary: entry.accentColor,
        jerseySecondary: tier === 'pro' ? '#0f172a' : '#ffffff',
        jerseyPattern: tier === 'climber' ? 'polkadot' : tier === 'pro' ? 'bands' : patterns[variant],
        helmetPrimary: entry.accentColor,
        helmetSecondary: '#ffffff',
        hairColor: hairColors[variant],
        hairStyle: hairStyles[variant],
        skinColor: skins[variant],
        shadesStyle: tier === 'pro' ? 'gold_visor' : shades[variant],
        shoeColor: tier === 'pro' ? '#ffd426' : '#ffffff',
      };
    }
  }
}

export class PodiumRenderer {
  private fizz: FizzParticle[] = [];
  private confetti: ConfettiPiece[] = [];
  private corks: FlyingCork[] = [];
  private callouts: PopCallout[] = [];
  private flashes: CameraFlash[] = [];
  private flashCooldown = 0.25;
  private popIndex = 0;
  private bottleRecoil = 0;
  private screenBounce = 0;
  private celebrationBoost = 0;

  constructor() {
    this.seedAmbientConfetti();
  }

  private seedAmbientConfetti(): void {
    this.confetti = [];
    for (let i = 0; i < 72; i++) {
      this.confetti.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.06,
        vy: 0.08 + Math.random() * 0.14,
        w: 7 + Math.random() * 6,
        h: 4 + Math.random() * 4,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 7,
        swayPhase: Math.random() * Math.PI * 2,
      });
    }
  }

  public reset(): void {
    this.fizz = [];
    this.corks = [];
    this.callouts = [];
    this.flashes = [];
    this.flashCooldown = 0.2;
    this.popIndex = 0;
    this.bottleRecoil = 0;
    this.screenBounce = 0;
    this.celebrationBoost = 0;
    this.seedAmbientConfetti();
  }

  private spawnCameraFlash(burst = false): void {
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = burst
      ? 0.08 + Math.random() * 0.84
      : side < 0
        ? 0.04 + Math.random() * 0.24
        : 0.72 + Math.random() * 0.24;
    const y = burst ? 0.22 + Math.random() * 0.52 : 0.44 + Math.random() * 0.34;
    this.flashes.push({
      x,
      y,
      r: 18 + Math.random() * 22,
      life: 0.26 + Math.random() * 0.14,
      maxLife: 0.35,
    });
  }

  public triggerChampagnePop(originXFrac = 0.5, originYFrac = 0.44): void {
    this.bottleRecoil = 1.0;
    this.screenBounce = 1.0;
    this.celebrationBoost = 1.0;

    // Paparazzi camera flash burst!
    for (let i = 0; i < 6; i++) {
      this.spawnCameraFlash(true);
    }

    // 1. Flying cork
    this.corks.push({
      x: originXFrac,
      y: originYFrac,
      vx: (Math.random() - 0.5) * 0.18 + 0.05,
      vy: -0.72 - Math.random() * 0.18,
      rot: -0.4,
      vrot: 11 + Math.random() * 6,
      life: 1.45,
      maxLife: 1.45,
    });

    // 2. Golden & creamy-white champagne fountain spray
    const fizzColors = ['#fffbeb', '#fef08a', '#fde047', '#ffffff', '#fcd34d'];
    for (let i = 0; i < 76; i++) {
      const spread = (Math.random() - 0.5) * 0.78;
      const speed = 0.32 + Math.random() * 0.55;
      const angle = -Math.PI / 2 + spread;
      const isFoam = i % 3 === 0;
      const isSparkle = i % 6 === 0;
      this.fizz.push({
        x: originXFrac + (Math.random() - 0.5) * 0.02,
        y: originYFrac + (Math.random() - 0.5) * 0.015,
        vx: Math.cos(angle) * speed * 0.68,
        vy: Math.sin(angle) * speed,
        r: isSparkle ? 6 + Math.random() * 4.5 : isFoam ? 5 + Math.random() * 6 : 2.5 + Math.random() * 3.5,
        color: fizzColors[i % fizzColors.length],
        alpha: 1,
        life: 0.8 + Math.random() * 0.85,
        maxLife: 1.55,
        kind: isSparkle ? 'sparkle' : isFoam ? 'foam' : 'droplet',
      });
    }

    // 3. Extra celebratory confetti burst
    for (let i = 0; i < 42; i++) {
      if (this.confetti.length > 190) this.confetti.shift();
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
      const spd = 0.24 + Math.random() * 0.48;
      this.confetti.push({
        x: originXFrac,
        y: originYFrac,
        vx: Math.cos(angle) * spd * 0.65,
        vy: Math.sin(angle) * spd,
        w: 8 + Math.random() * 6,
        h: 4.5 + Math.random() * 4,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 13,
        swayPhase: Math.random() * Math.PI * 2,
      });
    }

    // 4. Shonen manga POP! badge (placed cleanly in open sky flanking the arch)
    const phrase = POP_PHRASES[this.popIndex % POP_PHRASES.length];
    const side = this.popIndex % 2 === 0 ? 1 : -1;
    this.popIndex++;
    this.callouts = [
      {
        text: phrase,
        x: side > 0 ? Math.min(0.84, Math.max(0.74, originXFrac + 0.25)) : Math.max(0.16, Math.min(0.26, originXFrac - 0.25)),
        y: Math.max(0.24, originYFrac - 0.04),
        life: 1.35,
        maxLife: 1.35,
        color: this.popIndex % 2 === 0 ? '#ffd426' : '#ffffff',
      },
    ];
  }

  public step(dt: number): void {
    this.bottleRecoil = Math.max(0, this.bottleRecoil - dt * 3.0);
    this.screenBounce = Math.max(0, this.screenBounce - dt * 4.5);
    this.celebrationBoost = Math.max(0, this.celebrationBoost - dt * 1.8);

    // Periodic ambient paparazzi camera flashes in the cheering crowd
    this.flashCooldown -= dt;
    if (this.flashCooldown <= 0) {
      this.spawnCameraFlash(false);
      this.flashCooldown = 0.22 + Math.random() * 0.35;
    }

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].life -= dt;
      if (this.flashes[i].life <= 0) this.flashes.splice(i, 1);
    }

    // Update champagne fizz
    for (let i = this.fizz.length - 1; i >= 0; i--) {
      const p = this.fizz[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.fizz.splice(i, 1);
        continue;
      }
      p.vy += 0.68 * dt;
      p.vx *= 1 - dt * 0.4;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = Math.min(1, p.life / (p.maxLife * 0.45));
    }

    // Update flying corks
    for (let i = this.corks.length - 1; i >= 0; i--) {
      const c = this.corks[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.corks.splice(i, 1);
        continue;
      }
      c.vy += 1.25 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;
    }

    // Update confetti
    for (const c of this.confetti) {
      c.swayPhase += dt * 4.2;
      c.vy = Math.min(0.24, c.vy + 0.35 * dt);
      c.vx *= 1 - dt * 1.1;
      c.x += (c.vx + Math.sin(c.swayPhase) * 0.035) * dt;
      c.y += c.vy * dt;
      c.rot += c.vrot * dt;
      if (c.y > 1.06) {
        c.y = -0.05;
        c.x = Math.random();
        c.vy = 0.09 + Math.random() * 0.12;
        c.vx = (Math.random() - 0.5) * 0.05;
      }
      if (c.x < -0.05) c.x = 1.05;
      if (c.x > 1.05) c.x = -0.05;
    }

    // Update comic pop callouts
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const b = this.callouts[i];
      b.life -= dt;
      b.y -= dt * 0.042;
      if (b.life <= 0) this.callouts.splice(i, 1);
    }
  }

  public getPlayerNozzleFrac(result: RaceResult, width: number, height: number): { x: number; y: number } {
    const layout = this.computeLayout(width, height);
    // 1st place always holds the champagne bottle; if player is on podium at rank 1, it's center
    const stepRect = this.getStepRect(layout, 1);
    const nozzleX = stepRect.cx + layout.unit * 0.25;
    const nozzleY = stepRect.topY - layout.unit * 0.62;
    return { x: nozzleX / Math.max(1, width), y: nozzleY / Math.max(1, height) };
  }

  private computeLayout(width: number, height: number) {
    const isShort = height < 500;
    const isNarrow = width < 520;
    const topSafe = isShort ? 56 : 86;
    const bottomSafe = isShort ? 116 : isNarrow ? 172 : 158;
    const stageH = Math.max(180, height - topSafe - bottomSafe);
    const groundY = topSafe + stageH * 0.91;
    const unit = Math.min(width * (isNarrow ? 0.28 : 0.22), stageH * 0.45, 205);
    return { cx: width * 0.5, groundY, topSafe, stageH, unit, isShort, isNarrow };
  }

  private getStepRect(
    layout: { cx: number; groundY: number; unit: number },
    rank: 1 | 2 | 3,
  ): { x: number; cx: number; topY: number; w: number; h: number } {
    const stepW1 = layout.unit * 0.98;
    const stepWSide = layout.unit * 0.88;
    const h1 = layout.unit * 0.66;
    const h2 = layout.unit * 0.48;
    const h3 = layout.unit * 0.37;
    if (rank === 1) {
      return { x: layout.cx - stepW1 / 2, cx: layout.cx, topY: layout.groundY - h1, w: stepW1, h: h1 };
    }
    if (rank === 2) {
      const cx = layout.cx - (stepW1 + stepWSide) * 0.5 + 2;
      return { x: cx - stepWSide / 2, cx, topY: layout.groundY - h2, w: stepWSide, h: h2 };
    }
    const cx = layout.cx + (stepW1 + stepWSide) * 0.5 - 2;
    return { x: cx - stepWSide / 2, cx, topY: layout.groundY - h3, w: stepWSide, h: h3 };
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    podiumTime: number,
    result: RaceResult,
    _playerChar: CharacterDef,
    images: Record<string, HTMLImageElement>,
  ): void {
    const layout = this.computeLayout(width, height);
    const bounceY = Math.sin(this.screenBounce * Math.PI) * 5;

    ctx.save();
    ctx.translate(0, bounceY);

    // 1. Bright Sunny Sky + Rotating Shonen Sunburst Rays + Fluffy Clouds
    this.drawSkyAndSunburst(ctx, width, height, layout.cx, layout.groundY - layout.unit * 0.95, podiumTime);

    // 2. Animated Multi-Color Sweeping Spotlights (behind arch)
    this.drawSweepingSpotlights(ctx, width, height, layout, podiumTime);

    // 3. Layered Taiwan Mountains + Festive Town Square + Glossy Marquee Arch + Red Carpet
    this.drawTownSquareBackdrop(ctx, width, height, layout, podiumTime, result.routeName);

    // 4. Fluttering Overhead Festival Bunting Flags
    this.drawFestivalBunting(ctx, width, layout.topSafe * 0.52, podiumTime);

    // 5. Golden Champion Spotlight Beam behind 1st Place
    this.drawChampionSpotlight(ctx, layout.cx, layout.groundY - layout.unit * 0.76, layout.unit, podiumTime);

    // 6. Back-Row Cheering Spectators
    this.drawCheeringCrowd(ctx, width, height, layout.groundY, layout.unit, podiumTime, 'back');

    // 7. Glossy 3D-Styled 3-Tier Arcade Podium & Distinct Expressive Celebrating Riders
    // Draw 2nd & 3rd first, then 1st in center foreground so 1st place overlaps cleanly!
    const order: Array<1 | 2 | 3> = [2, 3, 1];
    for (const rank of order) {
      const entry = result.podiumEntries.find((e) => e.rank === rank);
      const rect = this.getStepRect(layout, rank);
      this.drawPodiumTier(ctx, rect, rank, entry, images, podiumTime);
      if (entry) {
        this.drawPodiumCharacter(ctx, rect, layout.unit, entry, podiumTime);
      }
    }

    // 8. Stage-Floor Decorative Spot Lamps flanking the podium
    this.drawStageFloorLamps(ctx, layout, podiumTime);

    // 9. Foreground Side Cheering Spectators (clear of center)
    this.drawCheeringCrowd(ctx, width, height, layout.groundY, layout.unit, podiumTime, 'front');

    // 10. Paparazzi Camera Flashes, Confetti, Champagne Fizz Fountain & Flying Cork
    this.drawCameraFlashes(ctx, width, height);
    this.drawConfetti(ctx, width, height);
    this.drawFizzParticles(ctx, width, height);
    this.drawFlyingCorks(ctx, width, height);

    // 11. Comic Manga POP! Callouts
    this.drawPopCallouts(ctx, width, height);

    // 12. Smooth Camera-Flash Transition Fade-In
    if (podiumTime < 0.45) {
      const flashAlpha = (1 - podiumTime / 0.45) * 0.82;
      ctx.fillStyle = `rgba(255, 251, 235, ${flashAlpha})`;
      ctx.fillRect(0, -10, width, height + 20);
    }

    ctx.restore();
  }

  private drawSkyAndSunburst(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    cx: number,
    cy: number,
    t: number,
  ): void {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
    skyGrad.addColorStop(0, '#0275d8');
    skyGrad.addColorStop(0.42, '#29b6f6');
    skyGrad.addColorStop(0.74, '#bae6fd');
    skyGrad.addColorStop(1, '#fef3c7');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    // Rotating golden-white anime sunburst rays (雙層熱血放射光芒)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.16);
    const rayCount = 22;
    const maxR = Math.hypot(width, height);
    for (let i = 0; i < rayCount; i++) {
      const a0 = (i / rayCount) * Math.PI * 2;
      const a1 = a0 + (Math.PI / rayCount) * (i % 2 === 0 ? 0.86 : 0.48);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 251, 215, 0.28)' : 'rgba(255, 212, 38, 0.16)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxR, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Animated Japanese sports-anime peripheral speed lines (熱血動漫集中線)
    ctx.save();
    ctx.translate(cx, cy);
    const speedLineCount = 44;
    const innerR = Math.min(width, height) * (0.34 - this.celebrationBoost * 0.08);
    const outerR = Math.hypot(width, height) * 0.95;
    const pulseAlpha = 0.14 + this.celebrationBoost * 0.26;
    for (let i = 0; i < speedLineCount; i++) {
      const baseA = (i / speedLineCount) * Math.PI * 2 + Math.sin(t * 1.4 + i) * 0.015;
      const jitter = ((i * 73 + Math.floor(t * 14)) % 10) / 10;
      const rStart = innerR + jitter * Math.min(width, height) * 0.14;
      const halfSpan = (0.004 + (i % 3 === 0 ? 0.005 : 0.002)) * (1 + this.celebrationBoost * 0.7);
      ctx.fillStyle = i % 3 === 0 ? `rgba(255, 251, 224, ${pulseAlpha.toFixed(3)})` : `rgba(255, 255, 255, ${(pulseAlpha * 0.78).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(Math.cos(baseA) * rStart, Math.sin(baseA) * rStart);
      ctx.lineTo(Math.cos(baseA - halfSpan) * outerR, Math.sin(baseA - halfSpan) * outerR);
      ctx.lineTo(Math.cos(baseA + halfSpan) * outerR, Math.sin(baseA + halfSpan) * outerR);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Glossy puffy anime clouds
    for (let i = 0; i < 4; i++) {
      const drift = ((t * 11 + i * width * 0.28) % (width + 200)) - 100;
      const cloudY = height * (0.13 + (i % 2) * 0.08);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.65)';
      ctx.beginPath();
      ctx.arc(drift, cloudY + 5, 26, 0, Math.PI * 2);
      ctx.arc(drift + 24, cloudY - 3, 32, 0, Math.PI * 2);
      ctx.arc(drift + 52, cloudY + 5, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.beginPath();
      ctx.arc(drift, cloudY, 25, 0, Math.PI * 2);
      ctx.arc(drift + 24, cloudY - 9, 31, 0, Math.PI * 2);
      ctx.arc(drift + 52, cloudY, 23, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawSweepingSpotlights(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    layout: { cx: number; groundY: number; unit: number },
    t: number,
  ): void {
    const beams = [
      { ox: layout.cx - layout.unit * 1.85, oy: layout.groundY, baseAngle: -1.12, amp: 0.28, spd: 1.35, color: 'rgba(56, 189, 248, 0.24)' },
      { ox: layout.cx + layout.unit * 1.85, oy: layout.groundY, baseAngle: -Math.PI + 1.12, amp: 0.28, spd: 1.5, color: 'rgba(244, 114, 182, 0.22)' },
      { ox: width * 0.22, oy: 0, baseAngle: 1.3, amp: 0.22, spd: 1.1, color: 'rgba(255, 235, 130, 0.16)' },
      { ox: width * 0.78, oy: 0, baseAngle: Math.PI - 1.3, amp: 0.22, spd: 1.25, color: 'rgba(255, 235, 130, 0.16)' },
    ];
    const len = Math.max(width, height) * 0.95;

    ctx.save();
    for (let i = 0; i < beams.length; i++) {
      const b = beams[i];
      const ang = b.baseAngle + Math.sin(t * b.spd + i * 1.7) * b.amp;
      const spread = 0.13;
      const x1 = b.ox + Math.cos(ang - spread) * len;
      const y1 = b.oy + Math.sin(ang - spread) * len;
      const x2 = b.ox + Math.cos(ang + spread) * len;
      const y2 = b.oy + Math.sin(ang + spread) * len;
      const grad = ctx.createLinearGradient(b.ox, b.oy, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
      grad.addColorStop(0, b.color);
      grad.addColorStop(0.7, 'rgba(255, 255, 255, 0.04)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(b.ox, b.oy);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawTownSquareBackdrop(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    layout: { cx: number; groundY: number; topSafe: number; unit: number },
    t: number,
    routeName: string,
  ): void {
    const horizonY = layout.groundY - layout.unit * 0.34;

    // Far misty Taiwan ridge
    ctx.fillStyle = '#38b2ac';
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.quadraticCurveTo(width * 0.14, horizonY - layout.unit * 1.02, width * 0.32, horizonY - layout.unit * 0.38);
    ctx.quadraticCurveTo(width * 0.52, horizonY - layout.unit * 1.12, width * 0.72, horizonY - layout.unit * 0.42);
    ctx.quadraticCurveTo(width * 0.9, horizonY - layout.unit * 0.85, width, horizonY);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Closer lush emerald foothills
    ctx.fillStyle = '#22a06b';
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 4);
    ctx.quadraticCurveTo(width * 0.2, horizonY - layout.unit * 0.72, width * 0.4, horizonY - layout.unit * 0.2);
    ctx.quadraticCurveTo(width * 0.6, horizonY - layout.unit * 0.78, width * 0.82, horizonY - layout.unit * 0.24);
    ctx.quadraticCurveTo(width * 0.94, horizonY - layout.unit * 0.52, width, horizonY + 4);
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Quaint festive town square buildings on left and right edges
    const bldgColors = ['#fde68a', '#fed7aa', '#fca5a5', '#bfdbfe'];
    const roofColors = ['#dc2626', '#ea580c', '#2563eb', '#b91c1c'];
    const bldgW = Math.max(54, layout.unit * 0.42);
    const drawHouse = (x: number, idx: number, hScale: number) => {
      const h = layout.unit * 0.64 * hScale;
      const y = horizonY - h + 18;
      ctx.fillStyle = bldgColors[idx % bldgColors.length];
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.fillRect(x, y, bldgW, h);
      ctx.strokeRect(x, y, bldgW, h);

      // Sloped tile roof
      ctx.fillStyle = roofColors[idx % roofColors.length];
      ctx.beginPath();
      ctx.moveTo(x - 6, y);
      ctx.lineTo(x + bldgW * 0.5, y - 20);
      ctx.lineTo(x + bldgW + 6, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Warm window panes + festive awning
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(x + bldgW * 0.18, y + 14, bldgW * 0.24, 15);
      ctx.strokeRect(x + bldgW * 0.18, y + 14, bldgW * 0.24, 15);
      ctx.fillRect(x + bldgW * 0.58, y + 14, bldgW * 0.24, 15);
      ctx.strokeRect(x + bldgW * 0.58, y + 14, bldgW * 0.24, 15);
    };

    drawHouse(12, 0, 1.06);
    drawHouse(12 + bldgW * 0.94, 1, 0.84);
    drawHouse(width - 12 - bldgW, 2, 1.06);
    drawHouse(width - 12 - bldgW * 1.94, 3, 0.84);

    // Town Square Plaza Floor (warm brick cobble gradient + perspective stone lines)
    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    floorGrad.addColorStop(0, '#f7d8b5');
    floorGrad.addColorStop(1, '#d49a60');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, width, height - horizonY);

    // Subtle cobble horizontal courses
    ctx.strokeStyle = 'rgba(146, 64, 14, 0.16)';
    ctx.lineWidth = 1.5;
    for (let row = 1; row <= 5; row++) {
      const ry = horizonY + ((height - horizonY) * (row * row)) / 26;
      ctx.beginPath();
      ctx.moveTo(0, ry);
      ctx.lineTo(width, ry);
      ctx.stroke();
    }

    // Plaza border curb
    ctx.fillStyle = '#92400e';
    ctx.fillRect(0, horizonY, width, 4);

    // Plush Red Carpet leading up to the 3-tier Podium
    const carpetTopW = layout.unit * 2.95;
    const carpetBotW = layout.unit * 3.95;
    const carpetGrad = ctx.createLinearGradient(0, layout.groundY, 0, height);
    carpetGrad.addColorStop(0, '#ef4444');
    carpetGrad.addColorStop(0.5, '#dc2626');
    carpetGrad.addColorStop(1, '#991b1b');
    ctx.fillStyle = carpetGrad;
    ctx.beginPath();
    ctx.moveTo(layout.cx - carpetTopW / 2, layout.groundY - 4);
    ctx.lineTo(layout.cx + carpetTopW / 2, layout.groundY - 4);
    ctx.lineTo(layout.cx + carpetBotW / 2, height);
    ctx.lineTo(layout.cx - carpetBotW / 2, height);
    ctx.closePath();
    ctx.fill();

    // Double gold trim lines on red carpet
    ctx.strokeStyle = '#ffd426';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(layout.cx - carpetTopW * 0.46, layout.groundY - 2);
    ctx.lineTo(layout.cx - carpetBotW * 0.46, height);
    ctx.moveTo(layout.cx + carpetTopW * 0.46, layout.groundY - 2);
    ctx.lineTo(layout.cx + carpetBotW * 0.46, height);
    ctx.stroke();

    // Raised glossy circular stage dais under the 3 pedestals
    const daisW = layout.unit * 3.18;
    const daisH = 22;
    const daisGrad = ctx.createLinearGradient(layout.cx - daisW / 2, layout.groundY, layout.cx + daisW / 2, layout.groundY);
    daisGrad.addColorStop(0, '#1e293b');
    daisGrad.addColorStop(0.5, '#334155');
    daisGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = daisGrad;
    ctx.strokeStyle = '#ffd426';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(layout.cx, layout.groundY + 4, daisW * 0.52, daisH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Chunky Glossy Arcade Festival Arch behind the podium
    const archW = layout.unit * 3.24;
    const archH = layout.unit * 2.06;
    const archX = layout.cx - archW / 2;
    const archTopY = Math.max(layout.topSafe + 4, layout.groundY - archH);

    // Striped Metallic Arch Pillars
    const pillarW = Math.max(16, layout.unit * 0.13);
    for (const px of [archX, archX + archW - pillarW]) {
      const pGrad = ctx.createLinearGradient(px, 0, px + pillarW, 0);
      pGrad.addColorStop(0, '#e2e8f0');
      pGrad.addColorStop(0.45, '#ffffff');
      pGrad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = pGrad;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.fillRect(px, archTopY + 26, pillarW, layout.groundY - (archTopY + 26));
      ctx.strokeRect(px, archTopY + 26, pillarW, layout.groundY - (archTopY + 26));

      // Diagonal racing stripes on pillars
      ctx.fillStyle = '#ef4444';
      for (let sy = archTopY + 44; sy < layout.groundY - 14; sy += 26) {
        ctx.fillRect(px + 2, sy, pillarW - 4, 8);
      }
    }

    // Waving Checkered Racing Flags atop both arch corners
    for (const side of [-1, 1]) {
      const fx = layout.cx + side * (archW * 0.5 + 4);
      const fy = archTopY + 4;
      const wave = Math.sin(t * 7 + side) * 3;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(side * 0.28);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.lineTo(0, -24);
      ctx.stroke();

      const fw = 28;
      const fh = 18;
      const dir = side;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
          ctx.fillRect(dir > 0 ? c * (fw / 4) : -(c + 1) * (fw / 4), -24 + r * (fh / 3) + (c * wave) * 0.22, fw / 4, fh / 3);
        }
      }
      ctx.restore();
    }

    // Glossy Marquee Arch Banner Board
    const bannerH = Math.max(32, layout.unit * 0.26);
    const bannerGrad = ctx.createLinearGradient(0, archTopY, 0, archTopY + bannerH);
    bannerGrad.addColorStop(0, '#2563eb');
    bannerGrad.addColorStop(0.5, '#1d4ed8');
    bannerGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = bannerGrad;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(archX - 10, archTopY, archW + 20, bannerH, 12);
    ctx.fill();
    ctx.stroke();

    // Gloss highlight bar along top of banner
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.roundRect(archX - 4, archTopY + 3, archW + 8, bannerH * 0.34, 8);
    ctx.fill();

    // Animated Chasing Marquee Bulbs along top & bottom of banner
    const bulbCount = 16;
    const chasePhase = Math.floor(t * 8);
    for (let i = 0; i < bulbCount; i++) {
      const bx = archX - 2 + ((archW + 4) * (i + 0.5)) / bulbCount;
      const lit = (i + chasePhase) % 2 === 0;
      ctx.fillStyle = lit ? '#fef08a' : '#92400e';
      ctx.beginPath();
      ctx.arc(bx, archTopY + 4, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bx, archTopY + bannerH - 4, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Banner title text
    ctx.font = `900 ${Math.max(12, Math.round(bannerH * 0.45))}px "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.strokeText(`🏆 ${routeName}・台灣單車慶典頒獎台 🏆`, layout.cx, archTopY + bannerH * 0.52);
    ctx.fillStyle = '#ffd426';
    ctx.fillText(`🏆 ${routeName}・台灣單車慶典頒獎台 🏆`, layout.cx, archTopY + bannerH * 0.52);

    // Gently swaying red Taiwan festival lanterns hanging from arch corners
    const sway = Math.sin(t * 2.6) * 4;
    for (const side of [-1, 1]) {
      const lx = layout.cx + side * (archW * 0.44) + sway;
      const ly = archTopY + bannerH + 18;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(layout.cx + side * (archW * 0.44), archTopY + bannerH);
      ctx.lineTo(lx, ly - 10);
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(lx, ly, 11, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffd426';
      ctx.fillRect(lx - 5, ly - 15, 10, 4);
      ctx.fillRect(lx - 5, ly + 11, 10, 4);
    }
  }

  private drawFestivalBunting(ctx: CanvasRenderingContext2D, width: number, topY: number, t: number): void {
    const flagColors = ['#ef4444', '#ffd426', '#22c55e', '#3b82f6', '#ec4899'];
    const drawStrand = (x0: number, y0: number, x1: number, y1: number, sag: number, count: number) => {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo((x0 + x1) * 0.5, (y0 + y1) * 0.5 + sag, x1, y1);
      ctx.stroke();

      for (let i = 1; i < count; i++) {
        const u = i / count;
        const bx = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * ((x0 + x1) * 0.5) + u * u * x1;
        const by = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * ((y0 + y1) * 0.5 + sag) + u * u * y1;
        const flutter = Math.sin(t * 5 + i * 0.9) * 3;
        ctx.fillStyle = flagColors[i % flagColors.length];
        ctx.beginPath();
        ctx.moveTo(bx - 8, by);
        ctx.lineTo(bx + 8, by);
        ctx.lineTo(bx + flutter, by + 18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    };

    drawStrand(0, topY + 6, width * 0.52, topY - 4, 34, 11);
    drawStrand(width * 0.48, topY - 4, width, topY + 6, 34, 11);
  }

  private drawChampionSpotlight(
    ctx: CanvasRenderingContext2D,
    cx: number,
    topY: number,
    unit: number,
    t: number,
  ): void {
    const pulse = 0.85 + Math.sin(t * 3.8) * 0.15;
    const grad = ctx.createLinearGradient(cx, 0, cx, topY + unit * 0.6);
    grad.addColorStop(0, `rgba(255, 250, 200, ${0.38 * pulse})`);
    grad.addColorStop(0.6, `rgba(255, 224, 102, ${0.18 * pulse})`);
    grad.addColorStop(1, 'rgba(255, 250, 200, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - unit * 0.24, 0);
    ctx.lineTo(cx + unit * 0.24, 0);
    ctx.lineTo(cx + unit * 0.96, topY + unit * 0.55);
    ctx.lineTo(cx - unit * 0.96, topY + unit * 0.55);
    ctx.closePath();
    ctx.fill();
  }

  private drawStageFloorLamps(
    ctx: CanvasRenderingContext2D,
    layout: { cx: number; groundY: number; unit: number },
    t: number,
  ): void {
    const pulse = 0.65 + Math.sin(t * 5.2) * 0.35;
    for (const side of [-1, 1]) {
      const lx = layout.cx + side * layout.unit * 1.65;
      const ly = layout.groundY + 6;
      ctx.save();
      ctx.translate(lx, ly);
      // Lamp housing
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-12, -10, 24, 12, 4);
      ctx.fill();
      ctx.stroke();

      // Glowing lens
      ctx.fillStyle = side < 0 ? `rgba(56, 189, 248, ${pulse})` : `rgba(244, 114, 182, ${pulse})`;
      ctx.beginPath();
      ctx.ellipse(0, -10, 9, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawPodiumTier(
    ctx: CanvasRenderingContext2D,
    rect: { x: number; cx: number; topY: number; w: number; h: number },
    rank: 1 | 2 | 3,
    entry: PodiumEntry | undefined,
    images: Record<string, HTMLImageElement>,
    t: number,
  ): void {
    const { x, cx, topY, w, h } = rect;
    const bevel = rank === 1 ? 15 : 12;
    const sideDepth = rank === 1 ? 0 : 10;

    // Glossy metallic palettes per tier (Gold / Silver / Bronze)
    const palette =
      rank === 1
        ? {
            topA: '#fffbeb',
            topB: '#fde047',
            frontA: '#ffe55c',
            frontMid: '#f59e0b',
            frontB: '#b45309',
            side: '#b45309',
            rim: '#fef08a',
            badgeBg: '#92400e',
            badgeRing: '#fffbeb',
            text: '#fffbeb',
            ord: 'st',
          }
        : rank === 2
          ? {
              topA: '#ffffff',
              topB: '#cbd5e1',
              frontA: '#f1f5f9',
              frontMid: '#94a3b8',
              frontB: '#475569',
              side: '#475569',
              rim: '#f8fafc',
              badgeBg: '#1e293b',
              badgeRing: '#e2e8f0',
              text: '#ffffff',
              ord: 'nd',
            }
          : {
              topA: '#ffedd5',
              topB: '#fdba74',
              frontA: '#fb923c',
              frontMid: '#c2410c',
              frontB: '#7c2d12',
              side: '#7c2d12',
              rim: '#fed7aa',
              badgeBg: '#431407',
              badgeRing: '#fed7aa',
              text: '#fff7ed',
              ord: 'rd',
            };

    // Ground drop shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.beginPath();
    ctx.roundRect(x - 4, topY + h - 4, w + 8, 12, 6);
    ctx.fill();

    // Extruded 3D outer side bevel for 2nd (left) and 3rd (right) pedestals
    if (sideDepth > 0) {
      ctx.fillStyle = palette.side;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (rank === 2) {
        ctx.moveTo(x - sideDepth, topY - bevel + 6);
        ctx.lineTo(x, topY);
        ctx.lineTo(x, topY + h);
        ctx.lineTo(x - sideDepth, topY + h - 5);
      } else {
        ctx.moveTo(x + w, topY);
        ctx.lineTo(x + w + sideDepth, topY - bevel + 6);
        ctx.lineTo(x + w + sideDepth, topY + h - 5);
        ctx.lineTo(x + w, topY + h);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 3D Perspective Top Deck
    const topGrad = ctx.createLinearGradient(x, topY - bevel, x, topY);
    topGrad.addColorStop(0, palette.topA);
    topGrad.addColorStop(1, palette.topB);
    ctx.fillStyle = topGrad;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    const topInsetL = rank === 2 ? -sideDepth : 8;
    const topInsetR = rank === 3 ? w + sideDepth : w - 8;
    ctx.moveTo(x + topInsetL, topY - bevel);
    ctx.lineTo(x + topInsetR, topY - bevel);
    ctx.lineTo(x + w, topY);
    ctx.lineTo(x, topY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Recessed glossy top mat where rider stands
    ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.beginPath();
    ctx.ellipse(cx, topY - bevel * 0.45, w * 0.34, bevel * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Chunky Glossy Front Face
    const frontGrad = ctx.createLinearGradient(x, topY, x, topY + h);
    frontGrad.addColorStop(0, palette.frontA);
    frontGrad.addColorStop(0.55, palette.frontMid);
    frontGrad.addColorStop(1, palette.frontB);
    ctx.fillStyle = frontGrad;
    ctx.beginPath();
    ctx.roundRect(x, topY, w, h, [0, 0, 8, 8]);
    ctx.fill();

    // Inner beveled glossy frame & animated diagonal specular shine
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 2, topY + 2, w - 4, h - 4, [0, 0, 6, 6]);
    ctx.clip();

    // Top-edge bright metallic lip
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(x, topY, w, 5);

    // Animated diagonal gloss sweep across metallic front
    const sweepPos = ((t * 0.55 + rank * 0.33) % 1.8) - 0.4;
    const sx = x + sweepPos * w;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.moveTo(sx, topY);
    ctx.lineTo(sx + w * 0.22, topY);
    ctx.lineTo(sx - w * 0.08, topY + h);
    ctx.lineTo(sx - w * 0.3, topY + h);
    ctx.closePath();
    ctx.fill();

    // Subtle left edge highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x + 4, topY + 5, 7, h - 10);
    ctx.restore();

    // Crisp outer arcade outline
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(x, topY, w, h, [0, 0, 8, 8]);
    ctx.stroke();

    // Golden laurel accent behind 1st place medallion
    const badgeR = Math.min(w * 0.21, h * 0.27, 26);
    const badgeY = topY + Math.min(h * 0.36, badgeR + 14);
    if (rank === 1) {
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, badgeY, badgeR + 6, Math.PI * 0.22, Math.PI * 0.78);
      ctx.stroke();
      this.drawFourPointStar(ctx, cx - badgeR - 10, badgeY - 4, 6, '#fffbeb');
      this.drawFourPointStar(ctx, cx + badgeR + 10, badgeY - 4, 6, '#fffbeb');
    }

    // Embossed Rank Emblem Medallion
    ctx.fillStyle = palette.badgeBg;
    ctx.beginPath();
    ctx.arc(cx, badgeY, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.badgeRing;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Rank number + ordinal suffix ("1st", "2nd", "3rd")
    ctx.fillStyle = palette.text;
    ctx.font = `900 ${Math.round(badgeR * 1.15)}px "ArcadeDisplay", "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${rank}${palette.ord}`, cx, badgeY + 1);

    // Rich Racer Nameplate at bottom of pedestal
    if (entry) {
      const plateW = w - 12;
      const showSub = h >= 84 && Boolean(entry.title);
      const plateH = showSub ? Math.min(34, Math.max(30, h * 0.3)) : Math.min(24, Math.max(20, h * 0.3));
      const plateY = topY + h - plateH - 5;

      ctx.fillStyle = entry.isPlayer ? '#0f172a' : 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = entry.isPlayer ? '#ffd426' : '#f8fafc';
      ctx.lineWidth = entry.isPlayer ? 2.5 : 2;
      ctx.beginPath();
      ctx.roundRect(cx - plateW / 2, plateY, plateW, plateH, 7);
      ctx.fill();
      ctx.stroke();

      // Optional crisp mini portrait avatar badge on left of nameplate for roster characters
      const portraitImg = entry.characterId ? images[`portrait_${entry.characterId}`] : undefined;
      const hasPortrait = Boolean(portraitImg && portraitImg.complete && portraitImg.naturalWidth > 0 && plateW >= 88);
      let textCenterX = cx;
      let maxTextW = plateW - 10;

      if (hasPortrait && portraitImg) {
        const avR = Math.min(11, plateH * 0.38);
        const avX = cx - plateW / 2 + avR + 5;
        const avY = plateY + plateH * 0.5;
        ctx.save();
        ctx.beginPath();
        ctx.arc(avX, avY, avR, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(portraitImg, avX - avR, avY - avR, avR * 2, avR * 2);
        ctx.restore();
        ctx.strokeStyle = entry.isPlayer ? '#ffd426' : entry.accentColor;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(avX, avY, avR, 0, Math.PI * 2);
        ctx.stroke();

        textCenterX = cx + avR * 0.55 + 2;
        maxTextW = plateW - avR * 2 - 14;
      }

      // Racer real name
      ctx.fillStyle = entry.isPlayer ? '#ffd426' : '#ffffff';
      const nameSize = Math.max(10, Math.min(13, Math.round(plateW * 0.125)));
      ctx.font = `900 ${nameSize}px "Noto Sans TC", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const label = entry.isPlayer ? `★ ${entry.name}` : entry.name;
      ctx.fillText(label, textCenterX, showSub ? plateY + plateH * 0.35 : plateY + plateH * 0.52, maxTextW);

      // Subtitle / character title or NPC tier
      if (showSub && entry.title) {
        ctx.fillStyle = entry.isPlayer ? '#fef08a' : '#cbd5e1';
        ctx.font = `700 ${Math.max(8, Math.min(10, nameSize - 2))}px "Noto Sans TC", sans-serif`;
        ctx.fillText(entry.title, textCenterX, plateY + plateH * 0.74, maxTextW);
      }
    }
  }

  private drawPodiumCharacter(
    ctx: CanvasRenderingContext2D,
    rect: { cx: number; topY: number; w: number },
    unit: number,
    entry: PodiumEntry,
    t: number,
  ): void {
    const profile = getRiderVisualProfile(entry);
    const boostHop = Math.sin(this.celebrationBoost * Math.PI) * 16;

    // Lively Japanese cycling anime breathing, victory bounce & squash/stretch!
    let hop = 0;
    let swayAngle = 0;
    let squashX = 1;
    let squashY = 1;
    let breathY = 0;

    if (entry.rank === 1) {
      // 1st Place: Passionate anime victory hops + proud chest breathing!
      const rawSin = Math.sin(t * 6.4);
      hop = Math.abs(rawSin) * 10 + boostHop;
      breathY = Math.sin(t * 4.2) * 1.8;
      squashX = 1 + (0.5 - Math.abs(rawSin)) * 0.065;
      squashY = 1 - (0.5 - Math.abs(rawSin)) * 0.065;
      swayAngle = Math.sin(t * 3.2) * 0.036;
    } else if (entry.rank === 2) {
      // 2nd Place: Energetic clapping rhythm leaning warmly toward 1st place
      hop = Math.abs(Math.sin(t * 5.8 + 0.9)) * 6.5 + boostHop * 0.72;
      breathY = Math.sin(t * 4.6 + 0.6) * 1.4;
      swayAngle = 0.045 + Math.sin(t * 5.8) * 0.032;
    } else {
      // 3rd Place: Cheerful fist-pumping / crowd-waving sway & bounce
      hop = Math.abs(Math.sin(t * 5.2 + 2.1)) * 6.0 + boostHop * 0.68;
      breathY = Math.sin(t * 4.4 + 1.5) * 1.4;
      swayAngle = -0.03 + Math.sin(t * 4.2) * 0.068;
    }

    const baseX = rect.cx;
    const feetY = rect.topY - 6 - hop;
    const scale = (unit / 155) * (entry.rank === 1 ? 1.1 : 0.95);

    ctx.save();
    ctx.translate(baseX, feetY);

    // Anchored podium deck ground shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 6 + hop, 28 * scale * (1 - hop * 0.008), 6.2 * scale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Champion golden anime aura + orbiting 4-point sparkles!
    if (entry.rank === 1) {
      const auraGrad = ctx.createRadialGradient(0, -68 * scale, 8 * scale, 0, -68 * scale, 64 * scale);
      auraGrad.addColorStop(0, `rgba(255, 245, 160, ${(0.34 + this.celebrationBoost * 0.28).toFixed(3)})`);
      auraGrad.addColorStop(0.55, `rgba(251, 191, 36, ${(0.16 + this.celebrationBoost * 0.14).toFixed(3)})`);
      auraGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(0, -68 * scale, 64 * scale, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 5; i++) {
        const a = t * 2.4 + (i * Math.PI * 2) / 5;
        const ox = Math.cos(a) * 52 * scale;
        const oy = (-72 + Math.sin(a * 2) * 20) * scale;
        const sr = (4.8 + Math.sin(t * 8.5 + i) * 2.2) * scale;
        this.drawFourPointStar(ctx, ox, oy, sr, i % 2 === 0 ? '#fffbeb' : '#ffd426');
      }
    }

    ctx.scale(scale * squashX, scale * squashY);
    ctx.rotate(swayAngle);

    // 1. Athletic Cycling Anime Legs (tapered quads, muscular calves, tall pro socks & aero BOA shoes!)
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    const stance = entry.rank === 1 ? 5 : 3;

    // Left & Right Athletic Legs (calves + pro aero cycling socks)
    for (const s of [-1, 1]) {
      const lx = s * (8.5 + stance * 0.65);
      // Calf skin
      ctx.fillStyle = profile.skinColor;
      ctx.beginPath();
      ctx.moveTo(lx - 5.5, -30);
      ctx.quadraticCurveTo(lx + s * 2.5, -20, lx + 4.5, -13);
      ctx.lineTo(lx - 4.5, -13);
      ctx.quadraticCurveTo(lx - s * 2.5, -20, lx - 5.5, -30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tall white pro aero socks with accent cuff stripe
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(lx - 4.6, -15, 9.2, 9);
      ctx.fillStyle = profile.jerseyPrimary;
      ctx.fillRect(lx - 4.6, -15, 9.2, 2.5);
      ctx.strokeRect(lx - 4.6, -15, 9.2, 9);

      // Sleek aero cycling shoe with BOA dial
      ctx.fillStyle = profile.shoeColor;
      ctx.beginPath();
      ctx.moveTo(lx - 5.5, -7);
      ctx.lineTo(lx + 5.5, -7);
      ctx.lineTo(lx + s * 9.5, -1);
      ctx.quadraticCurveTo(lx + s * 10, 2, lx + s * 6, 2);
      ctx.lineTo(lx - s * 6.5, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // White BOA dial & cleat accent
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(lx + s * 1.5, -4, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pro Cycling Bib Shorts with leg grippers & cel-shaded highlight
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(-17, -45);
    ctx.lineTo(17, -45);
    ctx.lineTo(19 + stance * 0.4, -27);
    ctx.lineTo(4 + stance * 0.3, -27);
    ctx.lineTo(0, -35);
    ctx.lineTo(-4 - stance * 0.3, -27);
    ctx.lineTo(-19 - stance * 0.4, -27);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Colored bib leg gripper bands
    ctx.fillStyle = profile.jerseyPrimary;
    ctx.fillRect(-19 - stance * 0.4, -30.5, 15, 3.2);
    ctx.fillRect(4 + stance * 0.4, -30.5, 15, 3.2);

    // 2. Athletic V-Tapered Anime Cycling Jersey Torso (with breathing motion!)
    ctx.save();
    ctx.translate(0, breathY);

    const drawTorsoPath = () => {
      ctx.beginPath();
      ctx.moveTo(-22, -79); // left athletic shoulder
      ctx.quadraticCurveTo(0, -83, 22, -79); // collar / right shoulder
      ctx.lineTo(17, -44); // tapered right waist
      ctx.quadraticCurveTo(0, -41, -17, -44); // hem
      ctx.closePath();
    };

    ctx.fillStyle = profile.jerseyPrimary;
    drawTorsoPath();
    ctx.fill();

    // Clipped pro team jersey graphics + cel-shaded anime torso lighting
    ctx.save();
    drawTorsoPath();
    ctx.clip();

    if (profile.jerseyPattern === 'chevron') {
      ctx.fillStyle = profile.jerseySecondary;
      ctx.beginPath();
      ctx.moveTo(-24, -66);
      ctx.lineTo(0, -52);
      ctx.lineTo(24, -66);
      ctx.lineTo(24, -56);
      ctx.lineTo(0, -42);
      ctx.lineTo(-24, -56);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffd426';
      ctx.fillRect(-24, -73, 48, 3.8);
    } else if (profile.jerseyPattern === 'lightning') {
      ctx.fillStyle = profile.jerseySecondary;
      ctx.beginPath();
      ctx.moveTo(-24, -62);
      ctx.lineTo(5, -70);
      ctx.lineTo(-2, -57);
      ctx.lineTo(24, -62);
      ctx.lineTo(24, -50);
      ctx.lineTo(-24, -50);
      ctx.closePath();
      ctx.fill();
    } else if (profile.jerseyPattern === 'flames') {
      ctx.fillStyle = '#ffd426';
      ctx.beginPath();
      ctx.moveTo(-23, -42);
      ctx.lineTo(-15, -60);
      ctx.lineTo(-6, -49);
      ctx.lineTo(0, -66);
      ctx.lineTo(7, -49);
      ctx.lineTo(16, -61);
      ctx.lineTo(23, -42);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = profile.jerseySecondary;
      ctx.fillRect(-24, -82, 48, 11);
    } else if (profile.jerseyPattern === 'polkadot') {
      ctx.fillStyle = profile.jerseySecondary;
      const dots = [
        [-12, -70], [0, -72], [12, -70],
        [-8, -58], [8, -58], [-12, -48], [0, -48], [12, -48],
      ];
      for (const [dx, dy] of dots) {
        ctx.beginPath();
        ctx.arc(dx, dy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (profile.jerseyPattern === 'bands') {
      const bandColors = ['#0284c7', '#ef4444', '#0f172a', '#ffd426', '#22c55e'];
      for (let b = 0; b < bandColors.length; b++) {
        ctx.fillStyle = bandColors[b];
        ctx.fillRect(-24, -66 + b * 3.1, 48, 3.1);
      }
    } else {
      ctx.fillStyle = profile.jerseySecondary;
      ctx.fillRect(-24, -66, 48, 8);
      ctx.fillStyle = '#ffd426';
      ctx.fillRect(-24, -58, 48, 3.5);
    }

    // Cel-shaded anime shadow along right torso & bright rim highlight on left
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.beginPath();
    ctx.moveTo(8, -82);
    ctx.lineTo(24, -82);
    ctx.lineTo(20, -41);
    ctx.lineTo(6, -41);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.moveTo(-22, -80);
    ctx.lineTo(-10, -80);
    ctx.lineTo(-12, -44);
    ctx.lineTo(-19, -44);
    ctx.closePath();
    ctx.fill();

    // Full front jersey zipper + collar seam
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -80);
    ctx.lineTo(0, -43);
    ctx.stroke();
    ctx.restore();

    // Crisp anime ink outline on torso + stand-up cycling collar
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    drawTorsoPath();
    ctx.stroke();

    // Neck & cycling collar
    ctx.fillStyle = profile.skinColor;
    ctx.fillRect(-5.5, -88, 11, 10);
    ctx.strokeRect(-5.5, -88, 11, 10);
    ctx.fillStyle = profile.jerseySecondary;
    ctx.beginPath();
    ctx.roundRect(-8.5, -82, 17, 5, 2.5);
    ctx.fill();
    ctx.stroke();

    // 3. Medal draped around neck for 2nd (Silver) & 3rd (Bronze)
    if (entry.rank === 2 || entry.rank === 3) {
      this.drawNeckMedal(ctx, 0, -76, entry.rank === 2 ? 'silver' : 'bronze', t);
    }

    // 4. Articulated Japanese Cycling Anime Arms & Celebratory Props per Rank!
    if (entry.rank === 1) {
      this.drawChampionArms(ctx, profile, t);
    } else if (entry.rank === 2) {
      this.drawSecondPlaceClappingArms(ctx, profile, t);
    } else {
      this.drawThirdPlaceWavingArms(ctx, profile, t);
    }

    // 5. Expressive Cel-Shaded Anime Head + Sculpted Hair, Visor/Eyes & Aero Helmet!
    const headTilt =
      entry.rank === 1
        ? Math.sin(t * 3.8) * 0.055
        : entry.rank === 2
          ? 0.05 + Math.sin(t * 5.8) * 0.04
          : -0.04 + Math.sin(t * 4.2) * 0.06;
    ctx.save();
    ctx.translate(0, -104);
    ctx.rotate(headTilt);
    this.drawExpressiveHead(ctx, 0, 0, profile, entry.rank, t);
    if (entry.rank === 1) {
      this.drawCrown(ctx, 0, -30, t);
    }
    ctx.restore();

    ctx.restore(); // end breathing translate
    ctx.restore(); // end character transform
  }

  private drawChampionArms(ctx: CanvasRenderingContext2D, profile: RiderVisualProfile, t: number): void {
    const liftPump = Math.sin(t * 6.4) * 0.16;
    const shake = Math.sin(t * 16) * 0.06 * (0.35 + this.celebrationBoost);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';

    // Left Arm: Articulated upper arm + forearm lifting the gleaming Golden Trophy high!
    ctx.save();
    ctx.translate(-20, -73);
    ctx.rotate(-0.78 + liftPump);
    // Jersey sleeve (upper arm)
    ctx.fillStyle = profile.jerseyPrimary;
    ctx.beginPath();
    ctx.roundRect(-5.8, -22, 11.6, 23, 5);
    ctx.fill();
    ctx.stroke();
    // Articulated elbow -> athletic tanned forearm
    ctx.translate(0, -20);
    ctx.rotate(0.32 - liftPump * 0.5);
    ctx.fillStyle = profile.skinColor;
    ctx.beginPath();
    ctx.roundRect(-4.6, -19, 9.2, 20, 4.5);
    ctx.fill();
    ctx.stroke();
    // Pro fingerless cycling glove gripping trophy
    ctx.fillStyle = profile.jerseySecondary;
    ctx.beginPath();
    ctx.roundRect(-5.8, -25, 11.6, 9, 4);
    ctx.fill();
    ctx.stroke();

    this.drawTrophy(ctx, 0, -43, t);
    ctx.restore();

    // Right Arm: Articulated arm aiming the Champagne Bottle skyward with recoil & foam stream!
    ctx.save();
    ctx.translate(20, -73);
    const recoilRot = -this.bottleRecoil * 0.32;
    ctx.rotate(0.68 - liftPump * 0.8 + recoilRot + shake);
    // Jersey sleeve
    ctx.fillStyle = profile.jerseyPrimary;
    ctx.beginPath();
    ctx.roundRect(-5.8, -22, 11.6, 23, 5);
    ctx.fill();
    ctx.stroke();
    // Forearm
    ctx.translate(0, -20);
    ctx.rotate(-0.22 + recoilRot * 0.4);
    ctx.fillStyle = profile.skinColor;
    ctx.beginPath();
    ctx.roundRect(-4.6, -19, 9.2, 20, 4.5);
    ctx.fill();
    ctx.stroke();
    // Glove gripping bottle
    ctx.fillStyle = profile.jerseySecondary;
    ctx.beginPath();
    ctx.roundRect(-5.8, -25, 11.6, 9, 4);
    ctx.fill();
    ctx.stroke();

    this.drawChampagneBottle(ctx, 1, -42, t);
    ctx.restore();
  }

  private drawSecondPlaceClappingArms(ctx: CanvasRenderingContext2D, profile: RiderVisualProfile, t: number): void {
    // Rhythmic anime cheering/clapping motion in front of chest!
    const clap = Math.sin(t * 11.5);
    const clapClose = (clap + 1) * 0.5;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;

    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 19, -72);
      ctx.rotate(side * (0.98 - clapClose * 0.46));
      // Sleeve
      ctx.fillStyle = profile.jerseyPrimary;
      ctx.beginPath();
      ctx.roundRect(-5.2, -18, 10.4, 20, 5);
      ctx.fill();
      ctx.stroke();
      // Forearm bent inward to clap
      ctx.translate(0, -16);
      ctx.rotate(-side * (0.45 + clapClose * 0.45));
      ctx.fillStyle = profile.skinColor;
      ctx.beginPath();
      ctx.roundRect(-4.2, -15, 8.4, 16, 4);
      ctx.fill();
      ctx.stroke();
      // Cycling glove hand
      ctx.fillStyle = profile.jerseySecondary;
      ctx.beginPath();
      ctx.arc(0, -17, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Crisp manga clap-spark lines when hands meet!
    if (clapClose > 0.82) {
      ctx.strokeStyle = '#ffd426';
      ctx.lineWidth = 2.4;
      for (const a of [-2.5, -1.9, -1.25, -0.65]) {
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 8, -72 + Math.sin(a) * 8);
        ctx.lineTo(Math.cos(a) * 18, -72 + Math.sin(a) * 18);
        ctx.stroke();
      }
    }
  }

  private drawThirdPlaceWavingArms(ctx: CanvasRenderingContext2D, profile: RiderVisualProfile, t: number): void {
    const waveRot = Math.sin(t * 8.2) * 0.32;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;

    // Left Arm: Confident athletic hand-on-hip pose
    ctx.save();
    ctx.translate(-19, -71);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-18, 11, -3, 25);
    ctx.lineWidth = 10.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#0f172a';
    ctx.stroke();
    ctx.lineWidth = 6.2;
    ctx.strokeStyle = profile.jerseyPrimary;
    ctx.stroke();
    ctx.restore();

    // Right Arm: Articulated energetic fist-pump / crowd wave!
    ctx.save();
    ctx.translate(19, -73);
    ctx.rotate(0.58 + waveRot * 0.65);
    ctx.fillStyle = profile.jerseyPrimary;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-5.2, -20, 10.4, 21, 5);
    ctx.fill();
    ctx.stroke();
    // Forearm waving energetically
    ctx.translate(0, -18);
    ctx.rotate(waveRot * 0.8);
    ctx.fillStyle = profile.skinColor;
    ctx.beginPath();
    ctx.roundRect(-4.2, -18, 8.4, 19, 4);
    ctx.fill();
    ctx.stroke();
    // Cycling glove flashing V-sign!
    ctx.fillStyle = profile.jerseySecondary;
    ctx.beginPath();
    ctx.arc(0, -20, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // V-sign fingers
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, -23);
    ctx.lineTo(-5.5, -31);
    ctx.moveTo(2, -23);
    ctx.lineTo(5.5, -31);
    ctx.stroke();
    ctx.strokeStyle = profile.skinColor;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-2, -23);
    ctx.lineTo(-5.5, -31);
    ctx.moveTo(2, -23);
    ctx.lineTo(5.5, -31);
    ctx.stroke();
    ctx.restore();
  }

  private drawNeckMedal(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    tier: 'silver' | 'bronze',
    t: number,
  ): void {
    const swing = Math.sin(t * 5.2) * 0.08;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(swing);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;

    // V-shaped ribbon draped around neck
    ctx.fillStyle = tier === 'silver' ? '#2563eb' : '#ef4444';
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(-4, -2);
    ctx.lineTo(0, 14);
    ctx.lineTo(4, -2);
    ctx.lineTo(10, -2);
    ctx.lineTo(3, 18);
    ctx.lineTo(-3, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glossy Medal Disc
    const grad = ctx.createLinearGradient(-9, 12, 9, 28);
    if (tier === 'silver') {
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, '#cbd5e1');
      grad.addColorStop(1, '#64748b');
    } else {
      grad.addColorStop(0, '#fed7aa');
      grad.addColorStop(0.5, '#f97316');
      grad.addColorStop(1, '#9a3412');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 21, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 10px "ArcadeDisplay", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tier === 'silver' ? '2' : '3', 0, 21.5);

    const glint = 0.55 + Math.sin(t * 7 + (tier === 'silver' ? 0 : 2)) * 0.45;
    this.drawFourPointStar(ctx, 7, 15, 5 * glint, '#ffffff');
    ctx.restore();
  }

  private drawExpressiveHead(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    profile: RiderVisualProfile,
    rank: 1 | 2 | 3,
    t: number,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    const hairFlutter = Math.sin(t * 7.5 + rank) * 2.4;

    // Back hair for ponytail (Lin) & twin-tails (Su) fluttering dynamically!
    ctx.fillStyle = profile.hairColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    if (profile.hairStyle === 'ponytail') {
      ctx.beginPath();
      ctx.moveTo(14, -10);
      ctx.quadraticCurveTo(32 + hairFlutter, -8, 28 + hairFlutter * 1.4, 15);
      ctx.quadraticCurveTo(20, 8, 14, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (profile.hairStyle === 'twintails') {
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * 16, -6);
        ctx.quadraticCurveTo(s * (30 + hairFlutter * 0.6), 2, s * (24 + hairFlutter), 20);
        ctx.quadraticCurveTo(s * 16, 12, s * 14, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Ears
    ctx.fillStyle = profile.skinColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(-18, 2, 3.8, 5.2, -0.15, 0, Math.PI * 2);
    ctx.ellipse(18, 2, 3.8, 5.2, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sculpted Japanese Anime Face Contour (tapered athletic jawline + chin!)
    ctx.fillStyle = profile.skinColor;
    ctx.beginPath();
    ctx.moveTo(-18, -6);
    ctx.quadraticCurveTo(-18.5, 9, -10, 16.5);
    ctx.quadraticCurveTo(0, 21.5, 10, 16.5);
    ctx.quadraticCurveTo(18.5, 9, 18, -6);
    ctx.arc(0, -6, 18, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cel-shaded anime shadow under hair & warm blush cheeks
    ctx.fillStyle = 'rgba(244, 114, 182, 0.28)';
    ctx.beginPath();
    ctx.ellipse(-10.5, 7.5, 4.2, 2.2, 0, 0, Math.PI * 2);
    ctx.ellipse(10.5, 7.5, 4.2, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle nose highlight
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.lineTo(1.5, 5.5);
    ctx.stroke();

    // Signature stubble for Zhan (詹先生)
    if (profile.stubble) {
      ctx.fillStyle = 'rgba(30, 27, 24, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 9, 12, Math.PI * 0.18, Math.PI * 0.82);
      ctx.fill();
    }

    // Dynamic Anime Hair Bangs & Sideburns peeking beneath helmet
    ctx.fillStyle = profile.hairColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    if (profile.hairStyle === 'wild') {
      ctx.moveTo(-20, -6);
      ctx.lineTo(-26, -11);
      ctx.lineTo(-16, -12);
      ctx.lineTo(-10, -1);
      ctx.lineTo(-3, -9);
      ctx.lineTo(2, 1);
      ctx.lineTo(8, -9);
      ctx.lineTo(16, -12);
      ctx.lineTo(26, -11);
      ctx.lineTo(20, -6);
    } else if (profile.hairStyle === 'swept' || profile.hairStyle === 'ponytail') {
      ctx.moveTo(-19, -7);
      ctx.lineTo(-21, 2);
      ctx.lineTo(-12, -5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(9, -6);
      ctx.lineTo(19, 1);
      ctx.lineTo(19, -8);
    } else {
      ctx.moveTo(-19, -7);
      ctx.lineTo(-14, 1);
      ctx.lineTo(-8, -5);
      ctx.lineTo(-1, 1);
      ctx.lineTo(6, -6);
      ctx.lineTo(14, 1);
      ctx.lineTo(19, -7);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Expressive Japanese Cycling Anime Eyes / Wrap-Around Racing Visor!
    if (profile.shadesStyle === 'cyan_visor' || profile.shadesStyle === 'dark_sport' || profile.shadesStyle === 'gold_visor') {
      const visorGrad = ctx.createLinearGradient(-16, -4, 16, 6);
      if (profile.shadesStyle === 'cyan_visor') {
        visorGrad.addColorStop(0, '#67e8f9');
        visorGrad.addColorStop(0.5, '#0284c7');
        visorGrad.addColorStop(1, '#0c4a6e');
      } else if (profile.shadesStyle === 'gold_visor') {
        visorGrad.addColorStop(0, '#fef08a');
        visorGrad.addColorStop(0.5, '#f59e0b');
        visorGrad.addColorStop(1, '#78350f');
      } else {
        visorGrad.addColorStop(0, '#475569');
        visorGrad.addColorStop(1, '#0f172a');
      }
      ctx.fillStyle = visorGrad;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      // Sleek wrap-around sport visor silhouette
      ctx.beginPath();
      ctx.moveTo(-17, -4);
      ctx.lineTo(17, -4);
      ctx.lineTo(15, 4.5);
      ctx.quadraticCurveTo(6, 7.5, 0, 3.5);
      ctx.quadraticCurveTo(-6, 7.5, -15, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Animated anime specular sweep across visor
      const sweep = ((t * 28) % 34) - 17;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(Math.max(-13, sweep - 4), 4);
      ctx.lineTo(Math.min(13, sweep + 2), -3);
      ctx.stroke();
    } else {
      // Expressive anime eyes with upper lash, iris highlight & dynamic eyebrows!
      ctx.strokeStyle = '#0f172a';
      ctx.lineCap = 'round';
      // Eyebrows
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-12, -3.5);
      ctx.quadraticCurveTo(-7.5, -6, -3.5, -3.8);
      ctx.moveTo(3.5, -3.8);
      ctx.quadraticCurveTo(7.5, -6, 12, -3.5);
      ctx.stroke();

      if (rank === 1) {
        // Passionate triumphant ^ ^ anime smile eyes!
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(-7.5, 2.8, 4.2, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(7.5, 2.8, 4.2, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      } else if (rank === 2) {
        // Left bright sparkling anime eye + right cheerful wink!
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(-7.5, 1.5, 4.2, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-7.3, 1.6, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-8.4, 0.4, 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(7.5, 2.6, 4.0, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      } else {
        // Bright open anime eyes with dual catchlights
        for (const ex of [-7.5, 7.5]) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(ex, 1.5, 4.1, 3.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(ex, 1.6, 2.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex - 1, 0.4, 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Expressive Passionate Anime Mouth (reacts to champagne pop!)
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    const shoutBoost = this.celebrationBoost > 0.25 ? 1.5 : 0;
    if (rank === 1) {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(0, 8.5, 6.8 + shoutBoost, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-5.2, 8.6, 10.4, 2.5);
    } else {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 9.2, 5.2 + shoutBoost * 0.7, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-3.8, 9.3, 7.6, 1.9);
    }

    // Sleek Multi-Faceted Pro Aero Cycling Helmet
    const helmetGrad = ctx.createLinearGradient(0, -28, 0, -5);
    helmetGrad.addColorStop(0, profile.helmetSecondary);
    helmetGrad.addColorStop(0.35, profile.helmetPrimary);
    helmetGrad.addColorStop(1, profile.helmetPrimary);
    ctx.fillStyle = helmetGrad;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-21, -7);
    ctx.quadraticCurveTo(-22, -26, 0, -27.5);
    ctx.quadraticCurveTo(22, -26, 21, -7);
    ctx.quadraticCurveTo(0, -12, -21, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sculpted aero vents + center racing crest + glossy highlight
    ctx.fillStyle = profile.helmetSecondary;
    ctx.fillRect(-3.5, -26.5, 7, 15.5);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-14.5, -20.5, 6, 7.5, 2.5);
    ctx.roundRect(8.5, -20.5, 6, 7.5, 2.5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.beginPath();
    ctx.ellipse(-7, -23, 6, 2.2, -0.35, 0, Math.PI * 2);
    ctx.fill();

    // Sport sunglasses perched on helmet (Zhan's signature!)
    if (profile.shadesStyle === 'on_helmet') {
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-13.5, -17.5, 11.5, 5.5, 2.5);
      ctx.roundRect(2, -17.5, 11.5, 5.5, 2.5);
      ctx.fill();
      ctx.stroke();
    }

    // Y-shaped aero helmet chin strap
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-16.5, -4);
    ctx.lineTo(-9, 15);
    ctx.moveTo(16.5, -4);
    ctx.lineTo(9, 15);
    ctx.stroke();

    // Twinkling anime star near champion's face
    if (rank === 1 && Math.sin(t * 7.5) > 0.25) {
      this.drawFourPointStar(ctx, 22, -14, 5.2, '#fffbeb');
    }

    ctx.restore();
  }

  private drawCrown(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    ctx.save();
    ctx.translate(x, y);
    const tilt = Math.sin(t * 4.5) * 0.06;
    ctx.rotate(tilt);

    const grad = ctx.createLinearGradient(0, -14, 0, 7);
    grad.addColorStop(0, '#fffbeb');
    grad.addColorStop(0.45, '#ffd426');
    grad.addColorStop(1, '#d97706');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-14, 6);
    ctx.lineTo(-18, -10);
    ctx.lineTo(-6.5, -2);
    ctx.lineTo(0, -15);
    ctx.lineTo(6.5, -2);
    ctx.lineTo(18, -10);
    ctx.lineTo(14, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, 1, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-8.5, 2, 2.2, 0, Math.PI * 2);
    ctx.arc(8.5, 2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawTrophy(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;

    ctx.beginPath();
    ctx.arc(-15, -5, 8, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(15, -5, 8, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();

    const grad = ctx.createLinearGradient(-15, -18, 15, 10);
    grad.addColorStop(0, '#fffbeb');
    grad.addColorStop(0.45, '#ffd426');
    grad.addColorStop(1, '#b45309');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-16, -18);
    ctx.lineTo(16, -18);
    ctx.quadraticCurveTo(14, 5, 0, 8);
    ctx.quadraticCurveTo(-14, 5, -16, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    this.drawFourPointStar(ctx, 0, -7, 6.5, '#fffbeb');

    ctx.fillStyle = '#ffd426';
    ctx.fillRect(-3.5, 8, 7, 8);
    ctx.strokeRect(-3.5, 8, 7, 8);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-12, 15, 24, 7);
    ctx.strokeRect(-12, 15, 24, 7);

    const glint = 0.6 + Math.sin(t * 9.5) * 0.4;
    this.drawFourPointStar(ctx, 13, -17, 9.5 * glint, '#ffffff');
    ctx.restore();
  }

  private drawChampagneBottle(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.24);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;

    // Dynamic pressurized foam jet shooting out of nozzle during celebration boost!
    if (this.celebrationBoost > 0.08) {
      const jetLen = 28 + this.celebrationBoost * 46 + Math.sin(t * 42) * 6;
      const jetGrad = ctx.createLinearGradient(0, -19, 0, -19 - jetLen);
      jetGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      jetGrad.addColorStop(0.5, 'rgba(254, 240, 138, 0.8)');
      jetGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = jetGrad;
      ctx.beginPath();
      ctx.moveTo(-2.5, -19);
      ctx.lineTo(2.5, -19);
      ctx.lineTo(14 * this.celebrationBoost + 5, -19 - jetLen);
      ctx.lineTo(-14 * this.celebrationBoost - 5, -19 - jetLen);
      ctx.closePath();
      ctx.fill();
    }

    // Green bottle body
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.roundRect(-7.5, -4, 15, 23, 4.5);
    ctx.fill();
    ctx.stroke();

    // Bottle neck + gold foil
    ctx.fillStyle = '#ffd426';
    ctx.beginPath();
    ctx.roundRect(-4.2, -19, 8.4, 16, 2.5);
    ctx.fill();
    ctx.stroke();

    // Label
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(-5.5, 3, 11, 8.5);
    ctx.restore();
  }

  private drawCheeringCrowd(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    groundY: number,
    unit: number,
    t: number,
    layer: 'back' | 'front',
  ): void {
    const shirtColors = ['#ef4444', '#3b82f6', '#22c55e', '#f97316', '#ec4899', '#a855f7', '#eab308'];
    const capColors = ['#ffffff', '#ffd426', '#ef4444', '#0ea5e9', '#1e293b'];
    const count = layer === 'back' ? 16 : 10;
    const rowY = layer === 'back' ? groundY - 4 : Math.min(height - 34, groundY + unit * 0.25);
    const scale = layer === 'back' ? 0.74 : 1.04;

    for (let i = 0; i < count; i++) {
      const frac = (i + 0.5) / count;
      // Leave center clear for the 3-person podium!
      if (layer === 'front' && frac > 0.23 && frac < 0.77) continue;
      if (layer === 'back' && frac > 0.21 && frac < 0.79) continue;

      const x = frac * width;
      const bounce =
        Math.abs(Math.sin(t * 6.4 + i * 1.37)) * (layer === 'front' ? 11 : 6.5) +
        Math.sin(this.celebrationBoost * Math.PI) * 7;
      const y = rowY - bounce;

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;

      // Body
      ctx.fillStyle = shirtColors[(i + (layer === 'front' ? 2 : 0)) % shirtColors.length];
      ctx.beginPath();
      ctx.roundRect(-12, -26, 24, 26, 8);
      ctx.fill();
      ctx.stroke();

      // Cheering waving arms
      const armWave = Math.sin(t * 9.5 + i * 2.1) * 6;
      ctx.beginPath();
      ctx.moveTo(-10, -20);
      ctx.lineTo(-19, -36 + armWave);
      ctx.moveTo(10, -20);
      ctx.lineTo(19, -36 - armWave);
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      // Waving pennant flags or camera props on alternating fans
      if (i % 2 === 0) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(19, -36 - armWave);
        ctx.lineTo(22, -55 - armWave);
        ctx.stroke();
        ctx.fillStyle = i % 4 === 0 ? '#ffd426' : '#ef4444';
        ctx.beginPath();
        ctx.moveTo(22, -55 - armWave);
        ctx.lineTo(37, -50 - armWave);
        ctx.lineTo(22, -45 - armWave);
        ctx.closePath();
        ctx.fill();
      } else if (layer === 'front') {
        // Fan holding up a little camera
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-25, -42 + armWave, 11, 8);
        ctx.strokeRect(-25, -42 + armWave, 11, 8);
      }

      // Head + baseball cap
      ctx.fillStyle = '#fde68a';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -35, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (i % 3 !== 0) {
        ctx.fillStyle = capColors[i % capColors.length];
        ctx.beginPath();
        ctx.arc(0, -37, 11, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawCameraFlashes(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.save();
    for (const f of this.flashes) {
      const tNorm = Math.max(0, Math.min(1, f.life / f.maxLife));
      const px = f.x * width;
      const py = f.y * height;
      const radius = f.r * (0.6 + (1 - tNorm) * 0.9);

      const grad = ctx.createRadialGradient(px, py, 1, px, py, radius);
      grad.addColorStop(0, `rgba(255, 255, 255, ${0.95 * tNorm})`);
      grad.addColorStop(0.35, `rgba(255, 251, 210, ${0.55 * tNorm})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = tNorm;
      this.drawFourPointStar(ctx, px, py, radius * 0.85, '#ffffff');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  private drawConfetti(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.save();
    for (const c of this.confetti) {
      ctx.save();
      ctx.translate(c.x * width, c.y * height);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawFizzParticles(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.save();
    for (const p of this.fizz) {
      const px = p.x * width;
      const py = p.y * height;
      ctx.globalAlpha = p.alpha;
      if (p.kind === 'sparkle') {
        this.drawFourPointStar(ctx, px, py, p.r, '#fffbeb');
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.r, 0, Math.PI * 2);
        ctx.fill();
        if (p.kind === 'foam') {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  private drawFlyingCorks(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.save();
    for (const c of this.corks) {
      ctx.save();
      ctx.translate(c.x * width, c.y * height);
      ctx.rotate(c.rot);
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-5, -8, 10, 16, 3);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawPopCallouts(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const b of this.callouts) {
      const progress = 1 - b.life / b.maxLife;
      const scale = progress < 0.14 ? 0.4 + (progress / 0.14) * 0.78 : Math.max(0.92, 1.18 - progress * 0.25);
      const alpha = b.life < 0.35 ? b.life / 0.35 : 1;
      ctx.save();
      ctx.translate(b.x * width, b.y * height);
      ctx.scale(scale, scale);
      ctx.rotate(-0.07);
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.font = 'italic 900 28px "Noto Sans TC", sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#0f172a';
      ctx.strokeText(b.text, 0, 0);
      ctx.fillStyle = b.color;
      ctx.fillText(b.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawFourPointStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.32;
      const a = (i * Math.PI) / 4;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
