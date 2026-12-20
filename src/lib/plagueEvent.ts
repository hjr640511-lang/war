export const PLAGUE_CYCLE_MS = 6 * 60 * 1000;
export const PLAGUE_DURATION_MS = 75 * 1000;
export const PLAGUE_HIT_CAP = 30;
export const PLAGUE_HIT_SUPPLY = 2;
export const PLAGUE_INFECTION_FLOOR = 0.5;

export interface PlagueWindow {
  id: string;
  active: boolean;
  start: number;
  end: number;
  remainingMs: number;
  infection: number;
}

export function plagueWindow(now: number): PlagueWindow {
  const cycleIndex = Math.floor(now / PLAGUE_CYCLE_MS);
  const start = cycleIndex * PLAGUE_CYCLE_MS;
  const end = start + PLAGUE_DURATION_MS;
  const active = now >= start && now < end;
  const infection = active ? Math.min(1, (now - start) / PLAGUE_DURATION_MS) : 0;
  return {
    id: `plague_${cycleIndex}`,
    active,
    start,
    end,
    remainingMs: active ? end - now : start + PLAGUE_CYCLE_MS - now,
    infection,
  };
}

export function plagueHitReward(hitNumber: number): { gold: number; steel: number; supply: number } {
  const bonus = Math.floor(hitNumber / 5);
  return {
    gold: 6 + bonus,
    steel: 4 + Math.floor(bonus / 2),
    supply: 3,
  };
}

const HIT_KEY = 'strait_war_plague_hits_v1';

export function readPlagueHits(eventId: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(HIT_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { eventId?: string; hits?: number };
    if (parsed.eventId !== eventId || typeof parsed.hits !== 'number') return 0;
    return Math.max(0, Math.min(PLAGUE_HIT_CAP, Math.floor(parsed.hits)));
  } catch {
    return 0;
  }
}

export function writePlagueHits(eventId: string, hits: number): void {
  try {
    localStorage.setItem(HIT_KEY, JSON.stringify({ eventId, hits }));
  } catch {
    // ignore quota errors
  }
}
