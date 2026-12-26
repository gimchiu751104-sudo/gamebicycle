import { loadState, registerAutoSave, saveState } from '@pillowfort/web-kit/platform';
import {
  BIKE_CATALOG,
  CHARACTERS,
  DEFAULT_SAVE,
  FRAME_UPGRADES,
  LEGACY_ROUTE_ID_MAP,
  PAINT_COLORS,
  PAINT_FINISHES,
  ROUTES,
  WHEEL_CATALOG,
  WHEEL_UPGRADES,
} from './data';
import type { CharacterId, MedalRecord, PaintColorId, PaintFinishId, SaveData } from './types';

const SAVE_KEY = 'taiwan_cycling_rush_save_v1';

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(n)));
}

export function hydrateSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_SAVE);
  }
  const obj = raw as Record<string, unknown>;
  const validChar = CHARACTERS.some((c) => c.id === obj.selectedCharId)
    ? (obj.selectedCharId as CharacterId)
    : DEFAULT_SAVE.selectedCharId;
  const rawRouteId = typeof obj.selectedRouteId === 'string' ? obj.selectedRouteId : '';
  const mappedRouteId = LEGACY_ROUTE_ID_MAP[rawRouteId] ?? rawRouteId;
  const validRoute = ROUTES.some((r) => r.id === mappedRouteId)
    ? mappedRouteId
    : DEFAULT_SAVE.selectedRouteId;

  const medals: Record<string, MedalRecord> = {};
  if (obj.medals && typeof obj.medals === 'object') {
    for (const [k, v] of Object.entries(obj.medals as Record<string, unknown>)) {
      if (v && typeof v === 'object') {
        const m = v as Record<string, unknown>;
        const mappedKey = LEGACY_ROUTE_ID_MAP[k] ?? k;
        medals[mappedKey] = {
          routeId: mappedKey,
          medalName: String(m.medalName ?? '完賽獎牌'),
          bestRank: clampInt(m.bestRank, 1, 99, 1),
          bestTimeSec: Number.isFinite(Number(m.bestTimeSec)) ? Number(m.bestTimeSec) : 999,
          earnedAt: Number.isFinite(Number(m.earnedAt)) ? Number(m.earnedAt) : Date.now(),
        };
      }
    }
  }

  const frameLevel = clampInt(obj.frameLevel, 0, FRAME_UPGRADES.length - 1, 0);
  const wheelLevel = clampInt(obj.wheelLevel, 0, WHEEL_UPGRADES.length - 1, 0);

  const validBikeIds = new Set(BIKE_CATALOG.map((b) => b.id));
  const ownedBikesSet = new Set<string>(DEFAULT_SAVE.ownedBikeIds);
  if (Array.isArray(obj.ownedBikeIds)) {
    for (const id of obj.ownedBikeIds) {
      if (typeof id === 'string' && validBikeIds.has(id)) ownedBikesSet.add(id);
    }
  }
  // Backward-compatible migration for legacy frameLevel saves
  if (frameLevel >= 2) ownedBikesSet.add('jf_tcr_adv');
  if (frameLevel >= 4) ownedBikesSet.add('jf_tcr_sl');
  if (frameLevel >= 5) ownedBikesSet.add('tw_carbon_legend');

  const selectedBikeId =
    typeof obj.selectedBikeId === 'string' && ownedBikesSet.has(obj.selectedBikeId)
      ? obj.selectedBikeId
      : frameLevel >= 5
        ? 'tw_carbon_legend'
        : frameLevel >= 4
          ? 'jf_tcr_sl'
          : frameLevel >= 2
            ? 'jf_tcr_adv'
            : DEFAULT_SAVE.selectedBikeId;

  const validWheelIds = new Set(WHEEL_CATALOG.map((w) => w.id));
  const ownedWheelsSet = new Set<string>(DEFAULT_SAVE.ownedWheelIds);
  if (Array.isArray(obj.ownedWheelIds)) {
    for (const id of obj.ownedWheelIds) {
      if (typeof id === 'string' && validWheelIds.has(id)) ownedWheelsSet.add(id);
    }
  }
  if (wheelLevel >= 2) ownedWheelsSet.add('sn_ult_c50');
  if (wheelLevel >= 4) ownedWheelsSet.add('sn_da_c50');

  const selectedWheelId =
    typeof obj.selectedWheelId === 'string' && ownedWheelsSet.has(obj.selectedWheelId)
      ? obj.selectedWheelId
      : wheelLevel >= 4
        ? 'sn_da_c50'
        : wheelLevel >= 2
          ? 'sn_ult_c50'
          : DEFAULT_SAVE.selectedWheelId;

  const validColorIds = new Set(PAINT_COLORS.map((c) => c.id));
  const paintColorId: PaintColorId =
    typeof obj.paintColorId === 'string' && validColorIds.has(obj.paintColorId as PaintColorId)
      ? (obj.paintColorId as PaintColorId)
      : DEFAULT_SAVE.paintColorId;

  const validFinishIds = new Set(PAINT_FINISHES.map((f) => f.id));
  const ownedFinishesSet = new Set<PaintFinishId>(DEFAULT_SAVE.ownedFinishes);
  if (Array.isArray(obj.ownedFinishes)) {
    for (const f of obj.ownedFinishes) {
      if (typeof f === 'string' && validFinishIds.has(f as PaintFinishId)) {
        ownedFinishesSet.add(f as PaintFinishId);
      }
    }
  }
  const paintFinishId: PaintFinishId =
    typeof obj.paintFinishId === 'string' && ownedFinishesSet.has(obj.paintFinishId as PaintFinishId)
      ? (obj.paintFinishId as PaintFinishId)
      : DEFAULT_SAVE.paintFinishId;

  const trainingBoosts: Partial<Record<CharacterId, { ftpBonus: number; wPrimeBonusKj: number; sprintBonus: number; sessionsCompleted: number }>> = {};
  if (obj.trainingBoosts && typeof obj.trainingBoosts === 'object') {
    for (const c of CHARACTERS) {
      const entry = (obj.trainingBoosts as Record<string, unknown>)[c.id];
      if (entry && typeof entry === 'object') {
        const e = entry as Record<string, unknown>;
        trainingBoosts[c.id] = {
          ftpBonus: Math.max(0, Math.min(30, Number(e.ftpBonus) || 0)),
          wPrimeBonusKj: Math.max(0, Math.min(4.5, Number(e.wPrimeBonusKj) || 0)),
          sprintBonus: Math.max(0, Math.min(0.35, Number(e.sprintBonus) || 0)),
          sessionsCompleted: clampInt(e.sessionsCompleted, 0, 999, 0),
        };
      }
    }
  }

  return {
    schemaVersion: 2,
    coins: clampInt(obj.coins, 0, 9999999, DEFAULT_SAVE.coins),
    frameLevel,
    wheelLevel,
    selectedBikeId,
    ownedBikeIds: Array.from(ownedBikesSet),
    selectedWheelId,
    ownedWheelIds: Array.from(ownedWheelsSet),
    paintColorId,
    paintFinishId,
    ownedFinishes: Array.from(ownedFinishesSet),
    selectedCharId: validChar,
    selectedRouteId: validRoute,
    medals,
    muted: Boolean(obj.muted),
    totalRaces: clampInt(obj.totalRaces, 0, 99999, 0),
    trainingBoosts,
  };
}

