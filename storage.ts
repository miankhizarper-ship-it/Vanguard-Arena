import type {
  BundleId,
  MapId,
  MatchRecord,
  MobileButtonScale,
  MobileLayoutPreset,
  PlayerProfile,
  PlayerSettings,
  SkinId,
  WeaponId,
} from './types';

const STORAGE_KEY = 'vanguard_arena_profile_v2';

export const DEFAULT_SETTINGS: PlayerSettings = {
  generalSens: 1.0,
  scopeSens: 0.65,
  touchSens: 1.15,
  holdToScope: false,
  sfxVolume: 0.6,
  sfxMuted: false,
  controlsScheme: 'Tactical',
  mobileButtonScale: 'standard',
  mobileLayoutPreset: 'standard',
};

export function createDefaultProfile(): PlayerProfile {
  return {
    playerName: 'VANGUARD_01',
    xp: 0,
    coins: 1000, // 1000 starter coins
    selectedMap: 'warehouse',
    ownedBundles: ['recruit_slate'],
    equippedBundle: 'recruit_slate',
    ownedSkins: ['standard_matte'],
    equippedWeapon: 'm4_vanguard',
    equippedSkins: {
      m4_vanguard: 'standard_matte',
      vector_x9: 'standard_matte',
      awm_apex: 'standard_matte',
    },
    matchHistory: [],
    missionStats: {
      totalKills: 0,
      totalWins: 0,
      totalHeadshots: 0,
      totalMatches: 0,
    },
    claimedMissions: [],
    settings: {...DEFAULT_SETTINGS},
  };
}

