import React, { useState } from 'react';
import {
  Anchor,
  ArrowRight,
  Building2,
  Clock,
  Compass,
  FastForward,
  Flame,
  Lock,
  Shield,
  Swords,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILDINGS,
  applyAttackChargeRegen,
  ATTACK_CHARGE_MAX,
  computeClickDamage,
  getBuildingLevel,
  getBuildingUpgradeCost,
  readAttackCharges,
} from '../data/gameConfig';
import { t } from '../data/i18n';
import {
  getAttackEligibility,
  isCoastalTerritory,
  isTerritoryUnlocked,
  TERRITORY_META_MAP,
} from '../data/territories';
import type {
  BuildingKey,
  Lang,
  PlayerProfile,
  TerritoryMeta,
  TerritoryState,
} from '../types/game';

interface TerritoryInspectorProps {
  lang: Lang;
  meta: TerritoryMeta | null;
  state: TerritoryState | null;
  territories: Record<string, TerritoryState>;
  player: PlayerProfile;
  foundryAttackBonus: number;
  nowMs: number;
  reinforceReadyAt: number;
  onCloseMobile?: () => void;
  onSelectTerritory: (territoryId: string) => void;
  onAttack: (territoryId: string) => void;
  onReinforce: (territoryId: string) => void;
  onLaunchCampaign: (territoryId: string) => void;
  onUpgradeBuilding: (territoryId: string, key: BuildingKey) => void;
  onSpeedUpBuilding: (territoryId: string, method: 'card' | 'gems') => void;
  onDeployGarrison: (territoryId: string, amount: number) => void;
  onRecallGarrison: (territoryId: string) => void;
  garrisonMoveFromId: string | null;
  garrisonMoveAmount: number;
  onStartGarrisonMove: (territoryId: string, amount: number) => void;
  onCancelGarrisonMove: () => void;
  onMoveGarrison: (territoryId: string) => void;
  onRecruitTroops: (kind: 'infantry' | 'armored') => void;
}

