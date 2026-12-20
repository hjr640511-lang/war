import {
  applyAttackChargeRegen,
  attackChargeRegenMs,
  computeClickDamage,
  computePlayerCombatPower,
  readAttackCharges,
  spendAttackCharge,
} from '../data/gameConfig';
import {
  getAttackEligibility,
  isTerritoryUnlocked,
  resetCapturedTerritory,
  TERRITORIES,
  TERRITORY_META_MAP,
} from '../data/territories';
import type { BattleReport, Faction, Lang, PlayerProfile, TerritoryState } from '../types/game';

export const AI_UID_PREFIX = 'ai_';

export function isAiUid(uid: string): boolean {
  return uid.startsWith(AI_UID_PREFIX);
}

// Player profiles sync about every 20s. A longer window keeps a briefly quiet tab eligible.
export const ACTIVE_PLAYER_MS = 90_000;

export function pickActivePlayerLeader(
  selfUid: string,
  players: Array<{ uid: string; updatedAt?: unknown }>,
  now: number,
  readUpdatedAt: (value: unknown) => number
): string {
  const active = new Set<string>();
  if (selfUid) active.add(selfUid);
  for (const player of players) {
    if (!player?.uid || isAiUid(player.uid)) continue;
    const updated = readUpdatedAt(player.updatedAt);
    if (updated > 0 && now - updated <= ACTIVE_PLAYER_MS) active.add(player.uid);
  }
  return [...active].sort()[0] ?? selfUid;
}

interface AiRosterEntry {
  uid: string;
  nameTw: string;
  nameCn: string;
  faction: Faction;
  infantry: number;
  armored: number;
  specOps: number;
  missiles: number;
  stealthWings: number;
}

const AI_ROSTER: AiRosterEntry[] = [
  { uid: 'ai_tw_north', nameTw: '北疆守備官', nameCn: '北疆守备官', faction: 'TW', infantry: 86, armored: 20, specOps: 1, missiles: 0, stealthWings: 0 },
  { uid: 'ai_tw_penghu', nameTw: '澎湖巡防長', nameCn: '澎湖巡防长', faction: 'TW', infantry: 74, armored: 16, specOps: 0, missiles: 1, stealthWings: 0 },
  { uid: 'ai_tw_south', nameTw: '高屏聯防官', nameCn: '高屏联防官', faction: 'TW', infantry: 92, armored: 22, specOps: 1, missiles: 0, stealthWings: 0 },
  { uid: 'ai_tw_east', nameTw: '東岸機動隊', nameCn: '东岸机动队', faction: 'TW', infantry: 70, armored: 18, specOps: 0, missiles: 0, stealthWings: 1 },
  { uid: 'ai_tw_central', nameTw: '中部裝甲群', nameCn: '中部装甲群', faction: 'TW', infantry: 64, armored: 28, specOps: 0, missiles: 0, stealthWings: 0 },
  { uid: 'ai_tw_islands', nameTw: '金馬前哨長', nameCn: '金马前哨长', faction: 'TW', infantry: 78, armored: 14, specOps: 1, missiles: 1, stealthWings: 0 },
  { uid: 'ai_tw_taoyuan', nameTw: '桃竹支援群', nameCn: '桃竹支援群', faction: 'TW', infantry: 68, armored: 15, specOps: 0, missiles: 0, stealthWings: 0 },
  { uid: 'ai_tw_hualien', nameTw: '花東守備隊', nameCn: '花东守备队', faction: 'TW', infantry: 72, armored: 17, specOps: 0, missiles: 1, stealthWings: 0 },
  { uid: 'ai_cn_fujian', nameTw: '閩海突擊群', nameCn: '闽海突击群', faction: 'CN', infantry: 90, armored: 21, specOps: 1, missiles: 0, stealthWings: 0 },
  { uid: 'ai_cn_guangdong', nameTw: '粵東登陸隊', nameCn: '粤东登陆队', faction: 'CN', infantry: 84, armored: 19, specOps: 1, missiles: 1, stealthWings: 0 },
  { uid: 'ai_cn_zhejiang', nameTw: '浙滬支援群', nameCn: '浙沪支援群', faction: 'CN', infantry: 76, armored: 18, specOps: 0, missiles: 0, stealthWings: 1 },
  { uid: 'ai_cn_hainan', nameTw: '瓊州巡航隊', nameCn: '琼州巡航队', faction: 'CN', infantry: 70, armored: 16, specOps: 0, missiles: 1, stealthWings: 0 },
  { uid: 'ai_cn_jiangsu', nameTw: '蘇北砲兵群', nameCn: '苏北炮兵群', faction: 'CN', infantry: 66, armored: 24, specOps: 0, missiles: 1, stealthWings: 0 },
  { uid: 'ai_cn_shandong', nameTw: '魯東機動隊', nameCn: '鲁东机动队', faction: 'CN', infantry: 80, armored: 17, specOps: 0, missiles: 0, stealthWings: 0 },
  { uid: 'ai_cn_inland', nameTw: '內陸預備隊', nameCn: '内陆预备队', faction: 'CN', infantry: 88, armored: 20, specOps: 0, missiles: 0, stealthWings: 0 },
  { uid: 'ai_cn_vanguard', nameTw: '海峽先遣官', nameCn: '海峡先遣官', faction: 'CN', infantry: 82, armored: 18, specOps: 1, missiles: 0, stealthWings: 0 },
];

