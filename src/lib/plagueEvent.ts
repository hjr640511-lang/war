export const PLAGUE_HIT_CAP = 9999;
export const PLAGUE_HIT_SUPPLY = 2;
export const PLAGUE_INFECTION_FLOOR = 0.5;
export const PLAGUE_ALIEN_HP = 3000;
export const PLAGUE_HIT_DAMAGE = 20;

const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

// Weekday national holidays and make-up days from the official Taiwan calendars.
// Saturdays and Sundays are holidays on their own.
const WEEKDAY_HOLIDAYS = new Set([
  '2026-01-01',
  '2026-02-16',
  '2026-02-17',
  '2026-02-18',
  '2026-02-19',
  '2026-02-20',
  '2026-02-27',
  '2026-04-03',
  '2026-04-06',
  '2026-05-01',
  '2026-06-19',
  '2026-09-25',
  '2026-09-28',
  '2026-10-09',
  '2026-10-26',
  '2026-12-25',
  '2027-01-01',
  '2027-02-04',
  '2027-02-05',
  '2027-02-08',
  '2027-02-09',
  '2027-02-10',
  '2027-03-01',
  '2027-04-05',
  '2027-04-06',
  '2027-04-30',
  '2027-06-09',
  '2027-09-15',
  '2027-09-28',
  '2027-10-11',
  '2027-10-25',
  '2027-12-24',
  '2027-12-31',
]);

export interface PlagueWindow {
  id: string;
  active: boolean;
  start: number;
  end: number;
  remainingMs: number;
  infection: number;
}

function taipeiDayStart(now: number): number {
  return Math.floor((now + TAIPEI_OFFSET_MS) / DAY_MS) * DAY_MS - TAIPEI_OFFSET_MS;
}

function taipeiDateKey(dayStart: number): string {
  const shifted = new Date(dayStart + TAIPEI_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isPlagueHoliday(dayStart: number): boolean {
  const weekday = new Date(dayStart + TAIPEI_OFFSET_MS).getUTCDay();
  if (weekday === 0 || weekday === 6) return true;
  return WEEKDAY_HOLIDAYS.has(taipeiDateKey(dayStart));
}

function nextHolidayStart(fromDayStart: number): number {
  for (let offset = 1; offset <= 16; offset += 1) {
    const dayStart = fromDayStart + offset * DAY_MS;
    if (isPlagueHoliday(dayStart)) return dayStart;
  }
  return fromDayStart + 7 * DAY_MS;
}

export function msUntilNextHoliday(now: number): number {
  return nextHolidayStart(taipeiDayStart(now)) - now;
}

export function plagueWindow(now: number): PlagueWindow {
  const todayStart = taipeiDayStart(now);
  const todayEnd = todayStart + DAY_MS;
  if (isPlagueHoliday(todayStart)) {
    return {
      id: `plague_${taipeiDateKey(todayStart)}`,
      active: true,
      start: todayStart,
      end: todayEnd,
      remainingMs: todayEnd - now,
      infection: Math.min(1, (now - todayStart) / DAY_MS),
    };
  }
  const nextStart = nextHolidayStart(todayStart);
  return {
    id: `plague_${taipeiDateKey(nextStart)}`,
    active: false,
    start: nextStart,
    end: nextStart + DAY_MS,
    remainingMs: nextStart - now,
    infection: 0,
  };
}

export function formatPlagueRemain(remainingMs: number, lang: 'zh-TW' | 'zh-CN' = 'zh-TW'): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const hourLabel = lang === 'zh-TW' ? '小時' : '小时';
  if (days > 0) return `${days}天${hours}${hourLabel}`;
  if (hours > 0) return `${hours}${hourLabel}${minutes}分`;
  if (minutes > 0) return `${minutes}分${seconds}秒`;
  return `${seconds}秒`;
}

export function plagueInfectionRatio(
  territories: Record<string, { controlHp: number; maxHp: number }>
): number {
  let sum = 0;
  let count = 0;
  for (const state of Object.values(territories)) {
    if (!(state.maxHp > 0)) continue;
    const floor = Math.max(1, Math.round(state.maxHp * PLAGUE_INFECTION_FLOOR));
    const span = Math.max(1, state.maxHp - floor);
    sum += Math.min(1, Math.max(0, (state.maxHp - state.controlHp) / span));
    count += 1;
  }
  return count === 0 ? 0 : sum / count;
}

export function plagueHitReward(hitNumber: number): { gold: number; steel: number; supply: number } {
  const bonus = Math.floor(hitNumber / 5);
  return {
    gold: 6 + bonus,
    steel: 4 + Math.floor(bonus / 2),
    supply: 3,
  };
}

const BOSS_KEY = 'strait_war_plague_boss_v1';

export interface PlagueBossState {
  eventId: string;
  hp: number;
  defeated: boolean;
}

export function readLocalPlagueBoss(eventId: string): PlagueBossState {
  const fresh = { eventId, hp: PLAGUE_ALIEN_HP, defeated: false };
  if (typeof window === 'undefined') return fresh;
  try {
    const raw = localStorage.getItem(BOSS_KEY);
    if (!raw) return fresh;
    const parsed = JSON.parse(raw) as Partial<PlagueBossState>;
    if (parsed.eventId !== eventId || typeof parsed.hp !== 'number') return fresh;
    const hp = Math.max(0, Math.min(PLAGUE_ALIEN_HP, Math.floor(parsed.hp)));
    return { eventId, hp, defeated: parsed.defeated === true || hp <= 0 };
  } catch {
    return fresh;
  }
}

export function writeLocalPlagueBoss(state: PlagueBossState): void {
  try {
    localStorage.setItem(BOSS_KEY, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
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
