import type { JointCampaign } from '../types/game';

export const CAMPAIGN_RALLY_MS = 180 * 1000;
export const CAMPAIGN_EXECUTE_MS = 180 * 1000;

export function campaignClosesAt(campaign: Pick<JointCampaign, 'rallyEndsAt'>): number {
  return campaign.rallyEndsAt + CAMPAIGN_EXECUTE_MS;
}

export function isCampaignOpen(campaign: JointCampaign, nowMs: number): boolean {
  return campaign.status === 'rallying' && nowMs < campaignClosesAt(campaign);
}
