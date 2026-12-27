import type {
  BikeStickersConfig,
  PaintColorDef,
  PaintFinishId,
  PaintPatternId,
  StickerId,
  StickerSlotId,
} from './types';

/**
 * Crisp cel-shaded Taiwanese local-themed sticker SVG artwork in a local [-12, 12] box.
 * Each sticker includes a crisp white die-cut vinyl backing + dark anime ink outline so it
 * pops cleanly on any bike frame color (white, black, red, celeste, volt, or chameleon).
 */
export function renderStickerSvgInner(stickerId: StickerId): string {
  switch (stickerId) {
    case 'tw_bear':
      // 台灣黑熊 (Formosan Black Bear with signature white V-mark on chest)
      return `
        <g>
          <circle cx="0" cy="0.5" r="10.8" fill="#ffffff" stroke="#090d1a" stroke-width="1.6" />
          <circle cx="-6.2" cy="-6.2" r="3.4" fill="#1e293b" stroke="#090d1a" stroke-width="1.4" />
          <circle cx="6.2" cy="-6.2" r="3.4" fill="#1e293b" stroke="#090d1a" stroke-width="1.4" />
          <circle cx="-6.2" cy="-6.2" r="1.5" fill="#fbbf24" />
          <circle cx="6.2" cy="-6.2" r="1.5" fill="#fbbf24" />
          <ellipse cx="0" cy="0.2" rx="7.8" ry="7.2" fill="#1e293b" stroke="#090d1a" stroke-width="1.5" />
          <ellipse cx="0" cy="1.8" rx="3.8" ry="2.8" fill="#fef3c7" />
          <circle cx="-2.9" cy="-1.2" r="1.15" fill="#ffffff" />
          <circle cx="2.9" cy="-1.2" r="1.15" fill="#ffffff" />
          <circle cx="-2.8" cy="-1.2" r="0.55" fill="#090d1a" />
          <circle cx="2.8" cy="-1.2" r="0.55" fill="#090d1a" />
          <ellipse cx="0" cy="0.7" rx="1.3" ry="0.9" fill="#090d1a" />
          <path d="M -1.5 2.4 Q 0 3.7, 1.5 2.4" fill="none" stroke="#090d1a" stroke-width="1.0" stroke-linecap="round" />
          <!-- Iconic white V-mark collar -->
          <path d="M -4.2 5.4 L 0 8.6 L 4.2 5.4" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
        </g>
      `;

    case 'boba_tea':
      // 珍珠奶茶 (Taiwanese Bubble Tea cup with fat straw & tapioca pearls)
      return `
        <g>
          <circle cx="0" cy="0" r="10.8" fill="#ffffff" stroke="#090d1a" stroke-width="1.6" />
          <!-- Fat angled boba straw -->
          <path d="M 1.2 -9.8 L 3.8 -9.4 L 1.4 -3.0 L -1.2 -3.4 Z" fill="#f43f5e" stroke="#090d1a" stroke-width="1.1" stroke-linejoin="round" />
          <!-- Cup body -->
          <path d="M -5.8 -4.0 L 5.8 -4.0 L 4.3 7.8 Q 0 9.0, -4.3 7.8 Z" fill="#f59e0b" stroke="#090d1a" stroke-width="1.4" stroke-linejoin="round" />
          <!-- Milk tea cream foam top -->
          <path d="M -5.5 -3.6 L 5.5 -3.6 L 5.0 0.4 Q 0 1.4, -5.0 0.4 Z" fill="#fef3c7" />
          <!-- Cup lid -->
          <rect x="-6.6" y="-5.2" width="13.2" height="2.2" rx="1.0" fill="#fde047" stroke="#090d1a" stroke-width="1.2" />
          <!-- Tapioca pearls -->
          <circle cx="-2.4" cy="5.6" r="1.25" fill="#1c1917" />
          <circle cx="0.2" cy="6.2" r="1.25" fill="#1c1917" />
          <circle cx="2.5" cy="5.4" r="1.25" fill="#1c1917" />
          <circle cx="-1.1" cy="3.8" r="1.15" fill="#1c1917" />
          <circle cx="1.6" cy="3.6" r="1.15" fill="#1c1917" />
          <!-- Gloss streak -->
          <line x1="-3.8" y1="-1.5" x2="-3.1" y2="3.2" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity="0.85" />
        </g>
      `;

    case 'slippers':
      // 藍白拖 (Iconic Taiwanese Blue-White Slipper)
      return `
        <g transform="rotate(-18)">
          <rect x="-10.5" y="-6.8" width="21" height="13.6" rx="6.8" fill="#ffffff" stroke="#090d1a" stroke-width="1.6" />
          <!-- Classic sole silhouette -->
          <path d="M -8.6 0 C -8.6 -4.6, -2.5 -5.4, 3.2 -4.8 C 7.6 -4.3, 9.2 -2.2, 9.2 0 C 9.2 2.2, 7.6 4.3, 3.2 4.8 C -2.5 5.4, -8.6 4.6, -8.6 0 Z"
            fill="#f8fafc" stroke="#2563eb" stroke-width="1.5" />
          <!-- Iconic cross-band blue strap -->
          <path d="M -2.2 -4.8 L 3.4 -4.5 L 1.8 4.6 L -3.6 4.4 Z" fill="#2563eb" stroke="#090d1a" stroke-width="1.1" stroke-linejoin="round" />
          <line x1="-0.4" y1="-3.5" x2="-1.4" y2="3.4" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" />
          <circle cx="-5.4" cy="0" r="1.3" fill="#38bdf8" />
        </g>
      `;

    case 'tw_island':
      // 台灣島嶼輪廓 (Taiwan Island Silhouette with golden star)
      return `
        <g>
          <circle cx="0" cy="0" r="10.8" fill="#ffffff" stroke="#090d1a" stroke-width="1.6" />
          <circle cx="0" cy="0" r="8.8" fill="#0ea5e9" opacity="0.22" />
          <path d="M 1.6 -8.4 C 4.2 -7.4, 5.8 -4.4, 5.2 -0.6 C 4.6 3.2, 2.4 6.2, 0.2 8.6 C -1.4 7.6, -3.2 5.6, -4.4 2.4 C -5.4 -0.4, -4.6 -3.8, -2.2 -6.6 C -0.8 -8.0, 0.4 -8.8, 1.6 -8.4 Z"
            fill="#22c55e" stroke="#090d1a" stroke-width="1.4" stroke-linejoin="round" />
          <path d="M 1.2 -5.8 C 2.4 -3.2, 2.2 1.2, 0.4 5.2" fill="none" stroke="#86efac" stroke-width="1.2" stroke-linecap="round" />
          <!-- Central Taiwan star -->
          <circle cx="-0.4" cy="-0.4" r="1.8" fill="#ffd426" stroke="#090d1a" stroke-width="0.9" />
        </g>
      `;

    case 'route_139':
      // 139 縣道騎士徽章 (Taiwan County Highway 139 Shield)
      return `
        <g>
          <rect x="-10.2" y="-9.2" width="20.4" height="18.4" rx="4.2" fill="#ffffff" stroke="#090d1a" stroke-width="1.6" />
          <rect x="-8.4" y="-7.4" width="16.8" height="14.8" rx="2.8" fill="#0284c7" stroke="#090d1a" stroke-width="1.1" />
          <rect x="-8.4" y="-7.4" width="16.8" height="4.4" rx="2.0" fill="#22c55e" />
          <text x="0" y="3.8" text-anchor="middle" font-size="8.4" font-weight="900" fill="#ffffff" font-family="sans-serif" letter-spacing="-0.4">139</text>
        </g>
      `;

    case 'wuling_badge':
      // 武嶺 3275m 攻頂徽章 (Wuling 3275m Summit Badge)
      return `
        <g>
          <polygon points="0,-11 10.2,-5.5 10.2,5.5 0,11 -10.2,5.5 -10.2,-5.5" fill="#ffffff" stroke="#090d1a" stroke-width="1.6" stroke-linejoin="round" />
          <polygon points="0,-9.0 8.2,-4.4 8.2,4.4 0,9.0 -8.2,4.4 -8.2,-4.4" fill="#4f46e5" stroke="#ffd426" stroke-width="1.1" stroke-linejoin="round" />
          <!-- Mountain peak -->
          <polygon points="-6.2,2.6 -1.4,-4.4 2.2,0.4 4.2,-2.2 6.8,2.6" fill="#e0f2fe" />
          <polygon points="-1.4,-4.4 -3.2,-1.6 0.4,-1.6" fill="#ffffff" />
          <!-- 3275 label -->
          <text x="0" y="6.8" text-anchor="middle" font-size="5.3" font-weight="900" fill="#fde047" font-family="sans-serif">3275</text>
        </g>
      `;

    case 'pingan_charm':
      // 媽祖平安符 (Taiwanese Lucky Ping-An Talisman Pouch)
      return `
        <g>
          <rect x="-9.4" y="-10.6" width="18.8" height="21.2" rx="5.0" fill="#ffffff" stroke="#090d1a" stroke-width="1.5" />
          <!-- Gold hanging loop -->
          <path d="M -2.4 -8.2 Q 0 -10.4, 2.4 -8.2" fill="none" stroke="#eab308" stroke-width="1.6" stroke-linecap="round" />
          <!-- Red brocade charm pouch -->
          <polygon points="-5.8,-6.6 5.8,-6.6 7.4,-3.8 7.4,6.4 5.2,8.4 -5.2,8.4 -7.4,6.4 -7.4,-3.8"
            fill="#dc2626" stroke="#090d1a" stroke-width="1.3" stroke-linejoin="round" />
          <rect x="-5.0" y="-4.4" width="10.0" height="10.4" rx="1.6" fill="none" stroke="#ffd426" stroke-width="1.2" />
          <text x="0" y="3.4" text-anchor="middle" font-size="7.8" font-weight="900" fill="#fde047" font-family="sans-serif">安</text>
        </g>
      `;

    case 'mango_ice':
      // 鳳梨芒果冰 (Taiwanese Mango & Pineapple Shaved Ice)
      return `
        <g>
          <circle cx="0" cy="0" r="10.8" fill="#ffffff" stroke="#090d1a" stroke-width="1.6" />
          <!-- Pineapple leaf crown -->
          <path d="M -3.5 -5.8 L -5.4 -9.0 L -1.2 -6.8 L 0.5 -9.5 L 2.2 -6.8 L 5.6 -8.8 L 3.8 -5.6 Z" fill="#16a34a" stroke="#090d1a" stroke-width="0.9" stroke-linejoin="round" />
          <!-- Shaved ice dome with mango cubes -->
          <path d="M -7.4 1.6 Q -6.8 -6.4, 0 -6.4 Q 6.8 -6.4, 7.4 1.6 Z" fill="#fef08a" stroke="#090d1a" stroke-width="1.2" />
          <rect x="-4.4" y="-3.2" width="3.0" height="2.8" rx="0.6" fill="#f97316" stroke="#090d1a" stroke-width="0.7" />
          <rect x="-0.4" y="-4.6" width="3.0" height="2.8" rx="0.6" fill="#fb923c" stroke="#090d1a" stroke-width="0.7" />
          <rect x="2.2" y="-2.2" width="3.0" height="2.6" rx="0.6" fill="#f59e0b" stroke="#090d1a" stroke-width="0.7" />
          <!-- Classic blue-striped shaved ice bowl -->
          <path d="M -8.0 1.4 L 8.0 1.4 L 5.4 7.4 L -5.4 7.4 Z" fill="#38bdf8" stroke="#090d1a" stroke-width="1.3" stroke-linejoin="round" />
          <line x1="-6.4" y1="3.8" x2="6.4" y2="3.8" stroke="#ffffff" stroke-width="1.2" />
        </g>
      `;

    default:
      return '';
  }
}

