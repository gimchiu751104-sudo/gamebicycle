export interface MedalStyleMeta {
  routeId: string;
  designTag: string;
  ribbonPrimary: string;
  ribbonAccent: string;
  rimOuter: string;
  rimInner: string;
  faceTop: string;
  faceBot: string;
}

export const MEDAL_STYLES: Record<string, MedalStyleMeta> = {
  wuling_west: {
    routeId: 'wuling_west',
    designTag: '武嶺 3275m 攻頂八角章',
    ribbonPrimary: '#1d4ed8',
    ribbonAccent: '#fde047',
    rimOuter: '#f59e0b',
    rimInner: '#fef08a',
    faceTop: '#0ea5e9',
    faceBot: '#1e3a8a',
  },
  sun_moon_lake: {
    routeId: 'sun_moon_lake',
    designTag: '日月水波古塔環湖章',
    ribbonPrimary: '#0891b2',
    ribbonAccent: '#fef08a',
    rimOuter: '#d97706',
    rimInner: '#fde68a',
    faceTop: '#38bdf8',
    faceBot: '#0f766e',
  },
  route_139: {
    routeId: 'route_139',
    designTag: '綠色隧道鳳山寺桂冠章',
    ribbonPrimary: '#15803d',
    ribbonAccent: '#f97316',
    rimOuter: '#ca8a04',
    rimInner: '#fef08a',
    faceTop: '#22c55e',
    faceBot: '#14532d',
  },
  fengguizui: {
    routeId: 'fengguizui',
    designTag: '髮夾彎涼亭爬坡盾章',
    ribbonPrimary: '#dc2626',
    ribbonAccent: '#fde047',
    rimOuter: '#d97706',
    rimInner: '#fed7aa',
    faceTop: '#f97316',
    faceBot: '#7c2d12',
  },
  north_coast: {
    routeId: 'north_coast',
    designTag: '北海岸燈塔海浪風車章',
    ribbonPrimary: '#0284c7',
    ribbonAccent: '#f8fafc',
    rimOuter: '#0284c7',
    rimInner: '#bae6fd',
    faceTop: '#38bdf8',
    faceBot: '#1e40af',
  },
  zhongliao_mountain: {
    routeId: 'zhongliao_mountain',
    designTag: '月世界蓮花亭六角勇腳章',
    ribbonPrimary: '#ea580c',
    ribbonAccent: '#22c55e',
    rimOuter: '#d97706',
    rimInner: '#fde68a',
    faceTop: '#f59e0b',
    faceBot: '#78350f',
  },
  provincial_17: {
    routeId: 'provincial_17',
    designTag: '台17海線風車夕陽破風章',
    ribbonPrimary: '#0ea5e9',
    ribbonAccent: '#fb923c',
    rimOuter: '#ea580c',
    rimInner: '#fed7aa',
    faceTop: '#fb923c',
    faceBot: '#0369a1',
  },
  changhua_100k: {
    routeId: 'changhua_100k',
    designTag: '年度榮耀・百K皇家盾牌章',
    ribbonPrimary: '#b91c1c',
    ribbonAccent: '#ffd426',
    rimOuter: '#eab308',
    rimInner: '#fffbeb',
    faceTop: '#dc2626',
    faceBot: '#7f1d1d',
  },
  taipei_kaohsiung_360: {
    routeId: 'taipei_kaohsiung_360',
    designTag: '年度榮耀・夜騎閃電360章',
    ribbonPrimary: '#312e81',
    ribbonAccent: '#facc15',
    rimOuter: '#f59e0b',
    rimInner: '#fef08a',
    faceTop: '#1e1b4b',
    faceBot: '#0f172a',
  },
  four_extremes_620: {
    routeId: 'four_extremes_620',
    designTag: '年度傳奇・四極點燈塔羅盤星章',
    ribbonPrimary: '#6d28d9',
    ribbonAccent: '#ffd426',
    rimOuter: '#fbbf24',
    rimInner: '#fffbeb',
    faceTop: '#4c1d95',
    faceBot: '#0f172a',
  },
};

export function getMedalStyleMeta(routeId: string): MedalStyleMeta {
  return (
    MEDAL_STYLES[routeId] ?? {
      routeId,
      designTag: '台灣單車完賽紀念章',
      ribbonPrimary: '#2563eb',
      ribbonAccent: '#ffd426',
      rimOuter: '#eab308',
      rimInner: '#fef08a',
      faceTop: '#3b82f6',
      faceBot: '#1e3a8a',
    }
  );
}

