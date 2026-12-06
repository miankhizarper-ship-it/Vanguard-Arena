import type {
  AiDifficultyProfile,
  BundleDefinition,
  BundleId,
  GunSkinDefinition,
  MapDefinition,
  MapId,
  MissionDefinition,
  SkinId,
  WeaponDefinition,
  WeaponId,
} from './types';
import {MusicTrack} from './utils/helper';

/** Game visual theme tokens. */
export const THEME = {
  fontFamily: "'Rajdhani', 'Orbitron', system-ui, sans-serif",
  displayFont: "'Orbitron', 'Rajdhani', system-ui, sans-serif",
  primary: '#f59e0b',
  secondary: '#06b6d4',
  blueTeam: '#38bdf8',
  redTeam: '#f43f5e',
  surface: '#0b1120',
  panel: '#111827',
  border: '#334155',
} as const;

/** Game configuration schema. */
export const CONFIG = {
  // --- Game ---
  title: {
    value: 'Vanguard Arena',
    type: 'string',
    label: 'Game Title',
    group: 'GAME',
  },
  baseCanvasWidth: {
    value: 1280,
    type: 'number',
    label: 'Base Canvas Width',
    group: 'GAME',
  },
  baseCanvasHeight: {
    value: 720,
    type: 'number',
    label: 'Base Canvas Height',
    group: 'GAME',
  },

  // --- Rules ---
  targetKills: {
    value: 40,
    type: 'number',
    label: 'TDM Target Kills',
    group: 'Rules',
    min: 15,
    max: 60,
    step: 5,
  },
  playerHealth: {
    value: 100,
    type: 'number',
    label: 'Player Max Health',
    group: 'Rules',
    min: 60,
    max: 150,
    step: 10,
  },
  spawnProtectSec: {
    value: 3.0,
    type: 'number',
    label: 'Spawn Shield (s)',
    group: 'Rules',
    min: 1.0,
    max: 5.0,
    step: 0.5,
  },
  respawnDelaySec: {
    value: 2.5,
    type: 'number',
    label: 'Respawn Delay (s)',
    group: 'Rules',
    min: 1.0,
    max: 5.0,
    step: 0.5,
  },

  // --- Camera ---
  fov: {
    value: 72,
    type: 'number',
    label: 'Field of View',
    group: 'Camera',
    min: 55,
    max: 95,
    step: 1,
  },
  cameraX: {
    value: 0,
    type: 'number',
    label: 'Camera X',
    group: 'Camera',
  },
  cameraY: {
    value: 1.7,
    type: 'number',
    label: 'Camera Y',
    group: 'Camera',
  },
  cameraZ: {
    value: 4.5,
    type: 'number',
    label: 'Camera Z',
    group: 'Camera',
  },

  // --- Visuals / Theme ---
  backgroundColor: {
    value: '#182230',
    type: 'color',
    label: 'Background Color',
    group: 'THEME',
  },
  primaryColor: {
    value: '#f59e0b',
    type: 'color',
    label: 'Primary Color',
    group: 'THEME',
  },
  fontFamily: {
    value: "'Rajdhani', system-ui, sans-serif",
    type: 'string',
    label: 'Font Family',
    group: 'THEME',
  },
  ambientColor: {
    value: '#94b8d8',
    type: 'color',
    label: 'Ambient Light Color',
    group: 'Visuals',
  },
  ambientIntensity: {
    value: 1.7,
    type: 'number',
    label: 'Ambient Intensity',
    group: 'Visuals',
    min: 1.5,
    max: 4.0,
    step: 0.1,
  },
  sunColor: {
    value: '#fff3dc',
    type: 'color',
    label: 'Sun Color',
    group: 'Visuals',
  },
  sunIntensity: {
    value: 3.6,
    type: 'number',
    label: 'Sun Intensity',
    group: 'Visuals',
    min: 3.0,
    max: 8.0,
    step: 0.2,
  },
  hemiSkyColor: {
    value: '#b8d9f8',
    type: 'color',
    label: 'Hemisphere Sky Color',
    group: 'Visuals',
  },
  hemiGroundColor: {
    value: '#5b5247',
    type: 'color',
    label: 'Hemisphere Ground Color',
    group: 'Visuals',
  },
  hemiIntensity: {
    value: 1.1,
    type: 'number',
    label: 'Hemisphere Intensity',
    group: 'Visuals',
    min: 0.5,
    max: 2.5,
    step: 0.1,
  },

  // --- Physics ---
  gravity: {
    value: -22,
    type: 'number',
    label: 'Gravity',
    group: 'Physics',
    min: -35,
    max: -10,
    step: 1,
  },
  playerSpeed: {
    value: 8.6,
    type: 'number',
    label: 'Move Speed',
    group: 'Physics',
    min: 5.5,
    max: 12.0,
    step: 0.5,
  },
  crouchSpeed: {
    value: 4.7,
    type: 'number',
    label: 'Crouch Speed',
    group: 'Physics',
    min: 3.0,
    max: 7.0,
    step: 0.2,
  },
  jumpVelocity: {
    value: 8.2,
    type: 'number',
    label: 'Jump Force',
    group: 'Physics',
    min: 5.5,
    max: 11.0,
    step: 0.5,
  },

  // --- Controls (constants.ts-only) ---
  touchDeadZone: {
    value: 0.14,
    type: 'number',
    label: 'Touch Stick Dead Zone',
    group: 'CONTROLS',
    min: 0.05,
    max: 0.3,
    step: 0.01,
  },
  touchSteerExpo: {
    value: 1.5,
    type: 'number',
    label: 'Touch Stick Expo',
    group: 'CONTROLS',
    min: 1.0,
    max: 2.2,
    step: 0.1,
  },
  steerRate: {
    value: 14,
    type: 'number',
    label: 'Movement Accel Rate',
    group: 'CONTROLS',
  },
  steerReturnRate: {
    value: 18,
    type: 'number',
    label: 'Movement Decel Rate',
    group: 'CONTROLS',
  },
  stickRadiusPx: {
    value: 58,
    type: 'number',
    label: 'Virtual Stick Radius',
    group: 'CONTROLS',
  },
  aimAssistDegrees: {
    value: 7.5,
    type: 'number',
    label: 'Touch Aim Assist Cone',
    group: 'CONTROLS',
  },

  // --- System ---
  targetFPS: {
    value: 60,
    type: 'number',
    label: 'Target FPS',
    group: 'SYSTEM',
  },
  stepMs: {
    value: 1000 / 60,
    type: 'number',
    label: 'Step MS',
    group: 'SYSTEM',
  },
  maxSubSteps: {
    value: 5,
    type: 'number',
    label: 'Max Sub Steps',
    group: 'SYSTEM',
  },

  // --- Audio ---
  defaultMusicVolume: {
    value: 0.14,
    type: 'number',
    label: 'Music Volume',
    group: 'AUDIO',
    min: 0,
    max: 0.5,
    step: 0.02,
  },
  defaultSfxVolume: {
    value: 0.6,
    type: 'number',
    label: 'SFX Volume',
    group: 'AUDIO',
    min: 0,
    max: 1.0,
    step: 0.05,
  },
  backgroundMusicUrl: {
    value:
      'https://storage.googleapis.com/assets-gen-playground/musiclibrary/rock_riff.mp3',
    type: 'string',
    label: 'Background Music URL',
    group: 'AUDIO',
  },
};