export function loadPlayerProfile(): PlayerProfile {
  const fallback = createDefaultProfile();
  if (typeof window === 'undefined' || !window.localStorage) return fallback;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem('vanguard_arena_profile_v1');
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const ownedBundles = Array.isArray(parsed.ownedBundles)
      ? Array.from(new Set<BundleId>(['recruit_slate', ...parsed.ownedBundles]))
      : fallback.ownedBundles;
    const ownedSkins = Array.isArray(parsed.ownedSkins)
      ? Array.from(new Set<SkinId>(['standard_matte', ...parsed.ownedSkins]))
      : fallback.ownedSkins;

    const equippedBundle: BundleId =
      parsed.equippedBundle && ownedBundles.includes(parsed.equippedBundle)
        ? parsed.equippedBundle
        : 'recruit_slate';

    const validWeapons: WeaponId[] = ['m4_vanguard', 'vector_x9', 'awm_apex'];
    const equippedWeapon: WeaponId =
      parsed.equippedWeapon && validWeapons.includes(parsed.equippedWeapon)
        ? parsed.equippedWeapon
        : 'm4_vanguard';

    const selectedMap: MapId =
      parsed.selectedMap === 'neon_yard' ? 'neon_yard' : 'warehouse';

    const rawEqSkins = parsed.equippedSkins ?? ({} as Record<WeaponId, SkinId>);
    const equippedSkins: Record<WeaponId, SkinId> = {
      m4_vanguard: ownedSkins.includes(rawEqSkins.m4_vanguard)
        ? rawEqSkins.m4_vanguard
        : 'standard_matte',
      vector_x9: ownedSkins.includes(rawEqSkins.vector_x9)
        ? rawEqSkins.vector_x9
        : 'standard_matte',
      awm_apex: ownedSkins.includes(rawEqSkins.awm_apex)
        ? rawEqSkins.awm_apex
        : 'standard_matte',
    };

    const matchHistory: MatchRecord[] = Array.isArray(parsed.matchHistory)
      ? parsed.matchHistory.slice(0, 40).map((m) => ({
          ...m,
          mapId: m.mapId === 'neon_yard' ? 'neon_yard' : 'warehouse',
          mapName:
            m.mapName ||
            (m.mapId === 'neon_yard'
              ? 'Neon Industrial Yard'
              : 'Tactical Warehouse'),
          accuracy: typeof m.accuracy === 'number' ? m.accuracy : 0,
          mvpName: m.mvpName || parsed.playerName || 'VANGUARD_01',
          mvpKills: typeof m.mvpKills === 'number' ? m.mvpKills : m.kills || 0,
        }))
      : [];

    const rawStats = parsed.missionStats;
    const missionStats = {
      totalKills:
        typeof rawStats?.totalKills === 'number' &&
        Number.isFinite(rawStats.totalKills)
          ? Math.max(0, Math.floor(rawStats.totalKills))
          : matchHistory.reduce((s, m) => s + (m.kills || 0), 0),
      totalWins:
        typeof rawStats?.totalWins === 'number' &&
        Number.isFinite(rawStats.totalWins)
          ? Math.max(0, Math.floor(rawStats.totalWins))
          : matchHistory.filter((m) => m.result === 'WIN').length,
      totalHeadshots:
        typeof rawStats?.totalHeadshots === 'number' &&
        Number.isFinite(rawStats.totalHeadshots)
          ? Math.max(0, Math.floor(rawStats.totalHeadshots))
          : matchHistory.reduce((s, m) => s + (m.headshots || 0), 0),
      totalMatches:
        typeof rawStats?.totalMatches === 'number' &&
        Number.isFinite(rawStats.totalMatches)
          ? Math.max(0, Math.floor(rawStats.totalMatches))
          : matchHistory.length,
    };

    const rawSettings = parsed.settings ?? DEFAULT_SETTINGS;
    const validScale: MobileButtonScale =
      rawSettings.mobileButtonScale === 'compact' ||
      rawSettings.mobileButtonScale === 'large'
        ? rawSettings.mobileButtonScale
        : 'standard';
    const validPreset: MobileLayoutPreset =
      rawSettings.mobileLayoutPreset === 'elevated' ? 'elevated' : 'standard';

    const settings: PlayerSettings = {
      generalSens:
        typeof rawSettings.generalSens === 'number' &&
        Number.isFinite(rawSettings.generalSens)
          ? Math.max(0.3, Math.min(2.5, rawSettings.generalSens))
          : DEFAULT_SETTINGS.generalSens,
      scopeSens:
        typeof rawSettings.scopeSens === 'number' &&
        Number.isFinite(rawSettings.scopeSens)
          ? Math.max(0.2, Math.min(2.0, rawSettings.scopeSens))
          : DEFAULT_SETTINGS.scopeSens,
      touchSens:
        typeof rawSettings.touchSens === 'number' &&
        Number.isFinite(rawSettings.touchSens)
          ? Math.max(0.3, Math.min(2.5, rawSettings.touchSens))
          : DEFAULT_SETTINGS.touchSens,
      holdToScope: Boolean(rawSettings.holdToScope),
      sfxVolume:
        typeof rawSettings.sfxVolume === 'number' &&
        Number.isFinite(rawSettings.sfxVolume)
          ? Math.max(0, Math.min(1, rawSettings.sfxVolume))
          : DEFAULT_SETTINGS.sfxVolume,
      sfxMuted: Boolean(rawSettings.sfxMuted),
      controlsScheme:
        rawSettings.controlsScheme === 'Classic' ? 'Classic' : 'Tactical',
      mobileButtonScale: validScale,
      mobileLayoutPreset: validPreset,
    };

    return {
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 18)
          : fallback.playerName,
      xp:
        typeof parsed.xp === 'number' && Number.isFinite(parsed.xp)
          ? Math.max(0, Math.floor(parsed.xp))
          : fallback.xp,
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins)
          ? Math.max(0, Math.floor(parsed.coins))
          : fallback.coins,
      selectedMap,
      ownedBundles,
      equippedBundle,
      ownedSkins,
      equippedWeapon,
      equippedSkins,
      matchHistory,
      missionStats,
      claimedMissions: Array.isArray(parsed.claimedMissions)
        ? parsed.claimedMissions.filter(
            (id): id is string => typeof id === 'string',
          )
        : [],
      settings,
    };
  } catch {
    return fallback;
  }
}

export function savePlayerProfile(profile: PlayerProfile): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota or sandbox restrictions.
  }
}

export interface CareerStats {
  matches: number;
  wins: number;
  losses: number;
  winRate: number;
  kills: number;
  deaths: number;
  kdRatio: number;
  headshots: number;
}

/** Computes full career stats strictly from Match History. */
export function computeCareerStats(history: MatchRecord[]): CareerStats {
  const matches = history.length;
  let wins = 0;
  let kills = 0;
  let deaths = 0;
  let headshots = 0;
  for (const m of history) {
    if (m.result === 'WIN') wins += 1;
    kills += m.kills || 0;
    deaths += m.deaths || 0;
    headshots += m.headshots || 0;
  }
  const losses = Math.max(0, matches - wins);
  const winRate = matches > 0 ? Math.round((wins / matches) * 100) : 0;
  const kdRatio = deaths > 0 ? Number((kills / deaths).toFixed(2)) : kills;
  return {
    matches,
    wins,
    losses,
    winRate,
    kills,
    deaths,
    kdRatio,
    headshots,
  };
}
