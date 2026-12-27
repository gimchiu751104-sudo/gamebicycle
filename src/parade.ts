import type { RaceResult } from './types';

interface ParadePoint {
  screenX: number;
  screenY: number;
  screenW: number;
  scale: number;
}

interface ParadeSegment {
  index: number;
  z1: number;
  z2: number;
  curve: number;
}

interface PetalParticle {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  tilt: number;
  vtilt: number;
  swayPhase: number;
  color: string;
  highlight: string;
  kind: 'petal' | 'confetti' | 'sparkle';
  layer: 'back' | 'front';
}

interface CheerSpark {
  x: number;
  y: number;
  vy: number;
  symbol: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface ParadeRenderState {
  paradeTime: number;
  paradeZ: number;
  playerX: number;
  cameraX: number;
  waveTimer: number;
  routeName: string;
  rank: number;
  raceResult: RaceResult | null;
}

const PARADE_SEG_LEN = 200;
const PARADE_ROAD_WIDTH = 2050;
const PARADE_SEG_COUNT = 240;
const PARADE_DRAW_DIST = 110;
const PARADE_CAM_HEIGHT = 1040;
const PARADE_CAM_DEPTH = 1 / Math.tan(((96 / 2) * Math.PI) / 180);

const SHOP_SIGNS_LEFT = [
  '古早茶行',
  '老街冰果',
  '單車工坊',
  '懷舊餅舖',
  '奉茶小舖',
  '阿嬤雜貨',
];

const SHOP_SIGNS_RIGHT = [
  '山城咖啡',
  '傳統豆花',
  '冠軍茶屋',
  '在地鮮果',
  '鐵馬驛站',
  '百年粿店',
];

const ARCH_TITLES = [
  '慶祝凱旋廣場',
  '台灣單車英雄',
  '古鎮榮耀老街',
];

const FAN_SIGN_TEXTS = ['冠軍!', '第一名', '超帥!', '台灣魂', '加油!', '太神啦'];

const PETAL_PALETTE: Array<{ c: string; hi: string }> = [
  { c: '#fda4af', hi: '#ffe4e6' }, // sakura pink
  { c: '#fb7185', hi: '#fecdd3' }, // bougainvillea rose
  { c: '#fde047', hi: '#fef9c3' }, // golden shower blossom
  { c: '#fdba74', hi: '#ffedd5' }, // warm marigold
  { c: '#fffbeb', hi: '#ffffff' }, // tung blossom white
];

const CONFETTI_COLORS = [
  '#f6c945',
  '#e05347',
  '#5bb9e8',
  '#4db876',
  '#f07ea8',
  '#f2934b',
  '#a97be0',
  '#fff8e7',
];

const WARM_INK = 'rgba(74, 42, 24, 0.72)';

function isImgReady(img: HTMLImageElement | undefined): img is HTMLImageElement {
  return Boolean(img && img.complete && img.naturalWidth > 0);
}

export class ParadeRenderer {
  private segments: ParadeSegment[] = [];
  private particles: PetalParticle[] = [];
  private cheerSparks: CheerSpark[] = [];
  private lastArchBurstIndex = -1;

  constructor() {
    this.buildParadeBoulevard();
    this.seedParticles();
  }

  public getTrackLength(): number {
    return PARADE_SEG_COUNT * PARADE_SEG_LEN;
  }

  private buildParadeBoulevard(): void {
    this.segments = [];
    for (let i = 0; i < PARADE_SEG_COUNT; i++) {
      // Gentle ceremonial S-curve through the old town square
      const angle = (i / PARADE_SEG_COUNT) * Math.PI * 2;
      const curve = Math.sin(angle * 2) * 0.55;
      this.segments.push({
        index: i,
        z1: i * PARADE_SEG_LEN,
        z2: (i + 1) * PARADE_SEG_LEN,
        curve,
      });
    }
  }

  private seedParticles(): void {
    this.particles = [];
    for (let i = 0; i < 120; i++) {
      const layer: 'back' | 'front' = i < 42 ? 'back' : 'front';
      this.particles.push(this.createParticle(layer, Math.random()));
    }
  }

  private createParticle(layer: 'back' | 'front', yStart: number, burstX?: number, burstY?: number): PetalParticle {
    const roll = Math.random();
    const kind: 'petal' | 'confetti' | 'sparkle' = roll < 0.58 ? 'petal' : roll < 0.88 ? 'confetti' : 'sparkle';
    const pal = PETAL_PALETTE[Math.floor(Math.random() * PETAL_PALETTE.length)];
    const confCol = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
    const isBurst = typeof burstX === 'number' && typeof burstY === 'number';
    const scaleBias = layer === 'front' ? 1.15 : 0.72;
    return {
      x: isBurst ? burstX! + (Math.random() - 0.5) * 0.16 : Math.random(),
      y: isBurst ? burstY! + (Math.random() - 0.5) * 0.08 : yStart,
      vx: isBurst ? (Math.random() - 0.5) * 0.42 : (Math.random() - 0.42) * 0.08,
      vy: isBurst ? -0.22 - Math.random() * 0.3 : (0.09 + Math.random() * 0.14) * scaleBias,
      size: (kind === 'petal' ? 7 + Math.random() * 6 : kind === 'confetti' ? 6 + Math.random() * 5 : 5 + Math.random() * 4) * scaleBias,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 6.5,
      tilt: Math.random() * Math.PI * 2,
      vtilt: 3.5 + Math.random() * 4.5,
      swayPhase: Math.random() * Math.PI * 2,
      color: kind === 'petal' ? pal.c : kind === 'confetti' ? confCol : '#fef08a',
      highlight: kind === 'petal' ? pal.hi : '#ffffff',
      kind,
      layer,
    };
  }

  public reset(): void {
    this.cheerSparks = [];
    this.lastArchBurstIndex = -1;
    this.seedParticles();
  }