const ROSTER_BY_UID = new Map(AI_ROSTER.map((entry) => [entry.uid, entry]));

export function aiDisplayName(uid: string, lang: Lang, fallback: string): string {
  const entry = ROSTER_BY_UID.get(uid);
  if (!entry) return fallback;
  return lang === 'zh-CN' ? entry.nameCn : entry.nameTw;
}

function makeAiProfile(entry: AiRosterEntry, lang: Lang, readyAt: number): PlayerProfile {
  const profile: PlayerProfile = {
    uid: entry.uid,
    displayName: lang === 'zh-CN' ? entry.nameCn : entry.nameTw,
    faction: entry.faction,
    allianceId: '',
    allianceTag: '',
    gold: 900,
    steel: 700,
    supply: 800,
    gems: 0,
    speedups: 0,
    infantry: entry.infantry,
    armored: entry.armored,
    specOps: entry.specOps,
    missiles: entry.missiles,
    stealthWings: entry.stealthWings,
    power: 0,
    captures: 0,
    attackCharges: 8,
    attackCooldownUntil: readyAt,
    lastResourceTick: readyAt,
    lang,
    visibility: 'public',
    createdAt: null,
    updatedAt: null,
  };
  profile.power = computePlayerCombatPower(profile);
  return profile;
}

export function createAiCommanders(lang: Lang, now = Date.now()): PlayerProfile[] {
  return AI_ROSTER.map((entry, index) => makeAiProfile(entry, lang, now + 3500 + index * 700));
}

export function relabelAiCommanders(commanders: PlayerProfile[], lang: Lang): PlayerProfile[] {
  return commanders.map((commander) => ({
    ...commander,
    displayName: aiDisplayName(commander.uid, lang, commander.displayName),
    lang,
  }));
}

export interface AiStrike {
  territoryId: string;
  faction: Faction;
  damage: number;
  captured: boolean;
  launchFromId?: string;
}

export interface AiWaveResult {
  commanders: PlayerProfile[];
  territories: Record<string, TerritoryState>;
  reports: BattleReport[];
  strikes: AiStrike[];
  touchedIds: string[];
  capturedIds: string[];
  lostPlayerTerritoryIds: string[];
}

function reducePlayerGarrison(
  target: TerritoryState,
  nextCount: number
): Pick<TerritoryState, 'garrisonPlayerCount' | 'garrisonPlayerPower'> {
  const lost = Math.max(0, target.garrisonCount - nextCount);
  const playerCount = target.garrisonPlayerCount || 0;
  const playerPower = target.garrisonPlayerPower || 0;
  if (playerCount <= 0 || lost <= 0) {
    return { garrisonPlayerCount: playerCount, garrisonPlayerPower: playerPower };
  }
  const kept = Math.max(0, playerCount - lost);
  return {
    garrisonPlayerCount: kept,
    garrisonPlayerPower: Math.round(playerPower * (kept / playerCount)),
  };
}

