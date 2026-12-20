import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BookOpen,
  Clock,
  FastForward,
  Flame,
  Gem,
  LogIn,
  LogOut,
  Map,
  MessageSquare,
  ScrollText,
  ShoppingBag,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AlliancePanel } from './components/AlliancePanel';
import { ChatPanel } from './components/ChatPanel';
import { GuidePanel } from './components/GuidePanel';
import { PlaguePanel } from './components/PlaguePanel';
import { FactionSetupModal } from './components/FactionSetupModal';
import { SyncGateModal } from './components/SyncGateModal';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { ReportsPanel } from './components/ReportsPanel';
import { ShopPanel } from './components/ShopPanel';
import { StraitMap } from './components/StraitMap';
import { TerritoryInspector } from './components/TerritoryInspector';
import {
  ATTACK_CHARGE_MAX,
  ATTACK_CLICK_GOLD,
  BUILDINGS,
  applyAttackChargeRegen,
  computeClickDamage,
  garrisonDamageKept,
  computePlayerCombatPower,
  computePlayerRates,
  readAttackCharges,
  spendAttackCharge,
  getBuildingLevel,
  getBuildingUpgradeCost,
  type EliteUnitPack,
  type RechargePack,
} from './data/gameConfig';
import { t } from './data/i18n';
import {
  PLAGUE_ALIEN_HP,
  PLAGUE_HIT_DAMAGE,
  PLAGUE_HIT_SUPPLY,
  PLAGUE_INFECTION_FLOOR,
  formatPlagueRemain,
  msUntilNextHoliday,
  plagueHitReward,
  plagueWindow,
  readLocalPlagueBoss,
  readPlagueHits,
  writeLocalPlagueBoss,
  writePlagueHits,
} from './lib/plagueEvent';
import {
  createDefaultTerritoryState,
  getAttackEligibility,
  isTerritoryUnlocked,
  resetCapturedTerritory,
  TERRITORIES,
  TERRITORY_META_MAP,
} from './data/territories';
import {
  aiDisplayName,
  createAiCommanders,
  isAiUid,
  pickActivePlayerLeader,
  relabelAiCommanders,
  runAiWave,
} from './lib/aiCommanders';
import { tacticalAudio } from './lib/audio';
import {
  claimPlayerSession,
  getDeviceId,
  heartbeatPlayerSession,
  releasePlayerSession,
  sessionBelongsTo,
} from './lib/deviceSession';
import { applyElapsedResources } from './lib/resourceSave';
import {
  applyGarrisonLedger,
  ledgerFromCloud,
  ledgerFromTerritories,
  ledgerToCloud,
  readLocalGarrisonLedger,
  writeLocalGarrisonLedger,
} from './lib/garrisonLedger';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import { isLineBrowser, openGameOutsideLine } from './lib/lineBrowser';
import { CAMPAIGN_RALLY_MS, campaignClosesAt, isCampaignOpen } from './lib/campaignWindow';
import type {
  ActiveTab,
  Alliance,
  BattleReport,
  BuildingKey,
  ChatChannel,
  ChatMessage,
  Faction,
  JointCampaign,
  Lang,
  PlayerProfile,
  StrikeEffect,
  TerritoryState,
} from './types/game';

const LOCAL_PROFILE_KEY = 'strait_war_local_profile_v1';
const LOCAL_ATTACK_CHARGES_KEY = 'strait_war_attack_charges_v1';
const LOCAL_WORLD_KEY = 'strait_war_local_world_v1';
const LOCAL_LANG_KEY = 'strait_war_lang_v1';

interface LocalWorldSave {
  territories: Record<string, TerritoryState>;
  alliances: Alliance[];
  campaigns: JointCampaign[];
  reports: BattleReport[];
  aiCommanders: PlayerProfile[];
  pledgedCampaignIds: string[];
}

function readSavedGuestProfile(): PlayerProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlayerProfile;
    if (!parsed || !parsed.uid || !parsed.faction) return null;
    // Older builds wrote the placeholder commander before setup finished.
    if (parsed.uid === 'guest_commander') return null;
    return { ...parsed, lastResourceTick: Date.now() };
  } catch {
    return null;
  }
}

function readSavedGuestWorld(): LocalWorldSave | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_WORLD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalWorldSave;
    if (!parsed || !parsed.territories || typeof parsed.territories !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function readBuildingLevel(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(5, Math.floor(value)))
    : fallback;
}

function garrisonLoss(target: TerritoryState, nextCount: number): Pick<TerritoryState, 'garrisonPlayerCount' | 'garrisonPlayerPower'> {
  const lost = Math.max(0, target.garrisonCount - nextCount);
  const playerCount = target.garrisonPlayerCount || 0;
  const playerPower = target.garrisonPlayerPower || 0;
  if (playerCount <= 0 || lost <= 0) {
    return { garrisonPlayerCount: playerCount, garrisonPlayerPower: playerPower };
  }
  const kept = Math.max(0, playerCount - lost);
  const ratio = playerCount > 0 ? kept / playerCount : 0;
  return {
    garrisonPlayerCount: kept,
    garrisonPlayerPower: Math.round(playerPower * ratio),
  };
}

function mergeTerritoryState(base: TerritoryState, incoming: Partial<TerritoryState>): TerritoryState {
  const buildingType =
    incoming.buildingType === 'finance' ||
    incoming.buildingType === 'foundry' ||
    incoming.buildingType === 'depot' ||
    incoming.buildingType === 'fortress'
      ? incoming.buildingType
      : '';
  const baseMs = readTimeMs(base.updatedAt);
  const incomingMs = readTimeMs(incoming.updatedAt);
  const staleCombat =
    baseMs > 0 &&
    incomingMs > 0 &&
    incomingMs + 400 < baseMs &&
    (incoming.ownerUid === base.ownerUid || !incoming.ownerUid) &&
    typeof incoming.controlHp === 'number' &&
    incoming.controlHp > base.controlHp;
  if (staleCombat) {
    return {
      ...base,
      bFinanceLv: readBuildingLevel(incoming.bFinanceLv, base.bFinanceLv),
      bFoundryLv: readBuildingLevel(incoming.bFoundryLv, base.bFoundryLv),
      bDepotLv: readBuildingLevel(incoming.bDepotLv, base.bDepotLv),
      bFortressLv: readBuildingLevel(incoming.bFortressLv, base.bFortressLv),
    };
  }
  return {
    ...base,
    ...incoming,
    id: base.id,
    bFinanceLv: readBuildingLevel(incoming.bFinanceLv, base.bFinanceLv),
    bFoundryLv: readBuildingLevel(incoming.bFoundryLv, base.bFoundryLv),
    bDepotLv: readBuildingLevel(incoming.bDepotLv, base.bDepotLv),
    bFortressLv: readBuildingLevel(incoming.bFortressLv, base.bFortressLv),
    buildingType,
    buildingCompletesAt:
      typeof incoming.buildingCompletesAt === 'number' && Number.isFinite(incoming.buildingCompletesAt)
        ? incoming.buildingCompletesAt
        : 0,
    garrisonPlayerCount: Math.min(
      typeof incoming.garrisonPlayerCount === 'number' && Number.isFinite(incoming.garrisonPlayerCount)
        ? Math.max(0, Math.floor(incoming.garrisonPlayerCount))
        : base.garrisonPlayerCount || 0,
      typeof incoming.garrisonCount === 'number' ? Math.max(0, incoming.garrisonCount) : base.garrisonCount
    ),
    garrisonPlayerPower: Math.min(
      typeof incoming.garrisonPlayerPower === 'number' && Number.isFinite(incoming.garrisonPlayerPower)
        ? Math.max(0, Math.floor(incoming.garrisonPlayerPower))
        : base.garrisonPlayerPower || 0,
      typeof incoming.garrisonPower === 'number' ? Math.max(0, incoming.garrisonPower) : base.garrisonPower
    ),
    faction: incoming.faction === 'TW' || incoming.faction === 'CN' ? incoming.faction : base.faction,
  };
}

function territoryCloudDocument(territory: TerritoryState) {
  return {
    id: territory.id,
    faction: territory.faction,
    originalFaction: territory.originalFaction,
    ownerUid: territory.ownerUid,
    ownerName: territory.ownerName,
    allianceId: territory.allianceId,
    allianceTag: territory.allianceTag,
    controlHp: Math.floor(territory.controlHp),
    maxHp: Math.floor(territory.maxHp),
    garrisonPower: Math.floor(territory.garrisonPower),
    garrisonCount: Math.floor(territory.garrisonCount),
    garrisonOwnerUid: territory.garrisonOwnerUid,
    garrisonOwnerName: territory.garrisonOwnerName,
    bFinanceLv: readBuildingLevel(territory.bFinanceLv, territory.bFinanceLv || 1),
    bFoundryLv: readBuildingLevel(territory.bFoundryLv, territory.bFoundryLv || 1),
    bDepotLv: readBuildingLevel(territory.bDepotLv, territory.bDepotLv || 1),
    bFortressLv: readBuildingLevel(territory.bFortressLv, territory.bFortressLv || 1),
    buildingType: territory.buildingType || '',
    buildingCompletesAt: Math.floor(territory.buildingCompletesAt || 0),
    visibility: 'public' as const,
    updatedAt: serverTimestamp(),
  };
}

function buildInitialTerritories(): Record<string, TerritoryState> {
  const out: Record<string, TerritoryState> = {};
  for (const meta of TERRITORIES) {
    out[meta.id] = createDefaultTerritoryState(meta);
  }
  return out;
}

function makeDefaultPlayer(
  uid: string,
  displayName: string,
  faction: Faction,
  lang: Lang
): PlayerProfile {
  const base: PlayerProfile = {
    uid,
    displayName: displayName.slice(0, 32) || '指揮官',
    faction,
    allianceId: '',
    allianceTag: '',
    gold: 1200,
    steel: 850,
    supply: 900,
    gems: 240,
    speedups: 4,
    infantry: 60,
    armored: 15,
    specOps: 0,
    missiles: 0,
    stealthWings: 0,
    power: 315,
    captures: 0,
    attackCharges: ATTACK_CHARGE_MAX,
    attackCooldownUntil: 0,
    lastResourceTick: Date.now(),
    lang,
    visibility: 'public',
    createdAt: null,
    updatedAt: null,
  };
  base.power = computePlayerCombatPower(base);
  return base;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function readSavedAttackCharges(uid: string): { attackCharges: number; attackCooldownUntil: number } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_ATTACK_CHARGES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { uid?: string; attackCharges?: number; attackCooldownUntil?: number };
    if (parsed.uid !== uid) return null;
    if (typeof parsed.attackCharges !== 'number' || typeof parsed.attackCooldownUntil !== 'number') return null;
    return {
      attackCharges: parsed.attackCharges,
      attackCooldownUntil: parsed.attackCooldownUntil,
    };
  } catch {
    return null;
  }
}

function hydratePlayerCharges(data: PlayerProfile): PlayerProfile {
  const saved = readSavedAttackCharges(data.uid);
  const cloudCharges = typeof data.attackCharges === 'number' ? data.attackCharges : null;
  const localCharges = saved?.attackCharges;
  const useLocal =
    typeof localCharges === 'number' && (cloudCharges === null || localCharges < cloudCharges);
  return applyAttackChargeRegen(
    {
      ...data,
      attackCharges: useLocal ? localCharges : cloudCharges ?? localCharges ?? ATTACK_CHARGE_MAX,
      attackCooldownUntil: useLocal
        ? saved?.attackCooldownUntil ?? 0
        : cloudCharges !== null
          ? data.attackCooldownUntil
          : saved?.attackCooldownUntil ?? data.attackCooldownUntil ?? 0,
      lastResourceTick: typeof data.lastResourceTick === 'number' ? data.lastResourceTick : Date.now(),
    },
    Date.now()
  );
}

function readTimeMs(
  value: TerritoryState['updatedAt'] | BattleReport['createdAt'] | ChatMessage['createdAt']
): number {
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object' && 'toMillis' in value && typeof value.toMillis === 'function') {
    return value.toMillis();
  }
  return 0;
}

