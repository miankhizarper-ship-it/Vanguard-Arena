import {Canvas, useFrame, useThree} from '@react-three/fiber';
import {Bloom, EffectComposer} from '@react-three/postprocessing';
import {Physics, type RapierRigidBody} from '@react-three/rapier';
import type {MutableRefObject} from 'react';
import React, {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {OperativeModel, Weapon3D} from './components/OperativeModel';
import {
  BLUE_SPAWN_POINTS,
  FLANK_WAYPOINTS_BY_MAP,
  LobbyHangarScene,
  RED_SPAWN_POINTS,
  WAYPOINTS_BY_MAP,
  WarehouseArena,
  raycastArenaStatic,
  resolveArenaHorizontalCollision,
  sampleArenaGroundY,
} from './components/WarehouseArena';
import {
  BLUE_BOT_NAMES,
  BUNDLES,
  MAP_MAP,
  RED_BOT_NAMES,
  WEAPON_MAP,
  calculateLevelFromXp,
  getAiDifficultyForLevel,
  getConfig,
} from './constants';
import {type InputSnapshot, useInput} from './input';
import {approach, shapeStick, type TouchState} from './TouchControls';
import type {
  BundleId,
  KillFeedEntry,
  MapId,
  MatchHudSnapshot,
  MatchSummary,
  PlayerProfile,
  SkinId,
  TeamSide,
  WeaponId,
} from './types';
import {isBodyAlive, toVec3} from './utils';
import {type GameState, gameAudio} from './utils/helper';

// ============================================================================
// Module-Scope Scratch Objects (Zero Allocations in useFrame)
// ============================================================================

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveWish = new THREE.Vector3();
const _camEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpVecC = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpMat = new THREE.Matrix4();
const _tmpScale = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _sunFocus = new THREE.Vector3();
const _sunForward = new THREE.Vector3();

const MAX_PROJECTILES = 64;
const MAX_SPARKS = 84;
const MAX_GRENADES = 8;
const MAX_SMOKES = 6;
const PLAYER_RADIUS = 0.42;
const STAND_EYE_Y = 1.66;
const CROUCH_EYE_Y = 1.12;
const LAUNCH_COUNTDOWN_SEC = 1.6;

interface BotRuntime {
  id: string;
  name: string;
  team: TeamSide;
  bundleId: BundleId;
  weaponId: WeaponId;
  skinId: SkinId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotY: number;
  hp: number;
  maxHp: number;
  kills: number;
  alive: boolean;
  respawnTimer: number;
  spawnShield: number;
  blindTimer: number;
  fallPitch: number;
  fallTimer: number;
  waypointX: number;
  waypointZ: number;
  strafeDir: number;
  strafeTimer: number;
  reactionTimer: number;
  fireCooldown: number;
  burstRemaining: number;
  burstPauseTimer: number;
  muzzleTimer: number;
  crouching: boolean;
  moving: boolean;
  targetId: string | null;
}

interface ProjectileRuntime {
  active: boolean;
  ownerId: string;
  ownerName: string;
  team: TeamSide;
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  headshotDamage: number;
  drop: number;
  life: number;
}

interface SparkRuntime {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: string;
}

interface GrenadeRuntime {
  active: boolean;
  kind: 'frag' | 'smoke';
  ownerId: string;
  ownerName: string;
  team: TeamSide;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
}

interface SmokeCloudRuntime {
  active: boolean;
  x: number;
  y: number;
  z: number;
  life: number;
  maxLife: number;
}

export interface CombatCommandQueue {
  switchWeapon: WeaponId | null;
  toggleCrouch: boolean;
  reload: boolean;
  toggleScope: boolean;
  throwFrag: boolean;
  throwSmoke: boolean;
}

function segmentPointDistSq(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  px: number,
  py: number,
  pz: number,
): {t: number; distSq: number} {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (abLenSq > 1e-8) {
    t = ((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / abLenSq;
    t = Math.max(0, Math.min(1, t));
  }
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  const dx = px - cx;
  const dy = py - cy;
  const dz = pz - cz;
  return {t, distSq: dx * dx + dy * dy + dz * dz};
}

/** SunLight following camera cleanly with bounded shadow volume. */
function SunLight({color, intensity}: {color: string; intensity: number}) {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const {camera} = useThree();

  useFrame(() => {
    const light = lightRef.current;
    if (!light) return;
    camera.getWorldDirection(_sunForward);
    _sunFocus.copy(camera.position).addScaledVector(_sunForward, 10);
    _sunFocus.y = 0;
    light.position.set(_sunFocus.x + 12, 26, _sunFocus.z + 14);
    light.target.position.copy(_sunFocus);
    light.target.updateMatrixWorld();
  });

  return (
    <directionalLight
      ref={lightRef}
      intensity={intensity}
      color={color}
      castShadow
      shadow-mapSize={[1024, 1024]}
      shadow-camera-near={1}
      shadow-camera-far={75}
      shadow-camera-left={-30}
      shadow-camera-right={30}
      shadow-camera-top={30}
      shadow-camera-bottom={-30}
      shadow-bias={-0.0005}
      shadow-normalBias={0.02}
    />
  );
}

/** Renders an individual AI Bot smoothly via direct Three.js ref mutation. */
const BotEntityMesh = React.memo(function BotEntityMesh({
  bot,
  groupRefCallback,
  animState,
  spawnProtected,
  muzzleFlash,
  radarHighlighted,
}: {
  bot: BotRuntime;
  groupRefCallback: (id: string, group: THREE.Group | null) => void;
  animState: 'idle' | 'walk' | 'run' | 'crouch' | 'dead';
  spawnProtected: boolean;
  muzzleFlash: boolean;
  radarHighlighted: boolean;
}) {
  const localRef = useRef<THREE.Group>(null);

  useEffect(() => {
    groupRefCallback(bot.id, localRef.current);
    return () => groupRefCallback(bot.id, null);
  }, [bot.id, groupRefCallback]);

  const badgeColor = bot.team === 'blue' ? '#38bdf8' : '#f43f5e';

  return (
    <group ref={localRef} position={[bot.x, bot.y, bot.z]}>
      <OperativeModel
        bundleId={bot.bundleId}
        weaponId={bot.weaponId}
        skinId={bot.skinId}
        team={bot.team}
        animState={animState}
        spawnProtected={spawnProtected}
        muzzleFlash={muzzleFlash}
        radarHighlighted={radarHighlighted}
      />
      {animState !== 'dead' && (
        <mesh position={[0, 2.22, 0]} rotation={[0, Math.PI / 4, Math.PI / 4]}>
          <octahedronGeometry args={[0.12, 0]} />
          <meshStandardMaterial
            color={badgeColor}
            emissive={badgeColor}
            emissiveIntensity={radarHighlighted ? 2.6 : 1.5}
          />
        </mesh>
      )}
    </group>
  );
});

interface SceneProps {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  gameStateRef: MutableRefObject<GameState>;
  inputRef: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  isPaused: boolean;
  assistOnRef: MutableRefObject<boolean>;
  profileRef: MutableRefObject<PlayerProfile>;
  turntableYawRef: MutableRefObject<number>;
  mouseControlRef: MutableRefObject<{
    lookDeltaX: number;
    lookDeltaY: number;
    fireHeld: boolean;
    fireClicked: boolean;
    scopeHeld: boolean;
    scopeClicked: boolean;
    pointerLocked: boolean;
  }>;
  commandQueueRef: MutableRefObject<CombatCommandQueue>;
  onHudUpdate: (hud: MatchHudSnapshot) => void;
  onMatchFinish: (summary: MatchSummary) => void;
  exitChat: (payload: Record<string, unknown>) => Promise<void>;
  onTogglePauseMenu: () => void;
  equippedBundle: BundleId;
  equippedWeapon: WeaponId;
  equippedSkins: Record<WeaponId, SkinId>;
  selectedMap: MapId;
  lobbyPreview: {
    bundleId?: BundleId;
    weaponId?: WeaponId;
    skinId?: SkinId;
  } | null;
}

/** Inner R3F Scene managing both the 3D Lobby Hangar and the 4v4 TDM Match across 2 Maps. */
function VanguardScene({
  gameState,
  setGameState,
  gameStateRef,
  inputRef,
  touchRef,
  isPaused,
  assistOnRef,
  profileRef,
  turntableYawRef,
  mouseControlRef,
  commandQueueRef,
  onHudUpdate,
  onMatchFinish,
  exitChat,
  onTogglePauseMenu,
  equippedBundle,
  equippedWeapon,
  equippedSkins,
  selectedMap,
  lobbyPreview,
}: SceneProps) {
  const {camera, size} = useThree();
  const isLobby = gameState.status === 'START';

  const dynamicPropsRef = useRef<Map<string, RapierRigidBody>>(new Map());
  const registerDynamicProp = useCallback(
    (id: string, body: RapierRigidBody | null) => {
      if (body) dynamicPropsRef.current.set(id, body);
      else dynamicPropsRef.current.delete(id);
    },
    [],
  );

  const botGroupRefs = useRef<Map<string, THREE.Group>>(new Map());
  const registerBotGroup = useCallback(
    (id: string, group: THREE.Group | null) => {
      if (group) botGroupRefs.current.set(id, group);
      else botGroupRefs.current.delete(id);
    },
    [],
  );

  const viewModelGroupRef = useRef<THREE.Group>(null);
  const muzzleLightRef = useRef<THREE.PointLight>(null);
  const bulletInstRef = useRef<THREE.InstancedMesh>(null);
  const sparkInstRef = useRef<THREE.InstancedMesh>(null);
  const grenadeInstRef = useRef<THREE.InstancedMesh>(null);
  const smokeInstRef = useRef<THREE.InstancedMesh>(null);

  const [activeWeapon, setActiveWeapon] = useState<WeaponId>(equippedWeapon);
  const [viewMuzzle, setViewMuzzle] = useState(false);

  useEffect(() => {
    if (isLobby) {
      setActiveWeapon(equippedWeapon);
    }
  }, [isLobby, equippedWeapon]);

  const createInitialBots = useCallback((mapId: MapId): BotRuntime[] => {
    const bundleIds = BUNDLES.map((b) => b.id);
    const botWeapons: WeaponId[] = ['m4_vanguard', 'vector_x9', 'awm_apex'];
    const skinIds: SkinId[] = [
      'standard_matte',
      'obsidian_gold',
      'crimson_viper',
      'neon_pulse',
      'arctic_camo',
      'dragon_flame',
    ];
    const wps = WAYPOINTS_BY_MAP[mapId];
    const bots: BotRuntime[] = [];

    for (let i = 0; i < 3; i++) {
      const sp = BLUE_SPAWN_POINTS[i + 1];
      const wp = wps[(i * 2) % wps.length];
      bots.push({
        id: `blue_${i}`,
        name: BLUE_BOT_NAMES[i],
        team: 'blue',
        bundleId: bundleIds[(i + 2) % bundleIds.length],
        weaponId: botWeapons[i % botWeapons.length],
        skinId: skinIds[(i + 1) % skinIds.length],
        x: sp[0],
        y: sp[1],
        z: sp[2],
        vx: 0,
        vy: 0,
        vz: 0,
        rotY: 0,
        hp: 100,
        maxHp: 100,
        kills: 0,
        alive: true,
        respawnTimer: 0,
        spawnShield: getConfig('spawnProtectSec'),
        blindTimer: 0,
        fallPitch: 0,
        fallTimer: 0,
        waypointX: wp[0],
        waypointZ: wp[1],
        strafeDir: i % 2 === 0 ? 1 : -1,
        strafeTimer: 1.5,
        reactionTimer: 0,
        fireCooldown: 0.4,
        burstRemaining: 3,
        burstPauseTimer: 0,
        muzzleTimer: 0,
        crouching: false,
        moving: false,
        targetId: null,
      });
    }

    for (let i = 0; i < 4; i++) {
      const sp = RED_SPAWN_POINTS[i];
      const wp = wps[(i * 3 + 1) % wps.length];
      bots.push({
        id: `red_${i}`,
        name: RED_BOT_NAMES[i],
        team: 'red',
        bundleId: bundleIds[(i + 1) % bundleIds.length],
        weaponId: botWeapons[i % botWeapons.length],
        skinId: skinIds[(i + 2) % skinIds.length],
        x: sp[0],
        y: sp[1],
        z: sp[2],
        vx: 0,
        vy: 0,
        vz: 0,
        rotY: Math.PI,
        hp: 100,
        maxHp: 100,
        kills: 0,
        alive: true,
        respawnTimer: 0,
        spawnShield: getConfig('spawnProtectSec'),
        blindTimer: 0,
        fallPitch: 0,
        fallTimer: 0,
        waypointX: wp[0],
        waypointZ: wp[1],
        strafeDir: i % 2 === 0 ? 1 : -1,
        strafeTimer: 1.4,
        reactionTimer: 0,
        fireCooldown: 0.5,
        burstRemaining: 3,
        burstPauseTimer: 0,
        muzzleTimer: 0,
        crouching: false,
        moving: false,
        targetId: null,
      });
    }
    return bots;
  }, []);

  const botsRef = useRef<BotRuntime[]>(createInitialBots(selectedMap));
  const [botVisualStates, setBotVisualStates] = useState<
    Record<
      string,
      {
        anim: 'idle' | 'walk' | 'run' | 'crouch' | 'dead';
        shield: boolean;
        muzzle: boolean;
        radar: boolean;
      }
    >
  >(() => {
    const map: Record<
      string,
      {
        anim: 'idle' | 'walk' | 'run' | 'crouch' | 'dead';
        shield: boolean;
        muzzle: boolean;
        radar: boolean;
      }
    > = {};
    for (const b of botsRef.current) {
      map[b.id] = {anim: 'idle', shield: true, muzzle: false, radar: false};
    }
    return map;
  });

  // Pools for projectiles, sparks, grenades, smoke clouds
  const projectilesRef = useRef<ProjectileRuntime[]>(
    Array.from({length: MAX_PROJECTILES}, () => ({
      active: false,
      ownerId: '',
      ownerName: '',
      team: 'blue' as TeamSide,
      weaponId: 'm4_vanguard' as WeaponId,
      x: 0,
      y: -100,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      damage: 28,
      headshotDamage: 52,
      drop: 3,
      life: 0,
    })),
  );

  const sparksRef = useRef<SparkRuntime[]>(
    Array.from({length: MAX_SPARKS}, () => ({
      active: false,
      x: 0,
      y: -100,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 0.25,
      color: '#fde047',
    })),
  );

  const grenadesRef = useRef<GrenadeRuntime[]>(
    Array.from({length: MAX_GRENADES}, () => ({
      active: false,
      kind: 'frag' as const,
      ownerId: '',
      ownerName: '',
      team: 'blue' as TeamSide,
      x: 0,
      y: -100,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      fuse: 0,
    })),
  );

  const smokesRef = useRef<SmokeCloudRuntime[]>(
    Array.from({length: MAX_SMOKES}, () => ({
      active: false,
      x: 0,
      y: -100,
      z: 0,
      life: 0,
      maxLife: 7.5,
    })),
  );

  const matchRef = useRef({
    px: BLUE_SPAWN_POINTS[0][0],
    py: BLUE_SPAWN_POINTS[0][1],
    pz: BLUE_SPAWN_POINTS[0][2],
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    pitch: 0,
    grounded: true,
    crouched: false,
    eyeHeight: STAND_EYE_Y,
    landDip: 0,
    bobPhase: 0,
    stepTimer: 0,
    hp: getConfig('playerHealth'),
    maxHp: getConfig('playerHealth'),
    armor: 0,
    maxArmor: 50,
    alive: true,
    respawnTimer: 0,
    spawnShield: getConfig('spawnProtectSec'),
    weaponId: equippedWeapon as WeaponId,
    ammo: {
      m4_vanguard: WEAPON_MAP.m4_vanguard.magSize,
      vector_x9: WEAPON_MAP.vector_x9.magSize,
      awm_apex: WEAPON_MAP.awm_apex.magSize,
    } as Record<WeaponId, number>,
    fragCount: 2,
    smokeCount: 2,
    reloading: false,
    reloadTimer: 0,
    fireCooldown: 0,
    recoilPitch: 0,
    recoilYaw: 0,
    weaponKickZ: 0,
    spreadBloom: 0,
    scoped: false,
    muzzleTimer: 0,
    blueScore: 0,
    redScore: 0,
    playerKills: 0,
    playerDeaths: 0,
    playerHeadshots: 0,
    shotsFired: 0,
    shotsHit: 0,
    killStreak: 0,
    radarTimer: 0,
    speedSurgeTimer: 0,
    streakBanner: '',
    streakBannerTimer: 0,
    hitMarker: 'none' as 'none' | 'body' | 'head',
    hitMarkerTimer: 0,
    hitMarkerSeq: 0,
    damageFlash: 0,
    damageDirRad: 0,
    flashOverlay: 0,
    killFeed: [] as KillFeedEntry[],
    killFeedId: 1,
    countdownTimer: LAUNCH_COUNTDOWN_SEC,
    matchTimeSec: 0,
    matchEnded: false,
    hudTimer: 0,
    prevCrouchKey: false,
    prevReloadKey: false,
    prevJumpKey: false,
    prevCancelKey: false,
    prevFragKey: false,
    prevSmokeKey: false,
    prevW1: false,
    prevW2: false,
    prevW3: false,
    prevFireMouse: false,
  });

  // Reset match state cleanly whenever entering a fresh match
  useEffect(() => {
    if (isLobby) return;
    const m = matchRef.current;
    const wId = profileRef.current.equippedWeapon;
    m.px = BLUE_SPAWN_POINTS[0][0];
    m.py = BLUE_SPAWN_POINTS[0][1];
    m.pz = BLUE_SPAWN_POINTS[0][2];
    m.vx = 0;
    m.vy = 0;
    m.vz = 0;
    m.yaw = 0;
    m.pitch = 0;
    m.grounded = true;
    m.crouched = false;
    m.eyeHeight = STAND_EYE_Y;
    m.landDip = 0;
    m.hp = getConfig('playerHealth');
    m.maxHp = getConfig('playerHealth');
    m.armor = 0;
    m.alive = true;
    m.respawnTimer = 0;
    m.spawnShield = getConfig('spawnProtectSec');
    m.weaponId = wId;
    m.ammo = {
      m4_vanguard: WEAPON_MAP.m4_vanguard.magSize,
      vector_x9: WEAPON_MAP.vector_x9.magSize,
      awm_apex: WEAPON_MAP.awm_apex.magSize,
    };
    m.fragCount = 2;
    m.smokeCount = 2;
    m.reloading = false;
    m.reloadTimer = 0;
    m.fireCooldown = 0;
    m.recoilPitch = 0;
    m.recoilYaw = 0;
    m.weaponKickZ = 0;
    m.spreadBloom = 0;
    m.scoped = false;
    m.muzzleTimer = 0;
    m.blueScore = 0;
    m.redScore = 0;
    m.playerKills = 0;
    m.playerDeaths = 0;
    m.playerHeadshots = 0;
    m.shotsFired = 0;
    m.shotsHit = 0;
    m.killStreak = 0;
    m.radarTimer = 0;
    m.speedSurgeTimer = 0;
    m.streakBanner = '';
    m.streakBannerTimer = 0;
    m.hitMarker = 'none';
    m.hitMarkerTimer = 0;
    m.damageFlash = 0;
    m.flashOverlay = 0;
    m.killFeed = [];
    m.countdownTimer = LAUNCH_COUNTDOWN_SEC;
    m.matchTimeSec = 0;
    m.matchEnded = false;
    setActiveWeapon(wId);

    botsRef.current = createInitialBots(selectedMap);
    for (const p of projectilesRef.current) p.active = false;
    for (const s of sparksRef.current) s.active = false;
    for (const g of grenadesRef.current) g.active = false;
    for (const sm of smokesRef.current) sm.active = false;
  }, [isLobby, createInitialBots, profileRef, selectedMap]);

  const spawnSparks = useCallback(
    (x: number, y: number, z: number, color: string, count = 6, spread = 9) => {
      const pool = sparksRef.current;
      let spawned = 0;
      for (let i = 0; i < pool.length && spawned < count; i++) {
        if (!pool[i].active) {
          pool[i].active = true;
          pool[i].x = x;
          pool[i].y = y;
          pool[i].z = z;
          pool[i].vx = (Math.random() - 0.5) * spread;
          pool[i].vy = 1.6 + Math.random() * (spread * 0.65);
          pool[i].vz = (Math.random() - 0.5) * spread;
          pool[i].life = 0.24 + Math.random() * 0.18;
          pool[i].maxLife = pool[i].life;
          pool[i].color = color;
          spawned++;
        }
      }
    },
    [],
  );

  const spawnProjectile = useCallback(
    (
      ownerId: string,
      ownerName: string,
      team: TeamSide,
      weaponId: WeaponId,
      ox: number,
      oy: number,
      oz: number,
      dx: number,
      dy: number,
      dz: number,
    ) => {
      const pool = projectilesRef.current;
      const w = WEAPON_MAP[weaponId];
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          const p = pool[i];
          p.active = true;
          p.ownerId = ownerId;
          p.ownerName = ownerName;
          p.team = team;
          p.weaponId = weaponId;
          p.x = ox;
          p.y = oy;
          p.z = oz;
          p.vx = dx * w.projectileSpeed;
          p.vy = dy * w.projectileSpeed;
          p.vz = dz * w.projectileSpeed;
          p.damage = w.damage;
          p.headshotDamage = w.headshotDamage;
          p.drop = w.bulletDrop;
          p.life = 1.4;
          break;
        }
      }
    },
    [],
  );

  const throwGrenade = useCallback(
    (
      kind: 'frag' | 'smoke',
      ownerId: string,
      ownerName: string,
      team: TeamSide,
      ox: number,
      oy: number,
      oz: number,
      dx: number,
      dy: number,
      dz: number,
    ) => {
      const pool = grenadesRef.current;
      for (let i = 0; i < pool.length; i++) {
        if (!pool[i].active) {
          const g = pool[i];
          g.active = true;
          g.kind = kind;
          g.ownerId = ownerId;
          g.ownerName = ownerName;
          g.team = team;
          g.x = ox;
          g.y = oy;
          g.z = oz;
          const speed = kind === 'frag' ? 18.5 : 16.5;
          g.vx = dx * speed;
          g.vy = dy * speed + 4.4;
          g.vz = dz * speed;
          g.fuse = kind === 'frag' ? 1.85 : 1.1;
          gameAudio.playCrispClick();
          break;
        }
      }
    },
    [],
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const input = inputRef.current;
    const touch = touchRef.current;
    const m = matchRef.current;

    const cancelNow = Boolean(input?.actions.cancel);
    if (cancelNow && !m.prevCancelKey) {
      const st = gameStateRef.current.status;
      if (st === 'PLAYING') {
        onTogglePauseMenu();
      } else if (st === 'START') {
        exitChat({}).catch(() => {});
      } else if (st === 'GAME_OVER' || st === 'VICTORY') {
        setGameState((prev) => ({...prev, status: 'START'}));
      }
    }
    m.prevCancelKey = cancelNow;

    const aspect = size.width / Math.max(1, size.height);
    const baseFov =
      aspect < 1
        ? Math.min(82, getConfig('fov') / Math.pow(Math.max(aspect, 0.45), 0.42))
        : getConfig('fov');

    // ---------------- LOBBY CAMERA ----------------
    if (gameStateRef.current.status === 'START') {
      const lobbyDist = aspect < 1 ? 5.15 : 4.15;
      const lobbyX = aspect < 1 ? 0 : -0.18;
      camera.position.lerp(
        _tmpVecA.set(lobbyX, 1.52, lobbyDist),
        Math.min(1, dt * 8),
      );
      camera.lookAt(0, 1.15, 0);
      if (camera instanceof THREE.PerspectiveCamera) {
        const targetLobbyFov = aspect < 1 ? 56 : 46;
        if (Math.abs(camera.fov - targetLobbyFov) > 0.1) {
          camera.fov = THREE.MathUtils.lerp(
            camera.fov,
            targetLobbyFov,
            Math.min(1, dt * 8),
          );
          camera.updateProjectionMatrix();
        }
      }
      return;
    }

    if (isPaused || gameStateRef.current.status !== 'PLAYING') return;

    const targetKills = getConfig('targetKills');
    const profile = profileRef.current;
    const mapId = profile.selectedMap;
    const playerLevel = calculateLevelFromXp(profile.xp);
    const aiDiff = getAiDifficultyForLevel(playerLevel, assistOnRef.current);

    const launchFrozen = m.countdownTimer > 0;
    if (m.countdownTimer > 0) {
      m.countdownTimer = Math.max(0, m.countdownTimer - dt);
      const anyMove =
        input.actions.up ||
        input.actions.down ||
        input.actions.left ||
        input.actions.right ||
        touch.stickActive ||
        mouseControlRef.current.fireHeld ||
        touch.held.fire;
      if (m.countdownTimer < LAUNCH_COUNTDOWN_SEC - 0.5 && anyMove) {
        m.countdownTimer = 0;
      }
    } else {
      m.matchTimeSec += dt;
    }

    // Killstreak timers
    if (m.radarTimer > 0) m.radarTimer = Math.max(0, m.radarTimer - dt);
    if (m.speedSurgeTimer > 0)
      m.speedSurgeTimer = Math.max(0, m.speedSurgeTimer - dt);
    if (m.streakBannerTimer > 0) {
      m.streakBannerTimer = Math.max(0, m.streakBannerTimer - dt);
      if (m.streakBannerTimer === 0) m.streakBanner = '';
    }
    if (m.flashOverlay > 0) m.flashOverlay = Math.max(0, m.flashOverlay - dt * 1.4);

    // Helper: register elimination, killstreak perks & MVP calculation
    const registerKill = (
      killerId: string,
      killerName: string,
      killerTeam: TeamSide,
      victimName: string,
      victimTeam: TeamSide,
      weaponLabel: string,
      headshot: boolean,
    ) => {
      if (m.matchEnded) return;
      if (killerTeam === 'blue') m.blueScore += 1;
      else m.redScore += 1;

      if (killerId === 'player') {
        m.playerKills += 1;
        m.killStreak += 1;
        if (headshot) m.playerHeadshots += 1;

        // Killstreak Perks: 3 Radar Pulse | 5 Armor Boost | 7 Rapid Reload & Speed Surge
        if (m.killStreak === 3) {
          m.radarTimer = 12.0;
          m.streakBanner = '3-KILL STREAK: RADAR OUTLINE PULSE!';
          m.streakBannerTimer = 3.2;
          gameAudio.playPowerupChime();
        } else if (m.killStreak === 5) {
          m.armor = m.maxArmor;
          m.streakBanner = '5-KILL STREAK: +50 ARMOR SHIELD BOOST!';
          m.streakBannerTimer = 3.2;
          gameAudio.playPowerupChime();
        } else if (m.killStreak === 7) {
          m.speedSurgeTimer = 15.0;
          m.streakBanner = '7-KILL STREAK: RAPID RELOAD & SPEED SURGE!';
          m.streakBannerTimer = 3.5;
          gameAudio.playLevelUpStinger();
        }

        setGameState((prev) => ({
          ...prev,
          score: prev.score + (headshot ? 150 : 100),
        }));
      } else {
        const killerBot = botsRef.current.find((b) => b.id === killerId);
        if (killerBot) killerBot.kills += 1;
      }

      m.killFeed = [
        {
          id: m.killFeedId++,
          killer: killerName,
          killerTeam,
          victim: victimName,
          victimTeam,
          weaponName: weaponLabel,
          headshot,
          createdAt: state.clock.getElapsedTime(),
        },
        ...m.killFeed.slice(0, 4),
      ];

      if (m.blueScore >= targetKills || m.redScore >= targetKills) {
        m.matchEnded = true;
        const won = m.blueScore >= targetKills;
        const xpEarned =
          (won ? 240 : 120) + m.playerKills * 18 + m.playerHeadshots * 14;
        const coinsEarned =
          (won ? 280 : 130) + m.playerKills * 12 + m.playerHeadshots * 10;
        const previousLevel = calculateLevelFromXp(profile.xp);
        const newLevel = calculateLevelFromXp(profile.xp + xpEarned);
        const accuracy =
          m.shotsFired > 0
            ? Math.min(100, Math.round((m.shotsHit / m.shotsFired) * 100))
            : 0;

        // Compute Match MVP across Player + all 7 Bots
        let mvpName = profile.playerName;
        let mvpTeam: TeamSide = 'blue';
        let mvpKills = m.playerKills;
        for (const b of botsRef.current) {
          if (b.kills > mvpKills) {
            mvpKills = b.kills;
            mvpName = b.name;
            mvpTeam = b.team;
          }
        }

        if (document.pointerLockElement) {
          try {
            document.exitPointerLock();
          } catch {}
        }
        onMatchFinish({
          won,
          mapId,
          mapName: MAP_MAP[mapId].name,
          blueScore: m.blueScore,
          redScore: m.redScore,
          kills: m.playerKills,
          deaths: m.playerDeaths,
          headshots: m.playerHeadshots,
          shotsFired: m.shotsFired,
          shotsHit: m.shotsHit,
          accuracy,
          mvpName,
          mvpTeam,
          mvpKills,
          xpEarned,
          coinsEarned,
          previousLevel,
          newLevel,
          difficultyTier: aiDiff.tierName,
        });
      }
    };

    // Consume external HUD commands
    const cmd = commandQueueRef.current;
    const switchWeaponTo = (nextW: WeaponId) => {
      if (m.weaponId === nextW) return;
      m.weaponId = nextW;
      m.reloading = false;
      m.reloadTimer = 0;
      m.fireCooldown = 0.2;
      m.scoped = false;
      setActiveWeapon(nextW);
      gameAudio.playCrispClick();
    };
    if (cmd.switchWeapon) {
      switchWeaponTo(cmd.switchWeapon);
      cmd.switchWeapon = null;
    }
    if (input.actions.weapon1 && !m.prevW1) switchWeaponTo('m4_vanguard');
    if (input.actions.weapon2 && !m.prevW2) switchWeaponTo('vector_x9');
    if (input.actions.weapon3 && !m.prevW3) switchWeaponTo('awm_apex');
    m.prevW1 = input.actions.weapon1;
    m.prevW2 = input.actions.weapon2;
    m.prevW3 = input.actions.weapon3;

    if (cmd.toggleCrouch) {
      m.crouched = !m.crouched;
      cmd.toggleCrouch = false;
      gameAudio.playCrispClick();
    }
    if (input.actions.crouch && !m.prevCrouchKey) {
      m.crouched = !m.crouched;
      gameAudio.playCrispClick();
    }
    m.prevCrouchKey = input.actions.crouch;

    const startReload = () => {
      const wDef = WEAPON_MAP[m.weaponId];
      if (m.reloading || m.ammo[m.weaponId] >= wDef.magSize) return;
      m.reloading = true;
      const surgeMult = m.speedSurgeTimer > 0 ? 0.55 : 1.0;
      m.reloadTimer = wDef.reloadTime * surgeMult;
      m.scoped = false;
      gameAudio.playCrispClick();
    };
    if (cmd.reload) {
      startReload();
      cmd.reload = false;
    }
    if (input.actions.reload && !m.prevReloadKey) startReload();
    m.prevReloadKey = input.actions.reload;

    // Throwables: Frag Grenade (G / HUD) & Flash/Smoke (Q / HUD)
    const wantsFrag = (input.actions.frag && !m.prevFragKey) || cmd.throwFrag;
    const wantsSmoke = (input.actions.smoke && !m.prevSmokeKey) || cmd.throwSmoke;
    m.prevFragKey = input.actions.frag;
    m.prevSmokeKey = input.actions.smoke;
    cmd.throwFrag = false;
    cmd.throwSmoke = false;

    if (m.alive && !launchFrozen) {
      if (wantsFrag && m.fragCount > 0) {
        m.fragCount -= 1;
        _camEuler.set(m.pitch, m.yaw, 0, 'YXZ');
        _tmpVecA.set(0, 0, -1).applyEuler(_camEuler).normalize();
        throwGrenade(
          'frag',
          'player',
          profile.playerName,
          'blue',
          m.px + _tmpVecA.x * 0.6,
          m.py + m.eyeHeight - 0.12,
          m.pz + _tmpVecA.z * 0.6,
          _tmpVecA.x,
          _tmpVecA.y,
          _tmpVecA.z,
        );
      } else if (wantsSmoke && m.smokeCount > 0) {
        m.smokeCount -= 1;
        _camEuler.set(m.pitch, m.yaw, 0, 'YXZ');
        _tmpVecA.set(0, 0, -1).applyEuler(_camEuler).normalize();
        throwGrenade(
          'smoke',
          'player',
          profile.playerName,
          'blue',
          m.px + _tmpVecA.x * 0.6,
          m.py + m.eyeHeight - 0.12,
          m.pz + _tmpVecA.z * 0.6,
          _tmpVecA.x,
          _tmpVecA.y,
          _tmpVecA.z,
        );
      }
    }

    // ---------------- SCOPE / ADS LOGIC (Hold ON vs Toggle OFF) ----------------
    const mc = mouseControlRef.current;
    const holdToScope = profile.settings.holdToScope;
    const prevScoped = m.scoped;

    if (m.alive && !m.reloading) {
      if (holdToScope) {
        m.scoped = Boolean(mc.scopeHeld || touch.held.scope);
      } else {
        if (mc.scopeClicked || (touch.taps.scope ?? 0) > 0 || cmd.toggleScope) {
          m.scoped = !m.scoped;
        }
      }
    } else {
      m.scoped = false;
    }
    mc.scopeClicked = false;
    cmd.toggleScope = false;
    if ((touch.taps.scope ?? 0) > 0) touch.taps.scope = 0;

    if (m.scoped !== prevScoped) {
      gameAudio.playCrispClick();
    }

    // ---------------- PLAYER LOOK / AIM ----------------
    const weaponDef = WEAPON_MAP[m.weaponId];
    const sensScale = m.scoped
      ? profile.settings.scopeSens * (weaponDef.scopeFov / baseFov) * 1.45
      : profile.settings.generalSens;

    if (mc.lookDeltaX !== 0 || mc.lookDeltaY !== 0) {
      m.yaw -= mc.lookDeltaX * 0.0024 * sensScale;
      m.pitch -= mc.lookDeltaY * 0.0022 * sensScale;
      mc.lookDeltaX = 0;
      mc.lookDeltaY = 0;
    }

    if (touch.lookDeltaX !== 0 || touch.lookDeltaY !== 0) {
      const tSens =
        profile.settings.touchSens *
        (m.scoped ? profile.settings.scopeSens * 0.65 : 1.0);
      m.yaw -= touch.lookDeltaX * 0.0046 * tSens;
      m.pitch -= touch.lookDeltaY * 0.0042 * tSens;
      touch.lookDeltaX = 0;
      touch.lookDeltaY = 0;
    }

    // Touch aim assist cone
    if (touch.usingTouch && m.alive && !launchFrozen) {
      const coneRad = THREE.MathUtils.degToRad(getConfig('aimAssistDegrees'));
      let bestAngle = coneRad;
      let bestYawDiff = 0;
      let bestPitchDiff = 0;
      const eyeY = m.py + m.eyeHeight;
      for (const bot of botsRef.current) {
        if (!bot.alive || bot.team === 'blue') continue;
        const dx = bot.x - m.px;
        const dy = bot.y + 1.35 - eyeY;
        const dz = bot.z - m.pz;
        const horiz = Math.hypot(dx, dz);
        if (horiz > 52 || horiz < 1) continue;
        const targetYaw = Math.atan2(-dx, -dz);
        const targetPitch = Math.atan2(dy, horiz);
        const yDiff =
          THREE.MathUtils.euclideanModulo(
            targetYaw - m.yaw + Math.PI,
            Math.PI * 2,
          ) - Math.PI;
        const pDiff = targetPitch - m.pitch;
        const ang = Math.hypot(yDiff, pDiff);
        if (ang < bestAngle) {
          if (
            !raycastArenaStatic(m.px, eyeY, m.pz, bot.x, bot.y + 1.35, bot.z, mapId)
          ) {
            bestAngle = ang;
            bestYawDiff = yDiff;
            bestPitchDiff = pDiff;
          }
        }
      }
      if (bestAngle < coneRad) {
        m.yaw += bestYawDiff * Math.min(1, dt * 4.5);
        m.pitch += bestPitchDiff * Math.min(1, dt * 4.5);
      }
    }

    m.pitch = Math.max(-1.35, Math.min(1.35, m.pitch));
    m.recoilPitch = approach(m.recoilPitch, 0, 11, dt);
    m.recoilYaw = approach(m.recoilYaw, 0, 12, dt);
    m.weaponKickZ = approach(m.weaponKickZ, 0, 16, dt);
    m.spreadBloom = approach(m.spreadBloom, 0, 6.5, dt);

    // ---------------- PLAYER MOVEMENT (100% ACTIVE WHILE SCOPED) ----------------
    if (m.spawnShield > 0) m.spawnShield = Math.max(0, m.spawnShield - dt);
    if (m.damageFlash > 0) m.damageFlash = Math.max(0, m.damageFlash - dt * 2.2);
    if (m.hitMarkerTimer > 0) {
      m.hitMarkerTimer = Math.max(0, m.hitMarkerTimer - dt);
      if (m.hitMarkerTimer === 0) m.hitMarker = 'none';
    }

    if (!m.alive) {
      m.respawnTimer -= dt;
      if (m.respawnTimer <= 0) {
        const sp =
          BLUE_SPAWN_POINTS[
            Math.floor(Math.random() * BLUE_SPAWN_POINTS.length)
          ];
        m.px = sp[0];
        m.py = sp[1];
        m.pz = sp[2];
        m.vx = 0;
        m.vy = 0;
        m.vz = 0;
        m.yaw = 0;
        m.pitch = 0;
        m.hp = m.maxHp;
        m.armor = 0;
        m.fragCount = 2;
        m.smokeCount = 2;
        m.alive = true;
        m.crouched = false;
        m.spawnShield = getConfig('spawnProtectSec');
        m.reloading = false;
        m.ammo[m.weaponId] = WEAPON_MAP[m.weaponId].magSize;
        gameAudio.playPowerupChime();
      }
    } else if (!launchFrozen) {
      let inputX = 0;
      let inputZ = 0;
      if (input.actions.left) inputX -= 1;
      if (input.actions.right) inputX += 1;
      if (input.actions.up) inputZ -= 1;
      if (input.actions.down) inputZ += 1;

      if (touch.stickActive) {
        const shaped = shapeStick(
          touch.stickX,
          touch.stickY,
          getConfig('touchDeadZone'),
          getConfig('touchSteerExpo'),
        );
        inputX += shaped.x;
        inputZ += shaped.y;
      }

      const inputLen = Math.hypot(inputX, inputZ);
      if (inputLen > 1) {
        inputX /= inputLen;
        inputZ /= inputLen;
      }

      const sinY = Math.sin(m.yaw);
      const cosY = Math.cos(m.yaw);
      _forward.set(-sinY, 0, -cosY);
      _right.set(cosY, 0, -sinY);

      const moveSpeedBase = m.crouched
        ? getConfig('crouchSpeed')
        : getConfig('playerSpeed');
      const scopeSpeedMult = m.scoped ? 0.68 : 1.0;
      const surgeSpeedMult = m.speedSurgeTimer > 0 ? 1.22 : 1.0;
      const weaponMobMult = 0.72 + (weaponDef.mobilityRating / 100) * 0.34;
      const maxSpeed =
        moveSpeedBase * scopeSpeedMult * surgeSpeedMult * weaponMobMult;

      _moveWish
        .set(0, 0, 0)
        .addScaledVector(_right, inputX)
        .addScaledVector(_forward, -inputZ);

      const accelRate = m.grounded
        ? inputLen > 0.05
          ? getConfig('steerRate')
          : getConfig('steerReturnRate')
        : 4.5;

      m.vx = approach(m.vx, _moveWish.x * maxSpeed, accelRate, dt);
      m.vz = approach(m.vz, _moveWish.z * maxSpeed, accelRate, dt);

      const jumpTap = (touch.taps.jump ?? 0) > 0;
      if (jumpTap) touch.taps.jump = 0;
      const jumpPressed = (input.actions.confirm && !m.prevJumpKey) || jumpTap;
      m.prevJumpKey = input.actions.confirm;

      if (jumpPressed && m.grounded) {
        m.vy = getConfig('jumpVelocity');
        m.grounded = false;
        m.crouched = false;
        gameAudio.playFootstepStone();
      }

      const prevGrounded = m.grounded;
      const prevVy = m.vy;
      m.vy += getConfig('gravity') * dt;

      const nextX = m.px + m.vx * dt;
      const nextZ = m.pz + m.vz * dt;
      const nextY = m.py + m.vy * dt;

      const resolved = resolveArenaHorizontalCollision(
        nextX,
        m.py,
        nextZ,
        PLAYER_RADIUS,
        m.crouched ? 1.25 : 1.85,
        mapId,
      );
      m.px = resolved.x;
      m.pz = resolved.z;

      const floorY = sampleArenaGroundY(m.px, m.pz, m.py, mapId);
      if (nextY <= floorY) {
        m.py = floorY;
        m.vy = 0;
        m.grounded = true;
        if (!prevGrounded && prevVy < -5.5) {
          m.landDip = Math.min(0.24, Math.abs(prevVy) * 0.018);
          gameAudio.playJumpLandingThud();
        }
      } else {
        m.py = nextY;
        m.grounded = false;
      }

      const targetEye = m.crouched ? CROUCH_EYE_Y : STAND_EYE_Y;
      m.eyeHeight = approach(m.eyeHeight, targetEye, 14, dt);
      m.landDip = approach(m.landDip, 0, 12, dt);

      const horizSpeed = Math.hypot(m.vx, m.vz);
      if (m.grounded && horizSpeed > 1.2) {
        m.bobPhase += dt * (m.crouched ? 6.5 : 10.5);
        m.stepTimer -= dt;
        if (m.stepTimer <= 0) {
          m.stepTimer = m.crouched ? 0.54 : 0.36;
          gameAudio.playFootstepStone();
        }
      } else {
        m.stepTimer = Math.min(m.stepTimer, 0.12);
      }

      // ---------------- RELOAD & WEAPON FIRING ----------------
      if (m.reloading) {
        m.reloadTimer -= dt;
        if (m.reloadTimer <= 0) {
          m.reloading = false;
          m.ammo[m.weaponId] = weaponDef.magSize;
          gameAudio.playPowerupChime();
        }
      }

      if (m.fireCooldown > 0) m.fireCooldown = Math.max(0, m.fireCooldown - dt);
      if (m.muzzleTimer > 0) {
        m.muzzleTimer = Math.max(0, m.muzzleTimer - dt);
        if (m.muzzleTimer === 0) setViewMuzzle(false);
      }

      const fireTouch = Boolean(touch.held.fire);
      const fireMouse = Boolean(mc.fireHeld);
      const wantsFire = weaponDef.autoFire
        ? fireMouse || fireTouch
        : (fireMouse && !m.prevFireMouse) ||
          mc.fireClicked ||
          (touch.taps.fire ?? 0) > 0;
      m.prevFireMouse = fireMouse;
      mc.fireClicked = false;
      if ((touch.taps.fire ?? 0) > 0) touch.taps.fire = 0;

      if (wantsFire && !m.reloading && m.fireCooldown <= 0) {
        if (m.ammo[m.weaponId] <= 0) {
          startReload();
        } else {
          m.ammo[m.weaponId] -= 1;
          m.shotsFired += 1;
          m.fireCooldown = 1 / weaponDef.fireRate;
          m.muzzleTimer = 0.055;
          setViewMuzzle(true);

          if (m.weaponId === 'vector_x9') {
            gameAudio.playArcadeLaser();
          } else if (m.weaponId === 'awm_apex') {
            gameAudio.playGunshotBlast();
            gameAudio.playTone({type: 'triangle', freq: 95, freqTo: 32, dur: 0.24, gain: 0.18});
          } else {
            gameAudio.playGunshotBlast();
          }

          const baseSpread = m.scoped ? weaponDef.spreadAds : weaponDef.spreadHip;
          const crouchFactor = m.crouched ? 0.65 : 1.0;
          const moveFactor =
            1 + Math.min(1, horizSpeed / 8.5) * (m.scoped ? 0.35 : 0.85);
          const totalSpread =
            (baseSpread + m.spreadBloom * 0.015) * crouchFactor * moveFactor;

          const aimPitch = m.pitch + m.recoilPitch;
          const aimYaw = m.yaw + m.recoilYaw;
          _camEuler.set(aimPitch, aimYaw, 0, 'YXZ');
          _tmpVecA.set(0, 0, -1).applyEuler(_camEuler);
          _tmpVecA.x += (Math.random() - 0.5) * totalSpread * 2;
          _tmpVecA.y += (Math.random() - 0.5) * totalSpread * 2;
          _tmpVecA.z += (Math.random() - 0.5) * totalSpread * 2;
          _tmpVecA.normalize();

          const eyeY = m.py + m.eyeHeight - m.landDip;
          spawnProjectile(
            'player',
            profile.playerName,
            'blue',
            m.weaponId,
            m.px + _tmpVecA.x * 0.55,
            eyeY - 0.04 + _tmpVecA.y * 0.55,
            m.pz + _tmpVecA.z * 0.55,
            _tmpVecA.x,
            _tmpVecA.y,
            _tmpVecA.z,
          );

          const recoilMult = (m.crouched ? 0.72 : 1.0) * (m.scoped ? 0.75 : 1.0);
          m.recoilPitch = Math.min(
            0.22,
            m.recoilPitch + weaponDef.recoilPitch * recoilMult,
          );
          m.recoilYaw +=
            (Math.random() - 0.5) * 2 * weaponDef.recoilYaw * recoilMult;
          m.weaponKickZ = Math.min(
            0.14,
            m.weaponKickZ + (m.weaponId === 'awm_apex' ? 0.12 : 0.05),
          );
          m.spreadBloom = Math.min(
            1.6,
            m.spreadBloom + (m.weaponId === 'awm_apex' ? 0.8 : 0.24),
          );

          if (m.ammo[m.weaponId] === 0) {
            startReload();
          }
        }
      }
    }

    // ---------------- FIRST-PERSON CAMERA & VIEWMODEL ----------------
    const bobOffsetY =
      m.alive && m.grounded && Math.hypot(m.vx, m.vz) > 1.2
        ? Math.sin(m.bobPhase) * (m.scoped ? 0.012 : 0.042)
        : 0;
    const camY = m.alive
      ? m.py + m.eyeHeight - m.landDip + bobOffsetY
      : m.py + 0.65;
    camera.position.set(m.px, camY, m.pz);
    _camEuler.set(
      Math.max(-1.42, Math.min(1.42, m.pitch + m.recoilPitch)),
      m.yaw + m.recoilYaw,
      m.alive ? 0 : 0.35,
      'YXZ',
    );
    camera.quaternion.setFromEuler(_camEuler);

    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = m.scoped ? weaponDef.scopeFov : baseFov;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = approach(camera.fov, targetFov, 18, dt);
        camera.updateProjectionMatrix();
      }
    }

    if (viewModelGroupRef.current) {
      viewModelGroupRef.current.visible =
        m.alive && !(m.scoped && m.weaponId === 'awm_apex');
      if (viewModelGroupRef.current.visible) {
        const adsX = m.scoped ? 0.0 : 0.24;
        const adsY = m.scoped ? -0.175 : -0.23;
        const adsZ = m.scoped ? -0.34 : -0.48;
        const reloadDipY = m.reloading ? -0.22 : 0;
        const swayX = Math.cos(m.bobPhase * 0.5) * (m.scoped ? 0.003 : 0.012);
        const swayY =
          Math.abs(Math.sin(m.bobPhase * 0.5)) * (m.scoped ? 0.003 : 0.012);

        _tmpVecA.set(
          adsX + swayX,
          adsY - swayY + reloadDipY,
          adsZ + m.weaponKickZ,
        );
        _tmpVecA.applyQuaternion(camera.quaternion);
        viewModelGroupRef.current.position.copy(camera.position).add(_tmpVecA);
        viewModelGroupRef.current.quaternion.copy(camera.quaternion);
        if (m.reloading) {
          viewModelGroupRef.current.rotateX(-0.55);
        }
      }
    }
    if (muzzleLightRef.current) {
      muzzleLightRef.current.intensity = m.muzzleTimer > 0 ? 18 : 0;
      _tmpVecA.set(0.16, -0.1, -0.9).applyQuaternion(camera.quaternion);
      muzzleLightRef.current.position.copy(camera.position).add(_tmpVecA);
    }

    // ---------------- THROWABLES (FRAG & FLASH/SMOKE GRENADES) ----------------
    const grenMesh = grenadeInstRef.current;
    for (let i = 0; i < MAX_GRENADES; i++) {
      const g = grenadesRef.current[i];
      if (!g.active) {
        if (grenMesh) {
          _tmpMat.makeScale(0, 0, 0);
          grenMesh.setMatrixAt(i, _tmpMat);
        }
        continue;
      }

      g.fuse -= dt;
      g.vy += getConfig('gravity') * 0.85 * dt;
      const nx = g.x + g.vx * dt;
      const ny = g.y + g.vy * dt;
      const nz = g.z + g.vz * dt;

      const hitWall = raycastArenaStatic(g.x, g.y, g.z, nx, ny, nz, mapId);
      if (hitWall) {
        g.vx *= -0.42;
        g.vz *= -0.42;
        g.vy = Math.abs(g.vy) * 0.35;
      } else {
        g.x = nx;
        g.y = ny;
        g.z = nz;
      }

      const groundY = sampleArenaGroundY(g.x, g.z, g.y, mapId) + 0.14;
      if (g.y < groundY) {
        g.y = groundY;
        g.vy = Math.abs(g.vy) * 0.42;
        g.vx *= 0.72;
        g.vz *= 0.72;
      }

      if (g.fuse <= 0) {
        g.active = false;
        if (g.kind === 'frag') {
          gameAudio.playChiptuneExplosion();
          spawnSparks(g.x, g.y + 0.3, g.z, '#fb923c', 18, 16);
          spawnSparks(g.x, g.y + 0.4, g.z, '#fef08a', 12, 12);

          // Physics knockback on nearby dynamic barrels & crates
          dynamicPropsRef.current.forEach((body) => {
            if (!isBodyAlive(body)) return;
            const pos = body.translation();
            const dx = pos.x - g.x;
            const dy = pos.y - g.y;
            const dz = pos.z - g.z;
            const d = Math.hypot(dx, dy, dz);
            if (d < 8.5) {
              const force = (1 - d / 8.5) * 26;
              const inv = 1 / Math.max(0.25, d);
              body.applyImpulse(
                toVec3({x: dx * inv * force, y: force * 0.55, z: dz * inv * force}),
                true,
              );
            }
          });

          // Blast damage + knockback to opposing bots
          for (const bot of botsRef.current) {
            if (!bot.alive || bot.team === g.team || bot.spawnShield > 0)
              continue;
            const dx = bot.x - g.x;
            const dy = bot.y + 0.9 - g.y;
            const dz = bot.z - g.z;
            const d = Math.hypot(dx, dy, dz);
            if (d < 6.8) {
              const blastDmg = Math.round((1 - d / 6.8) * 125);
              bot.hp -= blastDmg;
              if (g.ownerId === 'player') {
                m.hitMarker = 'body';
                m.hitMarkerTimer = 0.25;
                m.hitMarkerSeq += 1;
              }
              if (bot.hp <= 0) {
                bot.alive = false;
                bot.respawnTimer = getConfig('respawnDelaySec');
                const inv = 1 / Math.max(0.3, d);
                bot.vx = dx * inv * 12;
                bot.vz = dz * inv * 12;
                bot.fallPitch = 0.2;
                registerKill(
                  g.ownerId,
                  g.ownerName,
                  g.team,
                  bot.name,
                  bot.team,
                  'FRAG',
                  false,
                );
              }
            }
          }
        } else {
          // Tactical Flash / Smoke deployment
          gameAudio.playShieldBlock();
          spawnSparks(g.x, g.y + 0.4, g.z, '#e2e8f0', 14, 10);
          for (let si = 0; si < MAX_SMOKES; si++) {
            if (!smokesRef.current[si].active) {
              smokesRef.current[si].active = true;
              smokesRef.current[si].x = g.x;
              smokesRef.current[si].y = g.y + 1.1;
              smokesRef.current[si].z = g.z;
              smokesRef.current[si].life = 7.5;
              smokesRef.current[si].maxLife = 7.5;
              break;
            }
          }
          // Brief flash disorientation on opposing bots within 8.5m
          for (const bot of botsRef.current) {
            if (!bot.alive || bot.team === g.team) continue;
            const d = Math.hypot(bot.x - g.x, bot.z - g.z);
            if (d < 8.5) {
              bot.blindTimer = 3.2;
            }
          }
        }
      } else if (grenMesh) {
        _tmpVecA.set(g.x, g.y, g.z);
        _tmpQuat.identity();
        _tmpScale.set(0.14, 0.18, 0.14);
        _tmpMat.compose(_tmpVecA, _tmpQuat, _tmpScale);
        grenMesh.setMatrixAt(i, _tmpMat);
        _tmpColor.set(g.kind === 'frag' ? '#ef4444' : '#38bdf8');
        grenMesh.setColorAt(i, _tmpColor);
      }
    }
    if (grenMesh) {
      grenMesh.instanceMatrix.needsUpdate = true;
      if (grenMesh.instanceColor) grenMesh.instanceColor.needsUpdate = true;
    }

    // Update Smoke Clouds
    const smokeMesh = smokeInstRef.current;
    for (let i = 0; i < MAX_SMOKES; i++) {
      const sm = smokesRef.current[i];
      if (!sm.active) {
        if (smokeMesh) {
          _tmpMat.makeScale(0, 0, 0);
          smokeMesh.setMatrixAt(i, _tmpMat);
        }
        continue;
      }
      sm.life -= dt;
      if (sm.life <= 0) {
        sm.active = false;
        continue;
      }
      const age = sm.maxLife - sm.life;
      const grow = Math.min(1, age / 0.65);
      const fade = Math.min(1, sm.life / 1.4);
      const rad = 3.6 * grow * (0.45 + 0.55 * fade);
      if (smokeMesh) {
        _tmpVecA.set(sm.x, sm.y, sm.z);
        _tmpQuat.identity();
        _tmpScale.set(rad, rad * 0.72, rad);
        _tmpMat.compose(_tmpVecA, _tmpQuat, _tmpScale);
        smokeMesh.setMatrixAt(i, _tmpMat);
      }
    }
    if (smokeMesh) smokeMesh.instanceMatrix.needsUpdate = true;

    // ---------------- UPDATE 4v4 AI BOTS (Level-Scaled Tactics) ----------------
    let visualStateDirty = false;
    const nextVisualStates = {...botVisualStates};
    const wps = WAYPOINTS_BY_MAP[mapId];
    const flankWps = FLANK_WAYPOINTS_BY_MAP[mapId];
    const radarActiveNow = m.radarTimer > 0;

    for (const bot of botsRef.current) {
      if (bot.spawnShield > 0) bot.spawnShield = Math.max(0, bot.spawnShield - dt);
      if (bot.muzzleTimer > 0) bot.muzzleTimer = Math.max(0, bot.muzzleTimer - dt);
      if (bot.blindTimer > 0) bot.blindTimer = Math.max(0, bot.blindTimer - dt);

      if (!bot.alive) {
        bot.fallTimer += dt;
        bot.fallPitch = Math.min(Math.PI * 0.48, bot.fallPitch + dt * 5.2);
        bot.x += bot.vx * dt;
        bot.z += bot.vz * dt;
        bot.vx *= Math.exp(-6 * dt);
        bot.vz *= Math.exp(-6 * dt);
        const res = resolveArenaHorizontalCollision(
          bot.x,
          bot.y,
          bot.z,
          0.45,
          1.0,
          mapId,
        );
        bot.x = res.x;
        bot.z = res.z;

        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) {
          const spawns =
            bot.team === 'blue' ? BLUE_SPAWN_POINTS : RED_SPAWN_POINTS;
          const sp = spawns[Math.floor(Math.random() * spawns.length)];
          bot.x = sp[0] + (Math.random() - 0.5) * 2.2;
          bot.y = sp[1];
          bot.z = sp[2] + (Math.random() - 0.5) * 1.6;
          bot.vx = 0;
          bot.vy = 0;
          bot.vz = 0;
          bot.hp = bot.maxHp;
          bot.alive = true;
          bot.blindTimer = 0;
          bot.fallPitch = 0;
          bot.fallTimer = 0;
          bot.spawnShield = getConfig('spawnProtectSec');
          const pickList =
            Math.random() < aiDiff.flankChance ? flankWps : wps;
          const wp = pickList[Math.floor(Math.random() * pickList.length)];
          bot.waypointX = wp[0];
          bot.waypointZ = wp[1];
          bot.rotY = bot.team === 'blue' ? 0 : Math.PI;
        }
      } else if (!launchFrozen) {
        let bestTarget: {
          id: string;
          x: number;
          y: number;
          z: number;
          dist: number;
        } | null = null;
        const eyeY = bot.y + 1.55;

        // Check if blinded by smoke/flash
        if (bot.blindTimer <= 0) {
          if (bot.team === 'red' && m.alive) {
            const dist = Math.hypot(m.px - bot.x, m.pz - bot.z);
            if (
              dist < 56 &&
              !raycastArenaStatic(
                bot.x,
                eyeY,
                bot.z,
                m.px,
                m.py + m.eyeHeight - 0.15,
                m.pz,
                mapId,
              )
            ) {
              bestTarget = {
                id: 'player',
                x: m.px,
                y: m.py + m.eyeHeight - 0.25,
                z: m.pz,
                dist,
              };
            }
          }

          for (const other of botsRef.current) {
            if (!other.alive || other.team === bot.team) continue;
            const dist = Math.hypot(other.x - bot.x, other.z - bot.z);
            if (dist < 56 && (!bestTarget || dist < bestTarget.dist)) {
              if (
                !raycastArenaStatic(
                  bot.x,
                  eyeY,
                  bot.z,
                  other.x,
                  other.y + 1.4,
                  other.z,
                  mapId,
                )
              ) {
                bestTarget = {
                  id: other.id,
                  x: other.x,
                  y: other.y + 1.4,
                  z: other.z,
                  dist,
                };
              }
            }
          }
        }

        bot.strafeTimer -= dt;
        if (bot.strafeTimer <= 0) {
          bot.strafeTimer = 0.9 + Math.random() * 1.3;
          bot.strafeDir = Math.random() < 0.5 ? -1 : 1;
          bot.crouching =
            bestTarget !== null && Math.random() < aiDiff.coverUsageChance * 0.5;
        }

        let moveX = 0;
        let moveZ = 0;
        const shouldRetreat =
          aiDiff.retreatHpThreshold > 0 && bot.hp <= aiDiff.retreatHpThreshold;

        if (shouldRetreat) {
          // Elite/Master Tactical Retreat back toward team base cover when low HP!
          const retreatZ = bot.team === 'red' ? -24 : 24;
          const rx = (bot.x > 0 ? 7.5 : -7.5) - bot.x;
          const rz = retreatZ - bot.z;
          const rLen = Math.max(0.1, Math.hypot(rx, rz));
          moveX = (rx / rLen) * aiDiff.botSpeed * 1.08;
          moveZ = (rz / rLen) * aiDiff.botSpeed * 1.08;
          bot.crouching = false;
        } else if (bestTarget) {
          const dx = bestTarget.x - bot.x;
          const dz = bestTarget.z - bot.z;
          const targetRot = Math.atan2(-dx, -dz);
          const turnDiff =
            THREE.MathUtils.euclideanModulo(
              targetRot - bot.rotY + Math.PI,
              Math.PI * 2,
            ) - Math.PI;
          bot.rotY += THREE.MathUtils.clamp(turnDiff, -dt * 7.8, dt * 7.8);

          const invDist = 1 / Math.max(0.1, bestTarget.dist);
          const nx = dx * invDist;
          const nz = dz * invDist;
          const perpX = -nz * bot.strafeDir;
          const perpZ = nx * bot.strafeDir;

          const desiredDist =
            bot.weaponId === 'awm_apex'
              ? 22
              : bot.weaponId === 'vector_x9'
                ? 10
                : 16;
          const approachDir =
            bestTarget.dist > desiredDist + 4
              ? 0.65
              : bestTarget.dist < desiredDist - 4
                ? -0.45
                : 0;
          moveX = perpX * aiDiff.strafeSpeed + nx * approachDir * aiDiff.botSpeed;
          moveZ = perpZ * aiDiff.strafeSpeed + nz * approachDir * aiDiff.botSpeed;

          if (bot.targetId !== bestTarget.id) {
            bot.targetId = bestTarget.id;
            bot.reactionTimer = aiDiff.reactionDelay;
            bot.burstRemaining = aiDiff.burstShots;
            bot.burstPauseTimer = 0;
          }

          if (bot.reactionTimer > 0) {
            bot.reactionTimer -= dt;
          } else if (bot.burstPauseTimer > 0) {
            bot.burstPauseTimer -= dt;
            if (bot.burstPauseTimer <= 0) {
              bot.burstRemaining = aiDiff.burstShots;
            }
          } else {
            bot.fireCooldown -= dt;
            if (bot.fireCooldown <= 0) {
              const bw = WEAPON_MAP[bot.weaponId];
              bot.fireCooldown = Math.max(0.15, (1 / bw.fireRate) * 1.6);
              bot.muzzleTimer = 0.06;
              bot.burstRemaining -= 1;
              if (bot.burstRemaining <= 0) {
                bot.burstPauseTimer = 0.35 + aiDiff.reactionDelay * 0.5;
              }

              const aimDx = bestTarget.x - bot.x;
              const aimDy = bestTarget.y - eyeY;
              const aimDz = bestTarget.z - bot.z;
              const aimLen = Math.max(0.1, Math.hypot(aimDx, aimDy, aimDz));
              const rangePenalty =
                1 + (bestTarget.dist / 45) * (1 - aiDiff.longRangeAccuracy);
              const spread = aiDiff.aimSpreadRad * rangePenalty;

              _tmpVecB
                .set(
                  aimDx / aimLen + (Math.random() - 0.5) * spread,
                  aimDy / aimLen + (Math.random() - 0.5) * spread * 0.7,
                  aimDz / aimLen + (Math.random() - 0.5) * spread,
                )
                .normalize();

              spawnProjectile(
                bot.id,
                bot.name,
                bot.team,
                bot.weaponId,
                bot.x + _tmpVecB.x * 0.55,
                eyeY + _tmpVecB.y * 0.55,
                bot.z + _tmpVecB.z * 0.55,
                _tmpVecB.x,
                _tmpVecB.y,
                _tmpVecB.z,
              );
            }
          }
        } else {
          bot.targetId = null;
          bot.crouching = false;
          const wx = bot.waypointX - bot.x;
          const wz = bot.waypointZ - bot.z;
          const wDist = Math.hypot(wx, wz);
          if (wDist < 2.3) {
            const pickList =
              Math.random() < aiDiff.flankChance ? flankWps : wps;
            const wp = pickList[Math.floor(Math.random() * pickList.length)];
            bot.waypointX = wp[0] + (Math.random() - 0.5) * 3;
            bot.waypointZ = wp[1] + (Math.random() - 0.5) * 3;
          } else {
            moveX = (wx / wDist) * aiDiff.botSpeed;
            moveZ = (wz / wDist) * aiDiff.botSpeed;
            const targetRot = Math.atan2(-wx, -wz);
            const turnDiff =
              THREE.MathUtils.euclideanModulo(
                targetRot - bot.rotY + Math.PI,
                Math.PI * 2,
              ) - Math.PI;
            bot.rotY += THREE.MathUtils.clamp(turnDiff, -dt * 6.2, dt * 6.2);
          }
        }

        const speedScale =
          (bot.crouching ? 0.55 : 1.0) * (bot.blindTimer > 0 ? 0.45 : 1.0);
        bot.vx = approach(bot.vx, moveX * speedScale, 8, dt);
        bot.vz = approach(bot.vz, moveZ * speedScale, 8, dt);
        const res = resolveArenaHorizontalCollision(
          bot.x + bot.vx * dt,
          bot.y,
          bot.z + bot.vz * dt,
          0.44,
          1.85,
          mapId,
        );
        if (Math.hypot(res.x - bot.x, res.z - bot.z) < 0.01 && !bestTarget) {
          const wp = wps[Math.floor(Math.random() * wps.length)];
          bot.waypointX = wp[0];
          bot.waypointZ = wp[1];
        }
        bot.x = res.x;
        bot.z = res.z;
        const groundY = sampleArenaGroundY(bot.x, bot.z, bot.y, mapId);
        bot.y = approach(bot.y, groundY, 14, dt);
        bot.moving = Math.hypot(bot.vx, bot.vz) > 0.8;
      }

      const grp = botGroupRefs.current.get(bot.id);
      if (grp) {
        grp.position.set(bot.x, bot.y, bot.z);
        grp.rotation.set(bot.alive ? 0 : -bot.fallPitch, bot.rotY, 0, 'YXZ');
      }

      const desiredAnim: 'idle' | 'walk' | 'run' | 'crouch' | 'dead' = !bot.alive
        ? 'dead'
        : bot.crouching
          ? 'crouch'
          : bot.moving
            ? 'run'
            : 'idle';
      const desiredShield = bot.alive && bot.spawnShield > 0;
      const desiredMuzzle = bot.alive && bot.muzzleTimer > 0;
      const desiredRadar = bot.alive && bot.team === 'red' && radarActiveNow;
      const prevVis = nextVisualStates[bot.id];
      if (
        !prevVis ||
        prevVis.anim !== desiredAnim ||
        prevVis.shield !== desiredShield ||
        prevVis.muzzle !== desiredMuzzle ||
        prevVis.radar !== desiredRadar
      ) {
        nextVisualStates[bot.id] = {
          anim: desiredAnim,
          shield: desiredShield,
          muzzle: desiredMuzzle,
          radar: desiredRadar,
        };
        visualStateDirty = true;
      }
    }

    if (visualStateDirty) {
      setBotVisualStates(nextVisualStates);
    }

    // ---------------- PROJECTILE BALLISTICS & LONG-RANGE HIT REGISTRATION ----------------
    const bulletMesh = bulletInstRef.current;
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      const p = projectilesRef.current[i];
      if (!p.active) {
        if (bulletMesh) {
          _tmpMat.makeScale(0, 0, 0);
          bulletMesh.setMatrixAt(i, _tmpMat);
        }
        continue;
      }

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      const prevX = p.x;
      const prevY = p.y;
      const prevZ = p.z;
      p.vy -= p.drop * dt;
      const nextX = prevX + p.vx * dt;
      const nextY = prevY + p.vy * dt;
      const nextZ = prevZ + p.vz * dt;

      const staticHit = raycastArenaStatic(
        prevX,
        prevY,
        prevZ,
        nextX,
        nextY,
        nextZ,
        mapId,
      );
      let maxT = staticHit ? staticHit.t : 1.01;
      let hitHandled = false;

      // Dynamic barrels & crates knockback
      dynamicPropsRef.current.forEach((body) => {
        if (hitHandled || !isBodyAlive(body)) return;
        const pos = body.translation();
        const seg = segmentPointDistSq(
          prevX,
          prevY,
          prevZ,
          nextX,
          nextY,
          nextZ,
          pos.x,
          pos.y,
          pos.z,
        );
        if (seg.t < maxT && seg.distSq < 0.56 * 0.56) {
          const speedLen = Math.max(1, Math.hypot(p.vx, p.vy, p.vz));
          const impulseStrength = p.weaponId === 'awm_apex' ? 15 : 7.0;
          body.applyImpulse(
            toVec3({
              x: (p.vx / speedLen) * impulseStrength,
              y: 2.3,
              z: (p.vz / speedLen) * impulseStrength,
            }),
            true,
          );
          body.applyTorqueImpulse(
            toVec3({
              x: (Math.random() - 0.5) * 3,
              y: (Math.random() - 0.5) * 2,
              z: (Math.random() - 0.5) * 3,
            }),
            true,
          );
          spawnSparks(pos.x, pos.y + 0.15, pos.z, '#fb923c', 7);
          if (p.ownerId === 'player') gameAudio.playMeleePunch();
          p.active = false;
          hitHandled = true;
        }
      });

      // Opposing Bots (generous accurate long-range Headshot & Body hitboxes)
      if (!hitHandled) {
        let bestBot: BotRuntime | null = null;
        let bestBotT = maxT;
        let bestIsHead = false;

        for (const bot of botsRef.current) {
          if (!bot.alive || bot.team === p.team) continue;
          const headY = bot.y + (bot.crouching ? 1.32 : 1.69);
          const bodyCenterY = bot.y + (bot.crouching ? 0.68 : 0.92);
          const distFromShooter = Math.hypot(bot.x - prevX, bot.z - prevZ);
          const headRadius = distFromShooter > 16 ? 0.37 : 0.32;
          const bodyRadius = distFromShooter > 20 ? 0.56 : 0.52;

          const headSeg = segmentPointDistSq(
            prevX,
            prevY,
            prevZ,
            nextX,
            nextY,
            nextZ,
            bot.x,
            headY,
            bot.z,
          );
          if (headSeg.t < bestBotT && headSeg.distSq <= headRadius * headRadius) {
            bestBot = bot;
            bestBotT = headSeg.t;
            bestIsHead = true;
            continue;
          }

          const bodySeg = segmentPointDistSq(
            prevX,
            prevY,
            prevZ,
            nextX,
            nextY,
            nextZ,
            bot.x,
            bodyCenterY,
            bot.z,
          );
          if (bodySeg.t < bestBotT && bodySeg.distSq <= bodyRadius * bodyRadius) {
            bestBot = bot;
            bestBotT = bodySeg.t;
            bestIsHead = false;
          }
        }

        if (bestBot) {
          const hitX = prevX + (nextX - prevX) * bestBotT;
          const hitY = prevY + (nextY - prevY) * bestBotT;
          const hitZ = prevZ + (nextZ - prevZ) * bestBotT;

          if (bestBot.spawnShield > 0) {
            spawnSparks(hitX, hitY, hitZ, '#38bdf8', 5);
            if (p.ownerId === 'player') gameAudio.playShieldBlock();
          } else {
            const dmg = bestIsHead ? p.headshotDamage : p.damage;
            bestBot.hp -= dmg;
            spawnSparks(
              hitX,
              hitY,
              hitZ,
              bestIsHead ? '#facc15' : '#f43f5e',
              bestIsHead ? 9 : 5,
            );

            if (p.ownerId === 'player') {
              m.shotsHit += 1;
              m.hitMarker = bestIsHead ? 'head' : 'body';
              m.hitMarkerTimer = 0.24;
              m.hitMarkerSeq += 1;
              if (bestIsHead) gameAudio.playCoinPickup();
              else gameAudio.playMeleePunch();
            }

            if (bestBot.hp <= 0) {
              bestBot.alive = false;
              bestBot.respawnTimer = getConfig('respawnDelaySec');
              const speedLen = Math.max(1, Math.hypot(p.vx, p.vz));
              const kb = p.weaponId === 'awm_apex' ? 11.5 : 5.5;
              bestBot.vx = (p.vx / speedLen) * kb;
              bestBot.vz = (p.vz / speedLen) * kb;
              bestBot.fallPitch = 0.15;
              registerKill(
                p.ownerId,
                p.ownerName,
                p.team,
                bestBot.name,
                bestBot.team,
                WEAPON_MAP[p.weaponId].name,
                bestIsHead,
              );
            }
          }
          p.active = false;
          hitHandled = true;
        }
      }

      // Player Hitbox (absorbs Armor Over-Shield before HP!)
      if (!hitHandled && p.team === 'red' && m.alive) {
        const playerCenterY = m.py + (m.crouched ? 0.72 : 1.02);
        const seg = segmentPointDistSq(
          prevX,
          prevY,
          prevZ,
          nextX,
          nextY,
          nextZ,
          m.px,
          playerCenterY,
          m.pz,
        );
        if (seg.t < maxT && seg.distSq <= 0.5 * 0.5) {
          if (m.spawnShield > 0) {
            gameAudio.playShieldBlock();
          } else {
            let botDmg = Math.round(
              p.damage * (assistOnRef.current ? 0.58 : 0.76),
            );
            if (m.armor > 0) {
              const absorbed = Math.min(m.armor, botDmg);
              m.armor -= absorbed;
              botDmg -= absorbed;
            }
            m.hp = Math.max(0, m.hp - botDmg);
            m.damageFlash = 1.0;
            const incYaw = Math.atan2(-(prevX - m.px), -(prevZ - m.pz));
            m.damageDirRad = incYaw - m.yaw;
            gameAudio.playMeleePunch();

            if (m.hp <= 0) {
              m.alive = false;
              m.scoped = false;
              m.killStreak = 0;
              m.respawnTimer = getConfig('respawnDelaySec');
              m.playerDeaths += 1;
              registerKill(
                p.ownerId,
                p.ownerName,
                'red',
                profile.playerName,
                'blue',
                WEAPON_MAP[p.weaponId].name,
                false,
              );
            }
          }
          p.active = false;
          hitHandled = true;
        }
      }

      if (!hitHandled && staticHit) {
        spawnSparks(staticHit.x, staticHit.y, staticHit.z, '#fef08a', 5);
        p.active = false;
        hitHandled = true;
      }

      if (!hitHandled) {
        p.x = nextX;
        p.y = nextY;
        p.z = nextZ;

        if (bulletMesh) {
          _tmpVecA.set(p.x, p.y, p.z);
          _tmpVecB.set(p.vx, p.vy, p.vz).normalize();
          _tmpQuat.setFromUnitVectors(_upAxis, _tmpVecB);
          _tmpScale.set(0.035, p.weaponId === 'awm_apex' ? 1.85 : 0.95, 0.035);
          _tmpMat.compose(_tmpVecA, _tmpQuat, _tmpScale);
          bulletMesh.setMatrixAt(i, _tmpMat);
          _tmpColor.set(p.team === 'blue' ? '#7dd3fc' : '#fda4af');
          bulletMesh.setColorAt(i, _tmpColor);
        }
      }
    }
    if (bulletMesh) {
      bulletMesh.instanceMatrix.needsUpdate = true;
      if (bulletMesh.instanceColor) bulletMesh.instanceColor.needsUpdate = true;
    }

    // ---------------- IMPACT SPARKS ----------------
    const sparkMesh = sparkInstRef.current;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = sparksRef.current[i];
      if (!s.active) {
        if (sparkMesh) {
          _tmpMat.makeScale(0, 0, 0);
          sparkMesh.setMatrixAt(i, _tmpMat);
        }
        continue;
      }
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        continue;
      }
      s.vy -= 14 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (sparkMesh) {
        const sc = Math.max(0.01, (s.life / s.maxLife) * 0.11);
        _tmpVecC.set(s.x, s.y, s.z);
        _tmpQuat.identity();
        _tmpScale.set(sc, sc, sc);
        _tmpMat.compose(_tmpVecC, _tmpQuat, _tmpScale);
        sparkMesh.setMatrixAt(i, _tmpMat);
        _tmpColor.set(s.color);
        sparkMesh.setColorAt(i, _tmpColor);
      }
    }
    if (sparkMesh) {
      sparkMesh.instanceMatrix.needsUpdate = true;
      if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
    }

    // ---------------- THROTTLED HUD SYNC (15 Hz) ----------------
    m.hudTimer += dt;
    if (m.hudTimer >= 0.065) {
      m.hudTimer = 0;
      let countdownLabel = '';
      if (m.countdownTimer > 0) {
        if (m.countdownTimer > 1.05) countdownLabel = '3';
        else if (m.countdownTimer > 0.5) countdownLabel = '2';
        else countdownLabel = '1';
      }
      const wDef = WEAPON_MAP[m.weaponId];
      const spreadPx = Math.round(
        (m.scoped ? 4 : 12) +
          m.spreadBloom * 14 +
          Math.hypot(m.vx, m.vz) * (m.scoped ? 0.5 : 1.4),
      );

      // Compute 6x AWM Scope Rangefinder distance in meters
      let scopeDistanceM: number | null = null;
      if (m.scoped && m.weaponId === 'awm_apex') {
        _camEuler.set(m.pitch, m.yaw, 0, 'YXZ');
        _tmpVecA.set(0, 0, -1).applyEuler(_camEuler).normalize();
        const eyeY = m.py + m.eyeHeight;
        const maxDist = 75;
        const hitS = raycastArenaStatic(
          m.px,
          eyeY,
          m.pz,
          m.px + _tmpVecA.x * maxDist,
          eyeY + _tmpVecA.y * maxDist,
          m.pz + _tmpVecA.z * maxDist,
          mapId,
        );
        let bestDist = hitS ? hitS.t * maxDist : maxDist;
        for (const bot of botsRef.current) {
          if (!bot.alive || bot.team === 'blue') continue;
          const seg = segmentPointDistSq(
            m.px,
            eyeY,
            m.pz,
            m.px + _tmpVecA.x * maxDist,
            eyeY + _tmpVecA.y * maxDist,
            m.pz + _tmpVecA.z * maxDist,
            bot.x,
            bot.y + 1.35,
            bot.z,
          );
          if (seg.distSq < 0.75 * 0.75) {
            const d = seg.t * maxDist;
            if (d < bestDist) bestDist = d;
          }
        }
        scopeDistanceM = Math.max(2, Math.round(bestDist));
      }

      // Compute enemy bearings when 3-Kill Radar Pulse is active
      const radarEnemyBearings: number[] = [];
      if (m.radarTimer > 0) {
        for (const bot of botsRef.current) {
          if (!bot.alive || bot.team !== 'red') continue;
          const targetYaw = Math.atan2(-(bot.x - m.px), -(bot.z - m.pz));
          const rel =
            THREE.MathUtils.euclideanModulo(
              targetYaw - m.yaw + Math.PI,
              Math.PI * 2,
            ) - Math.PI;
          radarEnemyBearings.push(rel);
        }
      }

      onHudUpdate({
        blueScore: m.blueScore,
        redScore: m.redScore,
        targetKills,
        health: Math.ceil(m.hp),
        maxHealth: m.maxHp,
        armor: Math.ceil(m.armor),
        maxArmor: m.maxArmor,
        ammo: m.ammo[m.weaponId],
        maxAmmo: wDef.magSize,
        reloading: m.reloading,
        reloadProgress: m.reloading
          ? Math.max(0, Math.min(1, 1 - m.reloadTimer / wDef.reloadTime))
          : 1,
        weaponId: m.weaponId,
        scoped: m.scoped,
        scopeDistanceM,
        crouched: m.crouched,
        spawnProtected: m.spawnShield > 0,
        fragCount: m.fragCount,
        smokeCount: m.smokeCount,
        killStreak: m.killStreak,
        radarActive: m.radarTimer > 0,
        radarEnemyBearings,
        speedSurgeActive: m.speedSurgeTimer > 0,
        streakBanner: m.streakBanner,
        hitMarker: m.hitMarker,
        hitMarkerSeq: m.hitMarkerSeq,
        damageFlash: m.damageFlash,
        damageDirRad: m.damageDirRad,
        flashOverlay: m.flashOverlay,
        killFeed: m.killFeed,
        respawning: !m.alive,
        respawnTimer: Math.max(0, m.respawnTimer),
        playerKills: m.playerKills,
        playerDeaths: m.playerDeaths,
        playerHeadshots: m.playerHeadshots,
        spreadPx,
        pointerLocked: mc.pointerLocked,
        countdownLabel,
        matchTimeSec: m.matchTimeSec,
      });
    }
  });

  if (isLobby) {
    const shownBundle = lobbyPreview?.bundleId ?? equippedBundle;
    const shownWeapon = lobbyPreview?.weaponId ?? equippedWeapon;
    const shownSkin = lobbyPreview?.skinId ?? equippedSkins[shownWeapon];
    return (
      <LobbyHangarScene
        bundleId={shownBundle}
        weaponId={shownWeapon}
        skinId={shownSkin}
        turntableYawRef={turntableYawRef}
      />
    );
  }

  return (
    <group>
      <WarehouseArena
        mapId={selectedMap}
        registerDynamicProp={registerDynamicProp}
      />

      {botsRef.current.map((bot) => {
        const vis = botVisualStates[bot.id] ?? {
          anim: 'idle' as const,
          shield: true,
          muzzle: false,
          radar: false,
        };
        return (
          <BotEntityMesh
            key={bot.id}
            bot={bot}
            groupRefCallback={registerBotGroup}
            animState={vis.anim}
            spawnProtected={vis.shield}
            muzzleFlash={vis.muzzle}
            radarHighlighted={vis.radar}
          />
        );
      })}

      {/* First-Person 3D Weapon Viewmodel */}
      <group ref={viewModelGroupRef}>
        <Weapon3D
          weaponId={activeWeapon}
          skinId={equippedSkins[activeWeapon]}
          scale={1.0}
          muzzleFlash={viewMuzzle}
        />
      </group>
      <pointLight
        ref={muzzleLightRef}
        color="#fde047"
        intensity={0}
        distance={8}
        decay={1.8}
      />

      {/* Instanced High-Velocity Bullet Tracers */}
      <instancedMesh
        ref={bulletInstRef}
        args={[undefined, undefined, MAX_PROJECTILES]}
        frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 6]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>

      {/* Instanced Impact & Explosion Sparks */}
      <instancedMesh
        ref={sparkInstRef}
        args={[undefined, undefined, MAX_SPARKS]}
        frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>

      {/* Instanced Thrown Grenades */}
      <instancedMesh
        ref={grenadeInstRef}
        args={[undefined, undefined, MAX_GRENADES]}
        frustumCulled={false}>
        <cylinderGeometry args={[1, 1, 1, 10]} />
        <meshStandardMaterial color="#ffffff" metalness={0.5} roughness={0.4} />
      </instancedMesh>

      {/* Instanced Expanding Tactical Smoke Clouds */}
      <instancedMesh
        ref={smokeInstRef}
        args={[undefined, undefined, MAX_SMOKES]}
        frustumCulled={false}>
        <icosahedronGeometry args={[1, 2]} />
        <meshStandardMaterial
          color="#cbd5e1"
          transparent
          opacity={0.72}
          roughness={1}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
}