function pickReadyCommander(commanders: PlayerProfile[], faction: Faction, now: number): PlayerProfile | null {
  let chosen: PlayerProfile | null = null;
  for (const commander of commanders) {
    if (commander.faction !== faction) continue;
    const ready = applyAttackChargeRegen(commander, now);
    const waitMs = ready.attackCooldownUntil - now;
    const resting = waitMs > attackChargeRegenMs(ready) + 250;
    const canAttack = !resting && readAttackCharges(ready) > 0;
    const canAct = canAttack || (!resting && ready.attackCooldownUntil <= now);
    if (!canAct) continue;
    if (!chosen || ready.attackCooldownUntil < chosen.attackCooldownUntil) chosen = ready;
  }
  return chosen;
}

function listAttackTargets(
  faction: Faction,
  territories: Record<string, TerritoryState>
): { id: string; launchFromId?: string; score: number }[] {
  const targets: { id: string; launchFromId?: string; score: number }[] = [];
  for (const meta of TERRITORIES) {
    const state = territories[meta.id];
    if (!state || !isTerritoryUnlocked(meta.id, territories)) continue;
    const eligibility = getAttackEligibility(meta.id, faction, territories);
    if (!eligibility.canAttack) continue;
    const hpRatio = state.maxHp > 0 ? state.controlHp / state.maxHp : 1;
    const score =
      (1 - hpRatio) * 120 +
      (eligibility.mode === 'land' ? 36 : 8) +
      (state.ownerUid ? 10 : 0) +
      Math.random() * 18;
    targets.push({ id: meta.id, launchFromId: eligibility.launchFromId, score });
  }
  targets.sort((a, b) => b.score - a.score);
  return targets;
}

function listReinforceTargets(
  faction: Faction,
  territories: Record<string, TerritoryState>
): TerritoryState[] {
  return TERRITORIES.map((meta) => territories[meta.id])
    .filter((state): state is TerritoryState => {
      if (!state || state.faction !== faction) return false;
      if (!isTerritoryUnlocked(state.id, territories)) return false;
      return state.maxHp > 0 && state.controlHp / state.maxHp < 0.78;
    })
    .sort((a, b) => a.controlHp / a.maxHp - b.controlHp / b.maxHp);
}

function nextCooldown(now: number): number {
  return now + 12000 + Math.floor(Math.random() * 7000);
}

