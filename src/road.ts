import { CHARACTERS, NPC_RIVAL_NAMES } from './data';
import { TUNING_CONFIG, createPhysiologyState } from './physics';
import type {
  CharacterId,
  MinimapPoint,
  NpcEntity,
  NpcPersonality,
  NpcTier,
  PickupKind,
  RoadItem,
  RoadSegment,
  RouteDef,
  TrackSegmentSpan,
} from './types';

export const SEGMENT_LENGTH = 200;
export const ROAD_WIDTH = 2000;
export const RUMBLE_LENGTH = 3;
export const ROAD_SEGS_PER_KM = 2880;

export interface BuiltRoad {
  segments: RoadSegment[];
  segmentSpans: TrackSegmentSpan[];
  items: RoadItem[];
  npcs: NpcEntity[];
  minimapPoints: MinimapPoint[];
  trackLength: number;
  lapLength: number;
  totalLaps: number;
  isLapLoop: boolean;
  stormStartZ: number;
  stormEndZ: number;
}

function easeInOut(a: number, b: number, pct: number): number {
  return a + (b - a) * (-Math.cos(pct * Math.PI) / 2 + 0.5);
}

// Deterministic seeded PRNG so routes feel crafted and reproducible
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function buildRoadForRoute(
  route: RouteDef,
  playerCharId: CharacterId = 'zhan',
  lapCount?: number,
): BuiltRoad {
  const rng = mulberry32(hashString(route.id) ^ 0x9e3779b9);
  const segments: RoadSegment[] = [];
  const isLapLoop = Boolean(route.isLapMode);
  const totalLaps = isLapLoop ? Math.max(1, Math.min(3, lapCount ?? route.defaultLaps ?? 1)) : 1;

  // Build exact per-lap TrackSegmentSpan layout from route.segments
  const orderedSpecs = [...route.segments].sort((a, b) => a.order - b.order);
  const perLapCounts = orderedSpecs.map((spec) =>
    Math.max(180, Math.round(spec.distance_km * ROAD_SEGS_PER_KM)),
  );
  const lapSegs = perLapCounts.reduce((acc, n) => acc + n, 0);
  const finishIndex = lapSegs * totalLaps;
  const totalSegs = finishIndex + 26;
  const style = route.sceneryStyle;

  const segmentSpans: TrackSegmentSpan[] = [];
  for (let lap = 0; lap < totalLaps; lap++) {
    let segCursor = lap * lapSegs;
    for (let sIdx = 0; sIdx < orderedSpecs.length; sIdx++) {
      const spec = orderedSpecs[sIdx];
      const len = perLapCounts[sIdx];
      const startIndex = segCursor;
      const endIndex = segCursor + len;
      segmentSpans.push({
        spec,
        lapIndex: lap,
        startIndex,
        endIndex,
        startZ: startIndex * SEGMENT_LENGTH,
        endZ: endIndex * SEGMENT_LENGTH,
        startPct: startIndex / Math.max(1, finishIndex),
        endPct: endIndex / Math.max(1, finishIndex),
      });
      segCursor = endIndex;
    }
  }

  // Lookup helper: map any road segment index to its TrackSegmentSpan
  const spanForIndex = (idx: number): TrackSegmentSpan => {
    for (let i = 0; i < segmentSpans.length; i++) {
      const sp = segmentSpans[i];
      if (idx >= sp.startIndex && idx < sp.endIndex) return sp;
    }
    return segmentSpans[segmentSpans.length - 1];
  };

  // 1. Build curve profile directly from each TrackSegmentSpec's `curve` (-1.0 left ~ 0 straight ~ +1.0 right)
  const curves = new Float32Array(totalSegs);
  for (const span of segmentSpans) {
    const rawCurve = span.spec.curve;
    const spanLen = span.endIndex - span.startIndex;
    if (Math.abs(rawCurve) < 0.04) {
      // Straightaway segment (curve === 0.0)
      continue;
    }
    const domDir = rawCurve >= 0 ? 1 : -1;
    const baseMag = Math.abs(rawCurve) * 4.8;
    const allowSBends = Math.abs(rawCurve) >= 0.45;
    let cursor = span.startIndex + (span.startIndex === 0 ? 14 : 0);
    let bendIdx = 0;

    while (cursor < span.endIndex - 12) {
      const remaining = span.endIndex - cursor;
      const sectionLen = Math.min(
        remaining,
        Math.max(26, Math.min(82, Math.floor(spanLen / (allowSBends ? 10 : 6)) + Math.floor(rng() * 24))),
      );
      const isBriefStraight = !allowSBends && rng() < 0.14;
      // Preserve net curve sign from spec while adding authentic alternating hairpins/S-bends on winding climbs
      const dir = allowSBends && bendIdx % 3 === 1 ? -domDir : domDir;
      const magScale = allowSBends && bendIdx % 3 === 1 ? 0.62 : 0.85 + rng() * 0.3;
      const targetCurve = isBriefStraight ? 0 : dir * baseMag * magScale;

      const enter = Math.floor(sectionLen * 0.24);
      const hold = Math.floor(sectionLen * 0.52);
      const leave = sectionLen - enter - hold;
      for (let i = 0; i < sectionLen && cursor + i < finishIndex; i++) {
        let c = 0;
        if (i < enter) {
          c = easeInOut(0, targetCurve, i / Math.max(1, enter));
        } else if (i < enter + hold) {
          c = targetCurve;
        } else {
          c = easeInOut(targetCurve, 0, (i - enter - hold) / Math.max(1, leave));
        }
        curves[cursor + i] = c;
      }
      cursor += sectionLen;
      bendIdx++;
    }
  }

  // 2. Build elevation profile directly from each TrackSegmentSpec's `slope_pct`
  const heights = new Float32Array(totalSegs + 1);
  let currentY = 0;
  const gradeScale = Math.max(0.1, TUNING_CONFIG.gradePhysicsScale);
  const blendLen = 28;

  for (let i = 0; i < totalSegs; i++) {
    const span = spanForIndex(i);
    const spanIdx = segmentSpans.indexOf(span);
    const localOffset = i - span.startIndex;
    const spanLen = Math.max(1, span.endIndex - span.startIndex);
    const localPct = Math.max(0, Math.min(1, localOffset / spanLen));

    let baseSlopePct = span.spec.slope_pct;
    if (localOffset < blendLen && spanIdx > 0) {
      const prevSlope = segmentSpans[spanIdx - 1].spec.slope_pct;
      baseSlopePct = easeInOut(prevSlope, span.spec.slope_pct, localOffset / blendLen);
    }

    // Subtle zero-mean road undulation so the segment average matches `slope_pct` accurately
    const rippleAmp = Math.abs(baseSlopePct) < 1.0 ? 0.25 : 0.55;
    const targetRealGradePct =
      i >= finishIndex ? 0 : baseSlopePct + Math.sin(localPct * Math.PI * 6) * rippleAmp;

    // Convert target real grade % to raw segment dy (realGrade = rawGrade * gradePhysicsScale)
    const rawGradePct = targetRealGradePct / gradeScale;
    currentY += (rawGradePct / 100) * SEGMENT_LENGTH;
    heights[i + 1] = currentY;
  }

  // Country bridge intervals for 高雄中寮山
  const bridge1Start = Math.floor(finishIndex * 0.31);
  const bridge1End = bridge1Start + 18;
  const bridge2Start = Math.floor(finishIndex * 0.67);
  const bridge2End = bridge2Start + 18;

  // 3. Route-specific landmark signs, lighthouses & supply stations placed at segment boundaries & events
  const landmarkMap = new Map<number, RoadSegment['props'][number]>();
  const eventSupplyIndices: number[] = [];

  const setPropAt = (
    idx: number,
    prop: RoadSegment['props'][number],
  ) => {
    const clamped = Math.max(14, Math.min(finishIndex - 14, idx));
    landmarkMap.set(clamped, prop);
  };

  for (const span of segmentSpans) {
    const segStart = span.startIndex === 0 ? 18 : span.startIndex + 6;
    const slopeStr = `${span.spec.slope_pct >= 0 ? '+' : ''}${span.spec.slope_pct.toFixed(1)}%`;
    const windStr =
      span.spec.wind_mps < -0.1
        ? `順風 ${span.spec.wind_mps.toFixed(1)}m/s`
        : span.spec.wind_mps > 0.1
          ? `逆風 +${span.spec.wind_mps.toFixed(1)}m/s`
          : '無風';
    const subMeta = `第${span.spec.order}段・坡 ${slopeStr}・${windStr}`;

    if (span.spec.event === 'aid_station' || span.spec.event === 'last_aid_station') {
      const spIdx = Math.floor(span.startIndex + (span.endIndex - span.startIndex) * 0.22);
      setPropAt(spIdx, {
        kind: 'supply_station',
        side: 1,
        offset: 1.38,
        label: span.spec.label,
        subLabel: span.spec.event === 'last_aid_station' ? '最後補給點・補滿水與膠' : '補給站・水壺/香蕉/能量膠',
      });
      eventSupplyIndices.push(spIdx);
    } else if (span.spec.event === 'aid_station_1_2' || span.spec.event === 'aid_station_3_4') {
      const s1 = Math.floor(span.startIndex + (span.endIndex - span.startIndex) * 0.28);
      const s2 = Math.floor(span.startIndex + (span.endIndex - span.startIndex) * 0.72);
      const numBase = span.spec.event === 'aid_station_1_2' ? 1 : 3;
      setPropAt(s1, {
        kind: 'supply_station',
        side: 1,
        offset: 1.38,
        label: `補給站 #${numBase}・${span.spec.label}`,
        subLabel: '免費水壺・香蕉・能量膠',
      });
      setPropAt(s2, {
        kind: 'supply_station',
        side: 1,
        offset: 1.38,
        label: `補給站 #${numBase + 1}・${span.spec.label}`,
        subLabel: '免費水壺・香蕉・能量膠',
      });
      eventSupplyIndices.push(s1, s2);
    } else {
      setPropAt(segStart, {
        kind: 'landmark_sign',
        side: style === 'sun_moon_lake' ? -1 : 1,
        offset: 1.28,
        label: span.spec.label,
        subLabel: subMeta,
      });
    }
  }

  // Additional iconic Taiwan route landmarks (cafes on 139, 4 lighthouses on 620)
  if (route.id === 'route_139') {
    setPropAt(Math.floor(finishIndex * 0.56), {
      kind: 'cycling_cafe',
      side: 1,
      offset: 1.44,
      label: '139 單車咖啡館',
      subLabel: '微熱山丘車友休憩站',
    });
    setPropAt(Math.floor(finishIndex * 0.78), {
      kind: 'cycling_cafe',
      side: -1,
      offset: 1.44,
      label: '八卦山稜線咖啡',
      subLabel: '露天單車補給咖啡',
    });
  } else if (route.id === 'four_extremes_620') {
    setPropAt(Math.floor(finishIndex * 0.08), { kind: 'lighthouse', side: -1, offset: 1.75, label: '三貂角燈塔', subLabel: '極東點・北部出發' });
    setPropAt(Math.floor(finishIndex * 0.26), { kind: 'lighthouse', side: 1, offset: 1.75, label: '富貴角燈塔', subLabel: '極北點・雨霧濕滑' });
    setPropAt(Math.floor(finishIndex * 0.55), { kind: 'lighthouse', side: -1, offset: 1.75, label: '國聖燈塔', subLabel: '極西點・西部夜騎' });
    setPropAt(Math.floor(finishIndex * 0.92), { kind: 'lighthouse', side: 1, offset: 1.75, label: '鵝鑾鼻燈塔', subLabel: '極南點・終點決戰' });
  }

  // 4. Create road segments + authentic Taiwan roadside props & landmarks
  const milepostStep = Math.max(82, Math.floor(finishIndex / 14));
  for (let i = 0; i < totalSegs; i++) {
    const pct = Math.min(1, i / Math.max(1, finishIndex));
    const span = spanForIndex(i);
    const y1 = heights[i];
    const y2 = heights[i + 1];
    const grade = ((y2 - y1) / SEGMENT_LENGTH) * 100;
    const props: RoadSegment['props'] = [];

    const isBridge =
      style === 'zhongliao' &&
      ((i >= bridge1Start && i <= bridge1End) || (i >= bridge2Start && i <= bridge2End));

    const isGreenTunnel =
      (route.id === 'route_139' && span.spec.event === 'peloton_surge') ||
      (route.id === 'changhua_100k' && span.spec.event === 'aid_station_1_2') ||
      (route.id === 'zhongliao_mountain' && span.spec.event === 'apex_line');

    // Inject custom route landmark / lighthouse / supply station
    const lm = landmarkMap.get(i);
    if (lm) {
      props.push(lm);
    }

    // Asphalt painted markings ("慢" or bicycle lane emblem)
    let asphaltMark: 'slow' | 'bike' | undefined;
    if (i > 15 && i < finishIndex - 15 && !isBridge) {
      const upcomingCurve = i + 10 < totalSegs ? Math.abs(curves[i + 10]) : 0;
      const curCurve = Math.abs(curves[i]);
      if (upcomingCurve > 3.1 && curCurve < 1.8 && i % 24 === 0) {
        asphaltMark = 'slow';
      } else if (i % 90 === 24) {
        asphaltMark =
          style === 'route_139' || style === 'sun_moon_lake' || style === 'coast_north' || style === 'zhongliao'
            ? 'bike'
            : 'slow';
      }
    }

    // Start, Lap Gates & Finish landmarks
    if (i === 6) {
      props.push({
        kind: 'arch_start',
        side: 0,
        offset: 0,
        label: isLapLoop ? `向山環潭起點・第 1/${totalLaps} 圈` : `${route.highwayCode} ${route.name}`,
      });
    }
    if (style === 'wuling' && i === 12) {
      props.push({
        kind: 'geo_center_monument',
        side: 1,
        offset: 1.32,
        label: '台灣地理中心碑',
        subLabel: `埔里起點 ${route.elevationStartM}m`,
      });
    }
    if (isLapLoop && i > 0 && i < finishIndex && i % lapSegs === 0) {
      const nextLapNum = Math.round(i / lapSegs) + 1;
      props.push({
        kind: 'arch_start',
        side: 0,
        offset: 0,
        label: `日月潭環潭・第 ${nextLapNum}/${totalLaps} 圈`,
      });
    }
    if (i === finishIndex) {
      if (style === 'wuling') {
        props.push({
          kind: 'wuling_summit',
          side: 0,
          offset: 0,
          label: '武嶺',
          subLabel: `標高 ${route.elevationPeakM} 公尺`,
        });
      } else if (style === 'fengguizui') {
        props.push({
          kind: 'fengguizui_pavilion',
          side: 0,
          offset: 0,
          label: `風櫃嘴展望台 ${route.elevationPeakM}m`,
          subLabel: '北28 經典爬坡聖地',
        });
      } else if (route.id === 'route_139') {
        props.push({
          kind: 'fengshan_temple',
          side: 0,
          offset: 0,
          label: '鳳山寺',
          subLabel: '139 縣道丘陵終點',
        });
      } else {
        props.push({
          kind: 'arch_finish',
          side: 0,
          offset: 0,
          label: isLapLoop ? '日月潭環潭完賽！' : `${route.name} 終點`,
        });
      }
    }

    // Authentic Taiwan highway milepost signs (using real_distance_km!)
    const routeMileStep = style === 'route_139' ? 42 : milepostStep;
    if (i > 12 && i < finishIndex - 20 && i % routeMileStep === 14 && !isBridge && !lm) {
      const kmMark = ((i / finishIndex) * route.realDistanceKm * totalLaps).toFixed(1);
      const elevM = Math.round(route.elevationStartM + (route.elevationPeakM - route.elevationStartM) * pct);
      props.push({
        kind: 'milepost',
        side: 1,
        offset: 1.24,
        label: `${kmMark}K`,
        subLabel: style === 'wuling' || style === 'fengguizui' ? `${elevM}m` : undefined,
        highwayType: route.highwayType,
        highwayCode: route.highwayCode,
      });
    }

    // Taiwan yellow diamond curve warning sign before sharp curves
    if (i > 20 && i < finishIndex - 20 && i % 36 === 0 && !isBridge && !lm) {
      const aheadCurve = i + 12 < totalSegs ? curves[i + 12] : 0;
      if (Math.abs(aheadCurve) > 3.2 && Math.abs(curves[i]) < 2.2) {
        const outerSide: -1 | 1 = aheadCurve > 0 ? -1 : 1;
        props.push({
          kind: 'curve_sign',
          side: outerSide,
          offset: 1.22,
          label: aheadCurve > 0 ? 'R' : 'L',
        });
      }
    }

    // Taiwanese 24H convenience store (綠白招牌超商) at early landmark, checkpoints & route milestones
    const storeInterval = style === 'route_139' ? 150 : Math.max(155, Math.floor(finishIndex / 5));
    const storeMatch =
      !isBridge &&
      i > 20 &&
      i < finishIndex - 30 &&
      ((lm && lm.kind === 'supply_station') ||
        (style === 'route_139' && i === 38) ||
        (!lm && i % storeInterval === 95));
    const nearStore =
      storeMatch ||
      (style === 'route_139' && i >= 32 && i <= 44) ||
      (!lm && Math.abs((i % storeInterval) - 95) <= 6);

    // Taiwanese convex road mirror (反射鏡) at winding mountain/139 corners (including early bends on 139)
    const mirrorMatch =
      !nearStore &&
      (style === 'route_139'
        ? i > 14 && i < finishIndex - 20 && (i % 34 === 16 || i === 18) && !isBridge && !lm
        : i > 24 && i < finishIndex - 24 && i % 44 === 16 && !isBridge && !lm && Math.abs(curves[i]) > 2.2);
    if (mirrorMatch) {
      const outerSide: -1 | 1 = style === 'route_139' ? -1 : curves[i] > 0 ? -1 : 1;
      props.push({
        kind: 'convex_mirror',
        side: outerSide,
        offset: 1.24,
      });
    }

    if (storeMatch) {
      const storeSide: -1 | 1 =
        style === 'route_139'
          ? -1
          : style === 'coast_west' || style === 'tour_620'
            ? 1
            : style === 'sun_moon_lake' || style === 'coast_north'
              ? -1
              : i % 2 === 0
                ? 1
                : -1;
      props.push({
        kind: 'convenience_store',
        side: storeSide,
        offset: 1.16,
        label: '24H 超商',
      });
    }

    // Taiwanese concrete utility poles with yellow/black warning stripes & sagging power lines
    const poleStep = style === 'route_139' ? 22 : 34;
    if (!isBridge && !nearStore && i > 10 && i < finishIndex - 18 && i % poleStep === 12 && !lm) {
      const poleSide: -1 | 1 =
        style === 'route_139'
          ? -1
          : style === 'coast_west' || style === 'tour_620'
            ? 1
            : style === 'sun_moon_lake' || style === 'coast_north'
              ? -1
              : 1;
      props.push({
        kind: 'utility_pole',
        side: poleSide,
        offset: 1.32,
      });
    }

    // Coastal concrete tetrapods (消波塊) lining seawalls on Taiwan coastal routes
    if (
      !isBridge &&
      i > 12 &&
      i < finishIndex - 12 &&
      i % 14 === 0 &&
      (style === 'coast_west' ||
        style === 'coast_north' ||
        (style === 'tour_620' && (pct < 0.36 || (pct >= 0.55 && pct < 0.8))))
    ) {
      const oceanSide: -1 | 1 = style === 'coast_north' ? 1 : -1;
      props.push({
        kind: 'tetrapod',
        side: oceanSide,
        offset: 1.26,
      });
    }

    // Route-specific roadside scenery props
    if (!isBridge && i !== finishIndex && i !== 6) {
      if (isGreenTunnel && i % 5 === 0) {
        props.push({ kind: 'green_tunnel', side: 0, offset: 0 });
      } else if (style === 'sun_moon_lake') {
        if (i % 6 === 0 && rng() < 0.86) {
          props.push({
            kind: rng() < 0.55 ? 'pine' : 'palm',
            side: -1,
            offset: 1.38 + rng() * 0.55,
          });
        }
      } else if (style === 'coast_west' || style === 'coast_north') {
        const oceanSide: -1 | 1 = style === 'coast_west' ? -1 : 1;
        const inlandSide: -1 | 1 = oceanSide === -1 ? 1 : -1;
        if (i % 34 === 12) {
          props.push({
            kind: 'wind_turbine',
            side: oceanSide,
            offset: 1.85 + rng() * 0.45,
          });
        }
        if (i % 7 === 0 && rng() < 0.78) {
          props.push({
            kind: 'palm',
            side: inlandSide,
            offset: 1.36 + rng() * 0.6,
          });
        }
      } else if (style === 'wuling') {
        if (pct < 0.42 && i % 6 === 0) {
          if (rng() < 0.85) props.push({ kind: 'pine', side: -1, offset: 1.36 + rng() * 0.6 });
          if (rng() < 0.85) props.push({ kind: 'pine', side: 1, offset: 1.36 + rng() * 0.6 });
        } else if (pct < 0.7 && i % 10 === 0) {
          if (rng() < 0.45) props.push({ kind: 'pine', side: -1, offset: 1.45 + rng() * 0.7 });
          if (rng() < 0.35) props.push({ kind: 'pine', side: 1, offset: 1.55 + rng() * 0.7 });
        }
      } else if (style === 'zhongliao') {
        if (i % 5 === 0) {
          const pickRural = (): 'betel_palm' | 'banana_tree' | 'palm' => {
            const r = rng();
            if (r < 0.45) return 'betel_palm';
            if (r < 0.82) return 'banana_tree';
            return 'palm';
          };
          if (rng() < 0.82) props.push({ kind: pickRural(), side: -1, offset: 1.32 + rng() * 0.55 });
          if (rng() < 0.82) props.push({ kind: pickRural(), side: 1, offset: 1.32 + rng() * 0.55 });
        }
      } else if (style === 'tour_620') {
        if (pct < 0.36 || (pct >= 0.55 && pct < 0.8)) {
          if (i % 38 === 10) props.push({ kind: 'wind_turbine', side: -1, offset: 1.9 });
          if (i % 8 === 0 && rng() < 0.72) props.push({ kind: 'palm', side: 1, offset: 1.4 + rng() * 0.5 });
        } else {
          if (i % 7 === 0) {
            if (rng() < 0.7) props.push({ kind: 'pine', side: -1, offset: 1.4 + rng() * 0.6 });
            if (rng() < 0.7) props.push({ kind: 'pine', side: 1, offset: 1.4 + rng() * 0.6 });
          }
        }
      } else {
        if (i % 6 === 0) {
          const pickTree = (): 'palm' | 'pine' => {
            if (route.propStyle === 'palm') return 'palm';
            if (route.propStyle === 'pine') return 'pine';
            return rng() < 0.4 ? 'palm' : 'pine';
          };
          const density = style === 'route_139' ? 0.58 : 0.86;
          if (rng() < density && !(nearStore && style === 'route_139')) props.push({ kind: pickTree(), side: -1, offset: 1.38 + rng() * 0.65 });
          if (rng() < density) props.push({ kind: pickTree(), side: 1, offset: 1.38 + rng() * 0.65 });
        }
      }
    }

    segments.push({
      index: i,
      z1: i * SEGMENT_LENGTH,
      z2: (i + 1) * SEGMENT_LENGTH,
      y1,
      y2,
      curve: curves[i],
      grade,
      props,
      isCheckered: i === 6 || i === finishIndex || i === finishIndex + 1,
      isBridge,
      isGreenTunnel,
      asphaltMark,
      trackSegmentOrder: span.spec.order,
      trackSegmentEvent: span.spec.event,
    });
  }

  // 4. Spawn pickups (Water, Energy Gel, Banana) & Obstacles (Traffic Cones)
  const items: RoadItem[] = [];
  let itemId = 1;
  const itemStep = Math.max(18, Math.floor(finishIndex / 170));
  for (let i = 28; i < finishIndex - 18; i += itemStep) {
    const roll = rng();
    let kind: PickupKind;
    if (roll < 0.34) {
      kind = 'cone';
    } else if (roll < 0.58) {
      kind = 'water';
    } else if (roll < 0.8) {
      kind = 'banana';
    } else {
      kind = 'gel';
    }
    const lanes = [-0.62, 0, 0.62];
    const lane = lanes[Math.floor(rng() * lanes.length)];
    items.push({
      id: itemId++,
      kind,
      z: (i + Math.floor(rng() * 5)) * SEGMENT_LENGTH,
      offsetX: lane,
      collected: false,
    });

    if (kind === 'cone' && route.difficulty >= 3 && rng() < 0.36) {
      const otherLanes = lanes.filter((l) => l !== lane);
      const secondLane = otherLanes[Math.floor(rng() * otherLanes.length)];
      items.push({
        id: itemId++,
        kind: 'cone',
        z: (i + 1) * SEGMENT_LENGTH,
        offsetX: secondLane,
        collected: false,
      });
    }
  }

  // Guaranteed supply station clusters (Water + Banana + Gel) at every event supply station!
  const spawnedSupplySegs = new Set<number>();
  for (const baseSeg of eventSupplyIndices) {
    if (spawnedSupplySegs.has(baseSeg)) continue;
    spawnedSupplySegs.add(baseSeg);
    items.push(
      { id: itemId++, kind: 'water', z: (baseSeg + 1) * SEGMENT_LENGTH, offsetX: -0.42, collected: false },
      { id: itemId++, kind: 'banana', z: (baseSeg + 2) * SEGMENT_LENGTH, offsetX: 0, collected: false },
      { id: itemId++, kind: 'gel', z: (baseSeg + 3) * SEGMENT_LENGTH, offsetX: 0.42, collected: false },
    );
  }
  if (spawnedSupplySegs.size === 0 && route.supplyStationPcts && route.supplyStationPcts.length > 0) {
    for (const spPct of route.supplyStationPcts) {
      const baseSeg = Math.max(20, Math.min(finishIndex - 20, Math.floor(finishIndex * spPct)));
      items.push(
        { id: itemId++, kind: 'water', z: (baseSeg + 1) * SEGMENT_LENGTH, offsetX: -0.42, collected: false },
        { id: itemId++, kind: 'banana', z: (baseSeg + 2) * SEGMENT_LENGTH, offsetX: 0, collected: false },
        { id: itemId++, kind: 'gel', z: (baseSeg + 3) * SEGMENT_LENGTH, offsetX: 0.42, collected: false },
      );
    }
  }

  // 5. Spawn 8 tiered NPC cyclists sharing the EXACT same Martin (1998) physics & Skiba W' pool (NO rubber-banding)
  // Covers: 新手 (beginner), 社團車友 (club), 國家級菁英選手 (pro)
  // Personalities: 兔子突圍型 (breakaway), 穩定領騎副將 (domestique), 純爬坡手 (climber), 終點衝刺手 (sprinter)
  const npcs: NpcEntity[] = [];
  const finishZ = finishIndex * SEGMENT_LENGTH;
  const rivalRoster = CHARACTERS.filter((c) => c.id !== playerCharId);
  const isSteepStart = route.steepness >= 1.2;
  const initSpeedMs = isSteepStart ? 6.0 : 8.8;

  const CHARACTER_PERSONALITY: Record<CharacterId, NpcPersonality> = {
    zhan: 'domestique',
    qiu: 'breakaway',
    jiji: 'sprinter',
    kun: 'climber',
    qi: 'domestique',
    lin: 'breakaway',
    su: 'climber',
  };

  const rosterBlueprint: Array<{
    tier: NpcTier;
    personality: NpcPersonality;
    ftpW: number;
    wPrimeJ: number;
    massKg: number;
    cda: number;
    climbFactor: number;
    aeroFactor: number;
    startDistM: number;
    lane: number;
    useFeaturedIdx?: number;
  }> = [
    // Peloton formed ~2.6m to ~19m ahead of the player so drafting & pacelines engage cleanly!
    // Includes 2 local riders + all 6 unselected playable characters from the 7-rider roster.
    { tier: 'beginner', personality: 'domestique', ftpW: 205, wPrimeJ: 15000, massKg: 82, cda: 0.34, climbFactor: 0.88, aeroFactor: 0.9, startDistM: 2.6, lane: -0.16 },
    { tier: 'beginner', personality: 'sprinter', ftpW: 215, wPrimeJ: 17500, massKg: 80, cda: 0.33, climbFactor: 0.86, aeroFactor: 0.94, startDistM: 4.5, lane: 0.14 },
    { tier: 'club', personality: 'domestique', ftpW: 252, wPrimeJ: 18500, massKg: 76, cda: 0.32, climbFactor: 0.98, aeroFactor: 1.0, startDistM: 6.5, lane: -0.04, useFeaturedIdx: 0 },
    { tier: 'club', personality: 'climber', ftpW: 258, wPrimeJ: 18000, massKg: 68, cda: 0.31, climbFactor: 1.15, aeroFactor: 0.96, startDistM: 8.6, lane: 0.2, useFeaturedIdx: 1 },
    { tier: 'club', personality: 'breakaway', ftpW: 266, wPrimeJ: 21000, massKg: 74, cda: 0.31, climbFactor: 1.02, aeroFactor: 1.04, startDistM: 10.8, lane: -0.24, useFeaturedIdx: 2 },
    { tier: 'pro', personality: 'domestique', ftpW: 292, wPrimeJ: 21500, massKg: 72, cda: 0.295, climbFactor: 1.08, aeroFactor: 1.08, startDistM: 13.2, lane: 0.02, useFeaturedIdx: 3 },
    { tier: 'pro', personality: 'climber', ftpW: 302, wPrimeJ: 21000, massKg: 64, cda: 0.30, climbFactor: 1.24, aeroFactor: 1.02, startDistM: 15.8, lane: -0.14, useFeaturedIdx: 4 },
    { tier: 'pro', personality: 'sprinter', ftpW: 315, wPrimeJ: 25000, massKg: 75, cda: 0.285, climbFactor: 1.04, aeroFactor: 1.14, startDistM: 18.6, lane: 0.16, useFeaturedIdx: 5 },
  ];

  const tierCounters: Record<NpcTier, number> = { beginner: 0, club: 0, climber: 0, pro: 0 };

  rosterBlueprint.forEach((bp, n) => {
    const featured = bp.useFeaturedIdx !== undefined ? rivalRoster[bp.useFeaturedIdx] : undefined;
    let name: string;
    let characterId: CharacterId | undefined;
    let accentColor: string | undefined;
    let personality: NpcPersonality = bp.personality;

    if (featured) {
      characterId = featured.id;
      name = featured.name;
      accentColor = featured.accentColor;
      personality = CHARACTER_PERSONALITY[featured.id] ?? bp.personality;
    } else {
      const namePool = NPC_RIVAL_NAMES[bp.tier];
      const idx = tierCounters[bp.tier]++;
      name = namePool[idx % namePool.length];
    }

    // Slight route difficulty scaling on FTP (still fair physics, zero rubber-banding)
    const diffScale = 0.94 + route.difficulty * 0.025;
    const ftpWatts = Math.round(bp.ftpW * diffScale);
    const startZ = Math.min(finishZ - 2000, bp.startDistM * TUNING_CONFIG.worldUnitsPerMeter);

    npcs.push({
      id: n + 1,
      tier: bp.tier,
      personality,
      name,
      characterId,
      accentColor,
      z: startZ,
      offsetX: bp.lane,
      targetOffsetX: bp.lane,
      speed: initSpeedMs * TUNING_CONFIG.worldUnitsPerMeter,
      speedMs: initSpeedMs,
      baseSpeed: initSpeedMs * TUNING_CONFIG.worldUnitsPerMeter,
      cadencePhase: rng() * Math.PI * 2,
      massKg: bp.massKg,
      cda: bp.cda,
      crr: TUNING_CONFIG.crr,
      climbFactor: bp.climbFactor,
      aeroFactor: bp.aeroFactor,
      drivetrain: {
        frontIndex: isSteepStart ? 0 : 1,
        rearIndex: isSteepStart ? 5 : 6,
        shiftCooldownSec: 0,
      },
      physiology: createPhysiologyState(ftpWatts, bp.wPrimeJ),
      powerWatts: Math.round(ftpWatts * 0.9),
      cadenceRpm: 88,
      sprinting: false,
      coasting: false,
      supertuckActive: false,
      draftingPct: 0,
      draftPosition: 1,
      draftDragReduction: 0,
      overtaken: false,
      wasAheadOfPlayer: true,
      banterCooldown: 0,
      bubbleText: null,
      bubbleExpr: 'cool',
      bubbleTimer: 0,
    });
  });

  // 6. Precompute normalized 2D route outline for the riding-screen minimap
  let minimapPoints: MinimapPoint[];
  if (route.id === 'sun_moon_lake') {
    // Authentic closed-loop Sun Moon Lake clockwise silhouette:
    // 水社(top-left) -> 文武廟(north-east) -> 九蛙疊像(east) -> 伊達邵(south-east) -> 玄光寺(south-west) -> 向山(west) -> 回到水社
    const loopWaypoints: Array<[number, number, number]> = [
      [0.36, 0.14, 1.0], // 水社碼頭 (Start/Finish)
      [0.64, 0.14, 6.2], // 文武廟好漢坡
      [0.86, 0.28, 3.0], // 九蛙疊像
      [0.84, 0.56, 1.5], // 伊達邵
      [0.66, 0.80, 2.5], // 慈恩塔灣
      [0.34, 0.86, 6.5], // 玄光寺好漢坡
      [0.16, 0.64, 1.2], // 月牙灣
      [0.18, 0.36, 1.0], // 向山遊客中心
      [0.36, 0.14, 1.0], // 回到水社
    ];
    minimapPoints = [];
    const subSteps = 10;
    for (let i = 0; i < loopWaypoints.length - 1; i++) {
      const [x0, y0, g0] = loopWaypoints[i];
      const [x1, y1, g1] = loopWaypoints[i + 1];
      for (let s = 0; s < subSteps; s++) {
        const t = s / subSteps;
        minimapPoints.push({
          x: x0 + (x1 - x0) * t,
          y: y0 + (y1 - y0) * t,
          grade: g0 + (g1 - g0) * t,
        });
      }
    }
    minimapPoints.push({ x: 0.36, y: 0.14, grade: 1.0 });
  } else {
    const rawPts: Array<{ x: number; y: number; grade: number }> = [];
    let mx = 0;
    let my = 0;
    let heading = -Math.PI / 2; // progress upward from bottom (start) to top (finish)
    const sampleCount = Math.min(110, Math.max(48, Math.round(finishIndex / 40)));
    // Normalize curve integration to ~1500 reference segments and apply gentle centering spring
    // so long multi-kilometer tracks trace smooth, authentic S-bends rather than clamping into a sharp V
    const curveStepScale = (1450 / Math.max(1450, finishIndex)) * 0.0085;
    const springReturn = 1.6 / Math.max(1450, finishIndex);
    const rawAll: Array<{ x: number; y: number; grade: number }> = [
      { x: 0, y: 0, grade: (segments[0]?.grade ?? 0) * gradeScale },
    ];
    for (let i = 0; i < finishIndex; i++) {
      const seg = segments[i];
      heading += seg.curve * curveStepScale;
      heading += (-Math.PI / 2 - heading) * springReturn;
      // Keep route flowing cleanly from start (bottom) to finish (top) without self-overlapping
      heading = Math.max(-Math.PI * 0.84, Math.min(-Math.PI * 0.16, heading));
      mx += Math.cos(heading);
      my += Math.sin(heading);
      // Store real grade % (matching TrackSegmentSpec.slope_pct) for accurate minimap climb coloring
      rawAll.push({ x: mx, y: my, grade: seg.grade * gradeScale });
    }
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let s = 0; s <= sampleCount; s++) {
      const idx = Math.min(rawAll.length - 1, Math.round((s / sampleCount) * (rawAll.length - 1)));
      const pt = rawAll[idx];
      rawPts.push(pt);
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    const spanX = Math.max(18, maxX - minX);
    const spanY = Math.max(18, maxY - minY);
    const pad = 0.1;
    const usable = 1 - pad * 2;
    // Normalize with balanced horizontal presence so bends are crisp and readable
    minimapPoints = rawPts.map((pt) => {
      const nx = (pt.x - (minX + maxX) * 0.5) / Math.max(spanX, spanY * 0.36);
      const ny = (pt.y - minY) / spanY;
      return {
        x: Math.max(pad, Math.min(1 - pad, 0.5 + nx * usable * 0.88)),
        y: pad + ny * usable,
        grade: pt.grade,
      };
    });
  }

  const wetSpan = segmentSpans.find((sp) => sp.spec.event === 'wet_asphalt_day_1');
  const stormStartZ = wetSpan
    ? wetSpan.startZ
    : !route.hasRainStorm
      ? -1
      : finishZ * 0.36;
  const stormEndZ = wetSpan
    ? wetSpan.endZ
    : !route.hasRainStorm
      ? -1
      : finishZ * 0.72;

  return {
    segments,
    segmentSpans,
    items,
    npcs,
    minimapPoints,
    trackLength: finishZ,
    lapLength: lapSegs * SEGMENT_LENGTH,
    totalLaps,
    isLapLoop,
    stormStartZ,
    stormEndZ,
  };
}
