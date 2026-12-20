import type { TerritoryState } from '../types/game';

export interface GarrisonLedgerEntry {
  count: number;
  power: number;
}

export type GarrisonLedger = Record<string, GarrisonLedgerEntry>;

const LEDGER_PREFIX = 'strait_war_garrison_ledger_v1_';

function ledgerKey(uid: string): string {
  return `${LEDGER_PREFIX}${uid}`;
}

function cleanEntry(count: unknown, power: unknown): GarrisonLedgerEntry | null {
  if (typeof count !== 'number' || !Number.isFinite(count)) return null;
  const nextCount = Math.max(0, Math.floor(count));
  if (nextCount <= 0) return null;
  const nextPower =
    typeof power === 'number' && Number.isFinite(power) ? Math.max(0, Math.floor(power)) : 0;
  return { count: nextCount, power: nextPower };
}

export function ledgerFromTerritories(
  territories: Record<string, TerritoryState>,
  uid: string
): GarrisonLedger {
  const ledger: GarrisonLedger = {};
  for (const territory of Object.values(territories)) {
    if (territory.garrisonOwnerUid !== uid) continue;
    const entry = cleanEntry(territory.garrisonPlayerCount, territory.garrisonPlayerPower);
    if (!entry) continue;
    ledger[territory.id] = {
      count: Math.min(entry.count, Math.max(0, territory.garrisonCount)),
      power: Math.min(entry.power, Math.max(0, territory.garrisonPower)),
    };
  }
  return ledger;
}

export function applyGarrisonLedger(
  territories: Record<string, TerritoryState>,
  ledger: GarrisonLedger,
  uid: string
): Record<string, TerritoryState> {
  const next = { ...territories };
  for (const [id, territory] of Object.entries(next)) {
    if (territory.garrisonOwnerUid !== uid) {
      if ((territory.garrisonPlayerCount || 0) > 0 || (territory.garrisonPlayerPower || 0) > 0) {
        next[id] = { ...territory, garrisonPlayerCount: 0, garrisonPlayerPower: 0 };
      }
      continue;
    }
    const entry = ledger[id];
    if (!entry) continue;
    next[id] = {
      ...territory,
      garrisonPlayerCount: Math.min(entry.count, Math.max(0, territory.garrisonCount)),
      garrisonPlayerPower: Math.min(entry.power, Math.max(0, territory.garrisonPower)),
    };
  }
  return next;
}

export function readLocalGarrisonLedger(uid: string): GarrisonLedger {
  if (typeof window === 'undefined' || !uid) return {};
  try {
    const raw = localStorage.getItem(ledgerKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as GarrisonLedger;
    if (!parsed || typeof parsed !== 'object') return {};
    const ledger: GarrisonLedger = {};
    for (const [id, entry] of Object.entries(parsed)) {
      const clean = cleanEntry(entry?.count, entry?.power);
      if (clean) ledger[id] = clean;
    }
    return ledger;
  } catch {
    return {};
  }
}

export function writeLocalGarrisonLedger(uid: string, ledger: GarrisonLedger): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    localStorage.setItem(ledgerKey(uid), JSON.stringify(ledger));
  } catch {
    // ignore quota errors
  }
}

export function ledgerToCloud(uid: string, ledger: GarrisonLedger) {
  const territoryIds = Object.keys(ledger).sort();
  return {
    uid,
    territoryIds,
    counts: territoryIds.map((id) => ledger[id].count),
    powers: territoryIds.map((id) => ledger[id].power),
    visibility: 'public' as const,
  };
}

export function ledgerFromCloud(data: {
  territoryIds?: unknown;
  counts?: unknown;
  powers?: unknown;
}): GarrisonLedger {
  if (!Array.isArray(data.territoryIds) || !Array.isArray(data.counts) || !Array.isArray(data.powers)) {
    return {};
  }
  const ledger: GarrisonLedger = {};
  const size = Math.min(data.territoryIds.length, data.counts.length, data.powers.length, 55);
  for (let i = 0; i < size; i += 1) {
    const id = data.territoryIds[i];
    if (typeof id !== 'string' || !id) continue;
    const entry = cleanEntry(data.counts[i], data.powers[i]);
    if (entry) ledger[id] = entry;
  }
  return ledger;
}

export function ledgersEqual(a: GarrisonLedger, b: GarrisonLedger): boolean {
  const aIds = Object.keys(a).sort();
  const bIds = Object.keys(b).sort();
  if (aIds.length !== bIds.length) return false;
  return aIds.every(
    (id, index) =>
      id === bIds[index] && a[id].count === b[id].count && a[id].power === b[id].power
  );
}
