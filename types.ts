// tslint:disable
/* eslint-disable */
/** 3D Vector. */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** 3D Position as a tuple. */
export type Position3D = [number, number, number];

/** Represents an object in the 3D scene. */
export interface Entity3D {
  id: string | number;
  type?: string;
  position: Vec3 | Position3D;
  rotation?: Vec3 | Position3D;
  scale?: Vec3 | Position3D;
  velocity?: Vec3;
  active?: boolean;
  [key: string]: any;
}

/** Represents a particle in a particle system. */
export interface Particle {
  id: string | number;
  position: Vec3 | Position3D;
  velocity?: Vec3 | Position3D;
  life: number;
  maxLife: number;
  color?: string;
  size?: number;
  [key: string]: any;
}

// ============================================================================
// Vanguard Arena — Domain Types
// ============================================================================

export type MapId = 'warehouse' | 'neon_yard';

export interface MapDefinition {
  id: MapId;
  name: string;
  subtitle: string;
  skyColor: string;
  fogColor: string;
  ambientColor: string;
  ambientIntensity: number;
  sunColor: string;
  sunIntensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  accentColor: string;
}

export type WeaponId = 'm4_vanguard' | 'vector_x9' | 'awm_apex';

export type BundleId =
  | 'recruit_slate'
  | 'crimson_shadow'
  | 'cyber_neon'
  | 'desert_gold'
  | 'arctic_frost'
  | 'phantom_sovereign';

export type SkinId =
  | 'standard_matte'
  | 'obsidian_gold'
  | 'crimson_viper'
  | 'neon_pulse'
  | 'arctic_camo'
  | 'dragon_flame';

export type LobbyPage =
  | 'LOBBY'
  | 'PROFILE'
  | 'STORE'
  | 'EVENTS'
  | 'INVENTORY'
  | 'SETTINGS';

export type TeamSide = 'blue' | 'red';

export type BackGearType =
  | 'pack'
  | 'blades'
  | 'holo_core'
  | 'cloak_pack'
  | 'frost_rig'
  | 'exo_vents';

export interface BundleDefinition {
  id: BundleId;
  name: string;
  price: number;
  rarity: 'Standard' | 'Rare' | 'Epic' | 'Legendary';
  description: string;
  helmetColor: string;
  visorColor: string;
  visorEmissive: string;
  torsoColor: string;
  armorPlateColor: string;
  pantsColor: string;
  bootsColor: string;
  accentColor: string;
  skinTone: string;
  backGear: BackGearType;
  hasHood?: boolean;
  hasGoggles?: boolean;
  hasCrownVisor?: boolean;
}

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  category: 'Assault Rifle' | 'SMG' | 'Bolt-Action Sniper';
  scopeLabel: string;
  scopeZoom: number;
  scopeFov: number;
  damage: number;
  headshotDamage: number;
  headshotMultiplier: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  projectileSpeed: number;
  bulletDrop: number;
  recoilPitch: number;
  recoilYaw: number;
  spreadHip: number;
  spreadAds: number;
  autoFire: boolean;
  rangeRating: number;
  damageRating: number;
  mobilityRating: number;
}

export interface GunSkinDefinition {
  id: SkinId;
  name: string;
  price: number;
  rarity: 'Standard' | 'Rare' | 'Epic' | 'Legendary';
  description: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  emissiveColor: string;
  emissiveIntensity: number;
  metalness: number;
  roughness: number;
  pattern: 'matte' | 'gold_trim' | 'viper' | 'neon_grid' | 'arctic_camo' | 'dragon_flame';
}

export type MobileButtonScale = 'compact' | 'standard' | 'large';
export type MobileLayoutPreset = 'standard' | 'elevated';

export interface PlayerSettings {
  generalSens: number; // 0.3 - 2.5
  scopeSens: number; // 0.2 - 2.0
  touchSens: number; // 0.3 - 2.5
  holdToScope: boolean; // ON = hold right-click/button, OFF = toggle
  sfxVolume: number; // 0.0 - 1.0
  sfxMuted: boolean;
  controlsScheme: 'Tactical' | 'Classic';
  mobileButtonScale: MobileButtonScale;
  mobileLayoutPreset: MobileLayoutPreset;
}