  public triggerPetalBurst(count = 36, centerX = 0.5, centerY = 0.42): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 210) {
        this.particles.shift();
      }
      this.particles.push(this.createParticle('front', centerY, centerX, centerY));
    }
    const symbols = ['★', '♥', '♪', '✨'];
    const colors = ['#facc15', '#fb7185', '#38bdf8', '#fde047'];
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.cheerSparks.push({
        x: 0.5 + side * (0.22 + Math.random() * 0.22),
        y: 0.54 + Math.random() * 0.2,
        vy: -0.14 - Math.random() * 0.1,
        symbol: symbols[i % symbols.length],
        color: colors[i % colors.length],
        life: 0.9 + Math.random() * 0.5,
        maxLife: 1.4,
      });
    }
  }

  public step(dt: number, paradeZ: number): void {
    const segIdx = Math.floor(paradeZ / PARADE_SEG_LEN) % PARADE_SEG_COUNT;
    const archGroup = Math.floor(segIdx / 40);
    if (segIdx % 40 === 3 && archGroup !== this.lastArchBurstIndex) {
      this.lastArchBurstIndex = archGroup;
      this.triggerPetalBurst(28, 0.5, 0.24);
    }

    for (const p of this.particles) {
      p.swayPhase += dt * (p.kind === 'petal' ? 3.2 : 4.4);
      p.vy = Math.min(0.24, p.vy + 0.42 * dt);
      p.vx *= 1 - dt * 1.3;
      const sway = Math.sin(p.swayPhase) * (p.kind === 'petal' ? 0.065 : 0.038);
      p.x += (p.vx + sway) * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      p.tilt += p.vtilt * dt;

      if (p.y > 1.08) {
        p.y = -0.06;
        p.x = Math.random();
        p.vy = (0.09 + Math.random() * 0.13) * (p.layer === 'front' ? 1.15 : 0.72);
        p.vx = (Math.random() - 0.42) * 0.06;
      }
      if (p.x < -0.06) p.x = 1.06;
      if (p.x > 1.06) p.x = -0.06;
    }

    for (let i = this.cheerSparks.length - 1; i >= 0; i--) {
      const s = this.cheerSparks[i];
      s.life -= dt;
      s.y += s.vy * dt;
      if (s.life <= 0) this.cheerSparks.splice(i, 1);
    }
  }

  private project(
    worldX: number,
    worldY: number,
    worldZ: number,
    camX: number,
    camY: number,
    camZ: number,
    width: number,
    height: number,
  ): ParadePoint {
    const dz = Math.max(1, worldZ - camZ);
    const scale = PARADE_CAM_DEPTH / dz;
    const screenX = width / 2 + scale * (worldX - camX) * (width / 2);
    const screenY = height * 0.47 - scale * (worldY - camY) * (height / 2);
    const screenW = scale * PARADE_ROAD_WIDTH * (width / 2);
    return { screenX, screenY, screenW, scale };
  }

  private fillPoly(
    ctx: CanvasRenderingContext2D,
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
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1 + 1);
    ctx.lineTo(x2, y2 + 1);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  public renderWorld(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: ParadeRenderState,
    images: Record<string, HTMLImageElement> = {},
  ): void {
    const t = state.paradeTime;
    const horizonY = Math.floor(height * 0.47);
    const trackLen = this.getTrackLength();
    const wrappedZ = ((state.paradeZ % trackLen) + trackLen) % trackLen;
    const baseIdx = Math.floor(wrappedZ / PARADE_SEG_LEN) % PARADE_SEG_COUNT;
    const basePct = (wrappedZ % PARADE_SEG_LEN) / PARADE_SEG_LEN;

    // 1. Painterly Anime Golden-Hour Taiwanese Sky, Sunlit Clouds & Distant Mountains
    this.drawGoldenTownSky(ctx, width, height, horizonY, t, state.cameraX, images);

    // 2. Pseudo-3D Weathered Sandstone & Old-Street Red-Brick Plaza Road
    const camWorldX = state.cameraX * PARADE_ROAD_WIDTH;
    let x = 0;
    let dx = -(this.segments[baseIdx].curve * basePct);

    const projected: Array<{
      segIndex: number;
      p1: ParadePoint;
      p2: ParadePoint;
      distIdx: number;
      haze: number;
    }> = [];

    for (let n = 0; n < PARADE_DRAW_DIST; n++) {
      const segIdx = (baseIdx + n) % PARADE_SEG_COUNT;
      const seg = this.segments[segIdx];
      const looped = baseIdx + n >= PARADE_SEG_COUNT;
      const z1 = seg.z1 + (looped ? trackLen : 0);
      const z2 = seg.z2 + (looped ? trackLen : 0);

      const p1 = this.project(x, 0, z1, camWorldX, PARADE_CAM_HEIGHT, wrappedZ, width, height);
      const p2 = this.project(x + dx, 0, z2, camWorldX, PARADE_CAM_HEIGHT, wrappedZ, width, height);

      x += dx;
      dx += seg.curve;

      if (p1.screenY <= p2.screenY || p2.screenY >= height) continue;

      const alt = Math.floor(segIdx / 2) % 2 === 0;
      const tileBand = segIdx % 4;
      const haze = Math.min(0.72, Math.pow(n / PARADE_DRAW_DIST, 1.75) * 0.78);
      const stripH = p1.screenY - p2.screenY + 1.5;

      // Warm painterly sandstone sidewalk & plaza expanse
      const plazaPalette = ['#e6cfa9', '#dcc299', '#e2c9a1', '#d8bd93'];
      ctx.fillStyle = plazaPalette[tileBand];
      ctx.fillRect(0, p2.screenY, width, stripH);

      // Soft warm dappled tree/eave shadow bands along outer sidewalks
      if (segIdx % 5 === 0 || segIdx % 5 === 1) {
        const dappleAlpha = segIdx % 5 === 0 ? 0.085 : 0.05;
        ctx.fillStyle = `rgba(74, 52, 34, ${dappleAlpha})`;
        ctx.fillRect(0, p2.screenY, Math.max(0, p1.screenX - p1.screenW * 1.04), stripH);
        const rightStart = Math.min(width, p1.screenX + p1.screenW * 1.04);
        ctx.fillRect(rightStart, p2.screenY, Math.max(0, width - rightStart), stripH);
      }

      // Warm weathered old-street terracotta brick plaza roadway
      const brickPalette = ['#c9825c', '#be7550', '#c47c56', '#b86f4b'];
      this.fillPoly(
        ctx,
        p1.screenX - p1.screenW,
        p1.screenY,
        p1.screenX + p1.screenW,
        p1.screenY,
        p2.screenX + p2.screenW,
        p2.screenY,
        p2.screenX - p2.screenW,
        p2.screenY,
        brickPalette[tileBand],
      );

      // Subtle warm sunlight sheen down the sunlit half of the brick road
      this.fillPoly(
        ctx,
        p1.screenX - p1.screenW * 0.65,
        p1.screenY,
        p1.screenX + p1.screenW * 0.85,
        p1.screenY,
        p2.screenX + p2.screenW * 0.85,
        p2.screenY,
        p2.screenX - p2.screenW * 0.65,
        p2.screenY,
        'rgba(255, 240, 200, 0.09)',
      );

      // Carved granite stone curb with warm sunlit top & subtle inner shadow
      const curb1 = p1.screenW * 0.09;
      const curb2 = p2.screenW * 0.09;
      const curbCol = alt ? '#ebd9bc' : '#d8c09c';
      for (const side of [-1, 1]) {
        const inner1 = p1.screenX + side * p1.screenW;
        const outer1 = p1.screenX + side * (p1.screenW + curb1);
        const inner2 = p2.screenX + side * p2.screenW;
        const outer2 = p2.screenX + side * (p2.screenW + curb2);
        this.fillPoly(
          ctx,
          Math.min(inner1, outer1),
          p1.screenY,
          Math.max(inner1, outer1),
          p1.screenY,
          Math.max(inner2, outer2),
          p2.screenY,
          Math.min(inner2, outer2),
          p2.screenY,
          curbCol,
        );
        // Thin soft curb shadow onto road edge
        const sh1 = p1.screenW * 0.028;
        const sh2 = p2.screenW * 0.028;
        const s1a = side < 0 ? inner1 : inner1 - sh1;
        const s1b = side < 0 ? inner1 + sh1 : inner1;
        const s2a = side < 0 ? inner2 : inner2 - sh2;
        const s2b = side < 0 ? inner2 + sh2 : inner2;
        this.fillPoly(ctx, s1a, p1.screenY, s1b, p1.screenY, s2b, p2.screenY, s2a, p2.screenY, 'rgba(72, 38, 18, 0.16)');
      }

      // Woven crimson & antique-gold ceremonial carpet runner down the center
      const carp1 = p1.screenW * 0.34;
      const carp2 = p2.screenW * 0.34;
      // Soft ground shadow flanking the carpet
      const csh1 = p1.screenW * 0.024;
      const csh2 = p2.screenW * 0.024;
      this.fillPoly(
        ctx,
        p1.screenX - carp1 - csh1,
        p1.screenY,
        p1.screenX + carp1 + csh1,
        p1.screenY,
        p2.screenX + carp2 + csh2,
        p2.screenY,
        p2.screenX - carp2 - csh2,
        p2.screenY,
        'rgba(68, 24, 14, 0.22)',
      );
      this.fillPoly(
        ctx,
        p1.screenX - carp1,
        p1.screenY,
        p1.screenX + carp1,
        p1.screenY,
        p2.screenX + carp2,
        p2.screenY,
        p2.screenX - carp2,
        p2.screenY,
        alt ? '#b82528' : '#a81f23',
      );
      // Warm velvet sheen along carpet center
      this.fillPoly(
        ctx,
        p1.screenX - carp1 * 0.52,
        p1.screenY,
        p1.screenX + carp1 * 0.52,
        p1.screenY,
        p2.screenX + carp2 * 0.52,
        p2.screenY,
        p2.screenX - carp2 * 0.52,
        p2.screenY,
        'rgba(255, 224, 180, 0.09)',
      );
      // Double antique-gold embroidered borders on the carpet
      const trim1 = p1.screenW * 0.03;
      const trim2 = p2.screenW * 0.03;
      for (const side of [-1, 1]) {
        const tx1 = p1.screenX + side * (carp1 - trim1 * 1.45);
        const tx2 = p2.screenX + side * (carp2 - trim2 * 1.45);
        this.fillPoly(
          ctx,
          tx1 - trim1 * 0.5,
          p1.screenY,
          tx1 + trim1 * 0.5,
          p1.screenY,
          tx2 + trim2 * 0.5,
          p2.screenY,
          tx2 - trim2 * 0.5,
          p2.screenY,
          alt ? '#f3c64f' : '#e2b23b',
        );
      }

      // Subtle weathered brick & stone mortar joints on near segments
      if (n < 46 && p1.screenY - p2.screenY > 1.4) {
        ctx.strokeStyle = 'rgba(104, 54, 28, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p1.screenX - p1.screenW, p1.screenY);
        ctx.lineTo(p1.screenX + p1.screenW, p1.screenY);
        ctx.stroke();

        // Scattered brick-tone variation pavers on near stone
        if (n < 28 && segIdx % 2 === 1) {
          const brickW = p1.screenW * 0.16;
          for (let b = 0; b < 3; b++) {
            const side = b % 2 === 0 ? -1 : 1;
            const frac = 0.48 + ((segIdx * 19 + b * 31) % 38) / 100;
            const bx = p1.screenX + side * p1.screenW * frac;
            ctx.fillStyle = b === 1 ? 'rgba(255, 232, 198, 0.12)' : 'rgba(110, 52, 24, 0.1)';
            ctx.fillRect(bx - brickW * 0.35, p2.screenY, brickW * 0.7, Math.max(1, p1.screenY - p2.screenY));
          }
        }

        // Scattered fallen flower petals resting naturally on the brick plaza
        if (segIdx % 2 === 0) {
          const petalW = Math.max(2, p1.screenW * 0.017);
          for (let k = 0; k < 4; k++) {
            const frac = ((segIdx * 37 + k * 53) % 100) / 100 - 0.5;
            const px = p1.screenX + frac * p1.screenW * 1.75;
            const py = (p1.screenY + p2.screenY) * 0.5;
            ctx.fillStyle = 'rgba(74, 34, 18, 0.18)';
            ctx.beginPath();
            ctx.ellipse(px + 1, py + 1, petalW, Math.max(1, petalW * 0.42), (segIdx + k) * 0.7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = PETAL_PALETTE[(segIdx + k) % PETAL_PALETTE.length].c;
            ctx.beginPath();
            ctx.ellipse(px, py, petalW, Math.max(1, petalW * 0.42), (segIdx + k) * 0.7, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Warm golden atmospheric distance glaze
      if (haze > 0.04) {
        ctx.fillStyle = `rgba(252, 234, 196, ${(haze * 0.56).toFixed(3)})`;
        ctx.fillRect(0, p2.screenY, width, p1.screenY - p2.screenY + 1);
      }

      projected.push({ segIndex: segIdx, p1, p2, distIdx: n, haze });
    }

    // 3. Painter's Algorithm Back-to-Front: Sunlit Trees, Old-Street Shopfronts, Lanterns, Archways, Bollards & Cheering Fans
    const excited = state.waveTimer > 0;
    for (let i = projected.length - 1; i >= 0; i--) {
      const { segIndex, p1, distIdx, haze } = projected[i];
      const roadW = p1.screenW;
      if (roadW < 14) continue;

      const alpha = haze > 0.48 ? Math.max(0.32, 1 - (haze - 0.48) * 1.45) : 1;
      ctx.save();
      if (alpha < 0.99) ctx.globalAlpha = alpha;

      // 3a. Lush painterly sunlit trees peeking behind & between the old-street buildings (matching track foliage!)
      if (segIndex % 10 === 5) {
        const treeIdx = Math.floor(segIndex / 10);
        this.drawParadeTree(ctx, p1.screenX - roadW * 2.18, p1.screenY, roadW, -1, treeIdx, t, images);
        this.drawParadeTree(ctx, p1.screenX + roadW * 2.18, p1.screenY, roadW, 1, treeIdx + 1, t, images);
      }

      // 3b. Quaint Painterly Taiwanese Red-Brick Old-Street Shopfronts lining both sides (every 10 segments)
      if (segIndex % 10 === 0) {
        const shopIdx = Math.floor(segIndex / 10);
        // Subtle tall banyan/camphor canopy peeking behind alternating rooftops for lush depth
        if (shopIdx % 2 === 0) {
          this.drawBackdropCanopyTree(ctx, p1.screenX - roadW * 2.38, p1.screenY, roadW, -1, shopIdx, t, images);
          this.drawBackdropCanopyTree(ctx, p1.screenX + roadW * 2.38, p1.screenY, roadW, 1, shopIdx + 1, t, images);
        }
        this.drawTaiwaneseShopfront(ctx, p1.screenX - roadW * 2.02, p1.screenY, roadW, -1, shopIdx, t, images);
        this.drawTaiwaneseShopfront(ctx, p1.screenX + roadW * 2.02, p1.screenY, roadW, 1, shopIdx, t, images);
      }

      // 3c. Decorative Antique-Bronze Rope Posts along plaza curb (every 4 segments)
      if (segIndex % 4 === 0 && distIdx < 68) {
        this.drawFestiveRopeBollards(ctx, p1.screenX, p1.screenY, roadW);
      }

      // 3d. Painterly Anime Cheering Roadside Fans (every 3 segments)
      if (segIndex % 3 === 0 && distIdx < 78) {
        this.drawCheeringFansRow(ctx, p1.screenX, p1.screenY, roadW, segIndex, t, excited, distIdx < 24, images);
      }

      // 3e. Overhead Swaying Red Silk Lantern Strings & Festive Bunting (every 14 segments)
      if (segIndex % 14 === 6 && distIdx < 72) {
        this.drawOverheadLanternString(ctx, p1.screenX, p1.screenY, roadW, segIndex, t, images);
      }

      // 3f. Grand Nostalgic Taiwanese Red-Brick Triumphal Plaza Archway (every 40 segments)
      if (segIndex % 40 === 18) {
        const archIdx = Math.floor(segIndex / 40) % ARCH_TITLES.length;
        const archLabel =
          archIdx === 0
            ? state.rank === 1
              ? `🏆 ${state.routeName} 冠軍凱旋`
              : `🎉 ${state.routeName} 榮耀遊行`
            : ARCH_TITLES[archIdx];
        this.drawTaiwanesePlazaArchway(ctx, p1.screenX, p1.screenY, roadW, archLabel, t, state.rank === 1, images);
      }

      ctx.restore();
    }

    // 4. Background Flower-Petal & Confetti Layer (drifting behind the rider)
    this.drawParticleLayer(ctx, width, height, 'back');
  }

  public renderForegroundVfx(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: ParadeRenderState,
  ): void {
    // 1. Floating Cheer Sparks (★ ♥ ♪) from enthusiastic fans
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const s of this.cheerSparks) {
      const a = Math.max(0, Math.min(1, s.life / (s.maxLife * 0.45)));
      ctx.globalAlpha = a;
      ctx.font = '900 22px "Noto Sans TC", sans-serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(92, 46, 22, 0.8)';
      ctx.strokeText(s.symbol, s.x * width, s.y * height);
      ctx.fillStyle = s.color;
      ctx.fillText(s.symbol, s.x * width, s.y * height);
    }
    ctx.restore();

    // 2. Foreground Vibrant Flower-Petal & Confetti Shower (撒花特效)
    this.drawParticleLayer(ctx, width, height, 'front');

    // 3. Warm Golden Sunlight Vignette Glaze around top corners (anime film glow)
    const sunGlaze = ctx.createRadialGradient(
      width * 0.54,
      height * 0.14,
      10,
      width * 0.54,
      height * 0.25,
      Math.max(width, height) * 0.72,
    );
    sunGlaze.addColorStop(0, 'rgba(255, 248, 210, 0.16)');
    sunGlaze.addColorStop(0.55, 'rgba(254, 218, 172, 0.06)');
    sunGlaze.addColorStop(1, 'rgba(254, 218, 172, 0)');
    ctx.fillStyle = sunGlaze;
    ctx.fillRect(0, 0, width, height);

    // 4. Smooth Warm Golden Sunlight Transition Fade-In when entering parade from finish line
    if (state.paradeTime < 0.7) {
      const flashAlpha = Math.pow(1 - state.paradeTime / 0.7, 1.5) * 0.88;
      ctx.fillStyle = `rgba(255, 250, 224, ${flashAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  private drawGoldenTownSky(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    horizonY: number,
    t: number,
    cameraX: number,
    images: Record<string, HTMLImageElement>,
  ): void {
    const bgImg = isImgReady(images.bg_parade_town)
      ? images.bg_parade_town
      : isImgReady(images.bg_day_mountains)
        ? images.bg_day_mountains
        : null;

    if (bgImg) {
      // Draw horizontally-tiling painterly anime sky & distant mountains aligned cleanly to horizonY
      const drawH = Math.max(horizonY + 26, height * 0.52);
      const drawW = Math.max(width, drawH * (bgImg.naturalWidth / bgImg.naturalHeight));
      const panPx = (((cameraX * 95 + t * 5) % drawW) + drawW) % drawW;
      const startX = -panPx;
      const topY = horizonY + 18 - drawH;
      for (let x = startX; x < width + drawW; x += drawW) {
        ctx.drawImage(bgImg, x, topY, drawW + 1, drawH);
      }
    } else {
      // Soft painterly fallback sky before image finishes loading
      const skyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(80, horizonY + 18));
      skyGrad.addColorStop(0, '#2b95d6');
      skyGrad.addColorStop(0.45, '#7cc6ee');
      skyGrad.addColorStop(0.78, '#fae9c8');
      skyGrad.addColorStop(1, '#f7d5a8');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, horizonY + 24);
    }

    // Radiant Golden Sun + Soft Volumetric Sunbeams fanning across the town square
    const sunX = width * 0.56 - cameraX * 36;
    const sunY = Math.max(36, horizonY * 0.34);
    const sunR = Math.min(width, height) * 0.42;
    const sunBloom = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, sunR);
    sunBloom.addColorStop(0, 'rgba(255, 252, 232, 0.72)');
    sunBloom.addColorStop(0.22, 'rgba(254, 240, 170, 0.36)');
    sunBloom.addColorStop(0.55, 'rgba(251, 200, 110, 0.12)');
    sunBloom.addColorStop(1, 'rgba(251, 200, 110, 0)');
    ctx.fillStyle = sunBloom;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();

    // Soft golden atmospheric sunbeams
    ctx.save();
    for (let b = 0; b < 6; b++) {
      const ang = 0.25 + b * 0.44 + Math.sin(t * 0.32 + b) * 0.035;
      const beamLen = horizonY * 1.5;
      const grad = ctx.createLinearGradient(sunX, sunY, sunX + Math.cos(ang) * beamLen, sunY + Math.sin(ang) * beamLen);
      grad.addColorStop(0, 'rgba(255, 250, 214, 0.18)');
      grad.addColorStop(1, 'rgba(255, 250, 214, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(sunX + Math.cos(ang - 0.06) * beamLen, sunY + Math.sin(ang - 0.06) * beamLen);
      ctx.lineTo(sunX + Math.cos(ang + 0.06) * beamLen, sunY + Math.sin(ang + 0.06) * beamLen);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Warm horizon golden haze bridging distant mountains/rooftops and sandstone plaza
    const hGrad = ctx.createLinearGradient(0, horizonY - 28, 0, horizonY + 18);
    hGrad.addColorStop(0, 'rgba(254, 243, 205, 0)');
    hGrad.addColorStop(0.55, 'rgba(252, 234, 194, 0.58)');
    hGrad.addColorStop(1, 'rgba(230, 207, 169, 0.92)');
    ctx.fillStyle = hGrad;
    ctx.fillRect(0, horizonY - 28, width, 46);
  }

  private drawParadeTree(
    ctx: CanvasRenderingContext2D,
    anchorX: number,
    groundY: number,
    roadW: number,
    side: -1 | 1,
    treeIdx: number,
    t: number,
    images: Record<string, HTMLImageElement>,
  ): void {
    const candidates = [images.tree_banyan, images.tree_camphor, images.tree_mountain];
    const img = candidates[treeIdx % candidates.length];
    if (!isImgReady(img)) return;

    const treeH = roadW * (1.72 + (treeIdx % 3) * 0.18);
    const treeW = treeH * (img.naturalWidth / img.naturalHeight);
    if (treeW < 16) return;

    const sway = Math.sin(t * 1.45 + treeIdx * 1.7) * Math.min(4, treeW * 0.012);

    ctx.save();
    // Soft dappled ground shadow beneath tree trunk
    ctx.fillStyle = 'rgba(58, 38, 22, 0.24)';
    ctx.beginPath();
    ctx.ellipse(anchorX, groundY + 2, treeW * 0.34, Math.max(2, treeW * 0.055), 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw lush painterly tree sprite matching track scenery
    ctx.translate(anchorX, groundY + treeH * 0.02);
    if (side > 0) ctx.scale(-1, 1);
    ctx.transform(1, 0, sway / Math.max(40, treeH), 1, 0, 0);
    ctx.drawImage(img, -treeW * 0.5, -treeH, treeW, treeH);
    ctx.restore();

    // Optional lush fern bush nestled at the tree's roots
    const fern = images.foliage_ferns;
    if (isImgReady(fern) && roadW > 40) {
      const fw = roadW * 0.42;
      const fh = fw * (fern.naturalHeight / fern.naturalWidth);
      ctx.drawImage(fern, anchorX - fw * 0.5 - side * roadW * 0.16, groundY - fh * 0.88, fw, fh);
    }
  }

  private drawBackdropCanopyTree(
    ctx: CanvasRenderingContext2D,
    anchorX: number,
    groundY: number,
    roadW: number,
    side: -1 | 1,
    shopIdx: number,
    t: number,
    images: Record<string, HTMLImageElement>,
  ): void {
    const img = shopIdx % 4 === 0 ? images.tree_banyan : images.tree_camphor;
    if (!isImgReady(img)) return;

    const treeH = roadW * 2.15;
    const treeW = treeH * (img.naturalWidth / img.naturalHeight);
    if (treeW < 20) return;

    const sway = Math.sin(t * 1.15 + shopIdx * 2.1) * Math.min(3.5, treeW * 0.01);
    ctx.save();
    ctx.translate(anchorX, groundY - roadW * 0.08);
    if (side > 0) ctx.scale(-1, 1);
    ctx.transform(1, 0, sway / Math.max(50, treeH), 1, 0, 0);
    ctx.drawImage(img, -treeW * 0.5, -treeH, treeW, treeH);
    ctx.restore();
  }

  private drawTaiwaneseShopfront(
    ctx: CanvasRenderingContext2D,
    anchorX: number,
    groundY: number,
    roadW: number,
    side: -1 | 1,
    shopIdx: number,
    t: number,
    images: Record<string, HTMLImageElement>,
  ): void {
    const bldgW = roadW * 1.38;
    const bldgH = roadW * (1.42 + (shopIdx % 2) * 0.08);
    if (bldgW < 18) return;

    const x = anchorX - bldgW * 0.5;
    const y = groundY - bldgH;
    const shopImg = (shopIdx + (side > 0 ? 1 : 0)) % 2 === 0 ? images.parade_shop_1 : images.parade_shop_2;

    ctx.save();
    // Soft warm contact shadow beneath building base
    ctx.fillStyle = 'rgba(64, 34, 18, 0.25)';
    ctx.beginPath();
    ctx.ellipse(anchorX, groundY + 2, bldgW * 0.48, Math.max(2, bldgW * 0.048), 0, 0, Math.PI * 2);
    ctx.fill();

    if (isImgReady(shopImg)) {
      ctx.save();
      ctx.translate(anchorX, groundY + bldgH * 0.018);
      if (side > 0) ctx.scale(-1, 1);
      ctx.drawImage(shopImg, -bldgW * 0.5, -bldgH, bldgW, bldgH);
      ctx.restore();
    } else {
      // Soft painterly fallback while sprite loads
      const wallGrad = ctx.createLinearGradient(x, y, x, groundY);
      wallGrad.addColorStop(0, '#d88c66');
      wallGrad.addColorStop(1, '#b96745');
      ctx.fillStyle = wallGrad;
      ctx.fillRect(x + bldgW * 0.1, y + bldgH * 0.1, bldgW * 0.8, bldgH * 0.9);
      ctx.strokeStyle = WARM_INK;
      ctx.lineWidth = Math.max(1, roadW * 0.006);
      ctx.strokeRect(x + bldgW * 0.1, y + bldgH * 0.1, bldgW * 0.8, bldgH * 0.9);
    }

    // Nostalgic painterly vertical Taiwanese wooden signboard protruding toward the street
    const signW = bldgW * 0.175;
    const signH = bldgH * 0.37;
    const signX = side < 0 ? anchorX + bldgW * 0.36 : anchorX - bldgW * 0.36 - signW;
    const signY = y + bldgH * 0.22;
    const thinLw = Math.max(0.9, Math.min(2.0, roadW * 0.0065));

    // Subtle dark-iron mounting brackets connecting signboard to facade
    ctx.strokeStyle = 'rgba(72, 44, 28, 0.78)';
    ctx.lineWidth = Math.max(1, thinLw * 1.1);
    const mountFromX = side < 0 ? signX - signW * 0.24 : signX + signW * 1.24;
    const mountToX = side < 0 ? signX + 1 : signX + signW - 1;
    for (const frac of [0.18, 0.82]) {
      ctx.beginPath();
      ctx.moveTo(mountFromX, signY + signH * frac);
      ctx.lineTo(mountToX, signY + signH * frac);
      ctx.stroke();
    }

    // Soft cast shadow behind signboard
    ctx.fillStyle = 'rgba(66, 36, 18, 0.2)';
    ctx.beginPath();
    ctx.roundRect(signX + side * 2, signY + 3, signW, signH, Math.max(2, signW * 0.14));
    ctx.fill();

    // Warm aged wooden-parchment gradient signboard with delicate ink trim
    const signGrad = ctx.createLinearGradient(signX, signY, signX + signW, signY + signH);
    signGrad.addColorStop(0, '#fdf5e1');
    signGrad.addColorStop(0.55, '#f6e7c6');
    signGrad.addColorStop(1, '#e8cfa0');
    ctx.fillStyle = signGrad;
    ctx.strokeStyle = '#734426';
    ctx.lineWidth = thinLw;
    ctx.beginPath();
    ctx.roundRect(signX, signY, signW, signH, Math.max(2, signW * 0.14));
    ctx.fill();
    ctx.stroke();

    // Delicate inner calligraphy frame line
    if (signW > 14) {
      const inset = Math.max(1.5, signW * 0.1);
      ctx.strokeStyle = 'rgba(138, 78, 38, 0.42)';
      ctx.lineWidth = Math.max(0.7, thinLw * 0.65);
      ctx.beginPath();
      ctx.roundRect(signX + inset, signY + inset, signW - inset * 2, signH - inset * 2, Math.max(1.5, signW * 0.08));
      ctx.stroke();

      const signPool = side < 0 ? SHOP_SIGNS_LEFT : SHOP_SIGNS_RIGHT;
      const label = signPool[shopIdx % signPool.length];
      const fontSize = Math.max(8, Math.min(18, signW * 0.58));
      ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
      ctx.fillStyle = '#5c2812';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const chars = Array.from(label).slice(0, 4);
      const stepY = signH / (chars.length + 0.85);
      for (let c = 0; c < chars.length; c++) {
        ctx.fillText(chars[c], signX + signW * 0.5, signY + stepY * (c + 0.92));
      }
    }

    // Small glowing painterly red silk lantern hanging under the shop eaves
    const lantX = side < 0 ? anchorX + bldgW * 0.34 : anchorX - bldgW * 0.34;
    const lantY = y + bldgH * 0.62;
    const lantH = Math.max(10, bldgW * 0.15);
    const sway = Math.sin(t * 2.6 + shopIdx) * lantH * 0.08;
    this.drawPainterlyLantern(ctx, lantX + sway, lantY, lantH, images);

    ctx.restore();
  }

  private drawPainterlyLantern(
    ctx: CanvasRenderingContext2D,
    cx: number,
    topY: number,
    heightPx: number,
    images: Record<string, HTMLImageElement>,
  ): void {
    const glowR = heightPx * 0.85;
    const glow = ctx.createRadialGradient(cx, topY + heightPx * 0.38, 1, cx, topY + heightPx * 0.38, glowR);
    glow.addColorStop(0, 'rgba(255, 226, 132, 0.52)');
    glow.addColorStop(0.5, 'rgba(244, 118, 62, 0.18)');
    glow.addColorStop(1, 'rgba(244, 118, 62, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, topY + heightPx * 0.38, glowR, 0, Math.PI * 2);
    ctx.fill();

    const img = images.parade_lantern;
    if (isImgReady(img)) {
      const w = heightPx * (img.naturalWidth / img.naturalHeight);
      ctx.drawImage(img, cx - w * 0.5, topY, w, heightPx);
    } else {
      const lr = heightPx * 0.32;
      const bodyGrad = ctx.createRadialGradient(cx, topY + lr * 1.1, 1, cx, topY + lr * 1.1, lr * 1.1);
      bodyGrad.addColorStop(0, '#fcd34d');
      bodyGrad.addColorStop(0.55, '#e54832');
      bodyGrad.addColorStop(1, '#9e2018');
      ctx.fillStyle = bodyGrad;
      ctx.strokeStyle = WARM_INK;
      ctx.lineWidth = Math.max(0.8, lr * 0.08);
      ctx.beginPath();
      ctx.ellipse(cx, topY + lr * 1.1, lr * 0.85, lr * 1.02, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawFestiveRopeBollards(
    ctx: CanvasRenderingContext2D,
    cx: number,
    groundY: number,
    roadW: number,
  ): void {
    const postH = roadW * 0.155;
    const postW = Math.max(2.4, roadW * 0.025);
    if (postH < 4) return;
    ctx.save();
    const thinLw = Math.max(0.8, Math.min(1.6, roadW * 0.0045));
    for (const side of [-1, 1]) {
      const px = cx + side * roadW * 1.12;

      // Soft ground contact shadow
      ctx.fillStyle = 'rgba(66, 36, 18, 0.24)';
      ctx.beginPath();
      ctx.ellipse(px, groundY + 1, postW * 1.05, Math.max(1.2, postW * 0.35), 0, 0, Math.PI * 2);
      ctx.fill();

      // Antique bronze post with warm specular lighting
      const postGrad = ctx.createLinearGradient(px - postW * 0.5, 0, px + postW * 0.5, 0);
      postGrad.addColorStop(0, '#5a4332');
      postGrad.addColorStop(0.38, '#8a6b50');
      postGrad.addColorStop(1, '#3d2c20');
      ctx.fillStyle = postGrad;
      ctx.strokeStyle = WARM_INK;
      ctx.lineWidth = thinLw;
      ctx.fillRect(px - postW * 0.5, groundY - postH, postW, postH);
      ctx.strokeRect(px - postW * 0.5, groundY - postH, postW, postH);

      // Warm brass finial orb
      const ballR = postW * 0.72;
      const orbGrad = ctx.createRadialGradient(
        px - ballR * 0.28,
        groundY - postH - ballR * 0.28,
        ballR * 0.1,
        px,
        groundY - postH,
        ballR,
      );
      orbGrad.addColorStop(0, '#fef08a');
      orbGrad.addColorStop(0.55, '#eab308');
      orbGrad.addColorStop(1, '#92400e');
      ctx.fillStyle = orbGrad;
      ctx.beginPath();
      ctx.arc(px, groundY - postH, ballR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawOverheadLanternString(
    ctx: CanvasRenderingContext2D,
    cx: number,
    groundY: number,
    roadW: number,
    segIdx: number,
    t: number,
    images: Record<string, HTMLImageElement>,
  ): void {
    const spanW = roadW * 1.56;
    const topY = groundY - roadW * 1.16;
    const sag = roadW * 0.16;
    if (spanW < 30) return;

    ctx.save();
    // Warm braided hemp rope draped between left and right old-street buildings
    ctx.strokeStyle = 'rgba(112, 62, 32, 0.78)';
    ctx.lineWidth = Math.max(1.1, Math.min(2.6, roadW * 0.0065));
    ctx.beginPath();
    ctx.moveTo(cx - spanW, topY);
    ctx.quadraticCurveTo(cx, topY + sag * 2, cx + spanW, topY);
    ctx.stroke();

    // Alternating painterly gouache bunting pennants & glowing red silk lanterns
    const count = 9;
    const flagColors = ['#d9534f', '#f0c24b', '#5cb874', '#56aed8', '#e57ca5'];
    for (let i = 1; i < count; i++) {
      const u = i / count;
      const lx = cx - spanW + u * spanW * 2;
      const ly = topY + 4 * u * (1 - u) * sag;
      const flutter = Math.sin(t * 3.8 + segIdx + i * 0.9) * roadW * 0.014;

      if (i % 2 === 1) {
        // Painterly sunlit cloth pennant flag (soft gouache fill + delicate sepia ink edge)
        const fw = Math.max(3, roadW * 0.072);
        const fh = Math.max(4, roadW * 0.105);
        ctx.fillStyle = flagColors[(segIdx + i) % flagColors.length];
        ctx.strokeStyle = 'rgba(84, 46, 26, 0.48)';
        ctx.lineWidth = Math.max(0.7, roadW * 0.0035);
        ctx.beginPath();
        ctx.moveTo(lx - fw * 0.5, ly);
        ctx.lineTo(lx + fw * 0.5, ly);
        ctx.lineTo(lx + flutter, ly + fh);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Soft sunlight rim highlight along one edge of pennant
        ctx.fillStyle = 'rgba(255, 250, 224, 0.28)';
        ctx.beginPath();
        ctx.moveTo(lx - fw * 0.45, ly + 0.5);
        ctx.lineTo(lx + fw * 0.06, ly + 0.5);
        ctx.lineTo(lx + flutter * 0.6, ly + fh * 0.8);
        ctx.closePath();
        ctx.fill();
      } else {
        // Glowing painterly red silk lantern
        const lantH = Math.max(10, roadW * 0.22);
        this.drawPainterlyLantern(ctx, lx + flutter, ly - lantH * 0.04, lantH, images);
      }
    }
    ctx.restore();
  }

  private drawTaiwanesePlazaArchway(
    ctx: CanvasRenderingContext2D,
    cx: number,
    groundY: number,
    roadW: number,
    label: string,
    t: number,
    isChampion: boolean,
    images: Record<string, HTMLImageElement>,
  ): void {
    const img = images.parade_archway;
    ctx.save();

    if (isImgReady(img)) {
      // Scale archway so its open passage spans cleanly across the entire boulevard
      const drawW = roadW * 3.15;
      const drawH = drawW * (img.naturalHeight / img.naturalWidth);
      const topY = groundY - drawH * 0.96;

      // Soft ground contact shadows beneath both granite pillar bases
      ctx.fillStyle = 'rgba(64, 34, 18, 0.28)';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(
          cx + side * drawW * 0.285,
          groundY + 2,
          drawW * 0.115,
          Math.max(2, drawW * 0.018),
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      // Draw painterly anime Taiwanese red-brick & terracotta archway
      ctx.drawImage(img, cx - drawW * 0.5, topY, drawW, drawH);

      // Subtle warm lantern glow halos over the archway's left & right hanging lanterns
      const pulse = 0.88 + Math.sin(t * 3.2) * 0.12;
      for (const side of [-1, 1]) {
        const lx = cx + side * drawW * 0.422;
        const ly = topY + drawH * 0.61;
        const gr = drawW * 0.055;
        const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, gr);
        g.addColorStop(0, `rgba(255, 224, 130, ${(0.45 * pulse).toFixed(3)})`);
        g.addColorStop(1, 'rgba(244, 108, 52, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lx, ly, gr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Dynamic Traditional Chinese celebration title centered inside the archway's blank crimson-gold signboard plaque
      // (signboard part bounds in 512x512: x0=152, y0=245, w=208, h=58 -> center y ≈ 0.535, w ≈ 0.406, h ≈ 0.113)
      const plaqueW = drawW * 0.37;
      const plaqueH = drawH * 0.095;
      const plaqueCY = topY + drawH * 0.536;
      if (plaqueW > 46) {
        const maxFontByH = plaqueH * 0.62;
        const maxFontByW = (plaqueW * 0.88) / Math.max(4, Array.from(label).length * 0.92);
        const fontSize = Math.max(9, Math.min(26, maxFontByH, maxFontByW));
        ctx.font = `900 ${fontSize}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        // Warm engraved shadow + antique gold calligraphy gradient
        ctx.lineWidth = Math.max(1.8, fontSize * 0.13);
        ctx.strokeStyle = 'rgba(72, 18, 12, 0.88)';
        ctx.strokeText(label, cx, plaqueCY);

        const textGrad = ctx.createLinearGradient(0, plaqueCY - fontSize * 0.5, 0, plaqueCY + fontSize * 0.5);
        textGrad.addColorStop(0, '#fff9d6');
        textGrad.addColorStop(0.55, isChampion ? '#fde047' : '#fcd34d');
        textGrad.addColorStop(1, '#d98a1a');
        ctx.fillStyle = textGrad;
        ctx.fillText(label, cx, plaqueCY);
      }
    } else {
      // Graceful painterly fallback while archway sprite loads
      const pillarSpan = roadW * 1.18;
      const pillarW = Math.max(8, roadW * 0.16);
      const archH = roadW * 1.32;
      const topY = groundY - archH;
      ctx.fillStyle = '#a84432';
      ctx.fillRect(cx - pillarSpan - pillarW * 0.5, topY + archH * 0.22, pillarW, archH * 0.78);
      ctx.fillRect(cx + pillarSpan - pillarW * 0.5, topY + archH * 0.22, pillarW, archH * 0.78);
      ctx.fillStyle = '#8b261d';
      ctx.beginPath();
      ctx.roundRect(cx - pillarSpan * 0.85, topY + archH * 0.12, pillarSpan * 1.7, archH * 0.2, 6);
      ctx.fill();
      if (pillarSpan > 45) {
        ctx.font = `900 ${Math.max(10, Math.min(24, archH * 0.11))}px "Noto Sans TC", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#fde68a';
        ctx.fillText(label, cx, topY + archH * 0.22);
      }
    }

    ctx.restore();
  }

  private drawCheeringFansRow(
    ctx: CanvasRenderingContext2D,
    cx: number,
    groundY: number,
    roadW: number,
    segIdx: number,
    t: number,
    excited: boolean,
    isNear: boolean,
    images: Record<string, HTMLImageElement>,
  ): void {
    const baseH = roadW * 0.56;
    if (baseH < 12) return;

    // Painterly anime cheering crowd clusters lining both sides behind the bronze bollards
    for (const side of [-1, 1]) {
      const fanSeed = segIdx * 11 + (side > 0 ? 5 : 2);
      const offsetMult = 1.48 + ((fanSeed % 5) - 2) * 0.03;
      const fx = cx + side * roadW * offsetMult;
      const drawH = baseH * (0.94 + (fanSeed % 4) * 0.045);

      const hopFreq = excited ? 10.5 : 6.4;
      const hopAmp = excited ? 0.085 : isNear ? 0.055 : 0.04;
      const hop = Math.abs(Math.sin(t * hopFreq + fanSeed * 1.13)) * drawH * hopAmp;
      const sway = Math.sin(t * (excited ? 7.5 : 4.2) + fanSeed) * 0.028;

      const fanImg = fanSeed % 2 === 0 ? images.parade_fans_1 : images.parade_fans_2;

      ctx.save();
      if (isImgReady(fanImg)) {
        const drawW = drawH * (fanImg.naturalWidth / fanImg.naturalHeight);
        // Soft natural ground contact shadow beneath the crowd cluster
        ctx.fillStyle = 'rgba(62, 36, 20, 0.24)';
        ctx.beginPath();
        ctx.ellipse(fx, groundY + 1.5, drawW * 0.36, Math.max(1.8, drawW * 0.055), 0, 0, Math.PI * 2);
        ctx.fill();

        // Draw sunlit anime cheering townsfolk with lively hop & subtle lean
        ctx.save();
        ctx.translate(fx, groundY - hop + drawH * 0.03);
        ctx.rotate(sway);
        if (side > 0) ctx.scale(-1, 1);
        ctx.drawImage(fanImg, -drawW * 0.5, -drawH, drawW, drawH);
        ctx.restore();

        // Occasional hand-painted wooden/cardboard cheering placard (「冠軍!」「第一名」「台灣魂」「太神啦」)
        if (fanSeed % 3 === 1 && drawW > 38) {
          const signW = drawW * 0.36;
          const signH = drawH * 0.19;
          const sx = fx - side * drawW * 0.12 - signW * 0.5;
          const sy = groundY - hop - drawH * 0.88 - signH;
          const thinLw = Math.max(0.9, Math.min(1.8, roadW * 0.006));

          // Thin wooden handle stick
          ctx.strokeStyle = '#7c4a26';
          ctx.lineWidth = Math.max(1.4, signW * 0.05);
          ctx.beginPath();
          ctx.moveTo(sx + signW * 0.5, sy + signH);
          ctx.lineTo(sx + signW * 0.5, sy + signH + drawH * 0.14);
          ctx.stroke();

          // Soft shadow + warm cream-gold painted festival placard
          ctx.fillStyle = 'rgba(70, 36, 18, 0.18)';
          ctx.beginPath();
          ctx.roundRect(sx + 1.5, sy + 2, signW, signH, Math.max(2, signH * 0.18));
          ctx.fill();

          const pGrad = ctx.createLinearGradient(sx, sy, sx, sy + signH);
          pGrad.addColorStop(0, fanSeed % 2 === 0 ? '#fffaf0' : '#fef5c3');
          pGrad.addColorStop(1, fanSeed % 2 === 0 ? '#f4e3c1' : '#f8df86');
          ctx.fillStyle = pGrad;
          ctx.strokeStyle = '#7a4522';
          ctx.lineWidth = thinLw;
          ctx.beginPath();
          ctx.roundRect(sx, sy, signW, signH, Math.max(2, signH * 0.18));
          ctx.fill();
          ctx.stroke();

          if (signW > 26) {
            const txt = FAN_SIGN_TEXTS[Math.floor(fanSeed / 3) % FAN_SIGN_TEXTS.length];
            const fs = Math.max(7.5, Math.min(16, signH * 0.56));
            ctx.font = `900 ${fs}px "Noto Sans TC", sans-serif`;
            ctx.fillStyle = '#b91c1c';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(txt, sx + signW * 0.5, sy + signH * 0.53);
          }
        }

        // Subtle warm golden sunlight cheer glints when excited (player waving)
        if (excited && drawH > 32 && fanSeed % 2 === 0) {
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
          ctx.lineWidth = Math.max(1.1, drawH * 0.015);
          ctx.lineCap = 'round';
          const pulse = (Math.sin(t * 12 + fanSeed) + 1) * 0.5;
          const sparkY = groundY - hop - drawH * 0.86;
          for (const a of [-0.55, 0, 0.55]) {
            const r0 = drawH * (0.06 + pulse * 0.03);
            const r1 = r0 + drawH * 0.065;
            ctx.beginPath();
            ctx.moveTo(fx + Math.sin(a) * r0, sparkY - Math.cos(a) * r0);
            ctx.lineTo(fx + Math.sin(a) * r1, sparkY - Math.cos(a) * r1);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }

  private drawParticleLayer(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    layer: 'back' | 'front',
  ): void {
    ctx.save();
    for (const p of this.particles) {
      if (p.layer !== layer) continue;
      const px = p.x * width;
      const py = p.y * height;
      const flip = 0.32 + Math.abs(Math.cos(p.tilt)) * 0.68;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(p.rot);
      ctx.scale(1, flip);

      if (p.kind === 'petal') {
        // Organic curved flower petal with soft sunlit highlight
        const r = p.size * 0.68;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.bezierCurveTo(r * 0.95, -r * 0.65, r * 0.85, r * 0.6, 0, r);
        ctx.bezierCurveTo(-r * 0.85, r * 0.6, -r * 0.95, -r * 0.65, 0, -r);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = p.highlight;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.ellipse(-r * 0.16, -r * 0.18, r * 0.25, r * 0.42, -0.25, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'confetti') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.55, -p.size * 0.3, p.size * 1.1, p.size * 0.6);
      } else {
        // 4-point golden anime sparkle
        const r = p.size * 0.62;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
        ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
        ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
        ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }
}