export function runAiWave(
  commanders: PlayerProfile[],
  territories: Record<string, TerritoryState>,
  lang: Lang,
  playerUid: string,
  now: number,
  makeReportId: () => string
): AiWaveResult {
  const nextCommanders = commanders.map((commander) => ({ ...commander }));
  const nextTerritories: Record<string, TerritoryState> = { ...territories };
  const reports: BattleReport[] = [];
  const strikes: AiStrike[] = [];
  const touchedIds: string[] = [];
  const capturedIds: string[] = [];
  const lostPlayerTerritoryIds: string[] = [];

  for (const faction of ['TW', 'CN'] as Faction[]) {
    const actor = pickReadyCommander(nextCommanders, faction, now);
    if (!actor) continue;

    const actorIndex = nextCommanders.findIndex((commander) => commander.uid === actor.uid);
    if (actorIndex < 0) continue;

    const reinforceTargets = listReinforceTargets(faction, nextTerritories);
    const attackTargets = listAttackTargets(faction, nextTerritories);
    const shouldReinforce =
      reinforceTargets.length > 0 && (attackTargets.length === 0 || Math.random() < 0.38);

    if (shouldReinforce) {
      const target = reinforceTargets[0];
      const repair = 14 + actor.missiles * 2;
      const nextTerritory: TerritoryState = {
        ...target,
        controlHp: Math.min(target.maxHp, target.controlHp + repair),
        garrisonPower: target.garrisonPower + 6,
        garrisonCount: target.garrisonCount + 2,
        updatedAt: now,
      };
      nextTerritories[target.id] = nextTerritory;
      touchedIds.push(target.id);
      nextCommanders[actorIndex] = {
        ...actor,
        attackCooldownUntil: nextCooldown(now),
      };
      continue;
    }

    let acting = applyAttackChargeRegen(actor, now);
    const actorName = aiDisplayName(acting.uid, lang, acting.displayName);
    let attacked = false;

    while (readAttackCharges(acting) > 0) {
      const nextTargets = listAttackTargets(faction, nextTerritories);
      const chosen = nextTargets[0];
      if (!chosen) break;
      const target = nextTerritories[chosen.id];
      const meta = TERRITORY_META_MAP[chosen.id];
      if (!target || !meta) break;
      const spent = spendAttackCharge(acting, now);
      if (!spent) break;
      acting = spent;
      attacked = true;

      const { damage: baseDamage } = computeClickDamage(acting, target, 0);
      const damage = Math.max(4, Math.round(baseDamage * (0.9 + Math.random() * 0.18)));
      const nextHp = Math.max(0, target.controlHp - damage);
      const captured = nextHp <= 0;
      const nextCount = captured ? 10 : Math.max(0, target.garrisonCount - Math.ceil(damage / 50));

      const nextTerritory: TerritoryState = captured
        ? {
            ...resetCapturedTerritory(
              {
                ...target,
                faction: acting.faction,
                ownerUid: acting.uid,
                ownerName: actorName,
                allianceId: '',
                allianceTag: '',
                garrisonPower: 32,
                garrisonCount: 10,
                garrisonOwnerUid: acting.uid,
                garrisonOwnerName: actorName,
                garrisonPlayerCount: 0,
                garrisonPlayerPower: 0,
              },
              meta,
              0.62
            ),
            updatedAt: now,
          }
        : {
            ...target,
            controlHp: nextHp,
            garrisonPower: Math.max(0, target.garrisonPower - Math.round(damage * 0.18)),
            garrisonCount: nextCount,
            ...reducePlayerGarrison(target, nextCount),
            updatedAt: now,
          };

      nextTerritories[chosen.id] = nextTerritory;
      if (!touchedIds.includes(chosen.id)) touchedIds.push(chosen.id);
      strikes.push({
        territoryId: chosen.id,
        faction: acting.faction,
        damage,
        captured,
        launchFromId: chosen.launchFromId,
      });

      reports.push({
        id: makeReportId(),
        type: captured ? 'capture' : target.garrisonCount > 0 ? 'defense' : 'attack',
        territoryId: chosen.id,
        territoryNameTw: meta.nameTw,
        territoryNameCn: meta.nameCn,
        attackerUid: acting.uid,
        attackerName: actorName,
        attackerFaction: acting.faction,
        allianceTag: '',
        defenderFaction: target.faction,
        damage,
        remainingHp: nextTerritory.controlHp,
        captured,
        visibility: 'public',
        createdAt: now,
      });

      if (captured) {
        capturedIds.push(chosen.id);
        acting = { ...acting, captures: acting.captures + 1 };
        if (target.ownerUid === playerUid || target.garrisonOwnerUid === playerUid) {
          lostPlayerTerritoryIds.push(chosen.id);
        }
      }
    }

    if (!attacked) {
      nextCommanders[actorIndex] = {
        ...acting,
        attackCooldownUntil: now + 5000,
      };
      continue;
    }

    const updatedActor: PlayerProfile = {
      ...acting,
      displayName: actorName,
    };
    updatedActor.power = computePlayerCombatPower(updatedActor);
    nextCommanders[actorIndex] = updatedActor;
  }

  return {
    commanders: nextCommanders,
    territories: nextTerritories,
    reports,
    strikes,
    touchedIds,
    capturedIds,
    lostPlayerTerritoryIds,
  };
}