export const TerritoryInspector: React.FC<TerritoryInspectorProps> = ({
  lang,
  meta,
  state,
  territories,
  player,
  foundryAttackBonus,
  nowMs,
  reinforceReadyAt,
  onCloseMobile,
  onSelectTerritory,
  onAttack,
  onReinforce,
  onLaunchCampaign,
  onUpgradeBuilding,
  onSpeedUpBuilding,
  onDeployGarrison,
  onRecallGarrison,
  garrisonMoveFromId,
  garrisonMoveAmount,
  onStartGarrisonMove,
  onCancelGarrisonMove,
  onMoveGarrison,
  onRecruitTroops,
}) => {
  const [subTab, setSubTab] = useState<'combat' | 'buildings' | 'garrison'>('combat');

  if (!meta || !state) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-400">
        <Swords className="w-8 h-8 text-slate-600 mb-3" />
        <p className="text-sm leading-relaxed max-w-xs">{t(lang, 'selectRegionPrompt')}</p>
      </div>
    );
  }

  const isUnlocked = isTerritoryUnlocked(meta.id, territories);
  const isCoastal = isCoastalTerritory(meta.id);
  const eligibility = getAttackEligibility(meta.id, player.faction, territories);
  const stationed = state.garrisonPlayerCount || 0;
  const moveTargets = Object.values(territories)
    .filter(
      (item) =>
        item.id !== meta.id &&
        item.faction === player.faction &&
        item.ownerUid === player.uid
    )
    .sort((a, b) => {
      const aMeta = TERRITORY_META_MAP[a.id];
      const bMeta = TERRITORY_META_MAP[b.id];
      const aName = (lang === 'zh-TW' ? aMeta?.nameTw : aMeta?.nameCn) || a.id;
      const bName = (lang === 'zh-TW' ? bMeta?.nameTw : bMeta?.nameCn) || b.id;
      return aName.localeCompare(bName, lang === 'zh-TW' ? 'zh-Hant' : 'zh-Hans');
    });
  const isFriendly = state.faction === player.faction;
  const canManage = isFriendly && (!state.ownerUid || state.ownerUid === player.uid);
  const chargedPlayer = applyAttackChargeRegen(player, nowMs);
  const attackCharges = readAttackCharges(chargedPlayer);
  const chargeRegenMs = attackCharges < ATTACK_CHARGE_MAX
    ? Math.max(0, chargedPlayer.attackCooldownUntil - nowMs)
    : 0;
  const chargeRegenSec = Math.ceil(chargeRegenMs / 1000);
  const reinforceCdSec = Math.max(0, Math.ceil((reinforceReadyAt - nowMs) / 1000));
  const { damage, homelandBonus, supplyCost, defenseReduction } = computeClickDamage(
    player,
    state,
    foundryAttackBonus
  );
  const canClickAttack = attackCharges > 0 && player.supply >= supplyCost;

  const isBuildingNow = !!(state.buildingType && state.buildingCompletesAt > nowMs);
  const buildRemainingSec = isBuildingNow
    ? Math.max(1, Math.ceil((state.buildingCompletesAt - nowMs) / 1000))
    : 0;

  const hpPct = Math.round((state.controlHp / Math.max(1, state.maxHp)) * 100);

  const tierLabel =
    meta.tier === 'capital'
      ? t(lang, 'tierCapital')
      : meta.tier === 'hub'
        ? t(lang, 'tierHub')
        : meta.tier === 'port'
          ? t(lang, 'tierPort')
          : t(lang, 'tierDistrict');

  const regionName = lang === 'zh-TW' ? meta.nameTw : meta.nameCn;
  const townships = lang === 'zh-TW' ? meta.townshipsTw : meta.townshipsCn;

  const buildingItems: { key: BuildingKey; nameKey: 'buildingFinance' | 'buildingFoundry' | 'buildingDepot' | 'buildingFortress'; descKey: 'buildingFinanceDesc' | 'buildingFoundryDesc' | 'buildingDepotDesc' | 'buildingFortressDesc' }[] = [
    { key: 'finance', nameKey: 'buildingFinance', descKey: 'buildingFinanceDesc' },
    { key: 'foundry', nameKey: 'buildingFoundry', descKey: 'buildingFoundryDesc' },
    { key: 'depot', nameKey: 'buildingDepot', descKey: 'buildingDepotDesc' },
    { key: 'fortress', nameKey: 'buildingFortress', descKey: 'buildingFortressDesc' },
  ];

  return (
    <div className="h-full flex flex-col bg-[#111B29] text-slate-100">
      {/* Header */}
      <div className="p-4 border-b border-slate-800/90 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
              {isUnlocked ? (
                <span className={state.faction === 'TW' ? 'text-blue-400 font-semibold' : 'text-red-400 font-semibold'}>
                  {state.faction === 'TW' ? t(lang, 'factionTW') : t(lang, 'factionCN')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-slate-400 font-semibold">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  {t(lang, 'inlandLockedBadge')}
                </span>
              )}
              <span aria-hidden="true">·</span>
              <span>{tierLabel}</span>
              <span aria-hidden="true">·</span>
              <span className={isCoastal ? 'text-sky-400' : 'text-slate-400'}>
                {isCoastal ? t(lang, 'coastalTag') : t(lang, 'landlockedTag')}
              </span>
              {isUnlocked && state.allianceTag && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-400 font-medium">[{state.allianceTag}]</span>
                </>
              )}
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight mt-0.5 truncate">
              {regionName}
            </h2>
          </div>

          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close panel"
              className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Townships / Sub-districts clean inline metadata */}
        <p className="text-xs text-slate-400 leading-relaxed">
          <span className="text-slate-500">{t(lang, 'townshipsLabel')}: </span>
          {townships.join(' · ')}
        </p>

        {/* Control HP Bar (Active Theater Only) */}
        {isUnlocked && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">
                {t(lang, 'controlHp')} ·{' '}
                <span className="text-slate-200">
                  {state.ownerName || t(lang, 'unclaimedNpc')}
                </span>
              </span>
              <span className="font-mono-num font-semibold text-slate-100">
                {state.controlHp} / {state.maxHp} ({hpPct}%)
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  state.faction === 'TW' ? 'bg-blue-500' : 'bg-red-500'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {!isUnlocked ? (
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Inland Frontline Locked Briefing */}
          <div className="p-4 rounded-xl bg-[#0D1624] border border-slate-800/90 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Lock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{t(lang, 'inlandLockedTitle')}</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              {t(lang, 'inlandLockedDesc')}
            </p>
          </div>

          {/* Prerequisite Adjacent Frontline Provinces */}
          {meta.neighbors && meta.neighbors.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-300">
                {t(lang, 'inlandUnlockPath')}
              </div>
              <div className="divide-y divide-slate-800/80 border border-slate-800/80 rounded-lg bg-[#0D1624] overflow-hidden">
                {meta.neighbors.map((nbId) => {
                  const nbMeta = TERRITORY_META_MAP[nbId];
                  const nbState = territories[nbId];
                  if (!nbMeta || !nbState) return null;
                  const nbUnlocked = isTerritoryUnlocked(nbId, territories);
                  return (
                    <button
                      key={nbId}
                      type="button"
                      onClick={() => onSelectTerritory(nbId)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-100 truncate">
                          {lang === 'zh-TW' ? nbMeta.nameTw : nbMeta.nameCn}
                        </div>
                        <div className="text-[11px] mt-0.5">
                          {!nbUnlocked ? (
                            <span className="text-slate-500">{t(lang, 'inlandLockedBadge')}</span>
                          ) : nbState.faction === 'TW' ? (
                            <span className="text-blue-400">{t(lang, 'factionTW')}</span>
                          ) : (
                            <span className="text-red-400">
                              {t(lang, 'factionCN')} · HP {nbState.controlHp}/{nbState.maxHp}
                            </span>
                          )}
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Strategic Potential Yields Once Unlocked */}
          <div className="pt-2 border-t border-slate-800/80 space-y-2">
            <div className="text-xs font-medium text-slate-400">
              {lang === 'zh-TW' ? '解鎖佔領後基礎產出' : '解锁占领后基础产出'}
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs font-mono-num">
              <div className="p-2 rounded bg-[#0D1624] text-amber-300">
                {t(lang, 'gold')} +{meta.baseGoldPerMin}
                {t(lang, 'perMin')}
              </div>
              <div className="p-2 rounded bg-[#0D1624] text-slate-200">
                {t(lang, 'steel')} +{meta.baseSteelPerMin}
                {t(lang, 'perMin')}
              </div>
              <div className="p-2 rounded bg-[#0D1624] text-emerald-300">
                {t(lang, 'supply')} +{meta.baseSupplyPerMin}
                {t(lang, 'perMin')}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Sub-navigation Segmented Tabs */}
          <div className="px-4 pt-3">
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B1420] rounded-lg border border-slate-800/80">
              {(
                [
                  { id: 'combat', label: t(lang, 'tabCombat'), icon: Swords },
                  { id: 'buildings', label: t(lang, 'tabBuildings'), icon: Building2 },
                  { id: 'garrison', label: t(lang, 'tabGarrison'), icon: Shield },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = subTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSubTab(tab.id)}
                    className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-slate-800 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sub-tab Content */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {subTab === 'combat' && (
          <div className="space-y-4">
            {/* Key combat stats */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-[#0D1624] border border-slate-800/80">
                <div className="text-xs text-slate-400">{t(lang, 'currentGarrison')}</div>
                <div className="mt-1 text-lg font-bold font-mono-num text-emerald-400">
                  {state.garrisonPower}
                </div>
                <div className="text-[11px] text-slate-500 font-mono-num">
                  {state.garrisonCount} {t(lang, 'troopsUnit')}
                </div>
                <div className="text-[11px] text-emerald-300/90 font-mono-num">
                  {t(lang, 'garrisonReduction')} {defenseReduction}%
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#0D1624] border border-slate-800/80">
                {isFriendly ? (
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    {t(lang, 'attackPowerFriendly')}
                  </p>
                ) : (
                  <>
                    <div className="text-xs text-slate-400">{t(lang, 'attackPowerEst')}</div>
                    <div className="mt-1 text-lg font-bold font-mono-num text-amber-400">
                      {damage}
                      <span className="ml-1 text-xs font-normal text-slate-400">控制度</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {homelandBonus ? (
                        <span className="text-emerald-400">{t(lang, 'homelandBonus')}</span>
                      ) : (
                        <span>
                          {t(lang, 'costSupply')}: <span className="font-mono-num">{supplyCost}</span>
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Attack charge status */}
            <div className="p-3 rounded-lg bg-[#0D1624] border border-slate-800/80 space-y-1.5">
              <div className="flex items-center gap-2">
                <Clock className={`w-4 h-4 ${attackCharges > 0 ? 'text-emerald-400' : 'text-amber-400'}`} />
                <div className="text-xs flex-1">
                  <div className="text-slate-300 font-medium">{t(lang, 'attackCharges')}</div>
                  <div className={`font-mono-num font-semibold ${attackCharges > 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {attackCharges}/{ATTACK_CHARGE_MAX}
                  </div>
                </div>
                {chargeRegenSec > 0 && (
                  <div className="text-right text-xs">
                    <div className="text-slate-400">{t(lang, 'attackChargeRegen')}</div>
                    <div className="text-amber-400 font-mono-num font-semibold">{chargeRegenSec}s</div>
                  </div>
                )}
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500">{t(lang, 'attackClickHint')}</p>
            </div>

            {/* Primary Action Buttons */}
            {!isFriendly ? (
              eligibility.canAttack ? (
                <div className="space-y-2.5">
                  {/* Tactical Assault Route Readout */}
                  {eligibility.launchFromId && TERRITORY_META_MAP[eligibility.launchFromId] && (
                    <div className="px-3 py-2 rounded-lg bg-[#0D1624] border border-slate-800/80 flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          eligibility.mode === 'sea' ? 'text-sky-400' : 'text-emerald-400'
                        }`}
                      >
                        {eligibility.mode === 'sea' ? (
                          <Anchor className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Compass className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {eligibility.mode === 'sea'
                          ? t(lang, 'attackRouteSea')
                          : t(lang, 'attackRouteLand')}
                      </span>
                      <span className="text-slate-400 truncate">
                        {t(lang, 'attackLaunchFrom')}:{' '}
                        <span className="text-slate-200 font-medium">
                          {lang === 'zh-TW'
                            ? TERRITORY_META_MAP[eligibility.launchFromId].nameTw
                            : TERRITORY_META_MAP[eligibility.launchFromId].nameCn}
                        </span>
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!canClickAttack}
                    onClick={() => onAttack(meta.id)}
                    className={`w-full py-3 px-4 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      canClickAttack
                        ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Swords className="w-4 h-4" />
                    <span>
                      {attackCharges > 0
                        ? `${t(lang, 'attackRegion')} (${attackCharges})`
                        : `${t(lang, 'attackCooldown')} (${chargeRegenSec}s)`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onLaunchCampaign(meta.id)}
                    className="w-full py-2.5 px-4 rounded-lg text-xs font-semibold bg-[#18263A] hover:bg-[#20324C] text-amber-300 border border-amber-500/30 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Flame className="w-4 h-4" />
                    <span>{t(lang, 'launchCampaignHere')}</span>
                  </button>
                  {!player.allianceId && (
                    <p className="text-[11px] text-slate-500 text-center">
                      {t(lang, 'needAllianceForCampaign')}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-xl bg-[#0D1624] border border-amber-500/30 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {eligibility.reason === 'need_coastal_port'
                          ? t(lang, 'blockedNeedPortTitle')
                          : eligibility.reason === 'need_sea_range'
                            ? t(lang, 'blockedNeedSeaRangeTitle')
                            : t(lang, 'blockedNeedAdjacencyTitle')}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {eligibility.reason === 'need_coastal_port'
                        ? t(lang, 'blockedNeedPortDesc')
                        : eligibility.reason === 'need_sea_range'
                          ? t(lang, 'blockedNeedSeaRangeDesc')
                          : t(lang, 'blockedNeedAdjacencyDesc')}
                    </p>
                  </div>

                  {eligibility.requiredNeighborIds && eligibility.requiredNeighborIds.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-xs font-medium text-slate-300">
                        {t(lang, 'inlandUnlockPath')}
                      </div>
                      <div className="divide-y divide-slate-800/80 border border-slate-800/80 rounded-lg bg-[#0D1624] overflow-hidden max-h-48 overflow-y-auto">
                        {[...eligibility.requiredNeighborIds]
                          .sort((a, b) => {
                            const ea = getAttackEligibility(a, player.faction, territories).canAttack ? 0 : 1;
                            const eb = getAttackEligibility(b, player.faction, territories).canAttack ? 0 : 1;
                            return ea - eb;
                          })
                          .map((nbId) => {
                            const nbMeta = TERRITORY_META_MAP[nbId];
                            const nbState = territories[nbId];
                            if (!nbMeta || !nbState) return null;
                            const nbUnlocked = isTerritoryUnlocked(nbId, territories);
                            const nbElig = getAttackEligibility(nbId, player.faction, territories);
                            return (
                              <button
                                key={nbId}
                                type="button"
                                onClick={() => onSelectTerritory(nbId)}
                                className="w-full px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-800/60 transition-colors cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-100 truncate">
                                    {lang === 'zh-TW' ? nbMeta.nameTw : nbMeta.nameCn}
                                  </div>
                                  <div className="text-[11px] mt-0.5">
                                    {!nbUnlocked ? (
                                      <span className="text-slate-500">{t(lang, 'inlandLockedBadge')}</span>
                                    ) : nbElig.canAttack ? (
                                      <span className="text-amber-400">
                                        {nbElig.mode === 'sea'
                                          ? t(lang, 'attackRouteSea')
                                          : t(lang, 'attackRouteLand')}{' '}
                                        · HP {nbState.controlHp}/{nbState.maxHp}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400">
                                        {nbState.faction === 'TW' ? t(lang, 'factionTW') : t(lang, 'factionCN')} ·{' '}
                                        {t(lang, 'outOfRangeBadge')}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>
              )
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={reinforceCdSec > 0}
                  onClick={() => onReinforce(meta.id)}
                  className={`w-full py-3 px-4 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    reinforceCdSec > 0
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                      : 'bg-blue-600 text-white hover:bg-blue-500'
                  }`}
                >
                  <Shield className="w-4 h-4" />
                  <span>
                    {reinforceCdSec > 0
                      ? `${t(lang, 'reinforceRegion')} (${reinforceCdSec}s)`
                      : t(lang, 'reinforceRegion')}
                  </span>
                </button>
              </div>
            )}

            {/* Base Region Resource Yields */}
            <div className="pt-2 border-t border-slate-800/80 space-y-2">
              <div className="text-xs font-medium text-slate-400">
                {lang === 'zh-TW' ? '區域基礎產出速率' : '区域基础产出速率'}
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs font-mono-num">
                <div className="p-2 rounded bg-[#0D1624] text-amber-300">
                  {t(lang, 'gold')} +{meta.baseGoldPerMin + state.bFinanceLv * BUILDINGS.finance.goldPerLv}
                  {t(lang, 'perMin')}
                </div>
                <div className="p-2 rounded bg-[#0D1624] text-slate-200">
                  {t(lang, 'steel')} +{meta.baseSteelPerMin + state.bFoundryLv * BUILDINGS.foundry.steelPerLv}
                  {t(lang, 'perMin')}
                </div>
                <div className="p-2 rounded bg-[#0D1624] text-emerald-300">
                  {t(lang, 'supply')} +{meta.baseSupplyPerMin + state.bDepotLv * BUILDINGS.depot.supplyPerLv}
                  {t(lang, 'perMin')}
                </div>
              </div>
            </div>
          </div>
        )}

        {subTab === 'buildings' && (
          <div className="space-y-3">
            {!canManage && (
              <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 text-xs text-slate-400">
                {isFriendly ? t(lang, 'ownerOnlyBuild') : t(lang, 'friendlyOnlyBuild')}
              </div>
            )}

            {isBuildingNow && (
              <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/35 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-amber-300">
                    {t(lang, 'underConstruction')} ·{' '}
                    {t(
                      lang,
                      state.buildingType === 'finance'
                        ? 'buildingFinance'
                        : state.buildingType === 'foundry'
                          ? 'buildingFoundry'
                          : state.buildingType === 'depot'
                            ? 'buildingDepot'
                            : 'buildingFortress'
                    )}
                  </span>
                  <span className="font-mono-num font-bold text-amber-200">
                    {buildRemainingSec}s
                  </span>
                </div>
                {canManage && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onSpeedUpBuilding(meta.id, 'card')}
                      className="py-2 px-2.5 rounded-md text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                    >
                      <FastForward className="w-3.5 h-3.5" />
                      {t(lang, 'speedUpCard')} ({player.speedups})
                    </button>
                    <button
                      type="button"
                      onClick={() => onSpeedUpBuilding(meta.id, 'gems')}
                      className="py-2 px-2.5 rounded-md text-xs font-semibold bg-slate-800 text-amber-300 border border-amber-500/40 hover:bg-slate-700 transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      {t(lang, 'speedUpGems')} (20)
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="divide-y divide-slate-800/80 border border-slate-800/80 rounded-lg bg-[#0D1624]">
              {buildingItems.map((b) => {
                const lv = getBuildingLevel(state, b.key);
                const maxLv = BUILDINGS[b.key].maxLevel;
                const cost = getBuildingUpgradeCost(b.key, lv);
                const canAfford = player.gold >= cost.gold && player.steel >= cost.steel;
                return (
                  <div key={b.key} className="p-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-white">
                          {t(lang, b.nameKey)}{' '}
                          <span className="text-xs font-mono-num text-amber-400">
                            Lv.{lv}/{maxLv}
                          </span>
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">{t(lang, b.descKey)}</div>
                      </div>
                      {lv < maxLv ? (
                        <button
                          type="button"
                          disabled={!canManage || isBuildingNow || !canAfford}
                          onClick={() => onUpgradeBuilding(meta.id, b.key)}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                            canManage && !isBuildingNow && canAfford
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {t(lang, 'upgrade')}
                        </button>
                      ) : (
                        <span className="text-xs text-emerald-400 font-medium whitespace-nowrap">
                          {t(lang, 'maxLevel')}
                        </span>
                      )}
                    </div>
                    {lv < maxLv && (
                      <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono-num">
                        <span className={player.gold < cost.gold ? 'text-rose-400' : ''}>
                          {t(lang, 'gold')} {cost.gold}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={player.steel < cost.steel ? 'text-rose-400' : ''}>
                          {t(lang, 'steel')} {cost.steel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{cost.durationSec}s</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {subTab === 'garrison' && (
          <div className="space-y-4">
            {/* Current Garrison Status */}
            <div className="p-3.5 rounded-lg bg-[#0D1624] border border-slate-800/80 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{t(lang, 'garrisonTitle')}</span>
                <span>{state.garrisonOwnerName || t(lang, 'unclaimedNpc')}</span>
              </div>
              <div className="flex items-baseline justify-between">
                <div className="text-2xl font-bold font-mono-num text-emerald-400">
                  {state.garrisonPower}{' '}
                  <span className="text-xs font-normal text-slate-400">
                    {t(lang, 'combatPowerUnit')}
                  </span>
                </div>
                <div className="text-xs font-mono-num text-slate-300">
                  {state.garrisonCount} {t(lang, 'troopsUnit')}
                </div>
              </div>
              <div className="text-xs font-mono-num text-emerald-300/90">
                {t(lang, 'garrisonReduction')} {defenseReduction}%
              </div>
            </div>

            {/* Deploy / Recall */}
            {canManage ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onDeployGarrison(meta.id, 15)}
                    className="py-2.5 px-3 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer"
                  >
                    {t(lang, 'deployGarrison')} (+15)
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeployGarrison(meta.id, 40)}
                    className="py-2.5 px-3 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-600 text-white transition-colors cursor-pointer"
                  >
                    {t(lang, 'deployGarrison')} (+40)
                  </button>
                </div>
                {(state.garrisonPlayerCount || 0) > 0 && state.garrisonOwnerUid === player.uid && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onStartGarrisonMove(meta.id, Math.min(40, stationed))}
                        className="py-2.5 px-3 rounded-lg text-xs font-semibold bg-sky-700 hover:bg-sky-600 text-white transition-colors cursor-pointer"
                      >
                        {t(lang, 'moveGarrison')} ({Math.min(40, stationed)})
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartGarrisonMove(meta.id, stationed)}
                        className="py-2.5 px-3 rounded-lg text-xs font-semibold bg-sky-800 hover:bg-sky-700 text-white transition-colors cursor-pointer"
                      >
                        {t(lang, 'moveGarrisonAll')}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRecallGarrison(meta.id)}
                      className="w-full py-2 px-3 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
                    >
                      {t(lang, 'recallGarrison')}
                    </button>
                  </>
                )}
                {garrisonMoveFromId === meta.id && (
                  <div className="space-y-2 p-3 rounded-lg bg-sky-950/40 border border-sky-800/70">
                    <div className="text-xs text-sky-100">
                      {t(lang, 'moveGarrisonPick')} {garrisonMoveAmount}
                    </div>
                    {moveTargets.length === 0 ? (
                      <div className="text-xs text-slate-400">{t(lang, 'moveGarrisonNoTarget')}</div>
                    ) : (
                      <div className="max-h-36 overflow-y-auto space-y-1">
                        {moveTargets.map((item) => {
                          const targetMeta = TERRITORY_META_MAP[item.id];
                          const name = lang === 'zh-TW' ? targetMeta?.nameTw : targetMeta?.nameCn;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => onMoveGarrison(item.id)}
                              className="w-full text-left py-1.5 px-2 rounded-md text-xs bg-slate-800 hover:bg-slate-700 text-slate-100 cursor-pointer"
                            >
                              {name || item.id}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={onCancelGarrisonMove}
                      className="w-full py-1.5 px-2 rounded-md text-xs bg-slate-900 text-slate-300 cursor-pointer"
                    >
                      {t(lang, 'moveGarrisonCancel')}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 text-xs text-slate-400">
                {isFriendly ? t(lang, 'ownerOnlyBuild') : t(lang, 'friendlyOnlyBuild')}
              </div>
            )}

            {/* Player Reserve Forces & Recruitment */}
            <div className="pt-3 border-t border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-amber-400" />
                  {t(lang, 'troopReserve')}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded bg-[#0D1624] flex items-center justify-between">
                  <span className="text-slate-400">{t(lang, 'infantry')}</span>
                  <span className="font-mono-num font-semibold text-white">{player.infantry}</span>
                </div>
                <div className="p-2.5 rounded bg-[#0D1624] flex items-center justify-between">
                  <span className="text-slate-400">{t(lang, 'armored')}</span>
                  <span className="font-mono-num font-semibold text-white">{player.armored}</span>
                </div>
                <div className="p-2.5 rounded bg-[#0D1624] flex items-center justify-between">
                  <span className="text-blue-300">{t(lang, 'specOps')}</span>
                  <span className="font-mono-num font-semibold text-blue-300">{player.specOps}</span>
                </div>
                <div className="p-2.5 rounded bg-[#0D1624] flex items-center justify-between">
                  <span className="text-emerald-300">{t(lang, 'missiles')}</span>
                  <span className="font-mono-num font-semibold text-emerald-300">{player.missiles}</span>
                </div>
                <div className="col-span-2 p-2.5 rounded bg-[#0D1624] flex items-center justify-between">
                  <span className="text-amber-300">{t(lang, 'stealthWings')}</span>
                  <span className="font-mono-num font-semibold text-amber-300">{player.stealthWings}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onRecruitTroops('infantry')}
                  className="py-2 px-2.5 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700/70 transition-colors cursor-pointer"
                >
                  {t(lang, 'recruitInfantry')}
                  <div className="text-[10px] text-slate-400 font-mono-num">
                    {t(lang, 'gold')} 120 · {t(lang, 'supply')} 60
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onRecruitTroops('armored')}
                  className="py-2 px-2.5 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700/70 transition-colors cursor-pointer"
                >
                  {t(lang, 'recruitArmored')}
                  <div className="text-[10px] text-slate-400 font-mono-num">
                    {t(lang, 'gold')} 200 · {t(lang, 'steel')} 140
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}
          </div>
        </>
      )}
    </div>
  );
};