function reportTimeMs(report: BattleReport): number {
  const stamped = readTimeMs(report.createdAt);
  return stamped > 0 ? stamped : Date.now();
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = typeof window !== 'undefined' ? localStorage.getItem(LOCAL_LANG_KEY) : null;
    return saved === 'zh-CN' ? 'zh-CN' : 'zh-TW';
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('map');
  const [guideOpen, setGuideOpen] = useState(false);
  const [plagueOpen, setPlagueOpen] = useState(false);
  const [plagueHits, setPlagueHits] = useState(0);
  const [plagueReward, setPlagueReward] = useState('');
  const [plagueHp, setPlagueHp] = useState(PLAGUE_ALIEN_HP);
  const [plagueDefeated, setPlagueDefeated] = useState(false);
  const plagueOpenedIdRef = useRef('');
  const plagueHitAtRef = useRef(0);
  const plagueDefeatedRef = useRef(false);
  const plagueRestoredIdRef = useRef('');
  const plagueCloudDeniedRef = useRef(false);
  const [chatChannel, setChatChannel] = useState<ChatChannel>('faction');
  const [factionMessages, setFactionMessages] = useState<ChatMessage[]>([]);
  const [allianceMessages, setAllianceMessages] = useState<ChatMessage[]>([]);
  const [chatSending, setChatSending] = useState(false);
  const [factionChatFailed, setFactionChatFailed] = useState(false);
  const [allianceChatFailed, setAllianceChatFailed] = useState(false);
  const lastChatSentAtRef = useRef(0);
  const [muted, setMuted] = useState(false);

  // Auth state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [sessionChecking, setSessionChecking] = useState(false);
  const [sessionHeld, setSessionHeld] = useState(false);
  const [sessionNotice, setSessionNotice] = useState('');

  // Core game entities
  const [player, setPlayer] = useState<PlayerProfile>(() => {
    return readSavedGuestProfile() || makeDefaultPlayer('guest_commander', '前線指揮官', 'TW', 'zh-TW');
  });

  const [territories, setTerritories] = useState<Record<string, TerritoryState>>(() => {
    const saved = readSavedGuestWorld();
    if (!saved) return buildInitialTerritories();
    const base = buildInitialTerritories();
    for (const id of Object.keys(base)) {
      if (saved.territories[id]) base[id] = mergeTerritoryState(base[id], saved.territories[id]);
    }
    return base;
  });
  const [allPlayers, setAllPlayers] = useState<PlayerProfile[]>([]);
  const [aiCommanders, setAiCommanders] = useState<PlayerProfile[]>(() => {
    const saved = readSavedGuestWorld();
    if (saved?.aiCommanders?.length) return saved.aiCommanders;
    return createAiCommanders(lang);
  });
  const [alliances, setAlliances] = useState<Alliance[]>(() => {
    const saved = readSavedGuestWorld();
    return saved?.alliances || [];
  });
  const [campaigns, setCampaigns] = useState<JointCampaign[]>(() => {
    const saved = readSavedGuestWorld();
    return saved?.campaigns || [];
  });
  const [reports, setReports] = useState<BattleReport[]>(() => {
    const saved = readSavedGuestWorld();
    return saved?.reports || [];
  });
  const [pledgedCampaignIds, setPledgedCampaignIds] = useState<string[]>(() => {
    const saved = readSavedGuestWorld();
    return saved?.pledgedCampaignIds || [];
  });

  // Map selection & UI feedback
  const [selectedId, setSelectedId] = useState<string | null>('tw_taipei');
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [garrisonMove, setGarrisonMove] = useState<{ fromId: string; amount: number } | null>(null);
  const [focusTrigger, setFocusTrigger] = useState<{ id: string; nonce: number } | null>(null);
  const [strikes, setStrikes] = useState<StrikeEffect[]>([]);
  const [toast, setToast] = useState<{ id: number; text: string; tone: 'info' | 'success' | 'warn' } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const completedBuildIdsRef = useRef<Set<string>>(new Set());
  const territoriesRef = useRef(territories);
  const aiCommandersRef = useRef(aiCommanders);
  const alliancesRef = useRef(alliances);
  const campaignsRef = useRef(campaigns);
  const reportsRef = useRef(reports);
  const pledgedCampaignIdsRef = useRef(pledgedCampaignIds);
  const expiredCampaignIdsRef = useRef<Set<string>>(new Set());
  const playerRef = useRef(player);
  const langRef = useRef(lang);
  const needsSetupRef = useRef(needsSetup);
  const authUserRef = useRef(authUser);
  const allPlayersRef = useRef<PlayerProfile[]>([]);
  const playersReadyRef = useRef(false);
  const resourceTickRef = useRef(false);
  const incomeCatchUpDoneRef = useRef(false);
  const sessionHeldRef = useRef(false);
  const lastHitReportAtRef = useRef(0);
  const garrisonMoveRef = useRef<{ fromId: string; amount: number } | null>(null);
  const moveGarrisonRef = useRef<(territoryId: string) => void>(() => {});
  const garrisonLedgerSavedRef = useRef('');
  const [garrisonLedgerReady, setGarrisonLedgerReady] = useState(false);
  const [reinforceReadyAt, setReinforceReadyAt] = useState(0);
  const ratesRef = useRef({ goldPerMin: 35, steelPerMin: 28, supplyPerMin: 32 });
  const aiCloudEnabledRef = useRef(true);
  const aiSyncWarnedRef = useRef(false);
  const aiCommandersTouchedAtRef = useRef(0);
  const pendingAiReportsRef = useRef<BattleReport[]>([]);
  const campaignExecuteLockRef = useRef<Set<string>>(new Set());
  allPlayersRef.current = allPlayers;
  territoriesRef.current = territories;
  garrisonMoveRef.current = garrisonMove;
  aiCommandersRef.current = aiCommanders;
  alliancesRef.current = alliances;
  campaignsRef.current = campaigns;
  reportsRef.current = reports;
  pledgedCampaignIdsRef.current = pledgedCampaignIds;
  playerRef.current = player;
  langRef.current = lang;
  needsSetupRef.current = needsSetup;
  authUserRef.current = authUser;

  const showToast = useCallback((text: string, tone: 'info' | 'success' | 'warn' = 'info') => {
    const id = Date.now();
    setToast({ id, text, tone });
    setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, 3400);
  }, []);

  const handleChangeLang = useCallback((nextLang: Lang) => {
    setLang(nextLang);
    localStorage.setItem(LOCAL_LANG_KEY, nextLang);
    setPlayer((prev) => ({ ...prev, lang: nextLang }));
    setAiCommanders((prev) => relabelAiCommanders(prev, nextLang));
    const relabelReport = (report: BattleReport) =>
      isAiUid(report.attackerUid)
        ? { ...report, attackerName: aiDisplayName(report.attackerUid, nextLang, report.attackerName) }
        : report;
    pendingAiReportsRef.current = pendingAiReportsRef.current.map(relabelReport);
    setReports((prev) => prev.map(relabelReport));
    setTerritories((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const id of Object.keys(next)) {
        const state = next[id];
        if (!isAiUid(state.ownerUid) && !isAiUid(state.garrisonOwnerUid)) continue;
        const ownerName = isAiUid(state.ownerUid)
          ? aiDisplayName(state.ownerUid, nextLang, state.ownerName)
          : state.ownerName;
        const garrisonOwnerName = isAiUid(state.garrisonOwnerUid)
          ? aiDisplayName(state.garrisonOwnerUid, nextLang, state.garrisonOwnerName)
          : state.garrisonOwnerName;
        if (ownerName === state.ownerName && garrisonOwnerName === state.garrisonOwnerName) continue;
        next[id] = { ...state, ownerName, garrisonOwnerName };
        changed = true;
      }
      return changed ? next : prev;
    });
  }, []);

  const toggleMute = () => {
    setMuted((prev) => {
      tacticalAudio.muted = !prev;
      return !prev;
    });
  };

  // Signed-out visitors must sync before they can enter the battlefield.
  useEffect(() => {
    if (authReady && !authUser) {
      setNeedsSetup(false);
    }
  }, [authReady, authUser]);

  // Subscribe to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        try {
          const ref = doc(db, 'players', user.uid);
          const snap = await getDoc(ref);
          if (snap.exists()) {
            const data = snap.data() as PlayerProfile;
            incomeCatchUpDoneRef.current = false;
            setPlayer(hydratePlayerCharges(data));
            setLang(data.lang === 'zh-CN' ? 'zh-CN' : 'zh-TW');
            setNeedsSetup(false);
          } else {
            setNeedsSetup(true);
          }
        } catch (err) {
          console.error('Failed loading player doc:', err);
          // A missing profile can be denied by rules that read resource.data.
          setNeedsSetup(true);
        }
      }
    });
    return unsub;
  }, []);

  // One account may be active on only one device.
  useEffect(() => {
    if (!authReady || !authUser) {
      sessionHeldRef.current = false;
      setSessionHeld(false);
      setSessionChecking(false);
      return;
    }

    let cancelled = false;
    const deviceId = getDeviceId();
    const uid = authUser.uid;
    setSessionChecking(true);

    const loseSession = () => {
      if (cancelled || !sessionHeldRef.current) return;
      sessionHeldRef.current = false;
      setSessionHeld(false);
      setSessionNotice(t(langRef.current, 'sessionTakenDesc'));
      void signOut(auth);
    };

    void (async () => {
      try {
        await claimPlayerSession(uid, deviceId);
        if (!cancelled) {
          sessionHeldRef.current = true;
          setSessionHeld(true);
        }
      } catch (err) {
        console.warn('Player session claim failed:', err);
        if (!cancelled) {
          sessionHeldRef.current = false;
          setSessionHeld(false);
          setSessionNotice(
            langRef.current === 'zh-TW'
              ? '無法確認這台裝置的登入狀態，請重新整理後再試。'
              : '无法确认这台装置的登录状态，请重新整理后再试。'
          );
        }
      } finally {
        if (!cancelled) setSessionChecking(false);
      }
    })();

    const unsub = onSnapshot(
      doc(db, 'player_sessions', uid),
      (snap) => {
        if (!snap.exists() || !sessionHeldRef.current) return;
        if (!sessionBelongsTo(snap.data(), deviceId)) loseSession();
      },
      () => {
        // Missing session rules deny this listener. The claim fallback already kept play open.
      }
    );

    const timer = window.setInterval(() => {
      if (!sessionHeldRef.current) return;
      void heartbeatPlayerSession(uid, deviceId)
        .then((held) => {
          if (!held) loseSession();
        })
        .catch(() => {
          // Heartbeat is unavailable until the session rules are deployed.
        });
    }, 12000);

    return () => {
      cancelled = true;
      sessionHeldRef.current = false;
      setSessionHeld(false);
      unsub();
      window.clearInterval(timer);
    };
  }, [authReady, authUser]);

  // Persist guest profile and local battlefield. Resource ticks happen every second,
  // so those writes are batched; other profile changes still save immediately.
  useEffect(() => {
    setGarrisonLedgerReady(false);
    garrisonLedgerSavedRef.current = '';
    if (!authReady || !authUser || needsSetup || !sessionHeld) return;
    const uid = authUser.uid;
    let cancelled = false;
    const applyLedger = (ledger: ReturnType<typeof readLocalGarrisonLedger>) => {
      const next = applyGarrisonLedger(territoriesRef.current, ledger, uid);
      territoriesRef.current = next;
      setTerritories(next);
    };
    void (async () => {
      const localLedger = readLocalGarrisonLedger(uid);
      if (Object.keys(localLedger).length > 0) applyLedger(localLedger);
      try {
        const snap = await getDoc(doc(db, 'player_garrisons', uid));
        if (cancelled) return;
        if (snap.exists()) {
          const cloudLedger = ledgerFromCloud(snap.data());
          applyLedger(cloudLedger);
          writeLocalGarrisonLedger(uid, cloudLedger);
          garrisonLedgerSavedRef.current = JSON.stringify(ledgerToCloud(uid, cloudLedger));
        } else if (Object.keys(localLedger).length > 0) {
          garrisonLedgerSavedRef.current = '';
        }
      } catch (err) {
        console.warn('Stationed troop ledger could not be loaded from the cloud:', err);
      } finally {
        if (!cancelled) setGarrisonLedgerReady(true);
      }
    })();
    return () => {
      cancelled = true;
      setGarrisonLedgerReady(false);
    };
  }, [authReady, authUser, needsSetup, sessionHeld]);

  useEffect(() => {
    if (!authReady || !authUser || needsSetup || !sessionHeld || !garrisonLedgerReady) return;
    const uid = authUser.uid;
    const ledger = ledgerFromTerritories(territories, uid);
    writeLocalGarrisonLedger(uid, ledger);
    const payload = ledgerToCloud(uid, ledger);
    const serialized = JSON.stringify(payload);
    if (serialized === garrisonLedgerSavedRef.current) return;
    const timer = window.setTimeout(() => {
      void setDoc(doc(db, 'player_garrisons', uid), {
        ...payload,
        updatedAt: serverTimestamp(),
      })
        .then(() => {
          garrisonLedgerSavedRef.current = serialized;
        })
        .catch((err) => {
          console.warn('Stationed troop ledger could not be saved to the cloud:', err);
        });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [authReady, authUser, needsSetup, sessionHeld, garrisonLedgerReady, territories]);

  useEffect(() => {
    if (!authReady || !authUser || needsSetup) return;
    const saveWorld = () => {
      try {
        const world: LocalWorldSave = {
          territories: territoriesRef.current,
          alliances: alliancesRef.current,
          campaigns: campaignsRef.current,
          reports: reportsRef.current,
          aiCommanders: aiCommandersRef.current,
          pledgedCampaignIds: pledgedCampaignIdsRef.current,
        };
        localStorage.setItem(LOCAL_WORLD_KEY, JSON.stringify(world));
      } catch {
        // ignore quota errors
      }
    };
    const timer = window.setInterval(saveWorld, 4000);
    window.addEventListener('pagehide', saveWorld);
    return () => {
      saveWorld();
      window.clearInterval(timer);
      window.removeEventListener('pagehide', saveWorld);
    };
  }, [authReady, authUser, needsSetup]);

  useEffect(() => {
    if (authUser || needsSetup) return;
    if (resourceTickRef.current) {
      resourceTickRef.current = false;
      return;
    }
    try {
      localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(player));
    } catch {
      // ignore quota errors
    }
  }, [player, authUser, needsSetup]);

  useEffect(() => {
    if (!player.uid || player.uid === 'guest_commander') return;
    try {
      localStorage.setItem(
        LOCAL_ATTACK_CHARGES_KEY,
        JSON.stringify({
          uid: player.uid,
          attackCharges: readAttackCharges(player),
          attackCooldownUntil: player.attackCooldownUntil,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [player.uid, player.attackCharges, player.attackCooldownUntil]);

  useEffect(() => {
    if (!authReady || !authUser || needsSetup) {
      setFactionMessages([]);
      setFactionChatFailed(false);
      return;
    }
    const unsub = onSnapshot(
      query(
        collection(db, 'faction_chats', player.faction, 'messages'),
        where('visibility', '==', 'public'),
        limit(80)
      ),
      (snap) => {
        const list: ChatMessage[] = [];
        snap.forEach((d) => list.push(d.data() as ChatMessage));
        list.sort((a, b) => readTimeMs(a.createdAt) - readTimeMs(b.createdAt));
        setFactionMessages(list.slice(-60));
        setFactionChatFailed(false);
      },
      (err) => {
        console.warn('Faction chat listener warning:', err.message);
        setFactionChatFailed(true);
      }
    );
    return unsub;
  }, [authReady, authUser, needsSetup, player.faction]);

  useEffect(() => {
    if (!authReady || !authUser || needsSetup || !player.allianceId) {
      setAllianceMessages([]);
      setAllianceChatFailed(false);
      return;
    }
    const unsub = onSnapshot(
      query(
        collection(db, 'alliance_chats', player.allianceId, 'messages'),
        where('visibility', '==', 'public'),
        limit(80)
      ),
      (snap) => {
        const list: ChatMessage[] = [];
        snap.forEach((d) => list.push(d.data() as ChatMessage));
        list.sort((a, b) => readTimeMs(a.createdAt) - readTimeMs(b.createdAt));
        setAllianceMessages(list.slice(-60));
        setAllianceChatFailed(false);
      },
      (err) => {
        console.warn('Alliance chat listener warning:', err.message);
        setAllianceChatFailed(true);
      }
    );
    return unsub;
  }, [authReady, authUser, needsSetup, player.allianceId]);

  // Live Firestore subscriptions (public game collections bounded with where + limit)
  useEffect(() => {
    if (!authReady || !authUser) return;

    const unsubTerritories = onSnapshot(
      query(collection(db, 'territories'), where('visibility', '==', 'public'), limit(80)),
      (snap) => {
        setTerritories((prev) => {
          const next = { ...prev };
          snap.forEach((docSnap) => {
            const data = docSnap.data() as TerritoryState;
            if (!TERRITORY_META_MAP[data.id]) return;
            const meta = TERRITORY_META_MAP[data.id];
            const base = prev[data.id] || createDefaultTerritoryState(meta);
            next[data.id] = mergeTerritoryState(base, data);
          });
          return next;
        });
      },
      (err) => {
        console.warn('Territories listener warning:', err.message);
      }
    );

    const unsubAiCommanders = onSnapshot(
      query(collection(db, 'ai_commanders'), where('visibility', '==', 'public'), limit(20)),
      (snap) => {
        if (snap.empty) return;
        if (Date.now() - aiCommandersTouchedAtRef.current < 4000) return;
        const list: PlayerProfile[] = [];
        snap.forEach((d) => {
          const data = d.data() as PlayerProfile;
          if (!isAiUid(data.uid)) return;
          list.push({
            ...data,
            displayName: aiDisplayName(data.uid, langRef.current, data.displayName),
            lang: langRef.current,
          });
        });
        if (list.length === 0) return;
        const merged = list.map((commander) => {
          const local = aiCommandersRef.current.find((item) => item.uid === commander.uid);
          if (!local) return commander;
          return {
            ...commander,
            attackCharges: local.attackCharges,
            attackCooldownUntil: local.attackCooldownUntil,
          };
        });
        aiCommandersRef.current = merged;
        setAiCommanders(merged);
      },
      (err) => {
        console.warn('AI commanders listener warning:', err.message);
      }
    );

    const unsubPlayers = onSnapshot(
      query(collection(db, 'players'), where('visibility', '==', 'public'), limit(50)),
      (snap) => {
        const list: PlayerProfile[] = [];
        snap.forEach((d) => list.push(d.data() as PlayerProfile));
        playersReadyRef.current = true;
        allPlayersRef.current = list;
        setAllPlayers(list);
      },
      (err) => {
        playersReadyRef.current = true;
        console.warn('Players listener warning:', err.message);
      }
    );

    const unsubAlliances = onSnapshot(
      query(collection(db, 'alliances'), where('visibility', '==', 'public'), limit(40)),
      (snap) => {
        const list: Alliance[] = [];
        snap.forEach((d) => list.push(d.data() as Alliance));
        setAlliances(list);
      },
      (err) => {
        console.warn('Alliances listener warning:', err.message);
      }
    );

    const applyCampaignSnap = (snap: { forEach: (fn: (d: { data: () => unknown }) => void) => void }) => {
      const list: JointCampaign[] = [];
      snap.forEach((d) => list.push(d.data() as JointCampaign));
      list.sort((a, b) => b.rallyEndsAt - a.rallyEndsAt);
      setCampaigns(list);
    };
    let campaignsClosed = false;
    let unsubCampaigns = () => {};
    unsubCampaigns = onSnapshot(
      query(
        collection(db, 'campaigns'),
        where('visibility', '==', 'public'),
        where('status', '==', 'rallying'),
        orderBy('rallyEndsAt', 'desc'),
        limit(30)
      ),
      applyCampaignSnap,
      (err) => {
        console.warn('Campaigns listener warning:', err.message);
        if (campaignsClosed) return;
        unsubCampaigns = onSnapshot(
          query(collection(db, 'campaigns'), where('visibility', '==', 'public'), limit(80)),
          applyCampaignSnap,
          (fallbackErr) => {
            console.warn('Campaigns fallback listener warning:', fallbackErr.message);
          }
        );
      }
    );

    const applyReportSnap = (snap: { forEach: (fn: (d: { data: () => unknown }) => void) => void }) => {
      const list: BattleReport[] = [];
      snap.forEach((d) => list.push(d.data() as BattleReport));
      setReports((prev) => {
        const cloudIds = new Set(list.map((item) => item.id).filter(Boolean));
        const pending: BattleReport[] = [];
        const pendingIds = new Set<string>();
        for (const item of [...pendingAiReportsRef.current, ...prev]) {
          if (!item?.id || cloudIds.has(item.id) || pendingIds.has(item.id)) continue;
          const aiReport = item.id.startsWith('ai_') || isAiUid(item.attackerUid || '');
          if (!aiReport && !item.id.startsWith('rep_')) continue;
          pendingIds.add(item.id);
          pending.push(item);
        }
        pendingAiReportsRef.current = pending.filter(
          (item) => item.id.startsWith('ai_') || isAiUid(item.attackerUid || '')
        );
        const merged = [...pending, ...list];
        merged.sort((a, b) => reportTimeMs(b) - reportTimeMs(a));
        return merged.slice(0, 40);
      });
    };
    let reportsClosed = false;
    let unsubReports = () => {};
    unsubReports = onSnapshot(
      query(
        collection(db, 'battle_reports'),
        where('visibility', '==', 'public'),
        orderBy('createdAt', 'desc'),
        limit(40)
      ),
      applyReportSnap,
      (err) => {
        console.warn('Reports listener warning:', err.message);
        if (reportsClosed) return;
        unsubReports = onSnapshot(
          query(collection(db, 'battle_reports'), where('visibility', '==', 'public'), limit(40)),
          applyReportSnap,
          (fallbackErr) => {
            console.warn('Reports fallback listener warning:', fallbackErr.message);
          }
        );
      }
    );

    return () => {
      unsubTerritories();
      unsubAiCommanders();
      unsubPlayers();
      unsubAlliances();
      campaignsClosed = true;
      unsubCampaigns();
      reportsClosed = true;
      unsubReports();
    };
  }, [authReady, authUser]);

  useEffect(() => {
    if (!authUser || needsSetup) return;
    const rallying = campaigns.filter((camp) => camp.status === 'rallying');
    if (rallying.length === 0) return;
    let cancelled = false;
    void Promise.all(
      rallying.map(async (camp) => {
        try {
          const snap = await getDoc(doc(db, 'campaigns', camp.id, 'pledges', authUser.uid));
          return snap.exists() ? camp.id : null;
        } catch {
          return null;
        }
      })
    ).then((ids) => {
      if (cancelled) return;
      const found = ids.filter((id): id is string => Boolean(id));
      if (found.length === 0) return;
      setPledgedCampaignIds((prev) => Array.from(new Set([...prev, ...found])));
    });
    return () => {
      cancelled = true;
    };
  }, [authUser, needsSetup, campaigns]);

  useEffect(() => {
    if (!authUser || needsSetup || !player.allianceId) return;
    const expired = campaigns.filter(
      (camp) =>
        camp.status === 'rallying' &&
        camp.allianceId === player.allianceId &&
        Date.now() >= campaignClosesAt(camp) &&
        !expiredCampaignIdsRef.current.has(camp.id)
    );
    if (expired.length === 0) return;
    for (const camp of expired) expiredCampaignIdsRef.current.add(camp.id);
    setCampaigns((prev) =>
      prev.map((camp) => (expired.some((item) => item.id === camp.id) ? { ...camp, status: 'cancelled' } : camp))
    );
    for (const camp of expired) {
      void updateDoc(doc(db, 'campaigns', camp.id), {
        status: 'cancelled',
        rallyPower: camp.rallyPower,
        participantCount: camp.participantCount,
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        expiredCampaignIdsRef.current.delete(camp.id);
        console.warn('Campaign expiry warning:', err);
      });
    }
  }, [authUser, needsSetup, player.allianceId, campaigns, nowMs]);

  // Resource rates derived from controlled territories & buildings
  const rates = useMemo(
    () => computePlayerRates(player, territories, TERRITORY_META_MAP),
    [player, territories]
  );
  ratesRef.current = rates;

  useEffect(() => {
    if (!authUser || needsSetup || incomeCatchUpDoneRef.current) return;
    incomeCatchUpDoneRef.current = true;
    setPlayer((prev) => applyElapsedResources(prev, ratesRef.current, Date.now()));
  }, [authUser, needsSetup, territories]);

  // 1-second local UI clock + passive resource income ticker.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (authUserRef.current && !needsSetupRef.current && !incomeCatchUpDoneRef.current) return;
      resourceTickRef.current = true;
      setPlayer((prev) => {
        const charged = applyAttackChargeRegen(prev, now);
        return {
          ...charged,
          gold: Math.min(9999999, charged.gold + rates.goldPerMin / 60),
          steel: Math.min(9999999, charged.steel + rates.steelPerMin / 60),
          supply: Math.min(9999999, charged.supply + rates.supplyPerMin / 60),
          lastResourceTick: now,
        };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rates.goldPerMin, rates.steelPerMin, rates.supplyPerMin]);

  // Helper: sync player document to Firestore when authenticated
  const syncPlayerToCloud = useCallback(
    async (nextPlayer: PlayerProfile, isCreate = false) => {
      if (!authUser || !sessionHeldRef.current) return;
      const ref = doc(db, 'players', authUser.uid);
      const payload = {
        uid: authUser.uid,
        displayName: nextPlayer.displayName.slice(0, 32),
        faction: nextPlayer.faction,
        allianceId: nextPlayer.allianceId,
        allianceTag: nextPlayer.allianceTag,
        gold: Math.floor(nextPlayer.gold),
        steel: Math.floor(nextPlayer.steel),
        supply: Math.floor(nextPlayer.supply),
        gems: Math.floor(nextPlayer.gems),
        speedups: Math.floor(nextPlayer.speedups),
        infantry: Math.floor(nextPlayer.infantry),
        armored: Math.floor(nextPlayer.armored),
        specOps: Math.floor(nextPlayer.specOps),
        missiles: Math.floor(nextPlayer.missiles),
        stealthWings: Math.floor(nextPlayer.stealthWings),
        power: Math.floor(nextPlayer.power),
        captures: Math.floor(nextPlayer.captures),
        attackCharges: readAttackCharges(nextPlayer),
        attackCooldownUntil: Math.floor(nextPlayer.attackCooldownUntil),
        lastResourceTick:
          typeof nextPlayer.lastResourceTick === 'number' ? nextPlayer.lastResourceTick : Date.now(),
        lang: nextPlayer.lang,
        visibility: 'public' as const,
      };
      try {
        if (isCreate) {
          await setDoc(ref, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(ref, {
            displayName: payload.displayName,
            faction: payload.faction,
            allianceId: payload.allianceId,
            allianceTag: payload.allianceTag,
            gold: payload.gold,
            steel: payload.steel,
            supply: payload.supply,
            gems: payload.gems,
            speedups: payload.speedups,
            infantry: payload.infantry,
            armored: payload.armored,
            specOps: payload.specOps,
            missiles: payload.missiles,
            stealthWings: payload.stealthWings,
            power: payload.power,
            captures: payload.captures,
            attackCharges: payload.attackCharges,
            attackCooldownUntil: payload.attackCooldownUntil,
            lastResourceTick: payload.lastResourceTick,
            lang: payload.lang,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        // Live rules may still reject the new attackCharges field until they are deployed.
        try {
          if (isCreate) {
            const legacyPayload = { ...payload };
            delete (legacyPayload as { attackCharges?: number }).attackCharges;
            await setDoc(ref, {
              ...legacyPayload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(ref, {
              displayName: payload.displayName,
              faction: payload.faction,
              allianceId: payload.allianceId,
              allianceTag: payload.allianceTag,
              gold: payload.gold,
              steel: payload.steel,
              supply: payload.supply,
              gems: payload.gems,
              speedups: payload.speedups,
              infantry: payload.infantry,
              armored: payload.armored,
              specOps: payload.specOps,
              missiles: payload.missiles,
              stealthWings: payload.stealthWings,
              power: payload.power,
              captures: payload.captures,
              attackCooldownUntil: payload.attackCooldownUntil,
              lastResourceTick: payload.lastResourceTick,
              lang: payload.lang,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (retryErr) {
          handleFirestoreError(retryErr, isCreate ? OperationType.CREATE : OperationType.UPDATE, `players/${authUser.uid}`);
        }
      }
    },
    [authUser]
  );

  useEffect(() => {
    if (!authReady || !authUser || needsSetup) return;
    const savePlayer = () => {
      if (!incomeCatchUpDoneRef.current) return;
      void syncPlayerToCloud(playerRef.current);
    };
    const timer = window.setInterval(savePlayer, 20000);
    const onHide = () => {
      if (document.visibilityState === 'hidden') savePlayer();
    };
    window.addEventListener('pagehide', savePlayer);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      savePlayer();
      window.clearInterval(timer);
      window.removeEventListener('pagehide', savePlayer);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [authReady, authUser, needsSetup, syncPlayerToCloud]);

  const plague = plagueWindow(nowMs);
  const plagueFighting = plague.active && !plagueDefeated;
  plagueDefeatedRef.current = plagueDefeated;

  useEffect(() => {
    const local = readLocalPlagueBoss(plague.id);
    setPlagueHp(local.hp);
    setPlagueDefeated(local.defeated);
    plagueCloudDeniedRef.current = false;
    if (!plague.active || !authUser) return;
    const ref = doc(db, 'plague_boss', plague.id);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        plagueCloudDeniedRef.current = false;
        if (!snap.exists()) {
          const fresh = { eventId: plague.id, hp: PLAGUE_ALIEN_HP, defeated: false };
          setPlagueHp(fresh.hp);
          setPlagueDefeated(false);
          writeLocalPlagueBoss(fresh);
          return;
        }
        const data = snap.data() as { hp?: number; defeated?: boolean };
        if (typeof data.hp !== 'number') return;
        const hp = Math.max(0, Math.min(PLAGUE_ALIEN_HP, Math.floor(data.hp)));
        const defeated = data.defeated === true || hp <= 0;
        setPlagueHp(hp);
        setPlagueDefeated(defeated);
        writeLocalPlagueBoss({ eventId: plague.id, hp, defeated });
      },
      () => {
        plagueCloudDeniedRef.current = true;
      }
    );
    return unsub;
  }, [authUser, plague.active, plague.id]);

  useEffect(() => {
    if (!plagueFighting) {
      setPlagueOpen(false);
      return;
    }
    setPlagueHits(readPlagueHits(plague.id));
    if (plagueOpenedIdRef.current !== plague.id && authUser && !needsSetup) {
      plagueOpenedIdRef.current = plague.id;
      setPlagueOpen(true);
      setPlagueReward('');
    }
  }, [plagueFighting, plague.id, authUser, needsSetup]);

  const applyPlagueDamage = async (
    eventId: string
  ): Promise<{ hp: number; defeated: boolean } | 'defeated' | 'failed'> => {
    if (!authUser || !sessionHeldRef.current) return 'failed';
    const ref = doc(db, 'plague_boss', eventId);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const result = await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) {
            const hp = PLAGUE_ALIEN_HP - PLAGUE_HIT_DAMAGE;
            tx.set(ref, {
              eventId,
              hp,
              maxHp: PLAGUE_ALIEN_HP,
              defeated: false,
              visibility: 'public',
              updatedAt: serverTimestamp(),
            });
            return { hp, defeated: false };
          }
          const data = snap.data() as { hp?: number; defeated?: boolean };
          const currentHp = typeof data.hp === 'number' ? Math.floor(data.hp) : PLAGUE_ALIEN_HP;
          if (data.defeated === true || currentHp <= 0) return 'defeated' as const;
          const hp = Math.max(0, currentHp - PLAGUE_HIT_DAMAGE);
          const defeated = hp <= 0;
          tx.update(ref, {
            hp,
            defeated,
            updatedAt: serverTimestamp(),
          });
          return { hp, defeated };
        });
        plagueCloudDeniedRef.current = false;
        if (result === 'defeated') {
          const cleared = { eventId, hp: 0, defeated: true };
          writeLocalPlagueBoss(cleared);
          setPlagueHp(0);
          setPlagueDefeated(true);
          return 'defeated';
        }
        writeLocalPlagueBoss({ eventId, hp: result.hp, defeated: result.defeated });
        return result;
      } catch {
        if (attempt === 2) plagueCloudDeniedRef.current = true;
      }
    }
    return 'failed';
  };

  const handlePlagueHit = () => {
    const now = Date.now();
    const windowNow = plagueWindow(now);
    if (!windowNow.active || plagueDefeatedRef.current) return;
    if (now - plagueHitAtRef.current < 350) return;
    const currentPlayer = playerRef.current;
    if (currentPlayer.supply < PLAGUE_HIT_SUPPLY) {
      showToast(t(lang, 'toastNotEnoughRes'), 'warn');
      return;
    }
    plagueHitAtRef.current = now;
    void (async () => {
      const damaged = await applyPlagueDamage(windowNow.id);
      if (damaged === 'failed') {
        showToast(
          lang === 'zh-TW' ? '異形血量暫時無法同步，這次打擊沒有生效' : '异形血量暂时无法同步，这次打击没有生效',
          'warn'
        );
        return;
      }
      if (damaged === 'defeated') {
        showToast(lang === 'zh-TW' ? '異形已被擊退' : '异形已被击退', 'warn');
        return;
      }
      const currentHits = readPlagueHits(windowNow.id);
      const nextHits = currentHits + 1;
    const reward = plagueHitReward(nextHits);
    const nextPlayer: PlayerProfile = {
      ...currentPlayer,
      supply: Math.max(0, currentPlayer.supply - PLAGUE_HIT_SUPPLY) + reward.supply,
      gold: currentPlayer.gold + reward.gold,
      steel: currentPlayer.steel + reward.steel,
    };
    writePlagueHits(windowNow.id, nextHits);
    playerRef.current = nextPlayer;
    setPlayer(nextPlayer);
    setPlagueHits(nextHits);
      setPlagueHp(damaged.hp);
      setPlagueDefeated(damaged.defeated);
      setPlagueReward(
        lang === 'zh-TW'
          ? `第 ${nextHits} 次打擊：異形血量 ${damaged.hp}/${PLAGUE_ALIEN_HP}，軍費 +${reward.gold}、鋼鐵 +${reward.steel}、糧餉 +${reward.supply}`
          : `第 ${nextHits} 次打击：异形血量 ${damaged.hp}/${PLAGUE_ALIEN_HP}，军费 +${reward.gold}、钢铁 +${reward.steel}、粮饷 +${reward.supply}`
      );
      void syncPlayerToCloud(nextPlayer);
      if (damaged.defeated) {
        showToast(lang === 'zh-TW' ? '異形已被擊退，各地控制度恢復正常' : '异形已被击退，各地控制度恢复正常', 'success');
      }
    })();
  };

  // Helper: sync territory document (creates if sparse overlay doesn't exist yet, else updates action-scoped keys)
  const syncTerritoryToCloud = useCallback(
    async (
      nextTerritory: TerritoryState,
      action: 'combat' | 'capture' | 'garrison' | 'building'
    ) => {
      if (!authUser || !sessionHeldRef.current) return;
      const ref = doc(db, 'territories', nextTerritory.id);
      const combatUpdate = {
        faction: nextTerritory.faction,
        ownerUid: nextTerritory.ownerUid,
        ownerName: nextTerritory.ownerName,
        allianceId: nextTerritory.allianceId,
        allianceTag: nextTerritory.allianceTag,
        controlHp: Math.floor(nextTerritory.controlHp),
        garrisonPower: Math.floor(nextTerritory.garrisonPower),
        garrisonCount: Math.floor(nextTerritory.garrisonCount),
        garrisonOwnerUid: nextTerritory.garrisonOwnerUid,
        garrisonOwnerName: nextTerritory.garrisonOwnerName,
        updatedAt: serverTimestamp(),
      };
      const actionUpdate =
        action === 'combat'
          ? combatUpdate
          : action === 'capture'
            ? {
                ...combatUpdate,
                maxHp: Math.floor(nextTerritory.maxHp),
                bFinanceLv: readBuildingLevel(nextTerritory.bFinanceLv, 1),
                bFoundryLv: readBuildingLevel(nextTerritory.bFoundryLv, 1),
                bDepotLv: readBuildingLevel(nextTerritory.bDepotLv, 1),
                bFortressLv: readBuildingLevel(nextTerritory.bFortressLv, 1),
                buildingType: '' as const,
                buildingCompletesAt: 0,
              }
          : action === 'garrison'
            ? {
                garrisonPower: Math.floor(nextTerritory.garrisonPower),
                garrisonCount: Math.floor(nextTerritory.garrisonCount),
                garrisonOwnerUid: nextTerritory.garrisonOwnerUid,
                garrisonOwnerName: nextTerritory.garrisonOwnerName,
                updatedAt: serverTimestamp(),
              }
            : {
                maxHp: Math.floor(nextTerritory.maxHp),
                controlHp: Math.floor(nextTerritory.controlHp),
                bFinanceLv: readBuildingLevel(nextTerritory.bFinanceLv, nextTerritory.bFinanceLv || 1),
                bFoundryLv: readBuildingLevel(nextTerritory.bFoundryLv, nextTerritory.bFoundryLv || 1),
                bDepotLv: readBuildingLevel(nextTerritory.bDepotLv, nextTerritory.bDepotLv || 1),
                bFortressLv: readBuildingLevel(nextTerritory.bFortressLv, nextTerritory.bFortressLv || 1),
                buildingType: nextTerritory.buildingType || '',
                buildingCompletesAt: Math.floor(nextTerritory.buildingCompletesAt || 0),
                updatedAt: serverTimestamp(),
              };

      const createTerritory = () => setDoc(ref, territoryCloudDocument(nextTerritory));

      try {
        let exists: boolean | null = null;
        try {
          const snap = await getDoc(ref);
          exists = snap.exists();
        } catch {
          // Rules that read resource.data deny reads of a document that does not exist yet.
          exists = null;
        }

        const writeUpdate = async () => {
          try {
            await updateDoc(ref, actionUpdate);
          } catch (err) {
            // Live rules may still reject building fields on capture until the new rules are deployed.
            if (action !== 'capture') throw err;
            await updateDoc(ref, combatUpdate);
          }
        };

        if (exists === false) {
          await createTerritory();
        } else if (exists === true) {
          await writeUpdate();
        } else {
          try {
            await writeUpdate();
          } catch {
            await createTerritory();
          }
        }
      } catch (err) {
        console.error('Failed saving territory:', nextTerritory.id, err);
        showToast(
          langRef.current === 'zh-TW'
            ? '戰場進度未能同步，重新整理後建設等級可能回到原狀'
            : '战场进度未能同步，重新整理后建设等级可能回到原状',
          'warn'
        );
      }
    },
    [authUser, showToast]
  );

  const commitCloudCombat = useCallback(
    async (
      territoryId: string,
      damage: number,
      captureTemplate: TerritoryState
    ): Promise<TerritoryState | null> => {
      const ref = doc(db, 'territories', territoryId);
      return runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return null;
        const cloud = snap.data() as TerritoryState;
        if (cloud.faction === captureTemplate.faction && cloud.ownerUid === captureTemplate.ownerUid && damage <= 0) {
          return cloud;
        }
        const nextHp = Math.max(0, Math.floor(cloud.controlHp) - damage);
        const captured = nextHp <= 0;
        const update = captured
          ? {
              faction: captureTemplate.faction,
              ownerUid: captureTemplate.ownerUid,
              ownerName: captureTemplate.ownerName,
              allianceId: captureTemplate.allianceId,
              allianceTag: captureTemplate.allianceTag,
              controlHp: Math.floor(captureTemplate.controlHp),
              maxHp: Math.floor(captureTemplate.maxHp),
              garrisonPower: Math.floor(captureTemplate.garrisonPower),
              garrisonCount: Math.floor(captureTemplate.garrisonCount),
              garrisonOwnerUid: captureTemplate.garrisonOwnerUid,
              garrisonOwnerName: captureTemplate.garrisonOwnerName,
              bFinanceLv: captureTemplate.bFinanceLv,
              bFoundryLv: captureTemplate.bFoundryLv,
              bDepotLv: captureTemplate.bDepotLv,
              bFortressLv: captureTemplate.bFortressLv,
              buildingType: '',
              buildingCompletesAt: 0,
              updatedAt: serverTimestamp(),
            }
          : {
              faction: cloud.faction,
              ownerUid: cloud.ownerUid,
              ownerName: cloud.ownerName,
              allianceId: cloud.allianceId,
              allianceTag: cloud.allianceTag,
              controlHp: nextHp,
              garrisonPower: Math.max(0, Math.floor(cloud.garrisonPower) - Math.round(damage * 0.2)),
              garrisonCount: Math.max(0, Math.floor(cloud.garrisonCount) - Math.ceil(damage / 45)),
              garrisonOwnerUid: cloud.garrisonOwnerUid,
              garrisonOwnerName: cloud.garrisonOwnerName,
              updatedAt: serverTimestamp(),
            };
        tx.update(ref, update);
        return {
          ...cloud,
          ...update,
          id: territoryId,
          buildingType: captured ? '' : cloud.buildingType,
          updatedAt: Date.now(),
        };
      });
    },
    []
  );

  const restoreWorldAfterPlague = useCallback(() => {
    if (!plague.active || plagueRestoredIdRef.current === plague.id) return;
    plagueRestoredIdRef.current = plague.id;
    const current = territoriesRef.current;
    const next = { ...current };
    const touched: TerritoryState[] = [];
    for (const state of Object.values(current)) {
      if (state.controlHp >= state.maxHp) continue;
      const restored = { ...state, controlHp: state.maxHp };
      next[state.id] = restored;
      touched.push(restored);
    }
    if (touched.length === 0) return;
    territoriesRef.current = next;
    setTerritories(next);
    for (const territory of touched) {
      void syncTerritoryToCloud(territory, 'combat');
    }
  }, [plague.active, plague.id, syncTerritoryToCloud]);

  useEffect(() => {
    if (!plagueDefeated) return;
    setPlagueOpen(false);
    restoreWorldAfterPlague();
  }, [plagueDefeated, restoreWorldAfterPlague]);

  // During a shared plague window, one signed-in commander lowers control on infected regions.
  useEffect(() => {
    const timer = window.setInterval(() => {
      const windowNow = plagueWindow(Date.now());
      if (!windowNow.active || plagueDefeatedRef.current) return;
      if (!authUserRef.current || needsSetupRef.current || !playersReadyRef.current || !sessionHeldRef.current) return;
      const uid = authUserRef.current.uid;
      const leaderUid = pickActivePlayerLeader(uid, allPlayersRef.current, Date.now(), (value) =>
        readTimeMs(value as TerritoryState['updatedAt'])
      );
      if (leaderUid !== uid) return;

      const current = territoriesRef.current;
      const ids = Object.keys(current).sort();
      if (ids.length === 0) return;
      const next = { ...current };
      const touched: TerritoryState[] = [];
      const start = Math.floor(Date.now() / 120000) % ids.length;
      const state = current[ids[start]];
      const floor = Math.max(1, Math.round(state.maxHp * PLAGUE_INFECTION_FLOOR));
      if (state.controlHp <= floor) return;
      const damaged = { ...state, controlHp: Math.max(floor, state.controlHp - 2) };
      next[state.id] = damaged;
      touched.push(damaged);
      territoriesRef.current = next;
      setTerritories(next);
      for (const territory of touched) {
        void syncTerritoryToCloud(territory, 'combat');
      }
    }, 120000);
    return () => window.clearInterval(timer);
  }, [syncTerritoryToCloud]);

  // Helper: append battle report locally and to Firestore
  const pushBattleReport = useCallback(
    async (report: Omit<BattleReport, 'id' | 'visibility' | 'createdAt'>) => {
      const id = makeId('rep');
      const localRep: BattleReport = {
        ...report,
        id,
        visibility: 'public',
        createdAt: Date.now(),
      };
      setReports((prev) => [localRep, ...prev.slice(0, 39)]);
      if (!authUser) return;
      try {
        await setDoc(doc(db, 'battle_reports', id), {
          ...report,
          id,
          attackerUid: authUser.uid,
          visibility: 'public',
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `battle_reports/${id}`);
      }
    },
    [authUser]
  );

  // Trigger map strike animation (or inland frontline unlock shockwave)
  const triggerStrikeFx = useCallback(
    (
      territoryId: string,
      faction: Faction,
      damage: number,
      captured: boolean,
      isCampaign = false,
      isUnlock = false,
      launchFromId?: string
    ) => {
      const meta = TERRITORY_META_MAP[territoryId];
      if (!meta) return;
      const originMeta = launchFromId
        ? TERRITORY_META_MAP[launchFromId]
        : TERRITORY_META_MAP[faction === 'TW' ? 'tw_taipei' : 'cn_fujian'];
      const fxId = makeId('fx');
      setStrikes((prev) => [
        ...prev,
        {
          id: fxId,
          fromLonLat: !isUnlock && originMeta ? originMeta.center : undefined,
          toLonLat: meta.center,
          faction,
          damage,
          captured,
          isCampaign,
          isUnlock,
        },
      ]);
      window.setTimeout(() => {
        setStrikes((prev) => prev.filter((item) => item.id !== fxId));
      }, isUnlock ? 1600 : 1100);
    },
    []
  );

  // Detect any inland China provinces newly unlocked (dark -> red) by frontline capture
  const announceNewlyUnlocked = useCallback(
    (prevMap: Record<string, TerritoryState>, nextMap: Record<string, TerritoryState>) => {
      const newlyUnlocked = TERRITORIES.filter(
        (m) => m.inlandLocked && !isTerritoryUnlocked(m.id, prevMap) && isTerritoryUnlocked(m.id, nextMap)
      );
      if (newlyUnlocked.length === 0) return;
      for (const m of newlyUnlocked) {
        triggerStrikeFx(m.id, 'CN', 0, false, false, true);
      }
      const names = newlyUnlocked.map((m) => (lang === 'zh-TW' ? m.nameTw : m.nameCn));
      window.setTimeout(() => {
        showToast(`${t(lang, 'toastInlandUnlocked')}：${names.join('、')}`, 'success');
      }, 450);
    },
    [lang, showToast, triggerStrikeFx]
  );

  // Both factions field AI commanders that attack, capture, and shore up damaged regions.
  // One signed-in client claims each shared tick so every player sees the same battlefield.
  useEffect(() => {
    const warnAiSync = () => {
      if (aiSyncWarnedRef.current) return;
      aiSyncWarnedRef.current = true;
      showToast(
        langRef.current === 'zh-TW'
          ? '共用時鐘暫時無法使用，改由一位指揮官同步推進戰況'
          : '共用时钟暂时无法使用，改由一位指挥官同步推进战况',
        'warn'
      );
    };

    const claimSharedAiTick = async (uid: string): Promise<'claimed' | 'wait' | 'denied'> => {
      const ref = doc(db, 'world_clock', 'ai');
      try {
        const claimed = await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) {
            tx.set(ref, {
              lastTickAt: serverTimestamp(),
              tickBy: uid,
              visibility: 'public',
            });
            return true;
          }
          const last = readTimeMs(snap.data().lastTickAt);
          if (Date.now() - last < 6000) return false;
          tx.update(ref, {
            lastTickAt: serverTimestamp(),
            tickBy: uid,
          });
          return true;
        });
        return claimed ? 'claimed' : 'wait';
      } catch (err) {
        console.warn('Shared AI tick claim failed:', err);
        return 'denied';
      }
    };

    const persistAiWave = async (
      commanders: PlayerProfile[],
      territories: Record<string, TerritoryState>,
      previousTerritories: Record<string, TerritoryState>,
      touchedIds: string[],
      reportsToWrite: BattleReport[]
    ) => {
      const batch = writeBatch(db);
      for (const commander of commanders) {
        batch.set(doc(db, 'ai_commanders', commander.uid), {
          uid: commander.uid,
          displayName: commander.displayName,
          faction: commander.faction,
          allianceId: '',
          allianceTag: '',
          gold: Math.floor(commander.gold),
          steel: Math.floor(commander.steel),
          supply: Math.floor(commander.supply),
          gems: 0,
          speedups: 0,
          infantry: Math.floor(commander.infantry),
          armored: Math.floor(commander.armored),
          specOps: Math.floor(commander.specOps),
          missiles: Math.floor(commander.missiles),
          stealthWings: Math.floor(commander.stealthWings),
          power: Math.floor(commander.power),
          captures: Math.floor(commander.captures),
          attackCooldownUntil: Math.floor(commander.attackCooldownUntil),
          lastResourceTick: Math.floor(commander.lastResourceTick),
          lang: commander.lang,
          visibility: 'public',
          updatedAt: serverTimestamp(),
        });
      }
      try {
        await batch.commit();
      } catch (err) {
        // Commander docs may be closed on the live database.
        // Reports and territory writes still have to land on their own.
        console.warn('Shared AI commander sync failed:', err);
      }
      await Promise.all(
        reportsToWrite.map(async (report) => {
          const writeAiReport = (attackerUid: string) =>
            setDoc(doc(db, 'battle_reports', report.id), {
              id: report.id,
              type: report.type,
              territoryId: report.territoryId,
              territoryNameTw: report.territoryNameTw,
              territoryNameCn: report.territoryNameCn,
              attackerUid,
              attackerName: report.attackerName,
              attackerFaction: report.attackerFaction,
              allianceTag: report.allianceTag,
              defenderFaction: report.defenderFaction,
              damage: report.damage,
              remainingHp: report.remainingHp,
              captured: report.captured,
              visibility: 'public',
              createdAt: serverTimestamp(),
            });
          const syncUid = authUserRef.current?.uid;
          // Live rules accept AI uids only for attack and capture reports.
          const firstUid =
            report.type === 'defense' && isAiUid(report.attackerUid) && syncUid ? syncUid : report.attackerUid;
          try {
            await writeAiReport(firstUid);
          } catch (err) {
            console.warn('Shared AI report sync failed:', report.id, err);
            if (!syncUid || firstUid === syncUid) return;
            try {
              // Live rules may still require the signed-in uid on battle reports.
              await writeAiReport(syncUid);
            } catch (retryErr) {
              console.warn('Shared AI report fallback sync failed:', report.id, retryErr);
            }
          }
        })
      );
      let territoryWriteFailed = false;
      await Promise.all(
        touchedIds.map(async (id) => {
          const nextTerritory = territories[id];
          const previousTerritory = previousTerritories[id];
          if (!nextTerritory || !previousTerritory) return;
          const ref = doc(db, 'territories', id);
          const captured = reportsToWrite.some((report) => report.territoryId === id && report.captured);
          const damage = Math.max(0, Math.floor(previousTerritory.controlHp) - Math.floor(nextTerritory.controlHp));
          if (damage > 0 || captured) {
            try {
              const committed = await commitCloudCombat(id, damage, nextTerritory);
              if (committed) {
                const merged = {
                  ...committed,
                  ...(captured
                    ? { garrisonPlayerCount: 0, garrisonPlayerPower: 0 }
                    : garrisonLoss(previousTerritory, committed.garrisonCount)),
                };
                territoriesRef.current = { ...territoriesRef.current, [id]: merged };
                setTerritories(territoriesRef.current);
                return;
              }
            } catch (err) {
              console.warn('Shared AI combat transaction failed:', id, err);
            }
          }
          const combatUpdate = {
            faction: nextTerritory.faction,
            ownerUid: nextTerritory.ownerUid,
            ownerName: nextTerritory.ownerName,
            allianceId: nextTerritory.allianceId,
            allianceTag: nextTerritory.allianceTag,
            controlHp: Math.floor(nextTerritory.controlHp),
            garrisonPower: Math.floor(nextTerritory.garrisonPower),
            garrisonCount: Math.floor(nextTerritory.garrisonCount),
            garrisonOwnerUid: nextTerritory.garrisonOwnerUid,
            garrisonOwnerName: nextTerritory.garrisonOwnerName,
            updatedAt: serverTimestamp(),
          };
          const captureUpdate = captured
            ? {
                ...combatUpdate,
                maxHp: Math.floor(nextTerritory.maxHp),
                bFinanceLv: nextTerritory.bFinanceLv,
                bFoundryLv: nextTerritory.bFoundryLv,
                bDepotLv: nextTerritory.bDepotLv,
                bFortressLv: nextTerritory.bFortressLv,
                buildingType: '',
                buildingCompletesAt: 0,
              }
            : combatUpdate;
          try {
            await updateDoc(ref, captureUpdate);
          } catch {
            try {
              if (!captured) throw new Error('combat update failed');
              await updateDoc(ref, combatUpdate);
            } catch {
              try {
                await setDoc(ref, territoryCloudDocument(nextTerritory));
              } catch (err) {
                territoryWriteFailed = true;
                console.warn('Shared AI territory sync failed:', id, err);
              }
            }
          }
        })
      );
      if (territoryWriteFailed) {
        throw new Error('Shared AI territory sync failed');
      }
    };

    const timer = window.setInterval(() => {
      void (async () => {
        if (needsSetupRef.current || !authUserRef.current || !playersReadyRef.current || !sessionHeldRef.current) return;
        const uid = authUserRef.current.uid;
        if (aiCloudEnabledRef.current) {
          const claim = await claimSharedAiTick(uid);
          if (claim === 'wait') return;
          if (claim === 'denied') {
            aiCloudEnabledRef.current = false;
            warnAiSync();
          }
        }
        if (!aiCloudEnabledRef.current) {
          const leaderUid = pickActivePlayerLeader(uid, allPlayersRef.current, Date.now(), (value) =>
            readTimeMs(value as TerritoryState['updatedAt'])
          );
          if (leaderUid !== uid) return;
        }

        const now = Date.now();
        const currentLang = langRef.current;
        const result = runAiWave(
          aiCommandersRef.current,
          territoriesRef.current,
          currentLang,
          playerRef.current.uid,
          now,
          () => makeId('ai')
        );
        const commandersChanged = result.commanders.some((commander) => {
          const prev = aiCommandersRef.current.find((item) => item.uid === commander.uid);
          return (
            !prev ||
            prev.attackCooldownUntil !== commander.attackCooldownUntil ||
            prev.captures !== commander.captures
          );
        });
        if (result.touchedIds.length === 0 && result.reports.length === 0 && !commandersChanged) return;

        const previousTerritories = territoriesRef.current;
        const previousCommanders = aiCommandersRef.current;
        const previousReports = reportsRef.current;
        const previousPendingReports = pendingAiReportsRef.current;
        aiCommandersRef.current = result.commanders;
        territoriesRef.current = result.territories;
        aiCommandersTouchedAtRef.current = now;

        setAiCommanders(result.commanders);
        setTerritories(result.territories);
        if (result.reports.length > 0) {
          const known = new Set(pendingAiReportsRef.current.map((item) => item.id));
          pendingAiReportsRef.current = [
            ...result.reports.filter((item) => !known.has(item.id)),
            ...pendingAiReportsRef.current,
          ].slice(0, 40);
          setReports((prev) => {
            const merged = [...result.reports, ...prev];
            merged.sort((a, b) => reportTimeMs(b) - reportTimeMs(a));
            return merged.slice(0, 40);
          });
        }
        for (const strike of result.strikes) {
          triggerStrikeFx(
            strike.territoryId,
            strike.faction,
            strike.damage,
            strike.captured,
            false,
            false,
            strike.launchFromId
          );
        }
        if (result.capturedIds.length > 0) {
          tacticalAudio.playCapture();
          announceNewlyUnlocked(previousTerritories, result.territories);
          const lostId = result.lostPlayerTerritoryIds[0];
          const capturedId = lostId ?? result.capturedIds[0];
          const meta = TERRITORY_META_MAP[capturedId];
          if (meta) {
            const regionName = currentLang === 'zh-TW' ? meta.nameTw : meta.nameCn;
            if (lostId) {
              showToast(`${t(currentLang, 'toastDefenseLost')}：${regionName}`, 'warn');
            } else {
              const captor = result.reports.find((report) => report.territoryId === capturedId && report.captured);
              const captorName = captor?.attackerName || '';
              showToast(
                currentLang === 'zh-TW'
                  ? `${captorName} 佔領 ${regionName}`
                  : `${captorName} 占领 ${regionName}`,
                'info'
              );
            }
          }
        }

        try {
          await persistAiWave(
            result.commanders,
            result.territories,
            previousTerritories,
            result.touchedIds,
            result.reports
          );
        } catch (err) {
          console.warn('Shared AI wave sync failed:', err);
          territoriesRef.current = previousTerritories;
          setTerritories(previousTerritories);
          aiCommandersRef.current = previousCommanders;
          setAiCommanders(previousCommanders);
          pendingAiReportsRef.current = previousPendingReports;
          setReports(previousReports);
          warnAiSync();
        }
      })();
    }, 6500);
    return () => window.clearInterval(timer);
  }, [announceNewlyUnlocked, showToast, triggerStrikeFx]);

  // Auto-finalize completed buildings when timer finishes
  useEffect(() => {
    for (const id of Object.keys(territories)) {
      const st = territories[id];
      if (st.buildingType && st.buildingCompletesAt > 0 && st.buildingCompletesAt <= nowMs) {
        const canFinish = st.faction === player.faction && (!st.ownerUid || st.ownerUid === player.uid);
        if (!canFinish) continue;
        const keyToken = `${id}_${st.buildingCompletesAt}`;
        if (completedBuildIdsRef.current.has(keyToken)) continue;
        completedBuildIdsRef.current.add(keyToken);

        const bType = st.buildingType as BuildingKey;
        const nextSt: TerritoryState = {
          ...st,
          bFinanceLv: bType === 'finance' ? Math.min(5, st.bFinanceLv + 1) : st.bFinanceLv,
          bFoundryLv: bType === 'foundry' ? Math.min(5, st.bFoundryLv + 1) : st.bFoundryLv,
          bDepotLv: bType === 'depot' ? Math.min(5, st.bDepotLv + 1) : st.bDepotLv,
          bFortressLv: bType === 'fortress' ? Math.min(5, st.bFortressLv + 1) : st.bFortressLv,
          maxHp:
            bType === 'fortress'
              ? Math.min(5000, st.maxHp + BUILDINGS.fortress.maxHpPerLv)
              : st.maxHp,
          controlHp:
            bType === 'fortress'
              ? Math.min(5000, st.controlHp + BUILDINGS.fortress.maxHpPerLv)
              : st.controlHp,
          buildingType: '',
          buildingCompletesAt: 0,
        };
        setTerritories((prev) => ({ ...prev, [id]: nextSt }));
        tacticalAudio.playBuild();
        if (st.faction === player.faction) {
          showToast(t(lang, 'toastBuildDone'), 'success');
          void syncTerritoryToCloud(nextSt, 'building');
        }
      }
    }
  }, [nowMs, territories, player.faction, player.uid, lang, showToast, syncTerritoryToCloud]);

  // Sign In with Google
  const handleSignIn = async () => {
    setSessionNotice('');
    if (isLineBrowser()) {
      openGameOutsideLine();
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Sign in failed:', err);
      const code =
        err && typeof err === 'object' && 'code' in err && typeof err.code === 'string' ? err.code : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
      if (code === 'auth/unauthorized-domain') {
        showToast(
          lang === 'zh-TW'
            ? '登入失敗：這個網址尚未加入 Firebase 授權網域'
            : '登录失败：这个网址尚未加入 Firebase 授权网域',
          'warn'
        );
        return;
      }
      if (code === 'auth/popup-blocked') {
        showToast(
          lang === 'zh-TW' ? '登入失敗：瀏覽器封鎖了登入視窗' : '登录失败：浏览器封锁了登录窗口',
          'warn'
        );
        return;
      }
      showToast(lang === 'zh-TW' ? '登入同步失敗，請稍後再試' : '登录同步失败，请稍后再试', 'warn');
    }
  };

  const handleSignOut = async () => {
    try {
      if (authUser) {
        try {
          await releasePlayerSession(authUser.uid, getDeviceId());
        } catch (err) {
          console.warn('Player session release failed:', err);
        }
      }
      sessionHeldRef.current = false;
      await signOut(auth);
      showToast(lang === 'zh-TW' ? '已登出，請重新同步後再進入戰場' : '已退出，请重新同步后再进入战场', 'info');
    } catch (err) {
      console.error('Sign out failed:', err);
    }
  };

  const handleCompleteSetup = async (faction: Faction, displayName: string) => {
    if (!authUser) {
      showToast(lang === 'zh-TW' ? '請先登入同步，再選擇陣營' : '请先登录同步，再选择阵营', 'warn');
      return;
    }
    const nextPlayer = makeDefaultPlayer(authUser.uid, displayName, faction, lang);
    setPlayer(nextPlayer);
    setNeedsSetup(false);
    incomeCatchUpDoneRef.current = true;
    setSelectedId(faction === 'TW' ? 'cn_fujian' : 'tw_kinmen');
    await syncPlayerToCloud(nextPlayer, true);
  };

  // ==================== COMBAT & GARRISON HANDLERS ====================

    const handleAttackTerritory = async (territoryId: string) => {
    if (!sessionHeldRef.current) return;
    const now = Date.now();
    const currentPlayer = applyAttackChargeRegen(playerRef.current, now);
    const currentTerritories = territoriesRef.current;
    const meta = TERRITORY_META_MAP[territoryId];
    const target = currentTerritories[territoryId];
    if (!meta || !target) return;

    const eligibility = getAttackEligibility(territoryId, currentPlayer.faction, currentTerritories);
    if (!eligibility.canAttack) {
      if (eligibility.reason === 'inland_locked') {
        showToast(t(lang, 'toastCannotAttackLocked'), 'warn');
      } else if (eligibility.reason === 'need_coastal_port') {
        showToast(t(lang, 'toastNeedCoastalPort'), 'warn');
      } else if (eligibility.reason === 'need_sea_range') {
        showToast(t(lang, 'toastNeedSeaRange'), 'warn');
      } else if (eligibility.reason === 'need_land_adjacency') {
        showToast(t(lang, 'toastNeedAdjacency'), 'warn');
      }
      return;
    }

    const preview = computeClickDamage(currentPlayer, target, rates.foundryAttackBonus);
    if (currentPlayer.supply < preview.supplyCost) {
      showToast(t(lang, 'toastNotEnoughRes'), 'warn');
      return;
    }

    const spentPlayer = spendAttackCharge(currentPlayer, now);
    if (!spentPlayer) {
      showToast(t(lang, 'toastNoAttackCharges'), 'warn');
      return;
    }

    const { damage, supplyCost } = computeClickDamage(spentPlayer, target, rates.foundryAttackBonus);
    if (spentPlayer.supply < supplyCost) {
      showToast(t(lang, 'toastNotEnoughRes'), 'warn');
      return;
    }

    const nextHp = Math.max(0, target.controlHp - damage);
    const captured = nextHp <= 0;

    const nextTerritory: TerritoryState = captured
      ? resetCapturedTerritory(
          {
            ...target,
            faction: spentPlayer.faction,
            ownerUid: spentPlayer.uid,
            ownerName: spentPlayer.displayName,
            allianceId: spentPlayer.allianceId,
            allianceTag: spentPlayer.allianceTag,
            garrisonPower: 35,
            garrisonCount: 10,
            garrisonOwnerUid: spentPlayer.uid,
            garrisonOwnerName: spentPlayer.displayName,
            garrisonPlayerCount: 0,
            garrisonPlayerPower: 0,
          },
          meta,
          0.65
        )
      : {
          ...target,
          controlHp: nextHp,
          garrisonPower: Math.max(0, target.garrisonPower - Math.round(damage * 0.2)),
          garrisonCount: Math.max(0, target.garrisonCount - Math.ceil(damage / 45)),
          ...garrisonLoss(target, Math.max(0, target.garrisonCount - Math.ceil(damage / 45))),
          updatedAt: now,
        };

    const nextPlayer: PlayerProfile = {
      ...spentPlayer,
      supply: Math.max(0, spentPlayer.supply - supplyCost),
      gold: spentPlayer.gold + (captured ? 180 : ATTACK_CLICK_GOLD),
      captures: spentPlayer.captures + (captured ? 1 : 0),
    };
    nextPlayer.power = computePlayerCombatPower(nextPlayer);

    const nextTerritoriesMap = { ...currentTerritories, [territoryId]: nextTerritory };
    playerRef.current = nextPlayer;
    territoriesRef.current = nextTerritoriesMap;
    setTerritories(nextTerritoriesMap);
    setPlayer(nextPlayer);

    triggerStrikeFx(
      territoryId,
      spentPlayer.faction,
      damage,
      captured,
      false,
      false,
      eligibility.launchFromId
    );
    if (captured) {
      tacticalAudio.playCapture();
      showToast(`${t(lang, 'toastCaptured')}：${lang === 'zh-TW' ? meta.nameTw : meta.nameCn}`, 'success');
      announceNewlyUnlocked(currentTerritories, nextTerritoriesMap);
    } else {
      tacticalAudio.playAttack();
      showToast(`${t(lang, 'toastAttackHit')} -${damage}`, 'info');
    }

    const shouldReport = captured || now - lastHitReportAtRef.current >= 4000;
    if (shouldReport) lastHitReportAtRef.current = now;

    let reportedTerritory = nextTerritory;
    let reportedCaptured = captured;
    if (authUser && sessionHeldRef.current) {
      try {
        const committed = await commitCloudCombat(territoryId, damage, nextTerritory);
        if (committed) {
          reportedCaptured = target.faction !== spentPlayer.faction && committed.faction === spentPlayer.faction;
          reportedTerritory = {
            ...committed,
            ...(reportedCaptured
              ? { garrisonPlayerCount: 0, garrisonPlayerPower: 0 }
              : garrisonLoss(target, committed.garrisonCount)),
          };
          territoriesRef.current = { ...territoriesRef.current, [territoryId]: reportedTerritory };
          setTerritories(territoriesRef.current);
          if (reportedCaptured !== captured) {
            const corrected: PlayerProfile = {
              ...playerRef.current,
              gold: reportedCaptured
                ? playerRef.current.gold - ATTACK_CLICK_GOLD + 180
                : playerRef.current.gold - 180 + ATTACK_CLICK_GOLD,
              captures: Math.max(0, playerRef.current.captures + (reportedCaptured ? 1 : -1)),
            };
            corrected.power = computePlayerCombatPower(corrected);
            playerRef.current = corrected;
            setPlayer(corrected);
          }
        } else {
          await syncTerritoryToCloud(nextTerritory, captured ? 'capture' : 'combat');
        }
      } catch (err) {
        console.warn('Attack combat transaction failed:', err);
        await syncTerritoryToCloud(nextTerritory, captured ? 'capture' : 'combat');
      }
    }

    await Promise.all([
      syncPlayerToCloud(playerRef.current),
      shouldReport
        ? pushBattleReport({
            type: reportedCaptured ? 'capture' : target.garrisonCount > 0 ? 'defense' : 'attack',
            territoryId,
            territoryNameTw: meta.nameTw,
            territoryNameCn: meta.nameCn,
            attackerUid: spentPlayer.uid,
            attackerName: spentPlayer.displayName,
            attackerFaction: spentPlayer.faction,
            allianceTag: spentPlayer.allianceTag,
            defenderFaction: target.faction,
            damage,
            remainingHp: reportedTerritory.controlHp,
            captured: reportedCaptured,
          })
        : Promise.resolve(),
    ]);
  };

  const handleReinforceTerritory = async (territoryId: string) => {
    const meta = TERRITORY_META_MAP[territoryId];
    const target = territories[territoryId];
    if (!meta || !target || target.faction !== player.faction) return;

    if (reinforceReadyAt > Date.now()) {
      showToast(t(lang, 'toastCooldownWait'), 'warn');
      return;
    }
    if (player.supply < 25) {
      showToast(t(lang, 'toastNotEnoughRes'), 'warn');
      return;
    }
    if (target.controlHp >= target.maxHp) {
      showToast(lang === 'zh-TW' ? '此區控制度已滿，無需再鞏固' : '此区控制度已满，无需再巩固', 'warn');
      return;
    }

    const repair = 20 + player.missiles * 4;
    const nextTerritory: TerritoryState = {
      ...target,
      controlHp: Math.min(target.maxHp, target.controlHp + repair),
    };
    const nextPlayer: PlayerProfile = {
      ...player,
      supply: Math.max(0, player.supply - 25),
    };
    setReinforceReadyAt(Date.now() + 8000);

    setTerritories((prev) => ({ ...prev, [territoryId]: nextTerritory }));
    setPlayer(nextPlayer);
    tacticalAudio.playDefense();
    showToast(
      lang === 'zh-TW' ? `防務鞏固完成 (+${repair} 控制度)` : `防务巩固完成 (+${repair} 控制度)`,
      'success'
    );

    await Promise.all([
      syncTerritoryToCloud(nextTerritory, 'combat'),
      syncPlayerToCloud(nextPlayer),
    ]);
  };

  // ==================== BUILDINGS & SPEED-UP HANDLERS ====================

  const canManageTerritory = (target: TerritoryState) =>
    target.faction === player.faction && (!target.ownerUid || target.ownerUid === player.uid);

  const claimUnownedTerritory = async (target: TerritoryState) => {
    if (target.ownerUid) return target;
    const claimed: TerritoryState = {
      ...target,
      ownerUid: player.uid,
      ownerName: player.displayName,
      allianceId: player.allianceId,
      allianceTag: player.allianceTag,
    };
    await syncTerritoryToCloud(claimed, 'combat');
    return claimed;
  };

  const handleUpgradeBuilding = async (territoryId: string, key: BuildingKey) => {
    const target = territories[territoryId];
    if (!target || !canManageTerritory(target)) {
      if (target && target.faction === player.faction) {
        showToast(t(lang, 'ownerOnlyBuild'), 'warn');
      }
      return;
    }
    if (target.buildingType && target.buildingCompletesAt > Date.now()) return;

    const lv = getBuildingLevel(target, key);
    if (lv >= BUILDINGS[key].maxLevel) return;
    const cost = getBuildingUpgradeCost(key, lv);

    if (player.gold < cost.gold || player.steel < cost.steel) {
      showToast(t(lang, 'toastNotEnoughRes'), 'warn');
      return;
    }

    const ownedTarget = await claimUnownedTerritory(target);
    const nextTerritory: TerritoryState = {
      ...ownedTarget,
      buildingType: key,
      buildingCompletesAt: Date.now() + cost.durationSec * 1000,
    };
    const nextPlayer: PlayerProfile = {
      ...player,
      gold: player.gold - cost.gold,
      steel: player.steel - cost.steel,
    };

    setTerritories((prev) => ({ ...prev, [territoryId]: nextTerritory }));
    setPlayer(nextPlayer);
    tacticalAudio.playBuild();
    showToast(t(lang, 'toastBuildStarted'), 'info');

    await Promise.all([
      syncTerritoryToCloud(nextTerritory, 'building'),
      syncPlayerToCloud(nextPlayer),
    ]);
  };

  const handleSpeedUpBuilding = async (territoryId: string, method: 'card' | 'gems') => {
    const target = territories[territoryId];
    if (!target || !target.buildingType || !canManageTerritory(target)) {
      if (target && target.faction === player.faction) {
        showToast(t(lang, 'ownerOnlyBuild'), 'warn');
      }
      return;
    }

    if (method === 'card' && player.speedups < 1) {
      showToast(lang === 'zh-TW' ? '加速卡不足，請前往軍備儲值中心獲取' : '加速卡不足，请前往军备充值中心获取', 'warn');
      return;
    }
    if (method === 'gems' && player.gems < 20) {
      showToast(t(lang, 'toastNotEnoughRes'), 'warn');
      return;
    }

    const ownedTarget = await claimUnownedTerritory(target);
    const bType = ownedTarget.buildingType as BuildingKey;
    const nextTerritory: TerritoryState = {
      ...ownedTarget,
      bFinanceLv: bType === 'finance' ? Math.min(5, target.bFinanceLv + 1) : target.bFinanceLv,
      bFoundryLv: bType === 'foundry' ? Math.min(5, target.bFoundryLv + 1) : target.bFoundryLv,
      bDepotLv: bType === 'depot' ? Math.min(5, target.bDepotLv + 1) : target.bDepotLv,
      bFortressLv: bType === 'fortress' ? Math.min(5, target.bFortressLv + 1) : target.bFortressLv,
      maxHp:
        bType === 'fortress'
          ? Math.min(5000, target.maxHp + BUILDINGS.fortress.maxHpPerLv)
          : target.maxHp,
      controlHp:
        bType === 'fortress'
          ? Math.min(5000, target.controlHp + BUILDINGS.fortress.maxHpPerLv)
          : target.controlHp,
      buildingType: '',
      buildingCompletesAt: 0,
    };
    const nextPlayer: PlayerProfile = {
      ...player,
      speedups: method === 'card' ? player.speedups - 1 : player.speedups,
      gems: method === 'gems' ? player.gems - 20 : player.gems,
    };

    setTerritories((prev) => ({ ...prev, [territoryId]: nextTerritory }));
    setPlayer(nextPlayer);
    tacticalAudio.playCapture();
    showToast(t(lang, 'toastBuildDone'), 'success');

    await Promise.all([
      syncTerritoryToCloud(nextTerritory, 'building'),
      syncPlayerToCloud(nextPlayer),
    ]);
  };

  // ==================== GARRISON & RECRUITMENT HANDLERS ====================

  const handleDeployGarrison = async (territoryId: string, amount: number) => {
    const target = territories[territoryId];
    if (!target || !canManageTerritory(target)) {
      if (target && target.faction === player.faction) {
        showToast(t(lang, 'ownerOnlyBuild'), 'warn');
      }
      return;
    }
    if (player.infantry < amount) {
      showToast(t(lang, 'toastNotEnoughTroops'), 'warn');
      return;
    }

    const missileMultiplier = player.missiles > 0 ? 1.6 : 1.0;
    const addedPower = Math.round(amount * 4 * missileMultiplier);

    const ownedTarget = await claimUnownedTerritory(target);
    const nextTerritory: TerritoryState = {
      ...ownedTarget,
      garrisonCount: ownedTarget.garrisonCount + amount,
      garrisonPower: ownedTarget.garrisonPower + addedPower,
      garrisonOwnerUid: player.uid,
      garrisonOwnerName: player.displayName,
      garrisonPlayerCount: (target.garrisonPlayerCount || 0) + amount,
      garrisonPlayerPower: (target.garrisonPlayerPower || 0) + addedPower,
    };
    const nextPlayer: PlayerProfile = {
      ...player,
      infantry: player.infantry - amount,
    };
    nextPlayer.power = computePlayerCombatPower(nextPlayer);

    setTerritories((prev) => ({ ...prev, [territoryId]: nextTerritory }));
    setPlayer(nextPlayer);
    tacticalAudio.playDefense();
    showToast(
      lang === 'zh-TW' ? `已指派 ${amount} 兵力駐守 (+${addedPower} 防禦戰力)` : `已指派 ${amount} 兵力驻守 (+${addedPower} 防御战力)`,
      'success'
    );

    await Promise.all([
      syncTerritoryToCloud(nextTerritory, 'garrison'),
      syncPlayerToCloud(nextPlayer),
    ]);
  };

  const handleRecallGarrison = async (territoryId: string) => {
    const target = territories[territoryId];
    const returned = target?.garrisonPlayerCount || 0;
    const returnedPower = target?.garrisonPlayerPower || 0;
    if (!target || target.garrisonOwnerUid !== player.uid || returned <= 0) return;

    const nextCount = Math.max(0, target.garrisonCount - returned);
    const nextTerritory: TerritoryState = {
      ...target,
      garrisonCount: nextCount,
      garrisonPower: Math.max(0, target.garrisonPower - returnedPower),
      garrisonOwnerUid: nextCount > 0 ? target.garrisonOwnerUid : '',
      garrisonOwnerName: nextCount > 0 ? target.garrisonOwnerName : '',
      garrisonPlayerCount: 0,
      garrisonPlayerPower: 0,
    };
    const nextPlayer: PlayerProfile = {
      ...player,
      infantry: player.infantry + returned,
    };
    nextPlayer.power = computePlayerCombatPower(nextPlayer);

    setTerritories((prev) => ({ ...prev, [territoryId]: nextTerritory }));
    setPlayer(nextPlayer);
    showToast(lang === 'zh-TW' ? `已撤回 ${returned} 名駐軍回指揮部` : `已撤回 ${returned} 名驻军回指挥部`, 'info');

    await Promise.all([
      syncTerritoryToCloud(nextTerritory, 'garrison'),
      syncPlayerToCloud(nextPlayer),
    ]);
  };

  const handleStartGarrisonMove = (territoryId: string, amount: number) => {
    const target = territoriesRef.current[territoryId];
    const stationed = target?.garrisonPlayerCount || 0;
    if (
      !target ||
      target.faction !== player.faction ||
      target.ownerUid !== player.uid ||
      target.garrisonOwnerUid !== player.uid ||
      stationed <= 0
    ) {
      return;
    }
    const nextAmount = Math.min(stationed, Math.max(1, Math.floor(amount)));
    const pending = { fromId: territoryId, amount: nextAmount };
    garrisonMoveRef.current = pending;
    setGarrisonMove(pending);
    setSelectedId(territoryId);
    setMobileInspectorOpen(false);
    showToast(`${t(lang, 'moveGarrisonPick')} ${nextAmount}`, 'info');
  };

  const handleCancelGarrisonMove = () => {
    garrisonMoveRef.current = null;
    setGarrisonMove(null);
  };

  const handleMoveGarrison = async (territoryId: string) => {
    const pending = garrisonMoveRef.current;
    if (!pending) return;
    const from = territoriesRef.current[pending.fromId];
    const to = territoriesRef.current[territoryId];
    const stationed = from?.garrisonPlayerCount || 0;
    if (
      !from ||
      from.faction !== player.faction ||
      from.ownerUid !== player.uid ||
      from.garrisonOwnerUid !== player.uid ||
      stationed <= 0
    ) {
      handleCancelGarrisonMove();
      return;
    }
    if (
      !to ||
      to.id === from.id ||
      to.faction !== player.faction ||
      to.ownerUid !== player.uid
    ) {
      showToast(t(lang, 'moveGarrisonNeedOwn'), 'warn');
      return;
    }

    const amount = Math.min(pending.amount, stationed, from.garrisonCount);
    if (amount <= 0) {
      handleCancelGarrisonMove();
      return;
    }
    const playerPower = from.garrisonPlayerPower || 0;
    const movedPower = Math.min(
      from.garrisonPower,
      amount === stationed ? playerPower : Math.round((playerPower * amount) / stationed)
    );
    const nextFromCount = Math.max(0, from.garrisonCount - amount);
    const nextFrom: TerritoryState = {
      ...from,
      garrisonCount: nextFromCount,
      garrisonPower: Math.max(0, from.garrisonPower - movedPower),
      garrisonOwnerUid: nextFromCount > 0 ? from.garrisonOwnerUid : '',
      garrisonOwnerName: nextFromCount > 0 ? from.garrisonOwnerName : '',
      garrisonPlayerCount: stationed - amount,
      garrisonPlayerPower: Math.max(0, playerPower - movedPower),
    };
    const nextTo: TerritoryState = {
      ...to,
      garrisonCount: to.garrisonCount + amount,
      garrisonPower: to.garrisonPower + movedPower,
      garrisonOwnerUid: player.uid,
      garrisonOwnerName: player.displayName,
      garrisonPlayerCount: (to.garrisonPlayerCount || 0) + amount,
      garrisonPlayerPower: (to.garrisonPlayerPower || 0) + movedPower,
    };

    territoriesRef.current = {
      ...territoriesRef.current,
      [from.id]: nextFrom,
      [to.id]: nextTo,
    };
    setTerritories(territoriesRef.current);
    handleCancelGarrisonMove();
    setSelectedId(to.id);
    setMobileInspectorOpen(true);
    tacticalAudio.playDefense();
    const fromName = lang === 'zh-TW' ? TERRITORY_META_MAP[from.id]?.nameTw : TERRITORY_META_MAP[from.id]?.nameCn;
    const toName = lang === 'zh-TW' ? TERRITORY_META_MAP[to.id]?.nameTw : TERRITORY_META_MAP[to.id]?.nameCn;
    showToast(
      lang === 'zh-TW'
        ? `${t(lang, 'moveGarrisonDone')} ${amount}：${fromName || from.id} → ${toName || to.id}`
        : `${t(lang, 'moveGarrisonDone')} ${amount}：${fromName || from.id} → ${toName || to.id}`,
      'success'
    );

    await syncTerritoryToCloud(nextTo, 'garrison');
    await syncTerritoryToCloud(nextFrom, 'garrison');
  };
  moveGarrisonRef.current = (territoryId: string) => {
    void handleMoveGarrison(territoryId);
  };

  const handleRecruitTroops = async (kind: 'infantry' | 'armored') => {
    if (kind === 'infantry') {
      if (player.gold < 120 || player.supply < 60) {
        showToast(t(lang, 'toastNotEnoughRes'), 'warn');
        return;
      }
      const nextPlayer: PlayerProfile = {
        ...player,
        gold: player.gold - 120,
        supply: player.supply - 60,
        infantry: player.infantry + 20,
      };
      nextPlayer.power = computePlayerCombatPower(nextPlayer);
      setPlayer(nextPlayer);
      tacticalAudio.playBuild();
      await syncPlayerToCloud(nextPlayer);
    } else {
      if (player.gold < 200 || player.steel < 140) {
        showToast(t(lang, 'toastNotEnoughRes'), 'warn');
        return;
      }
      const nextPlayer: PlayerProfile = {
        ...player,
        gold: player.gold - 200,
        steel: player.steel - 140,
        armored: player.armored + 10,
      };
      nextPlayer.power = computePlayerCombatPower(nextPlayer);
      setPlayer(nextPlayer);
      tacticalAudio.playBuild();
      await syncPlayerToCloud(nextPlayer);
    }
  };

  // ==================== ALLIANCE & JOINT CAMPAIGN HANDLERS ====================

  const handleCreateAlliance = async (name: string, tag: string, manifesto: string) => {
    if (player.allianceId) {
      showToast(lang === 'zh-TW' ? '你已在聯盟中，請先退出再建立新聯盟' : '你已在联盟中，请先退出再建立新联盟', 'warn');
      return;
    }
    const id = makeId('ally');
    const newAlliance: Alliance = {
      id,
      name,
      tag,
      faction: player.faction,
      leaderUid: player.uid,
      leaderName: player.displayName,
      manifesto,
      memberCount: 1,
      totalPower: player.power,
      visibility: 'public',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const nextPlayer: PlayerProfile = {
      ...player,
      allianceId: id,
      allianceTag: tag,
    };

    setAlliances((prev) => [newAlliance, ...prev]);
    setPlayer(nextPlayer);
    tacticalAudio.playCapture();
    showToast(lang === 'zh-TW' ? `聯盟 [${tag}] ${name} 成立！` : `联盟 [${tag}] ${name} 成立！`, 'success');

    if (authUser) {
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'alliances', id), {
          id,
          name,
          tag,
          faction: player.faction,
          leaderUid: authUser.uid,
          leaderName: player.displayName,
          manifesto,
          memberCount: 1,
          totalPower: Math.floor(player.power),
          visibility: 'public',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'alliances', id, 'members', authUser.uid), {
          uid: authUser.uid,
          displayName: player.displayName,
          role: 'leader',
          power: Math.floor(player.power),
          visibility: 'public',
          joinedAt: serverTimestamp(),
        });
        await batch.commit();
        await syncPlayerToCloud(nextPlayer);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `alliances/${id}`);
      }
    }
  };

  const handleJoinAlliance = async (alliance: Alliance) => {
    if (player.allianceId) {
      showToast(lang === 'zh-TW' ? '你已在聯盟中，請先退出再加入其他聯盟' : '你已在联盟中，请先退出再加入其他联盟', 'warn');
      return;
    }
    if (alliance.faction !== player.faction) {
      showToast(lang === 'zh-TW' ? '只能加入同陣營聯盟' : '只能加入同阵营联盟', 'warn');
      return;
    }
    const nextPlayer: PlayerProfile = {
      ...player,
      allianceId: alliance.id,
      allianceTag: alliance.tag,
    };
    setPlayer(nextPlayer);
    setAlliances((prev) =>
      prev.map((a) =>
        a.id === alliance.id
          ? { ...a, memberCount: a.memberCount + 1, totalPower: a.totalPower + player.power }
          : a
      )
    );
    tacticalAudio.playBuild();
    showToast(lang === 'zh-TW' ? `已加入聯盟 [${alliance.tag}] ${alliance.name}` : `已加入联盟 [${alliance.tag}] ${alliance.name}`, 'success');

    if (authUser) {
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'alliances', alliance.id, 'members', authUser.uid), {
          uid: authUser.uid,
          displayName: player.displayName,
          role: 'member',
          power: Math.floor(player.power),
          visibility: 'public',
          joinedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'alliances', alliance.id), {
          memberCount: Math.min(200, alliance.memberCount + 1),
          totalPower: Math.floor(alliance.totalPower + player.power),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        await syncPlayerToCloud(nextPlayer);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `alliances/${alliance.id}`);
      }
    }
  };

  const handleLeaveAlliance = async () => {
    if (!player.allianceId) return;
    const oldId = player.allianceId;
    const currentAlliance = alliances.find((a) => a.id === oldId);
    const nextPlayer: PlayerProfile = {
      ...player,
      allianceId: '',
      allianceTag: '',
    };

    let successor: { uid: string; displayName: string } | null = null;
    if (authUser && currentAlliance && currentAlliance.leaderUid === authUser.uid && currentAlliance.memberCount > 1) {
      try {
        const memberSnap = await getDocs(collection(db, 'alliances', oldId, 'members'));
        const others = memberSnap.docs
          .map((item) => item.data() as { uid: string; displayName: string })
          .filter((item) => item.uid !== authUser.uid);
        successor = others[0] || null;
      } catch (err) {
        console.error('Failed loading alliance members:', err);
        showToast(lang === 'zh-TW' ? '無法移交盟主，請稍後再退出' : '无法移交盟主，请稍后再退出', 'warn');
        return;
      }
      if (!successor) {
        showToast(lang === 'zh-TW' ? '找不到可接任的成員，請稍後再退出' : '找不到可接任的成员，请稍后再退出', 'warn');
        return;
      }
    }

    setPlayer(nextPlayer);

    if (currentAlliance) {
      if (currentAlliance.memberCount <= 1) {
        setAlliances((prev) => prev.filter((a) => a.id !== oldId));
      } else {
        setAlliances((prev) =>
          prev.map((a) =>
            a.id === oldId
              ? {
                  ...a,
                  leaderUid: successor?.uid || a.leaderUid,
                  leaderName: successor?.displayName || a.leaderName,
                  memberCount: Math.max(1, a.memberCount - 1),
                  totalPower: Math.max(0, a.totalPower - player.power),
                }
              : a
          )
        );
      }
    }

    if (authUser && currentAlliance) {
      try {
        if (currentAlliance.leaderUid === authUser.uid && currentAlliance.memberCount <= 1) {
          await deleteDoc(doc(db, 'alliances', oldId, 'members', authUser.uid));
          await deleteDoc(doc(db, 'alliances', oldId));
        } else if (successor) {
          const batch = writeBatch(db);
          batch.update(doc(db, 'alliances', oldId, 'members', successor.uid), { role: 'leader' });
          batch.update(doc(db, 'alliances', oldId), {
            leaderUid: successor.uid,
            leaderName: successor.displayName,
            memberCount: Math.max(1, currentAlliance.memberCount - 1),
            totalPower: Math.max(0, Math.floor(currentAlliance.totalPower - player.power)),
            updatedAt: serverTimestamp(),
          });
          batch.delete(doc(db, 'alliances', oldId, 'members', authUser.uid));
          await batch.commit();
        } else {
          await deleteDoc(doc(db, 'alliances', oldId, 'members', authUser.uid));
          await updateDoc(doc(db, 'alliances', oldId), {
            memberCount: Math.max(1, currentAlliance.memberCount - 1),
            totalPower: Math.max(0, Math.floor(currentAlliance.totalPower - player.power)),
            updatedAt: serverTimestamp(),
          });
        }
        await syncPlayerToCloud(nextPlayer);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `alliances/${oldId}`);
      }
    }
  };

  const handleLaunchCampaign = async (territoryId: string) => {
    const eligibility = getAttackEligibility(territoryId, player.faction, territories);
    if (!eligibility.canAttack) {
      if (eligibility.reason === 'inland_locked') {
        showToast(t(lang, 'toastCannotAttackLocked'), 'warn');
      } else if (eligibility.reason === 'need_coastal_port') {
        showToast(t(lang, 'toastNeedCoastalPort'), 'warn');
      } else if (eligibility.reason === 'need_sea_range') {
        showToast(t(lang, 'toastNeedSeaRange'), 'warn');
      } else if (eligibility.reason === 'need_land_adjacency') {
        showToast(t(lang, 'toastNeedAdjacency'), 'warn');
      }
      return;
    }
    if (!player.allianceId) {
      showToast(t(lang, 'needAllianceForCampaign'), 'warn');
      setActiveTab('alliance');
      return;
    }
    const meta = TERRITORY_META_MAP[territoryId];
    const myAlliance = alliances.find((a) => a.id === player.allianceId);
    if (!meta || !myAlliance) return;

    const campId = makeId('camp');
    const initialPower = Math.max(120, Math.round(player.power * 0.55));
    const rallyEndsAt = Date.now() + CAMPAIGN_RALLY_MS;

    const newCamp: JointCampaign = {
      id: campId,
      allianceId: myAlliance.id,
      allianceName: myAlliance.name,
      allianceTag: myAlliance.tag,
      faction: player.faction,
      launcherUid: player.uid,
      launcherName: player.displayName,
      targetTerritoryId: territoryId,
      targetNameTw: meta.nameTw,
      targetNameCn: meta.nameCn,
      status: 'rallying',
      rallyPower: initialPower,
      participantCount: 1,
      rallyEndsAt,
      visibility: 'public',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    setCampaigns((prev) => [newCamp, ...prev]);
    tacticalAudio.playBuild();
    showToast(t(lang, 'toastCampaignLaunched'), 'success');
    setActiveTab('alliance');

    if (authUser) {
      try {
        await setDoc(doc(db, 'campaigns', campId), {
          id: campId,
          allianceId: myAlliance.id,
          allianceName: myAlliance.name,
          allianceTag: myAlliance.tag,
          faction: player.faction,
          launcherUid: authUser.uid,
          launcherName: player.displayName,
          targetTerritoryId: territoryId,
          targetNameTw: meta.nameTw,
          targetNameCn: meta.nameCn,
          status: 'rallying',
          rallyPower: initialPower,
          participantCount: 1,
          rallyEndsAt,
          visibility: 'public',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `campaigns/${campId}`);
      }
    }
  };

  const handlePledgeCampaign = async (camp: JointCampaign) => {
    if (camp.launcherUid === player.uid || pledgedCampaignIds.includes(camp.id)) {
      showToast(lang === 'zh-TW' ? '你已響應過這場集結' : '你已响应过这场集结', 'warn');
      return;
    }
    if (authUser) {
      try {
        const pledgeSnap = await getDoc(doc(db, 'campaigns', camp.id, 'pledges', authUser.uid));
        if (pledgeSnap.exists()) {
          setPledgedCampaignIds((prev) => (prev.includes(camp.id) ? prev : [...prev, camp.id]));
          showToast(lang === 'zh-TW' ? '你已響應過這場集結' : '你已响应过这场集结', 'warn');
          return;
        }
      } catch (err) {
        console.warn('Pledge lookup warning:', err);
      }
    }
    if (camp.rallyEndsAt <= Date.now()) {
      showToast(lang === 'zh-TW' ? '集結已結束，無法再響應' : '集结已结束，无法再响应', 'warn');
      return;
    }
    if (player.supply < 40) {
      showToast(t(lang, 'toastNotEnoughRes'), 'warn');
      return;
    }
    const addedPower = Math.max(90, Math.round(player.power * 0.4));
    const nextPower = camp.rallyPower + addedPower;
    const nextCount = camp.participantCount + 1;

    setCampaigns((prev) =>
      prev.map((c) =>
        c.id === camp.id ? { ...c, rallyPower: nextPower, participantCount: nextCount } : c
      )
    );
    setPledgedCampaignIds((prev) => (prev.includes(camp.id) ? prev : [...prev, camp.id]));
    const previousSupply = player.supply;
    const nextPlayer: PlayerProfile = { ...player, supply: player.supply - 40 };
    playerRef.current = nextPlayer;
    setPlayer(nextPlayer);
    tacticalAudio.playDefense();
    showToast(lang === 'zh-TW' ? `已響應集結！戰役總戰力 +${addedPower}` : `已响应集结！战役总战力 +${addedPower}`, 'success');

    if (authUser) {
      try {
        await setDoc(doc(db, 'campaigns', camp.id, 'pledges', authUser.uid), {
          uid: authUser.uid,
          displayName: player.displayName,
          allianceId: camp.allianceId,
          powerContributed: addedPower,
          visibility: 'public',
          pledgedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'campaigns', camp.id), {
          rallyPower: nextPower,
          participantCount: nextCount,
          updatedAt: serverTimestamp(),
        });
        await syncPlayerToCloud(nextPlayer);
      } catch (err) {
        setCampaigns((prev) =>
          prev.map((c) =>
            c.id === camp.id ? { ...c, rallyPower: camp.rallyPower, participantCount: camp.participantCount } : c
          )
        );
        setPledgedCampaignIds((prev) => prev.filter((id) => id !== camp.id));
        playerRef.current = { ...playerRef.current, supply: previousSupply };
        setPlayer((prev) => ({ ...prev, supply: previousSupply }));
        handleFirestoreError(err, OperationType.UPDATE, `campaigns/${camp.id}`);
      }
    }
  };

  const handleExecuteCampaign = async (camp: JointCampaign) => {
    if (!sessionHeldRef.current) return;
    if (campaignExecuteLockRef.current.has(camp.id)) return;
    const target = territoriesRef.current[camp.targetTerritoryId];
    const meta = TERRITORY_META_MAP[camp.targetTerritoryId];
    if (!target || !meta) return;
    if (camp.status !== 'rallying') return;
    if (camp.allianceId !== player.allianceId) {
      showToast(lang === 'zh-TW' ? '只有所屬聯盟可以發動這場總攻' : '只有所属联盟可以发动这场总攻', 'warn');
      return;
    }
    if (camp.rallyEndsAt > Date.now()) {
      showToast(lang === 'zh-TW' ? '集結尚未結束，請等待倒數完成' : '集结尚未结束，请等待倒数完成', 'warn');
      return;
    }
    if (!isCampaignOpen(camp, Date.now())) {
      showToast(lang === 'zh-TW' ? '這場戰役已結束' : '这场战役已结束', 'warn');
      return;
    }
    const cancelCampaign = async (message: string) => {
      setCampaigns((prev) => prev.map((c) => (c.id === camp.id ? { ...c, status: 'cancelled' } : c)));
      showToast(message, 'warn');
      if (!authUser) return;
      try {
        await updateDoc(doc(db, 'campaigns', camp.id), {
          status: 'cancelled',
          rallyPower: camp.rallyPower,
          participantCount: camp.participantCount,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `campaigns/${camp.id}`);
      }
    };

    if (target.faction === camp.faction) {
      await cancelCampaign(lang === 'zh-TW' ? '目標已由己方控制，取消總攻' : '目标已由己方控制，取消总攻');
      return;
    }
    const campEligibility = getAttackEligibility(camp.targetTerritoryId, camp.faction, territoriesRef.current);
    if (!campEligibility.canAttack) {
      if (campEligibility.reason === 'inland_locked') {
        await cancelCampaign(t(lang, 'toastCannotAttackLocked'));
      } else if (campEligibility.reason === 'need_coastal_port') {
        showToast(t(lang, 'toastNeedCoastalPort'), 'warn');
      } else if (campEligibility.reason === 'need_sea_range') {
        showToast(t(lang, 'toastNeedSeaRange'), 'warn');
      } else if (campEligibility.reason === 'need_land_adjacency') {
        showToast(t(lang, 'toastNeedAdjacency'), 'warn');
      } else {
        showToast(t(lang, 'toastNeedSeaRange'), 'warn');
      }
      return;
    }
    if (player.supply < 35) {
      showToast(t(lang, 'toastNotEnoughRes'), 'warn');
      return;
    }

    campaignExecuteLockRef.current.add(camp.id);
    if (authUser) {
      try {
        const claimed = await runTransaction(db, async (tx) => {
          const ref = doc(db, 'campaigns', camp.id);
          const snap = await tx.get(ref);
          if (!snap.exists() || snap.data().status !== 'rallying') return false;
          tx.update(ref, {
            status: 'completed',
            rallyPower: camp.rallyPower,
            participantCount: camp.participantCount,
            updatedAt: serverTimestamp(),
          });
          return true;
        });
        if (!claimed) {
          campaignExecuteLockRef.current.delete(camp.id);
          showToast(lang === 'zh-TW' ? '這場總攻已經發動過了' : '这场总攻已经发动过了', 'warn');
          return;
        }
      } catch (err) {
        campaignExecuteLockRef.current.delete(camp.id);
        handleFirestoreError(err, OperationType.UPDATE, `campaigns/${camp.id}`);
        return;
      }
    }

    // Massive +45% Alliance Synergy Coordinated Strike
    const totalDamage = Math.max(2, Math.round(camp.rallyPower * 1.45 * garrisonDamageKept(target, player.specOps)));
    const nextHp = Math.max(0, target.controlHp - totalDamage);
    const captured = nextHp <= 0;

    const nextTerritory: TerritoryState = captured
      ? resetCapturedTerritory(
          {
            ...target,
            faction: camp.faction,
            ownerUid: player.uid,
            ownerName: player.displayName,
            allianceId: camp.allianceId,
            allianceTag: camp.allianceTag,
            garrisonPower: 80,
            garrisonCount: 25,
            garrisonOwnerUid: player.uid,
            garrisonOwnerName: player.displayName,
            garrisonPlayerCount: 0,
            garrisonPlayerPower: 0,
          },
          meta,
          0.75
        )
      : {
          ...target,
          controlHp: nextHp,
          garrisonPower: Math.max(0, target.garrisonPower - Math.round(totalDamage * 0.3)),
          garrisonCount: Math.max(0, target.garrisonCount - Math.ceil(totalDamage / 35)),
          ...garrisonLoss(target, Math.max(0, target.garrisonCount - Math.ceil(totalDamage / 35))),
        };

    let resolvedTerritory = nextTerritory;
    let resolvedCaptured = captured;
    if (authUser && sessionHeldRef.current) {
      try {
        const committed = await commitCloudCombat(camp.targetTerritoryId, totalDamage, nextTerritory);
        if (committed) {
          resolvedCaptured = target.faction !== camp.faction && committed.faction === camp.faction;
          resolvedTerritory = {
            ...committed,
            ...(resolvedCaptured
              ? { garrisonPlayerCount: 0, garrisonPlayerPower: 0 }
              : garrisonLoss(target, committed.garrisonCount)),
          };
        }
      } catch (err) {
        console.warn('Campaign combat transaction failed:', err);
      }
    }

    const previousTerritories = territoriesRef.current;
    const nextTerritoriesMap = { ...previousTerritories, [camp.targetTerritoryId]: resolvedTerritory };
    setCampaigns((prev) =>
      prev.map((c) => (c.id === camp.id ? { ...c, status: 'completed' } : c))
    );
    territoriesRef.current = nextTerritoriesMap;
    setTerritories(nextTerritoriesMap);

    const nextPlayer: PlayerProfile = {
      ...player,
      supply: player.supply - 35,
      captures: player.captures + (resolvedCaptured ? 1 : 0),
      gold: player.gold + 260,
    };
    nextPlayer.power = computePlayerCombatPower(nextPlayer);
    setPlayer(nextPlayer);

    const campElig = getAttackEligibility(camp.targetTerritoryId, camp.faction, territoriesRef.current);
    setActiveTab('map');
    setSelectedId(camp.targetTerritoryId);
    setFocusTrigger({ id: camp.targetTerritoryId, nonce: Date.now() });
    triggerStrikeFx(
      camp.targetTerritoryId,
      camp.faction,
      totalDamage,
      resolvedCaptured,
      true,
      false,
      campElig.launchFromId
    );
    tacticalAudio.playCapture();
    showToast(`${t(lang, 'toastCampaignExecuted')} (-${totalDamage})`, 'success');
    if (resolvedCaptured) {
      announceNewlyUnlocked(previousTerritories, nextTerritoriesMap);
    }

    await Promise.all([
      authUser && sessionHeldRef.current && resolvedTerritory !== nextTerritory
        ? Promise.resolve()
        : syncTerritoryToCloud(resolvedTerritory, resolvedCaptured ? 'capture' : 'combat'),
      syncPlayerToCloud(nextPlayer),
      pushBattleReport({
        type: 'campaign',
        territoryId: camp.targetTerritoryId,
        territoryNameTw: meta.nameTw,
        territoryNameCn: meta.nameCn,
        attackerUid: player.uid,
        attackerName: `${camp.allianceName}`,
        attackerFaction: camp.faction,
        allianceTag: camp.allianceTag,
        defenderFaction: target.faction,
        damage: totalDamage,
        remainingHp: resolvedTerritory.controlHp,
        captured: resolvedCaptured,
      }),
    ]);
  };

  // ==================== SHOP / RECHARGE HANDLERS ====================

  const handleClaimPack = async (_pack: RechargePack) => {
    showToast(
      lang === 'zh-TW' ? '付費儲值尚未開放，無法領取禮包' : '付费充值尚未开放，无法领取礼包',
      'warn'
    );
  };

  const handleRecruitElite = async (unit: EliteUnitPack) => {
    if (player.gems < unit.gemCost || player.gold < unit.goldCost) {
      showToast(t(lang, 'toastNotEnoughRes'), 'warn');
      return;
    }
    const nextPlayer: PlayerProfile = {
      ...player,
      gems: player.gems - unit.gemCost,
      gold: player.gold - unit.goldCost,
      [unit.id]: player[unit.id] + 1,
    };
    nextPlayer.power = computePlayerCombatPower(nextPlayer);
    setPlayer(nextPlayer);
    tacticalAudio.playCapture();
    showToast(
      `${t(lang, 'toastEliteRecruited')}：${lang === 'zh-TW' ? unit.nameTw : unit.nameCn}`,
      'success'
    );
    await syncPlayerToCloud(nextPlayer);
  };

  const handleBuySpeedupPack = async () => {
    if (player.gems < 60) {
      showToast(t(lang, 'toastNotEnoughRes'), 'warn');
      return;
    }
    const nextPlayer: PlayerProfile = {
      ...player,
      gems: player.gems - 60,
      speedups: player.speedups + 5,
    };
    setPlayer(nextPlayer);
    tacticalAudio.playBuild();
    showToast(lang === 'zh-TW' ? '已兌換 5 張建築加速卡' : '已兑换 5 张建筑加速卡', 'success');
    await syncPlayerToCloud(nextPlayer);
  };

  const handleSelectTerritory = useCallback((id: string) => {
    const pending = garrisonMoveRef.current;
    if (pending && id !== pending.fromId) {
      moveGarrisonRef.current(id);
      return;
    }
    setSelectedId(id);
    setMobileInspectorOpen(true);
  }, []);

  const handleSendChat = async (rawText: string) => {
    const text = rawText.trim().slice(0, 160);
    if (!text || !authUser || needsSetup || !sessionHeldRef.current) return;
    if (chatChannel === 'alliance' && !player.allianceId) {
      showToast(t(lang, 'chatNeedAlliance'), 'warn');
      return;
    }
    const now = Date.now();
    if (now - lastChatSentAtRef.current < 1500) {
      showToast(t(lang, 'chatTooFast'), 'warn');
      return;
    }
    const id = makeId('msg');
    const channelId = chatChannel === 'alliance' ? player.allianceId : player.faction;
    const collectionName = chatChannel === 'alliance' ? 'alliance_chats' : 'faction_chats';
    setChatSending(true);
    try {
      await setDoc(doc(db, collectionName, channelId, 'messages', id), {
        id,
        channel: chatChannel,
        channelId,
        faction: player.faction,
        senderUid: authUser.uid,
        senderName: player.displayName,
        allianceTag: player.allianceTag,
        text,
        visibility: 'public',
        createdAt: serverTimestamp(),
      });
      lastChatSentAtRef.current = Date.now();
    } catch (err) {
      console.error('Failed sending chat message:', err);
      showToast(t(lang, 'chatFailed'), 'warn');
    } finally {
      setChatSending(false);
    }
  };

  const handleLocateTerritory = (territoryId: string) => {
    setActiveTab('map');
    setSelectedId(territoryId);
    setFocusTrigger({ id: territoryId, nonce: Date.now() });
    setMobileInspectorOpen(true);
  };

  const selectedMeta = selectedId ? TERRITORY_META_MAP[selectedId] || null : null;
  const selectedState = selectedId ? territories[selectedId] || null : null;
  const victoryFaction = useMemo(() => {
    let tw = 0;
    let cn = 0;
    for (const meta of TERRITORIES) {
      const faction = territories[meta.id]?.faction || meta.originalFaction;
      if (faction === 'TW') tw += 1;
      else cn += 1;
    }
    if (tw === TERRITORIES.length) return 'TW' as const;
    if (cn === TERRITORIES.length) return 'CN' as const;
    return null;
  }, [territories]);
  const chargedPlayer = applyAttackChargeRegen(player, nowMs);
  const attackCharges = readAttackCharges(chargedPlayer);
  const chargeRegenSec =
    attackCharges < ATTACK_CHARGE_MAX
      ? Math.max(0, Math.ceil((chargedPlayer.attackCooldownUntil - nowMs) / 1000))
      : 0;

  const navItems: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'map', label: t(lang, 'navMap'), icon: Map },
    { id: 'alliance', label: t(lang, 'navAlliance'), icon: Flame },
    { id: 'reports', label: t(lang, 'navReports'), icon: ScrollText },
    { id: 'chat', label: t(lang, 'navChat'), icon: MessageSquare },
    { id: 'leaderboard', label: t(lang, 'navLeaderboard'), icon: Trophy },
    { id: 'shop', label: t(lang, 'navShop'), icon: ShoppingBag },
  ];

  return (
    <div className="h-dvh max-h-dvh flex flex-col bg-[#0B1420] text-slate-100 overflow-hidden">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="min-h-14 shrink-0 flex items-center justify-between gap-8 px-4 sm:px-6 pt-[env(safe-area-inset-top)] bg-[#0F1826] border-b border-slate-800/90 z-30">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('map')}
          className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          {t(lang, 'appName')}
        </button>

        {/* Zone 2: 5 Concise Single-Line Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  active
                    ? 'text-amber-400 border-amber-400'
                    : 'text-slate-400 border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 text-slate-400 border-transparent hover:text-white"
          >
            {t(lang, 'navGuide')}
          </button>
        </nav>

        {/* Zone 3: 1 Primary Action Button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="md:hidden px-2.5 py-1.5 text-xs font-semibold text-slate-100 bg-slate-800 hover:bg-slate-700 rounded-lg whitespace-nowrap cursor-pointer"
          >
            {t(lang, 'navGuide')}
          </button>
          {authUser ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3.5 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="max-w-[110px] truncate">{player.displayName}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{t(lang, 'signIn')}</span>
            </button>
          )}
        </div>
      </header>

      {/* Workspace Resource & Tactical Toolbar */}
      <div className="shrink-0 bg-[#0D1624] border-b border-slate-800/80 px-4 sm:px-6 py-2 flex items-center justify-between gap-4 overflow-x-auto z-20">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:gap-x-5 text-xs font-mono-num sm:whitespace-nowrap sm:shrink-0">
          <span className={player.faction === 'TW' ? 'text-blue-400 font-semibold' : 'text-red-400 font-semibold'}>
            {player.allianceTag ? `[${player.allianceTag}] ` : ''}
            {player.faction === 'TW' ? t(lang, 'factionTWShort') : t(lang, 'factionCNShort')}
          </span>
          <span className="text-slate-700" aria-hidden="true">|</span>
          {plagueFighting ? (
            <button
              type="button"
              onClick={() => {
                setActiveTab('map');
                setPlagueOpen(true);
              }}
              className="px-2.5 py-1 rounded-md bg-rose-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              {t(lang, 'plagueSky')} · {t(lang, 'plagueOpen')} · {formatPlagueRemain(plague.remainingMs, lang)}
            </button>
          ) : (
            <span className="px-2.5 py-1 rounded-md bg-[#24151a] border border-rose-900/60 text-rose-100 text-xs font-semibold whitespace-nowrap">
              {plague.active && plagueDefeated
                ? `${lang === 'zh-TW' ? '異形已擊退' : '异形已击退'} · ${formatPlagueRemain(msUntilNextHoliday(nowMs), lang)}`
                : `${t(lang, 'plagueNext')} · ${formatPlagueRemain(plague.remainingMs, lang)}`}
            </span>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('chat')}
            className="px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            {t(lang, 'navChat')}
          </button>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="px-2.5 py-1 rounded-md bg-slate-800 text-slate-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5" />
            {t(lang, 'navGuide')}
          </button>
          <span className="text-amber-300">
            {t(lang, 'gold')} <strong>{Math.floor(player.gold).toLocaleString()}</strong>
            <span className="text-slate-500 ml-1">+{rates.goldPerMin}</span>
          </span>
          <span className="text-slate-200">
            {t(lang, 'steel')} <strong>{Math.floor(player.steel).toLocaleString()}</strong>
            <span className="text-slate-500 ml-1">+{rates.steelPerMin}</span>
          </span>
          <span className="text-emerald-300">
            {t(lang, 'supply')} <strong>{Math.floor(player.supply).toLocaleString()}</strong>
            <span className="text-slate-500 ml-1">+{rates.supplyPerMin}</span>
          </span>
          <span className="text-amber-400 inline-flex items-center gap-1">
            <Gem className="w-3.5 h-3.5" />
            <strong>{Math.floor(player.gems).toLocaleString()}</strong>
          </span>
          <span className="text-sky-300 inline-flex items-center gap-1">
            <FastForward className="w-3.5 h-3.5" />
            <strong>{player.speedups}</strong>
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0 text-xs">
          {/* Attack charge readout */}
          <div className="hidden sm:flex items-center gap-1.5 font-mono-num whitespace-nowrap">
            <Clock className={`w-3.5 h-3.5 ${attackCharges > 0 ? 'text-emerald-400' : 'text-amber-400'}`} />
            <span className={attackCharges > 0 ? 'text-emerald-400' : 'text-amber-300'}>
              {attackCharges}/{ATTACK_CHARGE_MAX}
              {chargeRegenSec > 0 ? ` · ${chargeRegenSec}s` : ''}
            </span>
          </div>

          {/* Language Switcher (繁體 / 简体) */}
          <div className="flex items-center gap-0.5 p-0.5 bg-[#08101A] border border-slate-800 rounded-md">
            <button
              type="button"
              onClick={() => handleChangeLang('zh-TW')}
              className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                lang === 'zh-TW' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              繁體
            </button>
            <button
              type="button"
              onClick={() => handleChangeLang('zh-CN')}
              className={`px-2 py-1 text-[11px] font-medium rounded cursor-pointer whitespace-nowrap ${
                lang === 'zh-CN' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              简体
            </button>
          </div>

          {/* Audio Toggle */}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? t(lang, 'soundOff') : t(lang, 'soundOn')}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Main Content Workspace */}
      <main className="flex-1 min-h-0 relative overflow-hidden">
        {activeTab === 'map' && (
          <div className="w-full h-full flex flex-col lg:flex-row">
            {/* Map Canvas */}
            <div className="flex-1 min-h-0 relative">
              <StraitMap
                lang={lang}
                playerFaction={player.faction}
                territories={territories}
                selectedId={selectedId}
                onSelect={handleSelectTerritory}
                focusTrigger={focusTrigger}
                strikes={strikes}
              />
              {garrisonMove && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 max-w-[92%] px-3 py-2 rounded-lg bg-sky-950/95 border border-sky-700 text-sky-50 text-xs shadow-lg flex items-center gap-2">
                  <span>
                    {t(lang, 'moveGarrisonPick')} {garrisonMove.amount}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelGarrisonMove}
                    className="px-2 py-1 rounded-md bg-slate-800 text-slate-100 cursor-pointer"
                  >
                    {t(lang, 'moveGarrisonCancel')}
                  </button>
                </div>
              )}
            </div>

            {/* Desktop Right Command Inspector */}
            <aside className="hidden lg:block w-[370px] xl:w-[400px] shrink-0 border-l border-slate-800/90 h-full overflow-hidden">
              <TerritoryInspector
                lang={lang}
                meta={selectedMeta}
                state={selectedState}
                territories={territories}
                player={player}
                foundryAttackBonus={rates.foundryAttackBonus}
                nowMs={nowMs}
                reinforceReadyAt={reinforceReadyAt}
                onSelectTerritory={handleLocateTerritory}
                onAttack={handleAttackTerritory}
                onReinforce={handleReinforceTerritory}
                onLaunchCampaign={handleLaunchCampaign}
                onUpgradeBuilding={handleUpgradeBuilding}
                onSpeedUpBuilding={handleSpeedUpBuilding}
                onDeployGarrison={handleDeployGarrison}
                onRecallGarrison={handleRecallGarrison}
                garrisonMoveFromId={garrisonMove?.fromId || null}
                garrisonMoveAmount={garrisonMove?.amount || 0}
                onStartGarrisonMove={handleStartGarrisonMove}
                onCancelGarrisonMove={handleCancelGarrisonMove}
                onMoveGarrison={(territoryId) => {
                  void handleMoveGarrison(territoryId);
                }}
                onRecruitTroops={handleRecruitTroops}
              />
            </aside>

            {/* Mobile Slide-up Drawer Inspector */}
            {mobileInspectorOpen && selectedMeta && (
              <div className="lg:hidden fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] top-28 z-40 bg-[#111B29] border-t border-slate-700 shadow-2xl rounded-t-2xl overflow-hidden">
                <TerritoryInspector
                  lang={lang}
                  meta={selectedMeta}
                  state={selectedState}
                  territories={territories}
                  player={player}
                  foundryAttackBonus={rates.foundryAttackBonus}
                  nowMs={nowMs}
                  reinforceReadyAt={reinforceReadyAt}
                  onCloseMobile={() => setMobileInspectorOpen(false)}
                  onSelectTerritory={handleLocateTerritory}
                  onAttack={handleAttackTerritory}
                  onReinforce={handleReinforceTerritory}
                  onLaunchCampaign={handleLaunchCampaign}
                  onUpgradeBuilding={handleUpgradeBuilding}
                  onSpeedUpBuilding={handleSpeedUpBuilding}
                  onDeployGarrison={handleDeployGarrison}
                  onRecallGarrison={handleRecallGarrison}
                  garrisonMoveFromId={garrisonMove?.fromId || null}
                  garrisonMoveAmount={garrisonMove?.amount || 0}
                  onStartGarrisonMove={handleStartGarrisonMove}
                  onCancelGarrisonMove={handleCancelGarrisonMove}
                  onMoveGarrison={(territoryId) => {
                    void handleMoveGarrison(territoryId);
                  }}
                  onRecruitTroops={handleRecruitTroops}
                />
              </div>
            )}
          </div>
        )}

        {activeTab === 'alliance' && (
          <div className="h-full overflow-y-auto pb-16 md:pb-6">
            <AlliancePanel
              lang={lang}
              player={player}
              alliances={alliances}
              campaigns={campaigns}
              nowMs={nowMs}
              onCreateAlliance={handleCreateAlliance}
              onJoinAlliance={handleJoinAlliance}
              onLeaveAlliance={handleLeaveAlliance}
              onPledgeCampaign={handlePledgeCampaign}
              onExecuteCampaign={handleExecuteCampaign}
              onLocateTerritory={handleLocateTerritory}
              pledgedCampaignIds={pledgedCampaignIds}
            />
          </div>
        )}

        {activeTab === 'reports' && (
          <div className="h-full overflow-y-auto pb-16 md:pb-6">
            <ReportsPanel
              lang={lang}
              reports={reports}
              onLocateTerritory={handleLocateTerritory}
            />
          </div>
        )}

        {activeTab === 'chat' && (
          <div className="h-full overflow-hidden pb-16 md:pb-0">
            <ChatPanel
              lang={lang}
              player={player}
              channel={chatChannel}
              factionMessages={factionMessages}
              allianceMessages={allianceMessages}
              sending={chatSending}
              loadFailed={chatChannel === 'alliance' ? allianceChatFailed : factionChatFailed}
              onChangeChannel={setChatChannel}
              onSend={(text) => {
                void handleSendChat(text);
              }}
            />
          </div>
        )}

        {activeTab === 'leaderboard' && (
          <div className="h-full overflow-y-auto pb-16 md:pb-6">
            <LeaderboardPanel
              lang={lang}
              players={[...allPlayers, ...aiCommanders]}
              currentPlayer={player}
              alliances={alliances}
              territories={territories}
            />
          </div>
        )}

        {activeTab === 'shop' && (
          <div className="h-full overflow-y-auto pb-16 md:pb-6">
            <ShopPanel
              lang={lang}
              player={player}
              onClaimPack={handleClaimPack}
              onRecruitElite={handleRecruitElite}
              onBuySpeedupPack={handleBuySpeedupPack}
            />
          </div>
        )}

        {/* Toast Notification */}
        {toast && (
          <div className="fixed bottom-18 md:bottom-5 left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4">
            <div
              className={`px-4 py-2.5 rounded-lg text-xs font-semibold shadow-xl border backdrop-blur-md max-w-sm text-center ${
                toast.tone === 'success'
                  ? 'bg-emerald-950/95 border-emerald-500/60 text-emerald-200'
                  : toast.tone === 'warn'
                    ? 'bg-amber-950/95 border-amber-500/60 text-amber-200'
                    : 'bg-slate-900/95 border-slate-700 text-slate-100'
              }`}
            >
              {toast.text}
            </div>
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar (Cross-Platform Support) */}
      <nav className="md:hidden min-h-14 shrink-0 bg-[#0F1826] border-t border-slate-800 grid grid-cols-6 z-40 pb-[env(safe-area-inset-bottom)]">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileInspectorOpen(false);
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                active ? 'text-amber-400' : 'text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate">{item.id === 'chat' ? (lang === 'zh-TW' ? '傳訊' : '传讯') : item.label}</span>
            </button>
          );
        })}
      </nav>

      {victoryFaction && authUser && !needsSetup && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg border border-amber-400/50 bg-[#1A1408]/95 text-amber-100 text-sm font-semibold shadow-xl">
          {victoryFaction === 'TW'
            ? lang === 'zh-TW'
              ? '台灣陣營已控制全部行政區'
              : '台湾阵营已控制全部行政区'
            : lang === 'zh-TW'
              ? '中國陣營已控制全部行政區'
              : '中国阵营已控制全部行政区'}
        </div>
      )}

      {plagueOpen && plagueFighting && (
        <PlaguePanel
          lang={lang}
          remainingLabel={formatPlagueRemain(plague.remainingMs, lang)}
          infection={plague.infection}
          hits={plagueHits}
          hp={plagueHp}
          maxHp={PLAGUE_ALIEN_HP}
          lastReward={plagueReward}
          onHit={handlePlagueHit}
          onClose={() => setPlagueOpen(false)}
        />
      )}

      {(!authReady || !authUser || sessionChecking || !sessionHeld) && (
        <SyncGateModal
          lang={lang}
          checking={!authReady || sessionChecking}
          notice={sessionNotice || undefined}
          noticeTitle={
            sessionNotice && sessionNotice !== t(lang, 'sessionTakenDesc')
              ? lang === 'zh-TW'
                ? '無法確認登入狀態'
                : '无法确认登录状态'
              : undefined
          }
          onChangeLang={handleChangeLang}
          onSignInGoogle={handleSignIn}
          onOpenGuide={() => setGuideOpen(true)}
        />
      )}

      {guideOpen && <GuidePanel lang={lang} onClose={() => setGuideOpen(false)} />}

      {/* Initial Faction Selection Modal */}
      {authUser && needsSetup && !sessionChecking && sessionHeld && (
        <FactionSetupModal
          lang={lang}
          onChangeLang={handleChangeLang}
          defaultName={authUser.displayName?.slice(0, 16) || ''}
          isSignedIn
          onSignInGoogle={handleSignIn}
          onComplete={handleCompleteSetup}
        />
      )}
    </div>
  );
}
