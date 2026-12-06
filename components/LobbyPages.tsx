import {RotateCw, Settings, Trophy, Zap} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {
  BUNDLES,
  EVENTS_MISSIONS,
  GUN_SKINS,
  SUPPLY_CRATE_COST,
  WEAPONS,
  getAiDifficultyForLevel,
  getLevelProgress,
} from '../constants';
import {
  getBundlePreviewDataUrl,
  getSkinPreviewDataUrl,
} from '../previewGenerator';
import {computeCareerStats} from '../storage';
import type {
  BundleId,
  LobbyPage,
  MobileButtonScale,
  MobileLayoutPreset,
  PlayerProfile,
  PlayerSettings,
  SkinId,
  SupplyCrateReward,
  WeaponId,
} from '../types';
import {gameAudio} from '../utils/helper';

interface LobbyPagesProps {
  activePage: Exclude<LobbyPage, 'LOBBY'>;
  profile: PlayerProfile;
  onBackToLobby: () => void;
  onUpdateName: (name: string) => void;
  onBuyBundle: (bundleId: BundleId) => void;
  onEquipBundle: (bundleId: BundleId) => void;
  onBuySkin: (skinId: SkinId) => void;
  onEquipSkin: (weaponId: WeaponId, skinId: SkinId) => void;
  onEquipWeapon: (weaponId: WeaponId) => void;
  onOpenSupplyCrate: () => SupplyCrateReward | null;
  onPreviewItem: (preview: {
    bundleId?: BundleId;
    weaponId?: WeaponId;
    skinId?: SkinId;
    label: string;
    price: number;
    owned: boolean;
  }) => void;
  onClaimMission: (missionId: string) => void;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onResetSettings: () => void;
}

function rarityBadgeClass(rarity: string): string {
  switch (rarity) {
    case 'Legendary':
      return 'bg-amber-500/20 text-amber-300 border-amber-400/50';
    case 'Epic':
      return 'bg-purple-500/20 text-purple-300 border-purple-400/50';
    case 'Rare':
      return 'bg-sky-500/20 text-sky-300 border-sky-400/50';
    default:
      return 'bg-slate-600/30 text-slate-300 border-slate-500/40';
  }
}

