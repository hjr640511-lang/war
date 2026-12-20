import { isTerritoryUnlocked } from './territories';
import type { BuildingKey, PlayerProfile, TerritoryMeta, TerritoryState } from '../types/game';

const assetBase = import.meta.env.BASE_URL;

export const ASSETS = {
  specOps: `${assetBase}src/assets/images/unit_amphibious_specops_1797735645472.jpg`,
  missiles: `${assetBase}src/assets/images/unit_missile_battery_1797735648145.jpg`,
  stealthWings: `${assetBase}src/assets/images/unit_stealth_wing_1797735647275.jpg`,
  emblem: `${assetBase}src/assets/images/emblem_strait_command_1797735649189.jpg`,
} as const;

export interface BuildingConfig {
  key: BuildingKey;
  maxLevel: number;
  baseGoldCost: number;
  baseSteelCost: number;
  baseDurationSec: number;
  goldPerLv: number;
  steelPerLv: number;
  supplyPerLv: number;
  maxHpPerLv: number;
}

export const BUILDINGS: Record<BuildingKey, BuildingConfig> = {
  finance: {
    key: 'finance',
    maxLevel: 5,
    baseGoldCost: 140,
    baseSteelCost: 80,
    baseDurationSec: 25,
    goldPerLv: 22,
    steelPerLv: 0,
    supplyPerLv: 0,
    maxHpPerLv: 0,
  },
  foundry: {
    key: 'foundry',
    maxLevel: 5,
    baseGoldCost: 150,
    baseSteelCost: 110,
    baseDurationSec: 30,
    goldPerLv: 0,
    steelPerLv: 20,
    supplyPerLv: 0,
    maxHpPerLv: 0,
  },
  depot: {
    key: 'depot',
    maxLevel: 5,
    baseGoldCost: 130,
    baseSteelCost: 95,
    baseDurationSec: 25,
    goldPerLv: 0,
    steelPerLv: 0,
    supplyPerLv: 24,
    maxHpPerLv: 0,
  },
  fortress: {
    key: 'fortress',
    maxLevel: 5,
    baseGoldCost: 180,
    baseSteelCost: 150,
    baseDurationSec: 40,
    goldPerLv: 0,
    steelPerLv: 0,
    supplyPerLv: 0,
    maxHpPerLv: 90,
  },
};

export function getBuildingUpgradeCost(key: BuildingKey, currentLv: number) {
  const cfg = BUILDINGS[key];
  const mult = Math.pow(1.6, currentLv);
  return {
    gold: Math.round(cfg.baseGoldCost * mult),
    steel: Math.round(cfg.baseSteelCost * mult),
    durationSec: Math.round(cfg.baseDurationSec * Math.pow(1.45, currentLv)),
  };
}

export function getBuildingLevel(t: TerritoryState, key: BuildingKey): number {
  switch (key) {
    case 'finance':
      return t.bFinanceLv;
    case 'foundry':
      return t.bFoundryLv;
    case 'depot':
      return t.bDepotLv;
    case 'fortress':
      return t.bFortressLv;
  }
}

export function computePlayerRates(
  player: PlayerProfile,
  territories: Record<string, TerritoryState>,
  metaMap: Record<string, TerritoryMeta>
) {
  let goldPerMin = 35;
  let steelPerMin = 28;
  let supplyPerMin = 32;
  let depotLevels = 0;
  let foundryLevels = 0;

  for (const id of Object.keys(territories)) {
    const st = territories[id];
    const meta = metaMap[id];
    if (!meta || st.faction !== player.faction || !isTerritoryUnlocked(id, territories)) continue;
    const isPersonal = st.ownerUid === player.uid;
    const share = isPersonal ? 0.65 : 0.14;
    goldPerMin += (meta.baseGoldPerMin + st.bFinanceLv * BUILDINGS.finance.goldPerLv) * share;
    steelPerMin += (meta.baseSteelPerMin + st.bFoundryLv * BUILDINGS.foundry.steelPerLv) * share;
    supplyPerMin += (meta.baseSupplyPerMin + st.bDepotLv * BUILDINGS.depot.supplyPerLv) * share;
    if (isPersonal) {
      depotLevels += st.bDepotLv;
      foundryLevels += st.bFoundryLv;
    }
  }

  return {
    goldPerMin: Math.round(goldPerMin),
    steelPerMin: Math.round(steelPerMin),
    supplyPerMin: Math.round(supplyPerMin),
    personalCdSec: Math.max(
      6,
      Math.round(15 - Math.min(5, depotLevels * 0.6) - (player.stealthWings > 0 ? 3 : 0))
    ),
    foundryAttackBonus: Math.min(60, foundryLevels * 4),
  };
}

