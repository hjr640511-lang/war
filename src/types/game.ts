import type { Timestamp } from 'firebase/firestore';

export type Faction = 'TW' | 'CN';
export type Lang = 'zh-TW' | 'zh-CN';
export type BuildingKey = 'finance' | 'foundry' | 'depot' | 'fortress';
export type ActiveTab = 'map' | 'alliance' | 'reports' | 'chat' | 'leaderboard' | 'shop';
export type ChatChannel = 'faction' | 'alliance';

export interface TerritoryMeta {
  id: string;
  nameTw: string;
  nameCn: string;
  townshipsTw: string[];
  townshipsCn: string[];
  originalFaction: Faction;
  tier: 'capital' | 'hub' | 'port' | 'district';
  baseMaxHp: number;
  baseGoldPerMin: number;
  baseSteelPerMin: number;
  baseSupplyPerMin: number;
  /** Real-world [lon, lat] polygon rings */
  polygon: [number, number][];
  /** [lon, lat] label & pin anchor */
  center: [number, number];
  /** If true, starts dark/locked until frontline reaches an adjacent territory */
  inlandLocked?: boolean;
  /** Adjacent territory IDs that unlock this inland province when captured by TW */
  neighbors?: string[];
  /** True if territory touches the sea / has a port for cross-strait strikes */
  coastal?: boolean;
}

export interface AttackEligibility {
  canAttack: boolean;
  mode?: 'land' | 'sea';
  launchFromId?: string;
  reason?: 'friendly' | 'inland_locked' | 'need_land_adjacency' | 'need_coastal_port' | 'need_sea_range';
  requiredNeighborIds?: string[];
}

export interface TerritoryState {
  id: string;
  faction: Faction;
  originalFaction: Faction;
  ownerUid: string;
  ownerName: string;
  allianceId: string;
  allianceTag: string;
  controlHp: number;
  maxHp: number;
  garrisonPower: number;
  garrisonCount: number;
  garrisonOwnerUid: string;
  garrisonOwnerName: string;
  /** Troops this commander personally deployed; not written to Firestore. */
  garrisonPlayerCount?: number;
  garrisonPlayerPower?: number;
  bFinanceLv: number;
  bFoundryLv: number;
  bDepotLv: number;
  bFortressLv: number;
  buildingType: '' | BuildingKey;
  buildingCompletesAt: number;
  visibility: 'public';
  updatedAt?: Timestamp | number | null;
}

export interface PlayerProfile {
  uid: string;
  displayName: string;
  faction: Faction;
  allianceId: string;
  allianceTag: string;
  gold: number;
  steel: number;
  supply: number;
  gems: number;
  speedups: number;
  infantry: number;
  armored: number;
  specOps: number;
  missiles: number;
  stealthWings: number;
  power: number;
  captures: number;
  attackCharges?: number;
  attackCooldownUntil: number;
  lastResourceTick: number;
  lang: Lang;
  visibility: 'public';
  createdAt?: Timestamp | number | null;
  updatedAt?: Timestamp | number | null;
}

export interface Alliance {
  id: string;
  name: string;
  tag: string;
  faction: Faction;
  leaderUid: string;
  leaderName: string;
  manifesto: string;
  memberCount: number;
  totalPower: number;
  visibility: 'public';
  createdAt?: Timestamp | number | null;
  updatedAt?: Timestamp | number | null;
}

export interface AllianceMember {
  uid: string;
  displayName: string;
  role: 'leader' | 'officer' | 'member';
  power: number;
  visibility: 'public';
  joinedAt?: Timestamp | number | null;
}

export interface JointCampaign {
  id: string;
  allianceId: string;
  allianceName: string;
  allianceTag: string;
  faction: Faction;
  launcherUid: string;
  launcherName: string;
  targetTerritoryId: string;
  targetNameTw: string;
  targetNameCn: string;
  status: 'rallying' | 'completed' | 'cancelled';
  rallyPower: number;
  participantCount: number;
  rallyEndsAt: number;
  visibility: 'public';
  createdAt?: Timestamp | number | null;
  updatedAt?: Timestamp | number | null;
}

export interface BattleReport {
  id: string;
  type: 'attack' | 'capture' | 'defense' | 'campaign' | 'build';
  territoryId: string;
  territoryNameTw: string;
  territoryNameCn: string;
  attackerUid: string;
  attackerName: string;
  attackerFaction: Faction;
  allianceTag: string;
  defenderFaction: Faction;
  damage: number;
  remainingHp: number;
  captured: boolean;
  visibility: 'public';
  createdAt?: Timestamp | number | null;
}

export interface ChatMessage {
  id: string;
  channel: ChatChannel;
  channelId: string;
  faction: Faction;
  senderUid: string;
  senderName: string;
  allianceTag: string;
  text: string;
  visibility: 'public';
  createdAt?: Timestamp | number | null;
}

export interface StrikeEffect {
  id: string;
  fromLonLat?: [number, number];
  toLonLat: [number, number];
  faction: Faction;
  damage: number;
  captured: boolean;
  isCampaign?: boolean;
  isUnlock?: boolean;
}
