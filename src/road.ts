import { CHARACTERS, NPC_RIVAL_NAMES } from './data';
import { TUNING_CONFIG, createPhysiologyState } from './physics';
import type {
  BoardwalkZone,
  CharacterId,
  MinimapPoint,
  NpcEntity,
  NpcPersonality,
  NpcTier,
  PhotoLandmarkKind,
  PhotoSpotInstance,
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
  photoSpots: PhotoSpotInstance[];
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

    const aidSide: -1 | 1 = style === 'sun_moon_lake' || style === 'coast_north' ? -1 : 1;
    if (span.spec.event === 'aid_station' || span.spec.event === 'last_aid_station') {
      const spIdx = Math.floor(span.startIndex + (span.endIndex - span.startIndex) * 0.22);
      setPropAt(spIdx, {
        kind: 'supply_station',
        side: aidSide,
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
        side: aidSide,
        offset: 1.38,
        label: `補給站 #${numBase}・${span.spec.label}`,
        subLabel: '免費水壺・香蕉・能量膠',
      });
      setPropAt(s2, {
        kind: 'supply_station',
        side: aidSide,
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

  // Additional iconic Taiwan route landmarks (cafes on 139, 4 lighthouses on 620, authentic Sun Moon Lake landmarks)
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
  } else if (route.id === 'sun_moon_lake') {
    for (let lap = 0; lap < totalLaps; lap++) {
      const lapBase = lap * lapSegs;
      // 水社碼頭 (Shuishe Pier) — scenic lakeside pier plaza right near start/lap gate
      setPropAt(lapBase + 22, {
        kind: 'shuishe_pier',
        side: 1,
        offset: 1.88,
        label: '水社碼頭',
        subLabel: '湖畔木棧廣場・遊艇泊區',
      });
      // 向山遊客中心 (Xiangshan Visitor Center) — curved fair-faced concrete architecture on land side
      setPropAt(lapBase + Math.floor(lapSegs * 0.21), {
        kind: 'xiangshan_center',
        side: -1,
        offset: 1.54,
        label: '向山遊客中心',
        subLabel: '清水模建築・無邊際湖景',
      });
      // 玄光寺 (Xuanguang Temple) — hillside temple overlooking Lalu Island
      setPropAt(lapBase + Math.floor(lapSegs * 0.48), {
        kind: 'xuanguang_temple',
        side: -1,
        offset: 1.5,
        label: '玄光寺',
        subLabel: '遠眺拉魯島・阿婆茶葉蛋',
      });
      // 伊達邵碼頭 (Ita Thao Pier) — lakeside tribal village & wooden pier
      setPropAt(lapBase + Math.floor(lapSegs * 0.63), {
        kind: 'itathao_pier',
        side: -1,
        offset: 1.46,
        label: '伊達邵碼頭',
        subLabel: '邵族湖畔老街・逐鹿市集',
      });
      // 九蛙疊像 (Nine Frogs Stack) — bronze sculpture rising from shallow emerald lake water
      setPropAt(lapBase + Math.floor(lapSegs * 0.755), {
        kind: 'nine_frogs',
        side: 1,
        offset: 1.88,
        label: '九蛙疊像',
        subLabel: '水蛙頭步道・水位指標',
      });
      // 文武廟 (Wenwu Temple) — grand golden-yellow tiled palace temple on mountain side
      setPropAt(lapBase + Math.floor(lapSegs * 0.87), {
        kind: 'wenwu_temple',
        side: -1,
        offset: 1.56,
        label: '文武廟',
        subLabel: '金瓦飛簷・環潭制高點',
      });
    }
  } else if (route.id === 'wuling_west') {
    // Authentic 台14甲 roadside elevation signs aligned to computeRouteAltitudeM knots:
    // 1500m (44.6%), 2000m 翠峰 (62.5%), 2756m 鳶峰 (81.25%), 3070m 昆陽 (92.6%)
    setPropAt(Math.floor(finishIndex * 0.446), {
      kind: 'elevation_sign',
      side: 1,
      offset: 1.28,
      label: '標高 1500m',
      subLabel: '清境門戶・台灣鐵杉林帶',
    });
    setPropAt(Math.floor(finishIndex * 0.625), {
      kind: 'elevation_sign',
      side: -1,
      offset: 1.28,
      label: '標高 2000m 翠峰',
      subLabel: '高山雲海帶・氣溫驟降',
    });
    setPropAt(Math.floor(finishIndex * 0.8125), {
      kind: 'elevation_sign',
      side: 1,
      offset: 1.28,
      label: '標高 2756m 鳶峰',
      subLabel: '玉山箭竹・高原缺氧區',
    });
    setPropAt(Math.floor(finishIndex * 0.926), {
      kind: 'elevation_sign',
      side: -1,
      offset: 1.28,
      label: '標高 3070m 昆陽',
      subLabel: '天堂路起點・低溫極限',
    });
  }

  // 4. Precompute convenience store & aid-station clear zones so trees/poles/mirrors never overlap them
  const storeInterval = style === 'route_139' ? 155 : Math.max(165, Math.floor(finishIndex / 5));
  const storeIndices = new Map<number, -1 | 1>();
  const clearZones: Array<{ idx: number; side: -1 | 1; radius: number }> = [];

  const getStoreSide = (idx: number): -1 | 1 => {
    if (style === 'route_139') return idx % 2 === 0 ? -1 : 1;
    if (style === 'coast_west' || style === 'tour_620') return 1;
    if (style === 'sun_moon_lake' || style === 'coast_north') return -1;
    return idx % 2 === 0 ? 1 : -1;
  };

  for (const [lmIdx, lmProp] of landmarkMap.entries()) {
    if (
      lmProp.kind === 'supply_station' ||
      lmProp.kind === 'cycling_cafe' ||
      lmProp.kind === 'lighthouse' ||
      lmProp.kind === 'xiangshan_center' ||
      lmProp.kind === 'xuanguang_temple' ||
      lmProp.kind === 'itathao_pier' ||
      lmProp.kind === 'wenwu_temple'
    ) {
      const s: -1 | 1 = lmProp.side === -1 ? -1 : 1;
      clearZones.push({ idx: lmIdx, side: s, radius: 14 });
      if (lmProp.kind === 'supply_station') {
        const sSide = getStoreSide(lmIdx);
        // Place convenience store opposite or cleanly beside supply station without overlapping
        const cSide: -1 | 1 =
          style === 'sun_moon_lake' || style === 'coast_north'
            ? -1
            : style === 'coast_west' || style === 'tour_620'
              ? 1
              : s === 1
                ? -1
                : 1;
        const storeIdx = cSide === s ? Math.min(finishIndex - 22, lmIdx + 16) : lmIdx;
        storeIndices.set(storeIdx, cSide === s ? sSide : cSide);
        clearZones.push({ idx: storeIdx, side: cSide === s ? sSide : cSide, radius: 18 });
      }
    }
  }

  // Additional iconic 24H convenience store stops along each route
  if (style === 'route_139' && finishIndex > 70) {
    storeIndices.set(38, -1);
    clearZones.push({ idx: 38, side: -1, radius: 18 });
  }
  for (let sIdx = 95; sIdx < finishIndex - 32; sIdx += storeInterval) {
    const jittered = Math.min(finishIndex - 32, Math.max(28, sIdx + Math.floor((rng() - 0.5) * 18)));
    const sBridge =
      style === 'zhongliao' &&
      ((jittered >= bridge1Start && jittered <= bridge1End) || (jittered >= bridge2Start && jittered <= bridge2End));
    if (sBridge || landmarkMap.has(jittered)) continue;
    // Avoid placing too close to an existing store
    let tooClose = false;
    for (const existing of storeIndices.keys()) {
      if (Math.abs(existing - jittered) < 36) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    const sSide = getStoreSide(jittered);
    storeIndices.set(jittered, sSide);
    clearZones.push({ idx: jittered, side: sSide, radius: 18 });
  }

  const isInClearZone = (idx: number, side: -1 | 1): boolean => {
    for (let c = 0; c < clearZones.length; c++) {
      const z = clearZones[c];
      if (z.side === side && Math.abs(idx - z.idx) <= z.radius) return true;
    }
    return false;
  };

  // 4a. Route-specific iconic Taiwanese Photo Landmarks & Scenic Viewpoints (台灣在地拍照打卡景點)
  //     Placed with dedicated clearZones so no trees, utility poles, mirrors, or convenience stores overlap them.
  const photoSpots: PhotoSpotInstance[] = [];
  const photoPropMap = new Map<number, RoadSegment['props'][number]>();

  const registerPhotoSpot = (
    rawIdx: number,
    id: string,
    kind: PhotoLandmarkKind,
    preferredSide: -1 | 1,
    name: string,
    subLabel: string,
    coinReward = 25,
  ): void => {
    let idx = Math.max(24, Math.min(finishIndex - 24, rawIdx));
    // Nudge away from bridges, existing landmarks, or convenience stores so spacing is always clean
    for (let tries = 0; tries < 8; tries++) {
      const onBridge =
        style === 'zhongliao' &&
        ((idx >= bridge1Start - 8 && idx <= bridge1End + 8) || (idx >= bridge2Start - 8 && idx <= bridge2End + 8));
      if (!onBridge && !landmarkMap.has(idx) && !storeIndices.has(idx) && !photoPropMap.has(idx)) {
        break;
      }
      idx = Math.min(finishIndex - 24, idx + 8);
    }

    const segPct = idx / Math.max(1, finishIndex);
    const isCoastAt =
      style === 'coast_west' ||
      style === 'coast_north' ||
      (style === 'tour_620' && (segPct < 0.36 || (segPct >= 0.55 && segPct < 0.8)));
    let side: -1 | 1 = preferredSide;
    // Keep photo observation decks cleanly anchored to the scenic land shoulder (never floating in water)
    if (style === 'sun_moon_lake' || style === 'coast_north') {
      side = -1;
    } else if (style === 'coast_west' || (style === 'tour_620' && isCoastAt)) {
      side = 1;
    }

    const offset = kind === 'photo_coastal_lighthouse' ? 1.32 : 1.26;
    photoPropMap.set(idx, {
      kind,
      side,
      offset,
      scale: 1.0,
      label: name,
      subLabel,
      photoSpotId: id,
    });
    clearZones.push({ idx, side, radius: 24 });
    photoSpots.push({
      id,
      routeId: route.id,
      kind,
      name,
      subLabel,
      segmentIndex: idx,
      z: idx * SEGMENT_LENGTH,
      side,
      coinReward,
      checkedIn: false,
    });
  };

  if (route.id === 'route_139') {
    registerPhotoSpot(44, 'r139_baguashan_deck', 'photo_baguashan_deck', 1, '八卦山稜線觀景台', '彰化平原夕陽展望', 25);
    registerPhotoSpot(Math.floor(finishIndex * 0.68), 'r139_fengshan_deck', 'photo_baguashan_deck', -1, '鳳山寺單車打卡點', '139 縣道車友聖地', 30);
  } else if (route.id === 'fengguizui') {
    registerPhotoSpot(46, 'fgz_forest_deck', 'photo_fengguizui_deck', 1, '萬溪林蔭觀景台', '北28 山谷打卡涼亭', 25);
    registerPhotoSpot(Math.floor(finishIndex * 0.82), 'fgz_summit_pavilion', 'photo_fengguizui_deck', -1, '風櫃嘴展望台涼亭', '640m 聖地必拍涼亭', 35);
  } else if (route.id === 'north_coast') {
    registerPhotoSpot(44, 'nc_baishawan_deck', 'photo_coastal_lighthouse', -1, '白沙灣海景觀景台', '台2線蔚藍海岸打卡', 25);
    registerPhotoSpot(Math.floor(finishIndex * 0.66), 'nc_fuguijiao_lighthouse', 'photo_coastal_lighthouse', -1, '富貴角燈塔觀景台', '台灣極北地標打卡', 35);
  } else if (route.id === 'sun_moon_lake') {
    registerPhotoSpot(42, 'sml_xiangshan_deck', 'photo_sunmoon_deck', -1, '向山湖畔觀景台', '日月潭水岸打卡點', 25);
    registerPhotoSpot(Math.floor(lapSegs * 0.72), 'sml_nine_frogs_deck', 'photo_sunmoon_deck', -1, '九蛙疊像觀景台', '水蛙頭人氣打卡地標', 35);
  } else if (route.id === 'zhongliao_mountain') {
    registerPhotoSpot(46, 'zl_mushroom_pavilion', 'photo_mushroom_pavilion', 1, '中寮山香菇亭展望台', '月世界惡地奇景', 25);
    registerPhotoSpot(Math.floor(finishIndex * 0.78), 'zl_lotus_pavilion', 'photo_mushroom_pavilion', -1, '蓮花亭觀景台', '南台灣車友攻頂必拍', 35);
  } else if (route.id === 'provincial_17') {
    registerPhotoSpot(46, 'p17_budai_deck', 'photo_coastal_lighthouse', 1, '布袋濱海觀景台', '台17線海景打卡點', 25);
    registerPhotoSpot(Math.floor(finishIndex * 0.72), 'p17_guosheng_lighthouse', 'photo_coastal_lighthouse', 1, '七股國聖燈塔觀景台', '台灣極西沙洲地標', 35);
  } else if (route.id === 'wuling_west') {
    registerPhotoSpot(44, 'wl_cingjing_deck', 'photo_wuling_deck', 1, '清境高山觀景台', '台14甲雲端打卡點', 30);
    registerPhotoSpot(Math.floor(finishIndex * 0.68), 'wl_kunyang_deck', 'photo_wuling_deck', -1, '昆陽雲海觀景台', '遠眺合歡山天堂路', 40);
    registerPhotoSpot(Math.floor(finishIndex * 0.94), 'wl_summit_monument', 'photo_wuling_deck', 1, '武嶺 3275m 紀念碑', '台灣公路最高點打卡', 50);
  } else if (route.id === 'changhua_100k') {
    registerPhotoSpot(46, 'ch100_baguashan_deck', 'photo_baguashan_deck', 1, '八卦山大佛觀景台', '彰化百K經典地標', 30);
    registerPhotoSpot(Math.floor(finishIndex * 0.66), 'ch100_songboling_deck', 'photo_baguashan_deck', -1, '松柏嶺茶香觀景台', '八卦台地全景打卡', 35);
  } else if (route.id === 'taipei_kaohsiung_360') {
    registerPhotoSpot(46, 'tk360_gaomei_deck', 'photo_coastal_lighthouse', 1, '高美濕地海景觀景台', '西濱夕陽風車打卡', 30);
    registerPhotoSpot(Math.floor(finishIndex * 0.68), 'tk360_budai_lighthouse', 'photo_coastal_lighthouse', 1, '布袋港燈塔觀景台', '北高360海線地標', 40);
  } else if (route.id === 'four_extremes_620') {
    registerPhotoSpot(46, 'fe620_sandiaojiao', 'photo_coastal_lighthouse', 1, '三貂角極東觀景台', '四極點起程燈塔打卡', 35);
    registerPhotoSpot(Math.floor(finishIndex * 0.32), 'fe620_fuguijiao', 'photo_coastal_lighthouse', 1, '富貴角極北觀景台', '四極點北端燈塔', 40);
    registerPhotoSpot(Math.floor(finishIndex * 0.62), 'fe620_guosheng', 'photo_coastal_lighthouse', 1, '國聖極西觀景台', '四極點西端燈塔', 45);
    registerPhotoSpot(Math.floor(finishIndex * 0.88), 'fe620_eluanbi', 'photo_coastal_lighthouse', 1, '鵝鑾鼻極南觀景台', '四極點終極地標', 55);
  }

  // 4b. Precompute rich Taiwanese roadside architectural scenery (牌樓, 鐵皮屋商街, 廟宇, 木屋咖啡廳)
  //     respecting water sides, bridges, and existing clear zones so nothing overlaps awkwardly
  const sceneryBuildingMap = new Map<number, RoadSegment['props'][number]>();
  const canPlaceBuildingAt = (idx: number, side: -1 | 1, minGap = 24): boolean => {
    if (idx < 16 || idx >= finishIndex - 22) return false;
    if (landmarkMap.has(idx) || storeIndices.has(idx) || photoPropMap.has(idx) || sceneryBuildingMap.has(idx)) return false;
    if (
      style === 'zhongliao' &&
      ((idx >= bridge1Start - 6 && idx <= bridge1End + 6) || (idx >= bridge2Start - 6 && idx <= bridge2End + 6))
    ) {
      return false;
    }
    const segPct = idx / Math.max(1, finishIndex);
    const isCoastAt =
      style === 'coast_west' ||
      style === 'coast_north' ||
      (style === 'tour_620' && (segPct < 0.36 || (segPct >= 0.55 && segPct < 0.8)));
    if (side === -1 && (style === 'coast_west' || (style === 'tour_620' && isCoastAt))) return false;
    if (side === 1 && (style === 'sun_moon_lake' || style === 'coast_north')) return false;
    for (let c = 0; c < clearZones.length; c++) {
      const z = clearZones[c];
      if (z.side === side && Math.abs(idx - z.idx) < minGap) return false;
    }
    return true;
  };

  const addSceneryBuilding = (
    idx: number,
    kind: 'temple_archway' | 'roadside_shops' | 'taiwan_temple' | 'mountain_cafe',
    side: -1 | 1,
    label?: string,
    clearRadius = 22,
  ): boolean => {
    if (!canPlaceBuildingAt(idx, side, clearRadius + 4)) return false;
    sceneryBuildingMap.set(idx, {
      kind,
      side,
      offset: 1.24,
      scale: 0.96 + rng() * 0.08,
      label,
    });
    clearZones.push({ idx, side, radius: clearRadius });
    return true;
  };

  if (style !== 'wuling') {
    const landSideFor = (idx: number, preferred: -1 | 1): -1 | 1 => {
      const segPct = idx / Math.max(1, finishIndex);
      const isCoastAt =
        style === 'coast_west' ||
        style === 'coast_north' ||
        (style === 'tour_620' && (segPct < 0.36 || (segPct >= 0.55 && segPct < 0.8)));
      if (style === 'sun_moon_lake' || style === 'coast_north') return -1;
      if (style === 'coast_west' || (style === 'tour_620' && isCoastAt)) return 1;
      return preferred;
    };

    // Route-specific iconic opening & landmark placements so players experience all 5 roadside scenes naturally
    if (route.id === 'route_139') {
      addSceneryBuilding(24, 'roadside_shops', 1, '彰化路邊商街');
      addSceneryBuilding(58, 'temple_archway', 1, '八卦山牌樓');
      addSceneryBuilding(74, 'taiwan_temple', -1, '福德宮');
      addSceneryBuilding(114, 'mountain_cafe', -1, '山林單車咖啡');
      addSceneryBuilding(Math.floor(finishIndex * 0.94), 'temple_archway', -1, '鳳山寺牌樓');
    } else if (route.id === 'sun_moon_lake') {
      for (let lap = 0; lap < totalLaps; lap++) {
        const lapBase = lap * lapSegs;
        addSceneryBuilding(lapBase + 46, 'roadside_shops', -1, '水社老街');
        addSceneryBuilding(lapBase + Math.floor(lapSegs * 0.33), 'mountain_cafe', -1, '湖畔森林咖啡');
        addSceneryBuilding(lapBase + Math.floor(lapSegs * 0.44), 'temple_archway', -1, '玄光寺牌樓');
        addSceneryBuilding(lapBase + Math.floor(lapSegs * 0.69), 'roadside_shops', -1, '伊達邵商街');
        addSceneryBuilding(lapBase + Math.floor(lapSegs * 0.83), 'temple_archway', -1, '文武廟牌樓');
        addSceneryBuilding(lapBase + Math.floor(lapSegs * 0.91), 'taiwan_temple', -1, '潭畔土地公廟');
      }
    } else if (style === 'fengguizui' || style === 'zhongliao') {
      addSceneryBuilding(26, 'roadside_shops', 1, '山腳柑仔店');
      addSceneryBuilding(62, 'taiwan_temple', -1, '山徑土地公廟');
      addSceneryBuilding(102, 'mountain_cafe', 1, '山林木屋咖啡');
      addSceneryBuilding(Math.floor(finishIndex * 0.52), 'temple_archway', 1, '山門牌樓');
      addSceneryBuilding(Math.floor(finishIndex * 0.72), 'mountain_cafe', -1, '林蔭休憩咖啡');
    } else if (route.id === 'changhua_100k') {
      addSceneryBuilding(26, 'roadside_shops', 1, '彰化路邊商街');
      addSceneryBuilding(66, 'temple_archway', -1, '八卦山牌樓');
      addSceneryBuilding(96, 'taiwan_temple', 1, '庄頭大廟');
      addSceneryBuilding(Math.floor(finishIndex * 0.42), 'mountain_cafe', -1, '松柏嶺單車咖啡');
    } else {
      // Coastal & endurance routes (北海岸, 台17線, 一日北高360, 四極點620)
      addSceneryBuilding(28, 'roadside_shops', landSideFor(28, 1), '海線路邊商街');
      addSceneryBuilding(72, 'temple_archway', landSideFor(72, -1), '媽祖廟牌樓');
      addSceneryBuilding(98, 'taiwan_temple', landSideFor(98, 1), '海口媽祖廟');
    }

    // Periodic scenic rhythm along the remainder of every route
    const sceneryPool: Array<'roadside_shops' | 'mountain_cafe' | 'temple_archway' | 'taiwan_temple'> =
      style === 'route_139' || style === 'fengguizui' || style === 'zhongliao'
        ? ['mountain_cafe', 'roadside_shops', 'taiwan_temple', 'mountain_cafe', 'temple_archway', 'roadside_shops']
        : style === 'sun_moon_lake'
          ? ['mountain_cafe', 'roadside_shops', 'taiwan_temple', 'temple_archway']
          : ['roadside_shops', 'taiwan_temple', 'roadside_shops', 'temple_archway', 'mountain_cafe'];

    const buildingStep = style === 'route_139' ? 128 : Math.max(136, Math.floor(finishIndex / 18));
    let poolCursor = 0;
    let sideToggle: -1 | 1 = -1;
    for (let bIdx = 142; bIdx < finishIndex - 38; bIdx += buildingStep) {
      const jittered = Math.min(finishIndex - 38, Math.max(40, bIdx + Math.floor((rng() - 0.5) * 26)));
      const kind = sceneryPool[poolCursor % sceneryPool.length];
      poolCursor++;
      sideToggle = sideToggle === -1 ? 1 : -1;
      const bSide = landSideFor(jittered, sideToggle);
      addSceneryBuilding(jittered, kind, bSide);
    }
  }

  // Deterministic non-robotic placement cursors (varied spacing + alternating sides)
  const milepostStep = Math.max(78, Math.floor(finishIndex / 14));
  const baseMileStep = style === 'route_139' ? 44 : milepostStep;
  let nextMileIdx = 16 + Math.floor(rng() * 8);
  let mileSideToggle = 1;

  let nextMirrorIdx = style === 'route_139' ? 18 : 26 + Math.floor(rng() * 10);
  let nextPoleIdx = 12 + Math.floor(rng() * 6);
  let poleSideToggle = style === 'route_139' ? -1 : 1;
  let poleRunCount = 0;

  let nextTetrapodIdx = 14 + Math.floor(rng() * 6);
  let nextTurbineIdx = 16 + Math.floor(rng() * 12);
  let nextTreeLeftIdx = 4 + Math.floor(rng() * 4);
  let nextTreeRightIdx = 7 + Math.floor(rng() * 4);
  let nextCurveSignIdx = 22;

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
      (route.id === 'route_139' && (span.spec.event === 'peloton_surge' || (pct > 0.28 && pct < 0.64))) ||
      (route.id === 'changhua_100k' && span.spec.event === 'aid_station_1_2') ||
      (route.id === 'zhongliao_mountain' && span.spec.event === 'apex_line');

    const isCoastSeg =
      style === 'coast_west' ||
      style === 'coast_north' ||
      (style === 'tour_620' && (pct < 0.36 || (pct >= 0.55 && pct < 0.8)));
    const leftHasWater = isBridge || style === 'coast_west' || (style === 'tour_620' && isCoastSeg);
    const rightHasWater = isBridge || style === 'sun_moon_lake' || style === 'coast_north';

    // Sun Moon Lake scenic wooden piers & over-water wooden boardwalks (水社碼頭 / 水上自行車道 / 伊達邵碼頭 / 九蛙木棧道)
    let boardwalkZone: BoardwalkZone = 'none';
    let boardwalkBlend = 0;
    if (style === 'sun_moon_lake') {
      const lapPos = i < finishIndex ? i % lapSegs : 0;
      const lapPct = lapPos / Math.max(1, lapSegs);
      const rampSegs = 8;
      const calcBlend = (startPct: number, endPct: number): number => {
        const sIdx = Math.floor(startPct * lapSegs);
        const eIdx = Math.floor(endPct * lapSegs);
        if (lapPos < sIdx || lapPos > eIdx) return 0;
        const dIn = lapPos - sIdx;
        const dOut = eIdx - lapPos;
        const edgeDist = Math.min(dIn, dOut);
        if (edgeDist >= rampSegs) return 1;
        return easeInOut(0, 1, edgeDist / rampSegs);
      };

      if (i >= finishIndex || lapPct < 0.055 || lapPct > 0.945) {
        boardwalkZone = 'shuishe_pier';
        if (i >= finishIndex || lapPct < 0.042 || lapPct > 0.958) {
          boardwalkBlend = 1;
        } else if (lapPct < 0.055) {
          boardwalkBlend = easeInOut(1, 0, (lapPct - 0.042) / 0.013);
        } else {
          boardwalkBlend = easeInOut(0, 1, (lapPct - 0.945) / 0.013);
        }
      } else {
        const bXiangshan = calcBlend(0.08, 0.28);
        const bItaThao = calcBlend(0.59, 0.68);
        const bNineFrogs = calcBlend(0.73, 0.785);
        if (bXiangshan > 0) {
          boardwalkZone = 'boardwalk';
          boardwalkBlend = bXiangshan;
        } else if (bItaThao > 0) {
          boardwalkZone = 'itathao_pier';
          boardwalkBlend = bItaThao;
        } else if (bNineFrogs > 0) {
          boardwalkZone = 'nine_frogs_deck';
          boardwalkBlend = bNineFrogs;
        }
      }

      // Warm wooden lakeside lanterns along piers & over-water boardwalk outer rail
      if (boardwalkBlend > 0.85 && i > 8 && i < finishIndex - 6) {
        const lanternStep = boardwalkZone === 'shuishe_pier' || boardwalkZone === 'itathao_pier' ? 14 : 24;
        if (i % lanternStep === 4) {
          const deckExtra = boardwalkZone === 'shuishe_pier' || boardwalkZone === 'itathao_pier' ? 0.54 : 0.42;
          props.push({
            kind: 'lakeside_lantern',
            side: 1,
            offset: 1.08 + deckExtra * boardwalkBlend,
            scale: 0.95,
          });
        }
      }

      // Gently bobbing tour boats & wooden canoes docked along Shuishe Pier, Ita Thao Pier, and calm lake bays
      if (i > 10 && i < finishIndex - 8) {
        if (
          (boardwalkZone === 'shuishe_pier' && i % 16 === 6) ||
          (boardwalkZone === 'itathao_pier' && i % 18 === 8)
        ) {
          props.push({
            kind: 'lake_boat',
            side: 1,
            offset: 2.15 + (i % 3) * 0.24,
            scale: 0.95 + (i % 2) * 0.14,
            label: i % 32 === 6 ? 'tour' : 'canoe',
          });
        } else if (boardwalkZone === 'boardwalk' && i % 46 === 20) {
          props.push({
            kind: 'lake_boat',
            side: 1,
            offset: 2.6 + rng() * 0.6,
            scale: 0.82 + rng() * 0.18,
            label: 'canoe',
          });
        } else if (boardwalkZone === 'none' && i % 85 === 30) {
          props.push({
            kind: 'lake_boat',
            side: 1,
            offset: 2.8 + rng() * 0.8,
            scale: 0.85 + rng() * 0.2,
            label: 'tour',
          });
        }
      }
    }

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

      if (style === 'sun_moon_lake' && i < finishIndex) {
        const lapIdxLocal = i % lapSegs;
        const sprintStartSeg = Math.floor(0.08 * lapSegs);
        const sprintEndSeg = Math.floor(0.18 * lapSegs);
        if (lapIdxLocal === sprintStartSeg) {
          props.push({
            kind: 'sprint_gate_start',
            side: 0,
            offset: 0,
            label: '⚡ 水社段衝刺王・計時起點',
            subLabel: 'SPRINT START',
          });
        } else if (lapIdxLocal === sprintEndSeg) {
          props.push({
            kind: 'sprint_gate_finish',
            side: 0,
            offset: 0,
            label: '👑 水社段衝刺王・計時終點',
            subLabel: 'SPRINT FINISH',
          });
        }
      }

      // Start, Lap Gates & Finish landmarks
    if (i === 6) {
      props.push({
        kind: 'arch_start',
        side: 0,
        offset: 0,
        label: isLapLoop ? `水社碼頭起點・第 1/${totalLaps} 圈` : `${route.highwayCode} ${route.name}`,
      });
    }
    if (style === 'wuling' && i === 12) {
      props.push({
        kind: 'geo_center_monument',
        side: 1,
        offset: 1.38,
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

    // Authentic Taiwan highway milepost signs (varied spacing, alternating sides on inland roads)
    if (i >= nextMileIdx && i < finishIndex - 20 && !isBridge && !lm) {
      let mSide: -1 | 1 = 1;
      if (rightHasWater) mSide = -1;
      else if (leftHasWater) mSide = 1;
      else {
        // Mostly right side like real Taiwan roads, alternating occasionally to left for natural rhythm
        mSide = mileSideToggle % 3 === 0 ? -1 : 1;
        mileSideToggle++;
      }
      if (!isInClearZone(i, mSide)) {
        const kmMark = ((i / finishIndex) * route.realDistanceKm * totalLaps).toFixed(1);
        const elevM = Math.round(route.elevationStartM + (route.elevationPeakM - route.elevationStartM) * pct);
        props.push({
          kind: 'milepost',
          side: mSide,
          offset: 1.24 + rng() * 0.08,
          scale: 0.92 + rng() * 0.16,
          label: `${kmMark}K`,
          subLabel: style === 'wuling' || style === 'fengguizui' ? `${elevM}m` : undefined,
          highwayType: route.highwayType,
          highwayCode: route.highwayCode,
        });
      }
      nextMileIdx = i + Math.max(26, Math.round(baseMileStep * (0.78 + rng() * 0.44)));
    }

    // Taiwan yellow diamond curve warning sign before sharp curves
    if (i >= nextCurveSignIdx && i < finishIndex - 20 && !isBridge && !lm) {
      const aheadCurve = i + 12 < totalSegs ? curves[i + 12] : 0;
      if (Math.abs(aheadCurve) > 2.8 && Math.abs(curves[i]) < 2.2) {
        let outerSide: -1 | 1 = aheadCurve > 0 ? -1 : 1;
        if (outerSide === -1 && leftHasWater) outerSide = 1;
        if (outerSide === 1 && rightHasWater) outerSide = -1;
        if (!isInClearZone(i, outerSide)) {
          props.push({
            kind: 'curve_sign',
            side: outerSide,
            offset: 1.24 + rng() * 0.06,
            scale: 0.92 + rng() * 0.14,
            label: aheadCurve > 0 ? 'R' : 'L',
          });
          nextCurveSignIdx = i + 30 + Math.floor(rng() * 18);
        }
      }
    }

    // Taiwanese 24H convenience store (參考實景台式騎樓超商) cleanly grounded with clear zone around it
    const storeSide = storeIndices.get(i);
    if (storeSide && !isBridge) {
      props.push({
        kind: 'convenience_store',
        side: storeSide,
        offset: 1.24,
        scale: 0.96 + rng() * 0.06,
        label: '24H 補給',
      });
    }

    // Taiwanese roadside architectural scenery (牌樓, 鐵皮屋商街, 廟宇, 木屋咖啡廳)
    const sceneryProp = sceneryBuildingMap.get(i);
    if (sceneryProp && !isBridge) {
      props.push(sceneryProp);
    }

    // Iconic Taiwanese roadside photo landmarks & scenic viewpoints (拍照打卡地標與觀景台)
    const photoProp = photoPropMap.get(i);
    if (photoProp && !isBridge) {
      props.push(photoProp);
    }

    // Taiwanese convex road mirror (反射鏡) at winding mountain/139 corners with natural spacing & outer-bend placement
    if (i >= nextMirrorIdx && i < finishIndex - 22 && !isBridge && !lm) {
      const curCurve = curves[i];
      const shouldPlaceMirror =
        style === 'route_139' || style === 'fengguizui' || style === 'zhongliao'
          ? Math.abs(curCurve) > 0.6 || i === 18 || rng() < 0.55
          : Math.abs(curCurve) > 1.8;
      if (shouldPlaceMirror) {
        let mSide: -1 | 1 = curCurve > 0.2 ? -1 : curCurve < -0.2 ? 1 : (i % 2 === 0 ? -1 : 1);
        if (mSide === -1 && leftHasWater) mSide = 1;
        if (mSide === 1 && rightHasWater) mSide = -1;
        if (!isInClearZone(i, mSide)) {
          props.push({
            kind: 'convex_mirror',
            side: mSide,
            offset: 1.24 + rng() * 0.08,
            scale: 0.88 + rng() * 0.2,
          });
        }
        const mirrorBase = style === 'route_139' ? 36 : 46;
        nextMirrorIdx = i + Math.round(mirrorBase * (0.72 + rng() * 0.56));
      } else {
        nextMirrorIdx = i + 8;
      }
    }

    // Taiwanese concrete utility poles with natural varied spacing & periodic side alternation
    const poleStep = style === 'route_139' ? 28 : 38;
    if (i >= nextPoleIdx && !isBridge && i > 10 && i < finishIndex - 18 && !lm) {
      let poleSide: -1 | 1;
      if (leftHasWater) poleSide = 1;
      else if (rightHasWater) poleSide = -1;
      else {
        // Keep a coherent run of 3-5 poles on one side (so power lines string naturally), then cross to the other side
        poleSide = poleSideToggle === -1 ? -1 : 1;
        poleRunCount++;
        if (poleRunCount >= 4) {
          poleRunCount = 0;
          poleSideToggle = -poleSideToggle;
        }
      }
      if (!isInClearZone(i, poleSide)) {
        props.push({
          kind: 'utility_pole',
          side: poleSide,
          offset: 1.32 + rng() * 0.08,
          scale: 0.92 + rng() * 0.14,
        });
      }
      nextPoleIdx = i + Math.max(18, Math.round(poleStep * (0.76 + rng() * 0.48)));
    }

    // Coastal concrete tetrapods (消波塊) lining seawalls on Taiwan coastal routes with organic clusters
    if (!isBridge && isCoastSeg && i >= nextTetrapodIdx && i < finishIndex - 12) {
      const oceanSide: -1 | 1 = style === 'coast_north' ? 1 : -1;
      props.push({
        kind: 'tetrapod',
        side: oceanSide,
        offset: 1.26 + rng() * 0.14,
        scale: 0.85 + rng() * 0.34,
      });
      nextTetrapodIdx = i + 8 + Math.floor(rng() * 10);
    }

    // Coastal wind turbines (風力發電風車) along ocean/levee side on coastal highways
    if (!isBridge && isCoastSeg && i >= nextTurbineIdx && i < finishIndex - 20) {
      const oceanSide: -1 | 1 = style === 'coast_north' ? 1 : -1;
      props.push({
        kind: 'wind_turbine',
        side: oceanSide,
        offset: 1.85 + rng() * 0.55,
        scale: 0.88 + rng() * 0.24,
      });
      nextTurbineIdx = i + 26 + Math.floor(rng() * 20);
    }

    // Route-specific roadside scenery props (trees, green tunnel, rural palms)
    if (!isBridge && i !== finishIndex && i !== 6) {
      if (isGreenTunnel) {
        if (i % 6 === 0 && !isInClearZone(i, -1) && !isInClearZone(i, 1)) {
          props.push({
            kind: 'green_tunnel',
            side: 0,
            offset: 0,
            scale: 0.92 + rng() * 0.16,
          });
        }
      } else {
        // Independent left & right tree/flora cursors so left and right sides never look mirrored/robotic
        const pickTreeKind = ():
          | 'palm'
          | 'pine'
          | 'betel_palm'
          | 'banana_tree'
          | 'taiwan_hemlock'
          | 'yushan_bamboo'
          | 'alpine_rhododendron' => {
          if (style === 'zhongliao') {
            const r = rng();
            if (r < 0.44) return 'betel_palm';
            if (r < 0.8) return 'banana_tree';
            return 'palm';
          }
          if (style === 'sun_moon_lake') return rng() < 0.58 ? 'pine' : 'palm';
          if (style === 'coast_west' || style === 'coast_north') return 'palm';
          if (style === 'wuling') {
            // Altitude-zoned Taiwan alpine flora:
            // < 40% (~1400m): mountain pine
            // 40%–65% (~1400–2100m): 台灣鐵杉 (Taiwan Hemlock) + pine
            // 65%–82% (~2100–2780m): 台灣鐵杉 thinning into 玉山箭竹草原 & 高山杜鵑
            // >= 82% (>2780m, 鳶峰→昆陽→武嶺 3275m): treeless alpine tundra with 玉山箭竹 & 高山杜鵑
            const r = rng();
            if (pct < 0.4) return r < 0.22 ? 'taiwan_hemlock' : 'pine';
            if (pct < 0.65) {
              if (r < 0.58) return 'taiwan_hemlock';
              if (r < 0.82) return 'pine';
              return 'yushan_bamboo';
            }
            if (pct < 0.82) {
              if (r < 0.34) return 'taiwan_hemlock';
              if (r < 0.74) return 'yushan_bamboo';
              return 'alpine_rhododendron';
            }
            // High-alpine tundra (>2780m): Yushan dwarf bamboo & blooming Alpine Rhododendron
            return r < 0.64 ? 'yushan_bamboo' : 'alpine_rhododendron';
          }
          if (style === 'tour_620') return isCoastSeg ? 'palm' : 'pine';
          if (route.propStyle === 'palm') return 'palm';
          if (route.propStyle === 'pine') return 'pine';
          return rng() < 0.38 ? 'palm' : 'pine';
        };

        const allowTreeAtPct = (side: -1 | 1): boolean => {
          if (side === -1 && leftHasWater) return false;
          if (side === 1 && rightHasWater) return false;
          if (isInClearZone(i, side)) return false;
          return true;
        };

        const treeStepBase =
          style === 'wuling' && pct >= 0.65
            ? 7
            : style === 'wuling' && pct >= 0.42
              ? 9
              : style === 'route_139'
                ? 6
                : style === 'zhongliao'
                  ? 5
                  : isCoastSeg
                    ? 8
                    : 7;

        const wulingSpawnChance = style === 'wuling' && pct >= 0.42 ? 0.72 : 0.85;

        if (i >= nextTreeLeftIdx) {
          if (allowTreeAtPct(-1) && rng() < wulingSpawnChance) {
            const kind = pickTreeKind();
            const isLowFlora = kind === 'yushan_bamboo' || kind === 'alpine_rhododendron';
            props.push({
              kind,
              side: -1,
              offset: isLowFlora ? 1.3 + rng() * 0.65 : 1.44 + rng() * 0.72,
              scale: 0.84 + rng() * 0.34,
            });
          }
          nextTreeLeftIdx = i + Math.max(3, Math.round(treeStepBase * (0.65 + rng() * 0.75)));
        }

        if (i >= nextTreeRightIdx) {
          if (allowTreeAtPct(1) && rng() < (style === 'wuling' && pct >= 0.62 ? 0.6 : wulingSpawnChance)) {
            const kind = pickTreeKind();
            const isLowFlora = kind === 'yushan_bamboo' || kind === 'alpine_rhododendron';
            props.push({
              kind,
              side: 1,
              offset: isLowFlora ? 1.3 + rng() * 0.65 : 1.44 + rng() * 0.72,
              scale: 0.84 + rng() * 0.34,
            });
          }
          nextTreeRightIdx = i + Math.max(3, Math.round(treeStepBase * (0.65 + rng() * 0.75)));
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
      boardwalkZone: boardwalkZone !== 'none' ? boardwalkZone : undefined,
      boardwalkBlend: boardwalkBlend > 0.001 ? boardwalkBlend : undefined,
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
    photoSpots,
    minimapPoints,
    trackLength: finishZ,
    lapLength: lapSegs * SEGMENT_LENGTH,
    totalLaps,
    isLapLoop,
    stormStartZ,
    stormEndZ,
  };
}