/**
 * Generates a bespoke, jewel-like vector SVG medal unique to each Taiwan cycling route & annual event.
 */
export function renderCustomMedalSvg(routeId: string, unlocked: boolean, sizePx = 64): string {
  const meta = getMedalStyleMeta(routeId);
  const uid = `m_${routeId.replace(/[^a-z0-9]/gi, '')}_${unlocked ? 'u' : 'l'}_${sizePx}`;

  const rimOuter = unlocked ? meta.rimOuter : '#64748b';
  const rimInner = unlocked ? meta.rimInner : '#cbd5e1';
  const faceTop = unlocked ? meta.faceTop : '#475569';
  const faceBot = unlocked ? meta.faceBot : '#1e293b';
  const rib1 = unlocked ? meta.ribbonPrimary : '#64748b';
  const rib2 = unlocked ? meta.ribbonAccent : '#94a3b8';

  // Unique outer medal silhouette per route/event!
  let bodyShape = `<circle cx="50" cy="60" r="32" fill="url(#${uid}_rim)" stroke="#0f172a" stroke-width="3.2"/>
    <circle cx="50" cy="60" r="25.5" fill="url(#${uid}_face)" stroke="#0f172a" stroke-width="2"/>`;

  if (routeId === 'wuling_west') {
    // Octagonal Alpine Summit Plaque
    bodyShape = `<polygon points="36,28 64,28 82,46 82,74 64,92 36,92 18,74 18,46" fill="url(#${uid}_rim)" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/>
      <polygon points="39,34 61,34 76,49 76,71 61,86 39,86 24,71 24,49" fill="url(#${uid}_face)" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>`;
  } else if (routeId === 'changhua_100k') {
    // Royal Champion Shield
    bodyShape = `<path d="M22,30 L78,30 L78,61 Q78,82 50,94 Q22,82 22,61 Z" fill="url(#${uid}_rim)" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/>
      <path d="M28,36 L72,36 L72,60 Q72,77 50,87 Q28,77 28,60 Z" fill="url(#${uid}_face)" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>`;
  } else if (routeId === 'four_extremes_620') {
    // Grand 4-Point Compass Star + Halo Ring
    bodyShape = `<circle cx="50" cy="60" r="30" fill="url(#${uid}_rim)" stroke="#0f172a" stroke-width="3"/>
      <polygon points="50,22 58,49 86,60 58,71 50,96 42,71 14,60 42,49" fill="url(#${uid}_rim)" stroke="#0f172a" stroke-width="2.6" stroke-linejoin="round"/>
      <circle cx="50" cy="60" r="22" fill="url(#${uid}_face)" stroke="#0f172a" stroke-width="2"/>`;
  } else if (routeId === 'fengguizui' || routeId === 'provincial_17') {
    // Aerodynamic Crest Pentagon
    bodyShape = `<polygon points="50,26 82,45 72,88 28,88 18,45" fill="url(#${uid}_rim)" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/>
      <polygon points="50,33 75,48 67,82 33,82 25,48" fill="url(#${uid}_face)" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>`;
  } else if (routeId === 'zhongliao_mountain') {
    // Sunburst Hexagon
    bodyShape = `<polygon points="50,26 79,43 79,77 50,94 21,77 21,43" fill="url(#${uid}_rim)" stroke="#0f172a" stroke-width="3.2" stroke-linejoin="round"/>
      <polygon points="50,33 72,46 72,74 50,87 28,74 28,46" fill="url(#${uid}_face)" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>`;
  }

  // Unique center emblem artwork per route/event!
  let emblem = '';
  const ink = unlocked ? '#fffbeb' : '#94a3b8';
  const gold = unlocked ? '#ffd426' : '#cbd5e1';

  if (routeId === 'wuling_west') {
    // Snow-capped Alpine Peaks + Wuling Summit Arch + 3275m
    emblem = `
      <polygon points="27,71 44,44 57,62 65,50 74,71" fill="${unlocked ? '#e0f2fe' : '#64748b'}" stroke="#0f172a" stroke-width="1.6"/>
      <polygon points="44,44 39,52 44,50 49,53" fill="#ffffff"/>
      <rect x="38" y="61" width="24" height="5" rx="1.5" fill="${gold}" stroke="#0f172a" stroke-width="1.4"/>
      <rect x="41" y="66" width="3.5" height="8" fill="${unlocked ? '#b45309' : '#64748b'}"/>
      <rect x="55.5" y="66" width="3.5" height="8" fill="${unlocked ? '#b45309' : '#64748b'}"/>
      <text x="50" y="82" text-anchor="middle" font-size="9.5" font-weight="900" fill="${gold}">3275m</text>
    `;
  } else if (routeId === 'sun_moon_lake') {
    // Sun + Crescent Moon + Pagoda + Shimmering Lake Waves
    emblem = `
      <circle cx="39" cy="48" r="6" fill="${gold}"/>
      <path d="M62,43 A6,6 0 1,0 62,54 A4.5,4.5 0 1,1 62,43 Z" fill="${ink}"/>
      <polygon points="50,45 44,55 56,55" fill="${unlocked ? '#ef4444' : '#94a3b8'}" stroke="#0f172a" stroke-width="1.2"/>
      <rect x="46" y="55" width="8" height="10" fill="${ink}" stroke="#0f172a" stroke-width="1.2"/>
      <path d="M28,70 Q36,64 44,70 T60,70 T72,70" fill="none" stroke="${unlocked ? '#bae6fd' : '#94a3b8'}" stroke-width="3" stroke-linecap="round"/>
      <path d="M32,76 Q41,71 50,76 T68,76" fill="none" stroke="${gold}" stroke-width="2.4" stroke-linecap="round"/>
    `;
  } else if (routeId === 'route_139') {
    // Green Tunnel Arch + Phoenix Temple Roof + 139 Badge
    emblem = `
      <path d="M30,68 A20,20 0 0,1 70,68" fill="none" stroke="${unlocked ? '#86efac' : '#94a3b8'}" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M36,56 Q50,45 64,56 L60,59 L40,59 Z" fill="${unlocked ? '#f97316' : '#94a3b8'}" stroke="#0f172a" stroke-width="1.3"/>
      <rect x="37" y="61" width="26" height="15" rx="4" fill="#ffffff" stroke="#0f172a" stroke-width="1.8"/>
      <text x="50" y="72.5" text-anchor="middle" font-size="11.5" font-weight="900" fill="#0f172a">139</text>
    `;
  } else if (routeId === 'fengguizui') {
    // Hairpin Switchback Climb + Lookout Pavilion
    emblem = `
      <path d="M35,48 L50,38 L65,48 Z" fill="${gold}" stroke="#0f172a" stroke-width="1.5"/>
      <rect x="41" y="48" width="18" height="7" fill="${ink}" stroke="#0f172a" stroke-width="1.2"/>
      <path d="M33,77 C58,74 58,66 44,64 C32,62 42,57 52,55" fill="none" stroke="${gold}" stroke-width="3.6" stroke-linecap="round"/>
      <text x="50" y="79" text-anchor="middle" font-size="8.5" font-weight="900" fill="${ink}">8.1%</text>
    `;
  } else if (routeId === 'north_coast') {
    // Coastal Lighthouse + Sea Wave + Spinning Wind Turbine
    emblem = `
      <polygon points="39,69 43,45 49,45 53,69" fill="#ffffff" stroke="#0f172a" stroke-width="1.5"/>
      <rect x="42" y="42" width="8" height="4" fill="${unlocked ? '#ef4444' : '#94a3b8'}"/>
      <polygon points="50,44 71,38 71,50" fill="${unlocked ? 'rgba(254,240,138,0.65)' : 'rgba(148,163,184,0.3)'}"/>
      <line x1="64" y1="68" x2="64" y2="54" stroke="${ink}" stroke-width="2"/>
      <circle cx="64" cy="54" r="2.2" fill="${gold}"/>
      <path d="M28,72 Q39,66 50,72 T72,72" fill="none" stroke="${unlocked ? '#bae6fd' : '#94a3b8'}" stroke-width="3.2" stroke-linecap="round"/>
    `;
  } else if (routeId === 'zhongliao_mountain') {
    // Moon World Badlands Peaks + Lotus Pavilion
    emblem = `
      <polygon points="29,72 39,50 48,66 58,46 71,72" fill="${unlocked ? '#fde68a' : '#64748b'}" stroke="#0f172a" stroke-width="1.5"/>
      <path d="M40,54 Q50,43 60,54 Z" fill="${unlocked ? '#22c55e' : '#94a3b8'}" stroke="#0f172a" stroke-width="1.3"/>
      <text x="50" y="81" text-anchor="middle" font-size="9" font-weight="900" fill="${gold}">中寮</text>
    `;
  } else if (routeId === 'provincial_17') {
    // Coastal Wind Turbine + Sunset Horizon + Aero Speed Streaks
    emblem = `
      <circle cx="50" cy="58" r="11" fill="${unlocked ? '#fde047' : '#94a3b8'}"/>
      <line x1="50" y1="76" x2="50" y2="54" stroke="#0f172a" stroke-width="2.4"/>
      <path d="M50,54 L38,44 M50,54 L63,46 M50,54 L52,67" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
      <text x="50" y="79" text-anchor="middle" font-size="9.5" font-weight="900" fill="${ink}">台17</text>
    `;
  } else if (routeId === 'changhua_100k') {
    // Annual Shield: Golden Laurel Wings + 100K
    emblem = `
      <circle cx="50" cy="55" r="14" fill="none" stroke="${gold}" stroke-width="2.2" stroke-dasharray="4 3"/>
      <text x="50" y="60" text-anchor="middle" font-size="14" font-weight="900" fill="${gold}" stroke="#0f172a" stroke-width="0.6">100K</text>
      <path d="M35,72 Q50,80 65,72" fill="none" stroke="${gold}" stroke-width="3" stroke-linecap="round"/>
    `;
  } else if (routeId === 'taipei_kaohsiung_360') {
    // Annual Night Ride: Crescent Moon + Blazing Lightning Bolt + 360
    emblem = `
      <path d="M36,43 A7,7 0 1,0 36,55 A5.5,5.5 0 1,1 36,43 Z" fill="${gold}"/>
      <polygon points="56,37 45,56 54,56 46,75 64,51 54,51" fill="${gold}" stroke="#0f172a" stroke-width="1.4" stroke-linejoin="round"/>
      <text x="50" y="80" text-anchor="middle" font-size="11.5" font-weight="900" fill="${ink}">360</text>
    `;
  } else if (routeId === 'four_extremes_620') {
    // Annual 4-Lighthouse Compass Star + 620
    emblem = `
      <circle cx="50" cy="42" r="2.6" fill="${gold}"/>
      <circle cx="68" cy="60" r="2.6" fill="${gold}"/>
      <circle cx="50" cy="78" r="2.6" fill="${gold}"/>
      <circle cx="32" cy="60" r="2.6" fill="${gold}"/>
      <text x="50" y="64" text-anchor="middle" font-size="13.5" font-weight="900" fill="${gold}" stroke="#0f172a" stroke-width="0.5">620</text>
    `;
  }

  const shine = unlocked
    ? `<path d="M30,44 L44,36 L36,78 L26,74 Z" fill="rgba(255,255,255,0.22)"/>`
    : `<circle cx="72" cy="78" r="11" fill="#0f172a" stroke="#94a3b8" stroke-width="2"/>
       <text x="72" y="82" text-anchor="middle" font-size="11">🔒</text>`;

  return `
    <svg width="${sizePx}" height="${sizePx}" viewBox="0 0 100 100" aria-hidden="true" style="display:inline-block;vertical-align:middle;flex-shrink:0;filter:${unlocked ? 'drop-shadow(0 3px 5px rgba(15,23,42,0.34))' : 'grayscale(0.75) opacity(0.75)'};">
      <defs>
        <linearGradient id="${uid}_rim" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${rimInner}"/>
          <stop offset="50%" stop-color="${rimOuter}"/>
          <stop offset="100%" stop-color="${unlocked ? '#92400e' : '#334155'}"/>
        </linearGradient>
        <linearGradient id="${uid}_face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${faceTop}"/>
          <stop offset="100%" stop-color="${faceBot}"/>
        </linearGradient>
      </defs>
      <!-- V-shaped Award Ribbon -->
      <polygon points="28,4 44,4 50,30 37,30" fill="${rib1}" stroke="#0f172a" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="72,4 56,4 50,30 63,30" fill="${rib1}" stroke="#0f172a" stroke-width="2.4" stroke-linejoin="round"/>
      <polygon points="35,4 40,4 46,28 41,28" fill="${rib2}"/>
      <polygon points="65,4 60,4 54,28 59,28" fill="${rib2}"/>
      ${bodyShape}
      ${emblem}
      ${shine}
    </svg>
  `;
}