// ============================================================================
// WebGL Context Probe & Error Boundary
// ============================================================================

function canCreateWebGLContext(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 1;
    probeCanvas.height = 1;
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    probeCanvas.width = 0;
    probeCanvas.height = 0;
    return true;
  } catch {
    return false;
  }
}

function WebGlUnavailableFallback() {
  return (
    <div
      role="alert"
      className="w-full h-full flex items-center justify-center bg-zinc-950 text-zinc-300 p-6 text-center text-sm">
      3D graphics unavailable on this device or browser tab.
    </div>
  );
}

const WEBGL_CONTEXT_ERROR_RE = /webgl2? context/i;

class CanvasErrorBoundary extends Component<
  {readonly children: React.ReactNode},
  {readonly error: Error | null}
> {
  state: {readonly error: Error | null} = {error: null};

  static getDerivedStateFromError(error: Error) {
    return {error};
  }

  componentDidCatch(error: Error): void {
    if (WEBGL_CONTEXT_ERROR_RE.test(error?.message ?? '')) {
      console.error(error);
    }
  }

  render(): React.ReactNode {
    const {error} = this.state;
    if (error) {
      if (!WEBGL_CONTEXT_ERROR_RE.test(error.message ?? '')) {
        throw error;
      }
      return <WebGlUnavailableFallback />;
    }
    return this.props.children;
  }
}