const {playgroundConfig} = globalThis as {
  playgroundConfig?: Record<string, unknown>;
};
if (playgroundConfig) {
  for (const [key, value] of Object.entries(playgroundConfig)) {
    if (key in CONFIG) {
      Object.assign(CONFIG[key as keyof typeof CONFIG], {value});
    }
  }
}

export type ConfigKey = keyof typeof CONFIG;

export function getConfig<K extends ConfigKey>(
  key: K,
): (typeof CONFIG)[K]['value'] {
  return CONFIG[key].value;
}

export const PRESETS = {};

// ============================================================================
// 2 Selectable 3D TDM Arena Maps
// ============================================================================

export const MAPS: readonly MapDefinition[] = [
  {
    id: 'warehouse',
    name: 'Tactical Warehouse',
    subtitle: 'Symmetric containers, wooden crates & dual side catwalks',
    skyColor: '#1d293a',
    fogColor: '#1d293a',
    ambientColor: '#9ec2e4',
    ambientIntensity: 1.85,
    sunColor: '#fff4df',
    sunIntensity: 3.7,
    hemiSkyColor: '#c4e0fb',
    hemiGroundColor: '#5c5347',
    hemiIntensity: 1.15,
    accentColor: '#38bdf8',
  },
  {
    id: 'neon_yard',
    name: 'Neon Industrial Yard',
    subtitle: 'Open-air twilight crane depot, central bridge & flank tunnels',
    skyColor: '#13172e',
    fogColor: '#171d38',
    ambientColor: '#8da8df',
    ambientIntensity: 1.75,
    sunColor: '#d8e6ff',
    sunIntensity: 3.3,
    hemiSkyColor: '#7c93e8',
    hemiGroundColor: '#3d3352',
    hemiIntensity: 1.1,
    accentColor: '#c084fc',
  },
];