function readLocalFallback(): unknown {
  try {
    const raw = window.localStorage?.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalFallback(data: SaveData): void {
  try {
    window.localStorage?.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore SecurityError in restricted iframes
  }
}

export async function loadPlayerSave(): Promise<SaveData> {
  try {
    const raw = await loadState<SaveData | null>(SAVE_KEY, null);
    if (raw && typeof raw === 'object') {
      return hydrateSave(raw);
    }
    const localRaw = readLocalFallback();
    if (localRaw && typeof localRaw === 'object') {
      return hydrateSave(localRaw);
    }
    return structuredClone(DEFAULT_SAVE);
  } catch {
    const localRaw = readLocalFallback();
    return localRaw ? hydrateSave(localRaw) : structuredClone(DEFAULT_SAVE);
  }
}

export async function persistPlayerSave(data: SaveData): Promise<void> {
  writeLocalFallback(data);
  try {
    await saveState(SAVE_KEY, data);
  } catch {
    // fallback already written to localStorage if available
  }
}

export function bindAutoSave(getSave: () => SaveData): () => void {
  return registerAutoSave(
    () => {
      const snap = getSave();
      writeLocalFallback(snap);
      return { [SAVE_KEY]: snap };
    },
    {
      intervalMs: 12000,
      key: SAVE_KEY,
    },
  );
}