const STATIC_CAMERA_CONFIG = {
  fov: 72,
  near: 0.08,
  far: 220,
  position: [0, 1.55, 4.2] as [number, number, number],
};

export function Game({
  gameState,
  setGameState,
  exitChat,
  gameStateRef,
  externalInputRef,
  touchRef,
  isPaused,
  assistOnRef,
  profileRef,
  commandQueueRef,
  onHudUpdate,
  onMatchFinish,
  onTogglePauseMenu,
  equippedBundle,
  equippedWeapon,
  equippedSkins,
  selectedMap,
  lobbyPreview,
}: {
  gameState: GameState;
  setGameState: React.Dispatch<React.SetStateAction<GameState>>;
  exitChat: (payload: Record<string, unknown>) => Promise<void>;
  gameStateRef: MutableRefObject<GameState>;
  externalInputRef?: MutableRefObject<InputSnapshot>;
  touchRef: MutableRefObject<TouchState>;
  isPaused: boolean;
  assistOnRef: MutableRefObject<boolean>;
  profileRef: MutableRefObject<PlayerProfile>;
  commandQueueRef: MutableRefObject<CombatCommandQueue>;
  onHudUpdate: (hud: MatchHudSnapshot) => void;
  onMatchFinish: (summary: MatchSummary) => void;
  onTogglePauseMenu: () => void;
  equippedBundle: BundleId;
  equippedWeapon: WeaponId;
  equippedSkins: Record<WeaponId, SkinId>;
  selectedMap: MapId;
  lobbyPreview: {
    bundleId?: BundleId;
    weaponId?: WeaponId;
    skinId?: SkinId;
  } | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useInput(containerRef, {enabled: true, externalInputRef});
  const [webGlAvailable, setWebGlAvailable] = useState(canCreateWebGLContext);

  const turntableYawRef = useRef(0);
  const lobbyDragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    lastX: number;
  }>({
    active: false,
    pointerId: null,
    lastX: 0,
  });

  const mouseControlRef = useRef({
    lookDeltaX: 0,
    lookDeltaY: 0,
    fireHeld: false,
    fireClicked: false,
    scopeHeld: false,
    scopeClicked: false,
    pointerLocked: false,
  });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let dragAimPointerId: number | null = null;
    let lastDragX = 0;
    let lastDragY = 0;

    const onPointerLockChange = () => {
      mouseControlRef.current.pointerLocked =
        document.pointerLockElement !== null;
    };

    const onDocMouseMove = (e: MouseEvent) => {
      if (gameStateRef.current.status !== 'PLAYING' || isPaused) return;
      if (document.pointerLockElement) {
        mouseControlRef.current.lookDeltaX += e.movementX;
        mouseControlRef.current.lookDeltaY += e.movementY;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 2) {
        e.preventDefault();
      }
      if (gameStateRef.current.status === 'START') {
        lobbyDragRef.current = {
          active: true,
          pointerId: e.pointerId,
          lastX: e.clientX,
        };
        if (container.isConnected) {
          try {
            container.setPointerCapture(e.pointerId);
          } catch {}
        }
        return;
      }

      if (gameStateRef.current.status !== 'PLAYING' || isPaused) return;
      if (e.pointerType !== 'mouse') return;

      e.preventDefault();

      const canvas = container.querySelector('canvas');
      if (canvas && !document.pointerLockElement && canvas.requestPointerLock) {
        Promise.resolve(canvas.requestPointerLock()).catch(() => {});
      }

      if (e.button === 0) {
        mouseControlRef.current.fireHeld = true;
        mouseControlRef.current.fireClicked = true;
      } else if (e.button === 2) {
        mouseControlRef.current.scopeHeld = true;
        mouseControlRef.current.scopeClicked = true;
      }

      dragAimPointerId = e.pointerId;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (gameStateRef.current.status === 'START') {
        if (
          lobbyDragRef.current.active &&
          lobbyDragRef.current.pointerId === e.pointerId
        ) {
          e.preventDefault();
          const dx = e.clientX - lobbyDragRef.current.lastX;
          lobbyDragRef.current.lastX = e.clientX;
          turntableYawRef.current += dx * 0.012;
        }
        return;
      }

      if (gameStateRef.current.status !== 'PLAYING' || isPaused) return;
      if (e.pointerType !== 'mouse') return;

      if (!document.pointerLockElement) {
        e.preventDefault();
        if (
          dragAimPointerId === e.pointerId ||
          mouseControlRef.current.scopeHeld ||
          mouseControlRef.current.fireHeld
        ) {
          const dx = e.clientX - lastDragX;
          const dy = e.clientY - lastDragY;
          lastDragX = e.clientX;
          lastDragY = e.clientY;
          mouseControlRef.current.lookDeltaX += dx;
          mouseControlRef.current.lookDeltaY += dy;
        } else {
          lastDragX = e.clientX;
          lastDragY = e.clientY;
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (lobbyDragRef.current.pointerId === e.pointerId) {
        lobbyDragRef.current.active = false;
        lobbyDragRef.current.pointerId = null;
      }
      if (dragAimPointerId === e.pointerId) {
        dragAimPointerId = null;
      }
      if (e.pointerType === 'mouse') {
        if (e.button === 0) mouseControlRef.current.fireHeld = false;
        if (e.button === 2) mouseControlRef.current.scopeHeld = false;
      }
    };

    const onWindowBlur = () => {
      mouseControlRef.current.fireHeld = false;
      mouseControlRef.current.scopeHeld = false;
      lobbyDragRef.current.active = false;
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('mousemove', onDocMouseMove);
    window.addEventListener('mouseup', onPointerUp as unknown as EventListener);
    window.addEventListener('blur', onWindowBlur);
    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointercancel', onPointerUp);
    container.addEventListener('contextmenu', onContextMenu);

    return () => {
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('mousemove', onDocMouseMove);
      window.removeEventListener(
        'mouseup',
        onPointerUp as unknown as EventListener,
      );
      window.removeEventListener('blur', onWindowBlur);
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointercancel', onPointerUp);
      container.removeEventListener('contextmenu', onContextMenu);
    };
  }, [gameStateRef, isPaused]);

  useEffect(() => {
    if (
      (isPaused || gameState.status !== 'PLAYING') &&
      document.pointerLockElement
    ) {
      try {
        document.exitPointerLock();
      } catch {}
    }
    if (isPaused || gameState.status !== 'PLAYING') {
      mouseControlRef.current.fireHeld = false;
      mouseControlRef.current.scopeHeld = false;
    }
  }, [isPaused, gameState.status]);

  const createGlRenderer = useCallback(
    (defaultProps: Record<string, unknown>) => {
      try {
        const context =
          !defaultProps.context &&
          defaultProps.canvas instanceof HTMLCanvasElement
            ? (defaultProps.canvas.getContext('webgl2', {
                alpha: false,
                antialias: false,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: false,
              }) ?? undefined)
            : undefined;
        const renderer = new THREE.WebGLRenderer({
          ...defaultProps,
          ...(context ? {context} : {}),
          alpha: false,
          antialias: false,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: false,
        });
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        return renderer;
      } catch (err) {
        console.error(err);
        setWebGlAvailable(false);
        return new Promise<never>(() => {});
      }
    },
    [],
  );

  const mapLighting =
    gameState.status === 'START'
      ? {
          bg: getConfig('backgroundColor'),
          ambientColor: getConfig('ambientColor'),
          ambientIntensity: getConfig('ambientIntensity'),
          sunColor: getConfig('sunColor'),
          sunIntensity: getConfig('sunIntensity'),
          hemiSky: getConfig('hemiSkyColor'),
          hemiGround: getConfig('hemiGroundColor'),
          hemiIntensity: getConfig('hemiIntensity'),
        }
      : {
          bg: MAP_MAP[selectedMap].skyColor,
          ambientColor: MAP_MAP[selectedMap].ambientColor,
          ambientIntensity: MAP_MAP[selectedMap].ambientIntensity,
          sunColor: MAP_MAP[selectedMap].sunColor,
          sunIntensity: MAP_MAP[selectedMap].sunIntensity,
          hemiSky: MAP_MAP[selectedMap].hemiSkyColor,
          hemiGround: MAP_MAP[selectedMap].hemiGroundColor,
          hemiIntensity: MAP_MAP[selectedMap].hemiIntensity,
        };

  return (
    <div
      ref={containerRef}
      className="w-full h-full canvas-wrapper select-none touch-none"
      style={{touchAction: 'none', overscrollBehavior: 'none'}}
      onContextMenu={(e) => e.preventDefault()}>
      {webGlAvailable ? (
        <CanvasErrorBoundary>
          <Canvas
            shadows
            dpr={[1, 1.25]}
            camera={STATIC_CAMERA_CONFIG}
            gl={createGlRenderer}>
            <color attach="background" args={[mapLighting.bg]} />
            <fog attach="fog" args={[mapLighting.bg, 46, 118]} />
            <Suspense fallback={null}>
              <ambientLight
                color={mapLighting.ambientColor}
                intensity={mapLighting.ambientIntensity}
              />
              <SunLight
                color={mapLighting.sunColor}
                intensity={mapLighting.sunIntensity}
              />
              <hemisphereLight
                color={mapLighting.hemiSky}
                groundColor={mapLighting.hemiGround}
                intensity={mapLighting.hemiIntensity}
              />

              <Physics
                gravity={[0, getConfig('gravity'), 0]}
                timeStep={1 / 60}
                interpolate={false}
                paused={isPaused || gameState.status !== 'PLAYING'}>
                <VanguardScene
                  gameState={gameState}
                  setGameState={setGameState}
                  gameStateRef={gameStateRef}
                  inputRef={inputRef}
                  touchRef={touchRef}
                  isPaused={isPaused}
                  assistOnRef={assistOnRef}
                  profileRef={profileRef}
                  turntableYawRef={turntableYawRef}
                  mouseControlRef={mouseControlRef}
                  commandQueueRef={commandQueueRef}
                  onHudUpdate={onHudUpdate}
                  onMatchFinish={onMatchFinish}
                  exitChat={exitChat}
                  onTogglePauseMenu={onTogglePauseMenu}
                  equippedBundle={equippedBundle}
                  equippedWeapon={equippedWeapon}
                  equippedSkins={equippedSkins}
                  selectedMap={selectedMap}
                  lobbyPreview={lobbyPreview}
                />
              </Physics>

              <EffectComposer multisampling={4}>
                <Bloom
                  luminanceThreshold={1.1}
                  luminanceSmoothing={0.85}
                  intensity={0.44}
                  mipmapBlur
                />
              </EffectComposer>
            </Suspense>
          </Canvas>
        </CanvasErrorBoundary>
      ) : (
        <WebGlUnavailableFallback />
      )}
    </div>
  );
}