export const MAP_MAP: Record<MapId, MapDefinition> = {
  warehouse: MAPS[0],
  neon_yard: MAPS[1],
};

// ============================================================================
// Progression & Exact Level-Scaled AI Difficulty
// ============================================================================

/** Exact formula: Level = Math.floor(Math.sqrt(xp / 50)) + 1 */
export function calculateLevelFromXp(xp: number): number {
  const safeXp = Math.max(0, Number.isFinite(xp) ? xp : 0);
  return Math.floor(Math.sqrt(safeXp / 50)) + 1;
}

export function getXpThresholdForLevel(level: number): number {
  const lvl = Math.max(1, Math.floor(level));
  return (lvl - 1) * (lvl - 1) * 50;
}

export function getLevelProgress(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progress: number;
} {
  const level = calculateLevelFromXp(xp);
  const startXp = getXpThresholdForLevel(level);
  const endXp = getXpThresholdForLevel(level + 1);
  const span = Math.max(1, endXp - startXp);
  const progress = Math.max(0, Math.min(1, (xp - startXp) / span));
  return {
    level,
    currentLevelXp: Math.max(0, Math.floor(xp - startXp)),
    nextLevelXp: span,
    progress,
  };
}

/**
 * Levels 1-2: Recruit (moderate reaction delay, basic strafing, forgiving aim)
 * Levels 3-5: Veteran (faster acquisition, active cover usage, burst firing, flanking)
 * Levels 6+: Elite/Master (fast reactions, accurate mid-long tracking, low-HP retreats, coordinated pushes)
 */
export function getAiDifficultyForLevel(
  level: number,
  assistEnabled = false,
): AiDifficultyProfile {
  const lvl = Math.max(1, Math.floor(level));
  const assistScale = assistEnabled ? 0.8 : 1.0;

  if (lvl <= 2) {
    const sub = lvl === 2 ? 0.12 : 0;
    return {
      tierName: 'RECRUIT AI',
      tierLabel: 'Recruit (Lv 1-2)',
      tierColor: '#22c55e',
      reactionDelay: (0.68 - sub) / assistScale,
      aimSpreadRad: (0.092 - sub * 0.08) / assistScale,
      longRangeAccuracy: 0.44 * assistScale,
      strafeSpeed: 2.3 * assistScale,
      coverUsageChance: 0.2,
      flankChance: 0.15,
      retreatHpThreshold: 0, // Recruits don't tactically retreat
      burstShots: 3,
      botSpeed: 4.8 * assistScale,
    };
  }

  if (lvl <= 5) {
    const sub = (lvl - 3) / 2; // 0..1 across Lv 3..5
    return {
      tierName: 'VETERAN AI',
      tierLabel: 'Veteran (Lv 3-5)',
      tierColor: '#f59e0b',
      reactionDelay: (0.46 - sub * 0.12) / assistScale,
      aimSpreadRad: (0.062 - sub * 0.015) / assistScale,
      longRangeAccuracy: (0.64 + sub * 0.1) * assistScale,
      strafeSpeed: (3.4 + sub * 0.6) * assistScale,
      coverUsageChance: 0.55 + sub * 0.15,
      flankChance: 0.45 + sub * 0.15,
      retreatHpThreshold: 18,
      burstShots: 4,
      botSpeed: (5.6 + sub * 0.5) * assistScale,
    };
  }

  // Levels 6+: Elite / Master
  const masterScale = Math.min(1, (lvl - 6) / 6);
  const isMaster = lvl >= 10;
  return {
    tierName: isMaster ? 'MASTER AI' : 'ELITE AI',
    tierLabel: isMaster ? 'Master (Lv 10+)' : 'Elite (Lv 6+)',
    tierColor: isMaster ? '#f43f5e' : '#a855f7',
    reactionDelay: (0.28 - masterScale * 0.08) / assistScale,
    aimSpreadRad: (0.038 - masterScale * 0.014) / assistScale,
    longRangeAccuracy: Math.min(0.94, (0.82 + masterScale * 0.12) * assistScale),
    strafeSpeed: (4.4 + masterScale * 0.8) * assistScale,
    coverUsageChance: 0.78 + masterScale * 0.12,
    flankChance: 0.72 + masterScale * 0.15,
    retreatHpThreshold: 36, // Retreats behind cover when low HP!
    burstShots: 5,
    botSpeed: (6.3 + masterScale * 0.6) * assistScale,
  };
}