export interface MatchRecord {
  id: string;
  timestamp: number;
  result: 'WIN' | 'LOSS';
  mapId: MapId;
  mapName: string;
  blueScore: number;
  redScore: number;
  kills: number;
  deaths: number;
  headshots: number;
  accuracy: number;
  xpEarned: number;
  coinsEarned: number;
  difficultyTier: string;
  weaponUsed: WeaponId;
  mvpName: string;
  mvpKills: number;
}

export interface MissionDefinition {
  id: string;
  title: string;
  description: string;
  statKey: 'totalKills' | 'totalWins' | 'totalHeadshots' | 'totalMatches';
  target: number;
  rewardCoins: number;
}

export interface MissionCounters {
  totalKills: number;
  totalWins: number;
  totalHeadshots: number;
  totalMatches: number;
}

export interface PlayerProfile {
  playerName: string;
  xp: number;
  coins: number;
  selectedMap: MapId;
  ownedBundles: BundleId[];
  equippedBundle: BundleId;
  ownedSkins: SkinId[];
  equippedWeapon: WeaponId;
  equippedSkins: Record<WeaponId, SkinId>;
  matchHistory: MatchRecord[];
  missionStats: MissionCounters;
  claimedMissions: string[];
  settings: PlayerSettings;
}

export interface AiDifficultyProfile {
  tierName: string;
  tierLabel: string;
  tierColor: string;
  reactionDelay: number;
  aimSpreadRad: number;
  longRangeAccuracy: number;
  strafeSpeed: number;
  coverUsageChance: number;
  flankChance: number;
  retreatHpThreshold: number;
  burstShots: number;
  botSpeed: number;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  killerTeam: TeamSide;
  victim: string;
  victimTeam: TeamSide;
  weaponName: string;
  headshot: boolean;
  createdAt: number;
}

export interface MatchHudSnapshot {
  blueScore: number;
  redScore: number;
  targetKills: number;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  ammo: number;
  maxAmmo: number;
  reloading: boolean;
  reloadProgress: number;
  weaponId: WeaponId;
  scoped: boolean;
  scopeDistanceM: number | null;
  crouched: boolean;
  spawnProtected: boolean;
  fragCount: number;
  smokeCount: number;
  killStreak: number;
  radarActive: boolean;
  radarEnemyBearings: number[]; // relative radians to player heading
  speedSurgeActive: boolean;
  streakBanner: string;
  hitMarker: 'none' | 'body' | 'head';
  hitMarkerSeq: number;
  damageFlash: number;
  damageDirRad: number;
  flashOverlay: number;
  killFeed: KillFeedEntry[];
  respawning: boolean;
  respawnTimer: number;
  playerKills: number;
  playerDeaths: number;
  playerHeadshots: number;
  spreadPx: number;
  pointerLocked: boolean;
  countdownLabel: string;
  matchTimeSec: number;
}

export interface MatchSummary {
  won: boolean;
  mapId: MapId;
  mapName: string;
  blueScore: number;
  redScore: number;
  kills: number;
  deaths: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  accuracy: number;
  mvpName: string;
  mvpTeam: TeamSide;
  mvpKills: number;
  xpEarned: number;
  coinsEarned: number;
  previousLevel: number;
  newLevel: number;
  difficultyTier: string;
}

export interface SupplyCrateReward {
  kind: 'bundle' | 'skin' | 'duplicate_coins';
  itemName: string;
  rarity: string;
  coinsBonus?: number;
  bundleId?: BundleId;
  skinId?: SkinId;
}

export interface ArenaBox {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isRamp?: boolean;
  rampAxis?: 'z' | 'x';
  rampHighZ?: number;
  rampLowZ?: number;
  rampHighX?: number;
  rampLowX?: number;
}