/** Standalone SVG badge for Garage sticker selector cards & slot pills. */
export function renderStickerBadgeSvg(stickerId: StickerId, size = 34): string {
  if (stickerId === 'none') {
    return `
      <svg width="${size}" height="${size}" viewBox="-13 -13 26 26" aria-hidden="true">
        <circle cx="0" cy="0" r="10.2" fill="#f1f5f9" stroke="#64748b" stroke-width="1.6" stroke-dasharray="3 2" />
        <line x1="-5" y1="-5" x2="5" y2="5" stroke="#94a3b8" stroke-width="2" stroke-linecap="round" />
      </svg>
    `;
  }
  return `
    <svg width="${size}" height="${size}" viewBox="-13 -13 26 26" aria-hidden="true">
      ${renderStickerSvgInner(stickerId)}
    </svg>
  `;
}

/**
 * Generates an SVG <pattern> or gradient overlay layer for the selected frame paint pattern,
 * clipped cleanly inside the bike frame tubes in `buildCelRoadBikeSvg`.
 */
export function buildBikePatternDefsSvg(
  idPrefix: string,
  patternId: PaintPatternId,
  primaryHex: string,
  secondaryHex: string,
  highlightHex: string,
  rimHex: string,
): string {
  if (patternId === 'solid') return '';

  if (patternId === 'racing_stripes') {
    return `
      <pattern id="${idPrefix}-pat-stripes" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(-34)">
        <rect width="22" height="22" fill="transparent" />
        <rect x="0" y="0" width="6.5" height="22" fill="${highlightHex}" opacity="0.82" />
        <rect x="8.5" y="0" width="3.0" height="22" fill="${rimHex}" opacity="0.92" />
        <rect x="13" y="0" width="1.6" height="22" fill="#090d1a" opacity="0.55" />
      </pattern>
    `;
  }

  if (patternId === 'aero_gradient') {
    return `
      <linearGradient id="${idPrefix}-pat-aero" x1="0%" y1="15%" x2="100%" y2="85%">
        <stop offset="0%" stop-color="${rimHex}" stop-opacity="0.95" />
        <stop offset="32%" stop-color="${highlightHex}" stop-opacity="0.72" />
        <stop offset="68%" stop-color="${primaryHex}" stop-opacity="0.18" />
        <stop offset="100%" stop-color="${secondaryHex}" stop-opacity="0.88" />
      </linearGradient>
    `;
  }

  if (patternId === 'mountain_contour') {
    return `
      <pattern id="${idPrefix}-pat-contour" width="26" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(-14)">
        <path d="M 0 14 Q 6 6, 13 11 T 26 8" fill="none" stroke="${highlightHex}" stroke-width="1.6" opacity="0.88" />
        <path d="M 0 8 Q 7 1, 14 6 T 26 3" fill="none" stroke="${rimHex}" stroke-width="1.3" opacity="0.85" />
        <path d="M 0 17 Q 8 12, 16 16 T 26 14" fill="none" stroke="#090d1a" stroke-width="1.0" opacity="0.42" />
      </pattern>
    `;
  }

  // ocean_wave: 台灣浪花幾何
  return `
    <pattern id="${idPrefix}-pat-wave" width="20" height="16" patternUnits="userSpaceOnUse">
      <path d="M 0 10 Q 5 2, 10 10 T 20 10" fill="none" stroke="${highlightHex}" stroke-width="2.1" opacity="0.9" />
      <path d="M 0 15 Q 5 7, 10 15 T 20 15" fill="none" stroke="${rimHex}" stroke-width="1.8" opacity="0.86" />
      <circle cx="5" cy="7.5" r="1.3" fill="${highlightHex}" opacity="0.85" />
      <circle cx="15" cy="12.5" r="1.2" fill="#090d1a" opacity="0.35" />
    </pattern>
  `;
}