// ============================================================================
// Modular 3D Character Bundles
// ============================================================================

export const BUNDLES: readonly BundleDefinition[] = [
  {
    id: 'recruit_slate',
    name: 'Recruit Slate',
    price: 0,
    rarity: 'Standard',
    description:
      'Charcoal tactical shirt, dark cargo pants, combat boots & standard headset.',
    helmetColor: '#334155',
    visorColor: '#38bdf8',
    visorEmissive: '#0ea5e9',
    torsoColor: '#475569',
    armorPlateColor: '#1e293b',
    pantsColor: '#334155',
    bootsColor: '#0f172a',
    accentColor: '#94a3b8',
    skinTone: '#d6a684',
    backGear: 'pack',
  },
  {
    id: 'crimson_shadow',
    name: 'Crimson Shadow Bundle',
    price: 600,
    rarity: 'Rare',
    description:
      'Matte obsidian stealth armor, crimson shoulder plates, glowing red visor & shadow back-rig.',
    helmetColor: '#14151a',
    visorColor: '#ff1f44',
    visorEmissive: '#ef4444',
    torsoColor: '#18181f',
    armorPlateColor: '#b91c1c',
    pantsColor: '#17171c',
    bootsColor: '#0b0b0f',
    accentColor: '#ef4444',
    skinTone: '#c69574',
    backGear: 'blades',
  },
  {
    id: 'cyber_neon',
    name: 'Cyber Neon Operative',
    price: 900,
    rarity: 'Epic',
    description:
      'Deep navy cyber-suit with electric cyan & purple neon trim, holographic visor & sleek boots.',
    helmetColor: '#0f172a',
    visorColor: '#22d3ee',
    visorEmissive: '#06b6d4',
    torsoColor: '#1e1b4b',
    armorPlateColor: '#312e81',
    pantsColor: '#172554',
    bootsColor: '#0c0a24',
    accentColor: '#c084fc',
    skinTone: '#d8ab88',
    backGear: 'holo_core',
  },
  {
    id: 'desert_gold',
    name: 'Desert Gold Striker',
    price: 1200,
    rarity: 'Epic',
    description:
      'Sand-tan & obsidian tactical vest paired with forged gold gauntlets & desert scarf/hood.',
    helmetColor: '#c29b61',
    visorColor: '#fbbf24',
    visorEmissive: '#d97706',
    torsoColor: '#b68d54',
    armorPlateColor: '#1c1917',
    pantsColor: '#8d6e43',
    bootsColor: '#292524',
    accentColor: '#f59e0b',
    skinTone: '#b8825a',
    backGear: 'cloak_pack',
    hasHood: true,
  },
  {
    id: 'arctic_frost',
    name: 'Arctic Frost Recon',
    price: 1500,
    rarity: 'Epic',
    description:
      'White & ice-blue winter recon suit, tinted snow goggles & frost-plated chest rig.',
    helmetColor: '#e2e8f0',
    visorColor: '#7dd3fc',
    visorEmissive: '#38bdf8',
    torsoColor: '#f1f5f9',
    armorPlateColor: '#94a3b8',
    pantsColor: '#cbd5e1',
    bootsColor: '#334155',
    accentColor: '#38bdf8',
    skinTone: '#e2b898',
    backGear: 'frost_rig',
    hasGoggles: true,
  },
  {
    id: 'phantom_sovereign',
    name: 'Phantom Sovereign',
    price: 2200,
    rarity: 'Legendary',
    description:
      'Black-and-gold royal tactical exosuit, glowing gold crown-visor & energy back-thruster vents.',
    helmetColor: '#0a0a0d',
    visorColor: '#fde047',
    visorEmissive: '#f59e0b',
    torsoColor: '#111116',
    armorPlateColor: '#eab308',
    pantsColor: '#0d0d12',
    bootsColor: '#09090b',
    accentColor: '#facc15',
    skinTone: '#caa07d',
    backGear: 'exo_vents',
    hasCrownVisor: true,
  },
];