export function computePlayerCombatPower(player: PlayerProfile): number {
  return Math.round(
    player.infantry * 3 +
      player.armored * 9 +
      player.specOps * 45 +
      player.missiles * 40 +
      player.stealthWings * 75 +
      player.captures * 120
  );
}

export const ATTACK_CHARGE_MAX = 8;
export const ATTACK_CHARGE_REGEN_MS = 3000;
export const ATTACK_CHARGE_STEALTH_REGEN_MS = 2000;

export function attackChargeRegenMs(player: Pick<PlayerProfile, 'stealthWings'>): number {
  return player.stealthWings > 0 ? ATTACK_CHARGE_STEALTH_REGEN_MS : ATTACK_CHARGE_REGEN_MS;
}
export const ATTACK_CLICK_SUPPLY_COST = 4;
export const ATTACK_CLICK_GOLD = 4;

export function readAttackCharges(player: PlayerProfile): number {
  const raw = player.attackCharges;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return ATTACK_CHARGE_MAX;
  return Math.max(0, Math.min(ATTACK_CHARGE_MAX, Math.floor(raw)));
}

export function applyAttackChargeRegen(player: PlayerProfile, now: number): PlayerProfile {
  let charges = readAttackCharges(player);
  let nextAt = player.attackCooldownUntil || 0;
  if (charges >= ATTACK_CHARGE_MAX) {
    if (player.attackCharges === ATTACK_CHARGE_MAX && nextAt === 0) return player;
    return { ...player, attackCharges: ATTACK_CHARGE_MAX, attackCooldownUntil: 0 };
  }
  const regenMs = attackChargeRegenMs(player);
  if (nextAt <= 0) nextAt = now + regenMs;
  while (charges < ATTACK_CHARGE_MAX && now >= nextAt) {
    charges += 1;
    nextAt += regenMs;
  }
  if (charges >= ATTACK_CHARGE_MAX) nextAt = 0;
  if (charges === player.attackCharges && nextAt === player.attackCooldownUntil) return player;
  return { ...player, attackCharges: charges, attackCooldownUntil: nextAt };
}

export function spendAttackCharge(player: PlayerProfile, now: number): PlayerProfile | null {
  const ready = applyAttackChargeRegen(player, now);
  const charges = readAttackCharges(ready);
  if (charges <= 0) return null;
  const nextAt = ready.attackCooldownUntil > now ? ready.attackCooldownUntil : now + attackChargeRegenMs(ready);
  return {
    ...ready,
    attackCharges: charges - 1,
    attackCooldownUntil: nextAt,
  };
}

export function computeAttackDamage(
  player: PlayerProfile,
  target: TerritoryState,
  foundryBonus: number
): { damage: number; homelandBonus: boolean; supplyCost: number } {
  const baseStrike =
    48 +
    Math.min(45, Math.floor(player.infantry * 0.25)) +
    Math.min(60, Math.floor(player.armored * 0.9)) +
    player.specOps * 18 +
    player.stealthWings * 28 +
    foundryBonus;

  const homelandBonus = target.originalFaction === player.faction && target.faction !== player.faction;
  const homelandMult = homelandBonus ? 1.25 : 1.0;
  const kept = garrisonDamageKept(target, player.specOps);

  const finalDamage = Math.max(12, Math.round(baseStrike * homelandMult * kept));
  return {
    damage: finalDamage,
    homelandBonus,
    supplyCost: 35,
  };
}

export function garrisonDamageKept(target: TerritoryState, specOps: number): number {
  const defense = Math.max(0, target.garrisonPower) + Math.max(0, target.bFortressLv) * 150;
  const effective = specOps > 0 ? defense * 0.75 : defense;
  return 700 / (700 + effective);
}