export function getPatternFillRef(idPrefix: string, patternId: PaintPatternId): string | null {
  switch (patternId) {
    case 'racing_stripes':
      return `url(#${idPrefix}-pat-stripes)`;
    case 'aero_gradient':
      return `url(#${idPrefix}-pat-aero)`;
    case 'mountain_contour':
      return `url(#${idPrefix}-pat-contour)`;
    case 'ocean_wave':
      return `url(#${idPrefix}-pat-wave)`;
    default:
      return null;
  }
}

/** Mini preview swatch SVG for the Garage Paint Pattern cards. */
export function renderPatternSwatchSvg(
  patternId: PaintPatternId,
  color: PaintColorDef,
  finishId: PaintFinishId,
): string {
  const uid = `sw_${patternId}`;
  const baseFill =
    finishId === 'chameleon'
      ? `url(#${uid}-cham)`
      : `url(#${uid}-base)`;
  const patDefs = buildBikePatternDefsSvg(
    uid,
    patternId,
    color.primaryHex,
    color.secondaryHex,
    color.highlightHex,
    color.rimHex,
  );
  const patFill = getPatternFillRef(uid, patternId);

  return `
    <svg width="56" height="28" viewBox="0 0 56 28" aria-hidden="true" style="border-radius:8px;border:2px solid #0f172a;display:block;">
      <defs>
        <linearGradient id="${uid}-base" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${color.highlightHex}" />
          <stop offset="35%" stop-color="${color.primaryHex}" />
          <stop offset="100%" stop-color="${color.secondaryHex}" />
        </linearGradient>
        <linearGradient id="${uid}-cham" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#22d3ee" />
          <stop offset="50%" stop-color="#a855f7" />
          <stop offset="100%" stop-color="#facc15" />
        </linearGradient>
        ${patDefs}
      </defs>
      <rect width="56" height="28" fill="${baseFill}" />
      ${patFill ? `<rect width="56" height="28" fill="${patFill}" />` : ''}
      <line x1="4" y1="5" x2="52" y2="5" stroke="rgba(255,255,255,0.55)" stroke-width="2" stroke-linecap="round" />
    </svg>
  `;
}