export function LobbyPages({
  activePage,
  profile,
  onBackToLobby,
  onUpdateName,
  onBuyBundle,
  onEquipBundle,
  onBuySkin,
  onEquipSkin,
  onEquipWeapon,
  onOpenSupplyCrate,
  onPreviewItem,
  onClaimMission,
  onUpdateSettings,
  onResetSettings,
}: LobbyPagesProps) {
  const [storeTab, setStoreTab] = useState<'bundles' | 'skins' | 'crate'>(
    'bundles',
  );
  const [invTab, setInvTab] = useState<'bundles' | 'skins'>('bundles');
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>(
    profile.equippedWeapon,
  );
  const [nameDraft, setNameDraft] = useState(profile.playerName);
  const [nameSaved, setNameSaved] = useState(false);
  const [lastCrateReward, setLastCrateReward] =
    useState<SupplyCrateReward | null>(null);

  const lvlInfo = getLevelProgress(profile.xp);
  const aiTier = getAiDifficultyForLevel(lvlInfo.level);
  const career = useMemo(
    () => computeCareerStats(profile.matchHistory),
    [profile.matchHistory],
  );

  const pageTitle =
    activePage === 'PROFILE'
      ? 'OPERATIVE PROFILE'
      : activePage === 'STORE'
        ? 'ARMORY STORE'
        : activePage === 'EVENTS'
          ? 'TDM EVENTS & MISSIONS'
          : activePage === 'INVENTORY'
            ? 'TACTICAL INVENTORY'
            : 'COMBAT SETTINGS';

  const handleSaveName = () => {
    const trimmed = nameDraft.trim().slice(0, 18);
    if (!trimmed) return;
    onUpdateName(trimmed);
    gameAudio.playConfirmSelect();
    setNameSaved(true);
    window.setTimeout(() => setNameSaved(false), 1500);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-playground-modal="true"
      className="fixed inset-0 z-40 bg-slate-950/92 backdrop-blur-md flex flex-col overflow-hidden text-white select-none">
      {/* Top Bar with Prominent Back to Lobby & Coins */}
      <div className="w-full shrink-0 border-b border-slate-700/80 bg-slate-900/95 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              gameAudio.playCrispClick();
              onBackToLobby();
            }}
            className="min-h-[42px] px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs sm:text-sm font-black text-cyan-200 transition-colors shrink-0">
            &lt; Back to Lobby
          </button>
          <h2 className="text-sm sm:text-lg font-black tracking-wider text-amber-400 truncate">
            {pageTitle}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/50 text-amber-300 font-bold text-xs sm:text-sm flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400" />
            <span>{profile.coins.toLocaleString()} Coins</span>
          </div>
        </div>
      </div>

      {/* Scrollable Page Content */}
      <div className="flex-1 min-h-0 overflow-y-auto touch-auto p-3 sm:p-5">
        <div className="max-w-5xl mx-auto flex flex-col gap-4 pb-6">
          {/* ===================== PROFILE PAGE ===================== */}
          {activePage === 'PROFILE' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-700 border-2 border-cyan-300 flex items-center justify-center font-black text-xl text-white shrink-0">
                      {profile.playerName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-400 uppercase tracking-wider">
                          Operative Callsign
                        </span>
                        <span
                          className="px-2 py-0.5 rounded text-[10px] font-black border border-slate-700 bg-slate-950"
                          style={{color: aiTier.tierColor}}>
                          {aiTier.tierLabel}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <input
                          type="text"
                          value={nameDraft}
                          maxLength={18}
                          onChange={(e) => setNameDraft(e.target.value)}
                          className="w-full min-w-0 bg-slate-950 border border-slate-600 rounded-lg px-2.5 py-1.5 text-sm font-bold text-white focus:outline-none focus:border-cyan-400"
                        />
                        <button
                          type="button"
                          onClick={handleSaveName}
                          className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-black text-xs shrink-0">
                          {nameSaved ? 'SAVED' : 'SAVE'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-800">
                    <div className="flex justify-between items-center text-xs font-bold mb-1.5">
                      <span className="text-amber-400">
                        LEVEL {lvlInfo.level}
                      </span>
                      <span className="text-slate-300">
                        Total XP: {profile.xp} ({lvlInfo.currentLevelXp} /{' '}
                        {lvlInfo.nextLevelXp})
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 to-amber-400 transition-all"
                        style={{
                          width: `${Math.round(lvlInfo.progress * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Career Stats Computed Strictly From Match History */}
                <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    {label: 'Matches', val: career.matches, col: 'text-white'},
                    {label: 'Wins', val: career.wins, col: 'text-emerald-400'},
                    {label: 'Losses', val: career.losses, col: 'text-rose-400'},
                    {
                      label: 'Win Rate',
                      val: `${career.winRate}%`,
                      col: 'text-cyan-300',
                    },
                    {label: 'Kills', val: career.kills, col: 'text-amber-300'},
                    {label: 'Deaths', val: career.deaths, col: 'text-slate-300'},
                    {
                      label: 'K/D Ratio',
                      val: career.kdRatio.toFixed(2),
                      col: 'text-yellow-300',
                    },
                    {
                      label: 'Headshots',
                      val: career.headshots,
                      col: 'text-orange-400',
                    },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="bg-slate-950/80 border border-slate-800 rounded-lg p-2.5 flex flex-col justify-center">
                      <span className="text-[10px] uppercase tracking-wider text-slate-400">
                        {s.label}
                      </span>
                      <span className={`text-lg font-black ${s.col}`}>
                        {s.val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Scrollable Match History List */}
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4">
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-200 mb-3 flex items-center gap-2">
                  <Trophy size={16} className="text-amber-400" />
                  Match History ({profile.matchHistory.length})
                </h3>
                {profile.matchHistory.length === 0 ? (
                  <div className="text-sm text-slate-400 py-8 text-center bg-slate-950/60 rounded-lg border border-slate-800">
                    No 4v4 TDM matches completed yet. Deploy from the Lobby to
                    record career stats!
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 max-h-80 overflow-y-auto pr-1">
                    {profile.matchHistory.map((m) => (
                      <div
                        key={m.id}
                        className="bg-slate-950/80 border border-slate-800 rounded-lg px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded font-black ${
                              m.result === 'WIN'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            }`}>
                            {m.result}
                          </span>
                          <span className="font-bold text-white">
                            {m.blueScore} - {m.redScore}
                          </span>
                          <span className="text-cyan-300 font-semibold">
                            {m.mapName}
                          </span>
                          <span className="text-slate-400">
                            · {m.difficultyTier}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-slate-300 font-mono">
                          <span>
                            K/D: {m.kills}/{m.deaths}
                          </span>
                          <span className="text-amber-300">
                            HS: {m.headshots}
                          </span>
                          <span className="text-emerald-300">
                            ACC: {m.accuracy}%
                          </span>
                          <span className="text-cyan-300">+{m.xpEarned} XP</span>
                          <span className="text-yellow-300">
                            +{m.coinsEarned} C
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* ===================== STORE PAGE ===================== */}
          {activePage === 'STORE' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setStoreTab('bundles');
                    }}
                    className={`min-h-[42px] px-4 py-2 rounded-lg font-black text-xs sm:text-sm border transition-colors ${
                      storeTab === 'bundles'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-800'
                    }`}>
                    Bundles &amp; Dresses ({BUNDLES.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setStoreTab('skins');
                    }}
                    className={`min-h-[42px] px-4 py-2 rounded-lg font-black text-xs sm:text-sm border transition-colors ${
                      storeTab === 'skins'
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-800'
                    }`}>
                    Gun Skins ({GUN_SKINS.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setStoreTab('crate');
                    }}
                    className={`min-h-[42px] px-4 py-2 rounded-lg font-black text-xs sm:text-sm border transition-colors ${
                      storeTab === 'crate'
                        ? 'bg-purple-400 text-slate-950 border-purple-300'
                        : 'bg-slate-900 text-purple-200 border-purple-500/40 hover:bg-slate-800'
                    }`}>
                    Tactical Supply Crate
                  </button>
                </div>

                {storeTab === 'skins' && (
                  <div className="flex items-center gap-1.5">
                    {WEAPONS.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          gameAudio.playCrispClick();
                          setSelectedWeapon(w.id);
                        }}
                        className={`px-2.5 py-1.5 rounded-md text-xs font-bold border ${
                          selectedWeapon === w.id
                            ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                            : 'bg-slate-900 text-slate-300 border-slate-700'
                        }`}>
                        {w.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {storeTab === 'bundles' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {BUNDLES.map((bundle) => {
                    const owned = profile.ownedBundles.includes(bundle.id);
                    const equipped = profile.equippedBundle === bundle.id;
                    const canAfford = profile.coins >= bundle.price;
                    const previewUrl = getBundlePreviewDataUrl(bundle);

                    return (
                      <div
                        key={bundle.id}
                        className="bg-slate-900 border border-slate-700 rounded-xl overflow-hidden flex flex-col shadow-lg">
                        <div className="relative w-full aspect-[14/9] bg-slate-950 overflow-hidden">
                          {previewUrl && (
                            <img
                              src={previewUrl}
                              alt={bundle.name}
                              className="w-full h-full object-cover"
                            />
                          )}
                          <span
                            className={`absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-bold border ${rarityBadgeClass(
                              bundle.rarity,
                            )}`}>
                            {bundle.rarity}
                          </span>
                        </div>
                        <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                          <div>
                            <div className="font-black text-sm text-white">
                              {bundle.name}
                            </div>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {bundle.description}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                gameAudio.playCrispClick();
                                onPreviewItem({
                                  bundleId: bundle.id,
                                  label: bundle.name,
                                  price: bundle.price,
                                  owned,
                                });
                              }}
                              className="px-3 min-h-[42px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-300 font-bold text-xs shrink-0">
                              3D View
                            </button>
                            {owned ? (
                              <button
                                type="button"
                                onClick={() => onEquipBundle(bundle.id)}
                                className={`flex-1 min-h-[42px] rounded-lg font-black text-xs uppercase tracking-wider ${
                                  equipped
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                                    : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                                }`}>
                                {equipped ? 'EQUIPPED' : 'EQUIP NOW'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onBuyBundle(bundle.id)}
                                className={`flex-1 min-h-[42px] rounded-lg font-black text-xs uppercase tracking-wider ${
                                  canAfford
                                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                                }`}>
                                BUY · {bundle.price} C
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {storeTab === 'skins' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {GUN_SKINS.map((skin) => {
                    const owned = profile.ownedSkins.includes(skin.id);
                    const equipped =
                      profile.equippedSkins[selectedWeapon] === skin.id;
                    const canAfford = profile.coins >= skin.price;
                    const previewUrl = getSkinPreviewDataUrl(
                      skin,
                      selectedWeapon,
                    );

                    return (
                      <div
                        key={skin.id}
                        className="bg-slate-900 border border-slate-700 rounded-xl overflow-hidden flex flex-col shadow-lg">
                        <div className="relative w-full aspect-[16/9] bg-slate-950 overflow-hidden">
                          {previewUrl && (
                            <img
                              src={previewUrl}
                              alt={skin.name}
                              className="w-full h-full object-cover"
                            />
                          )}
                          <span
                            className={`absolute top-2 right-2 px-2 py-0.5 rounded text-[10px] font-bold border ${rarityBadgeClass(
                              skin.rarity,
                            )}`}>
                            {skin.rarity}
                          </span>
                        </div>
                        <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                          <div>
                            <div className="font-black text-sm text-white">
                              {skin.name}
                            </div>
                            <p className="text-xs text-slate-400 mt-0.5">
                              {skin.description}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                gameAudio.playCrispClick();
                                onPreviewItem({
                                  weaponId: selectedWeapon,
                                  skinId: skin.id,
                                  label: `${skin.name} (${
                                    WEAPONS.find((w) => w.id === selectedWeapon)
                                      ?.name ?? ''
                                  })`,
                                  price: skin.price,
                                  owned,
                                });
                              }}
                              className="px-3 min-h-[42px] rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-cyan-300 font-bold text-xs shrink-0">
                              3D View
                            </button>
                            {owned ? (
                              <button
                                type="button"
                                onClick={() =>
                                  onEquipSkin(selectedWeapon, skin.id)
                                }
                                className={`flex-1 min-h-[42px] rounded-lg font-black text-xs uppercase tracking-wider ${
                                  equipped
                                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                                    : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950'
                                }`}>
                                {equipped ? 'EQUIPPED' : 'EQUIP SKIN'}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onBuySkin(skin.id)}
                                className={`flex-1 min-h-[42px] rounded-lg font-black text-xs uppercase tracking-wider ${
                                  canAfford
                                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                                }`}>
                                BUY · {skin.price} C
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {storeTab === 'crate' && (
                <div className="bg-gradient-to-br from-slate-900 via-indigo-950/70 to-slate-900 border-2 border-purple-400/50 rounded-2xl p-5 flex flex-col items-center text-center gap-4 shadow-2xl">
                  <div className="px-3 py-1 rounded-full bg-purple-500/20 border border-purple-400/50 text-purple-200 text-xs font-black uppercase tracking-widest">
                    Tactical Armory Supply Drop
                  </div>
                  <h3 className="text-2xl font-black text-white">
                    TACTICAL SUPPLY CRATE
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 max-w-lg">
                    Redeem earned virtual Coins to unlock a random Armory
                    Operative Bundle or Weapon Skin directly into your
                    Inventory. Duplicate drops automatically refund bonus Coins!
                  </p>

                  {lastCrateReward && (
                    <div className="w-full max-w-md bg-slate-950/90 border-2 border-amber-400 rounded-xl p-4 flex flex-col items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black border ${rarityBadgeClass(
                          lastCrateReward.rarity,
                        )}`}>
                        {lastCrateReward.rarity.toUpperCase()} DROP
                      </span>
                      <div className="text-lg font-black text-amber-300">
                        {lastCrateReward.itemName}
                      </div>
                      <div className="text-xs text-cyan-200">
                        {lastCrateReward.kind === 'duplicate_coins'
                          ? `Already owned — refunded +${lastCrateReward.coinsBonus} Bonus Coins!`
                          : 'Unlocked and ready to equip in Inventory!'}
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      const reward = onOpenSupplyCrate();
                      if (reward) setLastCrateReward(reward);
                    }}
                    className={`min-h-[50px] px-7 py-3 rounded-xl font-black text-sm sm:text-base uppercase tracking-wider shadow-xl ${
                      profile.coins >= SUPPLY_CRATE_COST
                        ? 'bg-gradient-to-r from-purple-400 via-fuchsia-400 to-amber-400 text-slate-950 hover:brightness-110'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}>
                    OPEN SUPPLY CRATE · {SUPPLY_CRATE_COST} COINS
                  </button>
                </div>
              )}
            </>
          )}

          {/* ===================== EVENTS PAGE ===================== */}
          {activePage === 'EVENTS' && (
            <div className="flex flex-col gap-3">
              <div className="bg-gradient-to-r from-amber-500/20 via-slate-900 to-cyan-500/15 border border-amber-400/40 rounded-xl p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
                    <Zap size={14} /> Active 4v4 TDM Operations
                  </div>
                  <div className="text-sm text-slate-200 mt-0.5">
                    Complete combat objectives to claim Coins for Armory Bundles,
                    Supply Crates &amp; Weapon Skins.
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {EVENTS_MISSIONS.map((mission) => {
                  const current = profile.missionStats[mission.statKey] ?? 0;
                  const pct = Math.min(
                    100,
                    Math.round((current / mission.target) * 100),
                  );
                  const completed = current >= mission.target;
                  const claimed = profile.claimedMissions.includes(mission.id);

                  return (
                    <div
                      key={mission.id}
                      className="bg-slate-900 border border-slate-700 rounded-xl p-4 flex flex-col justify-between gap-3">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="font-black text-sm text-white">
                            {mission.title}
                          </div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            {mission.description}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/50 text-amber-300 font-black text-xs shrink-0">
                          +{mission.rewardCoins} C
                        </span>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <div className="flex justify-between text-xs font-mono text-slate-300">
                          <span>Progress</span>
                          <span>
                            {Math.min(current, mission.target)} /{' '}
                            {mission.target}
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              completed ? 'bg-emerald-400' : 'bg-cyan-400'
                            }`}
                            style={{width: `${pct}%`}}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!completed || claimed}
                        onClick={() => onClaimMission(mission.id)}
                        className={`w-full min-h-[42px] rounded-lg font-black text-xs uppercase tracking-wider transition-colors ${
                          claimed
                            ? 'bg-slate-800 text-emerald-400 border border-emerald-500/30'
                            : completed
                              ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}>
                        {claimed
                          ? 'REWARD CLAIMED'
                          : completed
                            ? `CLAIM ${mission.rewardCoins} COINS`
                            : 'IN PROGRESS'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================== INVENTORY PAGE ===================== */}
          {activePage === 'INVENTORY' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setInvTab('bundles');
                    }}
                    className={`min-h-[42px] px-4 py-2 rounded-lg font-black text-xs sm:text-sm border ${
                      invTab === 'bundles'
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                        : 'bg-slate-900 text-slate-200 border-slate-700'
                    }`}>
                    Bundles &amp; Dresses ({profile.ownedBundles.length}/
                    {BUNDLES.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      setInvTab('skins');
                    }}
                    className={`min-h-[42px] px-4 py-2 rounded-lg font-black text-xs sm:text-sm border ${
                      invTab === 'skins'
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                        : 'bg-slate-900 text-slate-200 border-slate-700'
                    }`}>
                    Gun Skins ({profile.ownedSkins.length}/{GUN_SKINS.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] uppercase tracking-wider text-slate-400 mr-1">
                    Active Weapon:
                  </span>
                  {WEAPONS.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => {
                        setSelectedWeapon(w.id);
                        onEquipWeapon(w.id);
                      }}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-bold border ${
                        profile.equippedWeapon === w.id
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-900 text-slate-300 border-slate-700'
                      }`}>
                      {w.name}
                    </button>
                  ))}
                </div>
              </div>

              {invTab === 'bundles' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {BUNDLES.filter((b) =>
                    profile.ownedBundles.includes(b.id),
                  ).map((bundle) => {
                    const equipped = profile.equippedBundle === bundle.id;
                    const previewUrl = getBundlePreviewDataUrl(bundle);
                    return (
                      <div
                        key={bundle.id}
                        className={`bg-slate-900 rounded-xl overflow-hidden flex flex-col border-2 ${
                          equipped ? 'border-cyan-400' : 'border-slate-700'
                        }`}>
                        <div className="aspect-[14/9] bg-slate-950">
                          {previewUrl && (
                            <img
                              src={previewUrl}
                              alt={bundle.name}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <div className="p-3 flex flex-col gap-2">
                          <div className="font-black text-sm">{bundle.name}</div>
                          <button
                            type="button"
                            onClick={() => onEquipBundle(bundle.id)}
                            className={`w-full min-h-[42px] rounded-lg font-black text-xs uppercase ${
                              equipped
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                                : 'bg-cyan-400 hover:bg-cyan-300 text-slate-950'
                            }`}>
                            {equipped ? 'EQUIPPED' : 'EQUIP BUNDLE'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-300">
                      Customizing skin for:{' '}
                      <strong className="text-amber-300">
                        {WEAPONS.find((w) => w.id === selectedWeapon)?.name}
                      </strong>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {WEAPONS.map((w) => (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => {
                            gameAudio.playCrispClick();
                            setSelectedWeapon(w.id);
                          }}
                          className={`px-2.5 py-1 rounded text-xs font-bold border ${
                            selectedWeapon === w.id
                              ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                              : 'bg-slate-800 text-slate-300 border-slate-600'
                          }`}>
                          {w.name} ({w.scopeLabel})
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {GUN_SKINS.filter((s) =>
                      profile.ownedSkins.includes(s.id),
                    ).map((skin) => {
                      const equipped =
                        profile.equippedSkins[selectedWeapon] === skin.id;
                      const previewUrl = getSkinPreviewDataUrl(
                        skin,
                        selectedWeapon,
                      );
                      return (
                        <div
                          key={skin.id}
                          className={`bg-slate-900 rounded-xl overflow-hidden flex flex-col border-2 ${
                            equipped ? 'border-amber-400' : 'border-slate-700'
                          }`}>
                          <div className="aspect-[16/9] bg-slate-950">
                            {previewUrl && (
                              <img
                                src={previewUrl}
                                alt={skin.name}
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <div className="p-3 flex flex-col gap-2">
                            <div className="font-black text-sm">{skin.name}</div>
                            <button
                              type="button"
                              onClick={() => onEquipSkin(selectedWeapon, skin.id)}
                              className={`w-full min-h-[42px] rounded-lg font-black text-xs uppercase ${
                                equipped
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50'
                                  : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                              }`}>
                              {equipped ? 'EQUIPPED' : 'EQUIP SKIN'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}

          {/* ===================== SETTINGS PAGE ===================== */}
          {activePage === 'SETTINGS' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Sensitivity, Audio & Scope Controls */}
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black uppercase tracking-wider text-cyan-300 flex items-center gap-2">
                    <Settings size={16} /> Sensitivity, Audio &amp; Scope
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playConfirmSelect();
                      onResetSettings();
                    }}
                    className="px-2.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[11px] font-bold text-amber-300 flex items-center gap-1">
                    <RotateCw size={12} /> Reset Defaults
                  </button>
                </div>

                {/* General Sensitivity */}
                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-slate-200">
                      General Look / Aim Sensitivity
                    </span>
                    <span className="text-amber-300 font-mono">
                      {profile.settings.generalSens.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.05}
                    value={profile.settings.generalSens}
                    onChange={(e) =>
                      onUpdateSettings({generalSens: Number(e.target.value)})
                    }
                    className="w-full accent-cyan-400"
                  />
                </label>

                {/* Scope / ADS Sensitivity */}
                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-slate-200">
                      Scope / ADS Sensitivity
                    </span>
                    <span className="text-amber-300 font-mono">
                      {profile.settings.scopeSens.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.0}
                    step={0.05}
                    value={profile.settings.scopeSens}
                    onChange={(e) =>
                      onUpdateSettings({scopeSens: Number(e.target.value)})
                    }
                    className="w-full accent-amber-400"
                  />
                </label>

                {/* Mobile Touch Sensitivity */}
                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-slate-200">
                      Mobile Touch Sensitivity
                    </span>
                    <span className="text-amber-300 font-mono">
                      {profile.settings.touchSens.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.05}
                    value={profile.settings.touchSens}
                    onChange={(e) =>
                      onUpdateSettings({touchSens: Number(e.target.value)})
                    }
                    className="w-full accent-cyan-400"
                  />
                </label>

                {/* SFX Volume & Mute */}
                <div className="pt-2 border-t border-slate-800 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-slate-200">SFX Volume</span>
                    <div className="flex items-center gap-2">
                      <span className="text-cyan-300 font-mono">
                        {Math.round(profile.settings.sfxVolume * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            sfxMuted: !profile.settings.sfxMuted,
                          })
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                          profile.settings.sfxMuted
                            ? 'bg-rose-500/20 text-rose-300 border-rose-500/50'
                            : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                        }`}>
                        {profile.settings.sfxMuted ? 'MUTED' : 'SFX ON'}
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={profile.settings.sfxVolume}
                    onChange={(e) =>
                      onUpdateSettings({sfxVolume: Number(e.target.value)})
                    }
                    className="w-full accent-emerald-400"
                  />
                </div>

                {/* Hold to Scope ON/OFF Toggle */}
                <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs sm:text-sm font-black text-white">
                      Hold to Scope
                    </div>
                    <div className="text-[11px] text-slate-400">
                      ON: Hold Right-Click / Scope button. OFF: Click/tap to
                      toggle scope on/off.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playConfirmSelect();
                      onUpdateSettings({
                        holdToScope: !profile.settings.holdToScope,
                      });
                    }}
                    className={`min-h-[42px] px-4 rounded-lg font-black text-xs shrink-0 border ${
                      profile.settings.holdToScope
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'bg-slate-800 text-slate-200 border-slate-600'
                    }`}>
                    {profile.settings.holdToScope ? 'ON (HOLD)' : 'OFF (TOGGLE)'}
                  </button>
                </div>
              </div>

              {/* Controls Reference & Mobile Layout Customizer */}
              <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-black uppercase tracking-wider text-amber-300">
                    Controls &amp; Mobile Layout
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      gameAudio.playCrispClick();
                      onUpdateSettings({
                        controlsScheme:
                          profile.settings.controlsScheme === 'Tactical'
                            ? 'Classic'
                            : 'Tactical',
                      });
                    }}
                    className="px-2.5 py-1 rounded-md bg-slate-800 border border-slate-600 text-xs font-bold text-cyan-200">
                    Scheme: {profile.settings.controlsScheme}
                  </button>
                </div>

                {/* Mobile Button Scale & Position Presets */}
                <div className="bg-slate-950/80 border border-slate-800 rounded-lg p-3 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-300">
                      Mobile Button Scale
                    </span>
                    <div className="flex gap-1">
                      {(
                        ['compact', 'standard', 'large'] as MobileButtonScale[]
                      ).map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          onClick={() => {
                            gameAudio.playCrispClick();
                            onUpdateSettings({mobileButtonScale: sc});
                          }}
                          className={`px-2 py-1 rounded text-[10px] font-black uppercase border ${
                            profile.settings.mobileButtonScale === sc
                              ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}>
                          {sc}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-300">
                      Thumb Cluster Position
                    </span>
                    <div className="flex gap-1">
                      {(
                        ['standard', 'elevated'] as MobileLayoutPreset[]
                      ).map((pr) => (
                        <button
                          key={pr}
                          type="button"
                          onClick={() => {
                            gameAudio.playCrispClick();
                            onUpdateSettings({mobileLayoutPreset: pr});
                          }}
                          className={`px-2.5 py-1 rounded text-[10px] font-black uppercase border ${
                            profile.settings.mobileLayoutPreset === pr
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-slate-900 text-slate-300 border-slate-700'
                          }`}>
                          {pr}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1.5 text-xs">
                  {[
                    ['Move (Active in ADS)', 'W A S D / Arrows · Left Stick'],
                    ['Look / Aim', 'Mouse Move · Right-Half Drag'],
                    ['Fire Weapon', 'Left Click · Right FIRE Hold'],
                    [
                      'Scope / ADS',
                      profile.settings.holdToScope
                        ? 'Hold Right Click · Hold SCOPE'
                        : 'Toggle Right Click · Tap SCOPE',
                    ],
                    ['Jump / Crouch', 'Space / C or Shift · HUD Crouch'],
                    ['Reload / Weapons', 'R · 1 (M4) · 2 (Vector) · 3 (AWM)'],
                    ['Frag / Flash-Smoke', 'G (Frag) · Q (Smoke) · HUD Taps'],
                  ].map(([action, bind]) => (
                    <div
                      key={action}
                      className="flex justify-between items-center gap-2 px-2.5 py-2 rounded-lg bg-slate-950/75 border border-slate-800">
                      <span className="text-slate-300 font-semibold">
                        {action}
                      </span>
                      <span className="font-mono text-cyan-300 text-right">
                        {bind}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