export const BUNDLE_MAP: Record<BundleId, BundleDefinition> = BUNDLES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<BundleId, BundleDefinition>,
);

// ============================================================================
// 3 Primary Weapons (Exact Damage Specs)
// ============================================================================

export const WEAPONS: readonly WeaponDefinition[] = [
  {
    id: 'm4_vanguard',
    name: 'M4-Vanguard',
    category: 'Assault Rifle',
    scopeLabel: '2.5x Holo',
    scopeZoom: 2.5,
    scopeFov: 36,
    damage: 28,
    headshotDamage: 52,
    headshotMultiplier: 52 / 28,
    fireRate: 9.2,
    magSize: 30,
    reloadTime: 1.6,
    projectileSpeed: 165,
    bulletDrop: 3.1,
    recoilPitch: 0.016,
    recoilYaw: 0.008,
    spreadHip: 0.021,
    spreadAds: 0.004,
    autoFire: true,
    rangeRating: 82,
    damageRating: 74,
    mobilityRating: 78,
  },
  {
    id: 'vector_x9',
    name: 'Vector-X9',
    category: 'SMG',
    scopeLabel: '1.5x Reflex',
    scopeZoom: 1.5,
    scopeFov: 50,
    damage: 21,
    headshotDamage: 38,
    headshotMultiplier: 38 / 21,
    fireRate: 14.8,
    magSize: 36,
    reloadTime: 1.3,
    projectileSpeed: 138,
    bulletDrop: 4.2,
    recoilPitch: 0.011,
    recoilYaw: 0.011,
    spreadHip: 0.024,
    spreadAds: 0.008,
    autoFire: true,
    rangeRating: 58,
    damageRating: 60,
    mobilityRating: 96,
  },
  {
    id: 'awm_apex',
    name: 'AWM-Apex',
    category: 'Bolt-Action Sniper',
    scopeLabel: '6x Rangefinder',
    scopeZoom: 6.0,
    scopeFov: 15,
    damage: 95,
    headshotDamage: 160,
    headshotMultiplier: 160 / 95,
    fireRate: 0.88,
    magSize: 5,
    reloadTime: 2.2,
    projectileSpeed: 245,
    bulletDrop: 2.0,
    recoilPitch: 0.064,
    recoilYaw: 0.013,
    spreadHip: 0.045,
    spreadAds: 0.0006,
    autoFire: false,
    rangeRating: 99,
    damageRating: 99,
    mobilityRating: 62,
  },
];

export const WEAPON_MAP: Record<WeaponId, WeaponDefinition> = WEAPONS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<WeaponId, WeaponDefinition>,
);

// ============================================================================
// 6 Gun Skins & Supply Crate Price
// ============================================================================

export const SUPPLY_CRATE_COST = 500;

