// tslint:disable
/* eslint-disable */
import {
  Play,
  RotateCw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {LobbyPages} from './components/LobbyPages';
import {
  BUNDLES,
  BUNDLE_MAP,
  EVENTS_MISSIONS,
  GUN_SKINS,
  MAPS,
  MAP_MAP,
  SKIN_MAP,
  SUPPLY_CRATE_COST,
  WEAPONS,
  WEAPON_MAP,
  calculateLevelFromXp,
  getAiDifficultyForLevel,
  getConfig,
  getLevelProgress,
} from './constants';
import {type CombatCommandQueue, Game} from './Game';
import {createInitialInputSnapshot, type InputSnapshot} from './input';
import {
  DEFAULT_SETTINGS,
  loadPlayerProfile,
  savePlayerProfile,
} from './storage';
import {
  ShooterTouchControls,
  createTouchState,
  useTouchMode,
  useTouchReset,
} from './TouchControls';
import type {
  BundleId,
  LobbyPage,
  MapId,
  MatchHudSnapshot,
  MatchRecord,
  MatchSummary,
  PlayerProfile,
  PlayerSettings,
  SkinId,
  SupplyCrateReward,
  WeaponId,
} from './types';
import BackgroundMusic from './utils/BackgroundMusic';
import {
  type GameState,
  MenuOverlay,
  gameAudio,
  useAutoFocus,
} from './utils/helper';
import {
  usePlayground,
  usePlaygroundGameLifecycle,
  usePlaygroundResume,
  useRpc,
} from './utils/usePlayground';

function createInitialHud(weaponId: WeaponId): MatchHudSnapshot {
  const w = WEAPON_MAP[weaponId];
  return {
    blueScore: 0,
    redScore: 0,
    targetKills: getConfig('targetKills'),
    health: getConfig('playerHealth'),
    maxHealth: getConfig('playerHealth'),
    armor: 0,
    maxArmor: 50,
    ammo: w.magSize,
    maxAmmo: w.magSize,
    reloading: false,
    reloadProgress: 1,
    weaponId,
    scoped: false,
    scopeDistanceM: null,
    crouched: false,
    spawnProtected: true,
    fragCount: 2,
    smokeCount: 2,
    killStreak: 0,
    radarActive: false,
    radarEnemyBearings: [],
    speedSurgeActive: false,
    streakBanner: '',
    hitMarker: 'none',
    hitMarkerSeq: 0,
    damageFlash: 0,
    damageDirRad: 0,
    flashOverlay: 0,
    killFeed: [],
    respawning: false,
    respawnTimer: 0,
    playerKills: 0,
    playerDeaths: 0,
    playerHeadshots: 0,
    spreadPx: 14,
    pointerLocked: false,
    countdownLabel: '3',
    matchTimeSec: 0,
  };
}

export default function App() {
  // --- PLAYGROUND SDK INTEGRATION ---
  const {sdk, isReady} = usePlayground();
  const [exitChat] = useRpc<Record<string, unknown>, void>('ExitChat');
  const sharedInputRef = useRef<InputSnapshot>(createInitialInputSnapshot());
  const touchRef = useRef(createTouchState());
  const showTouchControls = useTouchMode(touchRef);

  // Persistent Player Profile (localStorage requested by user)
  const [profile, setProfile] = useState<PlayerProfile>(() =>
    loadPlayerProfile(),
  );
  const profileRef = useRef<PlayerProfile>(profile);
  profileRef.current = profile;

  useEffect(() => {
    savePlayerProfile(profile);
  }, [profile]);

  // Sync SFX volume & mute from Settings directly into Web Audio engine
  useEffect(() => {
    gameAudio.setVolume(profile.settings.sfxVolume);
    gameAudio.setMuted(profile.settings.sfxMuted);
  }, [profile.settings.sfxVolume, profile.settings.sfxMuted]);

  // Load crisp tactical Google Fonts
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.getElementById('vanguard-google-fonts')) return;
    const link = document.createElement('link');
    link.id = 'vanguard-google-fonts';
    link.rel = 'stylesheet';
    link.href =
      'https://fonts.googleapis.com/css2?family=Orbitron:wght@700;900&family=Rajdhani:wght@600;700&display=swap';
    document.head.appendChild(link);
  }, []);

  // Do not remove: Playground save/resume
  const {initialLevel, initialScore, persistenceEnabled, autoStartPending} =
    usePlaygroundResume({
      isReady,
      onAutoStart: () => {
        if (gameStateRef.current.status === 'START') {
          initGame();
        }
      },
    });

  const startLevel = initialLevel;
  const startScore = initialScore;

  const levelStartScoreRef = useRef(startScore);
  const prevLevelRef = useRef(startLevel);
  const runWonRef = useRef(false);

  const [gameState, setGameState] = useState<GameState>({
    status: 'START',
    score: startScore,
    level: startLevel,
  });

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  const [gameKey, setGameKey] = useState(0);
  const [activeLobbyPage, setActiveLobbyPage] = useState<LobbyPage>('LOBBY');
  const [lobbyPreview, setLobbyPreview] = useState<{
    bundleId?: BundleId;
    weaponId?: WeaponId;
    skinId?: SkinId;
    label: string;
    price: number;
    owned: boolean;
  } | null>(null);
  const [isGameMenuOpen, setIsGameMenuOpen] = useState(false);
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const [assistOn, setAssistOn] = useState(false);
  const assistOnRef = useRef(assistOn);
  assistOnRef.current = assistOn;

  const [editingLobbyName, setEditingLobbyName] = useState(false);
  const [lobbyNameDraft, setLobbyNameDraft] = useState(profile.playerName);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [matchHud, setMatchHud] = useState<MatchHudSnapshot>(() =>
    createInitialHud(profile.equippedWeapon),
  );
  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);

  const commandQueueRef = useRef<CombatCommandQueue>({
    switchWeapon: null,
    toggleCrouch: false,
    reload: false,
    toggleScope: false,
    throwFrag: false,
    throwSmoke: false,
  });

  // Reset touch inputs cleanly on phase/menu transitions
  useTouchReset(touchRef, gameState.status, showTouchControls, isGameMenuOpen);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (gameState.level !== prevLevelRef.current) {
      prevLevelRef.current = gameState.level;
      levelStartScoreRef.current = gameStateRef.current.score;
    }
  }, [gameState.level]);

  useEffect(() => {
    if (gameState.status === 'VICTORY') {
      runWonRef.current = true;
    }
  }, [gameState.status]);

  useEffect(() => {
    if (gameState.status === 'GAME_OVER') gameAudio.playDefeatMotif();
    if (gameState.status === 'VICTORY') gameAudio.playVictoryFanfare();
  }, [gameState.status]);

  useEffect(() => {
    (window as unknown as Record<string, unknown>).canHandleBackKey = [
      'PLAYING',
      'PAUSED',
    ].includes(gameState.status);
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        {
          type: 'PLAYGROUND_CAN_HANDLE_BACK_KEY',
          value: ['PLAYING', 'PAUSED'].includes(gameState.status),
        },
        '*',
      );
    }
  }, [gameState.status]);

  // --- Game Init / Run Control ---
  const startRun = useCallback(
    (level: number, score: number) => {
      levelStartScoreRef.current = score;
      prevLevelRef.current = level;
      runWonRef.current = false;
      setIsGameMenuOpen(false);
      setIsHowToPlayOpen(false);
      setActiveLobbyPage('LOBBY');
      setLobbyPreview(null);
      setMatchSummary(null);
      setMatchHud(createInitialHud(profileRef.current.equippedWeapon));
      Object.assign(sharedInputRef.current, createInitialInputSnapshot());
      setGameState((prev) => ({
        ...prev,
        status: 'PLAYING',
        level,
        score,
      }));
      setGameKey((prev) => prev + 1);
      if (sdk) {
        sdk.startGame();
      }
    },
    [sdk],
  );

  const initGame = useCallback(() => {
    const playerLvl = calculateLevelFromXp(profileRef.current.xp);
    if (persistenceEnabled && !runWonRef.current) {
      startRun(gameStateRef.current.level, levelStartScoreRef.current);
    } else {
      startRun(playerLvl, 0);
    }
  }, [startRun, persistenceEnabled]);

  const resetGame = useCallback(() => {
    startRun(1, 0);
  }, [startRun]);

  usePlaygroundGameLifecycle(gameState, sdk);

  const hasAutoplayed = useRef(false);
  useEffect(() => {
    if (
      !hasAutoplayed.current &&
      new URLSearchParams(window.location.search).has('autoplay')
    ) {
      hasAutoplayed.current = true;
      initGame();
    }
  }, [initGame]);

  const handleMatchFinish = useCallback((summary: MatchSummary) => {
    setMatchSummary(summary);
    const record: MatchRecord = {
      id: `match_${Date.now()}`,
      timestamp: Date.now(),
      result: summary.won ? 'WIN' : 'LOSS',
      mapId: summary.mapId,
      mapName: summary.mapName,
      blueScore: summary.blueScore,
      redScore: summary.redScore,
      kills: summary.kills,
      deaths: summary.deaths,
      headshots: summary.headshots,
      accuracy: summary.accuracy,
      xpEarned: summary.xpEarned,
      coinsEarned: summary.coinsEarned,
      difficultyTier: summary.difficultyTier,
      weaponUsed: profileRef.current.equippedWeapon,
      mvpName: summary.mvpName,
      mvpKills: summary.mvpKills,
    };

    setProfile((prev) => ({
      ...prev,
      xp: prev.xp + summary.xpEarned,
      coins: prev.coins + summary.coinsEarned,
      matchHistory: [record, ...prev.matchHistory].slice(0, 40),
      missionStats: {
        totalKills: prev.missionStats.totalKills + summary.kills,
        totalWins: prev.missionStats.totalWins + (summary.won ? 1 : 0),
        totalHeadshots: prev.missionStats.totalHeadshots + summary.headshots,
        totalMatches: prev.missionStats.totalMatches + 1,
      },
    }));

    if (summary.newLevel > summary.previousLevel) {
      window.setTimeout(() => gameAudio.playLevelUpStinger(), 450);
    }

    setGameState((prev) => ({
      ...prev,
      status: summary.won ? 'VICTORY' : 'GAME_OVER',
    }));
  }, []);

  // --- Profile / Store / Events / Inventory / Settings Actions ---
  const handleSelectMap = useCallback((mapId: MapId) => {
    gameAudio.playCrispClick();
    setProfile((prev) => ({...prev, selectedMap: mapId}));
  }, []);

  const handleUpdateName = useCallback(
    (name: string) => {
      const clean = name.trim().slice(0, 18);
      if (!clean) return;
      setProfile((prev) => ({...prev, playerName: clean}));
      setLobbyNameDraft(clean);
      showToast(`Callsign updated: ${clean}`);
    },
    [showToast],
  );

  const handleBuyBundle = useCallback(
    (bundleId: BundleId) => {
      const bundle = BUNDLE_MAP[bundleId];
      if (!bundle) return;
      if (profileRef.current.ownedBundles.includes(bundleId)) return;
      if (profileRef.current.coins < bundle.price) {
        gameAudio.playErrorBuzz();
        showToast(`Need ${bundle.price - profileRef.current.coins} more Coins`);
        return;
      }
      gameAudio.playCoinPickup();
      setProfile((prev) => ({
        ...prev,
        coins: prev.coins - bundle.price,
        ownedBundles: [...prev.ownedBundles, bundleId],
        equippedBundle: bundleId,
      }));
      setLobbyPreview(null);
      showToast(`Unlocked & Equipped: ${bundle.name}`);
    },
    [showToast],
  );

  const handleEquipBundle = useCallback(
    (bundleId: BundleId) => {
      if (!profileRef.current.ownedBundles.includes(bundleId)) return;
      gameAudio.playConfirmSelect();
      setProfile((prev) => ({...prev, equippedBundle: bundleId}));
      showToast(`Equipped: ${BUNDLE_MAP[bundleId].name}`);
    },
    [showToast],
  );

  const handleBuySkin = useCallback(
    (skinId: SkinId) => {
      const skin = SKIN_MAP[skinId];
      if (!skin) return;
      if (profileRef.current.ownedSkins.includes(skinId)) return;
      if (profileRef.current.coins < skin.price) {
        gameAudio.playErrorBuzz();
        showToast(`Need ${skin.price - profileRef.current.coins} more Coins`);
        return;
      }
      gameAudio.playCoinPickup();
      setProfile((prev) => ({
        ...prev,
        coins: prev.coins - skin.price,
        ownedSkins: [...prev.ownedSkins, skinId],
        equippedSkins: {
          ...prev.equippedSkins,
          [prev.equippedWeapon]: skinId,
        },
      }));
      setLobbyPreview(null);
      showToast(`Unlocked Skin: ${skin.name}`);
    },
    [showToast],
  );

  const handleEquipSkin = useCallback(
    (weaponId: WeaponId, skinId: SkinId) => {
      if (!profileRef.current.ownedSkins.includes(skinId)) return;
      gameAudio.playConfirmSelect();
      setProfile((prev) => ({
        ...prev,
        equippedWeapon: weaponId,
        equippedSkins: {
          ...prev.equippedSkins,
          [weaponId]: skinId,
        },
      }));
      showToast(`${WEAPON_MAP[weaponId].name}: ${SKIN_MAP[skinId].name}`);
    },
    [showToast],
  );

  const handleEquipWeapon = useCallback((weaponId: WeaponId) => {
    gameAudio.playCrispClick();
    setProfile((prev) => ({...prev, equippedWeapon: weaponId}));
  }, []);

  /** Opens a Tactical Supply Crate using non-staked earned Coins. */
  const handleOpenSupplyCrate = useCallback((): SupplyCrateReward | null => {
    const p = profileRef.current;
    if (p.coins < SUPPLY_CRATE_COST) {
      gameAudio.playErrorBuzz();
      showToast(`Need ${SUPPLY_CRATE_COST - p.coins} more Coins`);
      return null;
    }

    const paidBundles = BUNDLES.filter((b) => b.price > 0);
    const paidSkins = GUN_SKINS.filter((s) => s.price > 0);
    const pool = [
      ...paidBundles.map((b) => ({kind: 'bundle' as const, item: b})),
      ...paidSkins.map((s) => ({kind: 'skin' as const, item: s})),
    ];
    const pick = pool[Math.floor(Math.random() * pool.length)];

    if (pick.kind === 'bundle') {
      const b = pick.item;
      if (p.ownedBundles.includes(b.id)) {
        const refund = Math.round(SUPPLY_CRATE_COST * 0.7);
        gameAudio.playCoinPickup();
        setProfile((prev) => ({
          ...prev,
          coins: prev.coins - SUPPLY_CRATE_COST + refund,
        }));
        return {
          kind: 'duplicate_coins',
          itemName: b.name,
          rarity: b.rarity,
          coinsBonus: refund,
        };
      }
      gameAudio.playLevelUpStinger();
      setProfile((prev) => ({
        ...prev,
        coins: prev.coins - SUPPLY_CRATE_COST,
        ownedBundles: [...prev.ownedBundles, b.id],
      }));
      return {
        kind: 'bundle',
        itemName: b.name,
        rarity: b.rarity,
        bundleId: b.id,
      };
    }

    const s = pick.item;
    if (p.ownedSkins.includes(s.id)) {
      const refund = Math.round(SUPPLY_CRATE_COST * 0.7);
      gameAudio.playCoinPickup();
      setProfile((prev) => ({
        ...prev,
        coins: prev.coins - SUPPLY_CRATE_COST + refund,
      }));
      return {
        kind: 'duplicate_coins',
        itemName: s.name,
        rarity: s.rarity,
        coinsBonus: refund,
      };
    }
    gameAudio.playLevelUpStinger();
    setProfile((prev) => ({
      ...prev,
      coins: prev.coins - SUPPLY_CRATE_COST,
      ownedSkins: [...prev.ownedSkins, s.id],
    }));
    return {
      kind: 'skin',
      itemName: s.name,
      rarity: s.rarity,
      skinId: s.id,
    };
  }, [showToast]);

  const handleClaimMission = useCallback(
    (missionId: string) => {
      const mission = EVENTS_MISSIONS.find((m) => m.id === missionId);
      if (!mission) return;
      const p = profileRef.current;
      if (p.claimedMissions.includes(missionId)) return;
      if ((p.missionStats[mission.statKey] ?? 0) < mission.target) return;
      gameAudio.playCoinPickup();
      setProfile((prev) => ({
        ...prev,
        coins: prev.coins + mission.rewardCoins,
        claimedMissions: [...prev.claimedMissions, missionId],
      }));
      showToast(`Claimed +${mission.rewardCoins} Coins!`);
    },
    [showToast],
  );

  const handleUpdateSettings = useCallback((patch: Partial<PlayerSettings>) => {
    setProfile((prev) => ({
      ...prev,
      settings: {...prev.settings, ...patch},
    }));
  }, []);

  const handleResetSettings = useCallback(() => {
    setProfile((prev) => ({
      ...prev,
      settings: {...DEFAULT_SETTINGS},
    }));
    showToast('Settings reset to tactical defaults');
  }, [showToast]);

  const handleTogglePauseMenu = useCallback(() => {
    setIsHowToPlayOpen(false);
    setIsGameMenuOpen((prev) => !prev);
  }, []);

  const lvlInfo = getLevelProgress(profile.xp);
  const aiTier = getAiDifficultyForLevel(lvlInfo.level, assistOn);
  const selectedMapDef = MAP_MAP[profile.selectedMap];
  const unclaimedEventsCount = useMemo(
    () =>
      EVENTS_MISSIONS.filter(
        (m) =>
          (profile.missionStats[m.statKey] ?? 0) >= m.target &&
          !profile.claimedMissions.includes(m.id),
      ).length,
    [profile.missionStats, profile.claimedMissions],
  );

  const isMusicPlaying =
    gameState.status === 'PLAYING' && !isGameMenuOpen && !isHowToPlayOpen;
  const playBtnRef = useAutoFocus<HTMLButtonElement>(
    gameState.status === 'START' &&
      !autoStartPending &&
      activeLobbyPage === 'LOBBY' &&
      !lobbyPreview,
  );

  const activeWeaponDef = WEAPON_MAP[matchHud.weaponId];

  return (
    <div
      className="fixed inset-0 overflow-hidden touch-none flex flex-col bg-slate-950 text-white select-none"
      style={{
        fontFamily: "'Rajdhani', system-ui, sans-serif",
        touchAction: 'none',
        overscrollBehavior: 'none',
      }}
      onContextMenu={(e) => e.preventDefault()}>
      <BackgroundMusic
        url={getConfig('backgroundMusicUrl')}
        isPlaying={isMusicPlaying}
        isMuted={musicMuted}
        volume={getConfig('defaultMusicVolume')}
      />

      {/* ===================== PLAYING TOP HUD HEADER ===================== */}
      {gameState.status === 'PLAYING' && (
        <header className="w-full max-w-full overflow-x-hidden flex flex-wrap items-center justify-between gap-x-1.5 gap-y-1 px-2 sm:px-3 py-1.5 bg-slate-950/90 border-b border-slate-800 z-20 shrink-0">
          {/* Left Group: 4v4 Scoreboard + HP/Armor + K/D */}
          <div className="flex flex-wrap items-center gap-1 min-w-0">
            <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[11px] sm:text-xs font-black whitespace-nowrap">
              <span className="text-sky-400">BLU {matchHud.blueScore}</span>
              <span className="text-slate-500">/</span>
              <span className="text-rose-400">RED {matchHud.redScore}</span>
            </div>

            <div className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-[11px] sm:text-xs font-bold whitespace-nowrap">
              <span
                className={
                  matchHud.health <= 30 ? 'text-rose-400' : 'text-emerald-400'
                }>
                HP {matchHud.health}
              </span>
              {matchHud.armor > 0 && (
                <span className="text-cyan-300">+{matchHud.armor}</span>
              )}
            </div>

            <div className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-[10px] sm:text-xs font-mono text-amber-300 whitespace-nowrap">
              K:{matchHud.playerKills} D:{matchHud.playerDeaths}
              {matchHud.killStreak >= 2 ? ` · ${matchHud.killStreak}x` : ''}
            </div>
          </div>

          {/* Right Group: Loadout + Throwables + Crouch + Reload + Menu (0px overlap with bottom touch controls!) */}
          <div className="flex flex-wrap items-center gap-1 min-w-0">
            {WEAPONS.map((w, idx) => (
              <button
                key={w.id}
                type="button"
                onClick={() => {
                  commandQueueRef.current.switchWeapon = w.id;
                }}
                className={`px-1.5 py-0.5 rounded text-[10px] sm:text-xs font-bold border whitespace-nowrap ${
                  matchHud.weaponId === w.id
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                }`}>
                {!showTouchControls ? `${idx + 1}:` : ''}
                {w.id === 'm4_vanguard'
                  ? 'M4'
                  : w.id === 'vector_x9'
                    ? 'V-X9'
                    : 'AWM'}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                commandQueueRef.current.throwFrag = true;
              }}
              className="px-1.5 py-0.5 rounded text-[10px] sm:text-xs font-bold bg-slate-900 border border-rose-500/50 text-rose-300 whitespace-nowrap">
              G:{matchHud.fragCount}
            </button>

            <button
              type="button"
              onClick={() => {
                commandQueueRef.current.throwSmoke = true;
              }}
              className="px-1.5 py-0.5 rounded text-[10px] sm:text-xs font-bold bg-slate-900 border border-sky-500/50 text-sky-300 whitespace-nowrap">
              Q:{matchHud.smokeCount}
            </button>

            <button
              type="button"
              onClick={() => {
                commandQueueRef.current.toggleCrouch = true;
              }}
              className={`px-1.5 py-0.5 rounded text-[10px] sm:text-xs font-bold border whitespace-nowrap ${
                matchHud.crouched
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                  : 'bg-slate-900 text-slate-300 border-slate-700'
              }`}>
              {matchHud.crouched ? 'CRCH' : 'STND'}
            </button>

            <button
              type="button"
              onClick={() => {
                commandQueueRef.current.reload = true;
              }}
              className="px-1.5 py-0.5 rounded text-[10px] sm:text-xs font-mono font-bold bg-slate-900 border border-slate-700 text-cyan-300 whitespace-nowrap">
              {matchHud.reloading
                ? 'RLD'
                : `${matchHud.ammo}/${matchHud.maxAmmo}`}
            </button>

            <button
              type="button"
              onClick={() => {
                gameAudio.playCrispClick();
                handleTogglePauseMenu();
              }}
              className="shrink-0 ml-0.5 px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-black text-white">
              Menu
            </button>
          </div>
        </header>
      )}

      {/* ===================== 3D CANVAS AREA ===================== */}
      <div className="flex-1 w-full min-h-0 relative overflow-hidden">
        <Game
          key={gameKey}
          gameState={gameState}
          setGameState={setGameState}
          exitChat={exitChat}
          gameStateRef={gameStateRef}
          externalInputRef={sharedInputRef}
          touchRef={touchRef}
          isPaused={isGameMenuOpen || isHowToPlayOpen}
          assistOnRef={assistOnRef}
          profileRef={profileRef}
          commandQueueRef={commandQueueRef}
          onHudUpdate={setMatchHud}
          onMatchFinish={handleMatchFinish}
          onTogglePauseMenu={handleTogglePauseMenu}
          equippedBundle={profile.equippedBundle}
          equippedWeapon={profile.equippedWeapon}
          equippedSkins={profile.equippedSkins}
          selectedMap={profile.selectedMap}
          lobbyPreview={lobbyPreview}
        />

        {/* ===================== 3D STORE PREVIEW BANNER ===================== */}
        {gameState.status === 'START' &&
          activeLobbyPage === 'LOBBY' &&
          lobbyPreview && (
            <div className="absolute inset-x-0 bottom-4 z-30 flex justify-center px-3 pointer-events-none">
              <div className="pointer-events-auto bg-slate-950/92 border-2 border-cyan-400 rounded-xl px-4 py-3 flex flex-wrap items-center justify-center gap-3 shadow-2xl">
                <div className="text-left">
                  <div className="text-[10px] uppercase tracking-widest text-cyan-300 font-bold">
                    3D Armory Inspection · Drag to Rotate 360°
                  </div>
                  <div className="text-sm font-black text-white">
                    {lobbyPreview.label}
                  </div>
                </div>
                {!lobbyPreview.owned && (
                  <button
                    type="button"
                    onClick={() => {
                      if (lobbyPreview.bundleId) {
                        handleBuyBundle(lobbyPreview.bundleId);
                      } else if (lobbyPreview.skinId) {
                        handleBuySkin(lobbyPreview.skinId);
                      }
                    }}
                    className="min-h-[40px] px-4 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs uppercase">
                    Buy · {lobbyPreview.price} Coins
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setLobbyPreview(null);
                    setActiveLobbyPage('STORE');
                  }}
                  className="min-h-[40px] px-4 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200 font-bold text-xs uppercase">
                  &lt; Back to Store
                </button>
              </div>
            </div>
          )}

        {/* ===================== 3D TACTICAL LOBBY HUD (START) ===================== */}
        {gameState.status === 'START' &&
          !autoStartPending &&
          activeLobbyPage === 'LOBBY' &&
          !lobbyPreview && (
            <div className="absolute inset-0 pointer-events-none z-20 flex flex-col justify-between p-3 sm:p-5">
              {/* Top Row: Top-Left Profile Card & Top-Right Coins + Settings */}
              <div className="flex items-start justify-between gap-2 w-full">
                {/* Top-Left Profile Card */}
                <div className="pointer-events-auto bg-slate-950/85 backdrop-blur-md border border-slate-700/90 rounded-xl p-2.5 sm:p-3 max-w-[235px] sm:max-w-[275px] shadow-xl flex flex-col gap-2">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        gameAudio.playCrispClick();
                        setActiveLobbyPage('PROFILE');
                      }}
                      title="Open Profile"
                      className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-700 border-2 border-cyan-300 flex items-center justify-center font-black text-sm sm:text-base text-white shrink-0 hover:scale-105 transition-transform">
                      {profile.playerName.slice(0, 2).toUpperCase()}
                    </button>

                    <div className="flex-1 min-w-0">
                      {editingLobbyName ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={lobbyNameDraft}
                            maxLength={18}
                            onChange={(e) => setLobbyNameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                handleUpdateName(lobbyNameDraft);
                                setEditingLobbyName(false);
                              }
                            }}
                            className="w-full min-w-0 bg-slate-900 border border-cyan-400 rounded px-1.5 py-0.5 text-xs font-bold text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateName(lobbyNameDraft);
                              setEditingLobbyName(false);
                            }}
                            className="px-1.5 py-0.5 rounded bg-cyan-400 text-slate-950 font-black text-[10px] shrink-0">
                            SAVE
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              gameAudio.playCrispClick();
                              setActiveLobbyPage('PROFILE');
                            }}
                            className="font-black text-xs sm:text-sm text-white hover:text-cyan-300 truncate text-left">
                            {profile.playerName}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setLobbyNameDraft(profile.playerName);
                              setEditingLobbyName(true);
                            }}
                            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[9px] font-bold text-slate-300 shrink-0">
                            EDIT
                          </button>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          gameAudio.playCrispClick();
                          setActiveLobbyPage('PROFILE');
                        }}
                        className="w-full text-left mt-1">
                        <div className="flex justify-between text-[10px] font-bold">
                          <span className="text-amber-400">
                            LVL {lvlInfo.level}
                          </span>
                          <span className="text-slate-400 font-mono">
                            {lvlInfo.currentLevelXp}/{lvlInfo.nextLevelXp} XP
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mt-0.5">
                          <div
                            className="h-full bg-gradient-to-r from-cyan-400 to-amber-400"
                            style={{
                              width: `${Math.round(lvlInfo.progress * 100)}%`,
                            }}
                          />
                        </div>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Center-Top Title Banner */}
                <div className="hidden md:flex flex-col items-center text-center pointer-events-none">
                  <h1
                    className="text-2xl font-black tracking-widest text-amber-400 drop-shadow"
                    style={{fontFamily: "'Orbitron', sans-serif"}}>
                    VANGUARD ARENA
                  </h1>
                  <span className="text-[11px] uppercase tracking-widest text-cyan-300/90 font-bold">
                    4v4 Tactical TDM · Drag to Rotate 360°
                  </span>
                </div>

                {/* Top-Right: Coins Balance + Settings Button */}
                <div className="pointer-events-auto flex items-center gap-2 shrink-0">
                  <div className="px-3 py-1.5 rounded-xl bg-slate-950/85 border border-amber-400/50 text-amber-300 font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-lg">
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400" />
                    <span>{profile.coins.toLocaleString()}</span>
                  </div>
                  <button
                    type="button"
                    aria-label="Settings"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setActiveLobbyPage('SETTINGS');
                    }}
                    className="min-w-[42px] min-h-[42px] rounded-xl bg-slate-950/85 hover:bg-slate-800 border border-slate-700 flex items-center justify-center text-slate-200 hover:text-cyan-300 shadow-lg">
                    <Settings size={18} />
                  </button>
                </div>
              </div>

              {/* Right-Center Vertical Navigation Buttons: Store, Events, Inventory */}
              <div className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 pointer-events-auto flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setActiveLobbyPage('STORE');
                  }}
                  className="min-w-[104px] sm:min-w-[126px] min-h-[46px] px-3.5 py-2 rounded-xl bg-slate-950/85 hover:bg-amber-400 hover:text-slate-950 border border-amber-400/50 text-amber-300 font-black text-xs sm:text-sm tracking-wider uppercase shadow-lg transition-colors flex items-center justify-between gap-2">
                  <span>Store</span>
                  <span className="text-[10px] opacity-80">&gt;</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setActiveLobbyPage('EVENTS');
                  }}
                  className="relative min-w-[104px] sm:min-w-[126px] min-h-[46px] px-3.5 py-2 rounded-xl bg-slate-950/85 hover:bg-emerald-400 hover:text-slate-950 border border-emerald-400/50 text-emerald-300 font-black text-xs sm:text-sm tracking-wider uppercase shadow-lg transition-colors flex items-center justify-between gap-2">
                  <span>Events</span>
                  {unclaimedEventsCount > 0 ? (
                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black">
                      {unclaimedEventsCount}
                    </span>
                  ) : (
                    <span className="text-[10px] opacity-80">&gt;</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    gameAudio.playCrispClick();
                    setActiveLobbyPage('INVENTORY');
                  }}
                  className="min-w-[104px] sm:min-w-[126px] min-h-[46px] px-3.5 py-2 rounded-xl bg-slate-950/85 hover:bg-cyan-400 hover:text-slate-950 border border-cyan-400/50 text-cyan-300 font-black text-xs sm:text-sm tracking-wider uppercase shadow-lg transition-colors flex items-center justify-between gap-2">
                  <span>Inventory</span>
                  <span className="text-[10px] opacity-80">&gt;</span>
                </button>
              </div>

              {/* Bottom Row: Bottom-Left Map Selector + Prominent PLAY Button */}
              <div className="flex items-end justify-between gap-3 w-full">
                <div className="pointer-events-auto flex flex-col gap-1.5 max-w-[280px]">
                  {/* 2 Selectable 3D TDM Maps */}
                  <div className="flex gap-1.5">
                    {MAPS.map((mp) => (
                      <button
                        key={mp.id}
                        type="button"
                        onClick={() => handleSelectMap(mp.id)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-black uppercase border transition-colors ${
                          profile.selectedMap === mp.id
                            ? 'bg-cyan-400 text-slate-950 border-cyan-200 shadow'
                            : 'bg-slate-950/80 text-slate-300 border-slate-700 hover:border-slate-500'
                        }`}>
                        {mp.id === 'warehouse' ? 'Warehouse' : 'Neon Yard'}
                      </button>
                    ))}
                  </div>

                  <div className="px-2.5 py-1 rounded-lg bg-slate-950/85 border border-slate-700/80 text-[10px] sm:text-[11px] font-bold flex flex-wrap items-center gap-1.5 w-fit">
                    <span className="text-cyan-300 uppercase">
                      {selectedMapDef.name}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span
                      className="font-black uppercase"
                      style={{color: aiTier.tierColor}}>
                      {aiTier.tierName} (LVL {lvlInfo.level})
                    </span>
                  </div>

                  <button
                    ref={playBtnRef}
                    type="button"
                    autoFocus
                    data-testid="start-button"
                    onClick={() => {
                      gameAudio.playConfirmSelect();
                      initGame();
                    }}
                    className="min-w-[180px] sm:min-w-[230px] min-h-[54px] px-6 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-lg sm:text-xl tracking-wider uppercase shadow-2xl border-2 border-amber-200 flex items-center justify-center gap-2.5 transition-transform active:scale-95">
                    <Play size={22} fill="currentColor" />
                    <span>PLAY 4v4</span>
                  </button>
                </div>

                {/* Bottom-Right Equipped Summary */}
                <div className="hidden sm:flex flex-col items-end gap-1 bg-slate-950/75 border border-slate-700/75 rounded-xl px-3 py-2 text-right">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Equipped Loadout
                  </div>
                  <div className="text-xs font-black text-white">
                    {BUNDLE_MAP[profile.equippedBundle].name}
                  </div>
                  <div className="text-[11px] font-bold text-cyan-300">
                    {WEAPON_MAP[profile.equippedWeapon].name} ·{' '}
                    {SKIN_MAP[profile.equippedSkins[profile.equippedWeapon]].name}
                  </div>
                </div>
              </div>
            </div>
          )}

        {/* ===================== IN-MATCH COMBAT OVERLAYS (PLAYING) ===================== */}
        {gameState.status === 'PLAYING' &&
          !isGameMenuOpen &&
          !isHowToPlayOpen && (
            <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden">
              {/* Damage Flash Vignette + Directional Indicator */}
              {matchHud.damageFlash > 0.05 && (
                <div
                  className="absolute inset-0 transition-opacity"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(0,0,0,0) 48%, rgba(225,29,72,0.55) 100%)',
                    opacity: Math.min(1, matchHud.damageFlash),
                  }}>
                  <div
                    className="absolute left-1/2 top-1/2 w-28 h-28 -ml-14 -mt-14"
                    style={{
                      transform: `rotate(${matchHud.damageDirRad}rad)`,
                    }}>
                    <div className="w-12 h-2 mx-auto bg-rose-500 rounded-full shadow-[0_0_14px_#f43f5e]" />
                  </div>
                </div>
              )}

              {/* 3-Kill Streak Radar Pulse Bearing Strip (Top-Center slim bar) */}
              {matchHud.radarActive && (
                <div className="absolute top-2 left-1/2 -translate-x-1/2 w-48 sm:w-64 h-6 rounded-full bg-slate-950/80 border border-rose-500/70 flex items-center justify-center overflow-hidden">
                  <span className="text-[9px] font-black tracking-widest text-rose-300/80">
                    RADAR PULSE ACTIVE
                  </span>
                  {matchHud.radarEnemyBearings.map((rad, i) => {
                    const pct = Math.max(
                      6,
                      Math.min(94, 50 + (-rad / Math.PI) * 50),
                    );
                    return (
                      <div
                        key={i}
                        className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]"
                        style={{left: `${pct}%`}}
                      />
                    );
                  })}
                </div>
              )}

              {/* Active Killstreak Banner */}
              {matchHud.streakBanner && (
                <div className="absolute top-10 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-lg bg-amber-400/95 text-slate-950 font-black text-xs sm:text-sm tracking-wider uppercase shadow-2xl border border-amber-200 whitespace-nowrap">
                  {matchHud.streakBanner}
                </div>
              )}

              {/* 6x AWM Ballistic Scope with Live Rangefinder Reticle */}
              {matchHud.scoped && matchHud.weaponId === 'awm_apex' && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle at center, transparent 27%, rgba(2,6,23,0.96) 36%)',
                    }}
                  />
                  <div className="relative w-64 h-64 sm:w-80 sm:h-80 rounded-full border-2 border-cyan-300/75 flex items-center justify-center">
                    <div className="absolute inset-x-0 h-[1px] bg-cyan-300/65" />
                    <div className="absolute inset-y-0 w-[1px] bg-cyan-300/65" />
                    {/* Mil-dot range ticks */}
                    {[-44, -22, 22, 44].map((off) => (
                      <React.Fragment key={off}>
                        <div
                          className="absolute w-2 h-[1px] bg-cyan-300/80"
                          style={{transform: `translateY(${off}px)`}}
                        />
                        <div
                          className="absolute h-2 w-[1px] bg-cyan-300/80"
                          style={{transform: `translateX(${off}px)`}}
                        />
                      </React.Fragment>
                    ))}
                    <div className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_8px_#f59e0b]" />
                    <span className="absolute top-4 text-[10px] font-mono font-bold text-amber-300 tracking-widest">
                      RNG {matchHud.scopeDistanceM ?? '--'}M
                    </span>
                    <span className="absolute bottom-4 text-[10px] font-mono text-cyan-300 tracking-widest">
                      6.0X RANGEFINDER
                    </span>
                  </div>
                </div>
              )}

              {/* Dynamic Center Crosshair */}
              {(!matchHud.scoped || matchHud.weaponId !== 'awm_apex') &&
                !matchHud.respawning && (
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                    <div
                      className={`w-1.5 h-1.5 rounded-full ${
                        matchHud.scoped ? 'bg-amber-400' : 'bg-cyan-300'
                      }`}
                    />
                    <div
                      className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2.5 bg-white/90"
                      style={{bottom: `${matchHud.spreadPx}px`}}
                    />
                    <div
                      className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2.5 bg-white/90"
                      style={{top: `${matchHud.spreadPx}px`}}
                    />
                    <div
                      className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2.5 bg-white/90"
                      style={{right: `${matchHud.spreadPx}px`}}
                    />
                    <div
                      className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2.5 bg-white/90"
                      style={{left: `${matchHud.spreadPx}px`}}
                    />
                  </div>
                )}

              {/* White Body / Gold Headshot Hit-Marker */}
              {matchHud.hitMarker !== 'none' && (
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center">
                  <div
                    className={`w-6 h-6 rotate-45 border-2 ${
                      matchHud.hitMarker === 'head'
                        ? 'border-amber-400 scale-125 shadow-[0_0_12px_#f59e0b]'
                        : 'border-white'
                    }`}
                  />
                  {matchHud.hitMarker === 'head' && (
                    <span className="mt-4 text-[10px] font-black tracking-widest text-amber-300 drop-shadow">
                      HEADSHOT
                    </span>
                  )}
                </div>
              )}

              {/* Spawn Shield / Speed Surge Badges */}
              {!matchHud.radarActive &&
                (matchHud.spawnProtected || matchHud.speedSurgeActive) &&
                !matchHud.respawning && (
                  <div className="absolute top-2 left-1/2 -translate-x-1/2 flex gap-2">
                    {matchHud.spawnProtected && (
                      <div className="px-2.5 py-0.5 rounded-full bg-sky-500/25 border border-sky-400/60 text-sky-200 text-[10px] font-black tracking-wider uppercase">
                        Spawn Shield
                      </div>
                    )}
                    {matchHud.speedSurgeActive && (
                      <div className="px-2.5 py-0.5 rounded-full bg-amber-500/30 border border-amber-400 text-amber-200 text-[10px] font-black tracking-wider uppercase">
                        Speed &amp; Reload Surge
                      </div>
                    )}
                  </div>
                )}

              {/* Compact Kill Feed */}
              {matchHud.killFeed.length > 0 && (
                <div className="absolute top-2 left-2 flex flex-col gap-1 max-w-[205px] sm:max-w-[260px]">
                  {matchHud.killFeed.slice(0, 3).map((k) => (
                    <div
                      key={k.id}
                      className="px-2 py-0.5 rounded bg-slate-950/70 border border-slate-800/80 text-[10px] font-bold flex items-center gap-1 truncate">
                      <span
                        className={
                          k.killerTeam === 'blue'
                            ? 'text-sky-400'
                            : 'text-rose-400'
                        }>
                        {k.killer}
                      </span>
                      <span className="text-slate-400">
                        [{k.headshot ? 'HS' : k.weaponName.split('-')[0]}]
                      </span>
                      <span
                        className={
                          k.victimTeam === 'blue'
                            ? 'text-sky-300'
                            : 'text-rose-300'
                        }>
                        {k.victim}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Launch Countdown Badge */}
              {matchHud.countdownLabel && (
                <div className="absolute inset-0 flex items-center justify-center z-[25]">
                  <div className="px-6 py-3 rounded-2xl bg-slate-950/85 border-2 border-amber-400 text-center shadow-2xl">
                    <div className="text-[11px] font-bold uppercase tracking-widest text-cyan-300">
                      {selectedMapDef.name} · {aiTier.tierName}
                    </div>
                    <div className="text-3xl sm:text-4xl font-black text-amber-400">
                      READY {matchHud.countdownLabel}
                    </div>
                  </div>
                </div>
              )}

              {/* Respawn Notice */}
              {matchHud.respawning && (
                <div className="absolute inset-0 bg-rose-950/35 flex items-center justify-center">
                  <div className="px-5 py-3 rounded-xl bg-slate-950/90 border border-rose-500/60 text-center">
                    <div className="text-xs font-black uppercase tracking-widest text-rose-400">
                      ELIMINATED
                    </div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      Redeploying in {matchHud.respawnTimer.toFixed(1)}s...
                    </div>
                  </div>
                </div>
              )}

              {/* Desktop-only telemetry pill (hidden on mobile touch so 0px overlap) */}
              {!showTouchControls && (
                <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-slate-950/70 border border-slate-800 text-[11px] text-slate-300 font-semibold whitespace-nowrap">
                  {activeWeaponDef.name} ({activeWeaponDef.scopeLabel}) ·{' '}
                  {matchHud.pointerLocked
                    ? 'WASD Move · LMB Fire · RMB Scope · G Frag · Q Smoke · C Crouch · R Reload'
                    : 'Click Arena to Lock Mouse · WASD Move · RMB Scope · G Frag · Q Smoke'}
                </div>
              )}
            </div>
          )}

        {/* ===================== TWO-THUMB MOBILE TOUCH CONTROLS ===================== */}
        {showTouchControls &&
          gameState.status === 'PLAYING' &&
          !isGameMenuOpen &&
          !isHowToPlayOpen && (
            <ShooterTouchControls
              touch={touchRef}
              ammoLabel={
                matchHud.reloading
                  ? 'RLD'
                  : `${matchHud.ammo}/${matchHud.maxAmmo}`
              }
              scoped={matchHud.scoped}
              holdToScope={profile.settings.holdToScope}
              stickRadius={getConfig('stickRadiusPx')}
              buttonScale={profile.settings.mobileButtonScale}
              layoutPreset={profile.settings.mobileLayoutPreset}
            />
          )}
      </div>

      {/* ===================== DEDICATED LOBBY PAGES ===================== */}
      {gameState.status === 'START' && activeLobbyPage !== 'LOBBY' && (
        <LobbyPages
          activePage={activeLobbyPage}
          profile={profile}
          onBackToLobby={() => setActiveLobbyPage('LOBBY')}
          onUpdateName={handleUpdateName}
          onBuyBundle={handleBuyBundle}
          onEquipBundle={handleEquipBundle}
          onBuySkin={handleBuySkin}
          onEquipSkin={handleEquipSkin}
          onEquipWeapon={handleEquipWeapon}
          onOpenSupplyCrate={handleOpenSupplyCrate}
          onPreviewItem={(preview) => {
            setLobbyPreview(preview);
            setActiveLobbyPage('LOBBY');
          }}
          onClaimMission={handleClaimMission}
          onUpdateSettings={handleUpdateSettings}
          onResetSettings={handleResetSettings}
        />
      )}

      {/* ===================== PAUSE / GAME MENU OVERLAY ===================== */}
      {gameState.status === 'PLAYING' && isGameMenuOpen && !isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={40}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-900 border-2 border-slate-700 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2 className="text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black text-amber-400 tracking-wider">
              GAME MENU
            </h2>
            <p className="text-xs text-slate-300 [@media(max-height:450px)]:hidden">
              {selectedMapDef.name} · Blue {matchHud.blueScore} - Red{' '}
              {matchHud.redScore}
            </p>

            {/* ONLY Resume is full-width */}
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsGameMenuOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2.5 [@media(max-height:450px)]:py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base sm:text-lg [@media(max-height:450px)]:text-sm flex items-center justify-center gap-2">
              <Play size={18} fill="currentColor" />
              Resume
            </button>

            <div className="w-full grid grid-cols-2 gap-2 [@media(max-height:450px)]:gap-1.5">
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsGameMenuOpen(false);
                  startRun(
                    gameStateRef.current.level,
                    levelStartScoreRef.current,
                  );
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                <RotateCw size={15} />
                Try Level Again
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsGameMenuOpen(false);
                  setIsHowToPlayOpen(false);
                  setActiveLobbyPage('LOBBY');
                  setGameState((prev) => ({...prev, status: 'START'}));
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-rose-900/70 hover:bg-rose-800 border border-rose-600/60 text-rose-100 font-bold text-xs sm:text-sm flex items-center justify-center">
                Quit to Menu
              </button>

              <button
                type="button"
                onClick={() =>
                  handleUpdateSettings({sfxMuted: !profile.settings.sfxMuted})
                }
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                {profile.settings.sfxMuted ? (
                  <VolumeX size={15} />
                ) : (
                  <Volume2 size={15} />
                )}
                SFX: {profile.settings.sfxMuted ? 'Off' : 'On'}
              </button>

              <button
                type="button"
                onClick={() => setMusicMuted((m) => !m)}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5">
                {musicMuted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                Music: {musicMuted ? 'Off' : 'On'}
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setAssistOn((a) => !a);
                }}
                className={`min-h-[48px] px-3 py-2 rounded-lg border font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 ${
                  assistOn
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-200'
                }`}>
                <Zap size={15} />
                Assist: {assistOn ? 'On' : 'Off'}
              </button>

              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setIsHowToPlayOpen(true);
                }}
                className="min-h-[48px] px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-300 font-bold text-xs sm:text-sm flex items-center justify-center">
                How to Play
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* ===================== HOW TO PLAY MODAL ===================== */}
      {isHowToPlayOpen && (
        <MenuOverlay tone="neutral" zIndex={50}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-950 border-2 border-cyan-500/60 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2 className="text-2xl sm:text-3xl [@media(max-height:450px)]:text-xl font-black text-cyan-300">
              HOW TO PLAY
            </h2>
            <div className="w-full text-xs sm:text-sm text-slate-200 flex flex-col gap-1.5 bg-slate-900 rounded-lg p-3 border border-slate-800">
              <div>
                <strong className="text-amber-300">Objective:</strong> First
                squad (4v4 Blue vs Red) to 40 eliminations wins.
              </div>
              <div>
                <strong className="text-cyan-300">Move:</strong> WASD / Arrows
                or Left Stick (stays 100% active while scoped).
              </div>
              <div>
                <strong className="text-cyan-300">Aim &amp; Fire:</strong> Mouse
                + Left Click, or Right-Half Drag + FIRE Hold.
              </div>
              <div>
                <strong className="text-cyan-300">Scope &amp; Gear:</strong>{' '}
                Right Click / SCOPE (Hold or Toggle), G Frag, Q Smoke/Flash, C
                Crouch, R Reload, 1-3 Weapons.
              </div>
              <div>
                <strong className="text-emerald-300">Killstreaks:</strong> 3
                Kills: Radar Outline Pulse · 5 Kills: +50 Armor Boost · 7 Kills:
                Speed &amp; Reload Surge!
              </div>
            </div>
            <button
              type="button"
              autoFocus
              onClick={() => {
                gameAudio.playCrispClick();
                setIsHowToPlayOpen(false);
              }}
              className="w-full min-h-[48px] px-4 py-2 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-sm sm:text-base">
              Close
            </button>
          </div>
        </MenuOverlay>
      )}

      {/* ===================== POST-MATCH MVP SUMMARY SCREEN ===================== */}
      {(gameState.status === 'VICTORY' || gameState.status === 'GAME_OVER') && (
        <MenuOverlay
          tone={gameState.status === 'VICTORY' ? 'victory' : 'danger'}
          zIndex={45}>
          <div className="w-full max-w-md max-h-[calc(100dvh-16px)] overflow-y-auto flex flex-col items-center bg-slate-900 border-2 border-slate-700 rounded-xl p-5 [@media(max-height:450px)]:p-3 gap-3 [@media(max-height:450px)]:gap-1.5 shadow-2xl">
            <h2
              className={`text-3xl sm:text-4xl [@media(max-height:450px)]:text-2xl leading-tight font-black tracking-wider ${
                gameState.status === 'VICTORY'
                  ? 'text-emerald-400'
                  : 'text-rose-400'
              }`}>
              {gameState.status === 'VICTORY' ? 'VICTORY' : 'DEFEAT'}
            </h2>

            {matchSummary && (
              <>
                <div className="text-sm font-black text-white text-center">
                  BLUE {matchSummary.blueScore} - {matchSummary.redScore} RED ·{' '}
                  <span className="text-cyan-300">{matchSummary.mapName}</span>
                </div>

                {/* Match MVP Highlight Banner */}
                <div className="w-full px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-400/50 flex items-center justify-between text-xs [@media(max-height:450px)]:hidden">
                  <span className="font-black text-amber-300 flex items-center gap-1.5">
                    <Trophy size={14} /> MATCH MVP
                  </span>
                  <span
                    className={`font-black ${
                      matchSummary.mvpTeam === 'blue'
                        ? 'text-sky-300'
                        : 'text-rose-300'
                    }`}>
                    {matchSummary.mvpName} ({matchSummary.mvpKills} Kills)
                  </span>
                </div>

                {/* Player Stats Breakdown */}
                <div className="w-full grid grid-cols-4 gap-2 text-center bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 [@media(max-height:450px)]:hidden">
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase">
                      K / D
                    </div>
                    <div className="text-sm font-black text-white">
                      {matchSummary.kills}/{matchSummary.deaths}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase">
                      Headshots
                    </div>
                    <div className="text-sm font-black text-amber-300">
                      {matchSummary.headshots}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase">
                      Accuracy
                    </div>
                    <div className="text-sm font-black text-emerald-300">
                      {matchSummary.accuracy}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 uppercase">
                      Earned
                    </div>
                    <div className="text-[11px] font-black text-cyan-300 leading-tight">
                      +{matchSummary.xpEarned} XP
                      <br />+{matchSummary.coinsEarned} C
                    </div>
                  </div>
                </div>

                {matchSummary.newLevel > matchSummary.previousLevel && (
                  <div className="px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400 text-amber-300 text-xs font-black flex items-center gap-1.5">
                    <Trophy size={14} /> LEVEL UP! LVL {matchSummary.newLevel}
                  </div>
                )}
              </>
            )}

            <div className="w-full grid grid-cols-1 [@media(max-height:450px)]:grid-cols-2 gap-2">
              <button
                type="button"
                autoFocus
                data-testid="start-button"
                onClick={() => {
                  gameAudio.playConfirmSelect();
                  if (gameState.status === 'VICTORY') resetGame();
                  else initGame();
                }}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm sm:text-base flex items-center justify-center gap-2">
                <RotateCw size={18} />
                {gameState.status === 'VICTORY' ? 'PLAY AGAIN' : 'TRY AGAIN'}
              </button>
              <button
                type="button"
                onClick={() => {
                  gameAudio.playCrispClick();
                  setActiveLobbyPage('LOBBY');
                  setGameState((prev) => ({...prev, status: 'START'}));
                }}
                className="w-full min-h-[48px] px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-200 font-black text-sm sm:text-base flex items-center justify-center">
                BACK TO LOBBY
              </button>
            </div>
          </div>
        </MenuOverlay>
      )}

      {/* Transient Toast Feedback */}
      {toastMsg && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-slate-950/95 border border-cyan-400/70 text-cyan-200 font-bold text-xs shadow-2xl pointer-events-none">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