/**
 * Renders the equipped stickers onto the side-view road bike SVG (viewBox 0 0 280 158).
 * Slots:
 *  - top_tube: centered along Top Tube (~145, 45.5, slight -4deg tilt)
 *  - down_tube: centered along Down Tube (~154, 77, -36deg tilt along tube)
 *  - seat_tube: centered along Seat Tube (~115, 74, 15deg tilt)
 */
export function renderBikeSvgStickers(
  stickers: BikeStickersConfig | undefined,
  compact = false,
): string {
  if (!stickers) return '';

  const slotAnchors: Record<StickerSlotId, { x: number; y: number; rot: number; baseScale: number }> = {
    top_tube: { x: 145, y: 45.5, rot: -4, baseScale: compact ? 0.66 : 0.78 },
    down_tube: { x: 154, y: 76.5, rot: -35, baseScale: compact ? 0.72 : 0.88 },
    seat_tube: { x: 115.2, y: 73.5, rot: 14, baseScale: compact ? 0.62 : 0.72 },
  };

  const sizeMult: Record<'sm' | 'md' | 'lg', number> = {
    sm: 0.78,
    md: 1.0,
    lg: 1.24,
  };

  const parts: string[] = [];
  (['top_tube', 'down_tube', 'seat_tube'] as StickerSlotId[]).forEach((slot) => {
    const cfg = stickers[slot];
    if (!cfg || cfg.stickerId === 'none') return;
    const anchor = slotAnchors[slot];
    const s = anchor.baseScale * (sizeMult[cfg.scale] ?? 1.0);
    const sx = cfg.flipX ? -s : s;
    parts.push(`
      <g class="bike-sticker-decal" data-slot="${slot}" transform="translate(${anchor.x.toFixed(1)}, ${anchor.y.toFixed(1)}) rotate(${anchor.rot}) scale(${sx.toFixed(3)}, ${s.toFixed(3)})">
        ${renderStickerSvgInner(cfg.stickerId)}
      </g>
    `);
  });

  return parts.join('');
}

