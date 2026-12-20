import type { PlayerProfile } from '../types/game';

export const OFFLINE_INCOME_CAP_SEC = 8 * 60 * 60;
const RESOURCE_CAP = 9999999;

export interface ResourceRates {
  goldPerMin: number;
  steelPerMin: number;
  supplyPerMin: number;
}

export function applyElapsedResources(
  player: PlayerProfile,
  rates: ResourceRates,
  now: number
): PlayerProfile {
  const last = typeof player.lastResourceTick === 'number' ? player.lastResourceTick : now;
  const elapsedSec = Math.min(OFFLINE_INCOME_CAP_SEC, Math.max(0, (now - last) / 1000));
  if (elapsedSec < 1) {
    return { ...player, lastResourceTick: now };
  }
  return {
    ...player,
    gold: Math.min(RESOURCE_CAP, player.gold + (rates.goldPerMin / 60) * elapsedSec),
    steel: Math.min(RESOURCE_CAP, player.steel + (rates.steelPerMin / 60) * elapsedSec),
    supply: Math.min(RESOURCE_CAP, player.supply + (rates.supplyPerMin / 60) * elapsedSec),
    lastResourceTick: now,
  };
}