export function garrisonDamageReduction(target: TerritoryState, specOps: number): number {
  return Math.round((1 - garrisonDamageKept(target, specOps)) * 100);
}

export function computeClickDamage(
  player: PlayerProfile,
  target: TerritoryState,
  foundryBonus: number
): { damage: number; homelandBonus: boolean; supplyCost: number; defenseReduction: number } {
  const strike = computeAttackDamage(player, target, foundryBonus);
  return {
    damage: Math.max(2, Math.round(strike.damage / 10)),
    homelandBonus: strike.homelandBonus,
    supplyCost: ATTACK_CLICK_SUPPLY_COST,
    defenseReduction: garrisonDamageReduction(target, player.specOps),
  };
}

export interface RechargePack {
  id: string;
  nameTw: string;
  nameCn: string;
  priceLabel: string;
  gems: number;
  speedups: number;
  bonusGold: number;
  highlight?: boolean;
}

export const RECHARGE_PACKS: RechargePack[] = [
  {
    id: 'pack_recon',
    nameTw: '前線偵察補給箱',
    nameCn: '前线侦察补给箱',
    priceLabel: 'NT$ 90 / ¥20',
    gems: 180,
    speedups: 3,
    bonusGold: 500,
  },
  {
    id: 'pack_commander',
    nameTw: '戰區指揮官金庫',
    nameCn: '战区指挥官金库',
    priceLabel: 'NT$ 290 / ¥68',
    gems: 680,
    speedups: 12,
    bonusGold: 2200,
    highlight: true,
  },
  {
    id: 'pack_marshal',
    nameTw: '海峽統帥戰略包',
    nameCn: '海峡统帅战略包',
    priceLabel: 'NT$ 890 / ¥198',
    gems: 2400,
    speedups: 40,
    bonusGold: 8000,
  },
];

export interface EliteUnitPack {
  id: 'specOps' | 'missiles' | 'stealthWings';
  image: string;
  nameTw: string;
  nameCn: string;
  roleTw: string;
  roleCn: string;
  descTw: string;
  descCn: string;
  gemCost: number;
  goldCost: number;
  powerGain: number;
}

export const ELITE_UNITS: EliteUnitPack[] = [
  {
    id: 'specOps',
    image: ASSETS.specOps,
    nameTw: '兩棲特戰旅',
    nameCn: '两栖特战旅',
    roleTw: '破防突擊 · 無視 25% 要塞減傷',
    roleCn: '破防突击 · 无视 25% 要塞减伤',
    descTw: '專精跨海登陸與城鎮巷戰，大幅提升單次攻城傷害並穿透敵方海防工事。',
    descCn: '专精跨海登陆与城镇巷战，大幅提升单次攻城伤害并穿透敌方海防工事。',
    gemCost: 120,
    goldCost: 600,
    powerGain: 45,
  },
  {
    id: 'missiles',
    image: ASSETS.missiles,
    nameTw: '神盾防空飛彈連',
    nameCn: '神盾防空导弹连',
    roleTw: '固守反擊 · 駐軍防禦 +60%',
    roleCn: '固守反击 · 驻军防御 +60%',
    descTw: '部署於己方行政區可構成高密度防禦火網，重創敵對陣營的反撲與突襲。',
    descCn: '部署于己方行政区可构成高密度防御火网，重创敌对阵营的反扑与突袭。',
    gemCost: 110,
    goldCost: 500,
    powerGain: 40,
  },
  {
    id: 'stealthWings',
    image: ASSETS.stealthWings,
    nameTw: '匿蹤戰機聯隊',
    nameCn: '隐身战机联队',
    roleTw: '制空急襲 · 攻擊次數回復加快',
    roleCn: '制空急袭 · 攻击次数回复加快',
    descTw: '提供全場最高單次打擊火力與聯盟戰役協同加成，攻擊次數改為每 2 秒回復 1 次。',
    descCn: '提供全场最高单次打击火力与联盟战役协同加成，攻击次数改为每 2 秒回复 1 次。',
    gemCost: 180,
    goldCost: 900,
    powerGain: 75,
  },
];