export const GUN_SKINS: readonly GunSkinDefinition[] = [
  {
    id: 'standard_matte',
    name: 'Standard Matte',
    price: 0,
    rarity: 'Standard',
    description: 'Factory anodized gunmetal receiver and polymer furniture.',
    primaryColor: '#2c333f',
    secondaryColor: '#1b2029',
    accentColor: '#64748b',
    emissiveColor: '#000000',
    emissiveIntensity: 0,
    metalness: 0.55,
    roughness: 0.52,
    pattern: 'matte',
  },
  {
    id: 'obsidian_gold',
    name: 'Obsidian Gold',
    price: 400,
    rarity: 'Rare',
    description: 'Polished obsidian chassis engraved with 24k gold rails and bolt.',
    primaryColor: '#121318',
    secondaryColor: '#202129',
    accentColor: '#f59e0b',
    emissiveColor: '#b45309',
    emissiveIntensity: 0.25,
    metalness: 0.82,
    roughness: 0.24,
    pattern: 'gold_trim',
  },
  {
    id: 'crimson_viper',
    name: 'Crimson Viper',
    price: 550,
    rarity: 'Rare',
    description: 'Blood-red hex scale finish with charcoal tactical accents.',
    primaryColor: '#991b1b',
    secondaryColor: '#18181b',
    accentColor: '#f43f5e',
    emissiveColor: '#dc2626',
    emissiveIntensity: 0.35,
    metalness: 0.62,
    roughness: 0.36,
    pattern: 'viper',
  },
  {
    id: 'arctic_camo',
    name: 'Arctic Camo',
    price: 650,
    rarity: 'Epic',
    description: 'Angular frost-white & glacial slate digital camouflage coat.',
    primaryColor: '#e2e8f0',
    secondaryColor: '#64748b',
    accentColor: '#38bdf8',
    emissiveColor: '#0284c7',
    emissiveIntensity: 0.2,
    metalness: 0.35,
    roughness: 0.48,
    pattern: 'arctic_camo',
  },
  {
    id: 'neon_pulse',
    name: 'Neon Pulse',
    price: 750,
    rarity: 'Epic',
    description: 'Midnight synth carbon body laced with glowing cyan & magenta circuits.',
    primaryColor: '#0f172a',
    secondaryColor: '#3b0764',
    accentColor: '#22d3ee',
    emissiveColor: '#06b6d4',
    emissiveIntensity: 0.85,
    metalness: 0.68,
    roughness: 0.28,
    pattern: 'neon_grid',
  },
  {
    id: 'dragon_flame',
    name: 'Dragon Flame',
    price: 1100,
    rarity: 'Legendary',
    description: 'Molten magma scales and glowing ember vents forged in fire.',
    primaryColor: '#450a0a',
    secondaryColor: '#ea580c',
    accentColor: '#fde047',
    emissiveColor: '#f97316',
    emissiveIntensity: 0.95,
    metalness: 0.72,
    roughness: 0.26,
    pattern: 'dragon_flame',
  },
];

export const SKIN_MAP: Record<SkinId, GunSkinDefinition> = GUN_SKINS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<SkinId, GunSkinDefinition>,
);

// ============================================================================
// Events / Active TDM Missions
// ============================================================================

export const EVENTS_MISSIONS: readonly MissionDefinition[] = [
  {
    id: 'mission_elim_15',
    title: 'Arena Eliminations',
    description: 'Score 15 eliminations in 4v4 TDM matches.',
    statKey: 'totalKills',
    target: 15,
    rewardCoins: 400,
  },
  {
    id: 'mission_win_3',
    title: 'TDM Champion',
    description: 'Win 3 4v4 TDM matches with your squad.',
    statKey: 'totalWins',
    target: 3,
    rewardCoins: 650,
  },
  {
    id: 'mission_headshot_5',
    title: 'Precision Marksman',
    description: 'Land 5 headshot eliminations at any range.',
    statKey: 'totalHeadshots',
    target: 5,
    rewardCoins: 450,
  },
  {
    id: 'mission_matches_3',
    title: 'Frontline Veteran',
    description: 'Complete 3 full 4v4 TDM matches on any map.',
    statKey: 'totalMatches',
    target: 3,
    rewardCoins: 500,
  },
  {
    id: 'mission_elim_50',
    title: 'Warehouse Dominator',
    description: 'Score 50 career eliminations across TDM battles.',
    statKey: 'totalKills',
    target: 50,
    rewardCoins: 850,
  },
  {
    id: 'mission_headshot_20',
    title: 'Apex Deadeye',
    description: 'Land 20 career headshot eliminations.',
    statKey: 'totalHeadshots',
    target: 20,
    rewardCoins: 900,
  },
];

export const BLUE_BOT_NAMES = ['NOVA-01', 'KESTREL', 'VECTOR-7'];
export const RED_BOT_NAMES = ['VIPER-X', 'JACKAL', 'REAPER-9', 'SPECTRE'];

export const AVAILABLE_MUSIC_TRACKS: readonly MusicTrack[] = [
  {
    name: 'rock_riff',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/rock_riff.mp3',
    description: 'A track with a fast-paced, high-energy rock riff.',
  },
  {
    name: 'grid_runner',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/grid_runner.mp3',
    description: 'A cyberpunk-style track with a fast-paced, high-energy beat.',
  },
  {
    name: 'titan_clash',
    url: 'https://storage.googleapis.com/assets-gen-playground/musiclibrary/titan_clash.mp3',
    description: 'Epic, relentless orchestral battle music with war drums and brass.',
  },
];