/**
 * Canvas 2D renderer for Taiwanese local-themed stickers on the in-game rear-view bike frame.
 * Draws crisp die-cut vinyl decals scaled to `radius` px.
 */
export function drawStickerCanvas(
  ctx: CanvasRenderingContext2D,
  stickerId: StickerId,
  x: number,
  y: number,
  radius: number,
  flipX = false,
): void {
  if (stickerId === 'none' || radius < 2.2) return;
  const s = radius / 11;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flipX ? -s : s, s);

  // Crisp white vinyl die-cut backing
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#090d1a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 10.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (stickerId === 'tw_bear') {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(-6, -6, 3.2, 0, Math.PI * 2);
    ctx.arc(6, -6, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 0.2, 7.6, 7.0, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.ellipse(0, 1.8, 3.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-2.8, -1.2, 1.1, 0, Math.PI * 2);
    ctx.arc(2.8, -1.2, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, 5.2);
    ctx.lineTo(0, 8.4);
    ctx.lineTo(4, 5.2);
    ctx.stroke();
  } else if (stickerId === 'boba_tea') {
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(-0.8, -9.5, 2.8, 6.2);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(-5.5, -4);
    ctx.lineTo(5.5, -4);
    ctx.lineTo(4.0, 7.6);
    ctx.lineTo(-4.0, 7.6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-6.4, -5.2, 12.8, 2.2);
    ctx.fillStyle = '#1c1917';
    for (const [px, py] of [[-2.2, 5.4], [0.2, 6.0], [2.4, 5.2], [-1, 3.6], [1.5, 3.4]]) {
      ctx.beginPath();
      ctx.arc(px, py, 1.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (stickerId === 'slippers') {
    ctx.rotate(-0.3);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8.4, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(-2.4, -4.6, 4.8, 9.2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -3.5);
    ctx.lineTo(0, 3.5);
    ctx.stroke();
  } else if (stickerId === 'tw_island') {
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#090d1a';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(1.6, -8.2);
    ctx.quadraticCurveTo(6.0, -3.5, 4.8, 0.5);
    ctx.quadraticCurveTo(3.2, 5.5, 0.2, 8.4);
    ctx.quadraticCurveTo(-4.4, 5.0, -4.4, 0.2);
    ctx.quadraticCurveTo(-4.0, -5.2, 1.6, -8.2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffd426';
    ctx.beginPath();
    ctx.arc(-0.3, -0.3, 1.9, 0, Math.PI * 2);
    ctx.fill();
  } else if (stickerId === 'route_139') {
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(-7.5, -6.8, 15, 13.6);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(-7.5, -6.8, 15, 4.2);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('139', 0, 2.2);
  } else if (stickerId === 'wuling_badge') {
    ctx.fillStyle = '#4f46e5';
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.moveTo(-6, 3);
    ctx.lineTo(-1, -4.5);
    ctx.lineTo(2.5, 0.5);
    ctx.lineTo(5.8, 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-5.2, 4.2, 10.4, 2.2);
  } else if (stickerId === 'pingan_charm') {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-6.4, -6.8, 12.8, 13.6);
    ctx.strokeStyle = '#ffd426';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-4.6, -4.8, 9.2, 9.6);
    ctx.fillStyle = '#fde047';
    ctx.font = '900 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('安', 0, 0.6);
  } else if (stickerId === 'mango_ice') {
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.moveTo(-4, -5);
    ctx.lineTo(0, -9);
    ctx.lineTo(4, -5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 1, 6.8, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.fillRect(-3.6, -3.2, 2.8, 2.6);
    ctx.fillRect(0.6, -3.8, 2.8, 2.6);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(-7.2, 1.2);
    ctx.lineTo(7.2, 1.2);
    ctx.lineTo(4.8, 6.8);
    ctx.lineTo(-4.8, 6.8);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}
